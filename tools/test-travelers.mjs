import test from 'node:test';
import assert from 'node:assert/strict';
import { travelerStock } from '../src/traveler-gear.ts';
import { trades, armStroke, strikeHand } from '../src/traveler-combat.ts';

test('Road merchants have persistent, individual stock and both legendary slots', () => {
  const stock = Array.from({length:158},(_,i)=>travelerStock(i));
  for (const get of [s=>s.traveler,s=>s.weapon.name,s=>s.armor.name,s=>s.weapon.glow,s=>s.goods.map(g=>g.id).sort().join()]) {
    assert.equal(new Set(stock.map(get)).size,stock.length);
  }
  const ids = new Set();
  stock.forEach((s,i)=>{
    assert.deepEqual(s,travelerStock(i));
    assert.equal(s.weapon.form,trades[i%3].blade);
    assert.ok(s.armor.hero && s.armor.look);
    for (const item of [s.weapon,s.armor]) {
      assert.equal(item.tier,3);
      assert.equal(item.traveler,s.traveler);
      assert.ok(item.price>=30000);
      assert.ok(!ids.has(item.id));
      ids.add(item.id);
    }
  });
});

test('Dagger contacts match consecutive strokes from opposite arms', () => {
  const trade=trades.find(t=>t.blade==='dual');
  for (const special of [false,true]) {
    const {hits}=special?trade.special:trade.normal;
    assert.equal(hits.length,special?4:2);
    hits.forEach((time,i)=>{
      const side=strikeHand(i);
      assert.equal(side,i%2?-1:1);
      assert.equal(armStroke(trade,special,side,time).power,1);
      assert.equal(armStroke(trade,special,-side,time).power,0);
    });
  }
});

test('Each weapon finishes within its interval and stays under one damage per second on average', () => {
  for (const {normal,special,interval} of trades) {
    for (const move of [normal,special]) {
      assert.ok(move.duration<interval);
      for(const t of move.hits) assert.ok(t>0 && t<1);
    }
    assert.ok((2*normal.damage*normal.hits.length+special.damage*special.hits.length)/(3*interval)<1);
  }
});
