import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial } from 'three';
import { scorpionSculpt } from '../src/scorpion-sculpt.ts';
import { pincerRows, scorpionMoves } from '../src/scorpion-moves.ts';
import { pickHordeBoss, HORDE_LORDS, planHorde, nextWave, bossCall, SCORPION_ESCORT_CAP, SCORPION_CALL_LIMIT } from '../src/hordes.ts';

test('Eight articulated legs, independent claws and the right number of stings per lord', () => {
  for (const twin of [false,true]) {
    const spawn = scorpionSculpt(twin);
    const a=spawn(new MeshStandardMaterial()), b=spawn(new MeshStandardMaterial());
    const names=Object.keys(a.rig), geometry=a.mesh.geometry;
    assert.equal(names.filter(n=>n.startsWith('hip')).length,8);
    assert.equal(names.filter(n=>n.startsWith('knee')).length,8);
    assert.equal(names.filter(n=>n.startsWith('finger')).length,2);
    assert.equal(names.filter(n=>n.startsWith('sting')).length,twin?2:1);
    assert.equal(a.mesh.geometry,b.mesh.geometry);
    assert.notEqual(a.mesh.skeleton,b.mesh.skeleton);
    assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count));
    assert.ok(geometry.attributes.skinIndex.array.every(i=>i<names.length));
    assert.ok(geometry.attributes.uv.array.every(f=>f>=0 && f<=1));
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  }
});

test('The salvos straddle the target with a safe lane even after a flank', () => {
  const move=scorpionMoves.twinStings, target={x:5,z:-3};
  assert.equal(move.layout,'pincers');
  for (const yaw of [0,.3,Math.PI/2,4.78]) {
    const zones=pincerRows(target,yaw,move.radius);
    assert.equal(zones.length,6);
    for (const [i,p] of zones.entries()) {
      const lateral=(p.x-target.x)*Math.cos(yaw)-(p.z-target.z)*Math.sin(yaw);
      assert.ok((i<3?-lateral:lateral)>move.radius+.5);
    }
  }
  assert.equal(move.next.layout,'single');
  assert.ok(move.next.minWindup>.7);
});

test('Scorpion bosses can lead distant hordes and leave a recovery after the third blow', () => {
  for (const [id,move] of [['karvax',scorpionMoves.calderaMaul],['selyth',scorpionMoves.hiveSentence]]) {
    const tier=HORDE_LORDS[id].tier;
    assert.ok(Array.from({length:100},(_,i)=>pickHordeBoss(tier,undefined,i/100)).includes(id));
    for (const hit of [move,move.next,move.next.next]) assert.ok(hit.minWindup>=.8);
    assert.ok(move.next.next.recovery>=2);
    assert.equal(move.next.next.next,undefined);
  }
});

test('Scorpion bosses leave room to dodge and can only call their own brood', () => {
  for (const id of ['karvax','selyth']) {
    const h = planHorde(1,3,id);
    while (h.reserves) nextWave(h,h.reserves+3,30);
    assert.ok(h.waves.at(-1).length - 1 + 3 <= SCORPION_ESCORT_CAP);
    assert.equal(bossCall(h,0,1,15),undefined);
    assert.equal(bossCall(h,SCORPION_ESCORT_CAP,1,5),undefined);
    for (const phase of [1,2,3]) {
      const pack = bossCall(h,0,phase,16);
      assert.deepEqual(pack,Array(2+phase).fill('escorpion'));
    }
    for (let i=0;i<10;i++) bossCall(h,0,3,20);
    assert.ok(h.called <= SCORPION_CALL_LIMIT);
    assert.equal(bossCall(h,0,3,20),undefined);
  }
});

test('Both broods keep their functional tail joints in a lighter mesh', () => {
  for (const twin of [false,true]) {
    const adult=scorpionSculpt(twin)(new MeshStandardMaterial());
    const brood=scorpionSculpt(twin,true)(new MeshStandardMaterial());
    assert.deepEqual(Object.keys(brood.rig),Object.keys(adult.rig));
    assert.ok(brood.mesh.geometry.index.count < adult.mesh.geometry.index.count*.35);
    assert.ok(brood.mesh.geometry.attributes.position.array.every(Number.isFinite));
  }
  for (const kind of ['karvax','selyth']) assert.equal(HORDE_LORDS[kind].own,'escorpion');
});
