import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone } from 'three';
import { golemMotion } from '../src/golem-motion.ts';

function rig(size, height) {
  const joint = (y = 0) => {
    const bone = new Bone();
    bone.position.y = y;
    return bone;
  };
  const leg = () => ({ hip:joint(), shin:joint(), ankle:joint() });
  const arm = () => ({ clavicle:joint(.74 * size), upper:joint(), fore:joint(), wrist:joint(), fingers:joint() });
  const body = {
    hips:joint(height), waist:joint(), chest:joint(), neck:joint(), head:joint(),
    legL:leg(), legR:leg(), armL:arm(), armR:arm()
  };
  return { ...body, step:golemMotion(body, size, height) };
}

test('The same gait drives both legs and opposite arms regardless of body size', () => {
  const a = rig(1, .96), b = rig(.75, 1.07);
  let left = false, right = false;
  for (let i=0; i<180; i++) {
    const input = { state:'idle', speed:3.8, moving:1 };
    for (const model of [a,b]) model.step(1/60,input);
    for (const side of ['L','R']) {
      for (const joint of ['hip','shin','ankle']) {
        const x = a['leg'+side][joint].rotation.x;
        assert.equal(x,b['leg'+side][joint].rotation.x);
      }
      assert.equal(a['arm'+side].upper.rotation.x,b['arm'+side].upper.rotation.x);
    }
    assert.ok(Math.abs(b.hips.position.y-1.07-(a.hips.position.y-.96)*.75)<1e-6);
    left ||= a.legL.hip.rotation.x>.38 && a.armL.upper.rotation.x<-.35;
    right ||= a.legR.hip.rotation.x>.38 && a.armR.upper.rotation.x<-.35;
  }
  assert.ok(left && right);
});

test('Hook, uppercut, ram and leap have distinct windups and recover to rest', () => {
  for(let style=0; style<4; style++){
    const m = rig(.8,1);
    function phase(state,frames,duration=frames){
      for(let i=1;i<=frames;i++) m.step(1/60,{
        moving:0, speed:0, state, attackStyle:style, attackProg:i/duration
      });
    }
    phase('windup',60);
    const l=m.armL.upper.rotation, r=m.armR.upper.rotation;
    if(style===0)assert.ok(r.x>.6 && l.x<-1);
    if(style===1)assert.ok(l.x>.7 && r.x<-1);
    if(style===2)assert.ok(l.x>.8 && r.x>.8);
    if(style===3)assert.ok(l.x<-2.7 && r.x<-2.7 && m.hips.position.y>1.35);
    phase('strike',6,15);
    assert.ok((style===1?l.x:r.x)<-.95);
    phase('idle',60);
    assert.ok(Math.abs(l.x+.06)<.001 && Math.abs(r.x+.06)<.001);
  }
});
