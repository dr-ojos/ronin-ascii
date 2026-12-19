import test from 'node:test';
import assert from 'node:assert/strict';
import { eventPower, eventRole, refreshEventPower } from '../src/event-balance.ts';
import { forgePrice, refinementPrice } from '../src/forge-prices.ts';
import { thunderKatana } from '../src/wetzermon-relics.ts';

test('event scaling excludes escorts, ordinary camps and dungeon versions of horde lords', () => {
  const camp = { boss: 'gashadokuro', worldEvent: 'eclipse' };
  assert.equal(eventRole(camp.boss, camp), 'calamity');
  assert.equal(eventRole('oni', camp), undefined);
  const north = {boss:'neruma', northernWave:1};
  assert.equal(eventRole('neruma',north),'northern');
  assert.equal(eventRole('sirenaAbisal',north),undefined);
  assert.equal(eventRole('vorag', { boss: 'vorag', massAttack: {} }), 'horde');
  assert.equal(eventRole('vorag', { boss: 'vorag', dungeonRoom: 1 }), undefined);
  assert.equal(eventRole('kagutsuchi', { boss: 'kagutsuchi' }), undefined);
  for (const kind of ['wezaemon', 'lycaon']) assert.equal(eventRole(kind, { boss: kind }), kind);
  assert.equal(eventRole('lycaonSupremo', { boss: 'lycaonSupremo' }), 'lycaon');
});

for (const role of ['calamity', 'horde', 'northern', 'wezaemon', 'lycaon']) {
  test(role + ' grows with both level and effective damage, while better weapons still help', () => {
    for (const lv of [1, 25, 70, 100, 105, 149]) {
      for (const blade of [1, 3, 7.5, 12]) {
        const power = eventPower(role, lv, blade);
        const higher = eventPower(role, lv + 1, blade);
        const sharper = eventPower(role, lv, blade + 1);
        assert.ok(higher.hp > power.hp && higher.dmg > power.dmg);
        assert.ok(sharper.hp > power.hp && sharper.dmg > power.dmg);
        assert.ok(sharper.hp / (blade + 1) < power.hp / blade);
        assert.ok(power.speed > 1 && power.tempo < 1 && power.tempo >= .7);
      }
    }
  });
}

test('Both village bosses gain the higher horde bonus at 61, never their escort', () => {
  const camp = { boss: 'vorag', villageRaid: { second: 'noctiluma' }, massAttack: {} };
  assert.equal(eventRole('desollado',camp), undefined);
  for (const kind of [camp.boss,camp.villageRaid.second]) {
    const role = eventRole(kind,camp);
    assert.equal(role,'horde');
    for (const [lv,hp,dmg] of [[1,1.25,1.1],[60,1.25,1.1],[61,1.5,1.2],[105,1.7,1.25],[150,1.7,1.25]]) {
      const power = eventPower(role,lv,1);
      assert.ok(Math.abs(power.hp / (1.1+.008*(lv-1)) - hp) < 1e-9);
      assert.ok(Math.abs(power.dmg / (1+.001*(lv-1)) - dmg) < 1e-9);
    }
    const old = eventPower(role,60,7);
    const en = {kind, eventPower:old, state:'chase', hp:400, maxHp:1000, dmg:100, speed:5, tempo:.8};
    refreshEventPower(en,61,7);
    assert.ok(en.maxHp >= 1200 && en.dmg >= 109 && en.tempo < .8 && en.speed > 5);
    assert.ok(Math.abs(en.hp/en.maxHp - .4) < 1e-9);
    const once = structuredClone(en);
    refreshEventPower(en,61,7);
    assert.deepEqual(en,once);
  }
});

test('both level 105 duels stand up to a damage ×13 blade', () => {
  for (const role of ['wezaemon', 'lycaon']) {
    const power = eventPower(role, 105, 13);
    assert.ok(power.duel && power.hp >= 5 && power.tempo < .75);
    assert.ok(power.hp > 2 * eventPower(role, 105, 1).hp);
  }
});

test('re-equipping never stacks boosts or resets health and stagger progress', () => {
  const en = { eventPower: eventPower('calamity', 90, 1), state: 'chase',
    hp: 330, maxHp: 1000, dmg: 200, speed: 5, tempo: .8, stagger: 60, staggerNeed: 120 };
  refreshEventPower(en, 105, 13);
  assert.ok(en.maxHp > 1000 && en.speed > 5 && en.tempo < .8);
  assert.ok(Math.abs(en.hp / en.maxHp - .33) < 1e-10);
  assert.equal(en.stagger / en.staggerNeed, .5);
  const after = structuredClone(en);
  for (const blade of [13, 1, 7.5, 13]) refreshEventPower(en, 105, blade);
  assert.deepEqual(en, after);
  en.hp = 0;
  refreshEventPower(en, 150, 13);
  assert.equal(en.hp, 0);
});

test('all twenty forge steps and all refinement ranks get progressively more expensive', () => {
  for (const w of [{ price: 0, tier: 0 }, thunderKatana, { price: 32000, tier: 3 }]) {
    const prices = Array.from({ length: 20 }, (_, lv) => forgePrice(w, lv));
    for (let i = 1; i < prices.length; i++) assert.ok(prices[i] > prices[i - 1]);
    assert.ok(prices[19] - prices[18] > prices[15] - prices[14]);
    for (const base of [4000, 5000, 6000]) {
      for (let rank = 1; rank < 10; rank++)
        assert.ok(refinementPrice(w, base, rank) > refinementPrice(w, base, rank - 1));
    }
  }
  assert.equal(forgePrice(thunderKatana, 0), 1400);
  assert.equal(forgePrice(thunderKatana, 19), 62650);
});
