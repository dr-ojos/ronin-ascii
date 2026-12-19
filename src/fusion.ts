// Fusion at the forge: a rare element (rare-elements.ts) melted into one weapon takes an attribute to its
// maximum for good. It is kept in the class vault beside the refinements (state.weaponMods, "weaponId.fusion-filo").
import { partCount } from './forge-parts';
import { RARES, type RareId } from './rare-elements';
import { state } from './state';
import { saveVault } from './vault';
import type { ModId } from './weapon-mods';
import type { Weapon } from './weapons';

const key = (weaponId: string, attr: ModId) => `${weaponId}.fusion-${attr}`;
export const isFused = (weaponId: string, attr: ModId) => (state.weaponMods[key(weaponId, attr)] || 0) > 0;

/** spend one element to take its attribute of `w` to the maximum */
export function fuse(w: Weapon, id: RareId): 'ok' | 'missing' | 'max' {
  const { attr } = RARES[id];
  if (isFused(w.id, attr)) return 'max';
  if (partCount(id) < 1) return 'missing';
  state.parts[id] = partCount(id) - 1;
  state.weaponMods[key(w.id, attr)] = 1;
  saveVault();
  return 'ok';
}

/** run `fn` as if the attribute were already fused (the forge's before / after) */
export function withFusion<T>(w: Weapon, attr: ModId, fn: () => T): T {
  const k = key(w.id, attr), had = state.weaponMods[k];
  state.weaponMods[k] = 1;
  try { return fn(); } finally { if (had === undefined) delete state.weaponMods[k]; else state.weaponMods[k] = had; }
}
