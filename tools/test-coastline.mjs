import test from 'node:test';
import assert from 'node:assert/strict';
import { HALF, SIZE, TOP, DEPTH, inNorth,southernRegions,FRONTIER,coastDistance,divideWeight, inland, constrainFrontier, provinces } from '../src/frontier.ts';
import { encodeFog, decodeFog, mergeFogs } from '../src/map-memory.ts';

test('every mainland region connects to the starting clearing on the exploration grid', () => {
  const n = SIZE / 4;
  const grid = new Uint8Array(n*DEPTH/4);
  const index = (x,z) => Math.floor((z+TOP)/4)*n + Math.floor((x+HALF)/4);
  for (let j=0; j<DEPTH/4; j++) for (let i=0; i<n; i++) {
    if (inland(4*i+2-HALF,4*j+2-TOP) >= 0) grid[j*n+i] = 1;
  }
  const stack = [index(0,0)];
  while (stack.length) {
    const p = stack.pop();
    if (grid[p] !== 1) continue;
    grid[p] = 2;
    stack.push(p-n,p+n,p-1,p+1);
  }
  for (const [id,,x,z] of provinces.concat(southernRegions)) assert.equal(grid[index(x,z)],2,id);
  assert.equal(grid.includes(1),false,'isolated explorable cells');
});

test('crossing an irregular edge slides locally, even around concave headlands', () => {
  for (let x=-HALF; x<HALF; x+=2) for (let z=-TOP; z<HALF; z+=2) {
    const d = inland(x,z);
    if (d < -10 || d >= 0) continue;
    const p = {x,z};
    constrainFrontier(p);
    assert.ok(inland(p.x,p.z) >= 0 && Math.hypot(x-p.x,z-p.z)<20, [x,z].join(','));
  }
});

test('old fog stays at its original world coordinates when merged with frontier discoveries', () => {
  const old = new Uint8Array(700*700), n = SIZE/4, offset = (n-700)/2;
  old[0] = 255; old[350*700+370] = 170; old[old.length-1] = 85;
  const fresh = new Uint8Array(n*n);
  fresh[19*n+10] = 255;
  const result = new Uint8Array(n*n);
  assert.ok(decodeFog(mergeFogs(encodeFog(old),encodeFog(fresh),result.length),result));
  assert.equal(result[offset*n+offset],255);
  assert.equal(result[(350+offset)*n+370+offset],170);
  assert.equal(result[(699+offset)*n+699+offset],85);
  assert.equal(result[19*n+10],255);
  assert.equal(result[0],0);
});

test('the only shared border is the gate and the northern coast encloses about 12% more land',()=>{
  let a=0,b=0,gate=0;
  for(let z=-TOP+2;z<HALF;z+=4)for(let x=-HALF+2;x<HALF;x+=4){
    if(inland(x,z)<0)continue;
    const north=inNorth(x,z);
    if(north)b++;else a++;
    if(z> -1240||z< -2290)continue;
    for(const [u,v] of [[x+4,z],[x,z+4]]){
      if(inland(u,v)<0||inNorth(u,v)===north)continue;
      assert.ok(Math.abs(x)<9&&Math.abs(z+1250)<=4,[x,z]);
      gate++;
    }
  }
  assert.ok(gate>=1);
  assert.ok(b/a>1.11&&b/a<1.14);
});
test('pre-expansion discoveries survive the new northern rows',()=>{
  const old=new Uint8Array(1300*1300),newFog=new Uint8Array(SIZE*DEPTH/16);
  old[650*1300+650]=255;
  assert.ok(decodeFog(encodeFog(old),newFog));
  assert.equal(newFog[(TOP/4)*1300+650],255);
  assert.equal(newFog[650*1300+650],0);
});

test('the former strait is a ridge with open sea only beyond its headlands',()=>{
  for(const [x,z] of FRONTIER)assert.ok(coastDistance(x,z)>-5,'the coast must enclose the playable terrain');
  for(const x of [-1740,-1300,-950,-640,-350,350,640,950,1300,1560]){
    let ridge=0;
    for(let z=-2950;z<=-1670;z+=4){
      assert.ok(coastDistance(x,z)>0,[x,z]);
      if(inland(x,z)<-35 && divideWeight(x,z)>.9)ridge+=4;
    }
    assert.ok(ridge>95,'no mountain crest at '+x);
  }
  for(const x of [-2220,2200])assert.ok(coastDistance(x,-1930)<-60);
  for(let z=-1380;z>-1230;z++)assert.ok(inland(0,z)>0);
});
