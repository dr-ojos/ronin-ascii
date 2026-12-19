// The Rōnin Maldito's own fight (the wandering sub-boss of encounters.ts HUNTERS). A plain elite fell
// to a well-equipped ronin in a few combos; this one duels:
//  - he comes at your level or above it (rollLevelBonus, ronin-techniques.ts), never below;
//  - he measures the power you carry, as Shiden does (shiden-power.ts), so better gear does not trivialise him;
//  - he reads your cuts between his attacks: turns a light one aside or slips back out of a heavy one, and
//    answers at once. Swinging without pause makes him read you more often: pace your cuts, dodge his;
//  - struck between his attacks, he may draw straight back;
//  - pinned under a long string of cuts, he bursts out with a short shockwave that throws you back (RONIN_BREAK);
//  - three phases: at half life his deadlier cycle (enemies.ts elite.enraged) opens with Luna sangrienta;
//    at a quarter the curse consumes him (elite.phase3): faster, harder, opening with Juicio del rōnin.
// After each of his titled chains he leaves a real opening, where he neither reads nor counters.
import * as THREE from 'three';
import { enemies } from './enemies';
import { counterStrike } from './enemy-ai';
import { burst, dashGhost, impactRing } from './fx';
import { spray } from './particles';
import { showMsg } from './hud';
import { answerPower } from './shiden-power';
import { collide, isFree } from './physics';
import { surfaceY } from './structures';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import { rnd } from './utils';
import { pinnedBy, RONIN_BREAK, RONIN_READS, readChanceFor, rollLevelBonus } from './ronin-techniques';
import { hurtPlayer } from './damage';
import { foeDmgAt, foeHpAt, foeSpeedAt, foeWindupAt, level } from './progression';
import { clearEnemyAttack, type EnemyAttack } from './enemy-moves';
import type { Enemy } from './types';

const KIND = 'roninMaldito';
const CRIMSON = 0xff2a3c;
/** how far his life and damage can grow over his level's strength, against the power you carry */
const LIFE_CAP = 2.2, DAMAGE_CAP = 1.8;
/** a cut thrown within this many seconds of the last one continues the streak he reads */
const STREAK_GAP = 0.9;

export const isRonin = (en: Enemy) => en.kind === KIND;

const nextCounter = new WeakMap<Enemy, number>();
const nextRead = new WeakMap<Enemy, number>();
const seenPhase = new WeakMap<Enemy, number>();
const measured = new WeakSet<Enemy>();
const levelBonus = new WeakMap<Enemy, number>();
/** when the cuts that landed on him struck (the last few seconds), and when he can burst out again */
const struckAt = new WeakMap<Enemy, number[]>();
const nextBreak = new WeakMap<Enemy, number>();

/** how many levels above yours this foe fights (the HUD shows your level plus this); 0 for any other */
export const foeLevelBonus = (en: Enemy) => levelBonus.get(en) ?? 0;

/** The first moment he is in the world: he rolls his level, yours or above, and grows to match it
 *  as an elite of that level would (foe-scaling.ts). Levelling up afterwards moves both of you alike. */
function rollLevel(en: Enemy) {
  const bonus = rollLevelBonus();
  levelBonus.set(en, bonus);
  if (!bonus) return;
  const from = level(), to = from + bonus;
  const hpK = foeHpAt(to, true) / foeHpAt(from, true);
  en.maxHp = Math.max(1, Math.round(en.maxHp * hpK));
  en.hp = en.maxHp;
  if (en.staggerNeed) en.staggerNeed *= hpK;
  en.dmg = Math.max(1, Math.round(en.dmg * foeDmgAt(to, true) / foeDmgAt(from, true)));
  en.speed *= foeSpeedAt(to) / foeSpeedAt(from);
  en.windup *= foeWindupAt(to) / foeWindupAt(from);
}
let streak = 0, lastCut = -99;

const phaseIndex = (en: Enemy) => Math.min(3, Math.max(1, en.phase ?? 1)) - 1;
const between = (en: Enemy) => (en.state === 'chase' || en.state === 'recover') && en.hp > 0 && (en.dazedT ?? 0) <= 0 && !state.dead;
const chest = (en: Enemy) => en.g.position.clone().setY(en.g.position.y + 1.3 * en.scale);

/** A cut landed on him (boss-mechanics.ts bossHit): between his own attacks he may draw straight back. */
export function roninStruck(en: Enemy) {
  if (!isRonin(en)) return;
  if (pinned(en)) { breakingWave(en); return; }
  if (!between(en)) return;
  const phase = phaseIndex(en);
  if (state.time < (nextCounter.get(en) ?? 0) || Math.random() > RONIN_READS.counterChance[phase]) return;
  nextCounter.set(en, state.time + RONIN_READS.counterCd[phase]);
  counterStrike(en, 'roninCounter');
  burst(chest(en), CRIMSON, 24, 4.5, 0.1);
  showMsg('¡ EL RŌNIN CONTRAATACA !', 0.6);
}

/** Counts a cut that landed; true when the string of them pins him and his wave is ready. */
function pinned(en: Enemy) {
  if (en.hp <= 0 || (en.dazedT ?? 0) > 0 || state.dead) return false;
  const times = (struckAt.get(en) ?? []).filter(t => state.time - t <= RONIN_BREAK.window);
  times.push(state.time);
  struckAt.set(en, times);
  return state.time >= (nextBreak.get(en) ?? 0) && pinnedBy(times, state.time, phaseIndex(en));
}

/** The breaking wave: a ring of cursed force bursts from him, throws you back out of your combo and
 *  frees him to strike first. Dodging through it (invulnerable) spares you the cut, never the push. */
function breakingWave(en: Enemy) {
  const phase = phaseIndex(en), p = en.g.position;
  nextBreak.set(en, state.time + RONIN_BREAK.cd[phase]);
  struckAt.set(en, []);
  // free him from the hit reactions he was caught in, a beat before he strikes back
  clearEnemyAttack(en);
  en.state = 'recover'; en.t = 0.35; en.strikeT = 0; en.knock.set(0, 0, 0);
  const ground = new THREE.Vector3(p.x, p.y + 0.05, p.z);
  impactRing(ground, CRIMSON, RONIN_BREAK.radius);
  impactRing(ground, 0xffffff, RONIN_BREAK.radius * 0.6);
  burst(chest(en), CRIMSON, 70, 7, 0.14);
  spray('glow', ground.clone().setY(p.y + 0.4), CRIMSON, 36, 5.5, 0.09, { gravity: 0.5, life: 0.5, drag: 0.9, jitter: 0.3, noFloor: true, color2: 0x3a0a14 });
  state.shake = Math.max(state.shake, 0.45);
  state.hitStop = Math.max(state.hitStop, 0.06);
  sfx.taiko(0.6);
  showMsg('¡ ONDA DE RUPTURA !', 0.8);
  const dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz);
  if (d > RONIN_BREAK.radius || state.dead) return;
  // your swing is cut short and you are thrown back, out of his reach
  player.attackT = -1; player.combo = 0;
  const ux = d > 0.01 ? dx / d : Math.sin(player.face + Math.PI), uz = d > 0.01 ? dz / d : Math.cos(player.face + Math.PI);
  const shove = RONIN_BREAK.push * (1 - 0.4 * d / RONIN_BREAK.radius), steps = Math.ceil(shove / 0.25);
  for (let i = 0; i < steps; i++) {
    player.pos.x += ux * shove / steps;
    player.pos.z += uz * shove / steps;
    collide(player.pos, 0.45, player.pos.y);
  }
  hurtPlayer(Math.max(1, Math.round(en.dmg * RONIN_BREAK.power)), en.g.position);
}

/**
 * A cut is about to land on him (player.ts strikeWith). Between his attacks he may read it:
 * 'deflect' a light cut (his odachi turns it aside, it barely hurts) or slip back out of a heavy one
 * ('dodge'); either way he answers at once. The longer you keep swinging, the better he reads you.
 */
export function roninReads(en: Enemy, heavy: boolean): 'dodge' | 'deflect' | null {
  if (!isRonin(en)) return null;
  // the streak counts every cut you throw at him, read or not
  streak = state.time - lastCut < STREAK_GAP ? streak + 1 : 1;
  lastCut = state.time;
  if (!between(en)) return null;
  const phase = phaseIndex(en);
  if (state.time < (nextRead.get(en) ?? 0) || Math.random() > readChanceFor(phase, streak)) return null;
  nextRead.set(en, state.time + RONIN_READS.readCd[phase]);
  const from = en.g.position.clone();
  if (!heavy) {
    // steel on steel: the cut turns aside and he answers before you recover
    const at = chest(en);
    burst(at, 0xffffff, 20, 4, 0.08);
    burst(at, CRIMSON, 30, 5, 0.1);
    sfx.hit({ heavy: true, pan: panOf(from.x, from.z), count: 1 });
    state.hitStop = Math.max(state.hitStop, 0.08);
    answer(en, 'roninCounter');
    showMsg(streak >= 4 ? '¡ EL RŌNIN LEE TU RITMO !' : '¡ EL RŌNIN DESVÍA TU CORTE !', 0.7);
    return 'deflect';
  }
  // a heavy cut breaks any guard: he slips back out of its reach and comes straight back through you
  const away = Math.atan2(from.x - player.pos.x, from.z - player.pos.z);
  for (let k = 0; k < 6; k++) {
    const a = away + (k % 2 ? -1 : 1) * k * 0.25, r = rnd(2.4, 3.2);
    const x = from.x + Math.sin(a) * r, z = from.z + Math.cos(a) * r;
    if (Math.hypot(x - en.camp.x, z - en.camp.z) > en.camp.leash - 2 || !isFree(x, z, 1)) continue;
    const spot = { x, z };
    collide(spot, 0.6);
    if (Math.hypot(spot.x - x, spot.z - z) > 0.2) continue;
    dashGhost(from, Math.atan2(spot.x - from.x, spot.z - from.z), 1.0, CRIMSON);
    en.g.position.set(spot.x, surfaceY(spot.x, spot.z), spot.z);
    en.g.rotation.y = Math.atan2(player.pos.x - spot.x, player.pos.z - spot.z);
    en.knock.set(0, 0, 0);
    spray('glow', from.setY(from.y + 1), CRIMSON, 18, 3.2, 0.08, { gravity: 1, life: 0.45, drag: 0.92, jitter: 0.4 });
    answer(en, 'bladeRush');
    showMsg('¡ EL RŌNIN ESQUIVA !', 0.6);
    return 'dodge';
  }
  return null;   // nowhere to slip to: the cut lands
}

/** After a read: his answer, if his blade is ready. */
function answer(en: Enemy, id: 'roninCounter' | 'bladeRush') {
  if (state.time < (nextCounter.get(en) ?? 0)) return;
  nextCounter.set(en, state.time + RONIN_READS.counterCd[phaseIndex(en)]);
  counterStrike(en, id);
}

/** His move is winding up (enemy-ai.ts beginMove): a titled technique announces itself. */
export function roninWindup(en: Enemy, attack: EnemyAttack) {
  if (!isRonin(en) || !attack.move.title) return;
  showMsg('RŌNIN MALDITO · ' + attack.move.title.toUpperCase(), attack.windup + .25);
  burst(chest(en), CRIMSON, 18, 2.5, 0.08);
}

/** His titled chain ended (enemy-ai.ts finishMove): the opening to punish him, he neither reads nor counters. */
export function roninOpening(en: Enemy, attack: EnemyAttack) {
  if (!isRonin(en) || attack.move.next || !(attack.followUp || attack.move.title)) return;
  nextCounter.set(en, Math.max(nextCounter.get(en) ?? 0, state.time + attack.move.recovery + .3));
  nextRead.set(en, Math.max(nextRead.get(en) ?? 0, state.time + attack.move.recovery + .3));
}

/** how much harder he is to stun than another wandering sub-boss, and how briefly (boss-mechanics.ts) */
export const RONIN_STAGGER = 1.25, RONIN_DAZE = 1.8;

/** Every frame (boss-mechanics.ts): he measures you, and the curse takes him at a quarter of his life. */
export function updateRoninMaldito() {
  for (const en of enemies) {
    if (!isRonin(en) || en.hp <= 0) continue;
    if (!levelBonus.has(en)) rollLevel(en);
    const fighting = en.state !== 'idle' && en.state !== 'return' && !state.dead;
    const { life } = answerPower(en, LIFE_CAP, DAMAGE_CAP);
    if (!fighting) { seenPhase.delete(en); continue; }
    if (!measured.has(en)) {
      measured.add(en);
      const bonus = foeLevelBonus(en);
      const rank = `RŌNIN MALDITO · NV ${level() + bonus}` + (bonus ? ` · ${bonus} POR ENCIMA DE TI` : ' · TU MISMO NIVEL');
      showMsg(life > 1.05 ? `${rank}\nmide tu poder · ×${life.toFixed(1)} vida` : rank, 2.2);
    }
    if ((en.phase ?? 1) < 3 && en.enraged && en.hp <= en.maxHp * 0.25) {
      en.phase = 3;
      const at = chest(en);
      burst(at, CRIMSON, 120, 8.5, 0.18);
      burst(at, 0x1a0a10, 60, 6, 0.2);
      impactRing(new THREE.Vector3(en.g.position.x, en.g.position.y + 0.05, en.g.position.z), CRIMSON, 4.5);
      spray('glow', at, CRIMSON, 40, 4, 0.1, { gravity: -1, life: 0.9, drag: 0.93, jitter: 0.6, noFloor: true, color2: 0x3a0a14 });
      if (en.aura) en.aura.intensity = 6;
      state.shake = Math.max(state.shake, 0.5);
      sfx.roar({ big: true, pan: panOf(en.g.position.x, en.g.position.z) });
      showMsg('¡ LA MALDICIÓN CONSUME AL RŌNIN !', 2);
    }
    // each new phase opens with its signature chain, once he is free to start it
    const phase = en.phase ?? 1, seen = seenPhase.get(en) ?? 1;
    if (phase > seen && (en.state === 'chase' || en.state === 'recover') && (en.dazedT ?? 0) <= 0) {
      seenPhase.set(en, phase);
      counterStrike(en, phase >= 3 ? 'juicioMaldito' : 'lunaSangrienta');
    }
  }
}
