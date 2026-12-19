import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { shadowSchools, chooseSequence } from '../src/boss-shadow-arts.ts';
import { shadowDef } from '../src/shadow-bonds.ts';

const schools = Object.values(shadowSchools);
const options = ['duel', 'group', 'finisher'];
test('cada sombra reclutable salvo el Rōnin ya especializado tiene un repertorio', () => {
  const ids = readdirSync(new URL('../public/inventory/sombras/', import.meta.url))
    .filter(f => f.endsWith('.webp') && f !== 'roninMaldito.webp').map(f => f.slice(0, -5)).sort();
  assert.deepEqual(Object.keys(shadowSchools).sort(), ids);
  assert.equal(schools.length, 27);
  assert.equal(new Set(schools.map(book => book.desc)).size, schools.length);
});

test('81 especialidades distintas con al menos dos golpes y un ataque de espera', () => {
  const titles = new Set(), combos = new Set();
  for (const book of schools) {
    assert.equal(book.basic.moves.length, 1);
    assert.equal(book.basic.title, '');
    for (const id of options) {
      const { title, moves } = book[id];
      assert.ok(title && moves.length >= 2);
      assert.ok(!titles.has(title), title);
      assert.ok(!combos.has(moves.join()), title);
      titles.add(title); combos.add(moves.join());
    }
  }
  assert.equal(titles.size, 81);
});

test('cada repertorio considera distancia, grupos, vida y las últimas dos técnicas', () => {
  for (const b of schools) {
    const pick = (group, hurt, last, before, ready = () => true) => chooseSequence(b, group, hurt, last, before, ready);
    assert.equal(pick(false, false), b.duel);
    assert.equal(pick(true, false), b.group);
    assert.equal(pick(true, true), b.finisher);
    assert.equal(pick(false, false, b.duel), b.group);
    assert.equal(pick(false, false, b.duel, b.group), b.finisher);
    assert.equal(pick(false, true, b.finisher), b.duel);
    assert.equal(pick(false, false, undefined, undefined, s => s === b.group), b.group);
    assert.equal(pick(true, true, undefined, undefined, () => false), undefined);
  }
});

test('solo los dos Shiden y el Rōnin Maldito reciben el aumento del 10 %', () => {
  const def = { name: 'Duelista', look: { weapon: 'sword' }, scale: 1.4, boss: {} };
  for (const k of [...Object.keys(shadowSchools), 'roninMaldito']) {
    const boosted = ['roninMaldito','shidenNeon','shidenCarmesi'].includes(k);
    assert.equal(shadowDef(k, def).dmg, 1.88 * (boosted ? 1.1 : 1), k);
  }
});
