// node --experimental-strip-types --test tools/test-ronin-maldito.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { roninTechniques as arts, RONIN_READS, readChanceFor } from '../src/ronin-techniques.ts';

test('every beat of his chains can be read, and each chain ends in an opening', () => {
  for (const [key, beats] of Object.entries({ iaiMaldito: 2, lunaSangrienta: 3, juicioMaldito: 2 })) {
    let move = arts[key];
    assert.ok(move.title, `${key} announces itself`);
    for (let i = 0; i < beats; i++) {
      assert.ok(move.minWindup >= .5 && move.windup >= move.minWindup, `${key} beat ${i + 1} gives time to react`);
      move.next ? assert.ok(move.recovery >= 1.3) : assert.ok(move.recovery >= 1.4, `${key} ends in a real opening`);
      if (!move.next) break;
      move = move.next;
    }
    assert.equal(move.next, undefined, `${key} has ${beats} beats`);
  }
});

test('the blood moon ends in its widest, hardest cut', () => {
  const first = arts.lunaSangrienta, last = first.next.next;
  assert.ok(last.radius > first.radius && last.angle > first.angle && last.power > first.power);
});

test('his counter is quick but still readable', () => {
  assert.ok(arts.roninCounter.minWindup >= .4);
  assert.ok(arts.roninCounter.windup < arts.lunaSangrienta.windup);
});

test('he grows sharper each phase, and pacing your cuts keeps his read in check', () => {
  for (const key of ['counterChance', 'readChance']) {
    const [a, b, c] = RONIN_READS[key];
    assert.ok(a < b && b < c, `${key} grows with the phase`);
  }
  for (const key of ['counterCd', 'readCd']) {
    const [a, b, c] = RONIN_READS[key];
    assert.ok(a > b && b > c, `${key} shortens with the phase`);
  }
  // two cuts and a pause are read at the base rate; a long string of cuts much more, never always
  for (let phase = 0; phase < 3; phase++) {
    assert.equal(readChanceFor(phase, 2), RONIN_READS.readChance[phase]);
    assert.ok(readChanceFor(phase, 5) > readChanceFor(phase, 3));
    assert.ok(readChanceFor(phase, 50) <= .85);
  }
});

test('he comes at your level or above it, never below', async () => {
  const { rollLevelBonus, RONIN_LEVEL } = await import('../src/ronin-techniques.ts');
  assert.equal(rollLevelBonus(0, .99), 0);
  assert.equal(rollLevelBonus(RONIN_LEVEL.same - 1e-9, .5), 0);
  assert.equal(rollLevelBonus(RONIN_LEVEL.same, 0), 1);
  assert.equal(rollLevelBonus(.99, .999999), RONIN_LEVEL.max);
  for (let i = 0; i < 2000; i++) {
    const b = rollLevelBonus();
    assert.ok(Number.isInteger(b) && b >= 0 && b <= RONIN_LEVEL.max);
  }
});

test('a long string of cuts pins him into his breaking wave; a few cuts do not', async () => {
  const { pinnedBy, RONIN_BREAK } = await import('../src/ronin-techniques.ts');
  for (let phase = 0; phase < 3; phase++) {
    const need = RONIN_BREAK.hits[phase];
    const flurry = Array.from({ length: need }, (_, i) => 10 + i * 0.3);
    const now = flurry[flurry.length - 1];
    assert.ok(pinnedBy(flurry, now, phase), `phase ${phase + 1}: ${need} quick cuts pin him`);
    assert.ok(!pinnedBy(flurry.slice(1), now, phase), `phase ${phase + 1}: one fewer does not`);
    // the same cuts, paced out past the window, never pin him
    const paced = Array.from({ length: need }, (_, i) => 10 + i * (RONIN_BREAK.window / (need - 1) + 0.2));
    assert.ok(!pinnedBy(paced, paced[paced.length - 1], phase));
  }
  // it comes sooner as the fight goes on, and the wave never reaches past a short throw
  assert.ok(RONIN_BREAK.cd[0] > RONIN_BREAK.cd[1] && RONIN_BREAK.cd[1] > RONIN_BREAK.cd[2]);
  assert.ok(RONIN_BREAK.push < RONIN_BREAK.radius && RONIN_BREAK.power < 0.5);
});
