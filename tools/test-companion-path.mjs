// node --experimental-strip-types --test tools/test-companion-path.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLeap, clearLane, createGuide, createLeap, createNav, searchRoute, settle, swing, MAX_RISE
} from '../src/companion-path.ts';

const R = .55;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** walls: [x0, x1, z0, z1, top] */
const world = walls => ({
  ground: () => 0,
  top(x, z, r, barriers, feet = -Infinity) {
    let top = -Infinity;
    for (const [x0, x1, z0, z1, h, post] of walls) {
      if (barriers && post) continue;
      if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r && h > feet) top = Math.max(top, h);
    }
    return top;
  }
});
function solve(t, a, b, r = R) {
  const run = searchRoute(t, a, b, r);
  for (;;) { const s = run.next(); if (s.done) return s.value; }
}
/** every walked stretch is clear and every jump lands on free ground */
function check(t, a, route, r = R) {
  let at = a;
  for (const leg of route.legs) {
    if (leg.jump === undefined) assert.ok(clearLane(t, at, leg, r * .98), 'walks through something');
    else assert.ok(leg.jump <= MAX_RISE && dist(at, leg) < 5.6);
    assert.equal(t.top(leg.x, leg.z, r * .98, false), -Infinity);
    at = leg;
  }
}
/** Live actor with the same collision rule as the game: it never enters an obstacle on foot. */
function follow(t, pos, goal, seconds = 12, speed = 9, fps = 60) {
  let clock = 0;
  const guide = createGuide(t, () => clock++ * .05), nav = createNav();
  let jumps = 0;
  for (let i = 0; i < seconds * fps; i++) {
    guide.think(.8);
    const to = typeof goal === 'function' ? goal(i / fps) : goal;
    const leg = guide.next(nav, pos, to, R, 0, 1 / fps);
    if (leg?.jump !== undefined) { nav.legs.shift(); pos.x = leg.x; pos.z = leg.z; jumps++; continue; }
    const aim = leg ?? to, gap = dist(pos, aim);
    if (gap < .02) continue;
    const step = Math.min(gap, speed / fps) / gap;
    const x = pos.x + (aim.x - pos.x) * step, z = pos.z + (aim.z - pos.z) * step;
    if (t.top(x, pos.z, R * .9, false) === -Infinity) pos.x = x;
    if (t.top(pos.x, z, R * .9, false) === -Infinity) pos.z = z;
  }
  return { nav, jumps, left: dist(pos, typeof goal === 'function' ? goal(seconds) : goal) };
}

const a = { x: 0, z: 5 }, b = { x: 0, z: -5 };
const fence = [-30, 30, -.1, .1, 1.15];

test('A long low fence is vaulted', () => {
  const t = world([fence]), route = solve(t, a, b);
  assert.ok(route.complete);
  assert.equal(route.legs.filter(l => l.jump !== undefined).length, 1);
  check(t, a, route);
  const actor = follow(t, { ...a }, b);
  assert.equal(actor.jumps, 1);
  assert.ok(actor.left < .5);
});

test('A gate right beside the actor is used instead of jumping', () => {
  const t = world([[-30, -1.1, -.1, .1, 1.15], [1.1, 30, -.1, .1, 1.15]]);
  const from = { x: 2, z: 5 }, route = solve(t, from, b);
  assert.ok(route.complete);
  assert.ok(route.legs.every(l => l.jump === undefined));
  check(t, from, route);
});

test('A wall too high to jump sends everybody round to the way out', () => {
  // a courtyard open only at the back
  const t = world([[-8, 8, -.3, .3, 4.5], [-8, -7.4, 0, 14, Infinity], [7.4, 8, 0, 14, Infinity]]);
  const route = solve(t, a, b);
  assert.ok(route.complete);
  assert.ok(route.legs.every(l => l.jump === undefined));
  assert.ok(Math.max(...route.legs.map(l => l.z)) > 14);
  check(t, a, route);
  const actor = follow(t, { ...a }, b);
  assert.equal(actor.jumps, 0);
  assert.ok(actor.left < .5);
});

test('A low but very thick obstacle is not jumped', () => {
  const t = world([[-6, 6, -3, 3, 1]]), route = solve(t, a, b);
  assert.ok(route.complete);
  assert.ok(route.legs.every(l => l.jump === undefined));
  check(t, a, route);
});

test('Closed in on every side: it stops close by, reports it and recovers once a way opens', () => {
  const walls = [[-4, 4, -8.3, -8, Infinity], [-4, 4, -2, -1.7, Infinity], [-4.3, -4, -8.3, -1.7, Infinity], [4, 4.3, -8.3, -1.7, Infinity]];
  const t = world(walls), pos = { ...a };
  const actor = follow(t, pos, b, 8);
  assert.equal(solve(t, a, b).complete, false);
  assert.ok(actor.nav.lost > 5);
  assert.ok(pos.z < 1);
  walls.splice(1, 1);
  const again = follow(t, pos, b, 6);
  assert.ok(again.left < .5);
  assert.equal(again.nav.lost, 0);
});

test('A row of posts only matters to somebody held up by it', () => {
  const t = world([[-.3, .3, -.3, .3, Infinity, true]]);
  const actor = follow(t, { ...a }, b);
  assert.ok(actor.left < .5);
});

test('Keeps up with a hero running on past several fences', () => {
  const t = world([fence, [-30, 30, -12.1, -11.9, 1.15], [-30, 30, -24.1, -23.9, .9]]);
  for (const fps of [20, 60, 120]) {
    const actor = follow(t, { ...a }, s => ({ x: 0, z: Math.max(-40, -5 - 5.6 * s) }), 14, 9, fps);
    assert.equal(actor.jumps, 3);
    assert.ok(actor.left < .5);
  }
});

test('The resting place stays on the hero side of a fence, unless the hero stands on top', () => {
  const t = world([fence]), hero = { x: 0, z: 1 }, place = { x: 3, z: -3 };
  const s = settle(t, hero, place, R, 0), p = swing(hero, place, s.turn, s.reach);
  assert.ok(p.z > R);
  assert.ok(Math.abs(dist(hero, p) - dist(hero, place)) < 1e-9);
  assert.deepEqual(settle(t, hero, place, R, 1.15), { turn: 0, reach: 1 });
  assert.deepEqual(settle(world([]), hero, place, R, 0), { turn: 0, reach: 1 });
});

test('The leap clears the obstacle and lands exactly on the far side', () => {
  for (const top of [.5, 1.15, 2]) for (const dt of [1 / 20, 1 / 60, 1 / 144]) {
    const pos = { x: 0, y: 0, z: 1 }, leap = createLeap(pos, { x: 0, z: -1, jump: top }, .2, 9);
    let over = -Infinity;
    while (advanceLeap(leap, pos, dt) < 1) if (Math.abs(pos.z) < .25) over = Math.max(over, pos.y);
    if (dt < .04) assert.ok(over > top);
    assert.deepEqual(pos, { x: 0, y: .2, z: -1 });
    assert.ok(leap.duration < 1);
  }
});

test('The search stays cheap even when there is no way through', () => {
  const t = world([[-4, 4, -8.3, -8, Infinity], [-4, 4, -2, -1.7, Infinity], [-4.3, -4, -8.3, -1.7, Infinity], [4, 4.3, -8.3, -1.7, Infinity]]);
  solve(t, a, b);
  const start = performance.now();
  for (let i = 0; i < 5; i++) solve(t, a, b);
  assert.ok((performance.now() - start) / 5 < 40);
});
