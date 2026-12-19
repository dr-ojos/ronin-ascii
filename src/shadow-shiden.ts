// Shared combat phases for boss shadows (C). boss-shadow-combat.ts handles sequences from the original bosses.
// The choice of art and its numbers are in shadow-shiden-arts.ts; here, the wind-up, the light and
// the blows. Every art gathers before it lands (a closing ring, motes drawn in, the glint on the edge),
// so a special reads at a glance among the rest of the fight:
//  - corte / kesa: a forehand, a backhand and a heavy diagonal, each cut a blade of light;
//  - paso relámpago: through the target and past it, the X of the cut opening behind;
//  - ocho lunas: eight crescents flying out in a full turn, each one biting every foe it crosses once;
//  - lluvia de filos: spirit blades over up to three foes, plunging together;
//  - eclipse hueco: a ring of light that drags the crowd in, and the hollow collapsing on it;
//  - contra: struck between its attacks, it draws straight back.
import { shadowSchools, type ShadowSequence } from './boss-shadow-arts';
import { guarding, linkSequence, openSequence, releaseSequence, type ShadowStep } from './boss-shadow-combat';
import { announce } from './announce';
import * as THREE from 'three';
import { canTargetEnemy, enemies } from './enemies';
import { impactRing } from './fx';
import { spray } from './particles';
import { isFree } from './physics';
import { panOf, sfx } from './sfx';
import { state } from './state';
import { surfaceY } from './structures';
import { addVfxProp } from './vfx-art';
import { spiritSword } from './spirit-sword';
import {
  castShidenWavesIn, shidenAfterimage, shidenBladeImpact, shidenDash, shidenDashCut, shidenGlint, shidenImplode, shidenSlash,
  shidenWave, shidenWaveTrail, shidenWindupFx, type Palette
} from './shiden-fx';
import {
  chooseArt, chooseRoninArt, isShidenShadow, IAI_RANGE, isRoninDash, COUNTER_CD, COUNTER_CHANCE, ECLIPSE_HOLLOW, ECLIPSE_RADIUS, FILOS_MARKS, FILOS_RADIUS, FILOS_RANGE,
  LUNAS_COUNT, LUNAS_RANGE, LUNAS_SPEED, LUNAS_WIDTH, PASO_PAST, PASO_RANGE, SHADOW_ARTS, SPECIAL_CD, type ShadowArt
} from './shadow-shiden-arts';
import { rnd } from './utils';
import { shieldRadius } from './calamity-ward';
import { castJudgment, CURSED, drawThrough, judgmentTarget, roninDistance, clearCut } from './shadow-ronin';
import type { Enemy, EnemyAnimStyle, EnemyKind } from './types';

/** a blow of the shadow on one foe: `power` over its own damage, pushed away from `from` (negative: pulled in) */
export type ArtHit = (e: Enemy, power: number, from: THREE.Vector3, o?: { knock?: number; stun?: number }) => boolean;

/** what the shadow's body needs from the companion that wears it */
export interface ArtBody {
  pos: THREE.Vector3;
  face: number;
  target: Enemy | null;
  def: { shadow?: EnemyKind; short: string; scale: number; radius: number };
}

interface ArtState {
  art: ShadowArt | null;
  step?: ShadowStep;
  lastSequence?: ShadowSequence;
  before?: ShadowSequence;
  originalShidenNext?: boolean;
  /** plain cuts since the chain began; the last special and when the next one (and the next counter) is ready */
  chain: number;
  last?: ShadowArt;
  specialAt: number;
  counterAt: number;
  /** the lightning step's run, and the foes the blade rain marked */
  lane: number;
  marks: Enemy[];
  /** forehand or backhand */
  dir: number;
  pass?: (dt: number) => void;
}
const states = new WeakMap<ArtBody, ArtState>();
function stateOf(c: ArtBody) {
  let s = states.get(c);
  if (!s) states.set(c, s = { art: null, chain: 0, specialAt: 0, counterAt: 0, lane: 0, marks: [], dir: 1 });
  return s;
}

// The shadow keeps the cyan of its pact; the crimson form's shadow still throws embers off its edge.
// Constant objects: the crescent material is cached per palette (shiden-fx.ts).
const NEON: Palette = { core: 0xeaffff, mid: 0x00efff, edge: 0x0a5cff, spark: 'plasma' };
const CRIMSON: Palette = { ...NEON, accent: 0xff5a1e, accentSpark: 'plasma' };
/** the finishers burn hotter, toward violet */
const STORM: Palette = { core: 0xffffff, mid: 0x5cf4ff, edge: 0x7a2cff, spark: 'plasma', accent: 0xb8ffff, accentSpark: 'plasma' };
const STORM_CRIMSON: Palette = { ...STORM, accent: 0xff7a24, accentSpark: 'plasma' };
const toneOf = (c: ArtBody, hot = false) => c.def.shadow === 'roninMaldito' ? CURSED
  : c.def.shadow === 'shidenCarmesi' ? (hot ? STORM_CRIMSON : CRIMSON) : (hot ? STORM : NEON);

export function currentArt(c: ArtBody) {
  const s = states.get(c);
  return s?.step ?? s?.art ?? null;
}
export const shadowGuarding = (c: ArtBody) => guarding(states.get(c)?.step);

const alive = (e: Enemy) => canTargetEnemy(e) && e.state !== 'return' && enemies.includes(e);
const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/** The art the shadow reaches for against its target `dist` away, or nothing yet. */
export function pickShadowArt(c: ArtBody, dist: number, reach: number): ShadowArt | ShadowStep | null {
  const s = stateOf(c), t = c.target;
  if (!t) return null;
  if (c.def.shadow === 'roninMaldito') {
    const ready = state.time >= s.specialAt;
    const mark = ready && dist <= IAI_RANGE && s.last !== 'juicio' ? judgmentTarget(c, t) : null;
    if (mark?.best) c.target = mark.best;
    return chooseRoninArt({ dist, reach, cluster: mark?.count ?? 1, ready, last: s.last });
  }
  const kind = c.def.shadow, book = kind && shadowSchools[kind];
  const ready = state.time >= s.specialAt;
  if (book && !isShidenShadow(kind)) return openSequence(c, book, ready, dist, s.lastSequence, s.before) ?? null;
  // Both Shidens retain their original rotation and alternate it with their own new chains.
  if (book && ready && !s.originalShidenNext) {
    const first = openSequence(c, book, true, dist, s.lastSequence, s.before);
    if (first?.sequence.title) return first;
  }
  let near = 0, cluster = 0;
  for (const e of enemies) {
    if (!alive(e)) continue;
    if (flat(e.g.position, c.pos) <= ECLIPSE_RADIUS + .4 * e.scale) near++;
    if (flat(e.g.position, t.g.position) <= FILOS_RANGE * .45 && flat(e.g.position, c.pos) <= FILOS_RANGE) cluster++;
  }
  return chooseArt({ dist, reach, near, cluster, ready: state.time >= s.specialAt, last: s.last, chain: s.chain });
}

/** How the body carries the art (hunter-model.ts picks its cut and lean from it). */
export function artCarriage(c: ArtBody): { style: EnemyAnimStyle; move: { shape: string; power: number; angle?: number; fan?: number; parry?: boolean; effect?: string } } | undefined {
  const current = currentArt(c);
  if (current && typeof current !== 'string') return current;
  switch (current) {
    case 'luna':
    case 'reves':
    case 'corte': return { style: 'sweep', move: { shape: 'arc', power: 1, angle: 1.6 } };
    case 'retorno':
    case 'mediaLuna': return { style: 'spin', move: { shape: 'arc', power: 1.2, angle: Math.PI } };
    case 'juicio': return { style: 'cast', move: { shape: 'zones', power: 1, effect: 'curse' } };
    case 'kesa': return { style: 'overhead', move: { shape: 'arc', power: 1.45, angle: 1.6 } };
    case 'iai':
    case 'sentencia':
    case 'paso': return { style: 'charge', move: { shape: 'charge', power: 1.6 } };
    case 'lunas': return { style: 'spin', move: { shape: 'wave', power: 1, fan: LUNAS_COUNT } };
    case 'filos': return { style: 'cast', move: { shape: 'zones', power: 1, effect: 'blades' } };
    case 'eclipse': return { style: 'spin', move: { shape: 'arc', power: 1.2, angle: Math.PI } };
    case 'contra': return { style: 'sweep', move: { shape: 'arc', power: 1, parry: true } };
    default: return undefined;
  }
}

// What each art gathers on its wind-up: the ring closing in at its feet, the motes drawn in, the glint.
const GATHER: Record<ShadowArt, { ring: number; motes: number; glintAt: number; glint: number }> = {
  corte:   { ring: 0,   motes: 18,  glintAt: .7,  glint: 1.1 },
  kesa:    { ring: 1.2, motes: 40,  glintAt: .75, glint: 1.6 },
  paso:    { ring: 1.3, motes: 70,  glintAt: .75, glint: 1.7 },
  lunas:   { ring: 3,   motes: 110, glintAt: .78, glint: 2.2 },
  filos:   { ring: 1.6, motes: 60,  glintAt: .8,  glint: 1.6 },
  eclipse: { ring: 4,   motes: 130, glintAt: .78, glint: 2.4 },
  contra:  { ring: 0,   motes: 0,   glintAt: .3,  glint: 1.8 },
  iai:       { ring: 1.4, motes: 70, glintAt: .72, glint: 1.8 },
  retorno:   { ring: 0, motes: 32, glintAt: .5, glint: 1.4 },
  luna:      { ring: 1.7, motes: 55, glintAt: .7, glint: 1.4 },
  reves:     { ring: 0, motes: 18, glintAt: .45, glint: 1 },
  mediaLuna: { ring: 2.6, motes: 80, glintAt: .6, glint: 2 },
  juicio:    { ring: 2.2, motes: 80, glintAt: .75, glint: 1.8 },
  sentencia: { ring: 0, motes: 55, glintAt: .5, glint: 1.6 }
};

/**
 * The shadow starts gathering `art`; returns its wind-up in seconds. `going` stays true while the
 * wind-up runs (a fall or a dismissal ends the light at once), `progress` runs 0..1 through it.
 */
export function beginShadowArt(c: ArtBody, art: ShadowArt | ShadowStep, going: () => boolean, progress: () => number) {
  const s = stateOf(c), sc = c.def.scale;
  if (typeof art !== 'string') {
    s.step = art;
    const { index, move, sequence, tone } = art;
    const windup = Math.max(.14, move.windup * (!sequence.title ? .39 : index ? .26 : .48));
    const opening = !!sequence.title && !index;
    shidenWindupFx(tone, {
      at: () => c.pos, yaw: () => c.face, scale: sc, progress, alive: () => going() && s.step === art,
      ring: opening ? 2.2 : 0, motes: opening ? 56 : 16, glintAt: .7, glint: opening ? 1.7 : 1,
      lane: move.shape === 'charge' ? Math.min(9, roninDistance(c)) : undefined
    });
    if (opening) {
      s.before = s.lastSequence;
      s.lastSequence = sequence;
      s.originalShidenNext = isShidenShadow(c.def.shadow);
      s.specialAt = state.time + SPECIAL_CD;
      announce({ kind: 'ally', eyebrow: c.def.short, title: sequence.title, color: tone.mid, hold: windup + .45 });
    }
    return windup;
  }
  const def = SHADOW_ARTS[art], g = GATHER[art];
  s.art = art;
  s.dir = -s.dir;
  const tone = toneOf(c, art === 'eclipse' || art === 'lunas');
  const lane = isRoninDash(art) ? Math.min(IAI_RANGE, roninDistance(c))
    : art === 'paso' && c.target ? Math.min(PASO_RANGE, flat(c.target.g.position, c.pos)) + PASO_PAST : undefined;
  shidenWindupFx(tone, {
    at: () => c.pos, yaw: () => c.face, scale: sc, progress, alive: going,
    ring: g.ring * sc, motes: g.motes, glintAt: g.glintAt, glint: g.glint, lane
  });
  if (art === 'filos') s.marks = markFoes(c);
  if (art === 'filos') for (const e of s.marks) hoverBlade(c, e, tone, def.windup, going);
  if (def.special) {
    s.specialAt = state.time + SPECIAL_CD;
    s.last = art;
    s.originalShidenNext = false;
    announce({ kind: 'ally', eyebrow: c.def.shadow === 'roninMaldito' ? 'Sombra del Rōnin Maldito' : 'Sombra', title: def.title!, color: tone.mid, hold: def.windup + .35 });
    sfx.warn(panOf(c.pos.x, c.pos.z));
  }
  return def.windup;
}

/** The Rōnin always answers in melee when ready. Shiden rolls for a counter. */
export function shadowCounter(c: ArtBody, from?: THREE.Vector3) {
  const s = stateOf(c);
  const ronin = c.def.shadow === 'roninMaldito';
  if (s.step || s.art || state.time < s.counterAt || (!ronin && Math.random() > COUNTER_CHANCE)) return false;
  let foe: Enemy | null = null, best = 4.2;
  for (const e of enemies) {
    if (!alive(e)) continue;
    if (ronin && flat(e.g.position, c.pos) > 3.2 + .35 * e.scale) continue;
    const d = Math.min(flat(e.g.position, c.pos), from ? flat(e.g.position, from) + .5 : Infinity);
    if (d < best) { best = d; foe = e; }
  }
  if (!foe) return false;
  s.counterAt = state.time + COUNTER_CD;
  c.target = foe;
  const at = c.pos.clone();
  at.y += 1.3 * c.def.scale;
  spray('plasma', at, 0xffffff, 16, 4, .08);
  spray('plasma', at, toneOf(c).mid, 24, 5, .1);
  return true;
}

/** The art lands. Returns how long the blow lasts, the recovery after it, and how fast the body travels meanwhile. */
export function releaseShadowArt(c: ArtBody, hit: ArtHit, rally: (radius: number) => void) {
  const s = stateOf(c);
  if (s.step) {
    const blow = releaseSequence(c, s.step, hit, rally);
    s.pass = blow.pass;
    return blow;
  }
  const art = s.art ?? 'corte', def = SHADOW_ARTS[art], sc = c.def.scale;
  const tone = toneOf(c, art === 'eclipse' || art === 'lunas' || art === 'kesa');
  const origin = c.pos.clone(), yaw = c.face, fx = Math.sin(yaw), fz = Math.cos(yaw), dir = s.dir;
  const pan = panOf(origin.x, origin.z);
  let lunge = 2.6;
  const landed: Enemy[] = [];
  const strike = (e: Enemy, power: number, from: THREE.Vector3, o?: { knock?: number; stun?: number }) => {
    if (!hit(e, power, from, o)) return false;
    landed.push(e);
    return true;
  };
  /** every foe in an arc of `radius` and half-angle `span` before the shadow */
  const sweep = (radius: number, span: number, power: number, knock: number) => {
    for (const e of enemies) {
      if (!alive(e)) continue;
      const dx = e.g.position.x - origin.x, dz = e.g.position.z - origin.z, d = Math.hypot(dx, dz);
      if (d > radius + (shieldRadius(e) || .45 * e.scale)) continue;
      if (span < Math.PI && d > .5 && Math.acos(THREE.MathUtils.clamp((dx * fx + dz * fz) / d, -1, 1)) > span + .2) continue;
      if (c.def.shadow === 'roninMaldito' && !clearCut(origin, e.g.position)) continue;
      strike(e, power, origin, { knock });
    }
  };

  switch (art) {
    case 'iai':
    case 'sentencia':
      s.pass = drawThrough(c, def.strike, def.power, hit);
      lunge = 0;
      break;
    case 'juicio':
      castJudgment(c, def.power, strike);
      lunge = 0;
      break;
    case 'retorno':
    case 'luna':
    case 'reves':
    case 'mediaLuna': {
      const finish = art === 'retorno' || art === 'mediaLuna';
      const radius = art === 'mediaLuna' ? 5.1 : art === 'retorno' ? 4.2 : art === 'reves' ? 3.8 : 3.45;
      const span = finish ? 2.6 : 1.4;
      shidenSlash('neon', origin, yaw, radius, span, sc, finish, {
        tone, dir, roll: dir * (finish ? .09 : .42), life: finish ? .46 : .29, inner: finish ? .5 : .33
      });
      sweep(radius, span, def.power, finish ? 5.4 : 1.1);
      sfx.swing({ power: finish ? 1.3 : .8, pan });
      if (finish && landed.length) weight(.23);
      lunge = finish ? 0 : 1.8;
      break;
    }
    case 'corte':
    case 'contra': {
      const counter = art === 'contra';
      shidenSlash('neon', origin, yaw, 3.4, 1.6, sc, false, counter
        ? { tone, dir, roll: .78 * dir, life: .34, inner: .66, height: 1.15, sparks: 14 }
        : { tone, dir, roll: (s.chain % 2 ? .38 : .18) * dir, life: .4, sparks: 14 });
      if (counter) shidenGlint(origin.clone().add(new THREE.Vector3(fx * 1.1 * sc, 1.3 * sc, fz * 1.1 * sc)), tone, 1.9);
      sweep(3.3, .95, def.power, 3.4);
      sfx.swing({ power: counter ? 1.1 : .85, pan });
      weight(counter ? .2 : .1);
      break;
    }
    case 'kesa': {
      // the heavy diagonal, and a thinner echo cleaving the other way a beat later
      shidenSlash('neon', origin, yaw, 3.8, 1.7, sc, true, { tone, dir, roll: .42 * dir });
      impactRing(origin.clone().add(new THREE.Vector3(fx * 1.8, 0, fz * 1.8)), tone.mid, 2.6, 'world');
      sweep(3.7, 1.05, def.power, 5.2);
      sfx.swing({ power: 1.25, pan });
      weight(.24, .03);
      break;
    }
    case 'paso': {
      // the run, clipped where a wall stands in the way
      let length = 0;
      const want = s.lane || (c.target ? Math.min(PASO_RANGE, flat(c.target.g.position, origin)) + PASO_PAST : PASO_RANGE * .6);
      for (let d = .25; d <= want; d += .25) {
        if (!isFree(origin.x + fx * d, origin.z + fz * d, .55)) break;
        length = d;
      }
      lunge = length / def.strike;
      shidenDash('neon', origin, yaw, length, def.strike, sc, tone);
      shidenAfterimage(origin, yaw, 1.15, tone.mid);
      impactRing(origin.clone(), tone.mid, 2.4, 'world');
      spray('plasma', origin.clone().setY(origin.y + 1), tone.mid, 26, 4, .09, { gravity: 1, life: .5, drag: .92, jitter: .4 });
      sfx.dash();
      // it is through them before the cut shows: everything on the lane is cut as the X opens behind
      shidenDashCut(tone, origin, yaw, length, sc, def.strike + .05, true, () => {
        let n = 0;
        for (const e of enemies) {
          if (!alive(e)) continue;
          const dx = e.g.position.x - origin.x, dz = e.g.position.z - origin.z;
          const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
          if (along < -.5 || along > length + .6 || side > 1.35 + .4 * e.scale) continue;
          if (hit(e, def.power, origin.clone().addScaledVector(new THREE.Vector3(fx, 0, fz), along), { knock: 4.4, stun: 1.4 })) n++;
        }
        if (n) sfx.hit({ heavy: true, pan: panOf(origin.x + fx * length, origin.z + fz * length), count: n });
        weight(n ? .34 : .18, n ? .05 : 0);
      });
      break;
    }
    case 'lunas': {
      // the turn that throws them, and eight crescents racing out from it, the first at the target
      shidenSlash('neon', origin, yaw, 2.9, Math.PI, sc, true, { tone, dir, life: .42, sparks: 26 });
      impactRing(origin.clone(), tone.mid, 3.8, 'world');
      shidenGlint(origin.clone().setY(origin.y + 1.3 * sc), tone, 2.4);
      castShidenWavesIn(tone);
      for (let i = 0; i < LUNAS_COUNT; i++) crescent(origin, yaw + i * 2 * Math.PI / LUNAS_COUNT, def.power, hit);
      castShidenWavesIn(null);
      sfx.swing({ power: 1.3, pan });
      sfx.taiko(.55);
      weight(.3, .03);
      lunge = 0;
      break;
    }
    case 'filos': {
      // the blades plunge (hoverBlade); the shadow's rising cut calls them down
      shidenSlash('neon', origin, yaw, 2.6, 1.3, sc, false, { tone, dir, roll: .8 * dir, life: .38, inner: .6, height: 1.2, sparks: 12 });
      for (const e of s.marks) plunge(e, tone, def.power, hit);
      if (!s.marks.length) sweep(3.3, 1, 1, 3.4);
      sfx.swing({ power: 1, pan });
      lunge = 0;
      break;
    }
    case 'eclipse': {
      // the ring at the edge drags the crowd in toward the hollow...
      shidenSlash('neon', origin, yaw, ECLIPSE_RADIUS, Math.PI, sc, true, { tone, dir, inner: ECLIPSE_HOLLOW / ECLIPSE_RADIUS });
      impactRing(origin.clone(), tone.mid, ECLIPSE_RADIUS * 2 - 1, 'world');
      for (const e of enemies) {
        if (!alive(e)) continue;
        if (flat(e.g.position, origin) <= ECLIPSE_RADIUS + .45 * e.scale) strike(e, def.power, origin, { knock: -5.5 });
      }
      sfx.swing({ power: 1.4, pan });
      sfx.taiko(.8);
      weight(.4, .04);
      // ...and a beat later the hollow collapses on them
      collapse(origin, tone, sc, def.power * .85, hit, .32);
      lunge = 0;
      break;
    }
  }
  if (landed.length) {
    sfx.hit({ heavy: art !== 'corte', pan, count: landed.length });
    if (tone.accent !== undefined) for (const e of landed) {
      const at = e.g.position.clone().setY(e.g.position.y + 1.1 * e.scale);
      spray(tone.accentSpark ?? 'plasma', at, tone.accent, 6, 2.2, .07, { gravity: -1, life: .6, drag: .93, jitter: .3, noFloor: true });
    }
  }
  return { strike: def.strike, recovery: def.recovery, lunge };
}

export function advanceShadowStrike(c: ArtBody, dt: number) {
  states.get(c)?.pass?.(dt);
}

/** Only link a fresh wind-up if the next blade can still reach a live foe. */
export function endShadowArt(c: ArtBody) {
  const s = stateOf(c);
  const prev = s.step;
  s.step = undefined;
  const next = s.art && SHADOW_ARTS[s.art].next;
  if (s.art === 'corte' || s.art === 'contra') s.chain++;
  else s.chain = 0;
  s.art = null;
  s.pass = undefined;
  s.marks = [];
  if (prev) return linkSequence(c, prev);
  if (next && c.target) {
    const range = isRoninDash(next) ? IAI_RANGE : next === 'mediaLuna' ? 5.5 : 4.4;
    if (roninDistance(c) <= range && clearCut(c.pos, c.target.g.position)) return next;
  }
}

/** a stray end: dismissed or fallen mid-art */
export function dropShadowArt(c: ArtBody) {
  states.delete(c);
}

function weight(shake: number, stop = 0) {
  state.shake = Math.max(state.shake, shake);
  if (stop) state.hitStop = Math.max(state.hitStop, stop);
}

/** the target first, then the foes nearest it, each a little apart so the blades do not fall on one spot */
function markFoes(c: ArtBody) {
  const t = c.target, marks: Enemy[] = [];
  if (!t) return marks;
  const pool = enemies.filter(e => alive(e) && flat(e.g.position, c.pos) <= FILOS_RANGE)
    .sort((a, b) => (a === t ? -1 : b === t ? 1 : flat(a.g.position, t.g.position) - flat(b.g.position, t.g.position)));
  for (const e of pool) {
    if (marks.length >= FILOS_MARKS) break;
    if (marks.some(m => flat(m.g.position, e.g.position) < FILOS_RADIUS * .9)) continue;
    marks.push(e);
  }
  return marks;
}

const swordProtos = new Map<number, THREE.Group>();
function swordOf(tone: Palette) {
  let proto = swordProtos.get(tone.mid);
  if (!proto) swordProtos.set(tone.mid, proto = spiritSword(tone.mid));
  return proto;
}
/** the blades gathered over each marked foe; once they fall, `falling` counts the seconds of the plunge */
interface Wheel { group: THREE.Group; falling: number; top: number; at: THREE.Vector3 }
const wheels = new WeakMap<Enemy, Wheel>();
const FALL = .16;

/** During the wind-up: three blades gather in a wheel over a marked foe and follow it, then plunge. */
function hoverBlade(c: ArtBody, e: Enemy, tone: Palette, windup: number, going: () => boolean) {
  const group = new THREE.Group(), proto = swordOf(tone);
  for (let i = 0; i < 3; i++) {
    const sword = proto.clone(), a = i * 2 * Math.PI / 3;
    sword.position.set(Math.sin(a) * .55, i * .12, Math.cos(a) * .55);
    sword.rotation.order = 'YXZ';
    sword.rotation.set(Math.PI / 2 - .22, a + Math.PI, 0);
    group.add(sword);
  }
  const wheel: Wheel = { group, falling: -1, top: 0, at: new THREE.Vector3() };
  wheels.set(e, wheel);
  const sc = c.def.scale;
  // the materials and geometry belong to the shared sword; the prop frees nothing of its own
  addVfxProp(group, [], windup + .6, (p, dt) => {
    if (wheel.falling >= 0) {
      wheel.falling += dt;
      const k = Math.min(1, wheel.falling / FALL);
      group.position.set(wheel.at.x, THREE.MathUtils.lerp(wheel.top, wheel.at.y + .6, k * k), wheel.at.z);
      if (k >= 1) p.life = p.t;
      return;
    }
    if (!going() || wheels.get(e) !== wheel) { p.life = p.t; return; }
    const k = Math.min(1, p.t / windup);
    group.position.set(e.g.position.x, surfaceY(e.g.position.x, e.g.position.z) + 3.2 * sc + .4 * (1 - k), e.g.position.z);
    group.rotation.y += dt * (2 + 6 * k);
    group.scale.setScalar(1.3 * THREE.MathUtils.smoothstep(k, 0, .35));
    if (Math.random() < dt * 30) spray('plasma', group.position, tone.mid, 1, .6, .06, { gravity: 2, life: .35, drag: .9, jitter: .4, noFloor: true });
  });
}

/** The blades over `e` plunge: a shaft of light where they bite, and everything round it is cut. */
function plunge(e: Enemy, tone: Palette, power: number, hit: ArtHit) {
  const wheel = wheels.get(e);
  wheels.delete(e);
  const at = new THREE.Vector3(e.g.position.x, surfaceY(e.g.position.x, e.g.position.z) + .05, e.g.position.z);
  if (wheel) {
    wheel.at.copy(at);
    wheel.top = wheel.group.position.y;
    wheel.falling = 0;
  }
  let done = false;
  addVfxProp(new THREE.Object3D(), [], FALL + .02, p => {
    if (done || p.t < FALL) return;
    done = true;
    shidenBladeImpact(tone, at, FILOS_RADIUS, true);
    let n = 0;
    for (const f of enemies) {
      if (!alive(f) || flat(f.g.position, at) > FILOS_RADIUS + .4 * f.scale) continue;
      if (hit(f, power, at, { knock: 3.6, stun: 1.2 })) n++;
    }
    if (n) sfx.hit({ heavy: true, pan: panOf(at.x, at.z), count: n });
    weight(.28, n ? .03 : 0);
  });
}

/** One crescent of the eight moons: it flies out, sheds glyphs and cuts each foe it crosses once. */
function crescent(origin: THREE.Vector3, yaw: number, power: number, hit: ArtHit) {
  const wave = shidenWave('neon', LUNAS_WIDTH);
  const v = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(LUNAS_SPEED);
  wave.position.copy(origin);
  wave.position.y = surfaceY(origin.x, origin.z) + .55;
  wave.rotation.y = yaw;
  const scale = wave.scale.x, cut = new Set<Enemy>(), from = new THREE.Vector3();
  // the crescent's material is the palette's own (shared); the prop frees nothing
  addVfxProp(wave, [], LUNAS_RANGE / LUNAS_SPEED, (p, dt) => {
    wave.position.addScaledVector(v, dt);
    const { x, z } = wave.position;
    if (!isFree(x, z, .2)) { p.life = p.t; return; }
    wave.position.y = surfaceY(x, z) + .55;
    const fade = 1 - Math.max(0, p.t / p.life - .8) / .2;
    wave.scale.setScalar(scale * (.5 + .5 * fade));
    shidenWaveTrail('neon', wave, v, dt);
    for (const e of enemies) {
      if (cut.has(e) || !alive(e)) continue;
      const dx = e.g.position.x - x, dz = e.g.position.z - z;
      const fwd = (dx * v.x + dz * v.z) / LUNAS_SPEED, side = (dx * v.z - dz * v.x) / LUNAS_SPEED;
      if (Math.abs(fwd) > .7 + .3 * e.scale || Math.abs(side) > LUNAS_WIDTH + .35 * e.scale) continue;
      cut.add(e);
      from.set(x - v.x, 0, z - v.z);
      if (hit(e, power, from, { knock: 3 })) sfx.hit({ heavy: false, pan: panOf(x, z), count: 1 });
    }
  });
}

/** The second beat of the eclipse: the hollow closes on its centre and a column of light rises from it. */
function collapse(origin: THREE.Vector3, tone: Palette, sc: number, power: number, hit: ArtHit, delay: number) {
  let done = false;
  addVfxProp(new THREE.Object3D(), [], delay + .45, p => {
    if (done || p.t < delay) return;
    done = true;
    shidenImplode(tone, origin, ECLIPSE_HOLLOW + 1, sc);
    shidenSlash('neon', origin, rnd(0, Math.PI * 2), ECLIPSE_HOLLOW + .9, Math.PI, sc, true, { tone, inner: .5, life: .42 });
    let n = 0;
    for (const e of enemies) {
      if (!alive(e) || flat(e.g.position, origin) > ECLIPSE_HOLLOW + 1.2 + .45 * e.scale) continue;
      if (hit(e, power, origin, { knock: 6, stun: 1.6 })) n++;
    }
    if (n) sfx.hit({ heavy: true, pan: panOf(origin.x, origin.z), count: n });
    sfx.taiko(1);
    weight(.5, .06);
  });
}
