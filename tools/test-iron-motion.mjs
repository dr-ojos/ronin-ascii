import test from 'node:test';
import assert from 'node:assert/strict';
import { ironStep, ironStride } from '../src/iron-motion.ts';

test('Iron plants each sole over the same ground at walk, run and charge speeds', () => {
  for (const speed of [1, 3.3, 6.5, 13.5]) {
    const stride = ironStride(speed);
    const start = ironStep(0, stride);
    let peak = 0, contact = 0;
    for (let i = 0; i < 1000; i++) {
      const phase = i / 1000, foot = ironStep(phase, stride);
      if (foot.planted) {
        contact++;
        assert.ok(Math.abs(foot.reach + phase * stride - start.reach) < 1e-8);
        assert.equal(foot.pitch, 0);
        assert.equal(foot.lift, 0);
      }
      peak = Math.max(peak, foot.lift);
      assert.ok(Math.abs(foot.reach) < .91);
    }
    assert.ok(contact >= 200 && contact <= 510);
    assert.ok(peak > (speed > 10 ? .38 : .18));
    assert.ok(Math.abs(ironStep(1, stride).reach - start.reach) < 1e-8);
  }
});

test('The cutting edge leads the haft through release and follow-through', async () => {
  const { Euler, Quaternion, Vector3 } = await import('three');
  const { ironCut } = await import('../src/iron-motion.ts');
  for (const sweep of [false, true]) {
    let previous;
    for (let i=0;i<=100;i++) {
      const { yaw,pitch,roll }=ironCut(sweep,Math.min(1,i/70),Math.max(0,(i-70)/30));
      const grip=new Quaternion().setFromEuler(new Euler(pitch,yaw,0,'YXZ'))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),roll));
      const shaft=new Vector3(0,1,0).applyQuaternion(grip);
      const edge=new Vector3(-1,0,0).applyQuaternion(grip);
      if (previous) assert.ok(shaft.clone().sub(previous).normalize().dot(edge)>.999);
      if (i===70) assert.ok(sweep ? edge.x>.98 : edge.y<-.98);
      previous=shaft;
    }
  }
});
