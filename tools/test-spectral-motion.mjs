import test from 'node:test';
import assert from 'node:assert/strict';
import { moves, plunge } from '../src/combat-moves.ts';
import { spectralCount, spectralAngle, spectralDelay, spectralTints, spectralDuration, spectralCut, spectralMoves, spectralPose } from '../src/spectral-motion.ts';

test('cada clon alterna tres remates y conserva el ritmo de los tres cortes', () => {
  for (let slot = 0; slot < spectralCount; slot++) {
    const accents = new Set();
    for (let cycle = 0; cycle < 3; cycle++) {
      const cuts = [0, 1, 2].map(i => spectralCut(slot, cycle * 3 + i));
      assert.ok(cuts.includes('diagonal') && cuts.includes('rising'));
      accents.add(cuts.find(cut => cut !== 'diagonal' && cut !== 'rising'));
      const total = cuts.reduce((t, cut) => t + spectralMoves[cut].duration + spectralMoves[cut].rest, 0);
      assert.ok(Math.abs(total - 1.98) < 1e-8);
    }
    assert.deepEqual(accents, new Set(['draw', 'turn', 'drop']));
  }
  for (let beat = 0; beat < 9; beat++) {
    assert.equal(new Set([0, 1, 2].map(slot => spectralCut(slot, beat))).size, 3);
  }
});

test('el contacto coincide con el golpe de la animación, el destello y la estela', () => {
  for (const [cut, move] of Object.entries(spectralMoves)) {
    const animation = cut === 'drop' ? plunge : moves.katana[move.combo];
    assert.equal(move.contact, animation.strikes[0].at);
    const pose = spectralPose(cut, move.contact);
    assert.equal(pose.sweep, true);
    assert.equal(pose.pulse, 1);
    assert.equal(pose.height, 0);
    assert.equal(pose.land, cut === 'drop' ? 1 : 0);
    for (const p of [0, 1]) {
      assert.equal(spectralPose(cut, p).sweep, false);
      assert.equal(spectralPose(cut, p).pulse, 0);
    }
  }
});

test('solo el golpe descendente salta y aterriza al impactar', () => {
  const apex = (.12 + spectralMoves.drop.contact) / 2;
  assert.ok(Math.abs(spectralPose('drop', apex).height - .93) < 1e-8);
  assert.ok(spectralPose('drop', .22).vy > 0);
  assert.ok(spectralPose('drop', .54).vy < 0);
  for (const cut of Object.keys(spectralMoves)) {
    if (cut !== 'drop') assert.equal(spectralPose(cut, apex).height, 0);
  }
});

test('ocho espectros salen en cuatro parejas opuestas y duran ocho segundos', () => {
  assert.equal(spectralCount, 8);
  assert.equal(spectralDuration, 8);
  assert.equal(new Set(spectralTints).size, 8);
  for (let i = 0; i < 4; i++) {
    assert.equal(spectralDelay(i), spectralDelay(i+4));
    assert.ok(Math.abs(spectralAngle(i+4) - spectralAngle(i) - Math.PI) < 1e-9);
    assert.ok(Math.abs(spectralAngle(i+1) - spectralAngle(i) - Math.PI/4) < 1e-9);
  }
});
