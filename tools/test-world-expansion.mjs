import { lycaonSite } from '../src/lycaon-roaming.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { FRONTIER, HALF, SIZE, TOP, HOME, inNorth, southernRegions, constrainFrontier, inland, provinces } from '../src/frontier.ts';
import { encodeFog, decodeFog } from '../src/map-memory.ts';

test('the mainland includes the original basin, eight remote regions and a varied rim',()=>{
  let area=0;
  for(let x=-HALF+4;x<HALF;x+=8)for(let z=-HALF+4;z<HALF;z+=8){
    const d=inland(x,z);
    if(x*x+z*z<1249**2)assert.ok(d>=0);
    if(d>=0)area+=64;
  }
  assert.ok(area>14e6 && area<16e6);
  assert.equal(provinces.length,8);
  for(const [id,,x,z] of provinces){
    assert.ok(inland(x,z)>60,id);
    const p={x,z};constrainFrontier(p);assert.deepEqual(p,{x,z});
  }
  for(const [x,z] of FRONTIER)assert.ok(Math.abs(x)<HALF-100 && z> -TOP+100 && z<HALF-100);
  for(const [id,,x,z] of southernRegions)assert.ok(!inNorth(x,z)&&inland(x,z)>60,id);
  for(const [id,,x,z] of provinces)assert.ok(z<Math.min(...HOME.map(p=>p[1]))&&inNorth(x,z),id);
});

test('movement into a cliff resolves inland even along the indented bays',()=>{
  for(const [x,z] of FRONTIER){
    for(const delta of [-5,5]){
      const p={x:x+delta,z:z-delta};
      constrainFrontier(p);
      assert.ok(inland(p.x,p.z)>=-1e-5);
      assert.ok(Math.hypot(p.x-x,p.z-z)<24);
    }
  }
});

test('the hunt can reach the new highlands while respecting the actual cliffs',()=>{
  const spot=lycaonSite(-1100,-1700,0,1250,()=>true,()=>0,inland);
  assert.ok(spot && inland(spot.x,spot.z)>=38);
  assert.equal(lycaonSite(2500,2000,0,1250,()=>true,()=>0,inland),undefined);
});

test('a truncated exploration save leaves the current grid untouched',()=>{
  const old=encodeFog(new Uint8Array(700*700));
  const current=new Uint8Array((SIZE/4)**2).fill(17);
  assert.ok(!decodeFog(old.slice(0,-8),current));
  assert.ok(current.every(v=>v===17));
});
