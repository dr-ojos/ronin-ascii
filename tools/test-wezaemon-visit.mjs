// node --experimental-strip-types --test tools/test-wezaemon-visit.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceVisit, planVisit } from '../src/wezaemon-visit.ts';

test('the retreat lottery is rolled per encounter, independent of frame rate and length', () => {
  const visits = Array.from({ length: 300 }, (_, i) => planVisit(i / 300, 0.5));
  assert.equal(visits.filter((v) => Number.isFinite(v.remaining)).length, 100);
  for (const duel of visits.slice(100)) {
    assert.equal(advanceVisit(duel, 3600, 1, false), undefined);
    assert.equal(duel.warned, false);
  }
});

test('a departing guardian gives one full warning, then waits for any attack or stun to end', () => {
  for (const duration of [0, 0.5, 1]) {
    const visit = planVisit(0.15, duration);
    assert.equal(visit.remaining, 25 + duration * 20);
    assert.equal(advanceVisit(visit, visit.remaining - 3.1, 500, false), undefined);
    assert.equal(advanceVisit(visit, 0.25, 500, false), 'warn');
    assert.equal(advanceVisit(visit, 2.95, 500, false), undefined);
    assert.equal(advanceVisit(visit, 0.15, 500, true), undefined);
    assert.equal(advanceVisit(visit, 2, 500, true), undefined);
    assert.equal(advanceVisit(visit, 0.1, 500, false), 'depart');
  }
});

test('lethal damage during the last warning takes precedence over withdrawal', () => {
  const visit = planVisit(0.12, 0);
  assert.equal(advanceVisit(visit, 22, 10, false), 'warn');
  assert.equal(advanceVisit(visit, 3, 0, false), undefined);
});
