import test from 'node:test';
import assert from 'node:assert/strict';
import { elements } from '../src/melee-elements.ts';
import { deathElement, deathElements } from '../src/death-elements.ts';

test('the active enemy power takes precedence over the equipped element', () => {
  for (const { id } of elements) {
    assert.equal(deathElement('guardianAgua', 'agua', id), 'agua');
    assert.equal(deathElement('kensei', 'hielo', id), 'hielo');
    assert.equal(deathElement('raiju', undefined, id), 'rayo');
    assert.equal(deathElement('piromante', undefined, id), 'fuego');
    assert.equal(deathElement('canPira', undefined, id), 'fuego');
    assert.equal(deathElement('polillaSepulcral', undefined, id), 'hielo');
    assert.equal(deathElement('oni', undefined, id), id);
  }
});

test('every element has its own wave, light and pixel colours', () => {
  const palettes = elements.map(({ id }) => deathElements[id]);
  for (const key of ['base', 'mid', 'bright', 'tip', 'light']) {
    assert.equal(new Set(palettes.map(p => p[key])).size, elements.length);
  }
});
