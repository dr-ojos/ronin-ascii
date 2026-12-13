import test from 'node:test';
import assert from 'node:assert/strict';
import { lairPack, spreadSpawn } from '../src/lair-packs.ts';

test('wild packs scale by distance without displacing the original defenders', () => {
  const base = Object.freeze(['oni', 'kensei', 'escudero']);
  for (const [tier, count] of [[0,2],[.299,2],[.3,3],[.649,3],[.65,4],[1,4]]) {
    for (let i=0; i<100; i++) {
      const pack = lairPack(base, i/100, tier);
      assert.equal(pack.length, count);
      assert.ok(pack.includes('goblin'));
      assert.ok(pack.filter(k => k === 'chamanGoblin').length <= 1);
      if (tier < .2) assert.deepEqual(pack, ['goblin','goblin']);
    }
  }
});

test('fixed garrisons get a pair and ranged squads avoid stacking casters', () => {
  assert.deepEqual(lairPack(['oni'], .4), ['goblin','chamanGoblin']);
  assert.deepEqual(lairPack(['hechicero','arquero'], .4), ['goblin','kabuto']);
  for (let i=0; i<100; i++) {
    const pack = lairPack(['arana','piromante'], i/100, 1);
    assert.ok(!pack.includes('chamanGoblin'));
  }
});

test('crowded lairs retain the best legal spot if full spacing is unavailable', () => {
  const placed = [{x:0,z:0}];
  const best = spreadSpawn(placed, i => ({x: [0,1.8,4,.8][i%4], z:0}), x => x < 3);
  assert.equal(best.x,1.8);
  assert.equal(placed.length,2);
  const next = spreadSpawn(placed, i => ({x:i ? 4 : 1.8,z:0}));
  assert.equal(next.x,4);
});
