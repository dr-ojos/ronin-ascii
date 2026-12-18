// Run with node --experimental-strip-types --test tools/test-combat.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { DASH_TIME, DASH_SPEED, rushStep, stopBeforeTarget, attackForm, attackMove, sweeps, moves, plunge, plungeDistance, plungeMotion, projectedReach, followDistance } from '../src/combat-moves.ts';
import { attackPose, cutWindow, stepTravel } from '../src/attack-timing.ts';
import { sampleKeys, sampleScalar, plungeMove, sweepMove, weaponGrips, offhandGrip } from '../src/weapon-poses.ts';

test('Elemental extension favours short blades without inverting weapon range', () => {
  assert.equal(moves.katana[0].reach + projectedReach(-.2), 3.8);
  const bases = [-.4, -.2, -.17, 0, .05, .3, .58, 1.2, 1.6, 2, 2.5];
  for (const [i,base] of bases.entries()) {
    const r = projectedReach(base);
    assert.ok(r > base && r <= base + 1.2);
    if (i) assert.ok(r > projectedReach(bases[i-1]));
  }
});

test('Light cuts close the gap only at distance and preserve space for longer weapons', () => {
  assert.equal(followDistance(1.6, 3.8), 0);
  assert.equal(followDistance(3.5, 5.3), 0);
  assert.equal(followDistance(4.05, 3.8), .6);
  assert.ok(Math.abs(followDistance(2.7, 3.8)-.3)<1e-8);
});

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


test('J has its own timing, poses and attack radius on every weapon', () => {
  const silhouettes = new Set(), timings = new Set();
  for (const form of Object.keys(moves)) {
    const j = attackMove(form, 'sweep', 2);
    assert.equal(j, sweeps[form]);
    assert.notEqual(j, moves[form][2]);
    assert.equal(j.strikes[0].arc, Math.PI);
    assert.ok(j.reach > 0 && j.lunge === 0);
    assert.ok(j.strikes.reduce((sum,s) => sum+s.power,0) < plunge.strikes[0].power);
    timings.add(j.strikes.map(s => s.at).join(','));
    const pose = sweepMove({ weaponForm: form, attack: { sweep: true } });
    silhouettes.add(JSON.stringify(pose.keys));
    for (const strike of j.strikes) {
      const p = attackPose(strike.at,j);
      assert.equal(p,strike.at);
      assert.equal(cutWindow(p,j),1);
      const pos = new Vector3(), q = new Quaternion();
      sampleKeys(pose.keys,p,pos,q);
      assert.ok(Number.isFinite(pos.length()) && Math.abs(q.length()-1)<1e-6);
    }
    for (let i=0; i<3; i++) assert.equal(attackMove(form,'light',i),moves[form][i]);
    assert.equal(attackMove(form,'heavy',3),moves[form][3]);
    assert.equal(attackMove(form,'combined',3),plunge);
  }
  assert.equal(silhouettes.size,8);
  assert.equal(timings.size,8);
});

test('J finishes in front with a rapier, crosses duals, and dazes with a staff', () => {
  const thrust = sweeps.rapier.strikes[1];
  assert.ok(thrust.arc < Math.PI/4);
  const get = (weaponForm, t, left=false) => {
    const pose = sweepMove({weaponForm,attack:{sweep:true}},left);
    const pos = new Vector3();
    sampleKeys(pose.keys,t,pos,new Quaternion());
    return pos;
  };
  assert.ok(get('rapier',thrust.at).z>.65);
  const [a,b] = sweeps.dual.strikes;
  assert.ok(get('dual',a.at).y < get('dual',a.at,true).y);
  assert.ok(get('dual',b.at).y > get('dual',b.at,true).y);
  assert.ok(sweeps.staff.strikes[1].daze > sweeps.staff.strikes[0].daze);
  assert.ok(sweeps.cleaver.strikes[0].quake);
});

test('single blades sharing the katana model can use different J, K and L attacks', () => {
  const styles = ['katana','sakura','nodachi','susanoo','dao-tigre'].map(id => attackForm(id));
  assert.deepEqual(styles,['katana','rapier','odachi','cleaver','broad']);
  assert.equal(attackForm('sakura','dual'),'dual');
  assert.equal(attackForm('eclipse-jinwoo','katana'),'katana');
  for (const [key,i] of [['sweep',2],['light',0],['heavy',3]]) {
    assert.equal(new Set(styles.map(form => attackMove(form,key,i))).size,styles.length);
  }
});


test('L covers one dash before first contact regardless of weapon speed and frame rate', () => {
  for (const chain of Object.values(moves)) {
    const heavy = chain[3];
    assert.equal(heavy.lunge,0,'the old attack step must not stack with the dash');
    for (const speed of [.45,.8,1,1.38]) {
      const contact = heavy.duration*speed*heavy.strikes[0].at;
      const duration = Math.min(DASH_TIME,contact);
      for (const fps of [20,30,60,144]) {
        let distance = 0;
        for (let frame=0; frame<Math.ceil(contact*fps); frame++) {
          distance += rushStep(frame/fps,1/fps,duration);
        }
        assert.ok(Math.abs(distance-3.6)<1e-8);
        assert.ok(Math.abs(distance-DASH_TIME*DASH_SPEED)<1e-8);
        assert.equal(rushStep(contact,.05,duration),0);
      }
    }
  }
});

test('L brakes before a target in its lane and ignores enemies behind or to the side', () => {
  assert.equal(stopBeforeTarget(.9,-1,0,1),.9);
  assert.equal(stopBeforeTarget(.9,.5,2,1),.9);
  assert.equal(stopBeforeTarget(.9,.65,0,1),0);
  for (const fps of [20,60,144]) {
    let distance=0;
    for (let frame=0; frame<Math.ceil(DASH_TIME*fps); frame++) {
      const step=rushStep(frame/fps,1/fps,DASH_TIME);
      distance+=stopBeforeTarget(step,2.8-distance,.1,1);
    }
    assert.ok(Math.abs(distance-1.76)<1e-8);
  }
});
