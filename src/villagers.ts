// Civilians are scenery actors. Their paths use the world's collision map, but
// they never become targets, mission enemies or obstacles for the player.
import { scene } from './renderer';
import { MARKETS, REFUGE } from './market-villages';
import { marketRings, place, roadVillages, northernVillages } from './map';
import { player, state } from './state';
import { enemies } from './enemies';
import { camps, villageRaidPending } from './encounters';
import { marketStalls } from './settlements';
import { marketHomes } from './roadside-layout';
import { villageDoors } from './structures';
import { groundY } from './terrain';
import { collide, collidersAt } from './physics';
import { marketParcel, villagerArt } from './villager-art';
import { planVisits, updateVisit, visitSpeed, type Local } from './villager-life';
import type { XZ } from './types';

const TAU = 2 * Math.PI;
type Route = (distance: number, p: XZ) => number;
type Refuge = {path: XZ[]; step: number; inside: boolean; quiet: number; returning: boolean};
type Resident = ReturnType<typeof villagerArt> & Local & {
  walk: number; travel: number; stride: number; bundle?: ReturnType<typeof marketParcel>;
  route?: Route; refuge?: Refuge; fleeFrom?: XZ; town: ReturnType<typeof place>;
};
const residents: Resident[] = [];
const groups = new Map<ReturnType<typeof place>, Resident[]>();
const towns = [place('aldea'), place('pueblo'), ...MARKETS.map(m=>place(m.id)), ...roadVillages, ...northernVillages];
const doors = new Set<number>();
const key = (x: number, z: number) => x * 8192 + z;
const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

function populate() {
  for (const [x, z] of villageDoors) doors.add(key(Math.round(x), Math.round(z)));
  // The market homes face the pedestrian ring and have their own doorsteps.
  for (const row of marketHomes) for (const {x, z, yaw} of row) {
    doors.add(key(Math.round(x + 4.3 * Math.sin(yaw)), Math.round(z + 4.3 * Math.cos(yaw))));
  }
  for (const town of towns) {
    if (groups.has(town) || distance(player.pos,town) >= town.r + 72) continue;
    const locals: Resident[] = [];
    groups.set(town, locals);
    const add = (role: Local['role'], style: number, x: number, z: number, yaw: number, route?: Route, lane = '') => {
      const art = villagerArt(style), phase = residents.length * 2.4;
      art.root.position.set(x, 0, z);
      art.root.scale.setScalar(0.97 + 0.055 * Math.sin(phase));
      art.root.rotation.y = yaw;
      // The closed Eclipse gate would push the refuge's residents back to the pass.
      if (role !== 'seller' && (town.id !== REFUGE.id || state.eclipseOpen)) collide(art.root.position, 0.32);
      scene.add(art.root);
      const person = {...art, town, role, phase, facing: yaw, yaw, route, walk: phase, travel: 0, stride: 0,
        pos: art.root.position, lane, heading: yaw, pace: 1.06 + .16 * Math.sin(phase * 1.7),
        cooldown: role === 'seller' ? 0 : 1.5 + 1.4 * Math.cos(phase), parcel: 0, waiting: false};
      residents.push(person);
      locals.push(person);
    };
    const walk = (style: number, lane: string, route: Route) => {
      const start = {x: 0, z: 0}, yaw = route(0, start);
      add('walker', style, start.x, start.z, yaw, route, lane);
    };
    const market = MARKETS.findIndex(m=>m.id===town.id);
    const shoppers: number[] = [];
    marketStalls.filter(s => distance(s, town) < (market<0 ? 15 : 25)).forEach(({x, z, yaw}, i) => {
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      add('seller', [2, 4, 5, 1, 6][i % 5], x - dx * 1.24, z - dz * 1.24, yaw);
      if (market >= 0 || i % 2 === 0) shoppers.push((i + 1) % 8);
    });
    if (market>=0) {
      // The fence separates the stalls from the outer road. Customers
      // circulate inside the courtyard, between the shop and the counters.
      const m = MARKETS[market];
      shoppers.forEach((style, i) => {
        const r = .54, length = 11, half = length + Math.PI * r;
        walk(style, 'market', (travel, p) => {
          const t = (travel + (i ? half + 4.6 : 1.1)) % (2 * half);
          const s = t < half ? 1 : -1, u = t % half, a = Math.max(0, u - length) / r;
          p.x = m.x - 6.21 - s * r * Math.cos(a);
          p.z = m.z - 23 - s * (Math.min(length, u) - length / 2 + r * Math.sin(a));
          return (s > 0 ? Math.PI : 0) - a;
        });
      });
      const ring = marketRings[market].pts, n = ring.length - 1;
      const normals = ring.map((_, i) => {
        const [x,z] = ring[(i+n-1)%n], [u,w] = ring[(i+1)%n];
        const scale = .56 / Math.hypot(u-x, w-z);
        return {x: (w-z)*scale, z: (x-u)*scale};
      });
      [3, 6, 0, 7].forEach((style, i) => {
        const sign = i % 2 ? -1 : 1;
        const offset = [.03, .17, .53, .78][i];
        walk(style, sign > 0 ? 'clockwise' : 'counter', (travel, p) => {
          const t = (n * (1 + offset) + sign * (travel % n)) % n, j = Math.floor(t);
          const [x,z] = ring[j], [u,w] = ring[j+1];
          const a = normals[j], b = normals[j+1];
          const dx = u-x + sign*(b.x-a.x), dz = w-z + sign*(b.z-a.z);
          p.x = x + sign*a.x + dx*(t-j);
          p.z = z + sign*a.z + dz*(t-j);
          return Math.atan2(sign*dx, sign*dz);
        });
      });
      continue;
    }
    for (const s of [-1, 1]) {
      add('neighbour', s < 0 ? 1 : 5, town.x + s * 0.77, town.z + 3, -s * Math.PI / 2);
      add('neighbour', s < 0 ? 2 : 4, town.x - 3, town.z + s * 0.78, s < 0 ? 0 : Math.PI);
    }
    const plazaStyles = [3, 6, 0, 7, 4, 2, ...shoppers];
    for (const [i, style] of plazaStyles.entries()) {
      const radius = i % 2 ? 5.02 : 6.13, sign = i % 2 ? 1 : -1;
      const circuit: Route = (travel, p) => {
        const a = i * TAU / plazaStyles.length + sign * travel / radius;
        p.x = town.x + radius * Math.sin(a); p.z = town.z + radius * Math.cos(a);
        return a + sign * Math.PI / 2;
      };
      walk(style, i % 2 ? 'inner' : 'outer', circuit);
    }
    // Long loops along both sides of each avenue, with semicircular turns.
    const walkersPerAvenue = 7;
    if (town.id === 'pueblo') for (let axis = 0; axis < 4; axis++) for (let i = 0; i < walkersPerAvenue; i++) {
      const angle = axis * Math.PI / 2, dx = Math.sin(angle), dz = Math.cos(angle);
      const r = 1.54, length = 82, half = length + Math.PI * r;
      const street: Route = (travel, p) => {
        const t = (travel + (i + 0.32) * 2 * half / walkersPerAvenue) % (2 * half);
        const s = t < half ? 1 : -1, u = t % half, a = Math.max(0, u - length) / r;
        const along = 60 + s * (Math.min(length, u) - length / 2 + r * Math.sin(a));
        const across = -s * r * Math.cos(a);
        p.x = town.x + along * dx + across * dz; p.z = town.z + along * dz - across * dx;
        return angle + a + (s < 0 ? Math.PI : 0);
      };
      walk((i + axis * 3) % 8, 'street' + axis, street);
    }
  }
}

// Cache the walkable metre grid only during this alarm, as streamed colliders change.
// Prefer a safe doorstep. In open country stop at a distant, unobstructed point.
const free = new Map<number, boolean>();
function clear(x: number, z: number) {
  const id = key(x, z);
  if (!free.has(id)) {
    const p = {x, z};
    collide(p, 0.43);
    free.set(id, p.x === x && p.z === z);
  }
  return free.get(id)!;
}
const steps = [[1,0], [0,1], [-1,0], [0,-1], [1,1], [-1,1], [-1,-1], [1,-1]];
function escapeRoute(from: XZ, danger: XZ, phase: number, stallFacing?: number): Refuge {
  const queue = [{x: Math.round(from.x), z: Math.round(from.z), prev: -1}];
  const seen = new Set([key(queue[0].x, queue[0].z)]);
  // A vendor stands inside the stall's circular collider. Step out sideways
  // behind the counter, even when a fence blocks the entire back of the stall.
  if (stallFacing !== undefined) {
    for (const side of [-1, 1]) {
      const x = Math.round(from.x + side * 2 * Math.cos(stallFacing));
      const z = Math.round(from.z - side * 2 * Math.sin(stallFacing));
      if (clear(x,z)) {
        seen.add(key(x,z));
        queue.push({x,z,prev:0});
      }
    }
  }
  let best = 0, score = -Infinity, inside = false;
  const startDistance = distance(from, danger);
  const minDist = Math.min(7, startDistance * 0.7);
  const limit = Math.max(31, startDistance + 10);
  for (let i = 0; i < queue.length && i < 3200; i++) {
    if (!i && queue.length > 1) continue;
    const p = queue[i], safe = distance(p, danger);
    if (i > 0 && safe > 19 && doors.has(key(p.x, p.z))) {
      best = i; inside = true; break;
    }
    const merit = safe + 0.35 * ((p.x - from.x) * Math.cos(phase) + (p.z - from.z) * Math.sin(phase));
    if (merit > score) { best = i; score = merit; }
    if (safe > limit || distance(p, from) > 32) continue;
    for (const [dx, dz] of steps) {
      const x = p.x + dx, z = p.z + dz, id = key(x, z);
      if (seen.has(id)) continue;
      if (i && dx && dz && (!clear(p.x + dx, p.z) || !clear(p.x, p.z + dz))) continue;
      seen.add(id);
      if (clear(x, z) && Math.hypot(x - danger.x, z - danger.z) >= minDist) queue.push({x, z, prev: i});
    }
  }
  const path: XZ[] = [];
  for (let i = best; i > 0; i = queue[i].prev) path.push(queue[i]);
  path.push({x: from.x, z: from.z});
  return {path: path.reverse(), step: 1, inside, returning: false, quiet: 0};
}

// Spread simultaneous path searches over a few frames, without losing a
// short attack or letting people finish their purchases during the alarm.
let searchesLeft = 0;
function move(v: Resident, dt: number, threats: XZ[], alarm?: XZ) {
  const p = v.root.position;
  let trip = v.refuge;
  let danger: XZ | undefined, closest = 16;
  for (const a of threats) {
    const d = distance(a, p);
    if (d < closest) { closest = d; danger = a; }
  }
  const source = danger ?? alarm ?? v.fleeFrom;
  updateVisit(v, dt, !!source);
  if (source && !trip) {
    if (searchesLeft <= 0) {
      v.fleeFrom ??= {x: source.x, z: source.z};
      return 0;
    }
    searchesLeft--;
    v.fleeFrom = undefined;
    trip = v.refuge = escapeRoute(p, source, v.phase, v.role === 'seller' ? v.facing : undefined);
  }
  if (!trip) {
    const visit = visitSpeed(v, dt);
    if (visit !== undefined) return visit;
    if (!v.route) return 0;
    v.travel += dt * v.pace;
    v.heading = v.yaw = v.route(v.travel, p);
    // Loot can spawn in a walking lane. Ease sideways before reaching it,
    // then rejoin the same circuit without changing the patrol's progress.
    const dx = Math.sin(v.yaw), dz = Math.cos(v.yaw);
    for (const c of collidersAt(p.x, p.z)) {
      if (c.rect || c.seg || c.lake) continue;
      const x = p.x - c.x, z = p.z - c.z, along = x * dx + z * dz, across = x * dz - z * dx;
      const gap = c.r + 0.36;
      if (Math.abs(across) >= gap || Math.abs(along) >= 2 * gap) continue;
      // A chest on the centreline of a curved path can change sides twice
      // during one pass. Keep each lane on one side for the entire bend.
      let side = across < 0 ? -1 : 1;
      if (v.lane === 'outer' || v.lane === 'inner') {
        const radius = distance(c, v.town);
        const outside = v.lane === 'outer' ? radius < 6.65 : radius < 4.5;
        side = (outside ? 1 : -1) * (v.lane === 'outer' ? 1 : -1);
      }
      const offset = (side * gap - across) * (1 - (along / (2 * gap)) ** 2) ** 2;
      p.x += dz * offset; p.z -= dx * offset;
    }
    collide(p, 0.3);
    return v.pace;
  }
  const route = trip.path;
  const unsafe = alarm || danger || threats.some(a => distance(a, route[0]) < 19);
  if (unsafe) trip.quiet = 0;
  else trip.quiet += dt;
  if (trip.returning && unsafe) {
    trip.returning = false; trip.step++;
  }
  if (trip.step >= route.length && danger && !trip.inside && searchesLeft > 0) {
    // A fight can move to an open refuge. Keep the way home and run farther.
    searchesLeft--;
    const next = escapeRoute(p, danger, v.phase);
    if (next.path.length > 1) {
      route.push(...next.path.slice(1));
      trip.inside = next.inside;
    }
  }
  if (trip.step >= route.length) {
    if (trip.quiet < 6 + 1.4 * Math.sin(v.phase)) {
      if (trip.inside) v.root.visible = false;
      return 0;
    }
    trip.returning = true; trip.step = route.length - 2;
  }
  if (trip.step < 0) {
    v.refuge = undefined;
    if (!v.route) v.yaw = v.facing;
    return 0;
  }
  const target = route[trip.step], d = distance(target, p);
  const speed = trip.returning ? 1.42 : 4.32 + 0.48 * Math.sin(v.phase);
  const k = Math.min(1, dt * speed / Math.max(0.001, d));
  v.yaw = Math.atan2(target.x - p.x, target.z - p.z);
  p.x += (target.x - p.x) * k; p.z += (target.z - p.z) * k;
  if (k === 1) trip.step += trip.returning ? -1 : 1;
  return speed;
}

function animate(v: Resident, speed: number, dt: number, dist: number) {
  const {root, hips, body, head, limbs, phase} = v;
  const t = state.time + phase, run = speed > 2, walk = speed > 0;
  const turn = v.yaw - root.rotation.y;
  root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14);
  v.walk += dt * (run ? 13.4 : 5.9 * speed);
  v.stride += ((walk ? 1 : 0) - v.stride) * Math.min(1, dt * 12);
  const swing = v.stride * Math.sin(v.walk);
  const m = v.meeting;
  let talk = 0, nod = 0, reach = 0;
  if (m && m.time > 0) {
    const progress = m.time / m.duration;
    // Speaker and listener trade places each beat. At the counter, point,
    // pay, then let the seller lean forward to hand over the purchase.
    const beat = progress * (m.shopping ? 4 : 3);
    const pulse = Math.sin(Math.PI * (beat % 1)) ** 2;
    const speaking = (Math.floor(beat) % 2 === 0) === (v === m.first);
    if (speaking) talk = pulse;
    else nod = pulse * (.6 + .4 * Math.cos(beat * 4 * Math.PI));
    if (m.shopping) {
      const centre = v === m.first ? .57 : .71;
      reach = Math.max(0, 1 - Math.abs(progress - centre) / .18);
    }
  }
  hips.position.y = .86 - (run ? .065 : .026) * swing ** 2;
  body.rotation.set((run ? .34 : .042) + .025 * Math.sin(t * 2) + .24 * reach + .08 * nod,
    swing * .15 + talk * .2, -.035 * talk);
  head.rotation.x = -body.rotation.x * .68 + .12 * talk + .25 * nod;
  const glance = Math.atan2(player.pos.x - root.position.x, player.pos.z - root.position.z) - root.rotation.y;
  head.rotation.y = m ? -.14 * talk : !v.refuge && dist < 3.5 && Math.cos(glance) > .25
    ? .64 * Math.sin(glance) : .19 * Math.sin(t * 1.24);
  if (v.parcel && !v.bundle) v.bundle = marketParcel(limbs[0].elbow);
  if (v.bundle) {
    v.bundle.visible = v.parcel > 0;
    v.bundle.scale.setScalar(Math.min(1, v.parcel * 2));
  }
  for (const {side, arm, leg, knee, elbow} of limbs) {
    const wave = side > 0 ? talk : 0, give = side > 0 ? reach : 0;
    leg.rotation.x = side * swing * (run ? .81 : .34) - .062;
    knee.rotation.x = .12 + v.stride * Math.max(0, side * Math.cos(v.walk)) * (run ? 1.06 : .41);
    if (side < 0 && v.parcel) {
      arm.rotation.set(-.28 + swing * .06, -.18, -.23);
      elbow.rotation.x = -1.24;
    } else {
      arm.rotation.set(-side * swing * (run ? .82 : .29) - wave * .59 - give * .94, 0, side * (.14 + wave * .33));
      elbow.rotation.x = run ? -1.31 : -.31 - wave * .88 - give * .3 - (v.role === 'seller' ? .36 : 0);
    }
  }
  v.setFaceDetail(dist <= 14);
}

function clearApproach(from: XZ, to: XZ) {
  const n = Math.ceil(distance(from, to) / .24);
  for (let i = 1; i <= n; i++) {
    const x = from.x + (to.x-from.x)*i/n, z = from.z + (to.z-from.z)*i/n;
    const p = {x, z};
    collide(p, .31);
    if (p.x !== x || p.z !== z) return false;
  }
  return true;
}

const alarms = new Map<Resident['town'], XZ>();
let lastCharges = 0, nextVisit = 0;
export function updateVillagers(dt: number) {
  const near = !state.inDungeon && towns.some(town => distance(player.pos, town) < town.r + 72);
  if (!near) {
    lastCharges = state.rangedCharges;
    for (const v of residents) v.root.visible = false;
    return;
  }
  if (towns.some(t => !groups.has(t) && distance(player.pos,t) < t.r + 72)) populate();
  const threats: XZ[] = [];
  if (player.attackT >= 0 || player.dancing || state.time - state.lastHurt < 0.6 || state.rangedCharges < lastCharges) threats.push(player.pos);
  lastCharges = state.rangedCharges;
  for (const e of enemies) {
    if (e.hp > 0 && (e.camp.villageRaid || e.state === 'windup' || e.state === 'charge' || e.state === 'recover')) threats.push(e.g.position);
  }
  // A raid camp enters the world when the countdown ends and stays in it
  // between waves, even when there are no live attackers for a few seconds.
  const raid = villageRaidPending() ? camps.find(c => c.villageRaid && c.roster.length) : undefined;
  alarms.clear();
  const plan = dt > 0 && (nextVisit -= dt) <= 0;
  if (plan) nextVisit = .2;
  for (const [town, locals] of groups) {
    if (distance(town, player.pos) >= town.r + 72) continue;
    const source = raid?.villageRaid?.id === town.id ? raid : threats.find(a => distance(a, town) < town.r);
    if (source) alarms.set(town, source);
    else if (plan && !locals.some(v => v.fleeFrom)) planVisits(locals, clearApproach);
  }
  free.clear();
  searchesLeft = 5;
  for (const v of residents) {
    const p = v.root.position, dist = distance(p, player.pos);
    v.root.visible = dist < 68;
    // Off-screen walkers still advance around their loop. Freezing at the
    // visibility boundary would drain the avenues of people over time.
    const alarm = alarms.get(v.town);
    if (!v.root.visible && !alarm && !v.refuge && !v.meeting && !v.fleeFrom && (!v.route || distance(v.town, player.pos) > v.town.r + 72)) continue;
    if (!dt) {
      if (v.refuge?.inside && v.refuge.step >= v.refuge.path.length) v.root.visible = false;
      continue;
    }
    const speed = move(v, dt, threats, alarm);
    if (!v.root.visible) continue;
    const x = Math.abs(v.town.x - p.x), z = Math.abs(v.town.z - p.z);
    const town = v.town.id === 'pueblo';
    const plaza = town ? Math.max(x, z) < 16 : Math.hypot(x, z) < 15;
    const lane = MARKETS.some(m=>m.id===v.town.id) || town && (Math.min(x, z) < 4 || Math.abs(z - 44) < 2.5);
    p.y = groundY(p.x, p.z) + (plaza ? 0.065 : lane ? 0.04 : -0.15);
    animate(v, speed, dt, dist);
  }
}
