import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, MeshPhysicalMaterial, ShaderLib } from 'three';
import { weather, rewear } from '../src/weathering.ts';

function shaders(mat) {
  const source = mat.isMeshPhysicalMaterial ? ShaderLib.physical : ShaderLib.standard;
  const shader = { vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: {} };
  mat.onBeforeCompile(shader);
  return shader;
}

test('each finish adds relief once, after the normal map, with oxidation limited to metal', () => {
  const keys = new Set();
  for (const kind of ['lacquer', 'metal', 'cloth', 'leather', 'bone', 'wood']) {
    const mat = weather(new MeshStandardMaterial(), kind);
    weather(mat, kind);
    const { fragmentShader: fs } = shaders(mat);
    keys.add(mat.customProgramCacheKey());
    assert.equal(fs.match(/float wHeight\s*=/g)?.length, 1);
    assert.equal(fs.match(/vec3 wSlope\s*=/g)?.length, 1);
    assert.ok(fs.indexOf('float wHeight') < fs.indexOf('#include <normal_fragment_maps>'));
    assert.ok(fs.indexOf('#include <normal_fragment_maps>') < fs.indexOf('vec3 wSlope'));
    assert.ok(fs.indexOf('vec3 wSlope') < fs.indexOf('#include <lights_physical_fragment>'));
    assert.equal(fs.includes('metalnessFactor = mix('), kind === 'metal');
  }
  assert.equal(keys.size, 6);
});

test('rewear restores a cloned leather finish without sharing its uniforms', () => {
  const original = weather(new MeshPhysicalMaterial(), 'leather', { scale: 26, grime: .27, under: 0x794523 });
  const copy = rewear(original.clone());
  const a = shaders(original), b = shaders(copy);
  assert.equal(b.fragmentShader, a.fragmentShader);
  assert.equal(copy.customProgramCacheKey(), original.customProgramCacheKey());
  assert.equal(b.uniforms.uWearScale.value, 26);
  assert.equal(b.uniforms.uWearUnder.value.getHex(), 0x794523);
  b.uniforms.uWearGrime.value = 0;
  assert.equal(a.uniforms.uWearGrime.value, .27);
});
