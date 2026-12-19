import test from 'node:test';
import assert from 'node:assert/strict';
import { hasElementalCounter, counterName, elementalCounter } from '../src/phase-counter.ts';
import { isBroodBoss } from '../src/brood-counter.ts';
import { dungeonFights } from '../src/dungeon-bosses.ts';
import { elements } from '../src/melee-elements.ts';

const bosses = [
  'veyrak', 'neruma', 'sarghel',
  'saurel', 'mordrath', 'vorag', 'noctiluma', 'ulkra', 'grathul', 'hielmora', 'azhrak',
  'jefe', 'kuro', 'kuroCapitan', 'kuroOnmyoji', 'kuroJuggernaut', 'kuroSombra',
  'tenguMayor', 'raijinMayor', 'guardianViento', 'guardianFuego', 'guardianAgua', 'guardianRayo',
  'shuten', 'enma', 'senorBosque', 'yukiOnna', 'kagutsuchi', 'daimyoHueso', 'taikoDemonio',
  'lycaon', 'lycaonSupremo', 'wezaemon', 'wezaemonOscuro', 'gashadokuro', 'susanooTempestad',
  'amaterasuCeniza', 'tsukuyomiHielo', 'orochiVeneno', 'bishamontenOro', 'kuroganeVacio',
  'monarcaAbismo', 'iron', 'ironMaldito', 'senorCripta', 'shidenCarmesi'
];

test('Boss signatures stay distinct from broods, elite guards and reflections', () => {
  const names = new Set();
  for (const boss of bosses) {
    assert.ok(hasElementalCounter(boss), boss);
    assert.ok(!isBroodBoss(boss));
    names.add(counterName(boss, 1));
  }
  assert.equal(names.size, bosses.length);
  for (const other of ['oni', 'roninMaldito', 'shidenHielo', 'shidenNeon', 'karvax', 'nayra'])
    assert.ok(!hasElementalCounter(other));
  for (const wolf of ['lycaon', 'lycaonSupremo'])
    assert.notEqual(counterName(wolf, 1), counterName(wolf, 2));
});

test('Each phase opens at range, tracks the current ink and gives a safe recovery', () => {
  for (const kind of bosses) for (const phase of [1, 2, 3]) {
    const ink = elements[phase];
    const first = elementalCounter(kind, phase, ink);
    assert.ok(first.range > 7.5 && first.shape !== 'arc', kind);
    let count = 0, previous;
    for (let beat = first; beat; beat = beat.next) {
      assert.equal(beat.color, ink.glow);
      assert.ok(beat.minWindup >= .4 && beat.windup <= .6);
      assert.ok(beat.power <= .55 && !beat.pull && !beat.heal);
      assert.ok(!['web', 'fire'].includes(beat.effect));
      if (beat.shape === 'arc') assert.equal(previous?.shape, 'charge', kind);
      if (!beat.next) assert.ok(beat.recovery > 2);
      previous = beat;
      count++;
    }
    assert.equal(count, phase + 1, kind);
  }
});

test('All dungeon finales have one opening chain that reaches the displaced target', () => {
  for (const [kind, rotations] of Object.entries(dungeonFights)) {
    assert.ok(isBroodBoss(kind) || hasElementalCounter(kind), kind);
    const move = rotations[3][0];
    assert.ok(move.range > 7.5 && move.next?.next && !move.next.next.next, kind);
  }
});
