import test from 'node:test';
import assert from 'node:assert/strict';
import * as melee from '../src/melee-elements.ts';

const [fire, ice, lightning, water, wind] = melee.elements;

test('the first choice is free until the warrior starts, then survives a restart', () => {
  melee.restoreElement(undefined);
  melee.previewStartingElement(wind);
  melee.previewStartingElement(ice);
  assert.equal(melee.equippedElementId, undefined);
  melee.commitStartingElement();
  assert.equal(melee.equippedElementId, 'hielo');
  melee.previewStartingElement(fire);
  melee.commitStartingElement();
  assert.equal(melee.selectedElement, ice);
  melee.restoreElement('agua');
  melee.previewStartingElement(wind);
  assert.equal(melee.selectedElement, water);
  melee.restoreElement('hielo');
  assert.equal(melee.selectedElement, ice);
});

test('only a different element in inventory costs 50,000 mon, once per change', () => {
  melee.restoreElement('rayo');
  const player = { menu: null, mon: 50_000 };
  assert.equal(melee.buyElement(wind, player), false);
  player.menu = 'inventory';
  assert.equal(melee.buyElement(lightning, player), false);
  assert.equal(player.mon, 50_000);
  player.mon = 49_999;
  assert.equal(melee.buyElement(wind, player), false);
  assert.equal(player.mon, 49_999);
  assert.equal(melee.selectedElement, lightning);
  player.mon = 50_000;
  assert.equal(melee.buyElement(wind, player), true);
  assert.equal(player.mon, 0);
  assert.equal(melee.equippedElementId, 'viento');
  player.mon = 100_000;
  assert.equal(melee.buyElement(wind, player), false);
  assert.equal(melee.buyElement(lightning, player), true);
  assert.equal(player.mon, 50_000);
});

test('a paid change takes effect on the next move, including multi-hit attacks', () => {
  assert.deepEqual(melee.elements.map(e => e.id), ['fuego','hielo','rayo','agua','viento']);
  melee.restoreElement('viento');
  const player = { menu: 'inventory', mon: 250_000 };
  for (const element of melee.elements) {
    const current = melee.cutElement;
    assert.equal(melee.buyElement(element, player), true);
    assert.equal(melee.cutElement, current);
    melee.beginElementalCut();
    assert.equal(melee.cutElement, element);
  }
  assert.equal(player.mon, 0);
});

test('old browser preferences suggest an initial element without overriding a saved warrior', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    let id = 'rayo';
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: key => key === 'ronin-melee-element' ? id : null
    }});
    melee.restoreElement(undefined);
    assert.equal(melee.selectedElement, lightning);
    assert.equal(melee.equippedElementId, undefined);
    melee.restoreElement('agua');
    assert.equal(melee.selectedElement, water);
    id = 'unknown';
    melee.restoreElement(undefined);
    assert.equal(melee.selectedElement, fire);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('unavailable'); } });
    melee.restoreElement(undefined);
    melee.previewStartingElement(water);
    assert.equal(melee.selectedElement, water);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
