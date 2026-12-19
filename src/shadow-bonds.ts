// Bosses and selected wandering hunters leave shadows. Titans are excluded even outside their arenas.
import type { EnemyKind } from './types';
import type { Vault } from './vault';
import type { BossRelic } from './loot';
import type { CompanionDef } from './companions';
import type { OniLook } from './oni-costume';

export const SHADOW_CYAN = 0x00efff;
export const shadowColor = (kind: EnemyKind) => kind === 'ironMaldito' ? 0xff5012
  : kind === 'shidenCarmesi' ? 0xff0738 : SHADOW_CYAN;
export const shadowId = (kind: EnemyKind) => `sombra:${kind}` as const;
export const isShadowId = (id: string): id is `sombra:${string}` => id.startsWith('sombra:');
// A shadow is a costly pact: paid in mon and jade, and it fades after five falls.
export const SHADOW_PRICE_MON = 100_000;
export const SHADOW_PRICE_JADE = 30;
export const SHADOW_LIVES = 5;
/** every shadow has nine tenths of the hero's health, whatever its role */
export const SHADOW_HP_RATIO = .9;
/** a shadow wears the hero's protection (armour, class, ofuda) and on top of it shrugs off this share of every blow */
export const SHADOW_GUARD = .6;
/** seconds untouchable after a blow, as long as the hero's */
export const SHADOW_HIT_GRACE = .5;
/** health mended per second, as a share of its maximum: a trickle in battle, faster once it has been left alone */
export const SHADOW_REGEN_FIGHT = .012;
export const SHADOW_REGEN_REST = .06;

export const SHADOW_LEVELS = [30, 50, 70, 90, 100] as const;
export function shadowLimit(level: number) {
  let count = 0;
  for (const threshold of SHADOW_LEVELS) {
    if (level < threshold) break;
    count++;
  }
  return count;
}

/** Older saves could put shadows in R slots. Give those priority when trimming to the current capacity. */
export function limitShadows<T extends string>(ids: T[], worn: (T | undefined)[], limit: number): T[] {
  const unique = [...new Set(ids)];
  const shadows = unique.filter(isShadowId);
  if (shadows.length <= limit) return unique;
  const equipped = worn.filter((id): id is T => !!id && shadows.includes(id));
  const keep = [...new Set([...equipped, ...shadows])].slice(0, limit);
  return unique.filter(id => !isShadowId(id) || keep.includes(id));
}

type ShadowSave = Pick<Vault, 'shadowFalls' | 'shadowFallsById' | 'fadedShadow' | 'fadedShadows'>;
const tracksShadows = (v: ShadowSave) => v.shadowFallsById !== undefined || v.shadowFalls !== undefined;

/** The roster, falls and revivals must all come from the same snapshot, including an empty roster. */
export function shadowSnapshot(a: ShadowSave, b: ShadowSave): ShadowSave {
  const v = tracksShadows(b) ? b : a;
  return v.shadowFallsById !== undefined
    ? { shadowFallsById: v.shadowFallsById, fadedShadows: v.fadedShadows ?? [] }
    : { shadowFalls: v.shadowFalls, fadedShadow: v.fadedShadow };
}

export function mergeCompanions<T extends string>(a: ShadowSave & { companions?: T[] }, b: ShadowSave & { companions?: T[] }): T[] {
  const all = [...(a.companions ?? []), ...(b.companions ?? [])];
  const latest = tracksShadows(b) ? b : tracksShadows(a) ? a : undefined;
  const shadows = latest ? latest.companions ?? [] : all;
  return [...new Set([...all.filter(id => !isShadowId(id)), ...shadows.filter(isShadowId)])];
}

export const SHADOW_HUNTERS: readonly EnemyKind[] = ['roninMaldito', 'hannya', 'yamauba', 'goriki', 'shidenNeon'];
export const HUNTER_SHADOW_CHANCE = .30;

// Roll only when a hunter falls. A successful discovery is permanent, just like a boss victory.
export function leavesShadow(kind: EnemyKind, random = Math.random) {
  return !SHADOW_HUNTERS.includes(kind) || random() < HUNTER_SHADOW_CHANCE;
}

type Candidate = {
  name: string; boss?: unknown; elite?: unknown; clone?: boolean; scale: number;
  look?: Pick<OniLook, 'weapon' | 'colossal'>;
};

export function eligibleShadow(kind: EnemyKind, def: Candidate) {
  if (kind === 'lycaon') return !!def.boss && !def.clone;
  return kind !== 'wezaemon' && !def.clone && !!def.look && !def.look.colossal &&
    (!!def.boss || (!!def.elite && SHADOW_HUNTERS.includes(kind)));
}

export function shadowDef(kind: EnemyKind, def: Candidate): CompanionDef | undefined {
  if (!eligibleShadow(kind, def)) return;
  const w = def.look?.weapon;
  const short = kind === 'shidenNeon' ? 'Shiden de Neón' : kind === 'shidenCarmesi' ? 'Shiden Carmesí' : def.name.split(',')[0].replace(/^./, c => c.toUpperCase());
  const title = /^(Señor|Oni|Tengu|Capitán|Maestro|Daimyō|Shōgun|Rōnin) /.test(short);
  const common = {
    id: shadowId(kind), shadow: kind, name: (title ? 'Sombra del ' : 'Sombra de ') + short, short, kanji: 'S', color: shadowColor(kind),
    price: SHADOW_PRICE_MON, minLevel: SHADOW_LEVELS[0], scale: Math.min(1.27, def.scale * .74), radius: .55
  };
  if (kind === 'lycaon') return {
    ...common, price: 2 * SHADOW_PRICE_MON, role: 'Cazador lunar', radius: .76,
    desc: 'Persigue a su presa y golpea con garras y colmillos a los enemigos cercanos.',
    hpRatio: SHADOW_HP_RATIO, dmg: 1.88, speed: 10, reach: 2.8, windup: .32, attackCd: .98,
    rechargeTime: 32, aoeRadius: 2.65, stagger: .42
  };
  if (w === 'staff' || w === 'bow') return {
    ...common, role: 'Eco arcano', desc: 'Concentra energía cian y la detona sobre un grupo de enemigos a distancia.',
    hpRatio: SHADOW_HP_RATIO, dmg: 2.05, speed: 7.5, reach: 9, windup: .46, attackCd: 1.55, rechargeTime: 31,
    aoeRadius: 2.55, stagger: .28, ranged: true
  };
  if (w === 'bigclub' || w === 'club' || w === 'drum') return {
    ...common, role: 'Baluarte', desc: 'Atrae a los enemigos y sacude el suelo para aturdir a los que lo rodean.',
    hpRatio: SHADOW_HP_RATIO, dmg: 2.65, speed: 6.3, reach: 2.8, windup: .47, attackCd: 1.5, rechargeTime: 36,
    aoeRadius: 3.65, tauntRadius: 9, stagger: .88
  };
  if (w === 'spear' || w === 'scythe') return {
    ...common, role: 'Segador', desc: 'Barre a los enemigos cercanos con un arco de energía espectral.',
    hpRatio: SHADOW_HP_RATIO, dmg: 2.2, speed: 8.1, reach: 3.05, windup: .34, attackCd: 1.22, rechargeTime: 32,
    aoeRadius: 3.25, stagger: .5
  };
  // All cuts, counters and projectiles read the ally's base once, before their own power.
  const bonus = kind === 'shidenNeon' || kind === 'shidenCarmesi' || kind === 'roninMaldito';
  return {
    ...common, role: 'Duelista', desc: kind === 'roninMaldito'
      ? 'Atraviesa a su presa, encadena tres cortes y marca en cruz a los grupos. Contraataca al recibir un golpe entre ataques.'
      : 'Persigue a su presa y encadena cortes rápidos que alcanzan hasta a dos enemigos.',
    hpRatio: SHADOW_HP_RATIO, dmg: 1.88 * (bonus ? 1.10 : 1), speed: 9.6, reach: 2.6, windup: .23, attackCd: .88, rechargeTime: 28,
    stagger: .36
  };
}

// Old saves have no general kill log. An exclusive relic is evidence of that specific victory.
export function restoredBosses(v: Vault, relics: Partial<Record<EnemyKind, BossRelic>>, eligible: EnemyKind[]) {
  const valid = new Set<string>(eligible);
  const known = (v.defeatedBosses ?? []).filter((k): k is EnemyKind => valid.has(k));
  const legacy = eligible.filter(k => {
    if (SHADOW_HUNTERS.includes(k)) return false;
    if (k === 'lycaon') return v.weapons.some(id => id === 'colmillo-lycaon' || id === 'garras-lycaon');
    const relic = relics[k];
    return !known.includes(k) && relic && (relic.kind === 'weapon' ? v.weapons : v.armors).includes(relic.id);
  });
  return [...new Set([...legacy, ...known])];
}
