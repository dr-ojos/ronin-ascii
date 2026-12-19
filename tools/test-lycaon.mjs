import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LYCAON_BLADES, lycaonPrize } from '../src/lycaon-relics.ts';
import { lycaonMoves } from '../src/lycaon-moves.ts';
import { attackLanes } from '../src/shiden-techniques.ts';
import { teleportSite } from '../src/lycaon-teleport.ts';
import { lycaonKind, lycaonSite, SUPREME_CHANCE } from '../src/lycaon-roaming.ts';

test('Lycaon draws one exclusive weapon, with equal odds on the first victory', () => {
  assert.deepEqual([0, .4999, .5, .9999].map(roll => lycaonPrize(() => false, roll).id),
    ['colmillo-lycaon', 'colmillo-lycaon', 'garras-lycaon', 'garras-lycaon']);
  for (const w of LYCAON_BLADES) {
    assert.equal(w.bossDrop, true);
    assert.equal(w.price, 0);
    const file = readFileSync(new URL('../public/inventory/armas/' + w.id + '.webp', import.meta.url));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  }
});

test('Both Lycaon weapons start modest and reach x20.5 only when fully improved', () => {
  // +20 is worth 1.3 and ten ranks of edge 1.5 (weapon-upgrades.ts, weapon-mods.ts)
  for (const w of LYCAON_BLADES) {
    assert.equal(w.maxDmg, 20.5);
    assert.ok(w.dmg < 5);
    const full = w.dmg * (1 + 1.3 * w.growth) * 1.5;
    assert.ok(full >= 20.5 && full < 20.7, `${w.id}: ${full}`);
  }
});

test('Lycaon excludes owned weapons and drops still waiting on the ground', () => {
  for (const taken of LYCAON_BLADES) {
    for (const roll of [0, .51, .9999]) {
      const prize = lycaonPrize(p => p.id === taken.id, roll);
      assert.equal(prize.kind, 'weapon');
      assert.notEqual(prize.id, taken.id);
    }
  }
  assert.equal(lycaonPrize(() => true, .3), undefined);
});

test('Lycaon rolls once per attempt and only in the outskirts', () => {
  let rolls = 0;
  const rng = () => { rolls++; return .4; };
  assert.equal(lycaonSite(800, 0, 0, 1250, () => true, rng), undefined);
  assert.equal(rolls, 0);
  assert.equal(lycaonSite(1100, 0, 0, 1250, () => true, rng), undefined);
  assert.equal(rolls, 1);
  assert.equal(lycaonSite(1100, 0, 0, 1250, () => false, () => .21), undefined);
});

test('All directions allow distant encounters with room for the fight inside the map', () => {
  let seed = 42;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2**32;
  for (const [x,z] of [[1100,0],[0,-1100],[-1100,0],[0,1100],[1248,0],[1001,0]]) {
    const spots = new Set();
    for (let i = 0; i < 64; i++) {
      const spot = lycaonSite(x,z,Math.PI/2,1250, () => true,random);
      if (!spot) continue;
      const radius = Math.hypot(spot.x,spot.z), distance = Math.hypot(spot.x-x,spot.z-z);
      assert.ok(radius >= 1000 && radius <= 1212);
      assert.ok(distance >= 44 && distance <= 72);
      spots.add(spot.x);
    }
    assert.ok(spots.size > 8);
  }
});

const den = { x: 1100, z: 0, leash: 36 };

test('Velo del eclipse always changes position, including near the arena boundary', () => {
  for (const offset of [0, 9, 30, 36, 39]) {
    const player = { x: den.x + offset, z: 0 };
    for (const from of [den, player, { x: den.x + 34, z: 3 }]) {
      for (const roll of [.01, .33, .5, .99]) {
        const site = teleportSite(from, player, den, () => true, () => roll);
        assert.ok(site);
        assert.ok(Math.hypot(site.x - from.x, site.z - from.z) >= 8);
        assert.ok(Math.hypot(site.x - den.x, site.z - den.z) <= den.leash - 4);
      }
    }
  }
});

test('Velo tries other flanks and cancels if there is no safe landing', () => {
  const player = { x: den.x, z: 5 };
  const left = teleportSite(den, player, den, x => x < den.x - 5, () => 0);
  assert.ok(left && left.x < den.x - 5);
  assert.equal(teleportSite(den, player, den, () => false), undefined);
});

test('The ambush prefers a clear path even when both landing sites are free', () => {
  const player = { x: den.x, z: 5 };
  const choose = blocked => teleportSite(den, player, den, () => true, () => .5, blocked);
  const first = choose(() => false);
  assert.ok(first.x < den.x);
  const alternate = choose((x, z) => x < den.x && Math.hypot(x - player.x, z - player.z) < 4);
  assert.ok(alternate.x > den.x);
  assert.deepEqual(choose(() => true), first);
});

test('The ambush is one fast forward leap with a recovery window and stops at cover', () => {
  const move = lycaonMoves.lycaonAmbush;
  assert.equal(move.shape, 'charge');
  assert.ok(move.windup < lycaonMoves.lycaonHunt.minWindup && move.minWindup > 0);
  assert.ok(move.duration < lycaonMoves.lycaonHunt.duration);
  assert.ok(!move.next && move.recovery > move.windup + move.duration);
  const [lane] = attackLanes(move, Math.PI / 2, x => x >= 4);
  assert.equal(lane.yaw, Math.PI / 2);
  assert.equal(lane.length, 3.75);
});

test('Supreme Lycaon only answers once Lycaon has fallen, in one hunt out of three', () => {
  for (const roll of [0, .2, .99]) assert.equal(lycaonKind(roll, false), 'lycaon');
  assert.equal(lycaonKind(SUPREME_CHANCE - .001, true), 'lycaonSupremo');
  assert.equal(lycaonKind(SUPREME_CHANCE, true), 'lycaon');
});

test('Supreme Lycaon reaches further with the same timing and weight in every blow', () => {
  const timing = ({ shape, windup, minWindup, recovery, power, angle, fan, parry }) =>
    ({ shape, windup, minWindup, recovery, power, angle, fan, parry });
  for (const name of ['Hunt', 'Ambush', 'Fang', 'Howl', 'Eclipse', 'Claw', 'Return', 'Moon']) {
    let own = lycaonMoves['lycaon' + name], big = lycaonMoves['supremo' + name];
    for (; own; own = own.next, big = big.next) {
      assert.deepEqual(timing(big), timing(own), name);
      assert.ok(big.range > own.range, name);
      assert.ok((big.length ?? big.radius) > (own.length ?? own.radius), name);
    }
    assert.equal(big, undefined);
  }
});

test('The supreme veil lands further out and stays within the arena', () => {
  const arena = { ...den, leash: 40 }, player = { x: den.x, z: 5 };
  const near = teleportSite(den, player, arena, () => true, () => .5);
  const far = teleportSite(den, player, arena, () => true, () => .5, undefined, 3);
  const reach = site => Math.hypot(site.x - player.x, site.z - player.z);
  assert.ok(Math.abs(reach(far) - reach(near) - 3) < 1e-9);
  assert.ok(reach(far) + 2.5 <= lycaonMoves.supremoAmbush.length);
  assert.ok(Math.hypot(far.x - arena.x, far.z - arena.z) <= arena.leash - 4);
});
