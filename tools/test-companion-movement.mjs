import test from 'node:test';
import assert from 'node:assert/strict';
import { approach, followPatrol, formationPoint, PATROL_RATE, patrolPoint, separateFromHero, stepAside } from '../src/companion-movement.ts';

const center = { x: 15, z: -5 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Both packs and all five boss shadows have separate places around the hero', () => {
  for (const yaw of [0, 1.4, -2.8, Math.PI]) {
    const group = [];
    for (const [slot, count, radius] of [[0, 3, .4], [1, 5, .55], ...[2,3,4,5,6].map(s => [s, 1, .55])]) {
      for (let m = 0; m < count; m++) {
        const p = formationPoint(center, yaw, slot, m, radius);
        const right = (p.x - center.x) * Math.cos(yaw) - (p.z - center.z) * Math.sin(yaw);
        if (slot <= 2) assert.ok((slot === 0 ? right : -right) > 2.5);
        assert.ok(distance(center, p) > 3.6);
        for (const other of group) assert.ok(distance(p, other) > 1.8);
        group.push(p);
      }
    }
  }
});

test('A companion returning from the opposite flank goes around the hero and settles', () => {
  for (const fps of [20, 60, 120]) {
    const pos = formationPoint(center, 0, 0, 0, .86);
    const goal = formationPoint(center, Math.PI, 0, 0, .86);
    for (let i = 0; i < 4 * fps; i++) {
      approach(pos, goal, center, Math.PI, 3.64, 6 / fps);
      assert.ok(distance(pos, center) > 3.639);
    }
    assert.ok(distance(pos, goal) < .001);
  }
});

test('Even a direct overlap after a dash separates to the assigned side', () => {
  for (const slot of [0, 1]) {
    const pos = { ...center };
    for (let i = 0; i < 12; i++) separateFromHero(pos, center, 0, slot, 3, .3);
    assert.equal(pos.x, center.x + (slot === 0 ? 3 : -3));
  }
});

test('Eagle keeps flying on its flank even at high frame rates', () => {
  for (const fps of [20, 60, 144]) {
    for (const slot of [0, 1]) {
      const dt = 1 / fps;
      const pos = patrolPoint(center, 0, slot, 0);
      const velocity = { x: 0, z: 0 };
      for (let i = 0; i < 12 * fps; i++) {
        const goal = patrolPoint(center, 0, slot, i * dt * PATROL_RATE);
        followPatrol(pos, velocity, goal, { x: 0, z: 0 }, 14.49, dt);
        assert.ok(Math.abs(pos.x - center.x) > 3);
        if (i > fps) assert.ok(Math.hypot(velocity.x, velocity.z) > 2.5);
      }
    }
  }
});

test('Running towards the eagle does not drag it through the hero', () => {
  const dt = 1 / 60;
  for (const sign of [1, -1]) {
    const hero = { ...center };
    const slot = sign === 1 ? 0 : 1;
    const pos = patrolPoint(hero, 0, slot, 0);
    const velocity = { x: 0, z: 0 };
    for (let i = 0; i < 600; i++) {
      const speed = { x: sign * (i >= 90 && i < 420 ? 10 : 0), z: 0 };
      hero.x += speed.x * dt;
      const goal = patrolPoint(hero, 0, slot, i * dt * PATROL_RATE);
      followPatrol(pos, velocity, goal, speed, 15.2, dt);
      assert.ok((pos.x - hero.x) * sign > 2.5);
    }
  }
});

test('A large companion in front steps aside, one behind stays in place', () => {
  const front = { x: center.x, z: center.z + 2.5 };
  const back = { x: center.x, z: center.z - 2.5 };
  for (let i = 0; i < 60; i++) {
    stepAside(front, center, 0, 0, .86, 4 / 60);
    stepAside(back, center, 0, 0, .86, 4 / 60);
  }
  assert.ok(front.x - center.x > 2);
  assert.equal(back.x, center.x);
});
