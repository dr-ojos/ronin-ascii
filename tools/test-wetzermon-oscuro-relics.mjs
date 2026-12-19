import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eclipseArmor, eclipseKatana, eclipseDrop, thunderArmor, thunderKatana, duelPrize } from '../src/wetzermon-relics.ts';

test('Dark duel rolls 15% for the blade and 10% for the chest, excluding reserved rewards', () => {
  for (const [kind, percent] of [['weapon', 15], ['armor', 10]]) {
    let count = 0;
    for (let i = 0; i < 10000; i++) {
      if (eclipseDrop(kind, false, i / 10000)) count++;
      assert.equal(eclipseDrop(kind, true, i / 10000), false);
    }
    assert.equal(count, percent * 100);
    assert.equal(eclipseDrop(kind, false, percent / 100), false);
  }
  assert.equal(duelPrize(() => false, 0).id, thunderKatana.id);
  assert.equal(duelPrize(() => false, 0.99).id, thunderArmor.id);
});

test('Dark relics outperform the white set at the same level', () => {
  // both blades share base damage, but the dark one tempers up to a higher ceiling
  assert.equal(eclipseKatana.dmg, thunderKatana.dmg);
  assert.equal(thunderKatana.maxDmg, 19.2);
  assert.equal(eclipseKatana.maxDmg, 23);
  for (const stat of ['reach', 'charge', 'daze']) assert.ok(eclipseKatana[stat] > thunderKatana[stat]);
  assert.ok(eclipseKatana.speed < thunderKatana.speed);
  for (const stat of ['hp', 'guard', 'regen', 'run']) assert.ok(eclipseArmor[stat] > thunderArmor[stat]);
  assert.ok(eclipseArmor.dash < thunderArmor.dash);
  assert.equal(eclipseArmor.guard, 0.75);
  assert.equal(eclipseArmor.fullSuit, 'wetzermonOscuro');
});

test('Dark relics have unique inventory portraits and are excluded from the shop', () => {
  for (const [folder, item, white] of [['armas', eclipseKatana, thunderKatana], ['armaduras', eclipseArmor, thunderArmor]]) {
    assert.equal(item.bossDrop, true);
    assert.notEqual(item.id, white.id);
    const portrait = id => readFileSync(new URL('../public/inventory/' + folder + '/' + id + '.webp', import.meta.url));
    const file = portrait(item.id);
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
    assert.equal(file.equals(portrait(white.id)), false);
  }
});
