import type { Move } from './enemy-moves';

// The Rōnin Maldito's own techniques (ronin-maldito.ts drives the rest of his fight). Each is a chain:
// every follow-up locks its aim when the previous blow lands and keeps a minimum wind-up, so each beat can
// still be read and dodged, and each chain ends in a long recovery: the opening to punish him.
const CRIMSON = 0xff2a3c;
const cut = {
  shape: 'arc', range: 3.4, radius: 4.1, angle: 1.4,
  windup: .62, minWindup: .5, recovery: 1.3, power: .82, color: CRIMSON
} as const;
const dash = {
  shape: 'charge', range: 10, length: 10.5, width: 1.3, duration: .22,
  windup: .86, minWindup: .58, recovery: 1.3, power: .9, color: CRIMSON
} as const;

export const roninTechniques = {
  /** the quick draw: he is through you in a blink, then turns and cuts wide where you stand */
  iaiMaldito: {
    ...dash, title: 'Iai maldito',
    next: { shape: 'arc', range: 3.6, radius: 4.4, angle: Math.PI * .9, windup: .64, minWindup: .52, recovery: 1.4, power: 1.12, color: CRIMSON }
  },
  /** three cuts, forehand, backhand, and a wide crescent that reaches further than the first two */
  lunaSangrienta: {
    ...cut, title: 'Luna sangrienta', windup: .8, minWindup: .56,
    next: { ...cut, angle: 1.6, next: { ...cut, range: 4.6, radius: 5.4, angle: 1.9, power: 1.28, windup: .78, minWindup: .58, recovery: 1.45 } }
  },
  /** the curse marks a cross on the ground around you; while you step out of it, he comes through the middle */
  juicioMaldito: {
    title: 'Juicio del rōnin', shape: 'zones', layout: 'cross', effect: 'curse', range: 12, radius: 2.0,
    windup: 1.02, minWindup: .72, recovery: 1.3, power: .8, color: CRIMSON,
    next: { ...dash, range: 12, length: 12, width: 1.4, duration: .26, windup: .8, minWindup: .6, recovery: 1.55, power: 1.2 }
  },
  /** his answer when he turns your cut aside or is struck between his attacks: a short, fast draw */
  roninCounter: { shape: 'arc', range: 3.6, radius: 4.2, angle: 1.3, windup: .46, minWindup: .4, recovery: .8, power: 1.0, color: 0xff5a5a }
} satisfies Record<string, Move>;

/** Per phase (1: fresh, 2: below half life, 3: below a quarter), how sharply he fights back. */
export const RONIN_READS = {
  /** chance to answer a cut that lands between his attacks, and seconds before he can again */
  counterChance: [0.3, 0.45, 0.58], counterCd: [2.2, 1.7, 1.3],
  /** chance to turn a light cut aside (a heavy one breaks through) or slip back out of it, and its cooldown */
  readChance: [0.22, 0.32, 0.42], readCd: [2.0, 1.6, 1.2],
  /** he reads a ronin who only keeps swinging: each cut in a row past the second raises the read chance */
  rhythmBonus: 0.12, rhythmMax: 0.3
} as const;

/** the read chance for this phase (0..2) after `streak` cuts thrown without a pause */
export const readChanceFor = (phase: number, streak: number) =>
  Math.min(0.85, RONIN_READS.readChance[phase] + Math.min(RONIN_READS.rhythmMax, Math.max(0, streak - 2) * RONIN_READS.rhythmBonus));

/** His level against yours: as often your own as above it, and when above, from one to `max` levels
 *  over you (ronin-maldito.ts grows his life, damage, pace and wind-ups to match). Never below you. */
export const RONIN_LEVEL = { same: 0.4, max: 8 } as const;
export const rollLevelBonus = (r1 = Math.random(), r2 = Math.random()) =>
  r1 < RONIN_LEVEL.same ? 0 : 1 + Math.min(RONIN_LEVEL.max - 1, Math.floor(r2 * RONIN_LEVEL.max));

/** The breaking wave: pinned under a long string of cuts, he bursts out of it with a short shockwave that
 *  throws you back and cuts your combo (ronin-maldito.ts). Per phase, how many cuts landed within `window`
 *  seconds set it off, and how long before it can come again. A full stun (the stagger bar) is the reward
 *  for breaking his guard, so he does not burst out of that. */
export const RONIN_BREAK = {
  hits: [6, 5, 5], window: 2.4, cd: [6.5, 5.5, 4.5],
  /** reach of the wave, how far it throws you, and its share of his damage */
  radius: 4.6, push: 3.6, power: 0.35
} as const;

/** whether the cuts landed at `times` (seconds, oldest first) pin him enough to burst out at `now` */
export const pinnedBy = (times: readonly number[], now: number, phase: number) =>
  times.filter(t => now - t <= RONIN_BREAK.window).length >= RONIN_BREAK.hits[phase];
