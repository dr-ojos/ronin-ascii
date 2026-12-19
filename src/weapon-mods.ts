// Weapon refinements: on top of tempering, Masa sells specific improvements for one blade at a time
// (a keener edge for more damage, a better balance for faster cuts, a longer blade for more reach).
// They are dear and grow dearer with every rank. Ranks are kept per weapon in the class vault (vault.ts).
import { refinementPrice } from './forge-prices';
import { state } from './state';
import { saveVault } from './vault';
import type { Weapon } from './weapons';
import { isFused } from './fusion';

export type ModId = 'filo' | 'ritmo' | 'alcance';
export interface ModDef {
  name: string; stat: string; kanji: string; max: number;
  /** mon for the first rank; each further rank costs 55 % more */
  base: number;
  /** "+5 % daño" for `ranks` ranks */
  bonus(ranks: number): string;
  desc: string;
}
export const MODS: Record<ModId, ModDef> = {
  filo: {
    name: 'Filo de diamante', stat: 'Daño', kanji: 'D', max: 10, base: 6000,
    bonus: n => `daño +${n * 5}%`,
    desc: 'Masa repasa el filo en la piedra más dura que tiene: cada rango corta un 5 % más.'
  },
  ritmo: {
    name: 'Equilibrio del maestro', stat: 'Velocidad', kanji: 'V', max: 5, base: 5000,
    bonus: n => `golpes ${Math.round(n * 2.5 * 10) / 10}% más rápidos`,
    desc: 'Rehace la tsuka y el contrapeso para que la hoja vuelva antes a la guardia.'
  },
  alcance: {
    name: 'Hoja alargada', stat: 'Alcance', kanji: 'A', max: 5, base: 4000,
    bonus: n => `alcance +${(n * 0.06).toFixed(2)} m`,
    desc: 'Forja y suelda unos centímetros más de acero en la punta.'
  }
};
export const MOD_IDS = Object.keys(MODS) as ModId[];

const key = (weaponId: string, id: ModId) => `${weaponId}.${id}`;
export const modRank = (weaponId: string, id: ModId) =>
  Math.min(MODS[id].max, Math.max(0, Math.floor(state.weaponMods[key(weaponId, id)] || 0)));
export const modCount = (weaponId: string) => MOD_IDS.reduce((n, id) => n + modRank(weaponId, id), 0);

/** what the refinements add to a weapon's numbers (read by weapon-upgrades.ts) */
export const modDmg = (w: Weapon) => 1 + 0.05 * modRank(w.id, 'filo');
export const modSpeed = (w: Weapon) => 1 - 0.025 * modRank(w.id, 'ritmo');
export const modReach = (w: Weapon) => 0.06 * modRank(w.id, 'alcance');

/** mon for the next rank: expensive from the start, a little more for the finer blades */
export function modCost(w: Weapon, id: ModId) {
  return refinementPrice(w, MODS[id].base, modRank(w.id, id));
}

export function buyMod(w: Weapon, id: ModId): 'ok' | 'poor' | 'max' {
  const rank = modRank(w.id, id);
  // a rank would add nothing to an attribute already at its maximum
  if (rank >= MODS[id].max || isFused(w.id, id)) return 'max';
  const cost = modCost(w, id);
  if (state.mon < cost) return 'poor';
  state.mon -= cost;
  state.weaponMods[key(w.id, id)] = rank + 1;
  saveVault();
  return 'ok';
}

/** run `fn` as if the weapon had one more rank of `id` (the shop's before / after) */
export function withNextRank<T>(w: Weapon, id: ModId, fn: () => T): T {
  const k = key(w.id, id), had = state.weaponMods[k];
  state.weaponMods[k] = modRank(w.id, id) + 1;
  try { return fn(); } finally { if (had === undefined) delete state.weaponMods[k]; else state.weaponMods[k] = had; }
}
