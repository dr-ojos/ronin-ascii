import test from 'node:test';
import assert from 'node:assert/strict';
import { flightHeight, pawCycle, pounce } from '../src/lycaon-motion.ts';

test('Lycaon loads the haunches before takeoff, leads with the chest and catches on the forepaws', () => {
  assert.ok(pounce.pelvis(-.17) < -.2);
  assert.ok(pounce.pitch(.05) < 0 && pounce.pitch(.9) > 0);
  assert.ok(pounce.foreY(-.03) > 0 && pounce.rearY(0) === 0);
  assert.ok(pounce.wrist(.16) > 0 && pounce.wrist(.55) < 0);
  assert.ok(pounce.foreZ(.62) > .5 && pounce.rearZ(.55) < -.4);
  assert.equal(pounce.foreY(1), 0);
  assert.ok(pounce.rearY(1) > .25 && pounce.pelvis(1.24) < -.15);
  assert.equal(pounce.rearY(1.24), 0);
  for (const curve of Object.values(pounce)) {
    assert.equal(curve(-.5), 0);
    assert.equal(curve(2.4), 0);
  }
});

test('The flight arc keeps its height across frame rates and never dips below ground', () => {
  for (const fps of [24, 30, 60, 120, 144]) {
    let peak = 0;
    for (let i = 0; i < fps; ++i) {
      const u = i / (.42 * fps);
      peak = Math.max(peak, flightHeight(u));
      assert.ok(flightHeight(u) >= 0 && pounce.rearY(u) >= 0 && pounce.foreY(u) >= 0);
    }
    assert.ok(peak >= .64 && peak <= .65);
  }
  assert.equal(flightHeight(0), 0);
  assert.equal(flightHeight(1), 0);
});

test('Trot alternates diagonal pairs and planted paws travel backwards at a constant rate', () => {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      assert.deepEqual(pawCycle(i/60, false, true, side), pawCycle(i/60, false, false, -side));
    }
    for (const gallop of [false, true]) {
      // Sample a planted interval for this paw, regardless of the leading side.
      const start = !gallop && side < 0 ? .5 : 0;
      const [a, b, c] = [.08, .14, .20].map(t => pawCycle(start + t, gallop, false, side));
      assert.equal(a.lift + b.lift + c.lift, 0);
      assert.ok(a.z > b.z && Math.abs((a.z - b.z) - (b.z - c.z)) < 1e-10);
    }
  }
});
