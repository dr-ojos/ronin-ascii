// Run with node --experimental-strip-types --test tools/test-combat.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { moves } from '../src/combat-moves.ts';
import { attackPose, cutWindow, stepTravel } from '../src/attack-timing.ts';
import { sampleKeys, sampleScalar, sweepMove, weaponGrips, offhandGrip } from '../src/weapon-poses.ts';

for (const [form, chain] of Object.entries(moves)) {
  test(form + ' — impact frames, continuous recovery and step distance', () => {
    for (const move of chain) {
      const [from, to] = move.lungeAt ?? [0.2, 0.55];
      for (const { at } of move.strikes) {
        assert.equal(attackPose(at, move), at);
        assert.equal(cutWindow(at, move), 1);
      }
      for (const fps of [24, 60, 120]) {
        let prev = 0, travel = 0;
        const frames = move.duration * fps;
        for (let i = 1; i <= Math.ceil(frames); i++) {
          const p = Math.min(1, i / frames);
          assert.ok(attackPose(p, move) > attackPose(prev, move));
          travel += stepTravel(p, from, to) - stepTravel(prev, from, to);
          prev = p;
        }
        assert.ok(Math.abs(travel - (to - from)) < 1e-8);
      }
    }
  });
}

test('J turns through 360 degrees with both grips following the same spin', () => {
  for (const weaponForm of Object.keys(moves)) {
    const input = { weaponForm, attack: { sweep: true } };
    const right = sweepMove(input), left = sweepMove(input, true);
    assert.deepEqual(right.spin, left.spin);
    assert.equal(sampleScalar(right.spin, 0), 0);
    assert.equal(sampleScalar(right.spin, 1), Math.PI * 2);
    if (weaponForm === 'dual') assert.notEqual(left, right);
    assert.equal(sweepMove({ weaponForm, attack: { combo: 2 } }), undefined);
  }
});

test('grips meet their authored keys and remain finite through each cut', () => {
  const pos = new Vector3(), q = new Quaternion();
  for (const grip of [...Object.values(weaponGrips), offhandGrip]) {
    for (const { keys } of grip.attacks) {
      for (const [t, pose] of keys) {
        sampleKeys(keys, t, pos, q);
        assert.ok(pos.distanceTo(pose.pos) < 1e-6);
        assert.ok(q.angleTo(pose.q) < 1e-6);
      }
      for (let i = 0; i <= 100; i++) {
        sampleKeys(keys, i / 100, pos, q);
        assert.ok(Number.isFinite(pos.length()) && Math.abs(q.length() - 1) < 1e-6);
      }
    }
  }
});
