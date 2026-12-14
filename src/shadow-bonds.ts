// Only a real boss can leave a shadow. A calamity titan is excluded even outside its arena.
import type { EnemyKind } from './types';
import type { Vault } from './vault';
import type { BossRelic } from './loot';
import type { CompanionDef } from './companions';
import type { OniLook } from './oni-costume';

export const SHADOW_CYAN = 0x00efff;
export const shadowId = (kind: EnemyKind) => `sombra:${kind}` as const;

type Candidate = {
  name: string; boss?: unknown; clone?: boolean; scale: number;
  look?: Pick<OniLook, 'weapon' | 'colossal'>;
};

export function shadowDef(kind: EnemyKind, def: Candidate): CompanionDef | undefined {
  if (!def.boss || def.clone || !def.look || def.look.colossal) return;
  const w = def.look.weapon;
  const short = def.name.split(',')[0].replace(/^./, c => c.toUpperCase());
  const title = /^(Señor|Oni|Tengu|Capitán|Maestro|Daimyō|Shōgun) /.test(short);
  const common = {
    id: shadowId(kind), shadow: kind, name: (title ? 'Sombra del ' : 'Sombra de ') + short, short, kanji: '影', color: SHADOW_CYAN,
    price: 0, minLevel: 1, scale: Math.min(1.27, def.scale * .74), radius: .55
  };
  if (w === 'staff' || w === 'bow') return {
    ...common, role: 'Eco arcano', desc: 'Concentra energía cian y la detona sobre un grupo de enemigos a distancia.',
    hpRatio: .53, dmg: 2.05, speed: 7.5, reach: 9, windup: .46, attackCd: 1.55, rechargeTime: 31,
    aoeRadius: 2.55, stagger: .28, ranged: true
  };
  if (w === 'bigclub' || w === 'club' || w === 'drum') return {
    ...common, role: 'Baluarte', desc: 'Atrae a los enemigos y sacude el suelo para aturdir a los que lo rodean.',
    hpRatio: .93, dmg: 2.65, speed: 6.3, reach: 2.8, windup: .47, attackCd: 1.5, rechargeTime: 36,
    aoeRadius: 3.65, tauntRadius: 9, stagger: .88
  };
  if (w === 'spear' || w === 'scythe') return {
    ...common, role: 'Segador', desc: 'Barre a los enemigos cercanos con un arco de energía espectral.',
    hpRatio: .73, dmg: 2.2, speed: 8.1, reach: 3.05, windup: .34, attackCd: 1.22, rechargeTime: 32,
    aoeRadius: 3.25, stagger: .5
  };
  return {
    ...common, role: 'Duelista', desc: 'Persigue a su presa y encadena cortes rápidos que alcanzan hasta a dos enemigos.',
    hpRatio: .65, dmg: 1.88, speed: 9.6, reach: 2.6, windup: .23, attackCd: .88, rechargeTime: 28,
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
