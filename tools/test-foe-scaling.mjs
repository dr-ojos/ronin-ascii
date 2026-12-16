// node --experimental-strip-types --test tools/test-foe-scaling.mjs
// The oni follow the level only (Diablo 4 style). These tests pit the curves against the power a ronin of each
// level usually has — attributes spent sensibly, the level's perks and the gear within reach — and keep the
// common oni a real fight without turning them into sponges.
import test from 'node:test';
import assert from 'node:assert/strict';
import { expectedRoninAt, foeDmgAt, foeGearAt, foeHpAt, foeRankAt, foeRecoveryAt, foeXpAt, powerScale } from '../src/foe-scaling.ts';

const ronin = expectedRoninAt;
const start = ronin(1);
const LEVELS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150];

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
    for (let l = 2; l <= 150; l++) {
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

test('a foe that answers your power grows with it, but never below its level and never without limit', () => {
  assert.equal(powerScale(0.6, 3), 1);
  assert.equal(powerScale(1.8, 3), 1.8);
  assert.equal(powerScale(5, 3), 3);
  for (let l = 2; l <= 150; l++) {
    assert.ok(expectedRoninAt(l).offense >= expectedRoninAt(l - 1).offense);
    assert.ok(expectedRoninAt(l).endurance > expectedRoninAt(l - 1).endurance);
  }
  assert.equal(expectedRoninAt(1).endurance, 110);
});
