import test from 'node:test';
import assert from 'node:assert/strict';
import { duelKind, planVisit, advanceVisit } from '../src/wezaemon-visit.ts';
import { eventRole, eventPower } from '../src/event-balance.ts';
import { eclipseWake, wakeFinisher, wezaemonMoves as moves } from '../src/wezaemon-moves.ts';
import { inArc } from '../src/dungeon-bosses.ts';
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

test('dark chains have individual warnings and an end, with five steps in totality', () => {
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
    if (id === 'umbraTotality') {
      assert.deepEqual(links.map(m => m.shape), ['charge', 'zones', 'charge', 'wave', 'arc']);
      assert.equal(links[1].layout, 'wake');
      assert.equal(wakeFinisher(links[2], 10), links[2]);
      const end = links[4];
      assert.ok(end.exhaustion > 1 && end.minWindup >= .8);
      assert.ok(inArc(end, 0, 0, 3) && !inArc(end, 0, 0, -3));
    }
  }
  assert.equal(moves.umbraFan.fan, 9);
  assert.equal(moves.wezaFan.fan, 5);
});

test('the scar follows the actual dash with no gaps and punishes backing straight away', () => {
  const scar = moves.umbraScar.next;
  const from = {x: 9, z: 6};
  for (const length of [2, 3.25, 9, 19.5]) {
    const to = {x: 9 - length * .6, z: 6 - length * .8};
    const sites = eclipseWake(from, to, scar.radius);
    assert.ok(sites.length <= 8);
    for (let i = 0; i <= 100; i++) {
      const x = from.x + (to.x - from.x) * i / 100, z = from.z + (to.z - from.z) * i / 100;
      assert.ok(sites.some(p => Math.hypot(p.x-x, p.z-z) < scar.radius));
    }
  }
  assert.equal(wakeFinisher(scar.next, 3).shape, 'arc');
  assert.equal(wakeFinisher(scar.next, 8).fan, 5);
});

test('the scissor reverses its aim and the vortex leaves a safe centre before collapsing', () => {
  const first = moves.umbraScissors, second = first.next;
  assert.ok(inArc(first, 0, 0, 3) && !inArc(second, second.turn, 0, 3));
  assert.ok(!inArc(first, 0, 0, -3) && inArc(second, second.turn, 0, -3));
  const moons = moves.umbraVortex, pull = moons.next, core = pull.next;
  assert.equal(moons.fan, 12);
  assert.equal(moons.spread * moons.fan, 2 * Math.PI);
  assert.ok(pull.pull > 0 && !inArc(pull, 0, 0, 2) && inArc(pull, 0, 0, 5));
  assert.ok(inArc(core, 0, 0, 2) && !inArc(core, 0, 0, 5));
});
