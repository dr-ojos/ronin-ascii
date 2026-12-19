// Bosses answer the first hit of each phase with a moving front and a signature chain.
// Elite guards keep their pressure-triggered Ruptura. Earned stuns interrupt both.
import { enemies, KINDS } from './enemies';
import { clearEnemyAttack, moveDef } from './enemy-moves';
import { dungeonFight } from './dungeon-bosses';
import { broodCounter, FRONT_TIME, isBroodBoss, shockFront, type BroodBoss } from './brood-counter';
import { hasElementalCounter, elementalCounter, counterName, type CounterBoss } from './phase-counter';
import { bossInk } from './boss-attack-fx';
import { breakerArmor, breakerBurst, breakerCharge } from './boss-breaker-fx';
import { calamityFront, isWarded, shieldRadius } from './calamity-ward';
import { isRonin } from './ronin-maldito';
import { hurtPlayer } from './damage';
import { getActiveCompanionTargets, hurtCompanion, repelCompanions } from './companions';
import { repelPlayer } from './player';
import { collide } from './physics';
import { showMsg } from './hud';
import { player, state } from './state';
import type { ElementInk } from './melee-elements';
import { counterChain } from './enemy-ai';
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
  wardResponse?: number;
  wave?: { center: Enemy['g']['position']; age: number; dodged: boolean };
}
const poises = new WeakMap<Enemy, Poise>();

// the Rōnin Maldito bursts out of long combos with a wave of his own (ronin-maldito.ts)
const rankOf = (en: Enemy) => isRonin(en) ? null : KINDS[en.kind].boss ? 'boss' : KINDS[en.kind].elite ? 'elite' : null;
const FALLBACK: ElementInk = { id: 'fuego', glow: 0xffa040, edge: 0xffe6b0 };
const inkOf = (en: Enemy) => bossInk(en.kind, en.phase) ?? FALLBACK;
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
  if (!rank || hasElementalCounter(en.kind) || isBroodBoss(en.kind)) return Infinity;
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
export const releasingFront = (en: Enemy) => chargingBreaker(en) || !!poises.get(en)?.wave;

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

type PhaseBoss = BroodBoss | CounterBoss;

function answer(en: Enemy, kind: PhaseBoss, phase: number, p: Poise) {
  // Count the dungeon finale as the first regular turn so it cannot fire twice.
  const finale = phase === 4 && dungeonFight(kind, en.camp.dungeonRoom, en.camp.boss, state.inKuroCastle);
  const move = finale ? finale[3][0] : isBroodBoss(kind)
    ? broodCounter(kind, phase, moveDef) : elementalCounter(kind, phase, inkOf(en));
  if (!counterChain(en, move, !finale)) {
    en.state = 'chase'; en.t = p.armorT = 0;
  }
}

// A Calamity already sends out a much larger, jumpable wave as its shield rises.
// Use that front once, and don't start a chain against a player still stunned by it.
function followWard(en: Enemy, kind: PhaseBoss, p: Poise) {
  const front = calamityFront(en);
  if (front && front.phase > p.answered) {
    p.answered = p.wardResponse = front.phase;
    p.charge = 0;
    p.wave = undefined;
    clearEnemyAttack(en);
    en.strikeT = 0; en.knock.set(0, 0, 0);
  }
  if (!p.wardResponse) return false;
  if ((en.dazedT ?? 0) > 0) return true;
  en.state = 'recover'; en.t = .15;
  en.affixT = Math.max(en.affixT ?? 0, state.time + 3);
  if (front) {
    if (front.charge > 0) return true;
    const reach = Math.max(breakRadius(en), shieldRadius(en) + 1.35);
    if (front.r <= reach + 1) {
      const r = Math.min(reach, front.r);
      if (!front.avoided && front.struck) repelPlayer(front.at, r);
      repelCompanions(front.at, r, en);
    }
    if (front.r < 15) return true;
  }
  if (player.stunT > 0) return true;
  const phase = p.wardResponse;
  p.wardResponse = undefined;
  p.armorT = ARMOR;
  answer(en, kind, phase, p);
  return true;
}

function updatePhase(en: Enemy, kind: PhaseBoss, p: Poise, dt: number) {
  if (en.camp.worldEvent && followWard(en, kind, p)) return;
  if ((en.dazedT ?? 0) > 0 || isWarded(en) || en.camp.wezaemonVisit?.warned) {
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
    answer(en, kind, p.answered, p);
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
  // Resolve crossed thresholds in order, with room to punish between chains.
  const phase = p.answered + 1;
  if (en.hp >= en.maxHp || phase > (en.phase ?? 1) || state.time < p.readyT) return;
  en.affixT = Math.max(en.affixT ?? 0, state.time + 4);
  gather(en, p);
  const name = isBroodBoss(kind) ? KINDS[kind].name.split(',')[0] : counterName(kind, phase);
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
    hurtPlayer(Math.max(4, Math.round(en.dmg * 0.4)), at, en);
    shove(dx, dz, d, Math.min(4.5, r + 1.8 - d));
    // the swing you were in the middle of is lost
    if (player.attackT >= 0 && !player.dancing) { player.attackT = -1; player.melee = false; player.hitDone = true; }
    player.stunT = Math.max(player.stunT, 0.3);
  }
  for (const c of getActiveCompanionTargets()) {
    if (c.flying && c.altitude >= 2.3) continue;
    if (Math.hypot(c.pos.x - at.x, c.pos.z - at.z) < r + c.radius) hurtCompanion(c.slot, Math.round(en.dmg * 0.55), at.clone());
  }
  p.armorT = ARMOR;
  p.readyT = state.time + COOLDOWN[rank];
  en.state = 'chase'; en.t = en.cd = 0;
  showMsg(`¡ RUPTURA !\n${KINDS[en.kind].name.split(',')[0].toUpperCase()} rompe tu asedio`, 1.3);
}

/** every frame, after the foes have moved (battle.ts) */
export function updateBossBreaker(dt: number) {
  for (const en of enemies) {
    const rank = rankOf(en);
    if (!rank || en.hp <= 0) continue;
    const boss = rank === 'boss' && (isBroodBoss(en.kind) || hasElementalCounter(en.kind)) ? en.kind : undefined;
    if (boss && (state.dead || en.state === 'return' || en.state === 'idle')) {
      const prev = poises.get(en);
      if (prev) { prev.charge = 0; poises.delete(en); }
      continue;
    }
    const p = poiseOf(en);
    if (p.armorT > 0) {
      p.armorT -= dt;
      if ((p.fxT -= dt) <= 0) { p.fxT = 0.08; breakerArmor(en, inkOf(en)); }
    }
    if (boss) {
      updatePhase(en, boss, p, dt);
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

