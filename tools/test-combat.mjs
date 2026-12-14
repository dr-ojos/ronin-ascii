// Run with node --experimental-strip-types --test tools/test-combat.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { moves, plunge, plungeDistance, plungeMotion } from '../src/combat-moves.ts';
import { attackPose, cutWindow, stepTravel } from '../src/attack-timing.ts';
import { sampleKeys, sampleScalar, plungeMove, sweepMove, weaponGrips, offhandGrip } from '../src/weapon-poses.ts';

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

test('K+L lands once and exceeds every single K or L move, including all hits of a flurry', () => {
  assert.equal(plunge.strikes.length, 1);
  const hit = plunge.strikes[0];
  assert.equal(hit.at, plunge.lungeAt[1]);
  assert.equal(plungeMotion(hit.at).height, 0);
  for (const chain of Object.values(moves)) for (const move of chain) {
    assert.ok(hit.power > move.strikes.reduce((sum, strike) => sum+strike.power, 0));
  }
});

test('K+L caps forward travel before its target and lands at the same spot at different frame rates', () => {
  assert.equal(plungeDistance(.9), 0);
  assert.equal(plungeDistance(), 3.2);
  for (const fps of [20,30,60,144]) {
    let travel=0, peak=0, hits=0;
    const distance=plungeDistance(4.3);
    for (let i=1; i<=fps; i++) {
      const prev = plungeMotion((i-1)/fps), next = plungeMotion(i/fps);
      travel += (next.travel-prev.travel)*distance;
      peak = Math.max(peak,next.height);
      assert.ok(next.height>=0 && next.travel>=prev.travel);
      if (prev.travel<1 && next.travel===1) {
        hits++;
        assert.equal(next.height,0);
        assert.ok(Math.abs(travel-2.92)<1e-6);
      }
    }
    assert.ok(peak>.81 && peak<=.831);
    assert.equal(hits,1);
  }
});

test('the descending strike brings both grips down from overhead to the ground at the damage frame', () => {
  const pos = new Vector3(), q = new Quaternion();
  for (const weaponForm of Object.keys(moves)) for (const left of [true,false]) {
    const pose = plungeMove({weaponForm,attack:{plunge:true}},left);
    sampleKeys(pose.keys,.45,pos,q);
    assert.ok(pos.y>1.8);
    sampleKeys(pose.keys,plunge.strikes[0].at,pos,q);
    assert.ok(pos.y<.85);
    const direction = new Vector3(0,0,1).applyQuaternion(q);
    assert.ok(direction.z>.76 && direction.y<-.35);
    if (weaponForm==='dual') assert.equal(pos.x>0,left);
  }
});
