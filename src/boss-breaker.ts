// Ruptura: a boss or guardian held under a stream of blows does not stand there taking them.
// Every hit it takes (katana, techniques, companions, clones, orbs) builds pressure; each blow that cuts
// its attack short builds more. Past a limit it gathers itself (a short, readable tell: the reach drawn
// on the ground, its power collapsing onto it) and bursts: it throws you and your companions back, cuts
// your swing short, and comes straight at you behind a few seconds of armour in which nothing stops it.
// The stun you earn by filling its stagger bar (boss-mechanics.ts) is never cut short by this: that is
// the reward, and a stunned boss cannot break free. Light blows also stop cancelling its attacks once it
// has started one, the way the bosses of the best action games keep their armour through a swing.
import { enemies, KINDS } from './enemies';
import { clearEnemyAttack, moveDef } from './enemy-moves';
import { dungeonFights } from './dungeon-bosses';
import { ironCounter, ironCounterName } from './iron-counter';
import { isIron, type IronKind } from './iron';
import { broodCounter, FRONT_TIME, isBroodBoss, shockFront, type BroodBoss } from './brood-counter';
import { bossInk } from './boss-attack-fx';
import { breakerArmor, breakerBurst, breakerCharge } from './boss-breaker-fx';
import { isWarded } from './calamity-ward';
import { isRonin } from './ronin-maldito';
import { hurtPlayer } from './damage';
import { getActiveCompanionTargets, hurtCompanion, repelCompanions } from './companions';
import { repelPlayer } from './player';
import { collide } from './physics';
import { showMsg } from './hud';
import { player, state } from './state';
import type { ElementInk } from './melee-elements';
import { counterChain, counterStrike } from './enemy-ai';
import type { Enemy } from './types';

/** hits' worth of pressure that sets it off (lower in the later phases) */
export const BREAK_AT = { boss: 12, elite: 9 };
const CHARGE = 0.55;        // seconds of tell: enough to dash out
const ARMOR = 2.4;          // seconds after the burst in which nothing interrupts it
const COOLDOWN = { boss: 7, elite: 9 };
const CALM_AFTER = 0.9;     // seconds without a hit before the pressure starts to drain...
const DRAIN = 3;            // ...by this much per second
const LIGHT = 1.0;          // interrupts shorter than this are shrugged off once it is attacking

interface Poise {
  hp: number; pressure: number; charge: number; armorT: number; readyT: number; hitT: number; dazed: boolean; fxT: number;
  answered: number;
  wave?: { center: Enemy['g']['position']; age: number; dodged: boolean };
}
const poises = new WeakMap<Enemy, Poise>();

// the Rōnin Maldito bursts out of long combos with a wave of his own (ronin-maldito.ts)
const rankOf = (en: Enemy) => isRonin(en) ? null : KINDS[en.kind].boss ? 'boss' : KINDS[en.kind].elite ? 'elite' : null;
const FALLBACK: ElementInk = { id: 'fuego', glow: 0xffa040, edge: 0xffe6b0 };
const inkOf = (en: Enemy) => bossInk(en.kind) ?? FALLBACK;
/** how far the burst reaches: further for the big ones */
export const breakRadius = (en: Enemy) => Math.min(7, 3.4 + 1.25 * Math.min(en.scale, 2.6));

function poiseOf(en: Enemy) {
  let p = poises.get(en);
  if (!p) {
    p = { hp: en.hp, pressure: 0, charge: 0, armorT: 0, readyT: 0, hitT: -99, dazed: false, fxT: 0, answered: 0 };
    poises.set(en, p);
  }
  return p;
}
/** pressure needed right now: the later phases break free sooner */
export function breakNeed(en: Enemy) {
  const rank = rankOf(en);
  if (!rank || isIron(en.kind)) return Infinity;
  const need = en.eventPower ? (en.eventPower.duel ? 5 : 7) : BREAK_AT[rank];
  return need * ((en.phase ?? 1) >= 3 ? 0.7 : (en.phase ?? 1) === 2 ? 0.85 : 1);
}

/** Asked by staggerEnemy (enemy-ai.ts) before a blow cuts a boss short: true means it holds its ground. */
export function poiseHolds(en: Enemy, duration: number) {
  if (!rankOf(en) || en.hp <= 0) return false;
  const p = poiseOf(en);
  // the stun you earned (stagger bar, phase change) always lands, and smothers a Ruptura being gathered
  if ((en.dazedT ?? 0) > 0 && duration <= en.dazedT! + 1e-3) { p.charge = 0; return false; }
  if (p.charge > 0 || p.armorT > 0) return true;
  if ((en.state === 'windup' || en.state === 'charge') && (en.eventPower || duration < LIGHT)) { p.pressure += 0.3; return true; }
  p.pressure += 1.25;
  return false;
}

export const chargingBreaker = (en: Enemy) => (poises.get(en)?.charge ?? 0) > 0;

/** for the dev console and the tests: what a boss's poise looks like now */
export const poiseState = (en: Enemy) => {
  const p = poises.get(en);
  return p ? { pressure: p.pressure, need: breakNeed(en), charging: p.charge > 0, armor: p.armorT, ready: p.readyT - state.time } : null;
};

function gather(en: Enemy, p: Poise) {
  clearEnemyAttack(en);
  en.state = 'recover'; en.t = CHARGE + 0.1; en.strikeT = 0; en.knock.set(0, 0, 0);
  p.charge = CHARGE; p.pressure = 0;
  breakerCharge(en, inkOf(en), breakRadius(en), () => 1 - p.charge / CHARGE, () => p.charge > 0 && en.hp > 0 && !!en.g.parent);
}

// Iron and the brood lords trade the pressure trigger for one response per phase. A real stagger
// can stop the windup without consuming the response, or interrupt the combo.
function updatePhase(en: Enemy, kind: BroodBoss | IronKind, p: Poise, dt: number) {
  if ((en.dazedT ?? 0) > 0 || isWarded(en)) {
    p.charge = p.armorT = 0;
    p.wave = undefined;
    return;
  }
  if (p.wave) {
    const wave = p.wave;
    wave.age += dt;
    const r = breakRadius(en) * shockFront(wave.age / FRONT_TIME);
    if (player.dashT > 0) wave.dodged = true;
    if (!wave.dodged) repelPlayer(wave.center, r);
    repelCompanions(wave.center, r, en);
    if (wave.age < FRONT_TIME) return;
    p.wave = undefined;
    // The dungeon finale is the first turn of phase IV. Launch its own chain
    // behind the wave and count the turn so the boss won't cast it twice.
    const finale = p.answered === 4;
    const move = finale ? dungeonFights[kind][3][0]
      : isIron(kind) ? ironCounter(kind, p.answered, inkOf(en)) : broodCounter(kind, p.answered, moveDef);
    if (!counterChain(en, move, !finale)) {
      en.state = 'chase'; en.t = p.armorT = 0;
    }
    return;
  }
  if (p.charge > 0) {
    if ((p.charge -= dt) > 0) return;
    p.charge = 0;
    p.answered++;
    p.wave = { center: en.g.position.clone(), age: 0, dodged: player.dashT > 0 };
    en.t = FRONT_TIME + .1;
    p.armorT = ARMOR;
    p.readyT = state.time + 3.2;
    breakerBurst(en, inkOf(en), breakRadius(en));
    return;
  }
  // A heavy hit can cross both thresholds during a single flurry. Resolve them
  // in order, spaced apart, without interrupting a counter already in flight.
  const phase = p.answered + 1;
  if (en.hp >= en.maxHp || phase > (en.phase ?? 1) || state.time < p.readyT) return;
  // Keep teleport and frost affixes out of the telegraph and rapid follow-ups.
  en.affixT = Math.max(en.affixT ?? 0, state.time + 4);
  gather(en, p);
  const name = isIron(kind) ? ironCounterName(kind) : KINDS[kind].name.split(',')[0];
  const warning = phase === 4 ? 'Último aliento' : `${phase + 1} contraataques`;
  showMsg(`¡ ONDA EXPANSIVA · ESQUIVA !\n${name} · ${warning}`, 1.2);
}

function shove(dx: number, dz: number, d: number, by: number) {
  if (by <= 0 || d < 1e-3) return;
  const steps = Math.ceil(by / 0.25);
  for (let i = 0; i < steps; i++) {
    player.pos.x += dx / d * by / steps; player.pos.z += dz / d * by / steps;
    collide(player.pos, 0.45, player.pos.y);
  }
}

function burst(en: Enemy, p: Poise) {
  const rank = rankOf(en)!, at = en.g.position, r = breakRadius(en), ink = inkOf(en);
  breakerBurst(en, ink, r);
  const dx = player.pos.x - at.x, dz = player.pos.z - at.z, d = Math.hypot(dx, dz);
  // a dash through it (or any other grace) is the answer to the tell
  if (d < r + 0.45 && !state.dead && player.dashT <= 0 && player.invuln <= 0) {
    hurtPlayer(Math.max(4, Math.round(en.dmg * 0.4)), en);
    shove(dx, dz, d, Math.min(4.5, r + 1.8 - d));
    // the swing you were in the middle of is lost
    if (player.attackT >= 0 && !player.dancing) { player.attackT = -1; player.melee = false; player.hitDone = true; }
    if (en.eventPower && !player.dancing) {
      player.combo = 0; player.lastAttackEnd = -Infinity;
      player.rushing = false; player.orbCast = null;
    }
    player.stunT = Math.max(player.stunT, 0.3);
  }
  for (const c of getActiveCompanionTargets()) {
    if (c.flying && c.altitude >= 2.3) continue;
    if (Math.hypot(c.pos.x - at.x, c.pos.z - at.z) < r + c.radius) hurtCompanion(c.slot, Math.round(en.dmg * 0.55), at.clone());
  }
  p.armorT = en.eventPower ? 2.8 : ARMOR;
  p.readyT = state.time + (en.eventPower ? (en.eventPower.duel ? 4.6 : 5.5) : COOLDOWN[rank]);
  // and straight back at you
  // Lycaon veils on the next tick. In phase II he can turn and pounce twice
  // instead of disappearing again while the previous veil is on cooldown.
  en.state = 'chase'; en.t = 0;
  const counter = en.kind === 'wezaemonOscuro' && d < 12
    ? (en.phase === 3 ? 'umbraSentence' : 'umbraReturn')
    : en.kind === 'wezaemon' && !en.camp.wezaemonVisit?.warned && d < 10
    ? (en.phase === 3 ? 'wezaJudgment' : 'wezaDouble')
    : en.kind === 'lycaon' && en.enraged && en.cd > 0 && d < 12 ? 'lycaonReturn' : null;
  if (!counter) en.cd = 0;
  else if (!state.dead) {
    counterStrike(en, counter);
    if (en.attack) en.attack.skipTurn = true;
  }
  showMsg(`¡ RUPTURA !\n${KINDS[en.kind].name.split(',')[0].toUpperCase()} rompe tu asedio`, 1.3);
}

/** every frame, after the foes have moved (battle.ts) */
export function updateBossBreaker(dt: number) {
  for (const en of enemies) {
    const rank = rankOf(en);
    if (!rank || en.hp <= 0) continue;
    const phaseBoss = isBroodBoss(en.kind) || isIron(en.kind) ? en.kind : undefined;
    if (phaseBoss && (state.dead || en.state === 'return' || en.state === 'idle')) {
      const prev = poises.get(en);
      if (prev) { prev.charge = 0; poises.delete(en); }
      continue;
    }
    const p = poiseOf(en);
    if (p.armorT > 0) {
      p.armorT -= dt;
      if ((p.fxT -= dt) <= 0) { p.fxT = 0.08; breakerArmor(en, inkOf(en)); }
    }
    if (phaseBoss) {
      updatePhase(en, phaseBoss, p, dt);
      continue;
    }
    // a hit is any life it lost since last frame, whoever dealt it
    if (en.hp < p.hp - 1e-3) {
      // Count rapid hits even during long chains. A large critical adds up to two more hits.
      if (en.eventPower) p.pressure += 1 + Math.min(2, 25 * (p.hp - en.hp) / en.maxHp);
      else p.pressure += en.state === 'recover' || en.state === 'chase' ? 1.15 : 0.4;   // more while it is kept from acting
      p.hitT = state.time;
    }
    p.hp = en.hp;
    p.pressure = Math.min(p.pressure, breakNeed(en) * 1.25);   // a long siege does not bank a second burst
    const dazed = (en.dazedT ?? 0) > 0;
    // coming out of a stun you earned it starts from calm
    if (p.dazed && !dazed) p.pressure = 0;
    p.dazed = dazed;
    if (p.charge > 0) {
      if (dazed || isWarded(en) || en.state === 'return' || state.dead) { p.charge = 0; continue; }
      en.state = 'recover'; en.t = Math.max(en.t, 0.1);
      if ((p.charge -= dt) <= 0) { p.charge = 0; burst(en, p); }
      continue;
    }
    if (state.time - p.hitT > CALM_AFTER) p.pressure = Math.max(0, p.pressure - DRAIN * dt);
    if (dazed || isWarded(en) || en.state === 'idle' || en.state === 'return' || state.dead) continue;
    if (en.state === 'windup' || en.state === 'charge') continue;   // it is already answering: let the blow land
    if (p.pressure >= breakNeed(en) && state.time >= p.readyT) gather(en, p);
  }
}

