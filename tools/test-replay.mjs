import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { frameTiming, advanceFrame } from '../src/frame-steps.ts';
import { actorResources } from '../src/run-resources.ts';

test('resuming a hidden tab or retrying never bills the pause to combat timers', () => {
  const clock = frameTiming();
  const tick = (elapsed, active) => {
    const steps = [];
    advanceFrame(clock.next(elapsed, active), active, (dt, real) => {
      steps.push([dt, real]);
      return dt;
    });
    return steps;
  };
  assert.deepEqual(tick(2, true), [[1/60, 1/60]]);
  assert.deepEqual(tick(0.08, true), [[0.04, 0.04], [0.04, 0.04]]);
  clock.suspend();
  assert.deepEqual(tick(30, true), [[1/60, 1/60]]);
  tick(0.03, false);
  assert.deepEqual(tick(12, true), [[1/60, 1/60]]);
  clock.suspend();
  assert.deepEqual(tick(0.008, true), [[0.008, 0.008]]);
});

test('five retries free private bone textures and equipment once and keep shared assets alive', () => {
  const shared = new THREE.CylinderGeometry(), studs = new THREE.ConeGeometry();
  const map = new THREE.Texture(), material = new THREE.MeshStandardMaterial({ map });
  const disposed = [];
  for (const obj of [shared, studs, map, material]) obj.addEventListener('dispose', () => disposed.push(obj));
  for (let run = 0; run < 5; run++) {
    const resources = actorResources(), weapon = new THREE.Group();
    const detail = new THREE.BoxGeometry(), copy = material.clone();
    const skeleton = new THREE.Skeleton([new THREE.Bone()]);
    skeleton.computeBoneTexture();
    const freed = [];
    for (const obj of [detail, copy, skeleton.boneTexture]) obj.addEventListener('dispose', () => freed.push(obj));
    weapon.add(new THREE.Mesh(shared, copy), new THREE.InstancedMesh(studs, copy, 48),
      new THREE.Mesh(detail, copy), new THREE.Mesh(detail, copy));
    resources.equipment(weapon, shared);
    resources.add(skeleton);
    resources.add(copy);
    resources.release();
    resources.release();
    assert.equal(skeleton.boneTexture, null);
    assert.equal(freed.length, 3);
    assert.equal(new Set(freed).size, 3);
    assert.equal(disposed.length, 0);
  }
});
