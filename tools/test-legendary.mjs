// node --experimental-strip-types --test tools/test-legendary.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEGENDS, calamityPrize, legendChance, villageLegend } from '../src/legendary.ts';
import { moves } from '../src/combat-moves.ts';
import { createWeaponNotices, mergeNewWeapons } from '../src/weapon-rewards.ts';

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

test('Village chests split a single 5% chance among missing non-boss legends', () => {
  const lotus = 'loto-de-medianoche', crane = 'mil-grullas';
  assert.equal(villageLegend([], 0)?.id, lotus);
  assert.equal(villageLegend([], .025)?.id, crane);
  assert.equal(villageLegend([], .049999)?.id, crane);
  assert.equal(villageLegend([], .05), undefined);
  assert.equal(villageLegend([lotus], 0)?.id, crane);
  assert.equal(villageLegend([crane], .049999)?.id, lotus);
  assert.equal(villageLegend([lotus], .05), undefined);
  assert.equal(villageLegend([lotus, crane], 0), undefined);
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

test('All nine legends gain 30% base damage before tempering or situational bonuses', () => {
  const original = { eclipse: 3.18, storm: 2.86, forge: 3.72, winter: 3.12, serpent: 2.68,
    war: 3.36, void: 3.42, lotus: 2.92, crane: 3.65 };
  for (const w of LEGENDS) assert.ok(Math.abs(w.dmg - original[w.legend] * 1.3) < 1e-9, w.id);
});

test('Reward cards wait for combat, pause on interruptions and show each drop once', () => {
  const notices = createWeaponNotices();
  notices.enqueue('one');
  notices.enqueue('two');
  notices.enqueue('two');
  assert.equal(notices.update(25, true), undefined);
  assert.equal(notices.update(.01, false), 'one');
  assert.equal(notices.update(4, false), 'one');
  assert.equal(notices.update(30, true), undefined);
  assert.equal(notices.update(.5, false), 'one');
  assert.equal(notices.update(.6, false), 'two');
  assert.equal(notices.update(5, false), undefined);
  notices.enqueue('three');
  notices.reset();
  assert.equal(notices.update(.01, false), undefined);
});

test('Inspecting a reward dismisses only an already shown card', () => {
  const notices = createWeaponNotices();
  notices.enqueue('first');
  notices.enqueue('second');
  const seen = new Set(['first', 'second']);
  notices.dismissViewed(seen);
  assert.equal(notices.update(.01, false), 'first');
  notices.dismissViewed(seen);
  assert.equal(notices.update(.01, false), 'second');
});

test('New flags survive a vault merge until viewed and do not mark an old collection', () => {
  const previous = { weapons: ['katana'] };
  const earned = { weapons: ['katana', 'one', 'two'], newWeapons: ['two', 'one'] };
  const viewed = { ...earned, newWeapons: ['one'] };
  assert.deepEqual(mergeNewWeapons(previous, previous), []);
  assert.deepEqual(mergeNewWeapons(previous, earned), ['two', 'one']);
  assert.deepEqual(mergeNewWeapons(earned, viewed), ['one']);
  assert.deepEqual(mergeNewWeapons(viewed, earned), ['one']);
});
