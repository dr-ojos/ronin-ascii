import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { duelPrize, thunderArmor, thunderKatana } from '../src/wetzermon-relics.ts';
import { shadowDef } from '../src/shadow-bonds.ts';

test('Wetzermon is excluded even when his appearance is not marked colossal', () => {
  assert.equal(
    shadowDef('wezaemon', {
      name: 'Wetzermon',
      scale: 2.01,
      boss: {},
      look: { weapon: 'sword' },
    }),
    undefined
  );
});

test('The first victory awards exactly one item with equal odds', () => {
  for (const roll of [0, 0.25, 0.49999, 0.5, 0.75, 0.99999]) {
    const prize = duelPrize(() => false, roll);
    assert.equal(prize.kind, roll < 0.5 ? 'weapon' : 'armor');
    assert.equal(prize.id, roll < 0.5 ? thunderKatana.id : thunderArmor.id);
  }
});

test('Owned or uncollected items are reserved and cannot drop twice', () => {
  for (const roll of [0, 0.5, 0.9999]) {
    assert.equal(duelPrize((p) => p.kind === 'weapon', roll).id, thunderArmor.id);
    assert.equal(duelPrize((p) => p.kind === 'armor', roll).id, thunderKatana.id);
    assert.equal(
      duelPrize(() => true, roll),
      undefined
    );
  }
});

test('Wetzermon awards a single full-body suit, independent of class gear and weapon', () => {
  assert.equal(thunderArmor.fullSuit, 'wetzermon');
  assert.equal(thunderArmor.classes, undefined);
  assert.equal(thunderArmor.hero, undefined);
  assert.equal(thunderArmor.look, undefined);
  assert.equal(duelPrize(() => false, 0.75).id, 'armadura-wetzermon');
});

test('Both duel relics are exclusive and have inventory portraits', () => {
  for (const [folder, item] of [
    ['armas', thunderKatana],
    ['armaduras', thunderArmor],
  ]) {
    assert.equal(item.bossDrop, true);
    const file = readFileSync(new URL('../public/inventory/' + folder + '/' + item.id + '.webp', import.meta.url));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  }
});
