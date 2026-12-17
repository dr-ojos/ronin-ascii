import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from 'three';
import { createTail, TAIL_LENGTH } from '../src/lycaon-tail.ts';
import { flightHeight, hockAngle, pawCycle, pounce } from '../src/lycaon-motion.ts';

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

test('Paws roll off the heel, fold and reach, without braking abruptly at contact', () => {
  for (const gallop of [false, true]) {
    const stance = gallop ? .28 : .54;
    const step = t => pawCycle(t - (gallop ? .067 : 0), gallop, false, 1);
    assert.equal(step(stance / 2).load, 1);
    assert.ok(step(stance).heel > .99);
    assert.ok(step(stance + (1 - stance) * .25).flex > 0);
    assert.ok(step(stance + (1 - stance) * .75).flex < 0);
    for (const t of [stance, 1]) {
      const speed = (step(t + 1e-6).z - step(t - 1e-6).z) / 2e-6;
      assert.ok(Math.abs(speed + 1 / stance) < .001);
    }
  }
  assert.equal(hockAngle(.3, -.7, 0), hockAngle(.3, .7, 0));
  assert.ok(hockAngle(.7, -.2, 1) > hockAngle(.7, -.2, 0));
  assert.equal(hockAngle(1, -.7, 0), -.7);
});

test('The plume bends along its length, holds during pause and propagates turns consistently', () => {
  function pose(fps) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0,0,0, 0,0,-.58, 0,0,-TAIL_LENGTH], 3));
    const { mesh, update } = createTail(g, new MeshBasicMaterial());
    const weights = g.getAttribute('skinWeight');
    assert.ok(weights.getX(1) > 0 && weights.getY(1) > 0);
    assert.ok(Math.abs(weights.getX(1) + weights.getY(1) - 1) < 1e-6);
    update(0, 1, .3, 0, .92);
    const bones = mesh.skeleton.bones;
    const end = () => {
      mesh.updateMatrixWorld(true);
      return mesh.applyBoneTransform(2, new Vector3(0, 0, -TAIL_LENGTH));
    };
    const first = end();
    for (let i = 0; i < fps / 4; i++) update(1/fps, 1, .3, .55, .92);
    const tip = end();
    assert.ok(tip.distanceTo(first) > .1);
    assert.ok(bones.slice(1).filter(b => b.quaternion.angleTo(bones[0].quaternion) > .04).length > 5);
    assert.ok(tip.length() < TAIL_LENGTH - .02);
    update(0, 1, .3, .55, .92);
    assert.deepEqual(tip, end());
    mesh.skeleton.dispose();
    g.dispose();
    mesh.material.dispose();
    return tip;
  }
  assert.ok(pose(60).distanceTo(pose(120)) < .001);
});
