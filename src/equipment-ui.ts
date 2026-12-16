// Shared by Masa's catalogue and the player's inventory.
import { RUNES } from './dawn-catalogue';
import { MODS, MOD_IDS, modRank } from './weapon-mods';
import { armorGuardOf, armorHp, armorRegen, type Armor } from './armor';
import type { CompanionDef } from './companions';
import type { StatBar } from './menu';
import type { Weapon } from './weapons';
import {
  MAX_WEAPON_LEVEL, weaponCharge, weaponDmg, weaponHeal, weaponLevel, weaponReach, weaponSpeed
} from './weapon-upgrades';

/** legendary gear (progression.ts) has no picture of its own yet: it shows its closest kin */
const IMAGE_KIN: Record<string, string> = {
  kusanagi: 'masamune', 'ame-nuboko': 'yari-marea', 'hoo-tsubasa': 'gemelas-ocaso', tenrai: 'espada-montana', mugen: 'aurora',
  // the newer techniques borrow the picture of a kindred one
  iai: 'tajos', rueda: 'campana', palma: 'feijian', flechas: 'petalos', tornado: 'viento', meteoro: 'cuatroLlamas', hielo: 'agua', tierra: 'rayo', espectros: 'tajos',
  kongo: 'tetsubo-monje', jizo: 'shakujo', fudo: 'bishamon',
  'estoque-plata': 'sakura', 'estoque-ambar': 'raiken', 'estoque-estrella': 'aurora',
  'odachi-niebla': 'nodachi', 'odachi-carmesi': 'muramasa', 'odachi-eclipse': 'susanoo',
  'zanbato-hierro': 'espada-forja', 'zanbato-jade': 'espada-montana', 'zanbato-sol': 'espada-montana',
  matadragones: 'espada-montana', 'carmesi-sangre': 'muramasa', 'colmillo-oni': 'espada-forja',
  'verdugo-luna': 'espada-montana', 'alas-eclipse': 'masamune',
  'espada-fuego': 'kagutsuchi', 'espada-fuego-verde': 'aurora', 'espada-fuego-purpura': 'kogarasu', 'espada-fuego-blanco': 'masamune',
  'kuro-odachi': 'muramasa', 'martillo-raijin': 'susanoo', 'filo-ikazuchi': 'raiken',
  'hoja-enma': 'masamune', 'lanza-bosque': 'guandao',
  'lanza-hueso': 'yari-marea', 'hoz-ceniza': 'muramasa',
  'aurora-lumen': 'gemelas-ocaso', 'eclipse-jinwoo': 'filo-carmesi-jin', 'juramento-igris': 'espada-forja',
  neon: 'kurogane', raijin: 'oyoroi', 'fuego-negro': 'kurogane', 'coraza-sepulcral': 'lacado', 'manto-tengu': 'garza',
  'tunica-fuego': 'monje', 'tunica-neon': 'monje', 'tunica-fuego-blanco': 'monje', 'tunica-fuego-negro': 'monje',
  'yoroi-shuten': 'hachiman', 'coraza-escarcha': 'tsukuyomi', 'coraza-tambor': 'oyoroi',
  'lumen-brazal': 'hayate', 'lumen-peto-hojas': 'garza', 'lumen-zancadas': 'hayate', 'lumen-egida': 'guardian', 'lumen-aurora': 'tsukuyomi',
  'igris-centinela': 'lacado', 'igris-bastion': 'kurogane', 'igris-dragon': 'lacado', 'igris-solar': 'hachiman', 'igris-infernal': 'kurogane'
};
export const itemImage = (group: string, id: string) => {
  // Both a blade and a suit of armour are named Kagutsuchi.
  const image = group === 'armaduras' && id === 'kagutsuchi' ? 'hachiman' : IMAGE_KIN[id] ?? id;
  return `${import.meta.env.BASE_URL}inventory/${group}/${image}.webp`;
};
export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export const cap = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
export const fmt = (n: number, digits = 2) => n.toFixed(digits).replace(/\.?0+$/, '');
export const clamp01 = (v: number) => Math.max(0.04, Math.min(1, v));

const FORM_LABEL: Record<string, string> = {
  katana: 'Katana', dual: 'Doble tajo', rapier: 'Estocada', odachi: 'Ōdachi',
  broad: 'Mandoble', cleaver: 'Gran hoja', spear: 'Lanza', staff: 'Bastón'
};
const FX_LABEL: Record<string, string> = {
  bolts: 'Relámpagos', blood: 'Carmesí', feathers: 'Plumas', stars: 'Estelar', flames: 'Llamas'
};

export function speedLabel(w: Weapon, spd: number) {
  if (w.form === 'cleaver') return 'Muy pesada';
  if (w.form === 'broad') return 'Lenta';
  if (w.form === 'odachi') return 'Gran arco';
  if (w.form === 'rapier') return 'Estocada veloz';
  if (w.form === 'dual' && !w.sigil) return 'Doble tajo';
  return spd < 0.8 ? 'Muy rápida' : spd < 0.97 ? 'Rápida' : spd > 1.15 ? 'Lenta' : 'Normal';
}

export function weaponStatBars(w: Weapon, eq: Weapon, isEq: boolean): StatBar[] {
  const dmg = weaponDmg(w), eqDmg = weaponDmg(eq);
  const spd = weaponSpeed(w), eqSpd = weaponSpeed(eq);
  const rch = weaponReach(w), eqRch = weaponReach(eq);
  const lv = weaponLevel(w.id);

  const dDmg = isEq ? 0 : dmg - eqDmg;
  const dSpd = isEq ? 0 : (1 / spd) - (1 / eqSpd);
  const dSpdPct = Math.round(((eqSpd / spd) - 1) * 100);
  const dRch = isEq ? 0 : rch - eqRch;

  return [
    {
      label: 'Daño',
      value: clamp01(dmg / Math.max(5, dmg, eqDmg)),
      text: `×${fmt(dmg)}`,
      delta: Math.abs(dDmg) > 0.005 ? dDmg : 0,
      deltaText: Math.abs(dDmg) > 0.005 ? `${dDmg > 0 ? '+' : '−'}${fmt(Math.abs(dDmg))}` : undefined
    },
    {
      label: 'Velocidad',
      value: clamp01((1 / spd) / 1.6),
      text: speedLabel(w, spd),
      delta: Math.abs(dSpdPct) >= 2 ? dSpd : 0,
      deltaText: Math.abs(dSpdPct) >= 2 ? `${dSpdPct > 0 ? '+' : '−'}${Math.abs(dSpdPct)}%` : undefined
    },
    {
      label: 'Alcance',
      value: clamp01((rch + 0.35) / 1.85),
      text: Math.abs(rch) > 0.005 ? `${rch > 0 ? '+' : '−'}${fmt(Math.abs(rch))} m` : 'Normal',
      delta: Math.abs(dRch) > 0.01 ? dRch : 0,
      deltaText: Math.abs(dRch) > 0.01 ? `${dRch > 0 ? '+' : '−'}${fmt(Math.abs(dRch))} m` : undefined
    },
    {
      label: 'Temple',
      value: lv / MAX_WEAPON_LEVEL,
      text: lv >= MAX_WEAPON_LEVEL ? `+${MAX_WEAPON_LEVEL} MÁX` : `+${lv} / ${MAX_WEAPON_LEVEL}`
    }
  ];
}

export function weaponChips(w: Weapon): string[] {
  const chips: string[] = [];
  if (w.design) chips.push(w.design.family.label, w.design.core.name, 'Runa ' + RUNES[w.design.rune].name);
  else if (w.sigil) chips.push(w.form === 'dual' ? 'Espadas dobles' : 'Espada corta');
  else if (w.form && FORM_LABEL[w.form]) chips.push(FORM_LABEL[w.form]);
  const heal = weaponHeal(w);
  if (heal) chips.push(`Cura +${heal} vida/golpe`);
  const chg = weaponCharge(w);
  if (chg) chips.push(`Carga +${Math.round(chg * 100)}%`);
  if (w.form === 'staff' || w.daze) chips.push(w.daze && w.daze > 1 ? 'Aturde mucho' : 'Aturde');
  if (w.fx.extra && FX_LABEL[w.fx.extra]) chips.push(`Efecto: ${FX_LABEL[w.fx.extra]}`);
  for (const id of MOD_IDS) { const n = modRank(w.id, id); if (n) chips.push(MODS[id].bonus(n)); }
  return chips;
}

export function armorStatBars(a: Armor, eq: Armor, isEq: boolean): StatBar[] {
  const hp = armorHp(a), guard = armorGuardOf(a), regen = armorRegen(a);
  const dHp = isEq ? 0 : hp - armorHp(eq);
  const dGuard = isEq ? 0 : Math.round((guard - armorGuardOf(eq)) * 100);
  const mob = ((a.run ?? 1) + (1 / (a.dash ?? 1))) / 2;
  const eqMob = ((eq.run ?? 1) + (1 / (eq.dash ?? 1))) / 2;
  const dMob = isEq ? 0 : Math.round((mob - eqMob) * 100);

  const bars: StatBar[] = [
    {
      label: 'Vida máx.',
      value: hp ? clamp01(hp / 360) : 0,
      text: hp ? `+${hp}` : 'Sin bono',
      delta: dHp,
      deltaText: dHp ? `${dHp > 0 ? '+' : '−'}${Math.abs(dHp)}` : undefined
    },
    {
      label: 'Defensa',
      value: guard ? clamp01(guard / 0.7) : 0,
      text: guard ? `−${Math.round(guard * 100)}% daño` : '0%',
      delta: dGuard,
      deltaText: dGuard ? `${dGuard > 0 ? '+' : '−'}${Math.abs(dGuard)}%` : undefined
    },
    {
      label: 'Movilidad',
      value: clamp01((mob - 0.7) / 0.65),
      text: mob > 1.05 ? 'Ágil' : mob < 0.96 ? 'Pesada' : 'Equilibrada',
      delta: Math.abs(dMob) >= 2 ? dMob : 0,
      deltaText: Math.abs(dMob) >= 2 ? `${dMob > 0 ? '+' : '−'}${Math.abs(dMob)}%` : undefined
    }
  ];
  if (regen) {
    bars.push({
      label: 'Regeneración',
      value: clamp01(regen / 6),
      text: `+${regen} vida/s`
    });
  }
  return bars;
}

export function armorChips(a: Armor): string[] {
  const chips: string[] = [], regen = armorRegen(a);
  if (a.hero?.aura) chips.push(({ fuego: 'Fuego', rayo: 'Electricidad', verde: 'Fuego verde', azul: 'Fuego azul' })[a.hero.aura]);
  if (a.dash) chips.push(a.dash < 1 ? 'Esquiva más frecuente' : 'Esquiva más lenta');
  if (a.run) chips.push(a.run > 1 ? 'Carrera más rápida' : 'Carrera más lenta');
  if (regen) chips.push(`Regenera +${regen}/s`);
  if (!a.hp && !a.guard) chips.push('Vestimenta ligera');
  return chips;
}

export function companionStatBars(c: CompanionDef): StatBar[] {
  const hp = c.hpRatio * (c.packHp ?? 1);
  const dmg = c.dmg * (c.packDmg ?? 1);
  return [
    { label: 'Vitalidad', value: clamp01(hp), text: `${Math.round(hp * 100)}% de tu vida` },
    { label: 'Ataque base', value: clamp01(dmg / 3), text: `×${fmt(dmg)}` },
    { label: 'Velocidad', value: clamp01(c.speed / 12), text: c.speed >= 9 ? 'Muy veloz' : c.speed >= 6.5 ? 'Ágil' : 'Firme' },
    { label: 'Recarga', value: clamp01(1 - (c.rechargeTime - 8) / 30), text: `${c.rechargeTime} s` }
  ];
}
