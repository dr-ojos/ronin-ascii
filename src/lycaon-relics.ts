import type { BossRelic } from './loot';
import type { Weapon } from './weapons';

// They start modest and grow faster than other blades: `growth` takes both to their ceiling at +20 with a full edge.
export const LYCAON_BLADES = [
  {
    id: 'colmillo-lycaon', name: 'Colmillo de Lycaon', sigil: 'moonfang',
    desc: 'El filo de luna de Lycaon carga un 4 % de técnica por impacto y prolonga el aturdimiento.',
    form: 'katana', bossDrop: true, price: 0, tier: 3, dmg: 4.38, maxDmg: 20.5, growth: 1.64, reach: 1.13, speed: .84,
    charge: .04, daze: 1.32, len: 1.46, steel: 0xc6c8ce, glow: 0x840dff, accent: 0x5104cb,
    profile: { base: .162, length: .72, curve: .19, width: .11, taper: .049, belly: .061 },
    fx: { glow: 0x840dff, hot: 0xb045ff, cool: 0x26004e, gravity: -1.1, halo: .85, trail: 2.36,
      sparks: [0x7200ff, 0x9e29ff, 0x360079], extra: 'flames' },
  },
  {
    id: 'garras-lycaon', name: 'Garras del Eclipse', sigil: 'bloodclaws',
    desc: 'Las hojas gemelas de Lycaon recuperan 3 de vida por enemigo alcanzado.',
    form: 'dual', bossDrop: true, price: 0, tier: 3, dmg: 3.86, maxDmg: 20.5, growth: 1.96, reach: .21, speed: .72,
    heal: 3, len: 1.02, steel: 0xc6c8ce, glow: 0x840dff, accent: 0x5104cb,
    profile: { base: .113, length: .72, curve: .156, width: .098, taper: .04, belly: .08 },
    fx: { glow: 0x840dff, hot: 0xb045ff, cool: 0x26004e, gravity: -1.1, halo: .85, trail: 2.36,
      sparks: [0x7200ff, 0x9e29ff, 0x360079], extra: 'flames' },
  },
] satisfies Weapon[];

const prizes: BossRelic[] = LYCAON_BLADES.map(w => ({ kind: 'weapon', id: w.id, color: w.glow }));

export function lycaonPrize(unavailable: (item: BossRelic) => boolean, roll: number): BossRelic | undefined {
  const choices = prizes.filter(p => !unavailable(p));
  return choices[Math.floor(roll * choices.length)];
}
