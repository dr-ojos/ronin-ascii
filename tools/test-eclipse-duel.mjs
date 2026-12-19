import test from 'node:test';
import assert from 'node:assert/strict';
import { eclipseAction, eclipseBosses, eclipseHit, guardSpot } from '../src/eclipse-duel.ts';

const duel = () => ({kind: 'wezaemonOscuro', state: 'chase', phase: 1, hp: 51, maxHp: 100});

test('through level 70 every phase retains the original damage limits', () => {
  for (const phase of [1, 2, 3]) {
    const boss = { ...duel(), phase, eventPower: {lv: 70} };
    assert.equal(eclipseHit(boss, 20, 500), 5);
    assert.equal(eclipseHit(boss, 1200, 500), 40);
    assert.equal(eclipseHit(boss, 1200, 100), 8);
  }
});

test('dark damage grows with player level and phase, then stops at 105', () => {
  for (const phase of [1, 2, 3]) {
    const hit = (lv, damage) => eclipseHit({ ...duel(), phase, fixedLevel: 130, eventPower: {lv} }, damage, 500);
    for (const damage of [20, 1200]) {
      assert.ok(hit(71, damage) > hit(70, damage));
      assert.ok(hit(90, damage) > hit(71, damage));
      assert.ok(hit(105, damage) > hit(90, damage));
      assert.equal(hit(150, damage), hit(105, damage));
    }
    assert.ok(Math.abs(hit(105, 1200) - [0, 100, 110, 120][phase]) < 1e-6);
    assert.ok(Math.abs(hit(105, 20) - [0, 16, 17, 18][phase]) < 1e-6);
  }
});

test('only the summoned pair gets the lower cap, even on delayed hits', () => {
  const eclipseMaster = { ...duel(), phase: 2 };
  for (const kind of eclipseBosses) {
    assert.equal(eclipseHit({ kind, eclipseMaster }, 12, 200), 3);
    assert.equal(eclipseHit({ kind, eclipseMaster }, 500, 200), 10);
    assert.equal(eclipseHit({ kind }, 500, 200), 500);
  }
  assert.equal(eclipseHit({ kind: 'wezaemon' }, 500, 200), 500);
  assert.equal(eclipseHit(undefined, 500, 200), 500);
});

test('only dark Wetzermon must stop at half life, including a lethal hit', () => {
  const boss = duel();
  assert.equal(eclipseAction(boss, false), undefined);
  for (const hp of [50, 17, 0, -1000]) {
    assert.equal(eclipseAction({...boss, hp}, false), 'summon');
    assert.equal(eclipseAction({...boss, hp, kind: 'wezaemon'}, false), undefined);
    assert.equal(eclipseAction({...boss, hp, phase: 2}, false), undefined);
  }
});

test('only defeating both summoned bosses releases the shield, in either order', () => {
  assert.deepEqual(eclipseBosses, ['enma', 'yukiOnna']);
  for (const first of [0, 1]) {
    const eclipseGuards = eclipseBosses.map(kind => ({kind, hp: 100}));
    const boss = {...duel(), phase: 2, hp: 0, eclipseGuards};
    assert.equal(eclipseAction(boss, false), 'hold');
    eclipseGuards[first].hp = 0;
    assert.equal(eclipseAction(boss, false), 'hold');
    assert.equal(eclipseAction(boss, true), 'reset');
    eclipseGuards[1-first].hp = -1;
    assert.equal(eclipseAction(boss, false), 'release');
  }
});

test('both guards spawn apart, outside the dome and within the pass', () => {
  const camp = {x: 0, z: -1244, leash: 18};
  for (const x of [0, 17, -17]) {
    const boss = {...duel(), camp, g: {position: {x, z: camp.z}}};
    const player = {x: 0, z: -1239};
    const wall = p => { p.z = Math.max(p.z, -1249); };
    const left = guardSpot(boss, player, -1, wall);
    const right = guardSpot(boss, player, 1, wall, left);
    for (const p of [left, right]) {
      assert.ok(Math.hypot(p.x - x, p.z - camp.z) >= 5);
      assert.ok(Math.hypot(p.x, p.z - camp.z) < camp.leash);
    }
    assert.ok(Math.hypot(left.x-right.x, left.z-right.z) >= 5);
  }
});
