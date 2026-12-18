import test from 'node:test';
import assert from 'node:assert/strict';
import { ironCounter } from '../src/iron-counter.ts';

for (const [kind, shapes, glow] of [
  ['iron', ['zones', 'charge', 'arc', 'zones'], 0x36f7ff],
  ['ironMaldito', ['wave', 'charge', 'arc', 'wave'], 0xff5312]
]) {
  test(kind + ' adds one counter per phase before the dungeon finale', () => {
    for (let phase = 1; phase <= 3; phase++) {
      const beats = [];
      for (let move = ironCounter(kind, phase, { glow }); move; move = move.next) {
        assert.equal(move.color, glow);
        assert.equal(move.minWindup, move.windup);
        assert.equal(move.power, move.next ? .4 : .55);
        beats.push(move);
      }
      assert.deepEqual(beats.map(x => x.shape), shapes.slice(0, phase + 1));
      assert.equal(beats[1].motion, kind === 'ironMaldito' ? 'vault' : undefined);
      assert.equal(beats.at(-1).windup, .5);
    }
  });
}
