import assert from 'node:assert/strict';
import test from 'node:test';
import { fusionIds, learnFusion, mixtures } from '../src/fusion-techniques.ts';
import { specialGeometry } from '../src/special-geometry.ts';

test('unique pairs and one triple, learned once with exact inventory costs', () => {
  const recipes = new Set();
  for (const id of fusionIds) {
    const recipe = mixtures[id], learned = ['rayo'];
    recipes.add([...recipe].sort().join());
    assert.equal(new Set(recipe).size,recipe.length);
    const parts = {pluma:2,meteorito:2,escama:2};
    for (const key of recipe) {
      const incomplete = {...parts,[key]:0}, before = {...incomplete};
      assert.equal(learnFusion(id,incomplete,learned),'missing');
      assert.deepEqual(incomplete,before);
      assert.deepEqual(learned,['rayo']);
    }
    assert.equal(learnFusion(id,parts,learned),'ok');
    assert.equal(learnFusion(id,parts,learned),'known');
    assert.deepEqual(learned,['rayo',id]);
    for (const key in parts) assert.equal(parts[key],recipe.includes(key)?1:2);
  }
  assert.equal(recipes.size,4);
});

test('new contours are finite and shared between casts', () => {
  for (const id of [...fusionIds,'viento','feijian','espectros','iai','sutras']) {
    const g = specialGeometry(id);
    assert.equal(g,specialGeometry(id));
    assert.ok(g.boundingSphere.radius>0);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  }
});
