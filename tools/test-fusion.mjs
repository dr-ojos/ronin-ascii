// node --experimental-strip-types --test tools/test-fusion.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { RARES, RARE_IDS, RARE_CHANCE, rollRare, isRare, fusedDmg, fusedSpeed, fusedReach } from '../src/rare-elements.ts';

test('each rare element maximises a different attribute', () => {
  assert.deepEqual(RARE_IDS.map(id => RARES[id].attr).sort(), ['alcance', 'filo', 'ritmo']);
  assert.ok(isRare('meteorito') && !isRare('hierro'));
});

test('damage reaches x20 and never lowers a relic with a higher ceiling', () => {
  assert.equal(fusedDmg(16), 20);
  assert.equal(fusedDmg(23), 23);
});

test('speed and reach beat the best temper plus refinements on every base', () => {
  for (const base of [.64, .8, 1, 1.32]) {
    const best = base * .78 * .875;
    assert.ok(fusedSpeed(base, best) < best);
    assert.ok(fusedSpeed(base, base) >= .42);
  }
  for (const base of [.9, 2, 3]) assert.ok(fusedReach(base, base + 1.1) > base + 1.1);
});

test('rare elements stay rare and all three can appear', () => {
  for (const [source, chance] of Object.entries(RARE_CHANCE)) {
    assert.equal(rollRare(source, () => chance), null);
    const seen = [0, .5, .9999].map(pick => { const rolls = [0, pick]; return rollRare(source, () => rolls.shift()); });
    assert.deepEqual(seen, RARE_IDS);
  }
});
