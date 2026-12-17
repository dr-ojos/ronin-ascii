import test from 'node:test';
import assert from 'node:assert/strict';
import { forgeRift, titanMoves } from '../src/mordrath.ts';
import { planHorde, nextWave, bossCall, golemCall, pickHordeBoss, GOLEM_CALL_LIMIT, GOLEM_ESCORT_CAP } from '../src/hordes.ts';

test('Only common golems march with Mórdrath and all reinforcements share a limit',()=>{
  const draws=tier=>Array.from({length:500},(_,i)=>pickHordeBoss(tier,undefined,i/500));
  assert.ok(!draws(.349).includes('mordrath') && draws(.35).includes('mordrath'));
  const h=planHorde(.65,2,'mordrath');
  const ordinary=k=>k==='golemBrasa'||k==='golemAnima';
  assert.ok(h.waves.slice(0,-1).flat().every(ordinary));
  assert.ok(h.waves.at(-1).slice(1).every(ordinary));
  assert.equal(bossCall(h,0,3,20),undefined);
  while(h.reserves)nextWave(h,h.reserves,30);
  assert.equal(bossCall(h,GOLEM_ESCORT_CAP,3,99),undefined);
  assert.equal(golemCall(h,GOLEM_ESCORT_CAP-1,4).length,1);
  const pack=golemCall(h,1,4);
  assert.ok(pack.every(ordinary) && new Set(pack).size===2);
  assert.equal(bossCall(h,0,3,.01),undefined);
  for(let i=0;i<12;i++)assert.ok((bossCall(h,0,3,40)??[]).every(ordinary));
  assert.equal(h.called,GOLEM_CALL_LIMIT);
  assert.deepEqual(golemCall(h,0,3),[]);
});

test('The six pools leave an open path between the two banks in every direction',()=>{
  const {radius:r,next}=titanMoves.titanCrucible;
  assert.equal(next.fan,5);
  for(const yaw of [0,Math.PI/2,1.37,-2.1]){
    const at={x:11,z:-7};
    const pools=forgeRift(at,yaw,r);
    assert.equal(pools.length,6);
    const projection=p=>((p.x-at.x)*Math.cos(yaw)-(p.z-at.z)*Math.sin(yaw));
    assert.equal(pools.filter(p=>projection(p)>0).length,3);
    assert.ok(pools.every(p=>Math.abs(projection(p))>r+1));
  }
});

test('Eclipse warns before each hit and gives time to exit the safe centre',()=>{
  const leap=titanMoves.titanEclipse, nova=leap.next, collapse=nova.next;
  assert.equal(leap.motion,'vault');
  assert.ok(nova.innerRadius>3 && nova.radius>nova.innerRadius*2);
  assert.ok(!collapse.innerRadius && collapse.radius>nova.innerRadius);
  assert.ok(collapse.minWindup>1.2 && collapse.recovery>=3);
  for(const first of Object.values(titanMoves)){
    let n=0;
    for(let m=first;m;m=m.next){
      assert.ok(++n<=3 && m.windup>m.minWindup && m.minWindup>=.8);
      assert.ok(m.power>0 && m.power<=1.2);
    }
  }
});
