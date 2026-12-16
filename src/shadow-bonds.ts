// Only a real boss can leave a shadow. A calamity titan is excluded even outside its arena.
import type { EnemyKind } from './types';
import type { Vault } from './vault';
import type { BossRelic } from './loot';
import type { CompanionDef } from './companions';
import type { OniLook } from './oni-costume';

export const SHADOW_CYAN = 0x00efff;
export const shadowId = (kind: EnemyKind) => `sombra:${kind}` as const;
export const isShadowId = (id: string) => id.startsWith('sombra:');
// A shadow is a costly pact: only one at a time, paid in mon and jade, and it fades after five falls.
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

/** an older save may hold several shadows: keep the one worn (first slot first), else the first recruited */
export function keepOneShadow<T extends string>(ids: T[], worn: (T | undefined)[]): T[] {
  const shadows = ids.filter(isShadowId);
  if (shadows.length <= 1) return ids;
  const keep = worn.find(id => id && shadows.includes(id)) ?? shadows[0];
  return ids.filter(id => !isShadowId(id) || id === keep);
}

/** bought companions are kept forever; a boss shadow can fade, so the newest save that tracks it decides */
export function mergeCompanions<T extends string>(a: Pick<Vault, 'shadowFalls'> & { companions?: T[] }, b: Pick<Vault, 'shadowFalls'> & { companions?: T[] }): T[] {
  const union = (x: T[], y: T[]) => [...new Set([...x, ...y])];
  const shadowsOf = (v: { companions?: T[] }) => (v.companions ?? []).filter(isShadowId);
  const bought = union((a.companions ?? []).filter(id => !isShadowId(id)), (b.companions ?? []).filter(id => !isShadowId(id)));
  const shadows = b.shadowFalls !== undefined ? shadowsOf(b)
    : a.shadowFalls !== undefined ? shadowsOf(a) : union(shadowsOf(a), shadowsOf(b));
  return [...bought, ...shadows];
}

type Candidate = {
  name: string; boss?: unknown; clone?: boolean; scale: number;
  look?: Pick<OniLook, 'weapon' | 'colossal'>;
};

export function shadowDef(kind: EnemyKind, def: Candidate): CompanionDef | undefined {
  if (kind === 'wezaemon' || !def.boss || def.clone || !def.look || def.look.colossal) return;
  const w = def.look.weapon;
  const short = def.name.split(',')[0].replace(/^./, c => c.toUpperCase());
  const title = /^(Señor|Oni|Tengu|Capitán|Maestro|Daimyō|Shōgun) /.test(short);
  const common = {
    id: shadowId(kind), shadow: kind, name: (title ? 'Sombra del ' : 'Sombra de ') + short, short, kanji: 'S', color: SHADOW_CYAN,
    price: SHADOW_PRICE_MON, minLevel: 1, scale: Math.min(1.27, def.scale * .74), radius: .55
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
  return {
    ...common, role: 'Duelista', desc: 'Persigue a su presa y encadena cortes rápidos que alcanzan hasta a dos enemigos.',
    hpRatio: SHADOW_HP_RATIO, dmg: 1.88, speed: 9.6, reach: 2.6, windup: .23, attackCd: .88, rechargeTime: 28,
    stagger: .36
  };
}

// Old saves have no general kill log. An exclusive relic is evidence of that specific victory.
export function restoredBosses(v: Vault, relics: Partial<Record<EnemyKind, BossRelic>>, eligible: EnemyKind[]) {
  const valid = new Set<string>(eligible);
  const known = (v.defeatedBosses ?? []).filter((k): k is EnemyKind => valid.has(k));
  const legacy = eligible.filter(k => {
    const relic = relics[k];
    return !known.includes(k) && relic && (relic.kind === 'weapon' ? v.weapons : v.armors).includes(relic.id);
  });
  return [...new Set([...legacy, ...known])];
}
