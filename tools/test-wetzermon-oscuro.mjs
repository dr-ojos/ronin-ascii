import test from 'node:test';
import assert from 'node:assert/strict';
import { duelKind, planVisit, advanceVisit } from '../src/wezaemon-visit.ts';
import { eventRole, eventPower } from '../src/event-balance.ts';
import { wezaemonMoves as moves } from '../src/wezaemon-moves.ts';
import { gatePost, GATE_Z, opensEclipseGate } from '../src/eclipse-valley.ts';

test('only the dark sentry defeated by the gate unlocks the pass', () => {
  const guard = { eclipseGuard: true };
  assert.ok(gatePost.z > GATE_Z && gatePost.z - GATE_Z < 10);
  assert.ok(opensEclipseGate('wezaemonOscuro', guard, gatePost));
  assert.ok(!opensEclipseGate('wezaemon', guard, gatePost));
  assert.ok(!opensEclipseGate('wezaemonOscuro', { wezaemonVisit: planVisit(0, 0, true) }, gatePost));
  assert.ok(!opensEclipseGate('wezaemonOscuro', guard, { x: 0, z: GATE_Z + 60 }));
});

test('only normal Wetzermon wanders while the pass is closed', () => {
  for (let i = 0; i < 100; i++) assert.equal(duelKind(i / 100, false), 'wezaemon');
});

test('after the gate opens one in four wandering duels is dark and cannot time out during combat', () => {
  const kinds = Array.from({ length: 100 }, (_, i) => duelKind(i / 100, true));
  assert.equal(kinds.filter(k => k === 'wezaemonOscuro').length, 25);
  assert.equal(kinds.filter(k => k === 'wezaemon').length, 75);
  const role = eventRole('wezaemonOscuro', {});
  assert.equal(role, 'wezaemon');
  assert.ok(eventPower(role, 105, 13).duel);
  const duel = planVisit(0, 0, true);
  assert.equal(advanceVisit(duel, 3600, 100, false), undefined);
  assert.equal(duel.warned, false);
  assert.equal(planVisit(0, 0).remaining, 25);
});

test('the eclipse first spares the centre then gives time to get outside it', () => {
  const ring = moves.umbraEclipse;
  assert.equal(ring.angle, Math.PI);
  assert.ok(ring.innerRadius > 0 && ring.innerRadius < ring.radius);
  assert.equal(ring.next.angle, Math.PI);
  assert.ok(!ring.next.innerRadius && ring.next.radius > ring.innerRadius);
  assert.ok(ring.next.minWindup >= .6);
  assert.ok(ring.next.recovery > moves.wezaCut.recovery);
});

test('dark chains have individual warnings and an end, with four steps in the final phase', () => {
  for (const [id, move] of Object.entries(moves)) {
    if (!id.startsWith('umbra')) continue;
    const links = [];
    for (let m = move; m; m = m.next) {
      assert.ok(m.title && m.minWindup >= .45 && m.recovery > 0);
      assert.ok(!links.includes(m));
      links.push(m);
    }
    if (id === 'umbraSentence') assert.deepEqual(links.map(m => m.shape), ['zones', 'charge', 'arc', 'arc']);
    if (id === 'umbraReturn') assert.deepEqual(links.map(m => m.shape), ['charge', 'charge', 'arc']);
  }
  assert.equal(moves.umbraFan.fan, 9);
  assert.equal(moves.wezaFan.fan, 5);
});
