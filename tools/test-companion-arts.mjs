import test from 'node:test';
import assert from 'node:assert/strict';
import { companionArts, chooseCompanionArt, inCompanionBlow } from '../src/companion-arts.ts';

test('All seven summons have an opener, an area response and a duel technique', () => {
  assert.deepEqual(Object.keys(companionArts).sort(), ['aguila','batallon','esqueleto','golem','leon','lobo','soldado']);
  const names = new Set();
  for (const book of Object.values(companionArts)) {
    assert.equal(book.length, 3);
    for (const art of book) {
      assert.ok(art.title && !names.has(art.title));
      names.add(art.title);
      assert.ok(art.blows.length);
      for (const b of art.blows) {
        assert.ok(b.wind > 0 && b.reach > 0 && b.power > 0);
        assert.ok(inCompanionBlow(b, b.reach, 0, .4));
        assert.ok(!inCompanionBlow(b, b.reach + .6, 0, .4));
        assert.ok(inCompanionBlow(b, b.reach + .6, 0, 1.2));
      }
    }
    assert.ok(inCompanionBlow(book[1].blows[0], 0, -2, .35));
    assert.ok(inCompanionBlow(book[1].blows[0], 0, 2, .35));
  }
});

test('Range, groups and wounds select the opening. Subsequent choices rotate', () => {
  assert.equal(chooseCompanionArt(0, true, true, true), 0);
  assert.equal(chooseCompanionArt(0, false, true, false), 1);
  assert.equal(chooseCompanionArt(0, false, false, true), 2);
  for (let mask = 0; mask < 7; mask++) {
    for (const far of [true, false]) for (const group of [true, false]) {
      const choice = chooseCompanionArt(mask, far, group, false);
      assert.equal(mask & (1 << choice), 0);
    }
  }
});

test('Fissures strike in a corridor, bites face forward and roars reach behind', () => {
  const fissure = companionArts.golem[0].blows[0];
  assert.ok(inCompanionBlow(fissure, 5, 1, .3));
  assert.ok(!inCompanionBlow(fissure, 5, 2, .3));
  assert.ok(!inCompanionBlow(fissure, -1, 0, .3));
  assert.ok(!inCompanionBlow(companionArts.lobo[2].blows[0], -1, 0, .3));
  assert.ok(inCompanionBlow(companionArts.leon[1].blows[0], -4, 0, .3));
});
