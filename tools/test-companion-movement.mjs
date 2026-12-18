import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approach, createFollow, followGround, followPatrol, formationPoint, guardPoint,
  PATROL_RATE, patrolPoint, patrolRate, separateFromHero, stepAside,
} from '../src/companion-movement.ts';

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

test('Pack mates and shadows start at different times and vary their pace even on a straight path', () => {
  for (const fps of [20, 60, 120]) {
    const starts = [];
    for (const [slot, member] of [[0,0], [0,1], [0,2], [2,0], [3,0], [4,0], [5,0], [6,0]]) {
      const hero = { ...center };
      const pos = formationPoint(hero, 0, slot, member, .55);
      let choice = 0, started = false;
      const f = createFollow(slot, member, 0, () => [.1, .3, .9, .9, .8, .4, .7, .1, .1, .2][choice++ % 10]);
      const gaps = [];
      for (let i = 0; i < fps * 10; i++) {
        hero.z += 5.6 / fps;
        const goal = formationPoint(hero, 0, slot, member, .55);
        followGround(f, pos, goal, hero, 0, 3.175, 5.6, 7.5, 12, 1 / fps);
        if (!started && f.speed > 0) { starts.push(i / fps); started = true; }
        if (i > 3 * fps) gaps.push(goal.z - pos.z);
      }
      assert.ok(Math.max(...gaps) - Math.min(...gaps) > 1);
      assert.ok(Math.max(...gaps) < 4);
    }
    assert.equal(starts.length, 8);
    assert.ok(Math.max(...starts) - Math.min(...starts) >= .1);
  }
});

test('Idle guards can look around without sliding and settle after a short walk', () => {
  const anchor = guardPoint(center, 0, 0);
  const pos = { ...anchor };
  const f = createFollow(0, 0, 0, () => .95);
  const tick = () => followGround(f, pos, anchor, center, 0, 3.085, 0, 8, 12, 1 / 60);
  for (let i = 0; i < 300; i++) tick();
  assert.deepEqual(pos, anchor);
  assert.ok(f.glance > .5);
  f.random = () => 0;
  for (let i = 0; i < 300; i++) {
    tick();
    assert.ok(distance(pos, center) >= 3.085);
    assert.ok(f.speed <= 2.8);
  }
  assert.ok(distance(pos, anchor) > .5);
  assert.equal(f.speed, 0);
});

test('A slow ally catches a sprinting hero after a large gap and stops once back', () => {
  for (const fps of [20, 60, 120]) {
    const hero = { ...center };
    const f = createFollow(1, 0, 0, () => .5);
    const pos = formationPoint(hero, 0, 1, 0, .86);
    pos.z += 16;
    for (let i = 0; i < fps * 12; i++) {
      const travel = i < 10 * fps ? 10 : 0;
      hero.z -= travel / fps;
      const goal = formationPoint(hero, 0, 1, 0, .86);
      followGround(f, pos, goal, hero, 0, 3.64, travel, 6.2, 12, 1 / fps);
      if (i === 10 * fps) assert.ok(distance(pos, goal) < 3);
      assert.ok(distance(pos, hero) >= 3.64);
    }
    assert.equal(f.speed, 0);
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
      let phase = 0;
      for (let i = 0; i < 12 * fps; i++) {
        const rate = patrolRate(i * dt);
        const goal = patrolPoint(center, 0, slot, phase, rate);
        phase += dt * rate;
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
