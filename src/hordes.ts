import type { HordeKind } from './types';

export type HordeBoss = 'vorag' | 'noctiluma';
export interface Horde {
  waves: HordeKind[][];
  released: number;
  elapsed: number;
  reserves: number;
  spots: [number, number][];
}

// The first pack closes quickly. The second brings heavy chargers and
// artillery. Fewer bodies around the boss leave room for its area attacks.
export function planHorde(tier: number, rank: number, boss: HordeBoss): Horde {
  const extra = Math.min(5, Math.floor(tier*3) + rank);
  const hounds = (n: number): HordeKind[] => Array(n).fill('desollado');
  const waves: HordeKind[][] = [
    [...hounds(6+extra), boss === 'vorag' ? 'arieteBasalto' : 'acolitoVelo'],
    ['arieteBasalto', 'acolitoVelo', ...hounds(5+extra), 'arieteBasalto', ...(extra >= 3 ? ['acolitoVelo' as const] : [])],
    [boss, ...hounds(2+Math.floor(extra/2)), boss === 'vorag' ? 'arieteBasalto' : 'acolitoVelo']
  ];
  return {waves, released: 0, elapsed: 0, reserves: waves.flat().length, spots: []};
}

export function nextWave(h: Horde, survivors: number, dt: number) {
  const wave = h.waves[h.released];
  if (!wave) return;
  h.elapsed += dt;
  const alive = survivors - h.reserves;
  if (h.released) {
    // Fast clears get a short breath. Overlap only the last few stragglers,
    // never more than 16 bodies or more than two escorts before the boss.
    if (h.elapsed < 4 || alive + wave.length > 16) return;
    if (alive > 2 && (h.released === 2 || h.elapsed < 17 || alive > 5)) return;
  }
  h.elapsed = 0;
  h.reserves -= wave.length;
  h.released++;
  return wave;
}
