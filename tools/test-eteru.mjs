import test from 'node:test';
import assert from 'node:assert/strict';
import { strokeGeometry, burstGeometry } from '../src/eteru-geometry.ts';

test('Eteru sword trails keep each lane continuous and separate at both detail levels',()=>{
  for(const [steps,lanes] of [[40,3],[96,5]]) {
    const g=strokeGeometry(steps,lanes);
    const p=g.attributes.position, indices=g.index.array;
    assert.equal(p.count,(steps+1)*lanes*2);
    assert.equal(indices.length,steps*lanes*6);
    for(let i=0;i<indices.length;i+=6) {
      const lane=Math.floor(i/(6*steps));
      for(const j of indices.subarray(i,i+6)){
        assert.equal(p.getZ(j),lane);
        assert.ok(p.getX(j)>=0 && p.getX(j)<=1);
        assert.equal(Math.abs(p.getY(j)),1);
      }
    }
    g.dispose();
  }
});

test('Eteru splinters share a flight per quad, expire on time and preserve the same pattern on low quality',()=>{
  const full=burstGeometry(56),low=burstGeometry(22);
  for(const [name,attr] of Object.entries(low.attributes)) {
    assert.deepEqual(attr.array,full.attributes[name].array.subarray(0,attr.array.length));
  }
  const {flight,parcel}=full.attributes;
  assert.equal(full.index.count,56*6);
  for(let i=0;i<flight.count;i+=4) {
    assert.ok(flight.getW(i)>=0 && flight.getW(i)+parcel.getX(i)<=1);
    assert.ok(parcel.getY(i)>0);
    for(const attr of [flight,parcel]){
      const k=attr.itemSize;
      for(let j=i+1;j<i+4;j++)assert.deepEqual(attr.array.subarray(i*k,(i+1)*k),attr.array.subarray(j*k,(j+1)*k));
    }
  }
  full.dispose();low.dispose();
});
