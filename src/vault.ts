// The ronin's vault: the blades, armour, techniques, jade seals and mon won are kept from one run to the next, one vault per
// class, saved in the browser (and in the cloud with an account: account.ts). The resets of a new run
// (weapons.ts, armor.ts, special.ts) read it back, so a run starts with everything already earned; only
// the score and the passive chest upgrades still belong to the run.
//
// Saving is a union: an item once in the vault never leaves it, so no ordering of resets can lose one.
// A cheap check every second and a half writes the vault when what the ronin owns or wears has changed.
import { mergeNewWeapons } from './weapon-rewards';
import { state } from './state';
import type { ClassId } from './classes';
import type { TechniqueId } from './techniques';
import type { OrbElement } from './elemental-orb';
import { soldierCount } from './jin-gear';
import { skeletonCount } from './skeleton-upgrades';
import type { CompanionId } from './companions';
import { mergeCompanions, shadowSnapshot } from './shadow-bonds';
import { elementById, equippedElementId, type MeleeElement } from './melee-elements';

export interface Vault {
  weapons: string[]; armors: string[]; techniques: TechniqueId[];
  meleeElement?: MeleeElement['id'];
  /** Initial element granted to both blade and orb. Later equipment choices are the player's own. */
  firstElement?: MeleeElement['id'] & OrbElement;
  orbs?: OrbElement[]; rangedElement?: OrbElement;
  capes?: string[]; cape?: string; soldiers?: number;
  skeletonCount?: number;
  eclipseOpen?: boolean;
  refugeFound?: boolean;
  villageGates?: string[];
  defeatedBosses?: string[];
  companions?: CompanionId[]; companion?: CompanionId; companion2?: CompanionId;
  shadowFallsById?: Record<string, number>;
  fadedShadows?: string[];
  /** Legacy single-shadow saves */
  shadowFalls?: number;
  fadedShadow?: string;
  weapon?: string; armor?: string; technique?: TechniqueId; technique2?: TechniqueId;
  weaponLevels?: Record<string, number>; weaponXp?: Record<string, number>;
  armorLevels?: Record<string, number>;
  /** Missing on legacy saves. An empty draw is valid when everything is already owned. */
  maxTravelerGear?: string[];
  /** refinement ranks bought for each weapon (weapon-mods.ts): "weaponId.modId" → rank */
  learnedRunes?: string[];
  activeRunes?: Record<string, number>; // 1-based, zero is filtered by numMap
  weaponMods?: Record<string, number>;
  newWeapons?: string[];
  legendWins?: Record<string, number>;
  jade?: number; mon?: number;
  /** forge parts (forge-parts.ts): spent like the mon, so the newest count wins */
  parts?: Record<string, number>;
}
export const VAULT_PREFIX = 'ronin-ascii.items.';
/** Warriors who come with their element already chosen. Saves from before this get it once, for free. */
const FIRST_ELEMENT: Partial<Record<ClassId, Vault['firstElement']>> = { jinwoo: 'fuego' };
const key = (id: ClassId) => VAULT_PREFIX + id;
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const str = (v: unknown) => typeof v === 'string' ? v : undefined;
const numMap = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[k] = Math.floor(n);
    }
  }
  return out;
};

/** parses a stored vault, tolerating anything broken */
export function parseVault(raw: string | null): Vault {
  try {
    const v = JSON.parse(raw || 'null');
    if (v && typeof v === 'object') return {
      weapons: strings(v.weapons), armors: strings(v.armors), techniques: strings(v.techniques) as TechniqueId[],
      meleeElement: elementById(v.meleeElement)?.id, firstElement: v.firstElement === 'fuego' ? 'fuego' : undefined,
      orbs: strings(v.orbs) as OrbElement[], rangedElement: str(v.rangedElement) as OrbElement | undefined,
      capes: strings(v.capes), cape: str(v.cape), soldiers: soldierCount(v.soldiers),
      skeletonCount: skeletonCount(v.skeletonCount),
      // Only the saved pass unlock counts. Roaming duels share the same relics.
      eclipseOpen: v.eclipseOpen === true,
      refugeFound: v.refugeFound === true,
      villageGates: strings(v.villageGates),
      defeatedBosses: strings(v.defeatedBosses),
      companions: strings(v.companions) as CompanionId[], companion: str(v.companion) as CompanionId | undefined,
      companion2: str(v.companion2) as CompanionId | undefined,
      shadowFallsById: v.shadowFallsById && typeof v.shadowFallsById === 'object' ? numMap(v.shadowFallsById) : undefined,
      fadedShadows: strings(v.fadedShadows),
      fadedShadow: str(v.fadedShadow),
      shadowFalls: typeof v.shadowFalls === 'number' && Number.isFinite(v.shadowFalls) && v.shadowFalls >= 0 ? Math.floor(v.shadowFalls) : undefined,
      weapon: str(v.weapon), armor: str(v.armor), technique: str(v.technique) as TechniqueId | undefined,
      technique2: str(v.technique2) as TechniqueId | undefined,
      newWeapons: strings(v.newWeapons),
      legendWins: numMap(v.legendWins),
      maxTravelerGear: Array.isArray(v.maxTravelerGear) ? strings(v.maxTravelerGear) : undefined,
      weaponLevels: numMap(v.weaponLevels), weaponXp: numMap(v.weaponXp), armorLevels: numMap(v.armorLevels),
      learnedRunes: strings(v.learnedRunes), activeRunes: numMap(v.activeRunes),
      weaponMods: numMap(v.weaponMods),
      jade: typeof v.jade === 'number' && Number.isFinite(v.jade) && v.jade >= 0 ? Math.floor(v.jade) : undefined,
      mon: typeof v.mon === 'number' && Number.isFinite(v.mon) && v.mon >= 0 ? Math.floor(v.mon) : undefined,
      parts: v.parts && typeof v.parts === 'object' ? numMap(v.parts) : undefined
    };
  } catch { /* broken save */ }
  return { weapons: [], armors: [], techniques: [], orbs: [], weaponLevels: {}, weaponXp: {} };
}
export function readVault(id: ClassId = state.cls): Vault {
  let vault: Vault;
  try { vault = parseVault(localStorage.getItem(key(id))); } catch { vault = parseVault(null); }
  const first = FIRST_ELEMENT[id];
  if (!first) return vault;
  // Older saves marked only the blade with a boolean. Switch Rayo once, even
  // on those saves, without taking away any orbs bought at the temples.
  if (vault.firstElement !== first) {
    if (!vault.meleeElement || vault.meleeElement === 'rayo') vault.meleeElement = first;
    if (!vault.rangedElement || vault.rangedElement === 'rayo') vault.rangedElement = first;
    vault.firstElement = first;
  }
  vault.orbs = union(vault.orbs ?? [], [first]);
  return vault;
}
const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];
function mergeWeaponProgress(
  aLv: Record<string, number> | undefined, aXp: Record<string, number> | undefined,
  bLv: Record<string, number> | undefined, bXp: Record<string, number> | undefined
) {
  const levels: Record<string, number> = {};
  const xp: Record<string, number> = {};
  const ids = new Set([...Object.keys(aLv ?? {}), ...Object.keys(bLv ?? {}), ...Object.keys(aXp ?? {}), ...Object.keys(bXp ?? {})]);
  for (const id of ids) {
    const la = aLv?.[id] ?? 0, lb = bLv?.[id] ?? 0;
    const xa = aXp?.[id] ?? 0, xb = bXp?.[id] ?? 0;
    const lv = Math.max(la, lb);
    const curXp = la > lb ? xa : lb > la ? xb : Math.max(xa, xb);
    if (lv > 0) levels[id] = lv;
    if (curXp > 0) xp[id] = curXp;
  }
  return { weaponLevels: levels, weaponXp: xp };
}
/** two vaults into one: every item of either, the gear worn from `b` */
export function mergeVaults(a: Vault, b: Vault): Vault {
  // The same win can appear in both saves. Never sum it twice or roll progress back.
  const legendWins = { ...a.legendWins };
  const armorLevels = { ...a.armorLevels };
  for (const [id, lv] of Object.entries(b.armorLevels ?? {})) armorLevels[id] = Math.max(armorLevels[id] ?? 0, lv);
  // refinements are bought once and kept: the higher rank of either save
  const weaponMods = { ...a.weaponMods };
  for (const [k, n] of Object.entries(b.weaponMods ?? {})) weaponMods[k] = Math.max(weaponMods[k] ?? 0, n);
  for (const [id, wins] of Object.entries(b.legendWins ?? {})) legendWins[id] = Math.max(legendWins[id] ?? 0, wins);
  // Keep the latest victory last for the keyboard shortcut, including repeat victories.
  const recent = b.defeatedBosses ?? [];
  const defeatedBosses = union((a.defeatedBosses ?? []).filter(k => !recent.includes(k)), recent);
  const keepElements = a.firstElement && !b.firstElement;
  return {
    // Keep one assortment, never multiply offers by pooling two devices.
    maxTravelerGear: b.maxTravelerGear ?? a.maxTravelerGear,
    newWeapons: mergeNewWeapons(a, b), legendWins, armorLevels, weaponMods,
    learnedRunes: union(a.learnedRunes ?? [], b.learnedRunes ?? []),
    activeRunes: { ...a.activeRunes, ...b.activeRunes },
    weapons: union(a.weapons, b.weapons), armors: union(a.armors, b.armors), techniques: union(a.techniques, b.techniques),
    // a save from before the fixed first element must not bring the old one back
    meleeElement: keepElements ? a.meleeElement : b.meleeElement ?? a.meleeElement,
    firstElement: b.firstElement ?? a.firstElement,
    orbs: union(a.orbs ?? [], b.orbs ?? []),
    rangedElement: keepElements ? a.rangedElement : b.rangedElement ?? a.rangedElement,
    capes: union(a.capes ?? [], b.capes ?? []), cape: b.cape ?? a.cape,
    soldiers: Math.max(soldierCount(a.soldiers), soldierCount(b.soldiers)),
    skeletonCount: Math.max(skeletonCount(a.skeletonCount), skeletonCount(b.skeletonCount)),
    eclipseOpen: !!(a.eclipseOpen || b.eclipseOpen),
    refugeFound: !!(a.refugeFound || b.refugeFound),
    villageGates: union(a.villageGates ?? [], b.villageGates ?? []),
    defeatedBosses,
    companions: mergeCompanions(a, b), companion: b.companion ?? a.companion,
    ...shadowSnapshot(a, b),
    companion2: b.companion2 ?? a.companion2,
    weapon: b.weapon ?? a.weapon, armor: b.armor ?? a.armor, technique: b.technique ?? a.technique,
    technique2: b.technique2 ?? a.technique2,
    jade: b.jade ?? a.jade, mon: b.mon ?? a.mon, parts: b.parts ?? a.parts,
    ...mergeWeaponProgress(a.weaponLevels, a.weaponXp, b.weaponLevels, b.weaponXp)
  };
}

// nothing is saved until a reset has read the vault back for the current class (class-select.ts does it on load)
let ready = false, lastSig = '';
/** the resets call this once the vault is back in `state` */
export function vaultReady() { ready = true; lastSig = ''; }

export function saveVault() {
  if (!ready) return;
  const sig = [
    state.cls, state.owned, state.newWeapons, state.ownedArmor, state.learnedTechniques, state.learnedOrbs,
    state.cape, state.ownedCapes, state.soldiers, state.skeletonCount, state.eclipseOpen, state.refugeFound, state.villageGates, state.defeatedBosses, state.ownedCompanions, state.companion ?? '', state.companion2 ?? '', JSON.stringify(state.shadowFallsById), state.fadedShadows,
    state.weapon, state.armor, state.technique, state.technique2, state.rangedElement ?? '',
    state.jade, state.mon, equippedElementId ?? '',
    state.learnedRunes, JSON.stringify(state.activeRunes),
    JSON.stringify(state.legendWins), JSON.stringify(state.weaponLevels), JSON.stringify(state.weaponXp),
    state.maxTravelerGear, JSON.stringify(state.armorLevels), JSON.stringify(state.parts), JSON.stringify(state.weaponMods)
  ].join('|');
  if (sig === lastSig) return;
  lastSig = sig;
  const now: Vault = {
    weapons: state.owned.slice(), armors: state.ownedArmor.slice(), techniques: state.learnedTechniques.slice(),
    meleeElement: equippedElementId, firstElement: FIRST_ELEMENT[state.cls],
    orbs: state.learnedOrbs.slice(), rangedElement: state.rangedElement ?? undefined,
    ...(state.cls === 'jinwoo' ? { cape: state.cape, capes: state.ownedCapes.slice(), soldiers: state.soldiers } : {}),
    skeletonCount: state.skeletonCount,
    eclipseOpen: state.eclipseOpen,
    refugeFound: state.refugeFound,
    villageGates: state.villageGates.slice(),
    defeatedBosses: state.defeatedBosses.slice(),
    companions: state.ownedCompanions.slice(), companion: state.companion ?? undefined, companion2: state.companion2 ?? undefined,
    shadowFallsById: { ...state.shadowFallsById }, fadedShadows: state.fadedShadows.slice(),
    weapon: state.weapon, armor: state.armor, technique: state.technique, technique2: state.technique2,
    newWeapons: state.newWeapons.slice(), legendWins: { ...state.legendWins },
    maxTravelerGear: state.maxTravelerGear.slice(),
    weaponLevels: { ...state.weaponLevels }, weaponXp: { ...state.weaponXp }, armorLevels: { ...state.armorLevels },
    learnedRunes: state.learnedRunes.slice(), activeRunes: { ...state.activeRunes },
    weaponMods: { ...state.weaponMods },
    jade: Math.max(0, Math.floor(state.jade)), mon: Math.max(0, Math.floor(state.mon)),
    parts: { ...state.parts }
  };
  try { localStorage.setItem(key(state.cls), JSON.stringify(mergeVaults(readVault(), now))); } catch { /* no storage */ }
}
setInterval(saveVault, 1500);
addEventListener('beforeunload', saveVault);
addEventListener('visibilitychange', () => { if (document.hidden) saveVault(); });
