import test from 'node:test';
import assert from 'node:assert/strict';
import { planHorde, bossCall, nextWave, HORDE_LORDS, CALL_LIMIT } from '../src/hordes.ts';
import { silkKnots, spiderMoves } from '../src/spider-moves.ts';

test('Spider matriarchs bring their own brood in all waves and every call', () => {
  for(const boss of ['morveth','nayra']) {
    assert.equal(HORDE_LORDS[boss].form,'spider');
    for(const [tier,rank] of [[HORDE_LORDS[boss].tier,0],[1,3]]) {
      const h=planHorde(tier,rank,boss);
      while(h.reserves) {
        const wave=nextWave(h,h.reserves,30);
        assert.ok(wave.filter(kind=>kind==='arana').length>=6);
        assert.ok(!wave.includes('desollado'));
      }
      for(let phase=1;phase<=3;phase++) {
        const pack=bossCall(h,0,phase,15);
        assert.ok(pack.every(k=>k==='arana'));
        assert.equal(pack.length,phase+3);
      }
      for(let i=0;i<20;i++)bossCall(h,0,3,20);
      assert.ok(h.called<=CALL_LIMIT);
      assert.equal(bossCall(h,0,3,20),undefined);
    }
  }
});

test('Seven silk knots surround the locked target but leave six escape paths', () => {
  const {radius}=spiderMoves.abyssKnots;
  const target={x:9,z:-4};
  for(const yaw of [0,.81,2.8,-.73]) {
    const knots=silkKnots(target,yaw,radius);
    assert.equal(knots.length,7);
    assert.deepEqual(knots[0],target);
    for(let i=0;i<6;i++) {
      const a=yaw+(i+.5)*Math.PI/3;
      for(const p of knots.slice(1)){
        const across=(p.x-target.x)*Math.cos(a)-(p.z-target.z)*Math.sin(a);
        assert.ok(Math.abs(across)>radius+.46);
      }
    }
  }
});

test('Both final combos signal three strikes, avoid chaining snares and allow a counter', () => {
  const {widowFeast,voidLoom}=spiderMoves;
  assert.equal(widowFeast.motion,'vault');
  assert.equal(voidLoom.motion,'flank');
  assert.equal(voidLoom.next.layout,'silk');
  assert.equal(widowFeast.next.next.motion,'crush');
  for(const entry of Object.values(spiderMoves)) {
    let depth=0;
    for(let move=entry;move;move=move.next) {
      assert.ok(++depth<=3);
      assert.ok(move.windup>move.minWindup && move.minWindup>=.65);
      if(move.effect==='web')assert.ok(depth===1&&!move.next);
      if(depth===3)assert.ok(move.recovery>=2 && move.minWindup>=1);
    }
  }
});
