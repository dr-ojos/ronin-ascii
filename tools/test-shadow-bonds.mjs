// node --experimental-strip-types --test tools/test-shadow-bonds.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  limitShadows, shadowLimit, shadowSnapshot, mergeCompanions, restoredBosses, shadowDef, shadowId, SHADOW_HP_RATIO, SHADOW_LIVES, SHADOW_PRICE_JADE, SHADOW_PRICE_MON
} from '../src/shadow-bonds.ts';

const boss = { name: 'Enma, juez del infierno', scale: 1.7, boss: {}, look: { weapon: 'sword' } };

test('Only bosses leave a shadow, never calamity titans, elites or reflections', () => {
  assert.equal(shadowDef('gashadokuro', { ...boss, look: { ...boss.look, colossal: true } }), undefined);
  assert.equal(shadowDef('tengu', { ...boss, boss: undefined, elite: {} }), undefined);
  assert.equal(shadowDef('shidenHielo', { ...boss, clone: true }), undefined);
  assert.equal(shadowDef('oni', { ...boss, boss: undefined }), undefined);
  const d = shadowDef('enma', boss);
  assert.equal(d.short, 'Enma');
  assert.equal(d.id, 'sombra:enma');
  assert.equal(d.shadow, 'enma');
});

test('Every current shadow has a portrait, none belong to the eight event bosses', () => {
  const folder = new URL('../public/inventory/sombras/', import.meta.url);
  const files = readdirSync(folder).filter(f => f.endsWith('.webp'));
  const events = readFileSync(new URL('../src/world-events.ts', import.meta.url), 'utf8');
  const titans = [...events.matchAll(/boss: '(\w+)'/g)].map(m => m[1]);
  assert.equal(titans.length, 8);
  assert.equal(files.length, 21);
  for (const f of files) {
    assert.ok(!titans.includes(f.slice(0, -5)), f);
    assert.equal(readFileSync(new URL(f, folder)).toString('ascii', 8, 12), 'WEBP', f);
  }
});

test('Recovered victories stay unique and reject unknown IDs and calamity relics', () => {
  const relics = {
    kuro: { kind: 'weapon', id: 'kuro-odachi' },
    shuten: { kind: 'armor', id: 'yoroi-shuten' },
    gashadokuro: { kind: 'weapon', id: 'luna-devorada' }
  };
  const v = { weapons: ['kuro-odachi','luna-devorada'], armors: ['yoroi-shuten'] };
  const eligible = ['kuro','shuten','shidenCarmesi'];
  assert.deepEqual(restoredBosses(v, relics, eligible), ['kuro','shuten']);
  const saved = { ...v, defeatedBosses: ['kuro','unknown','gashadokuro','shidenCarmesi','shidenCarmesi'] };
  assert.deepEqual(restoredBosses(saved, relics, eligible).map(shadowId), ['sombra:shuten','sombra:kuro','sombra:shidenCarmesi']);
});

test('Ranged, tank, sweeper and duelist roles have distinct companion stats', () => {
  const profile = weapon => shadowDef('enma', { ...boss, look: { weapon } });
  const roles = ['staff','bigclub','scythe','sword'].map(profile);
  assert.equal(new Set(roles.map(d => d.role)).size, 4);
  assert.ok(profile('bow').ranged && profile('staff').reach > profile('sword').reach);
  assert.ok(profile('drum').tauntRadius && profile('spear').aoeRadius);
  for (const d of roles) assert.ok(d.hpRatio > 0 && d.hpRatio < 1 && d.rechargeTime > 0);
});

test('A shadow costs 100 000 mon and 30 jade, has 90 % of the hero\'s health and five falls', () => {
  assert.ok(SHADOW_PRICE_MON >= 100_000 && SHADOW_PRICE_JADE >= 30);
  assert.equal(SHADOW_HP_RATIO, .9);
  assert.equal(SHADOW_LIVES, 5);
  for (const w of ['staff','bigclub','scythe','sword']) assert.equal(shadowDef('enma', { ...boss, look: { weapon: w } }).hpRatio, .9);
});

test('Below A, old saves keep the worn shadow', () => {
  const ids = ['lobo','sombra:kuro','sombra:enma','golem'];
  assert.deepEqual(limitShadows(ids, ['golem','sombra:enma'], 1), ['lobo','sombra:enma','golem']);
  assert.deepEqual(limitShadows(ids, [undefined, undefined], 1), ['lobo','sombra:kuro','golem']);
  assert.deepEqual(limitShadows(['lobo','sombra:kuro'], [], 1), ['lobo','sombra:kuro']);
});

test('A faded shadow stays gone after a save merge; bought companions never leave', () => {
  const stored = { companions: ['lobo','sombra:kuro'], shadowFalls: 4 };
  assert.deepEqual(mergeCompanions(stored, { companions: ['golem'], shadowFalls: 0 }), ['lobo','golem']);
  assert.deepEqual(mergeCompanions(stored, { companions: ['sombra:enma'], shadowFalls: 0 }), ['lobo','sombra:enma']);
  assert.deepEqual(mergeCompanions({ companions: ['sombra:a'] }, { companions: ['sombra:b'] }), ['sombra:a','sombra:b']);
});

test('A holds three distinct shadows, S and higher hold five, independent of the R slots', () => {
  const ids = ['lobo','sombra:kuro','sombra:kuro','golem','sombra:enma','sombra:shuten',
    'sombra:yukiOnna','sombra:taikoDemonio','sombra:jefe'];
  for (const [rank, count] of Object.entries({ E: 1, D: 1, C: 1, B: 1, A: 3, S: 5, 'S+': 5, 'S++': 5 })) {
    const kept = limitShadows(ids, ['lobo', 'sombra:jefe'], shadowLimit(rank));
    assert.equal(kept.length, count + 2);
    assert.equal(new Set(kept).size, kept.length);
    for (const id of ['lobo', 'golem', 'sombra:jefe']) assert.ok(kept.includes(id));
  }
});

test('A newer shadow roster replaces legacy falls, preserves each counter and clears stale revivals', () => {
  const old = { companions: ['golem'], shadowFalls: 0, fadedShadow: 'sombra:enma' };
  const current = { companions: ['sombra:enma', 'sombra:kuro'], shadowFallsById: { 'sombra:kuro': 3 }, fadedShadows: [] };
  assert.deepEqual(mergeCompanions(old, current), ['golem', ...current.companions]);
  assert.deepEqual(shadowSnapshot(old, current), { shadowFallsById: current.shadowFallsById, fadedShadows: [] });
  assert.deepEqual(shadowSnapshot(current, {}), shadowSnapshot(old, current));
  const lost = { shadowFallsById: {}, fadedShadows: current.companions };
  assert.deepEqual(mergeCompanions(current, lost), []);
  assert.deepEqual(shadowSnapshot(current, lost), lost);
});
