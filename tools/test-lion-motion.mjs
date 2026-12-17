import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from 'three';
import { lionStrike } from '../src/lycaon-motion.ts';
import { createTail, TAIL_LENGTH } from '../src/lycaon-tail.ts';

test('The lion opens the paw before contact, sweeps past the target and returns to stance', () => {
  const { raise, across, forward, height, reach, load, twist } = lionStrike;
  assert.ok(load(-.42) > load(0));
  assert.ok(reach(-.42) < 0 && reach(0) > 0);
  assert.ok(twist(-.35) < 0 && twist(0) > 0);
  assert.equal(raise(0), 1);
  assert.ok(height(0) > .8 && forward(0) > 1);
  assert.ok(across(-.36) > .4 && Math.abs(across(0)) < .06 && across(.28) < 0);
  for (const curve of Object.values(lionStrike)) {
    assert.ok(Math.abs(curve(-1) - curve(1)) < 1e-12);
    assert.ok(Math.abs(curve(-1e-6) - curve(1e-6)) < .001);
  }
});

test('The lion tail curls up at the tuft and stays above ground through a loaded turn', () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, -TAIL_LENGTH], 3));
  const material = new MeshBasicMaterial();
  const tail = createTail(geometry, material, 0, 1);
  let up = 0;
  for (let i = 0; i < 120; ++i) {
    tail.update(1 / 60, .8, .15, i < 60 ? -.5 : .5, .68);
    tail.mesh.updateMatrixWorld(true);
    const end = tail.mesh.getVertexPosition(1, new Vector3());
    const bend = tail.mesh.skeleton.bones[9].getWorldPosition(new Vector3());
    assert.ok(end.y + .68 >= .17);
    up += Number(end.y > bend.y);
  }
  assert.ok(up > 90);
  tail.mesh.skeleton.dispose();
  material.dispose();
  geometry.dispose();
});
