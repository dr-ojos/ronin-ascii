import type { FusionId } from './fusion-techniques';
import { spectralCount, spectralDuration } from './spectral-motion';
import { state } from './state';
import type { CharacterClass } from './classes';
import type { Vault } from './vault';

export const TECHNIQUES = {
  tajos: { name: 'Danza de los Mil Tajos', short: 'Mil Tajos', kanji: 'MT', color: 0xe6f0ff,
    description: 'Cruzas el campo en destellos y cortas hasta a 6 onis a 13 m. Cada tajo hiere también a quien esté en tu camino.' },
  rayo: { name: 'Rayo de Raijin', short: 'Rayo', kanji: 'R', color: 0xaacbff,
    description: 'Una tormenta de 3 s: hasta 8 rayos caen sobre los onis a 15 m, una réplica vuelve a golpear a 5 y un último rayo doble castiga al más cercano. Se gana venciendo al guardián del Templo del Rayo.' },
  viento: { name: 'Corte del Vendaval', short: 'Vendaval', kanji: 'V', color: 0x81ffcc, cost: 2,
    description: 'Lanzas tres pares de ráfagas cada vez más anchas. Atraviesan y empujan a los enemigos hasta 24 m por delante y por detrás de ti.' },
  fuego: { name: 'Anillo de Brasas', short: 'Brasas', kanji: 'B', color: 0xff993f, cost: 3,
    description: 'Tres oleadas de fuego se expanden desde ti hasta 10 m: cada una quema, aturde y empuja a los onis.' },
  agua: { name: 'Marea Lunar', short: 'Marea Lunar', kanji: 'ML', color: 0x76c5ff, cost: 4,
    description: 'Una ola de 12 m golpea en abanico y recupera hasta 24 de vida al acertar.' },
  cuatroLlamas: { name: 'Cuatro Llamas', short: 'Cuatro Llamas', kanji: 'CL', color: 0xff693b, cost: 5,
    description: 'Cuatro tajos simultáneos. Se reparten si hay 3 o más onis a 14 m y queman a cada alcanzado durante 2,4 s.' },
  // the sōhei's own: the bell he starts with, the sutras taught to monks at the Templo del Viento
  campana: { name: 'Campana del Templo', short: 'Campana', kanji: 'C', color: 0xffcf6e,
    description: 'Golpeas el suelo con el bastón y suena una campana de bronce: la onda llega a 11 m, empuja y aturde a todos los onis durante 2,4 s. Tres ecos vuelven a herirlos.' },
  sutras: { name: 'Escudo de Sutras', short: 'Sutras', kanji: 'S', color: 0xfff0b8, cost: 3,
    description: 'Seis sutras de luz giran a tu alrededor durante 12 s. Cada una detiene un golpe y estalla contra los onis que te rodean.' },
  // the swordsmen from across the sea start with their own
  feijian: { name: 'Espadas Voladoras', short: 'Feijian', kanji: 'EV', color: 0x7dffc0,
    description: 'Seis espadas de jade giran dos veces a tu alrededor y cortan a los enemigos cercanos. Luego vuelan por parejas hacia un máximo de seis objetivos a 15 m, los aturden y los empujan.' },
  petalos: { name: 'Tormenta de Pétalos', short: 'Pétalos', kanji: 'TP', color: 0xff8ab8,
    description: 'Tres remolinos de pétalos de 10 m brotan de ti: hieren y aturden a los onis, te curan por cada uno (4 el primero, 2 los siguientes) y te vuelven intocable 1 s.' },
  // Secondary techniques (arts.ts)
  iai: { name: 'Iaijutsu del Relámpago', short: 'Iai', kanji: 'I', color: 0xfff4d6,
    description: 'Avanzas hasta 12 m, regresas y vuelves a avanzar. Cada pasada corta a los enemigos en tu camino. Al envainar, un relámpago los golpea y aturde.' },
  rueda: { name: 'Rueda del Dharma', short: 'Dharma', kanji: 'RD', color: 0xffb347,
    description: 'Tu bastón gira durante 3 s y arrastra hacia ti a los onis a 8 m, golpeándolos sin parar. Al final los despide con una onda.' },
  palma: { name: 'Palma del Buda', short: 'Palma', kanji: 'PB', color: 0xffe08a,
    description: 'Una palma dorada gigante cae del cielo sobre el oni más cercano por delante (hasta 10 m): aplasta a todos en 5,5 m y los aturde 2 s.' },
  flechas: { name: 'Lluvia de Flechas', short: 'Flechas', kanji: 'LF', color: 0xffd6e6,
    description: 'Durante 3,2 s llueven flechas sobre los onis más cercanos (16 m): cada una hiere y frena a quien alcanza.' },
  // more temple lessons, bought with jade seals
  tornado: { name: 'Ojo del Tifón', short: 'Tifón', kanji: 'OT', color: 0xa8ffe8, cost: 4,
    description: 'Un tornado avanza delante de ti durante 4,5 s: atrae a los onis a 6 m y los golpea una y otra vez.' },
  meteoro: { name: 'Lluvia de Meteoros', short: 'Meteoros', kanji: 'LM', color: 0xff7a2e, cost: 5,
    description: 'Ocho meteoros caen sobre los onis a 16 m: cada uno estalla en 3,5 m, quema y derriba.' },
  hielo: { name: 'Aliento Glacial', short: 'Glacial', kanji: 'AG', color: 0xbfefff, cost: 3,
    description: 'Un aliento helado en abanico de 11 m congela a los onis 3 s. Cuando el hielo se rompe, vuelve a herirlos.' },
  tierra: { name: 'Grieta del Trueno', short: 'Grieta', kanji: 'GT', color: 0xd9b27a, cost: 4,
    description: 'Golpeas la tierra y una grieta corre 18 m: colmillos de roca y chispas lanzan por los aires a cada oni del camino.' },
  fenix: { name: 'Fénix de Ceniza', short: 'Fénix', kanji: 'FC', color: 0xff9b34,
    description: 'Un fénix de fuego recorre 18 m y vuelve por el mismo camino. Sus alas queman en ambas pasadas y estallan al regresar.' },
  caldera: { name: 'Fauces del Volcán', short: 'Fauces', kanji: 'FV', color: 0xff5036,
    description: 'Cinco erupciones persiguen a los enemigos a 16 m. La última abre una caldera de 6 m y lanza a los supervivientes.' },
  corona: { name: 'Corona de la Tempestad', short: 'Corona', kanji: 'CT', color: 0x4dffdf,
    description: 'Durante 5 s, una corona te sigue y descarga seis tormentas sobre hasta seis enemigos a 10 m. La última los aturde.' },
  solNegro: { name: 'Sol Negro', short: 'Sol Negro', kanji: 'SN', color: 0xc787ff,
    description: 'Creas un eclipse sobre el enemigo más cercano a 16 m. Atrae y hiere a todos en 9 m durante 5 s y estalla en una supernova.' },
  espectros: { name: 'Clones Espectrales', short: 'Espectros', kanji: 'CE', color: 0x72f0ff, cost: 4,
    description: `Invocas ${spectralCount} copias espectrales de tu guerrero que rodean y atacan a los enemigos durante ${spectralDuration} s.` },
} as const;

export type TechniqueId = keyof typeof TECHNIQUES;

/** Shared by the title preview and the actual run. */
export function startingTechniques(warrior: CharacterClass, v: Vault) {
  // the class's own two techniques, Clones Espectrales, and every one already learnt (vault.ts)
  const start = warrior.technique, start2 = warrior.technique2;
  const base: TechniqueId[] = [...new Set<TechniqueId>([start, start2, 'espectros'])];
  const learned = [...base, ...v.techniques.filter(t => !base.includes(t) && t in TECHNIQUES)];
  const technique = v.technique && learned.includes(v.technique) ? v.technique : start;
  let technique2 = v.technique2 && learned.includes(v.technique2) ? v.technique2 : start2;
  if (technique2 === technique) technique2 = technique === start2 ? start : start2;
  return { technique, technique2, learned };
}
/** each class's own techniques: never taught at a temple */
export type ClassTechniqueId = 'tajos' | 'campana' | 'feijian' | 'petalos' | 'iai' | 'rueda' | 'palma' | 'flechas';
/** taught (or won) at a temple: excludes the class and forge techniques */
export type TempleTechniqueId = Exclude<TechniqueId, ClassTechniqueId | FusionId>;
/** bought from a master with jade seals */
export type JadeTechniqueId = Exclude<TempleTechniqueId, 'rayo'>;
/** the techniques that run out from you as a wave (technique-waves.ts) */
export type WaveTechniqueId = 'viento' | 'fuego' | 'agua' | 'campana' | 'petalos';

/** the two slots: O (state.technique) and P (state.technique2) */
export type Slot = 1 | 2;
export const SLOT_KEY = { 1: 'O', 2: 'P' } as const;
export const slotTechnique = (slot: Slot) => slot === 1 ? state.technique : state.technique2;
/** the slot a technique is equipped in (0: none) */
export const slotOf = (id: TechniqueId): Slot | 0 => state.technique === id ? 1 : state.technique2 === id ? 2 : 0;

/** puts a known technique in a slot; if it was in the other one, the two swap */
export function equipTechnique(id: TechniqueId, slot: Slot) {
  const other = slot === 1 ? state.technique2 : state.technique, here = slotTechnique(slot);
  if (here === id) return;
  if (other === id) { state.technique = slot === 1 ? id : here; state.technique2 = slot === 1 ? here : id; return; }
  if (slot === 1) state.technique = id; else state.technique2 = id;
}

/** next learnt technique in a slot (the one in the other slot is skipped) */
export function cycleTechnique(slot: Slot = 1) {
  const list = state.learnedTechniques, other = slot === 1 ? state.technique2 : state.technique;
  const start = list.indexOf(slotTechnique(slot));
  for (let i = 1; i <= list.length; i++) {
    const id = list[(start + i) % list.length];
    if (id !== other) { equipTechnique(id, slot); break; }
  }
  return TECHNIQUES[slotTechnique(slot)];
}

/** a technique won in battle (a temple guardian): learnt and equipped at once */
export function earnTechnique(id: TechniqueId) {
  if (state.learnedTechniques.includes(id)) return false;
  state.learnedTechniques.push(id);
  state.technique = id;
  return true;
}
