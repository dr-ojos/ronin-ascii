// Shiden's own tricks, for both of his forms:
//  - Shiden, el Filo Carmesí, the final boss of the red portals (dungeon.ts), conjures ice reflections;
//  - Shiden, el Filo de Neón, the wandering sub-boss (encounters.ts HUNTERS), conjures fire and ice ones.
// Both answer cuts with a fast counter-draw, leave afterimages when they dash and light up their big cuts.
// Both also read your cuts: between their own attacks they sidestep a blow or deflect a light one and
// answer at once; the opening after their big combos is where they can be punished.
// A reflection carries 65 % of its maker's life and damage, and shatters when he falls.
import * as THREE from 'three';
import { enemies, spawnEnemy } from './enemies';
import { releasingFront } from './boss-breaker';
import { counterStrike } from './enemy-ai';
import { impactRing } from './fx';
import { spray } from './particles';
import { showMsg } from './hud';
import { announce } from './announce';
import { answerPower } from './shiden-power';
import { collide, isFree } from './physics';
import { pullOntoDungeonFloor } from './dungeon';
import { surfaceY } from './structures';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import { rnd } from './utils';
import type { EnemyAttack } from './enemy-moves';
import { castShidenWavesIn, fallingBlades, shidenAfterimage, shidenBladeImpact, shidenDash, shidenDashCut, shidenGlint, shidenImplode, shidenSlash, shidenTone, shidenWindupFx, SHIDEN_PALETTES, type ShidenElement } from './shiden-fx';
import { moveDef } from './enemy-moves';
import { shidenTechniques } from './shiden-techniques';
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
    maxReflections: [1, 2, 3], every: [[11, 14], [8.5, 11], [6.5, 8.5]], elements: ['ice'], tint: 0xff0738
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
const ART: Partial<Record<EnemyKind, ShidenElement>> = { shidenNeon: 'neon', shidenCarmesi: 'crimson', shidenFuego: 'flame', shidenHielo: 'ice' };
export const shidenElement = (kind: EnemyKind) => ART[kind];
const tintOf = (en: Enemy) => ART[en.kind] && SHIDEN_PALETTES[ART[en.kind]!].mid;

/** A cut landed on Shiden (boss-mechanics.ts bossHit): between his own attacks he may draw straight back. */
export function shidenStruck(en: Enemy) {
  const caster = CASTERS[en.kind];
  if (!caster || releasingFront(en) || en.hp <= 0 || (en.dazedT ?? 0) > 0 || state.dead) return;
  if (en.state !== 'chase' && en.state !== 'recover') return;
  const phase = phaseIndex(en);
  if (state.time < (nextCounter.get(en) ?? 0) || Math.random() > caster.counterChance[phase]) return;
  nextCounter.set(en, state.time + caster.counterCd[phase]);
  counterStrike(en, 'counterCut');
  const at = en.g.position.clone();
  at.y += 1.3 * en.scale;
  spray('plasma', at, caster.tint, 26, 4.5, 0.1);
  showMsg('¡ SHIDEN CONTRAATACA !', 0.6);
}

/**
 * A cut is about to land on Shiden (player.ts strikeWith): between his own attacks he may read it.
 * 'dodge': he steps out of it to your flank, leaving an afterimage; 'deflect': his blade turns a light
 * cut aside (a heavy one breaks through, so he can only sidestep it). Either way he answers at once.
 */
export function shidenReads(en: Enemy, heavy: boolean): 'dodge' | 'deflect' | null {
  const caster = CASTERS[en.kind];
  if (!caster || releasingFront(en) || en.hp <= 0 || (en.dazedT ?? 0) > 0 || state.dead) return null;
  if (en.state !== 'chase' && en.state !== 'recover') return null;
  const phase = phaseIndex(en);
  if (state.time < (nextEvade.get(en) ?? 0) || Math.random() > caster.evadeChance[phase]) return null;
  nextEvade.set(en, state.time + caster.evadeCd[phase]);
  const tint = tintOf(en) ?? caster.tint;
  const from = en.g.position.clone();
  if (!heavy && Math.random() < 0.45) {
    // the deflection: steel on steel, and he cuts back before you recover
    const at = from.clone().setY(from.y + 1.3 * en.scale);
    spray('plasma', at, 0xffffff, 22, 4, 0.08);
    spray('plasma', at, tint, 30, 5, 0.1);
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
    shidenAfterimage(from, yaw, 1.1, tint);
    en.g.position.set(spot.x, surfaceY(spot.x, spot.z), spot.z);
    en.g.rotation.y = Math.atan2(player.pos.x - spot.x, player.pos.z - spot.z);
    en.knock.set(0, 0, 0);
    spray('plasma', from.setY(from.y + 1), tint, 20, 3.4, 0.08, { gravity: 1, life: 0.45, drag: 0.92, jitter: 0.4 });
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
    spray('plasma', at, look.light, 60, 6, 0.14);
    impactRing(new THREE.Vector3(spot.x, reflection.g.position.y + 0.05, spot.z), look.deep, 2.4, 'world');
    if (element === 'ice') spray('plasma', at, 0xf0fcff, 22, 1.6, 0.09, { gravity: -0.6, life: 1.1, drag: 0.95, jitter: 0.5, noFloor: true, color2: 0x8fe6ff });
    else spray('plasma', at, 0xffe08a, 34, 2.2, 0.09, { gravity: -2.6, life: 0.9, drag: 0.94, jitter: 0.5, noFloor: true, color2: 0xff3412 });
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
    spray('plasma', at, 0xffd27a, 90, 7.5, 0.14);
    spray('plasma', at, 0xff4a1e, 50, 5, 0.12);
    spray('plasma', at, 0xffe08a, 40, 2.6, 0.08 * scale, { gravity: -2.2, life: 0.9, drag: 0.93, jitter: 0.45 * scale, noFloor: true, color2: 0xff3412 });
    sfx.death({ big: false, pan });
    return;
  }
  spray('plasma', at, 0xdff8ff, 90, 7.5, 0.14);
  spray('plasma', at, 0x7fd8ff, 40, 5, 0.1);
  spray('plasma', at, 0xf0fcff, 26, 2.2, 0.08 * scale, { gravity: 1.4, life: 0.9, drag: 0.94, jitter: 0.45 * scale, noFloor: true, color2: 0x8fe6ff });
  sfx.crystalShatter(pan);
}

/** how far into his fight a form is (1..3): the boss's phase, an elite's enrage */
const tierOf = (en: Enemy) => en.phase ?? (en.enraged ? 2 : 1);
/** the colours of a form's attacks at this point of the fight (shiden-fx.ts) */
const toneOf = (en: Enemy) => ART[en.kind] && shidenTone(ART[en.kind]!, tierOf(en));

type Flavor = 'cut' | 'counter' | 'parry' | 'eclipse' | 'hollow' | 'implode' | 'dash' | 'fan' | 'wheel' | 'blades' | 'sky';
/** Each technique has its own read: what it gathers on the wind-up and how it lands. */
function flavorOf(move: EnemyAttack['move']): Flavor {
  switch (move.shape) {
    case 'charge': return 'dash';
    case 'wave': return (move.fan ?? 1) >= 6 ? 'wheel' : 'fan';
    case 'zones': return move.effect === 'blades' ? 'blades' : 'sky';
    case 'volley': return 'fan';
    case 'arc':
      if (move === moveDef('counterCut')) return 'counter';
      if (move.parry) return 'parry';
      if (move.innerRadius) return 'hollow';
      if (move === shidenTechniques.hollowMoon.next) return 'implode';
      return move.power >= 1.3 || move.angle >= Math.PI * 0.95 ? 'eclipse' : 'cut';
  }
}
// The wind-up of each: the ring closing in at his feet (× his scale), the motes drawn into him per
// second, and when the glint flashes on the edge (the beat to dodge on) and how big it is.
const WINDUP: Record<Flavor, { ring: number; motes: number; glintAt: number; glint: number }> = {
  cut:     { ring: 0,   motes: 36,  glintAt: 0.8,  glint: 1.4 },
  counter: { ring: 0,   motes: 0,   glintAt: 0.5,  glint: 1.9 },
  parry:   { ring: 1.5, motes: 30,  glintAt: 0.82, glint: 1.7 },
  eclipse: { ring: 2.8, motes: 90,  glintAt: 0.8,  glint: 2.4 },
  hollow:  { ring: 4,   motes: 110, glintAt: 0.8,  glint: 2.2 },
  implode: { ring: 0,   motes: 70,  glintAt: 0.75, glint: 2 },
  dash:    { ring: 1.3, motes: 70,  glintAt: 0.78, glint: 1.8 },
  fan:     { ring: 2.1, motes: 80,  glintAt: 0.8,  glint: 2 },
  wheel:   { ring: 3.2, motes: 120, glintAt: 0.8,  glint: 2.4 },
  blades:  { ring: 0,   motes: 50,  glintAt: 0.82, glint: 1.6 },
  sky:     { ring: 2,   motes: 60,  glintAt: 0.82, glint: 1.6 }
};

export function shidenWindup(en: Enemy, attack: EnemyAttack) {
  const element = ART[en.kind];
  if (!element) return;
  const tone = toneOf(en)!, u = attack.warning.material.uniforms;
  u.uFill.value.setHex(tone.mid);
  u.uEdge.value.setHex(tone.mid).lerp(new THREE.Color(tone.core), .54);
  fallingBlades(attack, element);
  const flavor = flavorOf(attack.move), w = WINDUP[flavor];
  shidenWindupFx(tone, {
    at: () => en.g.position, yaw: () => attack.yaw, scale: en.scale,
    progress: () => attack.age / Math.max(0.01, attack.windup),
    alive: () => en.attack === attack && en.state === 'windup' && en.hp > 0 && !!en.g.parent,
    ring: w.ring * en.scale, motes: w.motes * (en.cloneOf ? 0.5 : 1), glintAt: w.glintAt, glint: w.glint * (en.cloneOf ? 0.8 : 1),
    lane: flavor === 'dash' ? attack.length : undefined
  });
  if (attack.move.title && !en.cloneOf)
    announce({ kind: 'foe', eyebrow: 'Shiden', title: attack.move.title, color: tone.mid, hold: attack.windup + .25 });
}

/** the weight of a blow: a shake, and for the finishers a sliver of hit-stop */
function weight(shake: number, stop = 0) {
  state.shake = Math.max(state.shake, shake);
  if (stop) state.hitStop = Math.max(state.hitStop, stop);
}

/** Shiden's move lands (enemy-ai.ts executeMove): every technique draws its own shape of light. */
export function shidenFlourish(en: Enemy, attack: EnemyAttack) {
  const element = ART[en.kind];
  if (!element) return;
  const tone = toneOf(en)!, tint = tone.mid, sc = en.scale;
  const { move, origin, yaw } = attack;
  // Leave a real opening after the last beat, even in the final phase.
  if ((attack.followUp || move.title) && !move.next) {
    const travel = move.shape === 'charge' ? move.duration ?? 0 : 0;
    nextCounter.set(en, Math.max(nextCounter.get(en) ?? 0, state.time + travel + .54));
    nextEvade.set(en, Math.max(nextEvade.get(en) ?? 0, state.time + travel + .9));
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  // cuts in a chain alternate their direction, so a combo reads as forehand and backhand
  const dir = en.swings % 2 ? 1 : -1;
  const flavor = flavorOf(move), finisher = !move.next && (!!attack.followUp || !!move.title);
  const ahead = (d: number, h: number) => origin.clone().add(new THREE.Vector3(fx * d, h, fz * d));
  castShidenWavesIn(tone);
  switch (flavor) {
    case 'dash': {
      if (move.shape !== 'charge') break;
      const duration = move.duration ?? 0.36, big = !!attack.followUp;
      shidenDash(element, origin, yaw, attack.length, duration, sc, tone);
      shidenAfterimage(origin, yaw, 1.15, tint);
      impactRing(origin.clone(), tint, 2.6, 'world');
      spray('plasma', origin.clone().setY(origin.y + 1), tint, 26, 4, 0.09, { gravity: 1, life: 0.5, drag: 0.92, jitter: 0.4 });
      // he is through you before the cut shows: it opens behind him a beat later
      shidenDashCut(tone, origin, yaw, attack.length, sc, duration + 0.05, big, () => weight(big ? 0.5 : 0.32, big ? 0.05 : 0));
      weight(0.2);
      break;
    }
    case 'counter':
      // the quick draw: a thin white-hot razor, gone almost at once
      shidenSlash(element, origin, yaw, move.shape === 'arc' ? move.radius : 4, move.shape === 'arc' ? move.angle : 1, sc, false,
        { tone, dir, roll: 0.5 * dir, life: 0.3, inner: 0.7, height: 1.2, sparks: 12 });
      weight(0.22);
      break;
    case 'parry':
      // the riposte rises from the guard: a steep upward cut, and the clash of steel at its root
      if (move.shape !== 'arc') break;
      shidenSlash(element, origin, yaw, move.radius, move.angle, sc, false, { tone, dir, roll: 0.78 * dir, life: 0.42, inner: 0.58, height: 1.0, sparks: 16 });
      shidenGlint(ahead(1.2 * sc, 1.3 * sc), tone, 2);
      weight(0.26);
      break;
    case 'eclipse': {
      if (move.shape !== 'arc') break;
      // the wide cut low and level, and over it a crescent moon cleaving down in front of him
      shidenSlash(element, origin, yaw, move.radius, move.angle, sc, true, { tone, dir, roll: 0.12 * dir });
      shidenSlash(element, origin, yaw, move.radius * 0.6, 1.25, sc, false, { tone, dir: -dir, roll: Math.PI / 2 * dir, life: 0.55, inner: 0.55, height: 0.7, sparks: 10 });
      impactRing(ahead(move.radius * 0.55, 0), tint, move.radius * 0.7, 'world');
      shidenGlint(ahead(move.radius * 0.55, 1.1 * sc), tone, 2.6);
      weight(0.45, finisher ? 0.06 : 0.04);
      break;
    }
    case 'hollow':
      if (move.shape !== 'arc') break;
      // the hollow eclipse: a full ring of light at the edge, and the shockwave racing out to it
      shidenSlash(element, origin, yaw, move.radius, move.angle, sc, true, { tone, dir, inner: (move.innerRadius ?? 0) / move.radius });
      impactRing(origin.clone(), tint, move.radius - 1, 'world');
      weight(0.45, 0.04);
      break;
    case 'implode':
      if (move.shape !== 'arc') break;
      // and the refuge it left you collapses on him
      shidenImplode(tone, origin, move.radius, sc);
      shidenSlash(element, origin, yaw, move.radius, move.angle, sc, true, { tone, dir: -dir, inner: 0.5, life: 0.42 });
      weight(0.55, 0.07);
      break;
    case 'cut': {
      if (move.shape !== 'arc') break;
      const heavy = move.power >= 1.2;
      shidenSlash(element, origin, yaw, move.radius, move.angle, sc, heavy, { tone, dir, roll: 0.36 * dir });
      weight(heavy ? 0.3 : 0.18);
      break;
    }
    case 'fan':
    case 'wheel': {
      if (move.shape !== 'wave') break;
      // the cut that throws the crescents: a full turn for the eight moons, a sweep across the fan otherwise
      const spread = ((move.fan ?? 1) - 1) / 2 * (move.spread ?? 0) + 0.4;
      const wheel = flavor === 'wheel';
      shidenSlash(element, origin, yaw, wheel ? 2.8 : 2.4, wheel ? Math.PI : spread, sc, wheel, { tone, dir, roll: wheel ? 0 : 0.22 * dir, life: 0.4, sparks: wheel ? 26 : 14 });
      impactRing(origin.clone(), tint, wheel ? 3.6 : 3.2, 'world');
      const at = origin.clone().add(new THREE.Vector3(fx * 1.2, 0.9, fz * 1.2));
      spray(tone.spark, at, tone.core, 22, 3.4, 0.05,
        { gravity: -0.4, life: 0.6, drag: 0.92, jitter: 0.6, noFloor: true, color2: tint });
      weight(wheel ? 0.4 : 0.25, wheel ? 0.04 : 0);
      break;
    }
    case 'blades': {
      // each falling blade strikes home where it was aimed; the last of the rain hardest
      const final = !move.next, radius = move.shape === 'zones' ? move.radius : 2;
      for (const z of attack.zones) shidenBladeImpact(tone, new THREE.Vector3(z.x, surfaceY(z.x, z.z) + 0.05, z.z), radius, final);
      weight(final ? 0.45 : 0.26, final ? 0.05 : 0);
      break;
    }
    case 'sky':
      for (const z of attack.zones) impactRing(new THREE.Vector3(z.x, surfaceY(z.x, z.z), z.z), tint, 2.2, 'world');
      shidenGlint(ahead(0.3 * sc, 2.1 * sc), tone, 1.8);
      break;
  }
}

/** Every frame of a Shiden dash: afterimages behind him, and his element shed along the way. */
export function shidenTrail(en: Enemy, yaw: number) {
  const tone = toneOf(en);
  if (!tone) return;
  if (Math.random() < 0.6) shidenAfterimage(en.g.position, yaw, 0.8, tone.mid);
  if (Math.random() < 0.5) {
    const at = en.g.position.clone().setY(en.g.position.y + rnd(0.3, 1.6) * en.scale);
    const kind = Math.random() < .5 ? 'filament' : tone.spark;
    spray(kind, at, Math.random() < 0.3 ? tone.core : tone.mid, 2, 0.8, kind === 'filament' ? 0.05 : 0.09,
      { gravity: tone.hot ? -2 : 0.5, life: 0.4, drag: 0.9, jitter: 0.25, noFloor: true, color2: tone.edge });
  }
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
