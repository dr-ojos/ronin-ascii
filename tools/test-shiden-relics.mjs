import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { shidenTreasure, shidenPlate, shidenBlade } from '../src/shiden-relics.ts';
import { weaponFall, LANDING } from '../src/weapon-fall.ts';

test('Only the two real Shidens roll a cache, with independent 5% chances', () => {
  for (const kind of ['shidenHielo', 'shidenFuego', 'kuro']) {
    assert.equal(shidenTreasure(kind, false, false, () => assert.fail('unexpected roll')), undefined);
  }
  for (const kind of ['shidenCarmesi', 'shidenNeon']) {
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) {
      const rolls = [i / 100, j / 100];
      const reward = shidenTreasure(kind, false, false, () => rolls.shift());
      counts[(reward?.armor ? 1 : 0) + (reward?.blade ? 2 : 0)]++;
    }
    assert.deepEqual(counts, [9025, 475, 475, 25]);
  }
});

test('Owned and pending items cannot duplicate or improve odds of the other piece', () => {
  const roll = (a, b, n) => shidenTreasure('shidenNeon', a, b, () => n);
  assert.deepEqual(roll(false, true, 0), {armor: true, blade: false});
  assert.deepEqual(roll(true, false, .049), {armor: false, blade: true});
  assert.equal(roll(true, false, .05), undefined);
  assert.equal(roll(true, true, 0), undefined);
});

test('Both relics have dedicated inventory art and are excluded from direct sales', () => {
  for (const [group, item] of [['armaduras', shidenPlate], ['armas', shidenBlade]]) {
    assert.ok(item.bossDrop);
    assert.ok(existsSync(new URL('../public/inventory/' + group + '/' + item.id + '.webp', import.meta.url)));
  }
});

test('Weapon accelerates, lands only once, and settles at the point at any frame rate', () => {
  const initial = weaponFall(0);
  assert.ok(weaponFall(LANDING / 2).height > initial.height / 2);
  for (const fps of [24, 30, 60, 144]) {
    let previous = initial, impacts = 0;
    for (let i = 1; i <= 3 * fps; i++) {
      const pose = weaponFall(i / fps);
      if (pose.landed && !previous.landed) impacts++;
      assert.ok(pose.height <= previous.height && pose.height >= 0);
      assert.equal(pose.height === 0, pose.landed);
      previous = pose;
    }
    assert.equal(impacts, 1);
    assert.equal(previous.twist, 0);
    assert.ok(Math.abs(previous.tilt) < 1e-8);
  }
});
