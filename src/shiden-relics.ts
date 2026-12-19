import type { Armor } from './armor';
import type { Weapon } from './weapons';

export const shidenPlate: Armor = {
  id: 'armadura-shiden', name: 'Armadura de Shiden',
  desc: 'Placas de acero nocturno, penacho carmesí y llamas de neón. Acelera la carrera y la recuperación de la esquiva.',
  bossDrop: true, price: 0, tier: 3, fullSuit: 'shiden',
  hp: 120, guard: .38, regen: .8, dash: .76, run: 1.12,
};

export const shidenBlade: Weapon = {
  id: 'espada-shiden', name: 'Filo de Neón de Shiden',
  desc: 'La hoja de acero azul de Shiden. Cada impacto carga la técnica.',
  bossDrop: true, form: 'katana', price: 0, tier: 3,
  dmg: 3.4, reach: 1.15, speed: .78, len: 1.37, charge: .04,
  glow: 0x00f5ff, steel: 0x41598e,
  profile: { base: .162, length: .9864, width: .108, curve: 0, taper: .102, belly: 0 },
  fx: { glow: 0x00ecff, hot: 0xeaffff, cool: 0x3358ef, gravity: -.6, halo: 1.3, trail: 2.1,
    sparks: [0x92faff, 0xecffff, 0x4387ff], extra: 'flames' }
};

export function shidenTreasure(kind: string, armorUnavailable: boolean, bladeUnavailable: boolean, random = Math.random) {
  if (kind !== 'shidenNeon' && kind !== 'shidenCarmesi') return;
  const armor = !armorUnavailable && random() < .05;
  const blade = !bladeUnavailable && random() < .05;
  if (armor || blade) return { armor, blade };
}
