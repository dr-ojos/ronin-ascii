import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { BodyMotion, footHeight, GroundStride, recoilGrip } from '../src/body-motion.ts';

test('A miss leaves both grips still. Steel pushes back harder than a clean cut.', () => {
  const m = new BodyMotion();
  const sample = t => {
    const p = new Vector3(), q = new Quaternion();
    recoilGrip(m.sample(t, 0), p, q);
    assert.ok(Math.abs(q.length() - 1) < 1e-6);
    return p;
  };
  assert.equal(sample(0).length(), 0);
  m.contact(1, 1, false, false, false);
  assert.equal(sample(1).length(), 0);
  const light = sample(1.027);
  m.contact(2, 1, false, true, false);
  const heavy = sample(2.027);
  m.contact(3, -1, true, false, false);
  const blocked = sample(3.027);
  assert.ok(blocked.z < heavy.z && heavy.z < light.z && light.z < 0);
  assert.ok(light.x * blocked.x < 0);
  assert.equal(sample(3.3).length(), 0);
});

test('Damage direction stays in world space while the torso turns. The pose recovers and resets.', () => {
  const m = new BodyMotion();
  m.hurt(7, Math.PI, .15, false);
  const front = { ...m.sample(7.075, 0) };
  const side = { ...m.sample(7.075, Math.PI / 2) };
  assert.ok(front.pitch < -.30 && Math.abs(front.roll) < 1e-6);
  assert.ok(side.roll < -.28 && Math.abs(side.pitch) < 1e-6);
  assert.ok(m.sample(7.32, 0).pitch > 0);
  assert.equal(m.sample(7.5, 0), undefined);
  m.hurt(8, Math.PI, .15, true);
  assert.ok(Math.abs(m.sample(8.075, 0).pitch) < Math.abs(front.pitch) / 2);
  m.reset();
  assert.equal(m.sample(8.08, 0), undefined);
});

test('Walk and sprint ramp up consistently across frame rates, running starts and reversals', () => {
  for (const speed of [5.6, 10]) {
    for (const hz of [24, 30, 60, 120]) {
      const stride = new GroundStride(), v = { x: 0, z: 1 };
      const start = stride.advance(v, speed, 1 / hz);
      let total = start;
      for (let i = 1; i < hz; i++) total += stride.advance(v, speed, 1 / hz);
      assert.ok(Math.abs(total - speed * (1 - .62 * (1 - Math.exp(-18)) / 18)) < 1e-6);
      assert.ok(stride.advance(v, speed, 1 / hz) > start);
      assert.equal(stride.advance({x:0,z:-1}, speed, 1 / hz), start);
      stride.reset();
      assert.equal(stride.advance(v, speed, 1 / hz), start);
    }
  }
});

test('Foot placement follows small steps and ignores the ground far below a roof', () => {
  assert.equal(footHeight(0, 0), 0);
  assert.equal(footHeight(.1, 0), .1);
  assert.equal(footHeight(-.12, 0), -.12);
  assert.equal(Math.abs(footHeight(0, 4)), 0);
  assert.equal(footHeight(1, 0), 0);
});
