// node --experimental-strip-types --test tools/test-commissions.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HERO_BLADES, sigilBonus } from '../src/hero-blades.ts';

const supreme = HERO_BLADES.filter(w => w.jade);
const plain = HERO_BLADES.filter(w => !w.jade);

test('Three supreme commissions per hero, above every earlier one', () => {
  for (const cls of ['lumen', 'jinwoo']) assert.equal(supreme.filter(w => w.cls === cls).length, 3, cls);
  const best = Math.max(...plain.map(w => w.dmg)), dearest = Math.max(...plain.map(w => w.price));
  for (const w of supreme) {
    assert.ok(w.dmg > best, w.id);
    assert.ok(w.price > dearest, w.id);
    assert.ok((w.lv ?? 0) >= 60, w.id);
  }
});

test('The top commission of each hero also asks for a calamity relic', () => {
  for (const cls of ['lumen', 'jinwoo']) {
    const top = supreme.filter(w => w.cls === cls).sort((a, b) => b.price - a.price)[0];
    assert.equal(top.calamity, true, cls);
    assert.equal(supreme.filter(w => w.cls === cls && w.calamity).length, 1, cls);
  }
});

test('Distinct sigils and an inventory portrait for each blade', () => {
  assert.equal(new Set(HERO_BLADES.map(w => w.sigil)).size, HERO_BLADES.length);
  for (const w of supreme) {
    const image = readFileSync(new URL('../public/inventory/armas/' + w.id + '.webp', import.meta.url));
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', w.id);
  }
});

test('Each supreme sigil pays off only in its own situation', () => {
  const calm = { finisher: false, heavy: false, hp: 100, maxHp: 100, boss: false, playerHp: 50, playerMaxHp: 100 };
  for (const s of ['comet', 'prism', 'monarch', 'ruin']) assert.equal(sigilBonus(s, calm), 1, s);
  assert.equal(sigilBonus('comet', { ...calm, heavy: true }), 1.35);
  assert.equal(sigilBonus('prism', { ...calm, finisher: true }), 1.5);
  assert.equal(sigilBonus('seraph', { ...calm, playerHp: 100 }), 1.4);
  assert.equal(sigilBonus('abyss', calm), 1.4);
  assert.equal(sigilBonus('abyss', { ...calm, playerHp: 51 }), 1);
  assert.equal(sigilBonus('monarch', { ...calm, boss: true }), 1.45);
  assert.equal(sigilBonus('ruin', { ...calm, hp: 33 }), 1.6);
});
