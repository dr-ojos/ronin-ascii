// node --experimental-strip-types --test tools/test-legendary.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEGENDS, calamityPrize, legendChance } from '../src/legendary.ts';
import { moves } from '../src/combat-moves.ts';

test('Each calamity has one exclusive prize and its own guarantee', () => {
  const bosses = ['gashadokuro','susanooTempestad','amaterasuCeniza','tsukuyomiHielo','orochiVeneno','bishamontenOro','kuroganeVacio'];
  assert.equal(LEGENDS.filter(w => w.bossDrop).length, bosses.length);
  for (const boss of bosses) {
    const prize = calamityPrize(boss);
    assert.ok(prize?.bossDrop, boss);
    assert.equal(prize.lv, undefined);
    assert.equal(prize.price, 0);
  }
  assert.equal(calamityPrize('kuro'), undefined);
  assert.deepEqual([0,1,2,3].map(legendChance), [.2,.2,1,1]);
});

test('Masa offers two endgame legends, separate from calamity drops', () => {
  const stock = LEGENDS.filter(w => !w.bossDrop);
  assert.deepEqual(stock.map(w => [w.lv, w.price]), [[80,68000],[100,98000]]);
  assert.ok(stock.every(w => !w.boss));
});

test('Distinct models, inventory portraits and compatible attack chains', () => {
  assert.equal(new Set(LEGENDS.map(w => w.id)).size, LEGENDS.length);
  assert.equal(new Set(LEGENDS.map(w => w.legend)).size, LEGENDS.length);
  for (const w of LEGENDS) {
    assert.equal(moves[w.form].length, 4);
    const image = readFileSync(new URL('../public/inventory/armas/' + w.id + '.webp', import.meta.url));
    assert.equal(image.toString('ascii',8,12), 'WEBP', w.id);
  }
});
