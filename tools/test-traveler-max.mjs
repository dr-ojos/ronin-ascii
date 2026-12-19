import test from 'node:test';
import assert from 'node:assert/strict';
import { drawMaxGear, travelerStock } from '../src/traveler-gear.ts';

const routes=Array.from({length:158},(_,i)=>({stock:travelerStock(i)}));

test('Four weapons and four armours are sold at max level by eight distinct travellers',()=>{
  const first=drawMaxGear(routes,[],()=>0);
  const last=drawMaxGear(routes,[],()=>.9999);
  assert.notDeepEqual(first,last);
  for(const draw of [first,last]) {
    assert.equal(draw.filter(id=>id.startsWith('ruta-filo-')).length,4);
    assert.equal(draw.filter(id=>id.startsWith('ruta-coraza-')).length,4);
    assert.equal(new Set(draw.map(id=>id.split('-').at(-1))).size,8);
  }
});

test('A legacy vault gets offers only on items it does not own, even when options are limited',()=>{
  const all=routes.flatMap(({stock:s})=>[s.weapon.id,s.armor.id]);
  assert.deepEqual(drawMaxGear(routes,all),[]);
  const remaining=[routes[0].stock.armor.id,routes[1].stock.weapon.id];
  const owned=all.filter(id=>!remaining.includes(id));
  assert.deepEqual(drawMaxGear(routes,owned).sort(),remaining.sort());
  assert.equal(drawMaxGear(routes.slice(0,1),[]).length,1);
});
