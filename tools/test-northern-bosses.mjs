import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { MeshStandardMaterial, Box3 } from 'three';
import { northernMoves, northernSites, northernPalette } from '../src/northern-bosses.ts';
import { inNorth, inland, provinceAt } from '../src/frontier.ts';
import { styles } from '../src/lord-styles.ts';

test('Three distinct northern branches have room for a fight and its chest',()=>{
  const provinces=new Set();
  for(const {kind,x,z,facing} of northernSites){
    provinces.add(provinceAt(x,z));
    assert.ok(inNorth(x,z) && inland(x,z)>55);
    assert.ok(inland(x-11*Math.sin(facing),z-11*Math.cos(facing))>40);
    assert.ok(styles[kind] && northernPalette[kind]);
  }
  assert.equal(provinces.size,3);
});

test('Each signature has a readable escape route and three independently timed hits',()=>{
  const {skyBreak,deepSink,redClock}=northernMoves;
  assert.equal(skyBreak.motion,'vault');
  assert.equal(skyBreak.next.layout,'cross');
  assert.equal(skyBreak.next.next.fan,3);
  assert.ok(deepSink.pull>0 && deepSink.next.innerRadius>3);
  assert.ok(redClock.angle*2 < redClock.next.turn);
  assert.equal(redClock.spokes*redClock.next.turn,Math.PI);
  for(const chain of [skyBreak,deepSink,redClock]){
    let count=0;
    for(let move=chain;move;move=move.next){
      assert.equal(move.color,chain.color);
      assert.ok(move.windup>=move.minWindup && move.minWindup>=.75);
      assert.ok(++count<=3);
    }
    assert.equal(count,3);
  }
});

test('Each original skin has valid joints, visible inlay and a separate pose for each instance',async()=>{
  const {module:{sculptNorthern}}=await runnerImport('./src/northern-sculpt.ts');
  const material=new MeshStandardMaterial();
  for(const {kind} of northernSites){
    const make=sculptNorthern(kind),{mesh,rig}=make(material), other=make(material);
    assert.equal(mesh.geometry,other.mesh.geometry);
    assert.notEqual(rig.body,other.rig.body);
    const {attributes:a,index}=mesh.geometry;
    assert.ok(index.array.every(i=>i<a.position.count));
    assert.ok(a.skinIndex.array.every(i=>i<mesh.skeleton.bones.length));
    for(const attr of Object.values(a))assert.ok(attr.array.every(Number.isFinite));
    const finishes=new Set();
    for(let i=0;i<a.plating.count;i++)finishes.add(a.plating.getX(i));
    for(const id of [0,1,2,5,6])assert.ok(finishes.has(id));
    const box=new Box3().setFromObject(mesh,true);
    assert.ok(box.max.y>2.8 && box.min.y>0,kind);
    assert.ok(mesh.skeleton.bones.length>=10 && index.count/3<65000);
    mesh.geometry.dispose();
    mesh.skeleton.dispose();
    other.mesh.skeleton.dispose();
  }
  material.dispose();
});
