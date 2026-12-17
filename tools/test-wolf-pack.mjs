import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from 'three';
import { createTail, TAIL_LENGTH } from '../src/lycaon-tail.ts';
import { flightHeight, pawCycle, pounce } from '../src/lycaon-motion.ts';
import { wolfMoves } from '../src/wolf-moves.ts';

test('Pack members reuse the rest mesh but keep independent tail poses', () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, -TAIL_LENGTH], 3));
  const material = new MeshBasicMaterial();
  const first = createTail(geometry, material, .3);
  const weights = geometry.getAttribute('skinWeight');
  const second = createTail(geometry, material, 1.2);
  assert.equal(geometry.getAttribute('skinWeight'), weights);
  first.update(0, .7, .25, 0, .95);
  second.update(0, .7, .25, 0, .95);
  const otherTip = second.mesh.skeleton.bones.at(-1).quaternion.clone();
  assert.ok(!first.mesh.skeleton.bones.at(-1).quaternion.equals(otherTip));
  for (let i = 0; i < 60; i++) first.update(1 / 60, 1, .4, .3, .95);
  first.mesh.skeleton.dispose();
  assert.ok(second.mesh.skeleton.bones.at(-1).quaternion.equals(otherTip));
  second.mesh.skeleton.dispose();
  material.dispose();
  geometry.dispose();
});

test('A guardian’s elemental stripe follows the coat through a turn without sharing bones across guardians', () => {
  const material = new MeshBasicMaterial();
  const brush = new BufferGeometry();
  brush.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, -.51, 0, 0, -TAIL_LENGTH], 3));
  const stripe = brush.clone();
  const a = createTail(brush, material), b = createTail(brush, material, 1.7);
  const first = a.overlay(stripe, material), second = b.overlay(stripe, material);
  assert.notEqual(first.skeleton, second.skeleton);
  assert.equal(second.skeleton, b.mesh.skeleton);
  for (let frame = 0; frame < 40; frame++) {
    a.update(1 / 60, 1, .3, frame < 15 ? -.55 : .55, .9);
    a.mesh.updateMatrixWorld(true);
    first.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) {
      const coat = a.mesh.getVertexPosition(i, new Vector3());
      assert.ok(first.getVertexPosition(i, new Vector3()).distanceTo(coat) < 1e-6);
    }
  }
  for (const tail of [a, b]) tail.mesh.skeleton.dispose();
  brush.dispose();
  stripe.dispose();
  material.dispose();
});

test('All four paws transition continuously from trot to gallop', () => {
  for (const front of [true, false]) for (const side of [-1, 1]) {
    for (let frame = 0; frame < 60; frame++) {
      const phase = frame / 60;
      const trot = pawCycle(phase, false, front, side);
      const gallop = pawCycle(phase, true, front, side);
      const middle = pawCycle(phase, false, front, side, .5);
      assert.deepEqual(pawCycle(phase, false, front, side, 1), gallop);
      for (const key of Object.keys(trot)) {
        assert.ok(Math.abs(middle[key] - (trot[key] + gallop[key]) / 2) < 1e-6);
      }
    }
  }
});

test('Both wolves catch their own charge on the front paws before the hind paws settle', () => {
  for (const move of [wolfMoves.wolfPounce, wolfMoves.alphaPounce]) {
    assert.equal(move.shape, 'charge');
    for (const fps of [30, 60, 120]) {
      let peak = 0;
      for (let i = 0; i < move.duration * fps; i++) {
        peak = Math.max(peak, flightHeight(i / (fps * move.duration)));
      }
      assert.ok(peak > .63);
    }
    assert.equal(flightHeight(1), 0);
    assert.equal(pounce.foreY(1), 0);
    assert.ok(pounce.rearY(1) > 0);
    assert.equal(pounce.rearY(1.25), 0);
    assert.ok(move.recovery > move.duration * 1.3);
  }
});
