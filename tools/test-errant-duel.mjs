// node --experimental-strip-types --test tools/test-errant-duel.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerChallenge, breakTruce, challenge, duelDamage, errantMistLevel, holdsMist, inviteToDuel, nextErrantWard, peacefulErrant } from '../src/errant-duel.ts';

const wanderer = () => ({ kind: 'xiakeMaldito' });

test('mist stays through the invitation and the whole duel, including mercy and retaliation', () => {
  const foe = { ...wanderer(), hp: 100, state: 'idle', errant: 'mist' };
  let level = errantMistLevel(0, 1.6, holdsMist(foe));
  assert.equal(level, 1);
  for (const errant of ['duel', 'vendetta']) {
    foe.errant = errant;
    for (const state of ['recover', 'chase', 'windup', 'charge']) {
      foe.state = state;
      level = errantMistLevel(level, 30, holdsMist(foe));
      assert.equal(level, 1);
    }
  }
  foe.hp = 0;
  assert.equal(holdsMist(foe), false);
  assert.equal(holdsMist({ ...foe, hp: 1, errant: 'duel', state: 'return' }), false);
});

test('mist fades over four seconds and can gather again if the truce is broken', () => {
  const foe = { ...wanderer(), hp: 100, state: 'idle', errant: 'passing' };
  const half = errantMistLevel(1, 2, holdsMist(foe));
  assert.equal(half, .5);
  assert.equal(errantMistLevel(half, 2, false), 0);
  assert.ok(breakTruce(foe));
  assert.equal(errantMistLevel(half, .7, holdsMist(foe)), 1);
  assert.equal(errantMistLevel(0, 1.4, holdsMist(foe)), 1);
});

test('only an accepted invitation leads to the one-third mercy question', () => {
  const foe = { ...wanderer(), errant: 'approach' };
  inviteToDuel(foe);
  assert.equal(challenge, undefined);
  assert.equal(duelDamage(foe, 420, 420, 40), 0);
  foe.errant = 'mist';
  inviteToDuel(foe);
  assert.equal(challenge, foe);
  assert.equal(answerChallenge(true), foe);
  assert.equal(foe.errant, 'duel');
  assert.equal(breakTruce(foe), false);
  assert.equal(duelDamage(foe, 420, 420, 410), 280);
  assert.equal(challenge, foe);
  answerChallenge(true);
  assert.equal(duelDamage(foe, 140, 420, 150), 150);
  assert.equal(challenge, undefined);
});

test('declining lets the wanderer pass without a second invitation, attacking him forfeits mercy', () => {
  const foe = { ...wanderer(), errant: 'mist' };
  inviteToDuel(foe);
  answerChallenge(false);
  assert.equal(foe.errant, 'passing');
  assert.ok(peacefulErrant(foe));
  inviteToDuel(foe);
  assert.equal(challenge, undefined);
  assert.equal(duelDamage(foe, 100, 100, 100), 0);
  assert.ok(breakTruce(foe));
  assert.equal(foe.errant, 'vendetta');
  assert.equal(peacefulErrant(foe), false);
  assert.equal(breakTruce(foe), false);
  assert.equal(duelDamage(foe, 100, 100, 100), 100);
  assert.equal(challenge, undefined);
});

test('striking before accepting also bypasses both questions', () => {
  for (const errant of ['approach', 'mist']) {
    const foe = { ...wanderer(), errant };
    assert.ok(breakTruce(foe));
    inviteToDuel(foe);
    assert.equal(duelDamage(foe, 80, 120, 100), 100);
    assert.equal(challenge, undefined);
  }
});

test('only a hit from the cursed wanderer that reaches one third offers mercy', () => {
  const foe = wanderer();
  assert.equal(duelDamage(undefined, 100, 120, 110), 110);
  assert.equal(duelDamage({ kind: 'roninMaldito' }, 100, 120, 90), 90);
  assert.equal(duelDamage(foe, 120, 120, 79), 79);
  assert.equal(duelDamage(foe, 32, 120, 0), 0);
  assert.equal(challenge, undefined);
  assert.equal(duelDamage(foe, 41, 120, 1), 1);
  assert.equal(challenge, foe);
  assert.equal(answerChallenge(), foe);
  assert.equal(challenge, undefined);
});

test('even a lethal strike stops at one third, only once per opponent', () => {
  const foe = wanderer();
  assert.equal(duelDamage(foe, 420, 420, 999), 280);
  assert.equal(answerChallenge(), foe);
  assert.equal(duelDamage(foe, 420, 420, 999), 999);
  assert.equal(challenge, undefined);
  const next = wanderer();
  assert.equal(duelDamage(next, 101, 101, 75), 68);
  assert.equal(answerChallenge(), next);
});

test('someone already below one third is spared without healing', () => {
  const foe = wanderer();
  assert.equal(duelDamage(foe, 1, 150, 35), 0);
  assert.equal(answerChallenge(), foe);
  assert.equal(duelDamage(foe, 1, 150, 35), 35);
  assert.equal(answerChallenge(), undefined);
});

import { eventPower, eventRole, isWezaemon, refreshEventPower, rescaleStat, ERRANT_POWER } from '../src/event-balance.ts';
import { eclipseAction, eclipseHit } from '../src/eclipse-duel.ts';

test('the wanderer shares dark duel scaling but never acquires the gate or the sentries', () => {
  assert.equal(ERRANT_POWER, 1.1);
  const foe = wanderer();
  assert.equal(eventRole(foe.kind, { hunter: true }), eventRole('wezaemonOscuro', {}));
  assert.equal(isWezaemon(foe.kind), false);
  assert.equal(eclipseAction({ ...foe, hp: 1, maxHp: 100 }, false), undefined);
});

test('the three veils are sequential even on a lethal burst and do not depend on enrage', () => {
  for (const errant of ['duel','vendetta']) {
    const foe = {...wanderer(), errant, state:'windup', maxHp:1000, errantWards:0};
    for (const [threshold,share] of [[750,.12],[500,.16],[250,.20]]) {
      foe.hp = threshold + 1;
      assert.equal(nextErrantWard(foe),undefined);
      foe.hp = threshold;
      assert.equal(nextErrantWard(foe).share,share);
      foe.hp = -100;
      assert.equal(nextErrantWard(foe).at,threshold/1000);
      foe.errantWards++;
    }
    assert.equal(nextErrantWard(foe),undefined);
  }
});

test('no veils during a truce, return, or another duel', () => {
  const foe = {...wanderer(), hp:100, maxHp:500, state:'chase'};
  for (const errant of ['approach','mist','passing'])
    assert.equal(nextErrantWard({...foe,errant}),undefined);
  assert.equal(nextErrantWard({...foe,state:'return'}),undefined);
  assert.equal(nextErrantWard({...foe,kind:'wezaemonOscuro'}),undefined);
});

test('the solo wanderer hits harder after armour, with a separate 20% ceiling', () => {
  const foe = wanderer();
  assert.equal(eclipseHit(foe, 0, 500), 0);
  assert.ok(Math.abs(eclipseHit(foe, 100, 500) - 56) < 1e-8);
  assert.equal(eclipseHit(foe, 1200, 500), 100);
  assert.equal(eclipseHit(foe, 1200, 250), 50);
  assert.equal(eclipseHit({ kind: 'wezaemonOscuro' }, 1200, 500), 40);
});

test('four heavy hits reach the mercy offer in normal difficulty and it only interrupts once', () => {
  const foe = { ...wanderer(), errant: 'duel' };
  let hp = 500;
  const hit = eclipseHit(foe, 1200, hp);
  for (let i = 0; i < 3; i++) hp -= duelDamage(foe, hp, 500, hit);
  assert.equal(hp, 200);
  assert.equal(challenge, undefined);
  hp -= duelDamage(foe, hp, 500, hit);
  assert.equal(hp, 166);
  assert.equal(answerChallenge(true), foe);
  assert.equal(duelDamage(foe, hp, 500, hit), 100);
  assert.equal(challenge, undefined);
});

test('the ten percent advantage survives fury, level changes and weapon swaps without stacking', () => {
  function make(kind, boost) {
    const maxHp = Math.round(21479 * boost);
    return { kind, eventPower: eventPower(eventRole(kind, {}), 100, 1), state: 'chase',
      hp: maxHp / 2, maxHp, dmg: rescaleStat(kind, Math.round(430 * boost), 1.12),
      speed: 13.55 * boost, tempo: .6, stagger: 25, staggerNeed: 100 };
  }
  const dark = make('wezaemonOscuro', 1), foe = make('xiakeMaldito', ERRANT_POWER);
  for (const [level, blade] of [[100,1], [105,13], [105,2], [130,16], [150,1]]) {
    for (const en of [dark, foe]) refreshEventPower(en, level, blade);
    assert.equal(foe.maxHp, Math.round(dark.maxHp * 1.1));
    assert.equal(foe.dmg, Math.round(dark.dmg * 1.1));
    assert.ok(Math.abs(foe.speed / dark.speed - 1.1) < 1e-10);
    assert.ok(Math.abs(foe.hp / foe.maxHp - .5) < 1e-10);
    assert.equal(foe.stagger / foe.staggerNeed, .25);
  }
});
