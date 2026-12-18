import test from 'node:test';
import assert from 'node:assert/strict';
import { AuraPath, AURA_LIFE, AURA_STEPS } from '../src/aura-path.ts';

const at = (x, z = 0, y = 0) => ({ x, y, z });
const sample = (path, i) => Array.from(path.samples.slice(path.offset(i), path.offset(i) + 4));

test('standing still or disabling emission cannot leave a wake', () => {
  const path = new AuraPath();
  path.advance(at(0), 0, true);
  path.advance(at(0), .1, true);
  path.advance(at(.5), .2, false);
  assert.equal(path.count, 0);
  path.advance(at(1.5), .3, true);
  assert.equal(path.count, 12);
  assert.ok(sample(path, 11)[0] > .5);
  path.advance(at(1.5), .5, false);
  assert.ok(path.count > 0);
  path.advance(at(1.5), .7, false);
  path.advance(at(1.5), .9, false);
  path.advance(at(1.5), .3 + AURA_LIFE, false);
  assert.equal(path.count, 0);
});

test('walking leaves a visible trail beyond the cape and sprinting extends it', () => {
  function length(speed) {
    const path = new AuraPath();
    for (let i = 0; i <= 60; i++) path.advance(at(speed * i / 60), i / 60, true);
    assert.ok(path.count > 0);
    return speed - sample(path, path.count - 1)[0];
  }
  const walk = length(5.6), run = length(10);
  assert.ok(walk > 3 && run > walk);
  assert.ok(Math.abs(walk / 5.6 - run / 10) < .02);
});

test('the trail follows turns and samples the same path at different frame rates', () => {
  function run(fps) {
    const path = new AuraPath();
    for (let i = 0; i <= .4 * fps; i++) {
      const t = i / fps;
      path.advance(at(Math.min(t, .2) * 9, Math.max(0, t - .2) * 9, t), t, true);
    }
    return Array.from({ length: path.count }, (_, i) => sample(path, i));
  }
  const slow = run(20), fast = run(120);
  assert.ok(slow.length > 40);
  assert.deepEqual(slow, fast);
  assert.ok(slow[0][1] > .38 && slow[0][2] > 1.7);
  assert.ok(slow.at(-1)[0] < .09 && slow.at(-1)[2] === 0);
});

test('teleportation, clock resets and gaps never connect two scenes', () => {
  for (const [p, t] of [[at(50), .2], [at(1, 0, 5), .2], [at(1), 0], [at(1), .4]]) {
    const path = new AuraPath();
    path.advance(at(0), 0, true);
    path.advance(at(1), .1, true);
    assert.ok(path.count);
    path.advance(p, t, true);
    assert.equal(path.count, 0);
  }
});

test('sustained motion reuses bounded storage and retains the newest samples', () => {
  const path = new AuraPath();
  for (let i = 0; i <= 100; i++) path.advance(at(i), i / 20, true);
  assert.equal(path.count, AURA_STEPS);
  assert.ok(sample(path, 0)[0] > 99.9);
  assert.ok(sample(path, AURA_STEPS - 1)[0] > 91);
  path.clear();
  assert.equal(path.count, 0);
});
