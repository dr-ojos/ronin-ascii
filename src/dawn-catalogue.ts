// Original designs for the Dawn forge. Stable family and core IDs are part of the class save.
import type { WeaponForm } from './types';
import type { Weapon } from './weapons';
import type { Recipe } from './forge-parts';

function family<K extends string>(id: K, label: string, title: string, form: WeaponForm, level: number,
  cost: number, iron: number, dmg: number, reach: number, speed: number, tip: number) {
  return { id, label, title, form, level, cost, iron, dmg, reach, speed, tip };
}
export const FAMILIES = [
  family('katana', 'Katana', 'Luna temprana', 'katana', 1, 900, 2, 1.16, .15, .96, 1.04),
  family('baculo', 'Báculo', 'Campanario', 'staff', 1, 900, 2, 1.08, .7, 1.03, 1.23),
  family('lanza', 'Lanza', 'Junco celeste', 'spear', 4, 1600, 3, 1.24, 1.62, 1, 1.53),
  family('gemelas', 'Espadas gemelas', 'Golondrinas de sal', 'dual', 6, 2200, 3, 1.28, -.45, .88, .695),
  family('estoque', 'Estoque', 'Aguja solar', 'rapier', 8, 2800, 3, 1.25, .26, .76, 1.17),
  family('mandoble', 'Mandoble', 'Puerta de piedra', 'broad', 10, 3500, 4, 1.65, .45, 1.13, 1.245),
  family('odachi', 'Ōdachi', 'Horizonte rojo', 'odachi', 12, 4200, 4, 1.77, 1.16, 1.22, 1.56),
  family('cuchillon', 'Cuchillón', 'Diente de basalto', 'cleaver', 14, 4800, 5, 2.02, .6, 1.32, 1.28),
  family('hacha', 'Hacha doble', 'Sol partido', 'broad', 16, 5600, 5, 1.97, .65, 1.21, 1.24),
  family('martillo', 'Martillo', 'Campana hundida', 'cleaver', 18, 6500, 6, 2.32, .39, 1.48, 1.1),
  family('guadana', 'Guadaña', 'Última cosecha', 'spear', 22, 8000, 6, 1.84, 1.72, 1.18, 1.47),
  family('guantes', 'Guanteletes', 'Puños del alba', 'dual', 25, 9500, 7, 1.49, -.66, .72, .398),
  family('maza', 'Maza estelar', 'Lucero caído', 'cleaver', 7, 2600, 3, 1.68, .27, 1.23, 1.17),
  family('tridente', 'Tridente', 'Juramento abisal', 'spear', 11, 3870, 4, 1.46, 1.85, 1.17, 1.69),
  family('flamigera', 'Espada flamígera', 'Serpiente real', 'odachi', 15, 5220, 4, 1.92, .98, 1.19, 1.4),
  family('abanicos', 'Abanicos', 'Alas de luto', 'dual', 9, 3310, 3, 1.21, -.39, .75, .513),
  family('aros', 'Aros dentados', 'Órbitas rotas', 'dual', 17, 5940, 5, 1.52, -.33, .84, .472),
  family('cetro', 'Cetro', 'Rey del exilio', 'staff', 8, 2930, 3, 1.28, .43, .89, 1.18),
  family('pico', 'Pico de guerra', 'Sepulturero', 'broad', 13, 4610, 4, 1.84, .54, 1.18, 1.14),
  family('alabarda', 'Alabarda', 'Vigilia eterna', 'spear', 19, 7100, 5, 1.79, 1.8, 1.24, 1.662),
  family('luna', 'Báculo lunar', 'Cuarto menguante', 'staff', 21, 7760, 5, 1.71, 1.31, 1.02, 1.323),
  family('guja', 'Guja', 'Danza del exilio', 'spear', 23, 8540, 6, 1.89, 1.63, 1.1, 1.593),
  family('kris', 'Dagas rituales', 'Lenguas bífidas', 'dual', 5, 1880, 3, 1.13, -.34, .81, .74),
  family('relicario', 'Vara relicario', 'Órgano de ánimas', 'staff', 28, 10500, 7, 2.02, 1.33, 1.15, 1.314)
];
export type Family = typeof FAMILIES[number];

function core<K extends string>(id: K, name: string, suffix: string, level: number, cost: number,
  parts: Recipe, trigger: string, glow: number, steel: number, trim: number, extra: Weapon['fx']['extra']) {
  return { id, name, suffix, level, cost, parts, trigger, glow, steel, trim, extra };
}
export const CORES = [
  core('lobo','Lobo','del Lobo',1,300,{colmillo:1},'Al cerrar un combo',0xffb238,0x697982,0xffcc85,'stars'),
  core('velo','Velo','del Velo',4,600,{seda:2},'Al acertar hasta 2 s tras esquivar',0xe168ff,0x584674,0xf1cda6,'feathers'),
  core('cristal','Cristal','de Cristal',8,1000,{aguijon:2},'Al acertar un golpe fuerte',0x3be7fa,0x345668,0xb4ebfb,'bolts'),
  core('onice','Ónice','de Ónice',12,1600,{caparazon:2,cuerno:1},'Al responder en 3 s tras recibir daño',0x68ffc2,0x224338,0xd2ab69,'stars'),
  core('obsidiana','Obsidiana','de Obsidiana',18,2800,{obsidiana:2,cuerno:1},'Al acertar K+L',0xff4824,0x532426,0xec9954,'flames')
];
export type Core = typeof CORES[number];
export const RUNES = [
  { name:'Alba', level:1, cost:200, parts:{resina:1}, effect:'recuperas un 2 % de vida máxima' },
  { name:'Eco', level:5, cost:800, parts:{resina:1,seda:1}, effect:'un eco añade el 20 % del impacto' },
  { name:'Marea', level:10, cost:1400, parts:{resina:2,caparazon:1}, effect:'ganas una barrera del 4 % de vida por 3 s' },
  { name:'Corona', level:20, cost:3500, parts:{resina:2,alma:1}, effect:'marcas al rival y le infliges un 8 % más de daño cuerpo a cuerpo por 4 s' }
] satisfies {name:string; level:number; cost:number; parts:Recipe; effect:string}[];

export interface Design { family: Family; core: Core; rune: number }
export const designId = (f: Family, c: Core) => 'alba-' + f.id + '-' + c.id;
const named: Record<string, string> = {
  'katana-lobo-Alba':'Primer Aullido', 'gemelas-velo-Eco':'Telar de espectros',
  'baculo-cristal-Marea':'Catedral de hielo', 'martillo-onice-Marea':'Corazón del coloso',
  'guadana-obsidiana-Corona':'Reina de ceniza'
};

export function commission(f: Family, c: Core, rune: number): Weapon & { design: Design } {
  const r = RUNES[rune];
  const price = f.cost + c.cost;
  return {
    id:designId(f,c), design:{family:f,core:c,rune}, form:f.form,
    name:named[[f.id,c.id,r.name].join('-')] ?? f.title + ' ' + c.suffix,
    desc:c.trigger + ', ' + r.effect + '. Recarga de 6 s.',
    price, tier: 1 + price / 5500, dmg:f.dmg + (c.cost-300)/6500, speed:f.speed, reach:f.reach,
    // The stage camera uses length in katana units, while the effects use the exact tip.
    len: f.form === 'dual' ? 1.65 : Math.min(2, (f.tip + (f.form === 'broad' ? .27 : .1)) / .72), steel:c.steel, glow:c.glow, daze:f.form === 'staff' ? 1.32 : undefined,
    fx:{ glow:c.glow, hot:0xfff4dd, cool:c.steel, gravity:4, halo:1.36, trail:1.68,
      sparks:[c.glow,c.trim,0xfff9ee], extra:c.extra }
  };
}

// Only the new inscription is charged when the underlying weapon already exists.
export function quoteDesign({family:f,core:c,rune}: Design, owned: boolean, known: boolean) {
  const r = RUNES[rune];
  const parts: Recipe = owned ? {} : {hierro:f.iron,...c.parts};
  if (!known || !owned) for (const [key,n] of Object.entries(r.parts)) {
    const id = key as keyof Recipe;
    parts[id] = (parts[id] ?? 0) + n;
  }
  return { parts, cost: (owned ? 0 : f.cost + c.cost) + (known && owned ? 0 : r.cost),
    level: owned && known ? 0 : Math.max(f.level,c.level,r.level) };
}
