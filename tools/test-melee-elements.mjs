import test from 'node:test';
import assert from 'node:assert/strict';
import * as melee from '../src/melee-elements.ts';

const [fire, ice, lightning, water, wind] = melee.elements;

test('the starting element can be picked again before every run', () => {
  melee.restoreElement(undefined);
  melee.previewStartingElement(wind);
  melee.previewStartingElement(ice);
  assert.equal(melee.equippedElementId, undefined);
  melee.commitStartingElement();
  assert.equal(melee.equippedElementId, 'hielo');
  melee.previewStartingElement(fire);
  assert.equal(melee.equippedElementId, 'hielo');   // not saved until the run starts
  melee.commitStartingElement();
  assert.equal(melee.equippedElementId, 'fuego');
  assert.equal(melee.cutElement, fire);
});

test('a late save sync keeps the pending pick, changing warrior drops it', () => {
  melee.restoreElement('agua');
  melee.previewStartingElement(wind);
  melee.restoreElement('hielo', true);
  assert.equal(melee.selectedElement, wind);
  assert.equal(melee.equippedElementId, 'hielo');
  melee.restoreElement('rayo');
  assert.equal(melee.selectedElement, lightning);
  melee.restoreElement('agua', true);               // nothing pending: the save wins
  assert.equal(melee.selectedElement, water);
});

test('changing in the inventory is free and takes effect on the next move', () => {
  assert.deepEqual(melee.elements.map(e => e.id), ['fuego','hielo','rayo','agua','viento']);
  melee.restoreElement('viento');
  const player = { menu: null, mon: 0 };
  assert.equal(melee.changeElement(fire, player), false);
  player.menu = 'inventory';
  assert.equal(melee.changeElement(wind, player), false);
  for (const element of melee.elements) {
    const current = melee.cutElement;
    assert.equal(melee.changeElement(element, player), true);
    assert.equal(melee.equippedElementId, element.id);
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
