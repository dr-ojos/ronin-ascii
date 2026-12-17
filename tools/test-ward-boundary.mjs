import assert from 'node:assert/strict';
import test from 'node:test';
import { repelFromDome, WARD_SHARE } from '../src/ward-boundary.ts';

test('the two calamity shields double their previous health', () => {
  assert.deepEqual(WARD_SHARE, { 2: .22, 3: .28 });
});

const open = () => {};
const center = { x: 7, z: -13 };
const distance = (pos, from) => Math.hypot(pos.x - from.x, pos.z - from.z);

test('all party sizes clear the dome, including summons exactly at its center', () => {
  for (const scale of [2.35, 2.45, 2.68]) {
    const radius = 1.8 * scale;
    for (const body of [.4, .45, .55, .6, .95]) {
      const p = { ...center, y: 3 };
      assert.ok(repelFromDome(p, center, radius, body, body * 2, open));
      assert.ok(distance(p, center) >= radius + body);
      assert.equal(p.y, 3);
      const outside = { ...p };
      assert.equal(repelFromDome(p, center, radius, body, 0, open), false);
      assert.deepEqual(p, outside);
    }
  }
});

test('a moving shield blocks repeated dashes without dragging a retreating hero', () => {
  const p = { x: 6, z: 0 }, boss = { x: 0, z: 0 };
  for (let i = 0; i < 50; i++) {
    boss.x += .25;
    p.x -= 1.5;
    repelFromDome(p, boss, 5, .45, 0, open);
    assert.ok(p.x >= boss.x + 5.45);
  }
  const x = p.x;
  boss.x -= 2;
  repelFromDome(p, boss, 5, .45, 0, open);
  assert.equal(p.x, x);
});

test('the push slides along a wall and checks the terrain in small steps', () => {
  const p = { x: 1.9, z: 0 }, boss = { x: 0, z: 0 };
  let count = 0;
  const wall = (q, body, feet) => {
    assert.equal(feet, 1.5);
    assert.ok(q.x <= 2.25 + 1e-6);
    q.x = Math.min(q.x, 2.45 - body);
    count++;
  };
  repelFromDome(p, boss, 5, .45, 0, wall, 1.5);
  assert.ok(count > 10);
  assert.ok(p.x <= 2 && distance(p, boss) >= 5.45);
});
