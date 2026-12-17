// The encounter keeps its original save key. Neither prize proves a shadow pact.
import type { Armor } from './armor';
import type { BossRelic } from './loot';
import type { Weapon } from './weapons';

export const thunderKatana: Weapon = {
  id: 'katana-wetzermon',
  name: 'Katana de Wetzermon',
  desc: 'la hoja del Guardián del Trueno. Cada impacto carga la técnica y prolonga el aturdimiento.',
  form: 'katana',
  bossDrop: true,
  price: 0,
  tier: 3,
  dmg: 7.5,
  reach: 1.28,
  speed: 0.81,
  len: 1.52,
  charge: 0.04,
  daze: 1.25,
  glow: 0x52edff,
  steel: 0xc8e3ef,
  profile: { base: 0.162, length: 1.0944, curve: 0.18, width: 0.091, taper: 0.03, belly: 0 },
  fx: {
    glow: 0x43eaff,
    hot: 0xf7ffff,
    cool: 0x237ede,
    gravity: 1.4,
    halo: 1.5,
    trail: 2.3,
    sparks: [0x70faff, 0xffffff, 0x4c9eff],
    extra: 'bolts',
  },
};

export const thunderArmor: Armor = {
  id: 'armadura-wetzermon',
  name: 'Armadura de Wetzermon',
  desc: 'armadura completa del Guardián del Trueno. Regenera vida en combate y acorta la espera entre esquivas, pero su peso te hace más lento.',
  bossDrop: true,
  price: 0,
  tier: 3,
  hp: 145,
  guard: 0.45,
  regen: 1.25,
  dash: 0.83,
  run: 0.88,
  fullSuit: 'wetzermon',
};

const prizes: BossRelic[] = [
  { kind: 'weapon', id: thunderKatana.id, color: thunderKatana.glow },
  { kind: 'armor', id: thunderArmor.id, color: 0xffda98 },
];

// One prize per kill. Reserve uncollected drops until they actually expire.
export function duelPrize(unavailable: (item: BossRelic) => boolean, roll: number): BossRelic | undefined {
  const choices = prizes.filter((p) => !unavailable(p));
  return choices.length === 2 && roll >= 0.5 ? choices[1] : choices[0];
}
