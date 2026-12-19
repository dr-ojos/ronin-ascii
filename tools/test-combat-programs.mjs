import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { strikeMaterials } from '../src/strike-materials.ts';

test('a shader linked before the first strike keeps the same uniform dictionary', () => {
  const pool = strikeMaterials(1);
  const linked = pool.take({}, () => new THREE.ShaderMaterial());
  const dictionary = linked.uniforms;
  pool.release(linked);
  const live = { age: { value: 0 }, glow: { value: new THREE.Color(0xffcc22) } };
  const hit = pool.take(live, () => assert.fail('discarded the precompiled material'));
  assert.equal(hit, linked);
  assert.equal(hit.uniforms, dictionary);
  live.age.value = .3;
  assert.equal(dictionary.age.value, .3);
  assert.equal(dictionary.glow.value, live.glow.value);
  assert.equal(hit.uniformsNeedUpdate, true);
});

test('the sparse inverse in the GTAO and denoise shaders reconstructs perspective depth', () => {
  for (const aspect of [4/3, 16/9, 21/9]) {
    const camera = new THREE.PerspectiveCamera(42, aspect, .1, 260);
    for (const offset of [0, 11]) {
      camera.filmOffset = offset;
      camera.setViewOffset(aspect * 1080, 1080, offset, offset, aspect * 1080, 1080);
      const inv = camera.projectionMatrixInverse, m = inv.elements;
      for (const depth of [-1, -.3, 0, .96, .99999, 1]) {
        const clip = new THREE.Vector4(.57, -.83, depth, 1);
        const actual = new THREE.Vector4(
          m[0] * clip.x + m[12], m[5] * clip.y + m[13], m[14], m[11] * depth + m[15]);
        const reference = clip.applyMatrix4(inv);
        assert.ok(actual.sub(reference).length() < 1e-12);
      }
    }
  }
});
