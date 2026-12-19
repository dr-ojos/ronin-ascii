// Armour sold in Masa's shop (shop.ts): more life, less damage taken, and a gift of its own. One worn at a time;
// bought with mon and, like the blades, kept from run to run (vault.ts). upgrades.ts folds these numbers into the
// helpers the rest of the game already reads (hurtMult, dashCdMult, runMult).
import { travelerRoutes } from './traveler-routes';
import { player, state } from './state';
import { readVault, saveVault } from './vault';
import { shidenPlate } from './shiden-relics';
import { eclipseArmor, thunderArmor } from './wetzermon-relics';
import { xiaSuits } from './xia-gear';
import { CAPES } from './jin-gear';
import { hasFixedArmor, type ClassId } from './classes';

export type AuraKind = 'foxfire' | 'wind' | 'fire' | 'whitefire' | 'lightning' | 'blackfire' | 'gold' | 'neon' | 'cyberneon';
export type RobeTheme = 'fire' | 'whitefire' | 'blackfire' | 'neon';

export interface RobeSpec {
  linen: number;
  mantle: number;
  sash: number;
  theme?: RobeTheme;
  accent?: number;
  glowCore?: number;
  glowHalo?: number;
  secondaryGlow?: number;
  aura?: AuraKind;
}

/** what the three heroes (Lumen, Jin, Igris) wear over their own body (hero-armor.ts fits it to them) */
export interface HeroGear {
  aura?: 'fuego' | 'rayo' | 'verde' | 'azul';
  /** Lumen's arm armour: pauldron and bracer on the left arm only, or on both */
  arm?: 'left' | 'both';
  /** forearm pieces: laced archer bracer, knight's gauntlet, or a neon-edged tactical glove */
  arms?: 'bracer' | 'gauntlet' | 'neon';
  chest?: 'leaf' | 'harness' | 'bark' | 'crystal' | 'vest' | 'tactical' | 'guild' | 'monarch' | 'plate' | 'dragon' | 'sun' | 'infernal';
  pauldrons?: 'tactical' | 'shadow' | 'knight' | 'tower' | 'horned' | 'wing';
  boots?: 'ranger' | 'leaf' | 'crystal' | 'neon' | 'sabaton';
  /** carried on the back */
  shield?: 'round' | 'leaf' | 'crystal' | 'tower' | 'sun';
  collar?: boolean; belt?: boolean;
  /** surface of the pieces: drawn into their textures */
  surface: 'leather' | 'leaf' | 'bark' | 'crystal' | 'hex' | 'quilt' | 'pinstripe' | 'circuit' | 'steel' | 'scale' | 'gilded' | 'obsidian';
  /** the pieces' colour, their trim, the metal fittings, and the light of their edges and engravings */
  base: number; trim: number; metal: number; glow: number;
  /** how hard the edges glow (1 = a neon line) */
  shine: number;
  /** recolours the hero's own body: Jin's or Igris's plate */
  dye?: { cloth: number; shade: number; pattern: number; neon: number; neonAmt: number };
}

export interface Armor {
  id: string; name: string; desc: string; price: number; tier: number;
  /** exclusive relic dropped by defeating a major boss (not sold by Masa) */
  bossDrop?: boolean;
  traveler?: string;
  fullSuit?: 'shiden' | 'wetzermon' | 'wetzermonOscuro';
  /** optional class restriction for Masa's shop (e.g. special tunics for Sōhei, Xiákè & Hwarang) */
  classes?: readonly ClassId[];
  /** extra max life, share of damage it stops (0..1) */
  hp: number; guard: number;
  /** dodge cooldown and running speed multipliers, life regained per second even while fighting */
  dash?: number; run?: number; regen?: number;
  robe?: RobeSpec;
  /** how it looks on you (outfit.ts): lacquered plates (lame), the silk lacing that binds them (lace), the metal
   *  fittings, size of the shoulder guards, helmet and its crest, shin guards, aura, how much it glows,
   *  and optional glowing neon edge colour (TRON-style dark plates with luminous circuit borders) */
  /** pieces for Lumen, Jin or Igris (hero-armor.ts) */
  hero?: HeroGear;
  look?: { lame: number; lace: number; metal: number; sode: number; helmet?: 'jingasa' | 'crescent' | 'kuwagata' | 'sun'; shins?: boolean; aura?: AuraKind; elemFx?: 'fire' | 'lightning' | 'blackfire'; glow?: number; neon?: number };
}
export const ARMORS: Armor[] = [
  { id: 'kimono',   name: 'Kimono de viaje',        desc: 'tela y polvo del camino',                     price: 0, tier: 0,    hp: 0,   guard: 0 },
  ...xiaSuits,
  { id: 'ashigaru', name: 'Dō de ashigaru',         desc: 'peto de cuero y bambú',                       price: 1000, tier: 1,  hp: 25,  guard: 0.1,
    look: { lame: 0x2b2724, lace: 0x3a5cb0, metal: 0xc09a5c, sode: 0.7, helmet: 'jingasa' } },
  { id: 'hayate', name: 'Armadura de Hayate', desc: 'peto ligero de explorador: corres más rápido', price: 1600, tier: 1.2, hp: 20, guard: 0.08, run: 1.12,
    look: { lame: 0x385e38, lace: 0xb6c47e, metal: 0xc3a564, sode: 0.62, helmet: 'jingasa' } },
  { id: 'monje', name: 'Túnica del monje errante', desc: 'hábito de lino con manto ocre: permite esquivar y recupera vida poco a poco', price: 2500, tier: 1.25,
    hp: 18, guard: 0.05, dash: 0.82, regen: 0.45, robe: { linen: 0xb0743a, mantle: 0x7e3222, sash: 0x3d2a24 } },
  { id: 'kitsune',  name: 'Armadura del zorro',     desc: 'ligera: esquivas mucho más a menudo',         price: 3000, tier: 1.5, hp: 30,  guard: 0.12, dash: 0.7, run: 1.05,
    look: { lame: 0xf2eee6, lace: 0xe0202e, metal: 0xd0d6e0, sode: 1, aura: 'foxfire' } },
  { id: 'garza', name: 'Armadura de la Garza', desc: 'placas claras y ligeras para correr y esquivar', price: 3700, tier: 1.75, hp: 40, guard: 0.15, dash: 0.82, run: 1.09,
    look: { lame: 0xc3d8de, lace: 0x27778c, metal: 0xe4f3ff, sode: 0.9, helmet: 'crescent', shins: true } },
  { id: 'lacado',   name: 'Dō lacado',              desc: 'placas lacadas cosidas con seda',             price: 4400, tier: 2, hp: 50,  guard: 0.2,
    look: { lame: 0x17151c, lace: 0xc81e26, metal: 0xe8b640, sode: 1.3, helmet: 'crescent', shins: true } },
  { id: 'guardian', name: 'Dō del Guardián', desc: 'placas reforzadas que apenas frenan al correr', price: 6200, tier: 2.3, hp: 65, guard: 0.26, run: 0.98,
    look: { lame: 0x284f49, lace: 0xed9149, metal: 0xdcb879, sode: 1.5, helmet: 'kuwagata', shins: true } },
  { id: 'oyoroi',   name: 'O-yoroi del general',    desc: 'casi nada la atraviesa, pero pesa',           price: 8400, tier: 2.7, hp: 85,  guard: 0.32, run: 0.94,
    look: { lame: 0x1a2342, lace: 0x2f78f0, metal: 0xf2c445, sode: 1.8, helmet: 'kuwagata', shins: true, glow: 0.1 } },
  { id: 'tsukuyomi', name: 'Armadura de Tsukuyomi', desc: 'lacado lunar: recuperas vida sin perder agilidad', price: 10800, tier: 2.8, hp: 75, guard: 0.26, dash: 0.74, regen: 0.8,
    look: { lame: 0x362953, lace: 0x9584e5, metal: 0xbecbfa, sode: 1.35, helmet: 'crescent', shins: true, glow: 0.16 } },
  { id: 'neon', name: 'Coraza de Neón Blanco', desc: 'obsidiana oscura surcada por circuitos de luz blanca: veloz y precisa', price: 12400, tier: 2.9, hp: 90, guard: 0.3, dash: 0.72, run: 1.12, regen: 0.6,
    look: { lame: 0x07080d, lace: 0xeef6ff, metal: 0xffffff, sode: 1.45, helmet: 'crescent', shins: true, aura: 'neon', glow: 0.04, neon: 0xffffff } },
  { id: 'kagutsuchi', name: 'Armadura de Kagutsuchi', desc: 'coraza de fuego forjada en magma sagrado: arde en combate y regenera tu vitalidad', price: 13200, tier: 2.92, hp: 95, guard: 0.34, run: 1.06, regen: 1.1,
    look: { lame: 0x280907, lace: 0xff5a18, metal: 0xffc842, sode: 1.65, helmet: 'sun', shins: true, elemFx: 'fire', glow: 0.22 } },
  { id: 'raijin', name: 'Armadura de Raijin', desc: 'coraza blanca de acero tormentoso de la que brotan relámpagos: veloz como el rayo', price: 13600, tier: 2.95, hp: 88, guard: 0.31, dash: 0.66, run: 1.16,
    look: { lame: 0xeaf2fa, lace: 0x4ca8ff, metal: 0xffffff, sode: 1.5, helmet: 'kuwagata', shins: true, aura: 'lightning', elemFx: 'lightning', glow: 0.08 } },
  { id: 'fuego-negro', name: 'Armadura del Fuego Negro', desc: 'llamas abisales perfiladas con finos contornos de neón blanco: letal, ágil y voraz', price: 15200, tier: 3, hp: 105, guard: 0.36, dash: 0.72, run: 1.1, regen: 1.0,
    look: { lame: 0x040407, lace: 0xf4f8ff, metal: 0xffffff, sode: 1.65, helmet: 'crescent', shins: true, elemFx: 'blackfire', glow: 0.04, neon: 0xffffff } },
  { id: 'hachiman', name: 'Armadura de Hachiman',   desc: 'bendecida: cierra tus heridas incluso en combate', price: 14000, tier: 3, hp: 100, guard: 0.35, regen: 1.5,
    look: { lame: 0xd8a21e, lace: 0xd81a22, metal: 0xffe08a, sode: 1.8, helmet: 'sun', shins: true, aura: 'gold', glow: 0.3 } },
  { id: 'kurogane', name: 'Gran coraza Kurogane', desc: 'hierro oscuro: la mayor protección, a cambio de movilidad', price: 16800, tier: 3, hp: 120, guard: 0.42, dash: 1.18, run: 0.88,
    look: { lame: 0x22273b, lace: 0xc23d3a, metal: 0xc8af83, sode: 2, helmet: 'kuwagata', shins: true, glow: 0.09 } },
  // ---- special elemental & neon tunics for Sōhei, Xiákè and Hwarang (each class wears its own silhouette)
  { id: 'tunica-fuego', name: 'Túnica de Fuego', desc: 'seda carmesí tejida con brasas vivas: arde en combate, ágil y regenera tu vitalidad', price: 11800, tier: 2.88,
    classes: ['sohei', 'xia', 'hwarang'], hp: 82, guard: 0.28, dash: 0.72, run: 1.10, regen: 1.1,
    robe: { linen: 0x3b0b06, mantle: 0xb8220c, sash: 0x240705, theme: 'fire', accent: 0xff7a1c, glowCore: 0xfff0b8, glowHalo: 0xff5210, aura: 'fire' } },
  { id: 'tunica-neon', name: 'Túnica de Neón', desc: 'seda de obsidiana surcada por circuitos de neón cian y magenta: velocidad fulgurante', price: 12600, tier: 2.9,
    classes: ['sohei', 'xia', 'hwarang'], hp: 86, guard: 0.29, dash: 0.64, run: 1.16, regen: 0.75,
    robe: { linen: 0x080c18, mantle: 0x101830, sash: 0x050812, theme: 'neon', accent: 0x38f2ff, glowCore: 0xe8ffff, glowHalo: 0x00e5ff, secondaryGlow: 0xff38c8, aura: 'cyberneon' } },
  { id: 'tunica-fuego-blanco', name: 'Túnica de Fuego Blanco', desc: 'telas celestiales envueltas en llamas blancas incandescentes: pureza radiante y sanación continua', price: 13400, tier: 2.94,
    classes: ['sohei', 'xia', 'hwarang'], hp: 92, guard: 0.31, dash: 0.68, run: 1.12, regen: 1.35,
    robe: { linen: 0xeaf2fa, mantle: 0xffffff, sash: 0xc2d6ec, theme: 'whitefire', accent: 0xffffff, glowCore: 0xffffff, glowHalo: 0x9edbff, aura: 'whitefire' } },
  { id: 'tunica-fuego-negro', name: 'Túnica de Fuego Negro', desc: 'seda de llama abisal perfilada con finos contornos de neón blanco: sigilosa, veloz e implacable', price: 14600, tier: 3,
    classes: ['sohei', 'xia', 'hwarang'], hp: 98, guard: 0.33, dash: 0.66, run: 1.14, regen: 1.05,
    robe: { linen: 0x050509, mantle: 0x090a12, sash: 0x030306, theme: 'blackfire', accent: 0xffffff, glowCore: 0xffffff, glowHalo: 0xcce8ff, aura: 'blackfire' } },
  // ---- the heroes' own armours (hero-armor.ts fits each piece to their body), one line of five for each
  // Lumen: armour on one arm only, new breastplates, better boots and a shield slung on the back
  { id: 'lumen-brazal', name: 'Brazal de Ramaje', desc: 'hombrera y brazal de cuero y bronce en el brazo izquierdo: ligero, para esquivar sin estorbo', price: 1800, tier: 1.15,
    classes: ['lumen'], hp: 18, guard: 0.07, dash: 0.88,
    hero: { arm: 'left', arms: 'bracer', surface: 'leather', base: 0x5c3a22, trim: 0x86b63c, metal: 0xc9a052, glow: 0xb8f060, shine: 0.25 } },
  { id: 'lumen-peto-hojas', name: 'Peto de Hojas de Plata', desc: 'peto de escamas en forma de hoja, forjadas en plata élfica, y su brazal', price: 3900, tier: 1.6,
    classes: ['lumen'], hp: 38, guard: 0.15, dash: 0.82,
    hero: { arm: 'left', arms: 'bracer', chest: 'leaf', surface: 'leaf', base: 0xb7c5c4, trim: 0x2f7a46, metal: 0xe6eef0, glow: 0x9cf06a, shine: 0.5 } },
  { id: 'lumen-zancadas', name: 'Zancadas del Bosque Alto', desc: 'botas altas de grebas aladas y un arnés de cuero: corres como el viento entre los árboles', price: 6200, tier: 2.1,
    classes: ['lumen'], hp: 52, guard: 0.19, dash: 0.76, run: 1.13,
    hero: { arm: 'left', arms: 'bracer', chest: 'harness', boots: 'leaf', surface: 'leather', base: 0x3d5a2b, trim: 0xd7f169, metal: 0xc48c46, glow: 0xd7f169, shine: 0.6 } },
  { id: 'lumen-egida', name: 'Égida del Roble Antiguo', desc: 'coraza tallada en corteza de roble, botas de guardabosques y un escudo redondo a la espalda: aguanta y sana', price: 9400, tier: 2.6,
    classes: ['lumen'], hp: 82, guard: 0.3, run: 0.99, regen: 0.6,
    hero: { arm: 'left', arms: 'bracer', chest: 'bark', boots: 'ranger', shield: 'round', surface: 'bark', base: 0x4d3420, trim: 0x8cc44c, metal: 0xd6a84c, glow: 0x9dff6a, shine: 0.8 } },
  { id: 'lumen-aurora', name: 'Armadura Aurora Élfica', desc: 'jade blanco y oro con vetas de luz: peto de cristal, botas aladas y escudo-hoja a la espalda', price: 14200, tier: 3,
    classes: ['lumen'], hp: 106, guard: 0.35, dash: 0.66, run: 1.14, regen: 1.0,
    hero: { arm: 'left', arms: 'bracer', chest: 'crystal', boots: 'crystal', shield: 'leaf', surface: 'crystal', base: 0xe6efe4, trim: 0x2fd59a, metal: 0xf2db8e, glow: 0x6dffc4, shine: 1.6 } },
  // Jin keeps his original item IDs and temper ranks.
  { id: 'jin-medianoche', name: 'Placas de Medianoche', desc: 'placas negras de filo cian, peto grabado y cinturón de acero bruñido', price: 2200, tier: 1.2,
    classes: ['jinwoo'], hp: 22, guard: 0.08, dash: 0.88,
    hero: { chest: 'plate', belt: true, surface: 'steel', base: 0x111721, trim: 0x1c2333, metal: 0x9aa6b8, glow: 0x2ef6ff, shine: 1.2,
      dye: { cloth: 0x05070d, shade: 0x2a2c38, pattern: 0, neon: 0x2ef6ff, neonAmt: 1.1 } } },
  { id: 'jin-tactico', name: 'Coraza de la Tormenta', desc: 'acero grafito con grabados hexagonales y guanteletes de neón cian. Un aura eléctrica recorre las placas', price: 4800, tier: 1.8,
    classes: ['jinwoo'], hp: 42, guard: 0.16, run: 1.08, dash: 0.84,
    hero: { aura: 'rayo', chest: 'tactical', arms: 'neon', belt: true, surface: 'hex', base: 0x24272d, trim: 0x3a3f48, metal: 0xb4bcc6, glow: 0x2ef6ff, shine: 1.4,
      dye: { cloth: 0x1c1f25, shade: 0x5a5e66, pattern: 1, neon: 0x2ef6ff, neonAmt: 1.3 } } },
  { id: 'jin-escarcha', name: 'Escarcha del Abismo', desc: 'escamas de acero azul noche y grebas de neón cian. Su aura de fuego azul regenera vida', price: 7600, tier: 2.3,
    classes: ['jinwoo'], hp: 58, guard: 0.21, dash: 0.76, regen: 0.45,
    hero: { aura: 'azul', chest: 'dragon', pauldrons: 'knight', boots: 'neon', surface: 'scale', base: 0x0c1623, trim: 0x253e58, metal: 0x537185, glow: 0x38f4ff, shine: 1.5,
      dye: { cloth: 0x102038, shade: 0x374462, pattern: 2, neon: 0x38f4ff, neonAmt: 1.5 } } },
  { id: 'jin-gremio', name: 'Guardia de la Brasa', desc: 'peto de hierro negro y hombreras de bordes cian. Un aura de fuego envuelve al portador', price: 10400, tier: 2.7,
    classes: ['jinwoo'], hp: 78, guard: 0.27, run: 1.06, dash: 0.8,
    hero: { aura: 'fuego', chest: 'infernal', pauldrons: 'tactical', arms: 'neon', surface: 'obsidian', base: 0x1b1116, trim: 0x513035, metal: 0x795255, glow: 0x2ef6ff, shine: 1.6,
      dye: { cloth: 0x25181e, shade: 0x4a3541, pattern: 3, neon: 0x2ef6ff, neonAmt: 1.4 } } },
  { id: 'jin-monarca', name: 'Trono de Sombras', desc: 'obsidiana con filigrana de neón cian y hombreras aladas. Un aura de fuego verde emerge de las sombras', price: 14600, tier: 3,
    classes: ['jinwoo'], hp: 100, guard: 0.33, dash: 0.64, run: 1.15, regen: 0.9,
    hero: { aura: 'verde', chest: 'monarch', pauldrons: 'shadow', arms: 'neon', boots: 'neon', belt: true, surface: 'circuit', base: 0x140b26, trim: 0x243249, metal: 0x536678, glow: 0x30f8ff, shine: 2.1,
      dye: { cloth: 0x11141c, shade: 0x303d4a, pattern: 4, neon: 0x30f8ff, neonAmt: 2 } } },
  // Igris: knight's plate by its kind, the plate itself re-forged in each one's colours
  { id: 'igris-centinela', name: 'Coraza del Centinela', desc: 'acero bruñido con ribetes carmesí y hombreras de caballero', price: 2600, tier: 1.3,
    classes: ['igris'], hp: 36, guard: 0.13,
    hero: { pauldrons: 'knight', arms: 'gauntlet', surface: 'steel', base: 0x8d949e, trim: 0xa8182a, metal: 0xd8dee6, glow: 0xff5a3a, shine: 0.15,
      dye: { cloth: 0x9aa2ac, shade: 0xb8bec8, pattern: 0, neon: 0xff5a3a, neonAmt: 0 } } },
  { id: 'igris-bastion', name: 'Placas del Bastión', desc: 'hierro negro y oro, hombreras como murallas y un pavés a la espalda: casi nada la atraviesa, pero pesa', price: 6400, tier: 2.2,
    classes: ['igris'], hp: 76, guard: 0.31, run: 0.94, dash: 1.08,
    hero: { pauldrons: 'tower', chest: 'plate', arms: 'gauntlet', shield: 'tower', belt: true, surface: 'steel', base: 0x2a2d35, trim: 0xd9a43a, metal: 0xf0c45a, glow: 0xffc860, shine: 0.25,
      dye: { cloth: 0x30333c, shade: 0x6a6670, pattern: 0, neon: 0xffc860, neonAmt: 0 } } },
  { id: 'igris-dragon', name: 'Armadura del Dragón Carmesí', desc: 'escamas rojinegras, hombreras con cuernos y escarpes de dragón; brasas laten entre las placas', price: 9800, tier: 2.7,
    classes: ['igris'], hp: 94, guard: 0.33, regen: 0.6,
    hero: { pauldrons: 'horned', chest: 'dragon', arms: 'gauntlet', boots: 'sabaton', surface: 'scale', base: 0x3a080e, trim: 0x110608, metal: 0xd8a24a, glow: 0xff4a18, shine: 1.2,
      dye: { cloth: 0x5c0a14, shade: 0x6a2a2a, pattern: 1, neon: 0xff4a18, neonAmt: 0.9 } } },
  { id: 'igris-solar', name: 'Armadura del Paladín Solar', desc: 'placas blancas con filigrana de oro, sol en el pecho, hombreras aladas y escudo solar: cierra tus heridas', price: 12400, tier: 2.9,
    classes: ['igris'], hp: 106, guard: 0.34, regen: 1.15,
    hero: { pauldrons: 'wing', chest: 'sun', arms: 'gauntlet', boots: 'sabaton', shield: 'sun', surface: 'gilded', base: 0xe8e3d6, trim: 0xd4a23a, metal: 0xffe08a, glow: 0xfff0b0, shine: 1.0,
      dye: { cloth: 0xe6e0d2, shade: 0xd8c8a8, pattern: 2, neon: 0xffe6a0, neonAmt: 0.5 } } },
  { id: 'igris-infernal', name: 'Placas del Juramento Infernal', desc: 'obsidiana partida por grietas de magma, cuernos y pavés: la mayor protección de Igris', price: 15800, tier: 3,
    classes: ['igris'], hp: 132, guard: 0.42, run: 0.96, regen: 0.9,
    hero: { pauldrons: 'horned', chest: 'infernal', arms: 'gauntlet', boots: 'sabaton', shield: 'tower', belt: true, surface: 'obsidian', base: 0x0c0a0e, trim: 0x2a1410, metal: 0xff9a3a, glow: 0xff5a12, shine: 2.0,
      dye: { cloth: 0x121014, shade: 0x2a2224, pattern: 3, neon: 0xff5a12, neonAmt: 1.8 } } },
  // ---- boss-exclusive relics (dropped by major bosses in loot.ts, not sold by Masa)
  thunderArmor, eclipseArmor, shidenPlate,
  { id: 'coraza-sepulcral', name: 'Coraza del Oni Sepulcral', desc: 'reliquia del oni sepulcral: placas forjadas en ceniza que cierran heridas en combate', bossDrop: true, price: 0, tier: 2.4, hp: 70, guard: 0.28, regen: 0.6,
    look: { lame: 0x3b1a14, lace: 0xd96a38, metal: 0xffb353, sode: 1.65, helmet: 'kuwagata', shins: true, glow: 0.16 } },
  { id: 'manto-tengu', name: 'Armadura de los Cinco Vientos', desc: 'reliquia del gran tengu: ligera como el vendaval, corres y esquivas como el viento', bossDrop: true, price: 0, tier: 2.65, hp: 65, guard: 0.24, dash: 0.64, run: 1.18,
    look: { lame: 0x163c35, lace: 0x62d4b4, metal: 0xc8ffde, sode: 1.15, helmet: 'crescent', shins: true, aura: 'wind', glow: 0.18 } },
  { id: 'yoroi-shuten', name: 'O-yoroi del Rey Oni', desc: 'reliquia de Shuten: coraza infernal de gran resistencia que regenera vida sin cesar', bossDrop: true, price: 0, tier: 3, hp: 135, guard: 0.44, regen: 1.2, run: 0.96,
    look: { lame: 0x4c0c0e, lace: 0xff3b24, metal: 0xffe066, sode: 2, helmet: 'sun', shins: true, aura: 'gold', glow: 0.28 } },
  { id: 'coraza-escarcha', name: 'Coraza de Escarcha Eterna', desc: 'reliquia de Yuki: placas de hielo luminoso, ágil y fría como la ventisca', bossDrop: true, price: 0, tier: 2.85, hp: 85, guard: 0.32, dash: 0.7, run: 1.1, regen: 0.9,
    look: { lame: 0x12263a, lace: 0x9ce8ff, metal: 0xe6f8ff, sode: 1.35, helmet: 'crescent', shins: true, aura: 'neon', glow: 0.12, neon: 0x7fe6ff } },
  { id: 'coraza-tambor', name: 'Coraza del Tambor Carmesí', desc: 'reliquia del Oni del Tambor: placas doradas y carmesíes que templan el pulso en batalla', bossDrop: true, price: 0, tier: 2.9, hp: 110, guard: 0.36, regen: 0.85, run: 1.02,
    look: { lame: 0x4a1420, lace: 0xd9a036, metal: 0xffd26a, sode: 1.85, helmet: 'sun', shins: true, aura: 'gold', glow: 0.22 } }
];
ARMORS.push(...travelerRoutes.map(r => r.stock.armor));
const byId = new Map(ARMORS.map(a => [a.id, a]));
export const armorById = (id: string) => byId.get(id);
/** the heroes keep their own body and wear only the armours made for them (their own garb is the 'kimono');
 *  every other class wears any armour but the heroes' */
export const canWear = (a: Armor) => a.id === 'kimono' || !!a.fullSuit || !!a.traveler || (a.hero || a.id.startsWith('xia-') ? !!a.classes?.includes(state.cls) : !hasFixedArmor());
export const armorsForSale = () => ARMORS.filter(a => !a.bossDrop && !a.traveler && canWear(a) && (!a.classes || a.classes.includes(state.cls))
  && !(hasFixedArmor() && a.id === 'kimono'));
export const armor = () => byId.get(state.armor) || ARMORS[0];
export const ownsArmor = (id: string) => state.ownedArmor.includes(id);

// ------------------------------------------------------------ tempering at Masa's forge (+0..+10)
export const MAX_ARMOR_LEVEL = 10;
export const armorLevel = (id: string) => Math.min(MAX_ARMOR_LEVEL, Math.max(0, state.armorLevels[id] || 0));
/** the armour's numbers with its temper: more life, a little more guard and regeneration */
export const armorHp = (a: Armor, lv = armorLevel(a.id)) => Math.round(a.hp * (1 + 0.12 * lv));
/** tempering stops at 60 %; an armour already born above that keeps its own guard */
const MAX_TEMPERED_GUARD = 0.6;
export const armorGuardOf = (a: Armor, lv = armorLevel(a.id)) => a.hp ? Math.min(Math.max(MAX_TEMPERED_GUARD, a.guard), a.guard + 0.015 * lv) : a.guard;
/** every armour heals this many times its listed regen, in combat too */
const ARMOR_REGEN_BOOST = 3;
export const armorRegen = (a: Armor, lv = armorLevel(a.id)) => a.regen ? Math.round(a.regen * ARMOR_REGEN_BOOST * (1 + 0.1 * lv) * 100) / 100 : 0;
export const armorDisplayName = (a: Armor) => { const lv = armorLevel(a.id); return lv ? `${a.name} +${lv}` : a.name; };
export const armorUpgradeCost = (a: Armor) => Math.round((300 + a.price * 0.18) * (1 + armorLevel(a.id) * 0.6) / 50) * 50;
export function armorNextBonusText(a: Armor) {
  const lv = armorLevel(a.id);
  if (lv >= MAX_ARMOR_LEVEL) return 'temple máximo alcanzado';
  const bits = [`vida +${armorHp(a, lv + 1)}`, `defensa ${Math.round(armorGuardOf(a, lv + 1) * 100)}%`];
  if (a.regen) bits.push(`+${armorRegen(a, lv + 1)} vida/s`);
  return `al +${lv + 1}: ${bits.join(' · ')}`;
}
/** temper an owned armour one level for mon; the life it adds shows at once when you wear it */
export function temperArmor(a: Armor): 'ok' | 'poor' | 'max' | 'none' {
  if (!ownsArmor(a.id) || !a.hp) return 'none';
  const lv = armorLevel(a.id);
  if (lv >= MAX_ARMOR_LEVEL) return 'max';
  const cost = armorUpgradeCost(a);
  if (state.mon < cost) return 'poor';
  state.mon -= cost;
  const before = armorHp(a);
  state.armorLevels[a.id] = lv + 1;
  if (state.armor === a.id) {
    const d = armorHp(a) - before;
    player.maxHp += d; player.hp = Math.min(player.maxHp, player.hp + d);
  }
  saveVault();
  return 'ok';
}

export const armorGuard = () => 1 - armorGuardOf(armor());
export const armorDash = () => armor().dash ?? 1;
export const armorRun = () => armor().run ?? 1;

export function armorStats(a: Armor) {
  const bits = [`vida +${armorHp(a)}`, `daño recibido -${Math.round(armorGuardOf(a) * 100)} %`];
  if (a.dash) bits.push(a.dash < 1 ? 'esquiva más frecuente' : 'esquiva menos frecuente');
  if (a.run) bits.push(a.run > 1 ? 'carrera más rápida' : 'carrera más lenta');
  if (a.regen) bits.push(`+${armorRegen(a)} vida/s`);
  return a.hp ? bits.join(' · ') : 'sin protección';
}
export function wearArmor(id: string, justBought = false) {
  const next = byId.get(id);
  if (!next || !canWear(next)) return;
  if (!ownsArmor(id) || state.armor === id) return;
  const before = armorHp(armor());
  const healthRatio = player.hp / player.maxHp;
  state.armor = id;
  const d = armorHp(armor()) - before;
  player.maxHp += d;
  // Swapping armour keeps the same health percentage so repeated changes cannot heal the player.
  player.hp = justBought
    ? Math.max(1, Math.min(player.maxHp, player.hp + Math.max(0, d)))
    : healthRatio * player.maxHp;
}
export function buyArmor(a: Armor): 'ok' | 'poor' | 'owned' | 'locked' {
  if (a.traveler) return 'locked';
  if (!canWear(a)) return 'owned';
  if (ownsArmor(a.id)) return 'owned';
  if (state.mon < a.price) return 'poor';
  state.mon -= a.price; state.ownedArmor.push(a.id); wearArmor(a.id, true);
  return 'ok';
}
/** award a special armor (e.g. from defeating a major boss) and persist it to the vault */
export function grantArmor(id: string, autoEquip = true): Armor | null {
  const a = byId.get(id);
  if (!a || !canWear(a)) return null;
  if (!ownsArmor(a.id)) {
    if (a.traveler && state.maxTravelerGear.includes(a.id)) state.armorLevels[a.id] = MAX_ARMOR_LEVEL;
    state.ownedArmor.push(a.id);
  }
  if (autoEquip) wearArmor(a.id, true);
  saveVault();
  return a;
}
/** a new run (or another class): the travelling clothes (a hero's own garb), every armour already won that the class
 *  can wear (vault.ts), its temper, and the one worn last (encounters.reset has already set the class's starting
 *  life; wearArmor adds the armour's) */
export function resetArmor() {
  state.armor = 'kimono';
  const v = readVault();
  state.ownedCapes = CAPES.filter(c => !c.price || (state.cls === 'jinwoo' && v.capes?.includes(c.id))).map(c => c.id);
  state.cape = v.cape && state.ownedCapes.includes(v.cape) ? v.cape : CAPES[0].id;
  state.armorLevels = { ...(v.armorLevels ?? {}) };
  state.ownedArmor = ['kimono', ...v.armors.filter(id => id !== 'kimono' && byId.has(id) && canWear(byId.get(id)!))];
  if (v.armor) wearArmor(v.armor);
}
export function updateArmor(dt: number) {
  const r = armorRegen(armor());
  if (r && !state.dead) player.hp = Math.min(player.maxHp, player.hp + r * dt);
}

export function equipCape(id: string, purchase = false) {
  const cape = CAPES.find(c => c.id === id);
  if (state.cls !== 'jinwoo' || !cape) return false;
  if (!state.ownedCapes.includes(id)) {
    if (!purchase || state.mon < cape.price) return false;
    state.mon -= cape.price;
    state.ownedCapes.push(id);
  }
  state.cape = id;
  saveVault();
  return true;
}
