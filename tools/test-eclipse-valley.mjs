import test from 'node:test';
import assert from 'node:assert/strict';
import { GATE_Z, NORTH_END, cutRoad, inValley, northRoad, sideRoad, trackDistance, worldEdge } from '../src/eclipse-valley.ts';

test('the closed pass blocks the approach and both flanks', () => {
  for (let x=-130; x<=130; x++) {
    const p={x,z:GATE_Z-25};
    worldEdge(p,1250,false);
    assert.ok(Math.hypot(p.x,p.z)<=1250.00001 && !inValley(p.x,p.z));
  }
});
test('the open route can be walked in either direction and branches on the valley floor', () => {
  const walk = (x,z) => {
    const p={x,z};
    worldEdge(p,1250,true);
    assert.deepEqual(p,{x,z});
    assert.ok(trackDistance(x,GATE_Z-z)<1e-9);
  };
  for (let t=-147; t<=114; t+=.25) walk(northRoad(t),GATE_Z-t);
  for (let x=-89; x<=89; x+=.25) walk(x,GATE_Z-sideRoad(x));
  for (let t=114; t>=-147; t-=.25) walk(northRoad(t),GATE_Z-t);
  assert.ok(cutRoad(1.02)<cutRoad(0) && cutRoad(0)<cutRoad(5.3));
});
test('opening the pass does not open the rest of the mountain ring', () => {
  for(const p of [{x:23,z:-1251},{x:0,z:1500},{x:1500,z:0},{x:-200,z:-1345}]) {
    worldEdge(p,1250,true);
    assert.ok(Math.hypot(p.x,p.z)<=1250.00001);
  }
  const p={x:0,z:-1450};
  worldEdge(p,1250,true);
  assert.equal(p.z,NORTH_END);
});
