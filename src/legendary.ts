// Each calamity has its own prize. Both the shop and the drop table use this catalogue.
import type { EnemyKind, WeaponForm } from './types';
import type { Weapon } from './weapons';

export type Legend = 'eclipse' | 'storm' | 'forge' | 'winter' | 'serpent' | 'war' | 'void' | 'lotus' | 'crane';
export type LegendaryWeapon = Weapon & { legend: Legend; form: WeaponForm; boss?: EnemyKind };

export const LEGENDS: LegendaryWeapon[] = [
  { id: 'luna-devorada', legend: 'eclipse', boss: 'gashadokuro', name: 'Luna Devorada',
    desc: 'El eclipse late con tu pulso. Con la mitad de vida o menos, infliges un 35 % más de daño.',
    form: 'odachi', bossDrop: true, price: 0, tier: 3, dmg: 4.134, reach: 1.8, speed: 0.98, len: 1.88, heal: 3,
    glow: 0xff224c, steel: 0x371228,
    fx: { glow: 0xff2955, hot: 0xffd6ab, cool: 0xad0648, gravity: 12, halo: 1.7, trail: 2.45, sparks: [0xff1437, 0xffb367, 0xff62ad], extra: 'blood' } },
  { id: 'rayo-partido', legend: 'storm', boss: 'susanooTempestad', name: 'Rayo Partido',
    desc: 'Dos truenos en una sola hoja. A más de 3 m, el impacto inflige un 30 % más de daño.',
    form: 'spear', bossDrop: true, price: 0, tier: 3, dmg: 3.718, reach: 2.65, speed: 0.91, len: 0.98, charge: 0.04,
    glow: 0x658aff, steel: 0x244595,
    fx: { glow: 0x528cff, hot: 0xecffff, cool: 0x423cff, gravity: 2, halo: 1.65, trail: 2.4, sparks: [0x59ccff, 0xffe241, 0x8374ff], extra: 'bolts' } },
  { id: 'caldera-imperial', legend: 'forge', boss: 'amaterasuCeniza', name: 'Caldera Imperial',
    desc: 'Una fragua abierta en hierro negro. Los golpes sísmicos infligen un 25 % más de daño.',
    form: 'cleaver', bossDrop: true, price: 0, tier: 3, dmg: 4.836, reach: 1.12, speed: 1.16, len: 1.52, daze: 1.45,
    glow: 0xff6715, steel: 0x35212a,
    fx: { glow: 0xff6e14, hot: 0xfff294, cool: 0xfe2811, gravity: -3, halo: 1.25, trail: 2.5, sparks: [0xff4714, 0xffb422, 0xffee78], extra: 'flames' } },
  { id: 'loto-de-escarcha', legend: 'winter', boss: 'tsukuyomiHielo', name: 'Flor de Nieve',
    desc: 'Un copo de cristal gira entre dos lunas. Aturde y causa un 30 % más de daño mientras el rival se recupera.',
    form: 'staff', bossDrop: true, price: 0, tier: 3, dmg: 4.056, reach: 1.05, speed: 0.92, len: 1.18, daze: 1.9, charge: 0.03,
    glow: 0x90edff, steel: 0x41699b,
    fx: { glow: 0x9feaff, hot: 0xffffff, cool: 0x767bff, gravity: 1.1, halo: 1.5, trail: 2.2, sparks: [0xb4ffff, 0x86baff, 0xd497ff], extra: 'stars' } },
  { id: 'mordida-octuple', legend: 'serpent', boss: 'orochiVeneno', name: 'Mordida Óctuple',
    desc: 'Ocho colmillos de jade. Los cortes infligen un 40 % más de daño a enemigos con un tercio de vida o menos.',
    form: 'dual', bossDrop: true, price: 0, tier: 3, dmg: 3.484, reach: -0.15, speed: 0.74, len: 0.87, heal: 2,
    glow: 0x42ff94, steel: 0x114334,
    fx: { glow: 0x35ef84, hot: 0xe7ff96, cool: 0x009a73, gravity: 3, halo: 1.45, trail: 2.15, sparks: [0x47ff99, 0xc7ff39, 0x27eece], extra: 'feathers' } },
  { id: 'estandarte-celeste', legend: 'war', boss: 'bishamontenOro', name: 'Estandarte Celeste',
    desc: 'El sello del dios de la guerra arde ante los jefes. Les infliges un 25 % más de daño.',
    form: 'broad', bossDrop: true, price: 0, tier: 3, dmg: 4.368, reach: 1.28, speed: 1.02, len: 1.58, heal: 2,
    glow: 0xffc341, steel: 0x983623,
    fx: { glow: 0xffca54, hot: 0xfffce0, cool: 0xf45724, gravity: 1.8, halo: 1.6, trail: 2.5, sparks: [0xffc741, 0xff4e31, 0xffffc5], extra: 'stars' } },
  { id: 'fractura-cero', legend: 'void', boss: 'kuroganeVacio', name: 'Fractura Cero',
    desc: 'Obsidiana suspendida en el vacío. Tus tajos atraviesan escudos y paradas.',
    form: 'katana', bossDrop: true, price: 0, tier: 3, dmg: 4.446, reach: 1.15, speed: 0.78, len: 1.48, charge: 0.03,
    glow: 0x00efff, steel: 0x101226,
    fx: { glow: 0x00f5ff, hot: 0xcfffff, cool: 0x6332ef, gravity: 0, halo: 1.25, trail: 2.5, sparks: [0x00f5ff, 0xb04cff, 0x9cffff], extra: 'bolts' } },
  { id: 'loto-de-medianoche', legend: 'lotus', name: 'Loto de Medianoche',
    desc: 'El loto abre sus pétalos al primer toque. Inflige un 50 % más de daño contra enemigos con toda su vida.',
    form: 'rapier', price: 68000, lv: 80, tier: 3, dmg: 3.796, reach: 1.24, speed: 0.72, len: 1.49, charge: 0.025,
    glow: 0xe866ff, steel: 0x592a82,
    fx: { glow: 0xf275ff, hot: 0xffecfa, cool: 0x6d34ff, gravity: 0.65, halo: 1.65, trail: 2.2, sparks: [0xff5bd7, 0xb483ff, 0xffdd9e], extra: 'feathers' } },
  { id: 'mil-grullas', legend: 'crane', name: 'Mil Grullas',
    desc: 'Alas de marfil y oro. A plena vida, tus cortes infligen un 20 % más de daño.',
    form: 'odachi', price: 98000, lv: 100, tier: 3, dmg: 4.745, reach: 1.85, speed: 0.93, len: 1.94, heal: 3, charge: 0.03,
    glow: 0xffe6ad, steel: 0xe9efff,
    fx: { glow: 0xffe7b2, hot: 0xffffff, cool: 0xf07753, gravity: 0.7, halo: 1.55, trail: 2.45, sparks: [0xffdab0, 0xffffee, 0xff6178], extra: 'feathers' } }
];

export const LEGEND_CHANCE = 0.2;
export const GUARANTEED_WIN = 3;
export const legendChance = (wins = 0) => wins >= GUARANTEED_WIN - 1 ? 1 : LEGEND_CHANCE;
export const calamityPrize = (kind: EnemyKind) => LEGENDS.find(w => w.boss === kind);

const VILLAGE_LEGEND_CHANCE = 0.05;
export function villageLegend(owned: readonly string[], roll: number): LegendaryWeapon | undefined {
  if (roll >= VILLAGE_LEGEND_CHANCE) return;
  // Split the winning range evenly among missing weapons, keeping calamity relics exclusive.
  const pool = LEGENDS.filter(w => !w.bossDrop && !owned.includes(w.id));
  return pool[Math.floor(roll / VILLAGE_LEGEND_CHANCE * pool.length)];
}
