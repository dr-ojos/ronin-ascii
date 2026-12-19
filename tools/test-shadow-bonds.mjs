// node --experimental-strip-types --test tools/test-shadow-bonds.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  SHADOW_HUNTERS, HUNTER_SHADOW_CHANCE, leavesShadow, limitShadows, shadowLimit, shadowSnapshot, mergeCompanions, restoredBosses, shadowDef, shadowId, SHADOW_HP_RATIO, SHADOW_LIVES, SHADOW_PRICE_JADE, SHADOW_PRICE_MON
} from '../src/shadow-bonds.ts';

const boss = { name: 'Enma, juez del infierno', scale: 1.7, boss: {}, look: { weapon: 'sword' } };

test('Ordinary elites, calamity titans and reflections never leave shadows', () => {
  assert.equal(shadowDef('gashadokuro', { ...boss, look: { ...boss.look, colossal: true } }), undefined);
  assert.equal(shadowDef('tengu', { ...boss, boss: undefined, elite: {} }), undefined);
  assert.equal(shadowDef('shidenHielo', { ...boss, clone: true }), undefined);
  assert.equal(shadowDef('oni', { ...boss, boss: undefined }), undefined);
  const d = shadowDef('enma', boss);
  assert.equal(d.short, 'Enma');
  assert.equal(d.id, 'sombra:enma');
  assert.equal(d.shadow, 'enma');
});

test('Each eligible hunter rolls once per defeat. Ordinary bosses always unlock', () => {
  assert.deepEqual(SHADOW_HUNTERS, ['roninMaldito','hannya','yamauba','goriki','shidenNeon']);
  assert.equal(HUNTER_SHADOW_CHANCE, .30);
  const elite = { ...boss, name: 'Rōnin Maldito', boss: undefined, elite: {} };
  assert.equal(shadowDef('roninMaldito', elite).name, 'Sombra del Rōnin Maldito');
  for (const kind of SHADOW_HUNTERS) {
    assert.equal(shadowDef(kind, elite).shadow, kind);
    assert.equal(shadowDef(kind, { ...elite, clone: true }), undefined);
    assert.equal(shadowDef(kind, { ...elite, elite: undefined }), undefined);
    let rolls = 0;
    assert.ok(leavesShadow(kind, () => { rolls++; return .29999; }));
    assert.equal(rolls, 1);
    assert.equal(leavesShadow(kind, () => .30), false);
  }
  assert.ok(leavesShadow('enma', () => assert.fail('unexpected roll')));
});

test('A saved hunter remains available without rerolling. Loot alone cannot grant the discovery', () => {
  const v = { weapons: ['katana'], armors: [], defeatedBosses: ['hannya','hannya'] };
  const relics = { roninMaldito: { kind: 'weapon', id: 'katana' } };
  assert.deepEqual(restoredBosses(v, relics, SHADOW_HUNTERS), ['hannya']);
});

test('Every current shadow has a portrait, none belong to the eight event bosses', () => {
  const folder = new URL('../public/inventory/sombras/', import.meta.url);
  const files = readdirSync(folder).filter(f => f.endsWith('.webp'));
  const events = readFileSync(new URL('../src/world-events.ts', import.meta.url), 'utf8');
  const titans = [...events.matchAll(/boss: '(\w+)'/g)].map(m => m[1]);
  assert.equal(titans.length, 8);
  assert.equal(files.length, 24 + SHADOW_HUNTERS.length);
  assert.ok(files.includes('lycaon.webp'));
  assert.ok(files.includes('iron.webp') && files.includes('ironMaldito.webp'));
  for (const kind of SHADOW_HUNTERS) assert.ok(files.includes(kind + '.webp'));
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

test('At one slot, old saves keep the worn shadow', () => {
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

test('Boss shadow slots unlock at exactly 30, 50, 70, 90 and 100, independent of R', () => {
  const ids = ['lobo','sombra:kuro','sombra:kuro','golem','sombra:enma','sombra:shuten',
    'sombra:yukiOnna','sombra:taikoDemonio','sombra:jefe'];
  assert.equal(shadowDef('enma', boss).minLevel, 30);
  for (let level=1; level<=150; level++) {
    const count = [30,50,70,90,100].filter(min => min <= level).length;
    assert.equal(shadowLimit(level), count);
    const kept = limitShadows(ids, ['lobo', 'sombra:jefe'], shadowLimit(level));
    assert.equal(kept.length, count + 2);
    assert.equal(new Set(kept).size, kept.length);
    for (const id of ['lobo', 'golem']) assert.ok(kept.includes(id));
    assert.equal(kept.includes('sombra:jefe'), count > 0);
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

test('Iron and Iron Maldito are independently earned, guaranteed Baluarte pacts', () => {
  const kinds = ['iron', 'ironMaldito'];
  const pacts = kinds.map((kind, i) => {
    const def = { ...boss, name: i ? 'Iron Maldito, el Baluarte de las Cenizas' : 'Iron, el Baluarte del Abismo', look: { weapon: 'bigclub' } };
    assert.ok(leavesShadow(kind, () => assert.fail('no second roll after victory')));
    const pact = shadowDef(kind, def);
    assert.equal(pact.minLevel, 30);
    assert.equal(pact.role, 'Baluarte');
    assert.equal(pact.name, i ? 'Sombra de Iron Maldito' : 'Sombra de Iron');
    return pact;
  });
  assert.notEqual(pacts[0].color, pacts[1].color);
  assert.deepEqual(restoredBosses({ defeatedBosses: ['iron'] }, {}, kinds), ['iron']);
  assert.deepEqual(limitShadows(pacts.map(p => p.id), [], shadowLimit(50)), ['sombra:iron', 'sombra:ironMaldito']);
});

test('Lycaon is the sole beast exception and costs double mon. Both exclusive blades restore the pact offer', () => {
  const beast = { name: 'Lycaon, rey del eclipse', scale: 2.73, boss: {} };
  assert.equal(shadowDef('lycaon', beast).price, 2 * SHADOW_PRICE_MON);
  assert.equal(shadowDef('enma', boss).price, SHADOW_PRICE_MON);
  assert.equal(shadowDef('lycaon', {...beast, clone:true}), undefined);
  assert.equal(shadowDef('grifo', beast), undefined);
  for (const id of ['colmillo-lycaon', 'garras-lycaon'])
    assert.deepEqual(restoredBosses({weapons:[id]}, {}, ['lycaon']), ['lycaon']);
  assert.deepEqual(restoredBosses({weapons:['katana']}, {}, ['lycaon']), []);
});
