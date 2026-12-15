// node --experimental-strip-types --test tools/test-foe-scaling.mjs
// The oni follow the level only (Diablo 4 style). These tests pit the curves against the power a ronin of each
// level usually has — attributes spent sensibly, the level's perks and the gear within reach — and keep the
// common oni a real fight without turning them into sponges.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foeDmgAt, foeGearAt, foeHpAt, foeRankAt, foeRecoveryAt, foeXpAt } from '../src/foe-scaling.ts';

const pointsAt = l => 2 * (l - 1) + 3 * Math.floor(l / 10);
const levelHp = l => (l - 1) + 3 * Math.floor(l / 10);
const lerp = (tab, l) => {
  for (let i = 1; i < tab.length; i++) {
    const [a, va] = tab[i - 1], [b, vb] = tab[i];
    if (l <= b) return va.map((v, k) => v + (vb[k] - v) * (l - a) / (b - a));
  }
  return tab.at(-1)[1];
};
// blade damage × temper, and armour life and guard, a ronin usually carries at that level
const BLADE = [[1, [1]], [10, [1.4]], [20, [2.2]], [30, [3.2]], [50, [4.2]], [70, [4.6]], [85, [5.8]], [100, [7.2]]];
const ARMOUR = [[1, [0, 0]], [10, [28, 0.12]], [20, [55, 0.22]], [30, [95, 0.32]], [50, [130, 0.38]], [70, [150, 0.42]], [100, [170, 0.45]]];
function ronin(l) {
  const p = pointsAt(l);
  const fuerza = Math.min(50, Math.round(p * 0.45)), vigor = Math.min(50, Math.round(p * 0.3)), temple = Math.min(50, Math.round(p * 0.25));
  const crit = 0.05 + (l >= 10 ? 0.08 : 0), critMult = l >= 65 ? 2.5 : 1.75;
  const [blade] = lerp(BLADE, l), [armourHp, guard] = lerp(ARMOUR, l);
  return {
    offense: (1 + 0.02 * fuerza) * (l >= 100 ? 1.15 : 1) * (1 + crit * (critMult - 1)) * blade,
    endurance: (110 + levelHp(l) + 2 * vigor + armourHp + (l >= 100 ? 25 : 0)) / ((1 - guard) * (1 - 0.006 * temple) * (l >= 80 ? 0.88 : 1))
  };
}
const start = ronin(1);
const LEVELS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

test('a common oni still takes most of the blows it took at level 1, never far more', () => {
  for (const l of LEVELS) {
    const blows = foeHpAt(l) / (ronin(l).offense / start.offense);
    assert.ok(blows >= 0.62 && blows <= 1.15, `level ${l}: ${blows.toFixed(2)} of the blows`);
  }
});

test('the ronin grows a little tougher than the common oni hit, but they still hurt', () => {
  for (const l of LEVELS) {
    const hits = (ronin(l).endurance / start.endurance) / (foeDmgAt(l) / foeRecoveryAt(l));
    assert.ok(hits >= 1 && hits <= 1.6, `level ${l}: endures ${hits.toFixed(2)} times as long`);
  }
});

test('elites and bosses keep their former strength against a well-equipped ronin', () => {
  for (const l of [1, 25, 50, 100]) {
    const n = l - 1, gear = Math.min(3, 0.1 * n);
    assert.equal(foeGearAt(l), gear);
    assert.ok(Math.abs(foeHpAt(l, true) - (1 + 0.024 * n + 0.00014 * n * n) * (1 + 0.16 * gear)) < 1e-9);
    assert.ok(Math.abs(foeDmgAt(l, true) - (1 + 0.016 * n + 0.00007 * n * n) * (1 + 0.11 * gear)) < 1e-9);
  }
});

test('every curve starts at 1 and only climbs with the level', () => {
  for (const elite of [false, true]) {
    assert.equal(foeHpAt(1, elite), 1);
    assert.equal(foeDmgAt(1, elite), 1);
    for (let l = 2; l <= 100; l++) {
      assert.ok(foeHpAt(l, elite) > foeHpAt(l - 1, elite));
      assert.ok(foeDmgAt(l, elite) > foeDmgAt(l - 1, elite));
      assert.ok(foeRankAt(l) >= foeRankAt(l - 1));
    }
  }
});

test('a common kill gives more experience with the level, so the longer fights still pay', () => {
  for (const l of LEVELS) {
    // experience per second of fighting against what it was before the steeper curve (elites: the old one)
    const pace = foeXpAt(l) / (foeHpAt(l) / foeHpAt(l, true));
    assert.ok(pace >= 0.85 && pace <= 1.4, `level ${l}: ${pace.toFixed(2)} of the former pace`);
    assert.ok(foeXpAt(l) > foeXpAt(l - 1));
  }
  assert.equal(foeXpAt(1), 1);
});
