// An encounter belongs to both people. Their usual routes pause while they
// step aside, then resume at the exact spot where they left the lane.
import type { XZ } from './types';

type Meeting = { first: Local; second: Local; shopping: boolean; time: number; duration: number };
export interface Local {
  pos: XZ;
  role: 'seller' | 'neighbour' | 'walker';
  phase: number;
  facing: number;
  yaw: number;
  heading: number;
  lane: string;
  pace: number;
  cooldown: number;
  parcel: number;
  lastSeller?: Local;
  waiting: boolean;
  refuge?: object;
  meeting?: Meeting;
  destination?: XZ;
  home?: XZ;
}

const distance = (p: XZ, q: XZ) => Math.hypot(q.x - p.x, q.z - p.z);
const towards = (p: XZ, q: XZ) => Math.atan2(q.x - p.x, q.z - p.z);

function start(a: Local, b: Local, goal?: XZ) {
  const shopping = b.role === 'seller';
  const duration = (shopping ? 4.7 : 5.4) + 1.2 * Math.sin(a.phase + b.phase + a.yaw);
  a.meeting = b.meeting = {first: a, second: b, shopping, time: 0, duration};
  if (goal) {
    a.home = {x: a.pos.x, z: a.pos.z};
    a.destination = goal;
  }
}

function finish(m: Meeting) {
  for (const v of [m.first, m.second]) {
    v.meeting = v.destination = undefined;
    v.cooldown = v.role === 'seller' ? 1.5 : 6 + 2.8 * Math.sin(v.phase + v.yaw);
    if (!v.lane) v.yaw = v.facing;
  }
}

type Clear = (from: XZ, to: XZ) => boolean;
function shop(v: Local, locals: Local[], clear: Clear) {
  for (const seller of locals) {
    if (seller.role !== 'seller' || seller === v.lastSeller || seller.refuge || seller.meeting || seller.cooldown > 0) continue;
    const dx = Math.sin(seller.facing), dz = Math.cos(seller.facing);
    const x = v.pos.x - seller.pos.x, z = v.pos.z - seller.pos.z;
    // Only approach from the front, never through a counter or a fence.
    const front = x * dx + z * dz;
    // In the narrow court wait for the leg next to the stalls instead of
    // cutting through a pedestrian returning in the opposite direction.
    if (front < 3.7 || front > (v.lane === 'market' ? 4.4 : 6.4) || Math.abs(x * dz - z * dx) > 1.45) continue;
    const goal = {x: seller.pos.x + dx * 3.26, z: seller.pos.z + dz * 3.26};
    if (!clear(v.pos, goal)) continue;
    start(v, seller, goal);
    return;
  }
}

function chat(v: Local, locals: Local[], clear: Clear) {
  for (const other of locals) {
    if (other.role !== v.role || other.meeting || other.refuge || other.home || other.cooldown > 0) continue;
    if (other === v || (v.lane && other.lane === v.lane && Math.cos(v.yaw-other.yaw) > 0)) continue;
    const d = distance(v.pos, other.pos);
    if (d < 1.08 || d > (v.lane.startsWith('street') ? 3.36 : 1.9) || !clear(v.pos, other.pos)) continue;
    // On the wide avenues both pedestrians take one step toward the centre.
    if (d > 2) {
      for (const [a,b] of [[v,other],[other,v]]) {
        const k = (d - 1.55) / (2 * d);
        a.home = {x: a.pos.x, z: a.pos.z};
        a.destination = {x: a.pos.x + (b.pos.x-a.pos.x)*k, z: a.pos.z + (b.pos.z-a.pos.z)*k};
      }
    }
    start(v, other);
    return;
  }
}

// Decisions are staggered from animation. Only the current town is considered.
export function planVisits(locals: Local[], clear: Clear) {
  for (const v of locals) {
    v.waiting = false;
    if (v.refuge || v.meeting || v.home || v.role === 'seller') continue;
    if (v.lane) {
      const dx = Math.sin(v.heading), dz = Math.cos(v.heading);
      // Leave a gap behind anyone stopped on the same path, including a
      // shopper's point of return. Other lanes keep moving independently.
      v.waiting = locals.some(o => {
        if (o === v || o.lane !== v.lane || o.refuge) return false;
        const p = o.home ?? o.pos, x = p.x - v.pos.x, z = p.z - v.pos.z;
        const ahead = dx*x + dz*z;
        return ahead > 0 && ahead < (o.home ? 1.85 : 1.2) && Math.abs(dz*x - dx*z) < .8;
      });
      if (v.waiting) continue;
    }
    if (v.cooldown > 0) continue;
    if (!v.parcel && (v.lane === 'outer' || v.lane === 'market')) shop(v, locals, clear);
    if (!v.meeting) chat(v, locals, clear);
  }
}

export function updateVisit(v: Local, dt: number, danger: boolean) {
  v.cooldown = Math.max(0, v.cooldown - dt);
  v.parcel = Math.max(0, v.parcel - dt);
  const m = v.meeting;
  if (!m) return;
  if (danger) { finish(m); return; }
  if (m.first !== v || v.destination || m.second.destination) return;
  m.time += dt;
  if (m.shopping && m.time >= m.duration * .76 && !v.parcel) {
    v.lastSeller = m.second;
    v.parcel = 13 + 3 * Math.cos(v.phase);
  }
  if (m.time >= m.duration) finish(m);
}

// Undefined means normal route movement. Refuge always has priority.
export function visitSpeed(v: Local, dt: number): number | undefined {
  const target = v.destination ?? (!v.meeting ? v.home : undefined);
  if (target) {
    const p = v.pos, d = distance(p, target);
    const speed = v.pace * .94, k = Math.min(1, dt * speed / Math.max(.001, d));
    v.yaw = towards(p, target);
    p.x += (target.x-p.x)*k; p.z += (target.z-p.z)*k;
    if (k === 1) {
      if (v.destination) v.destination = undefined;
      else v.home = undefined;
    }
    return speed;
  }
  if (v.meeting) {
    const {first, second} = v.meeting;
    v.yaw = towards(v.pos, (v === first ? second : first).pos);
    return 0;
  }
  return v.waiting ? 0 : undefined;
}
