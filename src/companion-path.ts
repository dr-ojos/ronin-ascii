// How a companion finds its way back to you (or to its prey) when something stands in between.
// Open ground needs none of this: the actor walks straight. Behind a fence, a wall or a house it
// asks for a route: an A* over a small grid that walks round obstacles, uses doors and gaps, and
// vaults whatever is low and thin enough. A vault costs a few metres, so a nearby gate still wins.
// The search is sliced across frames and shared by everybody, however many companions are out.
import type { XZ } from './types';

export interface Terrain {
  /** World height of the obstacle a body of radius r would touch: -Infinity when free, Infinity
   *  when it can never be climbed. `barriers` leaves out trunks and posts, which are simply slid past. */
  top(x: number, z: number, r: number, barriers: boolean, feet?: number): number;
  ground(x: number, z: number): number;
  /** Where to head first when a cliff or a plateau is in the way (navigation.ts). */
  via?(from: XZ, to: XZ): XZ;
}
/** A stretch of the route. `jump` is the height of the obstacle vaulted on the way to this point. */
export interface Leg { x: number; z: number; jump?: number }
export interface Route { legs: Leg[]; complete: boolean }

export const MAX_RISE = 2.1;   // about the hero's own jump
const MAX_SPAN = 4.8;          // longest vault, take-off to landing
const JUMP_COST = 2.6;
const CELL = 0.6, N = 128;     // 77 m of ground round the trip
const MAX_NODES = 5000;

const dist = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

/** Can a body of radius r walk straight from a to b? `spare` metres at the end are not checked. */
export function clearLane(t: Terrain, a: XZ, b: XZ, r: number, barriers = false, spare = 0, feet?: number) {
  return laneLength(t, a, b, r, barriers, feet) >= dist(a, b) - spare;
}
function laneLength(t: Terrain, a: XZ, b: XZ, r: number, barriers: boolean, feet?: number) {
  const length = dist(a, b), n = Math.ceil(length / 0.28);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (t.top(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, r, barriers, feet) > -Infinity) return length * (i - 1) / n;
  }
  return length;
}

// Everybody searches on the same scratch grid, one search at a time.
const cost = new Float32Array(N * N), from = new Int32Array(N * N), wall = new Float32Array(N * N);
const vaulted = new Float32Array(N * N), closed = new Uint8Array(N * N);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

class Heap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size() { return this.ids.length; }
  push(id: number, key: number) {
    const { ids, keys } = this;
    let i = ids.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up] <= key) break;
      ids[i] = ids[up]; keys[i] = keys[up];
      i = up;
    }
    ids[i] = id; keys[i] = key;
  }
  pop() {
    const { ids, keys } = this, top = ids[0], id = ids.pop()!, key = keys.pop()!, n = ids.length;
    if (n) {
      let i = 0;
      for (;;) {
        let kid = 2 * i + 1;
        if (kid >= n) break;
        if (kid + 1 < n && keys[kid + 1] < keys[kid]) kid++;
        if (keys[kid] >= key) break;
        ids[i] = ids[kid]; keys[i] = keys[kid];
        i = kid;
      }
      ids[i] = id; keys[i] = key;
    }
    return top;
  }
}

/** Yields now and then so the caller can spread it over several frames. */
export function* searchRoute(t: Terrain, start: XZ, goal: XZ, r: number): Generator<void, Route | null> {
  const ox = (start.x + goal.x) / 2 - N * CELL / 2, oz = (start.z + goal.z) / 2 - N * CELL / 2;
  const cellOf = (v: number, o: number) => Math.max(0, Math.min(N - 1, Math.floor((v - o) / CELL)));
  const X = (id: number) => ox + (id % N + .5) * CELL, Z = (id: number) => oz + (Math.floor(id / N) + .5) * CELL;
  cost.fill(Infinity); wall.fill(NaN); vaulted.fill(NaN); closed.fill(0);
  const block = (id: number) => {
    if (Number.isNaN(wall[id])) wall[id] = t.top(X(id), Z(id), r, false);
    return wall[id];
  };
  const s = cellOf(start.z, oz) * N + cellOf(start.x, ox);
  let gi = cellOf(goal.x, ox), gj = cellOf(goal.z, oz);
  // A goal inside a wall or a trunk stands for the free ground nearest to it.
  if (block(gj * N + gi) > -Infinity) {
    let best = Infinity, bi = gi, bj = gj;
    for (let j = Math.max(0, gj - 5); j <= Math.min(N - 1, gj + 5); j++)
      for (let i = Math.max(0, gi - 5); i <= Math.min(N - 1, gi + 5); i++) {
        const d = (i - gi) ** 2 + (j - gj) ** 2;
        if (d < best && block(j * N + i) === -Infinity) { best = d; bi = i; bj = j; }
      }
    gi = bi; gj = bj;
  }
  const g = gj * N + gi;
  const guess = (id: number) => {
    const dx = Math.abs(id % N - gi), dz = Math.abs(Math.floor(id / N) - gj);
    return (Math.max(dx, dz) + .414 * Math.min(dx, dz)) * CELL;
  };
  const open = new Heap();
  const visit = (id: number, prev: number, price: number, top: number) => {
    const total = cost[prev] + price;
    if (closed[id] || total >= cost[id]) return;
    cost[id] = total; from[id] = prev; vaulted[id] = top;
    open.push(id, total + 1.1 * guess(id));
  };
  cost[s] = 0; from[s] = -1;
  open.push(s, 0);
  let near = s, nodes = 0;
  while (open.size && nodes < MAX_NODES) {
    const id = open.pop();
    if (closed[id]) continue;
    closed[id] = 1;
    if (guess(id) < guess(near)) near = id;
    if (id === g) break;
    const i = id % N, j = Math.floor(id / N);
    for (const [di, dj] of DIRS) {
      let u = i + di, v = j + dj;
      if (u < 0 || v < 0 || u >= N || v >= N) continue;
      const step = di && dj ? CELL * Math.SQRT2 : CELL;
      let next = v * N + u, top = block(next);
      if (top === -Infinity) {
        // never cut the corner of a wall
        if (di && dj && (block(j * N + u) > -Infinity || block(v * N + i) > -Infinity)) continue;
        visit(next, id, step, NaN);
        continue;
      }
      if (top === Infinity) continue;
      // Low obstacle: look for solid ground right behind it.
      const floor = t.ground(X(id), Z(id));
      let highest = top, length = step;
      while (highest - floor <= MAX_RISE) {
        u += di; v += dj; length += step;
        if (u < 0 || v < 0 || u >= N || v >= N || length > MAX_SPAN) break;
        next = v * N + u; top = block(next);
        if (top > -Infinity) { highest = Math.max(highest, top); continue; }
        if (Math.abs(t.ground(X(next), Z(next)) - floor) <= MAX_RISE) visit(next, id, length + JUMP_COST, highest);
        break;
      }
    }
    if (++nodes % 48 === 0) yield;
  }
  const complete = closed[g] === 1;
  const end = complete ? g : near;
  if (end === s) return complete ? { legs: [{ x: X(g), z: Z(g) }], complete } : null;
  const path: Leg[] = [];
  for (let id = end; id !== s; id = from[id]) {
    const leg: Leg = { x: X(id), z: Z(id) };
    if (!Number.isNaN(vaulted[id])) leg.jump = vaulted[id];
    path.push(leg);
  }
  path.reverse();
  return { legs: straighten(t, start, path, r), complete };
}

/** Turn the staircase of cells into straight strides. Take-offs and landings stay where they are. */
function straighten(t: Terrain, start: XZ, path: Leg[], r: number) {
  const out: Leg[] = [];
  let at = start;
  for (let i = 0; i < path.length; i++) {
    if (path[i].jump === undefined)
      for (let k = 0; k < 24 && i + 1 < path.length && path[i + 1].jump === undefined && clearLane(t, at, path[i + 1], r); k++) i++;
    out.push(path[i]);
    at = path[i];
  }
  return out;
}

/** Each companion's own sense of direction. */
export function createNav(phase = 0) {
  return {
    legs: null as Leg[] | null, goal: { x: 0, z: 0 }, last: { x: NaN, z: NaN },
    check: .2 * phase, stuck: 0, rest: 0, waiting: null as object | null,
    /** seconds without any way through */ lost: 0,
    /** where it settles round the hero when a barrier cuts its usual place off */ turn: 0, reach: 1,
  };
}
export type Nav = ReturnType<typeof createNav>;
export function forgetRoute(nav: Nav) {
  nav.legs = nav.waiting = null;
  nav.stuck = nav.lost = nav.rest = 0;
  nav.last.x = NaN;
}

const CHECK = .2;
export function createGuide(t: Terrain, now = () => performance.now()) {
  type Job = { nav: Nav; pos: XZ; goal: XZ; r: number; run?: Generator<void, Route | null> };
  const jobs: Job[] = [];

  /** Advance pending searches for at most `ms` this frame. */
  function think(ms: number) {
    const until = now() + ms;
    while (jobs.length) {
      const job = jobs[0], { nav } = job;
      if (nav.waiting !== job) { jobs.shift(); continue; }
      job.run ??= searchRoute(t, { x: job.pos.x, z: job.pos.z }, job.goal, job.r);
      const step = job.run.next();
      if (step.done) {
        jobs.shift();
        nav.waiting = null;
        nav.legs = step.value?.legs ?? [];
        nav.goal = job.goal;
        nav.stuck = 0;
        // Nowhere to go: get as close as possible and ask again later.
        nav.rest = step.value?.complete ? 0 : 1.2;
        if (step.value?.complete) nav.lost = 0;
        else nav.lost = Math.max(nav.lost, .01);
      }
      if (now() >= until) return;
    }
  }

  /** The next stretch towards the goal, or undefined to go straight at it. `reach` is how near is near enough. */
  function next(nav: Nav, pos: XZ, goal: XZ, r: number, reach: number, dt: number): Leg | undefined {
    if (nav.lost) nav.lost += dt;
    nav.rest -= dt;
    if ((nav.check -= dt) <= 0) {
      nav.check = CHECK;
      const body = r * .85, far = dist(pos, goal) > Math.max(1.8, reach + .6);
      nav.stuck = far && dist(pos, nav.last) < .12 ? nav.stuck + 1 : 0;
      nav.last.x = pos.x; nav.last.z = pos.z;
      // Trunks and posts only matter to someone already going round them, or held up by them.
      const barriers = !nav.legs && nav.stuck < 3;
      const open = clearLane(t, pos, goal, body, barriers, reach) && (!reach || clearLane(t, pos, goal, .12, true, .4));
      if (open) {
        nav.legs = nav.waiting = null;
        nav.lost = 0;
      } else if (!nav.waiting && nav.rest <= 0) {
        const to = t.via?.(pos, goal) ?? goal;
        const detour = dist(to, goal) > .1;
        if (detour && clearLane(t, pos, to, body, true)) {
          nav.legs = [{ x: to.x, z: to.z }];
          nav.goal = { x: to.x, z: to.z };
          nav.lost = 0;
        } else if (!nav.legs?.length || dist(to, nav.goal) > 2.5 || nav.stuck >= 3) {
          const job: Job = { nav, pos, goal: { x: to.x, z: to.z }, r };
          nav.waiting = job;
          jobs.push(job);
        }
      }
    }
    const { legs } = nav;
    if (!legs) return;
    while (legs.length && legs[0].jump === undefined && dist(pos, legs[0]) < .3) {
      legs.shift();
      if (!legs.length) nav.rest = Math.max(nav.rest, .6);
    }
    // no way through: wait at the closest spot instead of pushing against the wall
    return legs[0] ?? (nav.lost ? { x: pos.x, z: pos.z } : undefined);
  }
  return { think, next };
}

/** Keep a resting place on the hero's side of fences and walls: swing round, or draw in, until it is. */
const TURNS = [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI];
export function settle(t: Terrain, hero: XZ, place: XZ, r: number, feet: number) {
  const want = dist(hero, place);
  let best = { turn: 0, reach: 0 };
  for (const turn of TURNS) {
    const p = swing(hero, place, turn, 1);
    const reach = laneLength(t, hero, p, .3, true, feet) / Math.max(.01, want);
    if (reach >= 1 && t.top(p.x, p.z, r, true, feet) === -Infinity) return { turn, reach: 1 };
    if (reach > best.reach + .05) best = { turn, reach: Math.min(1, reach) };
  }
  return best;
}
export function swing(hero: XZ, place: XZ, turn: number, reach: number) {
  if (!turn && reach === 1) return place;
  const c = Math.cos(turn) * reach, s = Math.sin(turn) * reach, x = place.x - hero.x, z = place.z - hero.z;
  return { x: hero.x + x * c + z * s, z: hero.z - x * s + z * c };
}

// ------------------------------------------------------------ the vault itself
const GRAVITY = 26;
export function createLeap(a: { x: number; y: number; z: number }, b: Leg, floor: number, speed: number) {
  const height = Math.max(.7, (b.jump ?? -Infinity) + .35 - (a.y + floor) / 2);
  const length = dist(a, b);
  return { from: { x: a.x, y: a.y, z: a.z }, to: { x: b.x, y: floor, z: b.z }, height, length, t: 0,
    duration: Math.max(2 * Math.sqrt(2 * height / GRAVITY), length / Math.max(1, speed)) };
}
export type Leap = ReturnType<typeof createLeap>;
/** Moves `pos` along the arc. Returns progress 0..1; it touches down exactly on the far side at 1. */
export function advanceLeap(l: Leap, pos: { x: number; y: number; z: number }, dt: number) {
  l.t += dt;
  const u = Math.min(1, l.t / l.duration), { from: a, to: b } = l;
  pos.x = a.x + (b.x - a.x) * u;
  pos.z = a.z + (b.z - a.z) * u;
  pos.y = a.y + (b.y - a.y) * u + 4 * l.height * u * (1 - u);
  return u;
}
