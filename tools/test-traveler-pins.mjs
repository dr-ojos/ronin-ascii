import test from 'node:test';
import assert from 'node:assert/strict';
import { travelerStock } from '../src/traveler-gear.ts';
import { placeCoin, travelerMarker } from '../src/traveler-pins.ts';

test('Coins use the projected position on open ground and remain fully visible at the edges',()=>{
  assert.deepEqual(placeCoin(121,74,231,171,8,[],[]),{x:121,y:74});
  for (const x of [0,231]) for (const y of [0,171]) {
    const pin=placeCoin(x,y,231,171,8,[],[]);
    assert.ok(pin.x>=10 && pin.x<=221 && pin.y>=10 && pin.y<=161);
  }
});

test('Merchants meeting at a torii remain individually accessible and leave travel buttons free',()=>{
  const blocked=[{left:185,right:215,top:185,bottom:215},{left:226,right:390,top:184,bottom:216}];
  const placed=[];
  for(let i=0;i<8;i++){
    const pin=placeCoin(200,200,500,500,9,blocked,placed);
    assert.ok(pin);
    assert.ok(placed.every(p=>Math.hypot(pin.x-p.x,pin.y-p.y)>=21));
    for(const b of blocked) assert.ok(pin.x+9<b.left || pin.x-9>b.right || pin.y+9<b.top || pin.y-9>b.bottom);
    placed.push(pin);
  }
});

test('The atlas shows only unsold maximum offers while the minimap keeps its coins',()=>{
  const ordinary=travelerStock(0), sword=travelerStock(1), plate=travelerStock(2);
  const inventory={maxTravelerGear:[sword.weapon.id,plate.armor.id],owned:[],ownedArmor:[]};
  assert.equal(travelerMarker(ordinary,inventory,true),null);
  assert.equal(travelerMarker(ordinary,inventory,false),'traveler-coin');
  inventory.owned.push(plate.weapon.id);
  inventory.ownedArmor.push(sword.armor.id);
  for (const stock of [sword,plate]) {
    assert.equal(travelerMarker(stock,inventory,true),'traveler-star');
    assert.equal(travelerMarker(stock,inventory,false),'traveler-coin max-stock');
  }
  inventory.owned.push(sword.weapon.id);
  inventory.ownedArmor.push(plate.armor.id);
  for (const stock of [sword,plate]) {
    assert.equal(travelerMarker(stock,inventory,true),null);
    assert.equal(travelerMarker(stock,inventory,false),'traveler-coin');
  }
});
