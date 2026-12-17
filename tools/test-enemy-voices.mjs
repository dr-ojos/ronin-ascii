import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { enemySlots, enemyVoice } from '../src/enemy-voices.ts';

test('Each enemy voice has distinct playable assets for alerts, wind-ups and falls', () => {
  const root = new URL('../public/sounds/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  const used = new Set();
  for (const name of Object.keys(enemySlots)) {
    const files = manifest[name];
    assert.ok(files.length >= (name.endsWith('-attack') ? 3 : 2), name);
    for (const file of files) {
      assert.ok(!used.has(file), file);
      used.add(file);
      assert.ok(statSync(new URL(file, root)).size > 1000, file);
    }
  }
});

test('Leaders and escorts retain the right family throughout combat', () => {
  for (const [kind, family, leader] of [
    ['canPira', 'feral', false], ['polillaSepulcral', 'chitin', false],
    ['oni', 'oni', false], ['goblin', 'goblin', false], ['kabuto', 'chitin', false],
    ['desollado', 'feral', false], ['jefe', 'titan', true], ['hannya', 'spirit', true],
    ['morveth', 'chitin', true], ['ulkra', 'feral', true], ['grathul', 'titan', true],
  ]) {
    for (const cue of ['alert', 'attack', 'fall']) {
      const voice = enemyVoice(kind, cue, leader);
      assert.equal(voice.slot, family + '-' + cue);
      assert.ok(voice.slot in enemySlots);
      assert.ok(voice.rate > 0 && voice.gain > 0);
    }
  }
  assert.ok(enemyVoice('bruto', 'attack', false).rate < enemyVoice('ashigaru', 'attack', false).rate);
});
