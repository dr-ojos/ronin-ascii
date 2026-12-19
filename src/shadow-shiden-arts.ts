// Shadow sword arts for Shiden and the Rōnin Maldito. Each has its own tactical choices.
// Pure rules only (what each art costs and when the shadow reaches for it); the light and the blows are
// in shadow-shiden.ts. A plain cut chains between them; the specials share one cooldown, never repeat
// back to back, and the shadow reads the field to choose: a crowd at its feet calls the eclipse, a foe
// out of reach the lightning step, a knot of foes the blade rain.
import type { EnemyKind } from './types';

export type ShadowArt = 'corte' | 'kesa' | 'paso' | 'lunas' | 'filos' | 'eclipse' | 'contra'
  | 'iai' | 'retorno' | 'luna' | 'reves' | 'mediaLuna' | 'juicio' | 'sentencia';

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
  /** A linked blow gets its own animation and aim, without another special cooldown. */
  next?: ShadowArt;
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
  contra:  { windup: .1,  strike: .2,  recovery: .55, power: 1.15, special: false },

  // Rōnin Maldito: draw through and turn back, three widening cuts, or a cross followed by a charge.
  iai:       { title: 'Iai maldito', windup: .36, strike: .19, recovery: .8, power: 1, special: true, next: 'retorno' },
  retorno:   { windup: .17, strike: .29, recovery: .84, power: 1.42, special: false },
  luna:      { title: 'Luna sangrienta', windup: .35, strike: .16, recovery: .8, power: .7, special: true, next: 'reves' },
  reves:     { windup: .12, strike: .16, recovery: .55, power: .76, special: false, next: 'mediaLuna' },
  mediaLuna: { windup: .23, strike: .32, recovery: .96, power: 1.48, special: false },
  juicio:    { title: 'Juicio del rōnin', windup: .5, strike: .18, recovery: .85, power: .88, special: true, next: 'sentencia' },
  sentencia: { windup: .19, strike: .21, recovery: .92, power: 1.46, special: false }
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
export const hasShadowArts = (kind?: EnemyKind) => kind === 'roninMaldito' || isShidenShadow(kind);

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

export const IAI_RANGE = 9;
export const CROSS_REACH = 3.6;
export const CROSS_WIDTH = .95;
export const isRoninDash = (art: ShadowArt | null) => art === 'iai' || art === 'sentencia';

/** Cross aligned with the approach. Even at the intersection a foe takes just one hit. */
export function inJudgment(along: number, side: number, padding: number) {
  const a = Math.abs(along), b = Math.abs(side);
  return Math.max(a, b) <= CROSS_REACH + padding && Math.min(a, b) <= CROSS_WIDTH + padding;
}

export function chooseRoninArt(s: Omit<Situation, 'near' | 'chain'>): ShadowArt | null {
  if (s.ready && s.dist <= IAI_RANGE) {
    if (s.cluster >= 2 && s.last !== 'juicio') return 'juicio';
    if (s.dist <= s.reach && s.last !== 'luna') return 'luna';
    return s.last === 'iai' ? 'juicio' : 'iai';
  }
  return s.dist <= s.reach ? 'corte' : null;
}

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
