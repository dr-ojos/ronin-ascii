import assert from 'node:assert/strict';
import test from 'node:test';
import { fusionBase, fusionIds, learnFusion, mixtures, templeBases } from '../src/fusion-techniques.ts';
import { readFileSync } from 'node:fs';
import { specialGeometry } from '../src/special-geometry.ts';

test('each fusion has a unique recipe, learned once with exact inventory costs', () => {
  const recipes = new Set();
  for (const id of fusionIds) {
    const recipe = mixtures[id], learned = ['rayo'];
    const base = fusionBase(id);
    if (base) learned.push(base);
    const beforeLearning = [...learned];
    recipes.add([base,...[...recipe].sort()].join());
    assert.equal(new Set(recipe).size,recipe.length);
    const parts = {pluma:2,meteorito:2,escama:2};
    for (const key of recipe) {
      const incomplete = {...parts,[key]:0}, before = {...incomplete};
      assert.equal(learnFusion(id,incomplete,learned),'missing');
      assert.deepEqual(incomplete,before);
      assert.deepEqual(learned,beforeLearning);
    }
    assert.equal(learnFusion(id,parts,learned),'ok');
    assert.equal(learnFusion(id,parts,learned),'known');
    assert.deepEqual(learned,[...beforeLearning,id]);
    for (const key in parts) assert.equal(parts[key],recipe.includes(key)?1:2);
  }
  assert.equal(recipes.size,9);
});

test('the original four fusions still use materials alone', () => {
  assert.deepEqual(fusionIds.filter(id => !fusionBase(id)),['fenix','caldera','corona','solNegro']);
  assert.deepEqual(mixtures.fenix,['meteorito','pluma']);
  assert.deepEqual(mixtures.caldera,['meteorito','escama']);
  assert.deepEqual(mixtures.corona,['pluma','escama']);
  assert.deepEqual(mixtures.solNegro,['meteorito','pluma','escama']);
});

for (const [id,base] of Object.entries(templeBases)) {
  test(id+' requires '+base+' even with all materials, and keeps the base',()=>{
    const stock = {pluma:1,escama:1,meteorito:1}, parts = {...stock};
    const learned = Object.values(templeBases).filter(t=>t!==base);
    assert.equal(learnFusion(id,parts,learned),'locked');
    assert.deepEqual(parts,stock);
    assert.ok(!learned.includes(id));
    learned.push(base);
    assert.equal(learnFusion(id,parts,learned),'ok');
    assert.ok(learned.includes(base) && learned.includes(id));
    const icon=readFileSync(new URL('../public/inventory/habilidades/'+id+'.webp',import.meta.url));
    assert.equal(icon.toString('ascii',8,12),'WEBP');
  });
}

test('new contours are finite and shared between casts', () => {
  for (const id of [...fusionIds,'viento','feijian','espectros','iai','sutras']) {
    const g = specialGeometry(id);
    assert.equal(g,specialGeometry(id));
    assert.ok(g.boundingSphere.radius>0);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  }
});
