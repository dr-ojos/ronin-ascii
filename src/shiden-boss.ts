// Shiden's own tricks, for both of his forms:
//  - Shiden, el Filo Carmesí, the final boss of the red portals (dungeon.ts), conjures ice reflections;
//  - Shiden, el Filo de Neón, the wandering sub-boss (encounters.ts HUNTERS), conjures fire and ice ones.
// Both answer cuts with a fast counter-draw, leave afterimages when they dash and light up their big cuts.
// Both also read your cuts: between their own attacks they sidestep a blow or deflect a light one and
// answer at once; the opening after their big combos is where they can be punished.
// A reflection carries 65 % of its maker's life and damage, and shatters when he falls.
import * as THREE from 'three';
import { enemies, spawnEnemy } from './enemies';
import { counterStrike } from './enemy-ai';
import { burst, dashGhost, impactRing } from './fx';
import { spray } from './particles';
import { showMsg } from './hud';
import { answerPower } from './shiden-power';
import { collide, isFree } from './physics';
import { pullOntoDungeonFloor } from './dungeon';
import { surfaceY } from './structures';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import { rnd } from './utils';
import type { EnemyAttack } from './enemy-moves';
import { fallingBlades, shidenDash, shidenSlash, SHIDEN_PALETTES, type ShidenElement } from './shiden-fx';
import type { Enemy, EnemyKind } from './types';

type Element = 'ice' | 'fire';
interface Caster {
  /** per phase (1, 2, 3): chance to answer a cut, and seconds before it can answer again */
  counterChance: number[];
  counterCd: number[];
  /** per phase: chance to read a cut before it lands (sidestep it, or deflect a light one), and seconds
   *  before he can read the next one */
  evadeChance: number[];
  evadeCd: number[];
  /** per phase: reflections alive at once, and seconds between conjurings */
  maxReflections: number[];
  every: [number, number][];
  /** the reflections it conjures, taken in turn */
  elements: Element[];
  /** the light of its dashes and big cuts */
  tint: number;
}
const CASTERS: Partial<Record<EnemyKind, Caster>> = {
  shidenCarmesi: {
    counterChance: [0.5, 0.66, 0.8], counterCd: [1.9, 1.4, 1.0],
    evadeChance: [0.3, 0.38, 0.46], evadeCd: [1.7, 1.3, 1.0],
    maxReflections: [1, 2, 3], every: [[11, 14], [8.5, 11], [6.5, 8.5]], elements: ['ice'], tint: 0xff6a2a
  },
  shidenNeon: {
    counterChance: [0.46, 0.62, 0.62], counterCd: [2.0, 1.5, 1.5],
    evadeChance: [0.26, 0.36, 0.36], evadeCd: [1.8, 1.3, 1.3],
    maxReflections: [1, 2, 2], every: [[11, 14], [8, 10.5], [8, 10.5]], elements: ['fire', 'ice'], tint: 0x57e8ff
  }
};
const REFLECTIONS: Record<Element, EnemyKind> = { ice: 'shidenHielo', fire: 'shidenFuego' };
const ELEMENT_OF: Partial<Record<EnemyKind, Element>> = { shidenHielo: 'ice', shidenFuego: 'fire' };
const LOOK: Record<Element, { light: number; deep: number; word: string }> = {
  ice: { light: 0xdff8ff, deep: 0x7fd8ff, word: 'HIELO' },
  fire: { light: 0xffd27a, deep: 0xff4a1e, word: 'FUEGO' }
};
/** a reflection carries this share of its maker's life and damage at the moment it is conjured */
const REFLECTION_SHARE = 0.65;

const nextCounter = new WeakMap<Enemy, number>();
const nextEvade = new WeakMap<Enemy, number>();
const nextConjure = new WeakMap<Enemy, number>();
const conjured = new WeakMap<Enemy, number>();
const measured = new WeakSet<Enemy>();

const phaseIndex = (en: Enemy) => Math.min(3, Math.max(1, en.phase ?? 1)) - 1;
const reflectionsOf = (maker: Enemy) => enemies.filter(e => e.cloneOf === maker && e.hp > 0 && !e.shattered);
/** the colours of each Shiden form's attacks (shiden-fx.ts) */
const ART: Partial<Record<EnemyKind, ShidenElement>> = { shidenNeon: 'neon', shidenCarmesi: 'flame', shidenFuego: 'flame', shidenHielo: 'ice' };
export const shidenElement = (kind: EnemyKind) => ART[kind];
const tintOf = (en: Enemy) => ART[en.kind] && SHIDEN_PALETTES[ART[en.kind]!].mid;

/** A cut landed on Shiden (boss-mechanics.ts bossHit): between his own attacks he may draw straight back. */
export function shidenStruck(en: Enemy) {
  const caster = CASTERS[en.kind];
  if (!caster || en.hp <= 0 || (en.dazedT ?? 0) > 0 || state.dead) return;
  if (en.state !== 'chase' && en.state !== 'recover') return;
  const phase = phaseIndex(en);
  if (state.time < (nextCounter.get(en) ?? 0) || Math.random() > caster.counterChance[phase]) return;
  nextCounter.set(en, state.time + caster.counterCd[phase]);
  counterStrike(en, 'counterCut');
  const at = en.g.position.clone();
  at.y += 1.3 * en.scale;
  burst(at, caster.tint, 26, 4.5, 0.1);
  showMsg('¡ SHIDEN CONTRAATACA !', 0.6);
}

/**
 * A cut is about to land on Shiden (player.ts strikeWith): between his own attacks he may read it.
 * 'dodge': he steps out of it to your flank, leaving an afterimage; 'deflect': his blade turns a light
 * cut aside (a heavy one breaks through, so he can only sidestep it). Either way he answers at once.
 */
export function shidenReads(en: Enemy, heavy: boolean): 'dodge' | 'deflect' | null {
  const caster = CASTERS[en.kind];
  if (!caster || en.hp <= 0 || (en.dazedT ?? 0) > 0 || state.dead) return null;
  if (en.state !== 'chase' && en.state !== 'recover') return null;
  const phase = phaseIndex(en);
  if (state.time < (nextEvade.get(en) ?? 0) || Math.random() > caster.evadeChance[phase]) return null;
  nextEvade.set(en, state.time + caster.evadeCd[phase]);
  const tint = tintOf(en) ?? caster.tint;
  const from = en.g.position.clone();
  if (!heavy && Math.random() < 0.45) {
    // the deflection: steel on steel, and he cuts back before you recover
    const at = from.clone().setY(from.y + 1.3 * en.scale);
    burst(at, 0xffffff, 22, 4, 0.08);
    burst(at, tint, 30, 5, 0.1);
    sfx.hit({ heavy: true, pan: panOf(from.x, from.z), count: 1 });
    state.hitStop = Math.max(state.hitStop, 0.08);
    answer(en, caster, phase);
    showMsg('¡ SHIDEN DESVÍA TU CORTE !', 0.7);
    return 'deflect';
  }
  // the sidestep: a short flash to one side of you, then he turns on you
  const bearing = Math.atan2(from.x - player.pos.x, from.z - player.pos.z);
  const r = Math.max(2.4, Math.min(3.4, Math.hypot(from.x - player.pos.x, from.z - player.pos.z) + 0.6));
  for (let k = 0; k < 8; k++) {
    const a = bearing + (k % 2 ? -1 : 1) * rnd(0.9, 1.5);
    const x = player.pos.x + Math.sin(a) * r, z = player.pos.z + Math.cos(a) * r;
    if (Math.hypot(x - en.camp.x, z - en.camp.z) > en.camp.leash - 2 || !isFree(x, z, 1)) continue;
    const spot = { x, z };
    if (state.inDungeon) pullOntoDungeonFloor(spot, from);
    collide(spot, 0.6);
    if (Math.hypot(spot.x - x, spot.z - z) > 0.2) continue;
    const yaw = Math.atan2(spot.x - from.x, spot.z - from.z);
    dashGhost(from, yaw, 1.1, tint);
    en.g.position.set(spot.x, surfaceY(spot.x, spot.z), spot.z);
    en.g.rotation.y = Math.atan2(player.pos.x - spot.x, player.pos.z - spot.z);
    en.knock.set(0, 0, 0);
    spray('glow', from.setY(from.y + 1), tint, 20, 3.4, 0.08, { gravity: 1, life: 0.45, drag: 0.92, jitter: 0.4 });
    sfx.warn(panOf(spot.x, spot.z));
    answer(en, caster, phase);
    showMsg('¡ SHIDEN ESQUIVA !', 0.6);
    return 'dodge';
  }
  return null;   // nowhere to step: the cut lands
}

/** After a read: a counter-draw straight back, if his blade is ready. */
function answer(en: Enemy, caster: Caster, phase: number) {
  if (state.time < (nextCounter.get(en) ?? 0)) return;
  nextCounter.set(en, state.time + caster.counterCd[phase]);
  counterStrike(en, 'counterCut');
}

/** Raises up to `n` reflections at Shiden's side, within the cap of his current phase. */
export function conjureReflections(maker: Enemy, n = 1) {
  const caster = CASTERS[maker.kind];
  if (!caster || maker.hp <= 0) return 0;
  const count = Math.min(n, caster.maxReflections[phaseIndex(maker)] - reflectionsOf(maker).length);
  if (count <= 0) return 0;
  const b = maker.g.position, toward = Math.atan2(player.pos.x - b.x, player.pos.z - b.z);
  const raised = new Set<Element>();
  for (let i = 0; i < count; i++) {
    const turn = conjured.get(maker) ?? 0;
    conjured.set(maker, turn + 1);
    const element = caster.elements[turn % caster.elements.length], look = LOOK[element];
    raised.add(element);
    // beside him, turned out towards your flank
    let x = b.x, z = b.z;
    for (let k = 0; k < 10; k++) {
      const a = toward + (i % 2 ? -1 : 1) * (rnd(1.0, 1.8) + k * 0.35), r = rnd(2.6, 3.8);
      x = b.x + Math.sin(a) * r; z = b.z + Math.cos(a) * r;
      if (isFree(x, z, 1)) break;
    }
    const spot = { x, z };
    collide(spot, 0.6);
    spawnEnemy(maker.camp, REFLECTIONS[element], spot.x, spot.z);
    const reflection = enemies[enemies.length - 1];
    reflection.cloneOf = maker;
    reflection.maxHp = reflection.hp = Math.max(1, Math.round(maker.maxHp * REFLECTION_SHARE));
    reflection.dmg = Math.max(1, Math.round(maker.dmg * REFLECTION_SHARE));
    reflection.state = 'chase';
    reflection.t = rnd(0.35, 0.7);
    reflection.g.rotation.y = maker.g.rotation.y;
    maker.camp.roster.push(reflection.kind);
    const at = new THREE.Vector3(spot.x, reflection.g.position.y + 1.1, spot.z);
    burst(at, look.light, 60, 6, 0.14);
    impactRing(new THREE.Vector3(spot.x, reflection.g.position.y + 0.05, spot.z), look.deep, 2.4);
    if (element === 'ice') spray('vapor', at, 0xf0fcff, 22, 1.6, 0.09, { gravity: -0.6, life: 1.1, drag: 0.95, jitter: 0.5, noFloor: true, color2: 0x8fe6ff });
    else spray('flame', at, 0xffe08a, 34, 2.2, 0.09, { gravity: -2.6, life: 0.9, drag: 0.94, jitter: 0.5, noFloor: true, color2: 0xff3412 });
  }
  const pan = panOf(b.x, b.z);
  if (raised.has('ice')) sfx.crystalShard(pan);
  if (raised.has('fire')) sfx.taiko(0.6);
  const words = [...raised].map(e => LOOK[e].word).join(' Y ');
  showMsg(count > 1 ? `¡ SHIDEN CONJURA REFLEJOS DE ${words} !` : `¡ SHIDEN CONJURA UN REFLEJO DE ${words} !`, 1.4);
  return count;
}

/** Shiden fell or gave up the fight: every reflection he made leaves with him (no loot, no camp count). */
export function shatterReflections(maker: Enemy) {
  for (const reflection of enemies) {
    if (reflection.cloneOf !== maker || reflection.shattered) continue;
    reflection.shattered = true;
    reflection.hp = 0;
    const r = reflection.camp.roster.indexOf(reflection.kind);
    if (r >= 0) reflection.camp.roster.splice(r, 1);
  }
}

/** A reflection breaking apart: frost shards and the crack of ice, or a gust of embers. */
export function shatterReflection(reflection: Enemy, at: THREE.Vector3) {
  const scale = reflection.scale, pan = panOf(at.x, at.z);
  if (ELEMENT_OF[reflection.kind] === 'fire') {
    burst(at, 0xffd27a, 90, 7.5, 0.14);
    burst(at, 0xff4a1e, 50, 5, 0.12);
    spray('flame', at, 0xffe08a, 40, 2.6, 0.08 * scale, { gravity: -2.2, life: 0.9, drag: 0.93, jitter: 0.45 * scale, noFloor: true, color2: 0xff3412 });
    sfx.death({ big: false, pan });
    return;
  }
  burst(at, 0xdff8ff, 90, 7.5, 0.14);
  burst(at, 0x7fd8ff, 40, 5, 0.1);
  spray('vapor', at, 0xf0fcff, 26, 2.2, 0.08 * scale, { gravity: 1.4, life: 0.9, drag: 0.94, jitter: 0.45 * scale, noFloor: true, color2: 0x8fe6ff });
  sfx.crystalShatter(pan);
}

export function shidenWindup(en: Enemy, attack: EnemyAttack) {
  const element = ART[en.kind];
  if (!element) return;
  const palette = SHIDEN_PALETTES[element], u = attack.warning.material.uniforms;
  u.uFill.value.setHex(palette.mid);
  u.uEdge.value.setHex(palette.mid).lerp(new THREE.Color(palette.core), .54);
  fallingBlades(attack, element);
  if (attack.move.title) showMsg('SHIDEN · ' + attack.move.title.toUpperCase(), attack.windup + .25);
}

/** Shiden's move lands (enemy-ai.ts executeMove): a burst of light on the big cuts and at the start of a dash. */
export function shidenFlourish(en: Enemy, attack: EnemyAttack) {
  const element = ART[en.kind];
  if (!element) return;
  const tint = SHIDEN_PALETTES[element].mid;
  const { move, origin, yaw } = attack;
  // Leave a real opening after the last beat, even in the final phase.
  if ((attack.followUp || move.title) && !move.next) {
    const travel = move.shape === 'charge' ? move.duration ?? 0 : 0;
    nextCounter.set(en, Math.max(nextCounter.get(en) ?? 0, state.time + travel + .54));
    nextEvade.set(en, Math.max(nextEvade.get(en) ?? 0, state.time + travel + .9));
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  if (move.shape === 'charge') {
    shidenDash(element, origin, yaw, attack.length, move.duration ?? 0.36, en.scale);
    dashGhost(origin, yaw, 1.15, tint);
    impactRing(origin.clone(), tint, 2.6);
    spray('glow', origin.clone().setY(origin.y + 1), tint, 26, 4, 0.09, { gravity: 1, life: 0.5, drag: 0.92, jitter: 0.4 });
  } else if (move.shape === 'arc' && !move.heal) {
    // every cut draws its blade of light; the sweeping and the crushing ones also ring the ground
    const heavy = move.angle >= Math.PI * 0.9 || move.power >= 1.3;
    shidenSlash(element, origin, yaw, move.radius, move.angle, en.scale, heavy);
    if (heavy) {
      if (move.angle < Math.PI) impactRing(origin.clone(), tint, move.radius * 0.8);
      state.shake = Math.max(state.shake, 0.32);
    }
  } else if (move.shape === 'wave') {
    impactRing(origin.clone(), tint, 3.2);
    const at = origin.clone().add(new THREE.Vector3(fx * 1.2, 0.9, fz * 1.2));
    spray(SHIDEN_PALETTES[element].spark, at, SHIDEN_PALETTES[element].core, 22, 3.4, 0.09,
      { gravity: -0.4, life: 0.6, drag: 0.92, jitter: 0.6, noFloor: true, color2: tint });
    state.shake = Math.max(state.shake, 0.25);
  }
}

/** Every frame of a Shiden dash: a trail of afterimages behind him. */
export function shidenTrail(en: Enemy, yaw: number) {
  const tint = tintOf(en);
  if (tint !== undefined && Math.random() < 0.6) dashGhost(en.g.position, yaw, 0.8, tint);
}

/** Every frame (boss-mechanics.ts): the conjuring rhythm, and the reflections' end when he stops fighting. */
export function updateShidenBoss() {
  for (const en of enemies) {
    const caster = CASTERS[en.kind];
    if (!caster || en.hp <= 0) continue;
    // he answers the power you carry (shiden-power.ts), and says so the first time he faces you
    const { life } = answerPower(en);
    if (en.state !== 'idle' && en.state !== 'return' && !measured.has(en)) {
      measured.add(en);
      if (life > 1.05) showMsg(`SHIDEN MIDE TU PODER · ×${life.toFixed(1)} vida`, 1.8);
    }
    if (en.state === 'idle' || en.state === 'return' || state.dead) {
      shatterReflections(en);
      nextConjure.delete(en);
      continue;
    }
    const due = nextConjure.get(en);
    if (due === undefined) { nextConjure.set(en, state.time + rnd(6, 8)); continue; }
    if (state.time < due || (en.dazedT ?? 0) > 0 || en.state === 'windup' || en.state === 'charge') continue;
    const [lo, hi] = caster.every[phaseIndex(en)];
    nextConjure.set(en, state.time + rnd(lo, hi));
    conjureReflections(en);
  }
}
