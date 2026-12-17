import test from 'node:test';
import assert from 'node:assert/strict';
import { HORDE_BOSSES, HORDE_CAP, planHorde, nextWave, bossCall, legionCall, valleyLord, broodOf } from '../src/hordes.ts';
import { isLegion, legionMoves } from '../src/legion.ts';

const demons=['segadorAscua','lanceroFosa','lamiaLuto','arpiaHumo'];
test('Demon hordes mix the four new castes without changing specialist armies',()=>{
  for(const boss of HORDE_BOSSES)for(const tier of [.1,.5,1])for(const rank of [0,1,2,3]){
    const {waves}=planHorde(tier,rank,boss);
    if(broodOf(boss)||boss==='mordrath')assert.ok(!waves.flat().some(isLegion));
    else {
      for(const k of demons)assert.ok(waves.slice(0,3).flat().includes(k),boss+' needs '+k);
      assert.ok(waves.every(w=>w.length<=HORDE_CAP-3));
      assert.ok(waves[0].includes('desollado'));
    }
  }
});
test('The open pass alternates banners and all reinforcement sources share the same limits',()=>{
  assert.equal(valleyLord('vorag',.2),'kharven');
  assert.equal(valleyLord(undefined,.99),'naevira');
  for(const id of ['naevira','kharven']){
    assert.notEqual(valleyLord(id,.51),id);
    const h=planHorde(1,3,id);
    assert.deepEqual(legionCall(h,0,4),[]);
    while(h.reserves)nextWave(h,h.reserves,60);
    assert.equal(legionCall(h,9,4).length,1);
    assert.equal(legionCall(h,10,4).length,0);
    let called=1;
    for(let i=0;i<20;i++){
      const pack=i%2?legionCall(h,0,4):bossCall(h,0,3,22)??[];
      assert.ok(pack.every(k=>demons.includes(k)||k==='brasero'));
      called+=pack.length;
    }
    assert.equal(h.called,24);assert.equal(called,24);
  }
});
test('Three-beat finishers warn before each impact, then leave time to counter',()=>{
  for(const first of [legionMoves.bronzeTribute,legionMoves.thornWinter]){
    assert.ok(first.minWindup>.65&&first.next.minWindup>.65&&first.next.next.minWindup>.65);
    assert.ok(!first.next.next.next&&first.next.next.recovery>=2);
  }
  assert.ok(legionMoves.thornRing.innerRadius>2.5);
});
