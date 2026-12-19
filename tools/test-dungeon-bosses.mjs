import test from 'node:test';
import assert from 'node:assert/strict';
import { dungeonFight, dungeonFights, dungeonPhase, inArc, spokeYaws } from '../src/dungeon-bosses.ts';

const bosses = ['iron','ironMaldito','senorCripta','kagutsuchi','yukiOnna','shidenCarmesi','daimyoHueso','karvax','selyth','morveth','nayra','mordrath'];

test('Only portal room leaders use the four dungeon rotations', () => {
  for (const kind of bosses) {
    assert.equal(dungeonFight(kind, 'trono', kind, false).length, 4);
    assert.equal(dungeonFight(kind, undefined, kind, false), undefined);
    assert.equal(dungeonFight(kind, 'trono', 'kuro', false), undefined);
    assert.equal(dungeonFight(kind, 'trono', kind, true), undefined);
  }
  assert.equal(dungeonFight('oni', 'trono', 'oni', false), undefined);
  assert.deepEqual([100,71,70,43,42,21,20,1].map(hp=>dungeonPhase(hp,100)), [1,1,2,2,3,3,4,4]);
});

test('Each boss teaches a distinct opening and builds up to a readable three-beat finale', () => {
  const titles = new Set();
  for (const kind of bosses) {
    const fight = dungeonFights[kind];
    titles.add(fight[0][0].title);
    for (const [i, rotation] of fight.entries()) {
      let count = 0;
      for (let move = rotation[0]; move; move = move.next) {
        assert.ok(move.title && move.windup >= move.minWindup && move.minWindup >= .65, kind);
        assert.ok(++count <= 3);
        if (!move.next) assert.ok(move.recovery >= 1.5);
        assert.equal(move.exhaustion, i === 3 && !move.next ? 1.15 : undefined, kind);
      }
      assert.equal(count, [1,2,2,3][i], kind);
    }
  }
  assert.equal(titles.size, bosses.length);
});

test('Rotated sectors hit the previous gaps, with a safe core, even across the angle wrap', () => {
  let checked = 0;
  for (const fight of Object.values(dungeonFights)) for (const rotation of fight) {
    for (let move = rotation[0]; move; move = move.next) {
      if (!move.next?.turn) continue;
      const yaw = 3.04, next = move.next;
      const hit = (m, axis, a, r) => inArc(m, axis, Math.sin(a)*r, Math.cos(a)*r);
      for (const a of spokeYaws(yaw,move.spokes)) {
        assert.ok(hit(move,yaw,a,5));
        assert.ok(!hit(move,yaw,a,1));
        assert.ok(!hit(move,yaw,a,move.radius+.05));
        assert.ok(!hit(move,yaw,a+move.angle+.01,5));
        assert.ok(hit(move,yaw,a-move.angle+.01,5));
        assert.ok(!hit(next,yaw+next.turn,a,5));
        assert.ok(!hit(move,yaw,a+next.turn,5));
        assert.ok(hit(next,yaw+next.turn,a+next.turn,5));
      }
      checked++;
    }
  }
  assert.ok(checked >= 8);
});

test('Ordinary arcs preserve forward, rear, ring and companion collisions', () => {
  const arc = { angle:1, radius:4 };
  assert.ok(inArc(arc, 0, 0, 3.9));
  assert.ok(!inArc(arc, 0, 0, -3.9));
  assert.ok(!inArc(arc, 0, 0, 4));
  assert.ok(inArc(arc, 0, 0, 4, .5));
  assert.ok(inArc({...arc, angle:Math.PI}, 0, 0, -2));
  assert.ok(!inArc({...arc, innerRadius:2}, 0, 0, 1));
});

test('The cursed shield forces a change of distance and leaves an opening after the slam', () => {
  const rush = dungeonFights.ironMaldito[3][0], ring = rush.next, slam = ring.next;
  assert.equal(rush.shape, 'charge');
  assert.ok(!inArc(ring, 0, 0, 3) && inArc(ring, 0, 0, 6));
  assert.ok(inArc(slam, 0, 0, 3) && !inArc(slam, 0, 0, 6));
  assert.equal(slam.exhaustion, 1.15);
  for (const rotation of dungeonFights.ironMaldito) for (const turn of rotation) {
    if (typeof turn === 'string') assert.match(turn, /^cursed/);
    else for (let beat = turn; beat; beat = beat.next) assert.equal(beat.color >>> 16, 255);
  }
});
