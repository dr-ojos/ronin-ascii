import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { specialGeometry } from '../src/special-geometry.ts';

for(const id of ['guadanas','aliento','geiser','cadena','prision']) {
  test(id+' has a reusable indexed mesh and a HUD icon',()=>{
    const geo = specialGeometry(id);
    assert.equal(geo,specialGeometry(id));
    assert.ok(geo.boundingSphere.radius>0);
    for(const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite));
    assert.ok(geo.index.array.every(i=>i<geo.attributes.position.count));
    const icon = readFileSync(new URL('../public/inventory/habilidades/'+id+'.webp',import.meta.url));
    assert.equal(icon.toString('ascii',8,12),'WEBP');
  });
}
