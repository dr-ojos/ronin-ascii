// Rare elements: one of them fused with a weapon at the forge takes a single attribute of that weapon to
// its maximum at once (fusion.ts), whatever its temper and refinements. Great bosses leave them now and then,
// sub-bosses and chests very seldom. Pure data and rolls, so tools/test-fusion.mjs can read it.
import type { ModId } from './weapon-mods';

export type RareId = 'meteorito' | 'pluma' | 'escama';
export interface RareDef {
  name: string; plural: string; short: string; color: number; from: string;
  /** the attribute it takes to the maximum (the same three Masa refines) */
  attr: ModId;
}
const FROM = 'defensa de aldeas, grandes jefes y, rara vez, subjefes y otros cofres';
export const RARES: Record<RareId, RareDef> = {
  meteorito: { name: 'corazón de meteorito', plural: 'corazones de meteorito', short: 'Meteorito', color: 0xff5a36, from: FROM, attr: 'filo' },
  pluma:     { name: 'pluma de tengu',       plural: 'plumas de tengu',        short: 'Pluma',     color: 0x5cf2d6, from: FROM, attr: 'ritmo' },
  escama:    { name: 'escama de dragón',     plural: 'escamas de dragón',      short: 'Escama',    color: 0xb07cff, from: FROM, attr: 'alcance' }
};
export const RARE_IDS = Object.keys(RARES) as RareId[];
export const isRare = (id: string): id is RareId => id in RARES;

/** how likely each source is to leave one */
export const RARE_CHANCE = { boss: .3, elite: .05, treasure: .12, chest: .03 } as const;
export type RareSource = keyof typeof RARE_CHANCE;
export function rollRare(source: RareSource, rng: () => number = Math.random): RareId | null {
  if (rng() >= RARE_CHANCE[source]) return null;
  return RARE_IDS[Math.min(RARE_IDS.length - 1, Math.floor(rng() * RARE_IDS.length))];
}

// ------------------------------------------------------------ the attribute at its maximum
export const FUSED_DMG = 20;
/** ×20, or the weapon's own ceiling when a boss relic already goes higher */
export const fusedDmg = (ceiling: number) => Math.max(FUSED_DMG, ceiling);
/** a full temper and five ranks of balance reach 0.68 of the base time: the fusion goes past both */
export const fusedSpeed = (base: number, now: number) => Math.min(now, Math.max(.42, base * .6));
/** full temper and five ranks of length add 1.1 m */
export const fusedReach = (base: number, now: number) => Math.max(now, base + 1.6);
