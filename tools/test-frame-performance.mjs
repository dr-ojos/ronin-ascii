import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { advanceFrame } from '../src/frame-steps.ts';
import { indexTreeRaycast } from '../src/forest-ray.ts';

test('Short and long frames preserve real time and bound each simulation step', () => {
  for (const elapsed of [0, 1/120, 1/60, 1/30, .05, .051, .08, .1, .12, .15, .4, 20]) {
    let real = 0, steps = 0;
    const dt = advanceFrame(elapsed, true, (h, clock) => {
      assert.ok(h <= .05 && h >= 0);
      real += clock;
      steps++;
      return h;
    });
    assert.ok(Math.abs(real - elapsed) < 1e-10);
    assert.ok(Math.abs(dt - Math.min(.15, elapsed)) < 1e-10);
    assert.equal(steps, Math.min(3, Math.max(1, Math.ceil(elapsed / .05))));
  }
});

test('No catch-up on resume or in menus, and deliberate time scaling survives', () => {
  let calls = 0;
  assert.equal(advanceFrame(8, false, h => { calls++; return h; }), .05);
  assert.equal(calls, 1);
  assert.ok(Math.abs(advanceFrame(.09, true, h => h * .1) - .009) < 1e-9);
});

for (const indexed of [true, false]) test('Forest camera matches exact raycast, indexed = ' + indexed, () => {
  const geo = new THREE.TorusKnotGeometry(2, .6, 84, 12);
  const original = new THREE.Mesh(indexed ? geo : geo.toNonIndexed(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  original.position.set(1, 2, 3);
  original.rotation.set(.2, -.9, .15);
  original.scale.set(2, .7, 1.3);
  original.updateMatrixWorld(true);
  const fast = original.clone();
  fast.updateMatrixWorld(true);
  indexTreeRaycast(fast);
  const caster = new THREE.Raycaster();
  let hits = 0;
  for (let i = 0; i < 100; i++) {
    const pos = new THREE.Vector3(Math.sin(i)*9, Math.cos(i)*6, 8);
    caster.set(pos, new THREE.Vector3(1+Math.sin(i*3)*4,2+Math.cos(i*2),3).sub(pos).normalize());
    caster.far = i % 3 ? 30 : 5;
    const query = obj => caster.intersectObject(obj).map(h => [h.faceIndex, h.distance]);
    const expected = query(original);
    hits += expected.length;
    assert.deepEqual(query(fast), expected);
    assert.deepEqual(fast.geometry.drawRange, { start: 0, count: Infinity });
  }
  assert.ok(hits > 0);
});
