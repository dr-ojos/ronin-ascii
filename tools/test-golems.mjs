import test from 'node:test';
import assert from 'node:assert/strict';
import { golemMoves, golems, isGolem } from '../src/golem-moves.ts';
import { planHorde, HORDE_BOSSES, HORDE_CAP } from '../src/hordes.ts';
import { enemyVoice } from '../src/enemy-voices.ts';

test('Each possessed golem family has one common and one deeper voiced sub-boss', () => {
  for(const wraith of [false,true]) {
    const pair=Object.keys(golems).filter(k=>k!=='mordrath' && golems[k].wraith===wraith);
    assert.equal(pair.length,2);
    const leader=pair.find(k=>golems[k].elite), common=pair.find(k=>!golems[k].elite);
    assert.ok(isGolem(leader)&&isGolem(common));
    for(const cue of ['alert','attack','fall']) {
      const a=enemyVoice(leader,cue,true), b=enemyVoice(common,cue,false);
      assert.equal(a.slot,b.slot);
      assert.ok(a.rate<b.rate);
    }
  }
  assert.ok(!isGolem('golem')); // companion
});

test('Common golems join distant waves without replacing the boss or displacing arachnids', () => {
  for(const kind of HORDE_BOSSES) for(const tier of [.15,.35,.8,1]) {
    const h=planHorde(tier,3,kind);
    const present=h.waves.flat().filter(isGolem);
    if(kind==='mordrath'){
      assert.deepEqual(present,h.waves.flat());
      assert.ok(present.every(k=>k==='mordrath'||!golems[k].elite));
      continue;
    }
    const expected=tier>=.35&&!['karvax','selyth','morveth','nayra'].includes(kind);
    assert.deepEqual(present,expected?['golemBrasa','golemAnima']:[]);
    assert.ok(h.waves.every(w=>w.length<=HORDE_CAP));
    assert.equal(h.waves.at(-1)[0],kind);
  }
});

test('Common attacks are individual beats, elite combos have a separate warning and counter window',()=>{
  for(const [id,attack] of Object.entries(golemMoves)) {
    for(let m=attack;m;m=m.next) {
      assert.ok(m.minWindup>=.6&&m.minWindup<m.windup,id);
      assert.ok(m.power>0&&m.power<=1.2);
      if(m.next)assert.ok(m.next.minWindup>=.8&&m.next.recovery>=1.7&&!m.next.next,id);
    }
  }
  for(const id of ['slagPunch','slagRush','soulSplinter','soulClaw']) assert.ok(!golemMoves[id].next);
  const orbit=golemMoves.soulJudgment.next;
  assert.equal(orbit.angle,Math.PI);
  assert.ok(orbit.innerRadius>2 && orbit.innerRadius<orbit.radius);
  assert.equal(golemMoves.furnaceRuin.motion,'vault');
  assert.equal(golemMoves.furnaceRuin.next.motion,'crush');
});
