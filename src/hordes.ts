import type { HordeKind } from './types';

export type HordeMember = HordeKind | 'escorpion' | 'arana' | 'golemBrasa' | 'golemAnima';

/** the body plan a horde demon is sculpted from (demon-sculpt.ts) */
export type HordeForm = 'lord' | 'oracle' | 'brute' | 'feral' | 'acolyte' | 'scorpion' | 'spider';
export interface HordeLord {
  /** the escort that marches with it and answers its call */
  own: HordeMember;
  form: HordeForm;
  /** the banner of its host and the colour of its fire, with a paler accent for sparks and petals */
  host: string;
  aura: number;
  accent: number;
  /** how far from the shrine (tier) it starts to lead hordes */
  tier: number;
}

// The two founding hosts can appear near the shrine. Regional lords and
// their broods enter the rotation as the player travels farther out.
export const HORDE_LORDS = {
  vorag:     { own: 'arieteBasalto', form: 'lord',   host: 'HORDA DE LA CALDERA',  aura: 0xff571c, accent: 0xffc562, tier: 0 },
  noctiluma: { own: 'acolitoVelo',   form: 'oracle', host: 'HORDA DEL VELO',       aura: 0x58ffea, accent: 0xbb78ff, tier: 0 },
  ulkra:     { own: 'desollado',     form: 'feral',  host: 'HORDA DE LA JAURÍA',   aura: 0x9dff3c, accent: 0xe6ff9a, tier: .3 },
  grathul:   { own: 'arieteBasalto', form: 'brute',  host: 'HORDA DEL BASALTO',    aura: 0xffa22a, accent: 0xffe0a0, tier: .38 },
  hielmora:  { own: 'acolitoVelo',   form: 'oracle', host: 'HORDA DE LA ESCARCHA', aura: 0x9fe6ff, accent: 0xffffff, tier: .44 },
  karvax:    { own: 'escorpion', form: 'scorpion', host: 'HORDA DEL AGUIJÓN', aura: 0xff5016, accent: 0xffc66b, tier: .34 },
  selyth:    { own: 'escorpion', form: 'scorpion', host: 'HORDA DE LA COLMENA', aura: 0x48ffea, accent: 0xe1ffff, tier: .45 },
  morveth:   { own: 'arana', form: 'spider', host: 'HORDA DEL OSARIO', aura: 0xff293d, accent: 0xffbb84, tier: .28 },
  nayra:     { own: 'arana', form: 'spider', host: 'HORDA DE LA SEDA', aura: 0xb178ff, accent: 0xafffff, tier: .43 },
  azhrak:    { own: 'acolitoVelo',   form: 'lord',   host: 'HORDA DE LA TORMENTA', aura: 0xa78bff, accent: 0xe4dcff, tier: .5 }
} as const satisfies Record<string, HordeLord>;
export type HordeBoss = keyof typeof HORDE_LORDS;
export const HORDE_BOSSES = Object.keys(HORDE_LORDS) as HordeBoss[];
export const isHordeBoss = (kind: string): kind is HordeBoss => kind in HORDE_LORDS;

const MINION_FORMS: Record<Exclude<HordeKind, HordeBoss>, HordeForm> = {
  desollado: 'feral', arieteBasalto: 'brute', acolitoVelo: 'acolyte',
  brasero: 'feral', heraldo: 'brute', tejedorGrieta: 'acolyte', verdugoInfernal: 'feral'
};
export const hordeForm = (kind: HordeKind): HordeForm => isHordeBoss(kind) ? HORDE_LORDS[kind].form : MINION_FORMS[kind];
/** casters trail lunar petals and charge orbs rather than growl */
export const hordeSpirit = (kind: string) => kind === 'acolitoVelo' || (isHordeBoss(kind) && HORDE_LORDS[kind].form === 'oracle');

/** a lord whose ground the player has reached, never the one that led the last horde */
export function pickHordeBoss(tier: number, last: HordeBoss | undefined, roll: number): HordeBoss {
  const open = HORDE_BOSSES.filter(b => tier >= HORDE_LORDS[b].tier && b !== last);
  return open[Math.min(open.length - 1, Math.floor(roll * open.length))];
}
export interface Horde {
  boss: HordeBoss;
  waves: HordeMember[][];
  released: number;
  elapsed: number;
  reserves: number;
  spots: [number, number][];
  /** seconds since the boss last called a pack, and how many bodies it has called in all */
  call: number;
  called: number;
}

/** most horde bodies on the field at once (reserves excluded) */
export const HORDE_CAP = 30;
/** the most a boss calls during the whole fight, so the duel always ends */
export const CALL_LIMIT = 48;

// Four waves: a swarm of hounds, a siege line of rams and acolytes, an
// elite vanguard and finally the boss with its guard. Each wave overlaps
// the stragglers of the one before, so the pressure never really drops.
export function planHorde(tier: number, rank: number, boss: HordeBoss): Horde {
  const extra = Math.min(8, Math.floor(tier*5) + rank);
  const own: HordeMember = HORDE_LORDS[boss].own;
  const swarm = (n: number): HordeMember[] => Array(n).fill(own === 'arana' ? own : 'desollado');
  // Every wave mixes castes so no single answer clears it: braseros to
  // step away from, heralds to cut down first, weavers to chase and
  // executioners whose guard only a heavy cut breaks.
  // Replace one heavy and one caster in distant demon waves. Arachnid
  // broods keep their composition and the cap stays unchanged.
  const stone = tier >= .35 && own !== 'arana' && own !== 'escorpion';
  const waves: HordeMember[][] = [
    [...swarm(8+extra), 'brasero', 'brasero', 'brasero', 'heraldo', 'tejedorGrieta', own, own],
    [stone ? 'golemBrasa' : 'arieteBasalto', 'acolitoVelo', ...swarm(7+extra), 'tejedorGrieta', 'brasero', 'brasero', 'brasero', 'arieteBasalto', 'heraldo',
      ...(extra >= 3 ? ['tejedorGrieta', 'arieteBasalto'] as const : [])],
    ['verdugoInfernal', ...swarm(6+extra), 'arieteBasalto', 'arieteBasalto', stone ? 'golemAnima' : 'acolitoVelo', 'tejedorGrieta', 'heraldo', 'brasero', 'brasero', 'brasero',
      ...(extra >= 3 ? ['verdugoInfernal' as const] : []), ...(own === 'arieteBasalto' ? [own] : [])],
    [boss, ...swarm(5+Math.floor(extra/2)), own, 'verdugoInfernal', 'verdugoInfernal', 'brasero', 'brasero', 'heraldo']
  ];
  return {boss, waves, released: 0, elapsed: 0, reserves: waves.flat().length, spots: [], call: 0, called: 0};
}

export function nextWave(h: Horde, survivors: number, dt: number) {
  const wave = h.waves[h.released];
  if (!wave) return;
  h.elapsed += dt;
  const alive = survivors - h.reserves;
  if (h.released) {
    // Fast clears get a short breath. The next wave closes in over the last
    // stragglers, never past the cap, and the boss waits for a thin escort.
    if (h.elapsed < 3.5 || alive + wave.length > HORDE_CAP) return;
    if (alive > 3 && (h.released === h.waves.length - 1 || h.elapsed < 14 || alive > 6)) return;
  }
  h.elapsed = 0;
  h.reserves -= wave.length;
  h.released++;
  return wave;
}

/** Once the boss is on the field it keeps howling for packs: sooner and
 *  bigger in each phase, while its escort is thin and its call lasts. */
export function bossCall(h: Horde, escorts: number, phase: number, dt: number): HordeMember[] | undefined {
  if (h.reserves || h.released < h.waves.length || h.called >= CALL_LIMIT) return;
  h.call += dt;
  const every = phase >= 3 ? 7 : phase === 2 ? 10 : 13;
  const room = Math.min(5 + phase*4 - escorts, CALL_LIMIT - h.called);
  if (h.call < every || room < 2) return;
  h.call = 0;
  const size = Math.min(room, 3 + phase);
  const own: HordeMember = HORDE_LORDS[h.boss].own;
  if (own === 'arana') {
    h.called += size;
    return Array<HordeMember>(size).fill(own);
  }
  const pack = Array.from({length: size}, (_, i): HordeMember =>
    phase >= 2 && i === size - 1 ? own : i === 1 ? 'brasero'
      : i === 2 && phase >= 2 ? (phase >= 3 ? 'verdugoInfernal' : 'tejedorGrieta') : i === 3 && phase >= 3 ? 'heraldo' : 'desollado');
  h.called += pack.length;
  return pack;
}
