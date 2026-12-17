import test from 'node:test';
import assert from 'node:assert/strict';
import { broodCounter, isBroodBoss, FRONT_TIME, shockFront } from '../src/brood-counter.ts';
import { broodOf, HORDE_BOSSES } from '../src/hordes.ts';
import { dungeonFights } from '../src/dungeon-bosses.ts';
import { scorpionMoves } from '../src/scorpion-moves.ts';
import { spiderMoves } from '../src/spider-moves.ts';
import { repelFromDome } from '../src/ward-boundary.ts';

const moves = { ...scorpionMoves, ...spiderMoves };
const lords = HORDE_BOSSES.filter(kind => broodOf(kind));

test('Only the four brood lords counter and each has a distinct opening', () => {
  assert.deepEqual(HORDE_BOSSES.filter(isBroodBoss), lords);
  for (const other of ['arana', 'escorpion', 'wezaemon', 'lycaon']) assert.equal(isBroodBoss(other), false);
  const titles = lords.map(kind => broodCounter(kind, 1, id => moves[id]).title);
  assert.equal(new Set(titles).size, 4);
});

test('Each dungeon finale opens with its own three strikes in reach of the wave', () => {
  for (const kind of lords) {
    const opening = dungeonFights[kind][3][0];
    assert.ok(opening.range > 7.5 && opening.next?.next?.title);
  }
});

test('Phase counters add one strike per phase, preserving normal attacks', () => {
  const originals = structuredClone(moves);
  for (const kind of lords) for (const phase of [1, 2, 3]) {
    const chain = [];
    for (let move = broodCounter(kind, phase, id => moves[id]); move; move = move.next) {
      assert.ok(move.minWindup >= .4 && move.windup <= .55);
      assert.ok(move.power <= .55);
      assert.ok(!move.pull && !['fire', 'web'].includes(move.effect));
      chain.push(move);
    }
    assert.equal(chain.length, phase + 1);
    assert.ok(chain[0].range > 7.5);
    assert.ok(chain.at(-1).recovery >= 2.5);
  }
  assert.deepEqual(moves, originals);
});

test('The front carries nearby targets to its rim regardless of frame rate and leaves distant targets alone', () => {
  const center = { x: 0, z: 0 };
  for (const fps of [24, 60, 144]) {
    const near = { x: 2, z: 0 }, far = { x: 8, z: 0 };
    let previous = 0;
    for (let i = 0; i <= Math.ceil(FRONT_TIME * fps); i++) {
      const r = 6 * shockFront(i / fps / FRONT_TIME);
      assert.ok(r >= previous && r <= 6);
      previous = r;
      for (const body of [near, far]) repelFromDome(body, center, r, .45, 0, () => {});
    }
    assert.ok(near.x >= 6.45 && near.x < 6.47);
    assert.equal(far.x, 8);
  }
});
