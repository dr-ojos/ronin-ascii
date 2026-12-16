import test from 'node:test';
import assert from 'node:assert/strict';
import { KillStreak } from '../src/kill-streak.ts';

test('multiple eliminations in one frame advance every tier, with no cap', () => {
  const streak = new KillStreak();
  assert.equal(streak.grade, undefined);
  const changes = [];
  for (let i = 1; i <= 30; i++) {
    const old = streak.grade;
    streak.record();
    if (old !== streak.grade) changes.push([streak.count, streak.grade.label]);
  }
  assert.deepEqual(changes, [
    [1, '¡Bien!'], [2, '¡Genial!'], [4, '¡Excelente!'],
    [7, '¡Imparable!'], [10, '¡Máster!'], [15, '¡Leyenda!']
  ]);
  assert.equal(streak.count, 30);
});

test('a kill during the fade refills the timer, a late kill starts over', () => {
  const streak = new KillStreak();
  streak.record();
  streak.update(4.75);
  assert.equal(streak.fraction, .05);
  streak.record();
  assert.equal(streak.count, 2);
  assert.equal(streak.fraction, 1);
  streak.update(5);
  assert.equal(streak.count, 0);
  assert.equal(streak.fraction, 0);
  streak.record();
  assert.equal(streak.count, 1);
  streak.reset();
  assert.equal(streak.count, 0);
  assert.equal(streak.remaining, 0);
});
