import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import { orbAscent, castPose, blastContains, BLAST_RADIUS, orbLanding, ORB_PITCH } from '../src/orb-motion.ts';
import { orbMove, sampleKeys } from '../src/weapon-poses.ts';

test('Space then Ñ uses the remaining double jump, never a third jump or a late press', () => {
  const g=26, speed=9.8, peak=speed**2/g;
  for (const delay of [0,.05,.15,.25,.32]) {
    const y=speed*delay-.5*g*delay**2;
    const t=orbAscent(delay*1000,320,speed-g*delay,y,peak,g);
    assert.ok(t>0 && Math.abs(y+.5*g*t*t-peak)<1e-8);
    assert.equal(castPose(t,t,t+.36),.62);
  }
  assert.equal(orbAscent(321,320,2,1,peak,g),0);
  assert.equal(orbAscent(200,-Infinity,4,1,peak,g),0);
  assert.equal(orbAscent(120,320,-1,1,peak,g),0);
  assert.equal(orbAscent(0,320,0,0,peak,g),0);
});

test('aerial shots fly at least 30° forward from vertical to the first surface', () => {
  const start = new Vector3(2, 4.7, -3);
  for (const face of [0, Math.PI/2, -Math.PI/3, Math.PI]) {
    const forward = new Vector3(Math.sin(face), 0, Math.cos(face));
    for (const floor of [() => 0, p => p.x * .15, p => p.z * -.2, () => 2]) {
      const hit = orbLanding(start, face, floor);
      assert.ok(Math.abs(hit.y - floor(hit) - .12) < .001);
      const path = hit.clone().sub(start);
      const angle = Math.atan2(path.dot(forward), -path.y);
      assert.ok(angle >= Math.PI/6 && Math.abs(angle + ORB_PITCH - Math.PI/2) < 1e-6);
      assert.ok(Math.abs(path.x * forward.z - path.z * forward.x) < 1e-6);
    }
  }
});

test('at release both hands aim along the flight path on a level or angled cast', () => {
  const pos = new Vector3(), q = new Quaternion();
  for (const weaponForm of ['katana','staff','dual','cleaver']) {
    for (const left of [true,false]) for (const orb of ['drop','forward']) {
      const pose=orbMove({weaponForm,attack:{orb}},left);
      sampleKeys(pose.keys,.62,pos,q);
      const dir=new Vector3(0,0,1).applyQuaternion(q);
      assert.ok(orb==='drop' ? Math.abs(Math.atan2(-dir.y,dir.z)-ORB_PITCH)<.01 : dir.z>.96);
      if (weaponForm==='dual') assert.equal(pos.x>0,left);
    }
    assert.equal(orbMove({weaponForm,attack:{plunge:true}}),undefined);
  }
});

test('the blast hits in all directions but excludes the floor below and distant targets', () => {
  for (let i=0; i<12; i++) {
    const a=Math.PI*i/6;
    assert.ok(blastContains(BLAST_RADIUS*Math.sin(a),.5,BLAST_RADIUS*Math.cos(a),1));
  }
  assert.equal(blastContains(0,0,BLAST_RADIUS+1,1),false);
  assert.equal(blastContains(0,-4,0,1),false);
});
