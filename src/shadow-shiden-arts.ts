// The repertoire of Shiden's shadow (the boss raised with C): the arts he used against you, now at your side.
// Pure rules only (what each art costs and when the shadow reaches for it); the light and the blows are
// in shadow-shiden.ts. A plain cut chains between them; the specials share one cooldown, never repeat
// back to back, and the shadow reads the field to choose: a crowd at its feet calls the eclipse, a foe
// out of reach the lightning step, a knot of foes the blade rain.
import type { EnemyKind } from './types';

export type ShadowArt = 'corte' | 'kesa' | 'paso' | 'lunas' | 'filos' | 'eclipse' | 'contra';

export interface ArtDef {
  /** shown as the shadow throws it (specials only) */
  title?: string;
  /** seconds gathering, seconds of the blow itself, and seconds before it may attack again */
  windup: number;
  strike: number;
  recovery: number;
  /** damage of each blow over the shadow's own (an art may land more than once on a crowd) */
  power: number;
  special: boolean;
}

export const SHADOW_ARTS: Record<ShadowArt, ArtDef> = {
  // forehand and backhand, quick
  corte:   { windup: .2,  strike: .22, recovery: .62, power: 1, special: false },
  // every third cut of the chain: a heavy diagonal kesa-giri, doubled in light
  kesa:    { windup: .3,  strike: .3,  recovery: .9,  power: 1.45, special: false },
  // through the target and out the other side; the cut opens behind it
  paso:    { title: 'Paso relámpago', windup: .38, strike: .2, recovery: .8, power: 1.6, special: true },
  // eight crescents thrown in a full turn
  lunas:   { title: 'Ocho lunas', windup: .5, strike: .3, recovery: 1, power: .85, special: true },
  // spirit blades fall on the foes it marks
  filos:   { title: 'Lluvia de filos', windup: .45, strike: .32, recovery: 1, power: 1.3, special: true },
  // a full ring of light that drags the crowd in, then the hollow collapses on them
  eclipse: { title: 'Eclipse hueco', windup: .55, strike: .42, recovery: 1.15, power: 1.2, special: true },
  // struck between its own attacks, it draws straight back
  contra:  { windup: .1,  strike: .2,  recovery: .55, power: 1.15, special: false }
};

/** seconds between specials, and between counter-draws */
export const SPECIAL_CD = 5.2;
export const COUNTER_CD = 3.2;
export const COUNTER_CHANCE = .5;
/** the lightning step reaches a foe this far, and goes this far past it */
export const PASO_RANGE = 8.5;
export const PASO_PAST = 2.4;
/** the eclipse's outer ring and the hollow it leaves */
export const ECLIPSE_RADIUS = 4.4;
export const ECLIPSE_HOLLOW = 2.2;
/** the blade rain marks up to this many foes, within this distance */
export const FILOS_MARKS = 3;
export const FILOS_RANGE = 10;
export const FILOS_RADIUS = 2.1;
/** each crescent of the eight moons flies this far, this fast, this wide */
export const LUNAS_COUNT = 8;
export const LUNAS_RANGE = 9;
export const LUNAS_SPEED = 17;
export const LUNAS_WIDTH = 1.05;
/** a plain chain: two cuts, then the kesa */
export const CHAIN = 3;

const SHIDEN_KINDS = new Set<EnemyKind>(['shidenNeon', 'shidenCarmesi']);
export const isShidenShadow = (kind?: EnemyKind) => !!kind && SHIDEN_KINDS.has(kind);

export interface Situation {
  /** to the target, and the shadow's own reach to it */
  dist: number;
  reach: number;
  /** foes within the eclipse's ring around the shadow */
  near: number;
  /** foes within the blade rain's reach of the target, the target included */
  cluster: number;
  /** the special cooldown is over */
  ready: boolean;
  /** the last special thrown, and how many plain cuts since the chain began */
  last?: ShadowArt;
  chain: number;
}

const ROTATION: ShadowArt[] = ['paso', 'lunas', 'filos', 'eclipse'];

/** The art the shadow reaches for now, or nothing (keep closing in). */
export function chooseArt(s: Situation): ShadowArt | null {
  const inReach = s.dist <= s.reach;
  if (s.ready) {
    const fresh = (a: ShadowArt) => a !== s.last;
    if (s.near >= 3 && fresh('eclipse')) return 'eclipse';
    if (!inReach && s.dist <= PASO_RANGE && s.dist > s.reach + .8 && fresh('paso')) return 'paso';
    if (s.cluster >= 2 && fresh('filos')) return 'filos';
    if (s.near >= 2 && fresh('lunas')) return 'lunas';
    // one foe alone: take the specials in turn, once it is within reach
    if (inReach) {
      const from = s.last ? ROTATION.indexOf(s.last) + 1 : 0;
      return ROTATION[from % ROTATION.length];
    }
  }
  if (!inReach) return null;
  return s.chain % CHAIN === CHAIN - 1 ? 'kesa' : 'corte';
}
