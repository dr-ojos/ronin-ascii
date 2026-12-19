import test from 'node:test';
import assert from 'node:assert/strict';
import { advancedThunder, thunderTurn } from '../src/wezaemon-moves.ts';
import { eventPower, refreshEventPower } from '../src/event-balance.ts';
import { inArc } from '../src/dungeon-bosses.ts';

test('only the thunder guardian changes when the player crosses level 70', () => {
  const en = { kind: 'wezaemon', fixedLevel: 105, state: 'chase', hp: 500, maxHp: 1000,
    speed: 6, dmg: 99, eventPower: eventPower('wezaemon', 70, 4) };
  assert.equal(advancedThunder(en), false);
  refreshEventPower(en, 71, 4);
  assert.ok(advancedThunder(en));
  assert.equal(en.hp / en.maxHp, .5);
  for (const kind of ['wezaemonOscuro', 'xiakeMaldito', 'lycaon']) {
    assert.equal(advancedThunder({ ...en, kind }), false);
  }
});

test('the guardian defends at close range and pursues a retreating target', () => {
  for (const phase of [1, 2, 3]) {
    const near = thunderTurn(phase, 1, 3), far = thunderTurn(phase, 1, 14);
    assert.ok(near.parry && near.next.layout === 'line');
    assert.ok(far.shape === 'charge' && far.range >= 14 && far.next.parry);
    assert.equal(thunderTurn(phase, 2, 9).fan, 7);
  }
});

test('every attack has its own warning and chains leave a counterattack window', () => {
  for (const distance of [3, 12]) {
    for (const phase of [1, 2, 3]) {
      let beats = 0;
      for (let slot = 0; slot < 4; slot++) {
        let links = 0;
        for (let move = thunderTurn(phase, slot, distance); move; move = move.next) {
          assert.ok(++links <= 4);
          assert.ok(move.title && move.minWindup >= .55 && move.recovery >= 1);
          if (move.next) assert.equal(move.exhaustion, undefined);
          beats++;
        }
      }
      assert.ok(beats >= 8);
    }
  }
});

test('the second cut hits the gaps, then the finale switches the safe side twice', () => {
  const hit = (move, yaw, angle, d) => inArc(move, yaw, d * Math.sin(angle), d * Math.cos(angle));
  for (const phase of [2, 3]) {
    const first = thunderTurn(phase, 0, 5), second = first.next;
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      assert.equal(hit(first, 0, angle, 5), i % 2 === 0);
      assert.equal(hit(second, second.turn, angle, 5), i % 2 === 1);
      assert.ok(!hit(first, 0, angle, 1.8) && !hit(second, second.turn, angle, 1.8));
    }
    if (phase === 2) assert.equal(second.next, undefined);
    else {
      const core = second.next, ring = core.next;
      assert.ok(hit(core, 0, 0, 2) && !hit(core, 0, 0, 5));
      assert.ok(!hit(ring, 0, 0, 2) && hit(ring, 0, 0, 5));
      assert.ok(ring.exhaustion >= 1.3 && !ring.next);
    }
  }
});
