import test from 'node:test';
import assert from 'node:assert/strict';
import { waterSteps } from '../src/water-steps.ts';
import { roadPuddles } from '../src/road-puddles.ts';
import { readFileSync } from 'node:fs';

test('a low spot fills after rain only on the road and dries again', () => {
  const puddles = roadPuddles();
  assert.equal(puddles.at(62.625, 7.4, 1), false);
  puddles.add({ width: 4, pts: [[58, 7.4], [68, 7.4]] });
  assert.equal(puddles.at(62.625, 7.4, 1), true);
  assert.equal(puddles.at(61, 7.4, 1), false);
  assert.equal(puddles.at(62.625, 7.4, .3), false);
});

test('footfalls alternate and speed up with travel, independently of frame rate', () => {
  for (const fps of [24, 60, 120]) {
    const count = speed => {
      const step = waterSteps(), feet = [];
      for (let i = 0; i < fps * 2; i++) {
        const side = step(1 / fps, speed / fps, true, false);
        if (side) feet.push(side);
      }
      assert.ok(feet.every((side, i) => !i || side === -feet[i - 1]));
      return feet.length;
    };
    assert.equal(count(0), 0);
    assert.equal(count(4), 6);
    assert.ok(count(8) >= 10 && count(8) <= 12);
  }
});

test('no repeated entry at a broken edge or duplicate splash on landing', () => {
  const step = waterSteps();
  assert.ok(step(.016, .1, true, false));
  assert.equal(step(.016, .1, false, false), 0);
  assert.equal(step(.016, .1, true, false), 0);
  assert.equal(step(.016, .1, true, true), 0);
  assert.equal(step(.016, .1, true, false), 0);
  for (let i = 0; i < 60; i++) assert.equal(step(.016, 0, true, false), 0);
  assert.ok(step(.016, .1, true, false));
});

test('both sound banks have unique mono WAV files and puddles have the shorter tail', () => {
  const root = new URL('../public/sounds/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  const durations = key => {
    const files = manifest[key];
    assert.ok(files.length >= 3 && new Set(files).size === files.length);
    return files.map(name => {
      const wav = readFileSync(new URL(name, root));
      assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
      assert.equal(wav.readUInt16LE(22), 1);
      return wav.readUInt32LE(wav.indexOf('data') + 4) / wav.readUInt32LE(28);
    });
  };
  assert.ok(Math.max(...durations('puddle')) < Math.min(...durations('wade')));
});
