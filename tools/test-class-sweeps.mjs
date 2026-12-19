import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { runnerImport } from 'vite';
import { attackMove, sweeps, sweepSchools } from '../src/combat-moves.ts';
import { attackPose, cutWindow } from '../src/attack-timing.ts';
import { sampleKeys, sampleScalar } from '../src/weapon-poses.ts';
import { sweepShape } from '../src/class-sweep-shapes.ts';

const { module: { sweepMove } } = await runnerImport('./src/class-sweep-motion.ts');
const { module: { xiaMove } } = await runnerImport('./src/xia-combat.ts');
const starters = { ronin:'katana', jinwoo:'katana', sohei:'staff', lumen:'dual', hwarang:'katana', igris:'broad', xia:'katana' };

test('J has seven distinct silhouettes, gestures, names and audio cues', () => {
  const shapes = new Set(), poses = new Set(), names = new Set(), cues = new Set();
  for (const [style,weaponForm] of Object.entries(starters)) {
    const input = { style,weaponForm,attack:{ sweep:true,draw:style==='xia',combo:2 } };
    poses.add(JSON.stringify(xiaMove(input) ?? sweepMove(input)));
    names.add(sweepSchools[style].name);
    cues.add(sweepSchools[style].cue);
    const geo = sweepShape(style);
    const count = geo.attributes.position.count;
    for (const attr of Object.values(geo.attributes)) {
      assert.equal(attr.count,count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(geo.index.array.every(i=>i<count));
    shapes.add(geo.attributes.position.array.join(','));
    if (style==='sohei' || style==='lumen') assert.ok(sweepShape(style,true).index.count<geo.index.count);
  }
  for (const set of [shapes,poses,names,cues]) assert.equal(set.size,7);
});

for (const style of Object.keys(starters)) test(style+' keeps weapon damage, reach and contact windows across all forms',()=>{
  for (const [weaponForm,base] of Object.entries(sweeps)) {
    const move = attackMove(weaponForm,'sweep',2,style);
    assert.equal(move.duration,base.duration);
    assert.equal(move.reach,base.reach);
    assert.equal(move.strikes.length,base.strikes.length);
    for (const [i,strike] of move.strikes.entries()) {
      assert.deepEqual(strike,{ ...base.strikes[i], at:strike.at });
      assert.equal(attackPose(strike.at,move),strike.at);
      assert.equal(cutWindow(strike.at,move),1);
    }
    for (const [kind,combo] of [['light',2],['heavy',3],['combined',3]]) {
      assert.equal(attackMove(weaponForm,kind,combo,style),attackMove(weaponForm,kind,combo));
    }
    for(const left of [false,true]) {
      const input={style,weaponForm,attack:{sweep:true,combo:2}};
      const pose=xiaMove(input,left) ?? sweepMove(input,left);
      for(const curve of Object.values(pose)) {
        if(!curve)continue;
        assert.equal(curve[0][0],0);
        assert.equal(curve.at(-1)[0],1);
        assert.ok(curve.every(([t],i)=>!i || curve[i-1][0]<t));
      }
      const v=new Vector3(), q=new Quaternion();
      for(let i=0;i<=60;i++) {
        const p=attackPose(i/60,move);
        sampleKeys(pose.keys,p,v,q);
        assert.ok(Number.isFinite(v.length()) && Math.abs(q.length()-1)<1e-6);
        for (const curve of [pose.lean,pose.twist,pose.spin,pose.rise]) if (curve) assert.ok(Number.isFinite(sampleScalar(curve,p)));
      }
    }
  }
});
