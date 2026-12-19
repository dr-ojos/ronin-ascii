// Civilians are scenery actors. Their paths use the world's collision map, but
// they never become targets, mission enemies or obstacles for the player.
import { scene } from './renderer';
import { MARKETS, REFUGE } from './market-villages';
import { marketRings, place } from './map';
import { player, state } from './state';
import { enemies } from './enemies';
import { marketStalls } from './settlements';
import { villageDoors } from './structures';
import { groundY } from './terrain';
import { collide, collidersAt } from './physics';
import { villagerArt } from './villager-art';
import type { XZ } from './types';

const TAU = 2 * Math.PI;
type Role = 'seller' | 'visitor' | 'neighbour' | 'walker';
type Route = (distance: number, p: XZ) => number;
type Refuge = {path: XZ[]; step: number; inside: boolean; quiet: number; returning: boolean};
type Resident = ReturnType<typeof villagerArt> & {
  role: Role; phase: number; facing: number; yaw: number; walk: number; travel: number;
  route?: Route; refuge?: Refuge; town: ReturnType<typeof place>;
};
const residents: Resident[] = [];
const towns = [place('aldea'), place('pueblo'), ...MARKETS.map(m=>place(m.id))];
const doors = new Set<number>();
const key = (x: number, z: number) => x * 8192 + z;
const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

function populate() {
  for (const [x, z] of villageDoors) doors.add(key(Math.round(x), Math.round(z)));
  for (const town of towns) {
    const add = (role: Role, style: number, x: number, z: number, yaw: number, route?: Route) => {
      const art = villagerArt(style), phase = residents.length * 2.4;
      art.root.position.set(x, 0, z);
      art.root.scale.setScalar(0.97 + 0.055 * Math.sin(phase));
      art.root.rotation.y = yaw;
      // The closed Eclipse gate would push the refuge's residents back to the pass.
      if (role !== 'seller' && (town.id !== REFUGE.id || state.eclipseOpen)) collide(art.root.position, 0.32);
      scene.add(art.root);
      residents.push({...art, town, role, phase, facing: yaw, yaw, route, walk: phase, travel: 0});
    };
    const market = MARKETS.findIndex(m=>m.id===town.id);
    marketStalls.filter(s => distance(s, town) < (market<0 ? 15 : 25)).forEach(({x, z, yaw}, i) => {
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      add('seller', [2, 4, 5, 1, 6][i % 5], x - dx * 1.24, z - dz * 1.24, yaw);
      if (market >= 0 || i % 2 === 0) add('visitor', (i + 1) % 8, x + dx * 2.16, z + dz * 2.16, yaw + Math.PI);
    });
    if (market>=0) {
      const ring = marketRings[market].pts, n = ring.length-1;
      const marketStyles = [3, 6, 0, 7];
      for (const [i, style] of marketStyles.entries()) {
        const offset = .04 + i / marketStyles.length;
        const route: Route = (travel,p) => {
          const t = (travel+n*offset)%n, j=Math.floor(t);
          const [x,z]=ring[j], [u,v]=ring[j+1];
          p.x=x+(u-x)*(t-j); p.z=z+(v-z)*(t-j);
          return Math.atan2(u-x,v-z);
        };
        const start={x:0,z:0}, yaw=route(0,start);
        add('walker',style,start.x,start.z,yaw,route);
      }
      continue;
    }
    for (const s of [-1, 1]) {
      add('neighbour', s < 0 ? 1 : 5, town.x + s * 0.77, town.z + 3, -s * Math.PI / 2);
      add('neighbour', s < 0 ? 2 : 4, town.x - 3, town.z + s * 0.78, s < 0 ? 0 : Math.PI);
    }
    const plazaStyles = [3, 6, 0, 7, 4, 2];
    for (const [i, style] of plazaStyles.entries()) {
      const radius = i % 2 ? 5.02 : 6.13, sign = i % 2 ? 1 : -1;
      const circuit: Route = (travel, p) => {
        const a = i * TAU / plazaStyles.length + sign * travel / radius;
        p.x = town.x + radius * Math.sin(a); p.z = town.z + radius * Math.cos(a);
        return a + sign * Math.PI / 2;
      };
      const start = {x: 0, z: 0}, yaw = circuit(0, start);
      add('walker', style, start.x, start.z, yaw, circuit);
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
      const start = {x: 0, z: 0}, yaw = street(0, start);
      add('walker', (i + axis * 3) % 8, start.x, start.z, yaw, street);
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
function escapeRoute(from: XZ, danger: XZ, phase: number): Refuge {
  const queue = [{x: Math.round(from.x), z: Math.round(from.z), prev: -1}];
  const seen = new Set([key(queue[0].x, queue[0].z)]);
  let best = 0, score = -Infinity, inside = false;
  const minDist = Math.min(7, distance(from, danger) * 0.7);
  for (let i = 0; i < queue.length && i < 3200; i++) {
    const p = queue[i], safe = distance(p, danger);
    if (i > 0 && safe > 19 && doors.has(key(p.x, p.z))) {
      best = i; inside = true; break;
    }
    const merit = safe + 0.35 * ((p.x - from.x) * Math.cos(phase) + (p.z - from.z) * Math.sin(phase));
    if (merit > score) { best = i; score = merit; }
    if (safe > 31 || distance(p, from) > 32) continue;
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

function move(v: Resident, dt: number, threats: XZ[]) {
  const p = v.root.position;
  let trip = v.refuge;
  let danger: XZ | undefined, closest = 16;
  for (const a of threats) {
    const d = distance(a, p);
    if (d < closest) { closest = d; danger = a; }
  }
  if (danger && !trip) trip = v.refuge = escapeRoute(p, danger, v.phase);
  if (!trip) {
    if (!v.route) return 0;
    v.travel += dt * 1.02;
    v.yaw = v.route(v.travel, p);
    // Loot can spawn in a walking lane. Ease sideways before reaching it,
    // then rejoin the same circuit without changing the patrol's progress.
    const dx = Math.sin(v.yaw), dz = Math.cos(v.yaw);
    for (const c of collidersAt(p.x, p.z)) {
      if (c.rect || c.seg || c.lake) continue;
      const x = p.x - c.x, z = p.z - c.z, along = x * dx + z * dz, across = x * dz - z * dx;
      const gap = c.r + 0.36;
      if (Math.abs(across) >= gap || Math.abs(along) >= 2 * gap) continue;
      const offset = (across < 0 ? -1 : 1) * (gap - Math.abs(across)) * (1 - (along / (2 * gap)) ** 2) ** 2;
      p.x += dz * offset; p.z -= dx * offset;
    }
    collide(p, 0.3);
    return 1.02;
  }
  const route = trip.path;
  const alarm = danger || threats.some(a => distance(a, route[0]) < 19);
  if (alarm) trip.quiet = 0;
  else trip.quiet += dt;
  if (trip.returning && alarm) {
    trip.returning = false; trip.step++;
  }
  if (trip.step >= route.length && danger && !trip.inside) {
    // A fight can move to an open refuge. Keep the way home and run farther.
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
  v.walk += dt * (run ? 13.4 : 6.1);
  const swing = walk ? Math.sin(v.walk) : 0;
  const talk = walk || v.refuge ? 0 : Math.max(0, Math.sin(1.6 * t));
  hips.position.y = 0.86 - (run ? 0.065 : 0.026) * swing ** 2;
  body.rotation.set((run ? 0.34 : 0.042) + 0.025 * Math.sin(t * 2), swing * 0.15 + talk * 0.13, 0);
  head.rotation.x = -body.rotation.x * 0.68 + 0.09 * talk;
  const glance = Math.atan2(player.pos.x - root.position.x, player.pos.z - root.position.z) - root.rotation.y;
  head.rotation.y = !v.refuge && dist < 3.5 && Math.cos(glance) > 0.25
    ? 0.64 * Math.sin(glance) : 0.19 * Math.sin(t * 1.24);
  for (const {side, arm, leg, knee, elbow} of limbs) {
    const wave = side > 0 ? talk : 0;
    leg.rotation.x = side * swing * (run ? 0.81 : 0.34) - 0.062;
    knee.rotation.x = 0.12 + (walk ? Math.max(0, side * Math.cos(v.walk)) * (run ? 1.06 : 0.41) : 0);
    arm.rotation.set(-side * swing * (run ? 0.82 : 0.29) - wave * 0.46, 0, side * (0.14 + wave * 0.23));
    elbow.rotation.x = run ? -1.31 : -0.31 - wave * 0.87 - (v.role === 'seller' ? 0.36 : 0);
  }
  v.setFaceDetail(dist <= 14);
}

let lastCharges = 0;
export function updateVillagers(dt: number) {
  const near = !state.inDungeon && towns.some(town => distance(player.pos, town) < town.r + 72);
  if (!near) {
    lastCharges = state.rangedCharges;
    for (const v of residents) v.root.visible = false;
    return;
  }
  if (!residents.length) populate();
  const threats: XZ[] = [];
  if (player.attackT >= 0 || player.dancing || state.time - state.lastHurt < 0.6 || state.rangedCharges < lastCharges) threats.push(player.pos);
  lastCharges = state.rangedCharges;
  for (const e of enemies) {
    if (e.hp > 0 && (e.camp.villageRaid || e.state === 'windup' || e.state === 'charge' || e.state === 'recover')) threats.push(e.g.position);
  }
  free.clear();
  for (const v of residents) {
    const p = v.root.position, dist = distance(p, player.pos);
    v.root.visible = dist < 68;
    // Off-screen walkers still advance around their loop. Freezing at the
    // visibility boundary would drain the avenues of people over time.
    if (!v.root.visible && !v.refuge && (!v.route || distance(v.town, player.pos) > v.town.r + 72)) continue;
    if (!dt) {
      if (v.refuge?.inside && v.refuge.step >= v.refuge.path.length) v.root.visible = false;
      continue;
    }
    const speed = move(v, dt, threats);
    if (!v.root.visible) continue;
    const x = Math.abs(v.town.x - p.x), z = Math.abs(v.town.z - p.z);
    const town = v.town.id === 'pueblo';
    const plaza = town ? Math.max(x, z) < 16 : Math.hypot(x, z) < 15;
    const lane = MARKETS.some(m=>m.id===v.town.id) || town && (Math.min(x, z) < 4 || Math.abs(z - 44) < 2.5);
    p.y = groundY(p.x, p.z) + (plaza ? 0.065 : lane ? 0.04 : -0.15);
    animate(v, speed, dt, dist);
  }
}
