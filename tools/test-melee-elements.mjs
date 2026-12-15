import test from 'node:test';
import assert from 'node:assert/strict';
import * as melee from '../src/melee-elements.ts';

test('an element change takes effect on the next move, including multi-hit attacks', () => {
  assert.deepEqual(melee.elements.map(e => e.id), ['fuego','hielo','rayo','agua','viento']);
  for (const element of melee.elements) {
    const current = melee.cutElement;
    melee.selectElement(element);
    assert.equal(melee.cutElement, current);
    melee.beginElementalCut();
    assert.equal(melee.cutElement, element);
  }
});

test('restore a local choice and recover from a stale id or unavailable storage', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: key => values.get(key),
      setItem: (key, value) => values.set(key, value)
    }});
    melee.selectElement(melee.elements[2]);
    assert.equal((await import('../src/melee-elements.ts?restore')).selectedElement.id, 'rayo');
    values.set('ronin-melee-element','unknown');
    assert.equal((await import('../src/melee-elements.ts?invalid')).selectedElement.id, 'fuego');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('unavailable'); } });
    const session = await import('../src/melee-elements.ts?session');
    session.selectElement(session.elements[3]);
    assert.equal(session.selectedElement.id, 'agua');
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
