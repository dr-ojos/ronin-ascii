import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { riseFromSeal, SHADOW_RISE, summonSeal } from '../src/summon-seal.ts';
import { SHADOW_CYAN } from '../src/shadow-bonds.ts';

import { elements } from '../src/melee-elements.ts';
import { aura, elementalStreams } from '../src/companion-aura.ts';

const fire = elements.find(e => e.id === 'fuego');

function summon(scale, hpBarY, altitude, color) {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ color }));
  root.add(ring);
  const seal = summonSeal(root, ring, hpBarY * .72, 1, altitude > 0);
  const shards = root.children.find(o => o.isInstancedMesh);
  const ground = -2.18;
  let y = -Infinity;
  for (const age of [0, .08, .38, SHADOW_RISE, SHADOW_RISE + .05]) {
    riseFromSeal({ root, ring, hpBarY }, ground, age, altitude);
    seal.update(age, false);
    assert.ok(root.position.y >= y);
    y = root.position.y;
    assert.ok(Math.abs(ring.getWorldPosition(new THREE.Vector3()).y - ground - .06 * scale) < 1e-6);
    assert.equal(shards.count, age < SHADOW_RISE ? 24 : 9);
    assert.equal(shards.material.color.getHex(), color);
    if (age === 0) assert.ok(y + hpBarY * scale <= ground + 1e-6);
  }
  assert.equal(y, ground + altitude);
  seal.dispose();
  assert.deepEqual(root.children, [ring]);
}

test('Wolf pack, lion, skeleton and golem emerge without lifting the seal', () => {
  for (const [scale, height] of [[.73, 1.72], [.73 * .93, 1.72], [1.08, 1.96], [1, 2.18], [1.14, 3.58]])
    summon(scale, height, 0, fire.glow);
});
test('Eagle clears the same seal and reaches cruise altitude', () => summon(1.08, .96, 3.4, fire.glow));
test('Boss seals keep their own cyan palette', () => {
  assert.notEqual(fire.glow, SHADOW_CYAN);
  summon(1.22, 2.43, 0, SHADOW_CYAN);
});

test('A live summon changes its trim, seal and streams together without recreating materials', () => {
  const root = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(), aura.tint(new THREE.MeshBasicMaterial()));
  const eye = aura.tint(new THREE.MeshBasicMaterial(), 'edge');
  const seal = summonSeal(root, ring, 1.2, .9);
  const shards = root.children.find(o => o.isInstancedMesh);
  const streams = elementalStreams(.9, 1.2, false, .5);
  const u = streams.mesh.material.uniforms;
  const seen = new Set();
  for (const e of elements) {
    aura.sync(e);
    seal.update(.4, false);
    assert.equal(shards.material.color.getHex(), e.glow);
    assert.equal(ring.material.color.getHex(), e.glow);
    assert.equal(eye.color.getHex(), e.edge);
    assert.equal(u.glow.value.getHex(), e.glow);
    assert.equal(u.edge.value.getHex(), e.edge);
    seen.add(u.style.value);
    assert.equal(streams.mesh.material.version, 0);
  }
  assert.equal(seen.size, elements.length);
  seal.dispose();
  streams.mesh.material.dispose();
  ring.geometry.dispose();
  ring.material.dispose();
  eye.dispose();
});
