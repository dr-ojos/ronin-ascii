import test from 'node:test';
import assert from 'node:assert/strict';
import { placeCoin } from '../src/traveler-pins.ts';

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
