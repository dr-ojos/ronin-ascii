import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { MeshStandardMaterial, Box3 } from 'three';
import { northernMoves, northernSites, northernPalette, northernHealth, northernReinforcements, northernWaves } from '../src/northern-bosses.ts';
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
  const {skyTempest,deepTomb,redEclipse}=northernMoves;
  assert.equal(skyTempest.next.motion,'flank');
  assert.equal(skyTempest.next.next.motion,'crush');
  assert.ok(deepTomb.fan===7 && deepTomb.next.next.innerRadius>3);
  assert.equal(redEclipse.next.spokes*redEclipse.next.next.turn,Math.PI);
  for(const chain of [skyTempest,deepTomb,redEclipse])assert.ok(chain.next.next.recovery>=2.5);
  for(const chain of [skyBreak,deepSink,redClock,skyTempest,deepTomb,redEclipse]){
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

test('Burst damage crosses just one gate per hit and phase III can die',()=>{
  for(const max of [100,617,103001]){
    for(const phase of [1,2,3]){
      assert.equal(northernHealth(max*.78,max,phase),max*.78);
      assert.equal(northernHealth(-max,max,phase),max*[0,.66,.33,-1][phase]);
    }
  }
});

test('Each northern occupation gets exactly three waves even after retreat or healing',()=>{
  const units=new Set();
  for(const {kind} of northernSites){
    const [opening,second,third]=northernWaves[kind];
    const camp={northernWave:1};
    assert.deepEqual([opening.length,second.length,third.length],[3,4,5]);
    assert.deepEqual(northernReinforcements(kind,1,camp),[]);
    assert.deepEqual(northernReinforcements(kind,2,camp),second);
    assert.deepEqual(northernReinforcements(kind,2,camp),[]);
    assert.deepEqual(northernReinforcements(kind,3,camp),third);
    for(const phase of [1,2,3])assert.deepEqual(northernReinforcements(kind,phase,camp),[]);
    const own=new Set([...opening,...second,...third]);
    assert.equal(own.size,2);
    for(const id of own)units.add(id);
    assert.deepEqual(northernReinforcements(kind,3,{}),[]);
  }
  assert.equal(units.size,6);
});
