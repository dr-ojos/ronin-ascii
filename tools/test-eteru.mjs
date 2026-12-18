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

test('Eteru needles and solid chips share a flight, expire on time and keep the same pattern on low quality',()=>{
  const full=burstGeometry(56),low=burstGeometry(22);
  for(const [name,attr] of Object.entries(low.attributes)) {
    assert.deepEqual(attr.array,full.attributes[name].array.subarray(0,attr.array.length));
  }
  const {flight,parcel}=full.attributes;
  assert.equal(full.index.count,42*6 + 14*24);
  let vertex = 0, index = 0;
  for(let particle=0;particle<56;particle++) {
    const i=vertex, chip=particle%4===0, vertices=chip ? 6 : 4, indices=chip ? 24 : 6;
    assert.ok(flight.getW(i)>=0 && flight.getW(i)+parcel.getX(i)<=1);
    assert.ok(parcel.getY(i)>0);
    const edges=new Map();
    for(let n=index;n<index+indices;n+=3) {
      const tri=full.index.array.subarray(n,n+3);
      assert.equal(new Set(tri).size,3);
      for(let j=0;j<3;j++){
        const a=tri[j],b=tri[(j+1)%3];
        assert.ok(a>=i && a<i+vertices);
        const key=[Math.min(a,b),Math.max(a,b)].join('/');
        edges.set(key,(edges.get(key)??0)+1);
      }
    }
    if(chip) {
      assert.equal(edges.size,12);
      assert.ok([...edges.values()].every(n=>n===2));
    }
    for(const attr of [flight,parcel]){
      const k=attr.itemSize;
      for(let j=i+1;j<i+vertices;j++)assert.deepEqual(attr.array.subarray(i*k,(i+1)*k),attr.array.subarray(j*k,(j+1)*k));
    }
    vertex+=vertices;index+=indices;
  }
  assert.equal(vertex,flight.count);
  full.dispose();low.dispose();
});
