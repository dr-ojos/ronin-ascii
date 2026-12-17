// Who you play. The ronin fights with blades and starts with the sword dance; the sōhei, a warrior monk,
// fights with a staff whose blows daze, takes more punishment, walks a little slower and starts with the
// temple bell. Two swordsmen come from across the sea: the xiákè, a wandering Chinese swordsman (jian, quick
// and light on his feet, flying swords), and the hwarang, a Korean flower knight (ring-pommel sword, steady,
// a storm of petals). Chosen on the title screen (class-select.ts) and saved in the browser. Each class keeps
// its own look (look.ts), wields only its own weapons (weapons.ts) and starts each run with its own gear.
import { state } from './state';
import type { TechniqueId } from './techniques';
import type { WeaponForm } from './types';

export type ClassId = 'ronin' | 'sohei' | 'xia' | 'hwarang' | 'lumen' | 'jinwoo' | 'igris';
export interface CharacterClass {
  id: ClassId;
  name: string;
  kanji: string;
  /** one line on the title screen */
  desc: string;
  /** what the smith calls you */
  address: string;
  /** the "random look" line in the look menu (custom.ts) */
  wanderer: string;
  /** life at the start of a run, share of damage shrugged off (0..1), running speed multiplier,
   *  dodge cooldown multiplier (<1 = dodges more often) */
  hp: number; guard: number; run: number; dash?: number;
  /** the weapon forms it can wield, the weapon and the two techniques it starts with (O and P); `own`: only the
   *  weapons forged for it (Weapon.cls), not every weapon of those forms */
  forms: readonly WeaponForm[];
  own?: boolean;
  /** signature character that keeps its own detailed outfit and cannot change armor (only weapons) */
  fixedArmor?: boolean;
  /** display name of the fixed signature outfit shown in HUD & menus */
  garbName?: string;
  weapon: string;
  spareWeapon?: string;
  technique: TechniqueId;
  technique2: TechniqueId;
}

const bladeForms: readonly WeaponForm[] = ['katana', 'spear', 'broad', 'dual', 'odachi', 'rapier', 'cleaver'];

export const CLASSES: Record<ClassId, CharacterClass> = {
  lumen: {
    id: 'lumen', name: 'Lumen', kanji: 'L', address: 'Lumen', wanderer: 'un guardián del bosque',
    desc: 'Explorador élfico · Combina espada y daga con esquivas veloces y ráfagas de viento.',
    hp: 116, guard: 0.12, run: 1.17, dash: 0.65, fixedArmor: true, garbName: 'Manto de Jade',
    forms: bladeForms, weapon: 'aurora-lumen', technique: 'viento', technique2: 'feijian'
  },
  jinwoo: {
    id: 'jinwoo', name: 'Jin', kanji: 'J', address: 'Jin', wanderer: 'un cazador del umbral',
    desc: 'Cazador del umbral · Bola de Fuego (Ñ) · Recluta hasta seis sombras con Masa e invócalas con R.',
    hp: 132, guard: 0.19, run: 1.13, dash: 0.72, fixedArmor: true, garbName: 'Coraza del Umbral',
    forms: bladeForms, weapon: 'eclipse-jinwoo', technique: 'espectros', technique2: 'iai'
  },
  igris: {
    id: 'igris', name: 'Igris', kanji: 'I', address: 'Igris', wanderer: 'un caballero de la guardia escarlata',
    desc: 'Caballero escarlata · Resiste en primera línea y rompe el cerco con su espadón y oleadas de fuego.',
    hp: 168, guard: 0.28, run: 0.94, dash: 1.08, fixedArmor: true, garbName: 'Coraza del Juramento',
    forms: bladeForms, weapon: 'juramento-igris', technique: 'fuego', technique2: 'tierra'
  },
  ronin: {
    id: 'ronin', name: 'Ronin', kanji: 'R', address: 'ronin', wanderer: 'un ronin cualquiera de los caminos',
    desc: 'samurái sin señor · katanas, lanzas y espadas',
    hp: 110, guard: 0.06, run: 1,
    forms: bladeForms, weapon: 'katana', technique: 'tajos', technique2: 'iai'
  },
  sohei: {
    id: 'sohei', name: 'Sōhei', kanji: 'S', address: 'monje', wanderer: 'un monje cualquiera de las montañas',
    desc: 'monje guerrero · más vida y aguante, algo más lento · su bastón aturde',
    hp: 130, guard: 0.1, run: 0.93,
    forms: ['staff'], weapon: 'bo', technique: 'campana', technique2: 'rueda'
  },
  xia: {
    id: 'xia', name: 'Xiákè', kanji: 'X', address: 'viajero', wanderer: 'un espadachín errante de los ríos y los lagos',
    desc: 'espadachín errante chino · rápido y esquivo, pero frágil · jian, dao y guandao',
    hp: 90, guard: 0, run: 1.1, dash: 0.8,
    forms: ['katana', 'dual', 'spear'], own: true, weapon: 'jian', technique: 'feijian', technique2: 'palma'
  },
  hwarang: {
    id: 'hwarang', name: 'Hwarang', kanji: 'H', address: 'caballero', wanderer: 'un caballero flor cualquiera de Silla',
    desc: 'caballero flor coreano · equilibrado y firme · espada de anilla, woldo y espadas gemelas',
    hp: 110, guard: 0.05, run: 1.02, dash: 0.92,
    forms: ['katana', 'dual', 'spear'], own: true, weapon: 'hwandu', technique: 'petalos', technique2: 'flechas'
  },
};
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

export const CLASS_KEY = 'ronin-ascii.class';
export function loadClass() {
  try {
    const saved = localStorage.getItem(CLASS_KEY);
    // Retired classes keep their own vault and XP untouched.
    if (saved === 'monarca') state.cls = 'jinwoo';
    else if (saved && Object.hasOwn(CLASSES, saved)) state.cls = saved as ClassId;
  } catch { /* no storage */ }
}
loadClass();

export const cls = () => CLASSES[state.cls];
export const hasFixedArmor = () => !!cls().fixedArmor;
/** a weapon forged for one class (Weapon.cls) is only its own; Dawn designs, boss relics and all ronin weapons can be wielded by any class; the rest go to the classes wielding their form */
export const canWield = (w: { design?: unknown; form?: WeaponForm; cls?: ClassId; bossDrop?: boolean }) =>
  w.design || w.bossDrop ? true
    : w.cls ? w.cls === state.cls
    : CLASSES.ronin.forms.includes(w.form ?? 'katana') || (!cls().own && cls().forms.includes(w.form ?? 'katana'));
/** only changes the stored choice: class-select.ts re-dresses and re-arms the avatar */
export function storeClass(id: ClassId) {
  state.cls = id;
  try { localStorage.setItem(CLASS_KEY, id); } catch { /* ignore */ }
}
