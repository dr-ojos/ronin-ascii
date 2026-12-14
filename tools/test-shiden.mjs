// node --experimental-strip-types --test tools/test-shiden.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { shidenTechniques as arts, attackLanes } from '../src/shiden-techniques.ts';

test('each special ends in recovery and every follow-up gives time to react', () => {
  for (const [key, expected] of Object.entries({ twinStep: 2, bladeRain: 3, hollowMoon: 2, eightMoons: 1 })) {
    let move = arts[key];
    for (let i = 0; i < expected; i++) {
      assert.ok(move.minWindup >= .5 && move.windup >= move.minWindup);
      assert.ok(move.recovery >= 1.3);
      move = move.next;
    }
    assert.equal(move, undefined);
  }
  const rain = arts.bladeRain;
  assert.ok(rain.next.next.radius > rain.radius && rain.next.next.power > rain.power);
});

test('the outer sweep leaves a refuge that the second cut covers', () => {
  const ring = arts.hollowMoon;
  assert.equal(ring.angle, Math.PI);
  assert.equal(ring.next.angle, Math.PI);
  assert.ok(ring.innerRadius > 0 && ring.innerRadius <= ring.next.radius);
  assert.ok(ring.next.radius < ring.radius);
  assert.ok(ring.next.radius < 5.6 * ring.next.minWindup);
});

test('eight moons threaten the locked position with room to sidestep', () => {
  const wave = arts.eightMoons;
  const lanes = attackLanes(wave, .64, () => false);
  assert.equal(lanes.length, 8);
  assert.equal(new Set(lanes.map(l => l.yaw)).size, 8);
  assert.equal(lanes[0].yaw, .64);
  const safeAngle = .64 + Math.PI / 8;
  for (const { yaw, length } of lanes) {
    assert.equal(length, wave.length);
    assert.ok(Math.abs(3 * Math.sin(yaw - safeAngle)) > wave.width);
  }
});

test('a side wall cuts off only the lanes that reach it', () => {
  const wall = x => x >= 1;
  const lanes = attackLanes({ ...arts.eightMoons, fan: 3, spread: .34 }, 0, wall);
  assert.equal(lanes[1].yaw, 0);
  assert.deepEqual(lanes.map(l => l.length), [13, 13, 2.75]);
  assert.equal(attackLanes(arts.twinStep, Math.PI / 2, wall)[0].length, .75);
  assert.equal(attackLanes(arts.twinStep, 0, () => true)[0].length, 0);
});
