// Forge parts: materials certain foes leave behind (the crystal scorpion's sting, the spider's silk, a wolf's
// fang...). Masa folds them, together with mon, into a blade already tempered to +15 to awaken it up to +20
// (weapon-upgrades.ts). They are kept in the class vault (vault.ts) like the mon.
import { state } from './state';
import type { EnemyKind } from './types';
import { RARES, RARE_IDS, rollRare, type RareId } from './rare-elements';

export type PartId = 'hierro' | 'resina' | 'colmillo' | 'seda' | 'aguijon' | 'caparazon' | 'cuerno' | 'obsidiana' | 'alma';

/** everything the forge keeps: common parts and the rare elements of rare-elements.ts */
export type MaterialId = PartId | RareId;

export interface PartDef { name: string; plural: string; short: string; color: number; from: string }
const CRAFT_PARTS: Record<PartId, PartDef> = {
  hierro: { name: 'hierro lunar', plural: 'hierros lunares', short:'Hierro', color:0xa8cffa, from:'cofres de guaridas y tesoros' },
  resina: { name: 'resina ámbar', plural: 'resinas ámbar', short:'Resina', color:0xffbd66, from:'cofres de guaridas y tesoros' },
  colmillo:  { name: 'colmillo de lobo',       plural: 'colmillos de lobo',       short: 'Colmillo', color: 0xf0e2c4, from: 'lobos, desollados y el Raijū' },
  seda:      { name: 'hilo de seda',           plural: 'hilos de seda',           short: 'Seda', color: 0xe4d4ff, from: 'arañas de seda, acólitos del velo, Mórveth y Náyra' },
  aguijon:   { name: 'aguijón de cristal',     plural: 'aguijones de cristal',    short: 'Aguijón', color: 0x7fe6ff, from: 'escorpiones de cristal, Kárvax y Sélyth' },
  caparazon: { name: 'caparazón de ónice',     plural: 'caparazones de ónice',    short: 'Caparazón', color: 0x9a7aff, from: 'escarabajos de ónice' },
  cuerno:    { name: 'cuerno de oni',          plural: 'cuernos de oni',          short: 'Cuerno', color: 0xff6a4a, from: 'brutos, verdugos y subjefes' },
  obsidiana: { name: 'esquirla de obsidiana',  plural: 'esquirlas de obsidiana',  short: 'Obsidiana', color: 0xc070ff, from: 'gólems, colosos de obsidiana y arietes de basalto' },
  alma:      { name: 'alma de jefe',           plural: 'almas de jefe',           short: 'Alma', color: 0xffd27a, from: 'los grandes jefes' }
};
const CRAFT_IDS = Object.keys(CRAFT_PARTS) as PartId[];
export const PARTS: Record<MaterialId, PartDef> = { ...CRAFT_PARTS, ...RARES };
export const PART_IDS: MaterialId[] = [...RARE_IDS, ...CRAFT_IDS];

/** which part each kind of foe can leave, how likely and how many */
const DROPS: Partial<Record<EnemyKind, { part: PartId; chance: number; n?: [number, number] }>> = {
  mordrath: { part: 'obsidiana', chance: 1, n: [3, 5] },
  dargoth: { part: 'obsidiana', chance: 1, n: [2, 2] },
  ossyra: { part: 'obsidiana', chance: 1, n: [2, 2] },
  golemBrasa: { part: 'obsidiana', chance: .31 },
  golemAnima: { part: 'obsidiana', chance: .25 },
  desollado:  { part: 'colmillo', chance: .14 },
  acolitoVelo:   { part: 'seda', chance: .35 },
  arieteBasalto: { part: 'obsidiana', chance: .32 },
  lobo:      { part: 'colmillo', chance: 0.3 },
  loboAlfa:  { part: 'colmillo', chance: 0.75, n: [1, 2] },
  raiju:     { part: 'colmillo', chance: 1, n: [2, 3] },
  oso:       { part: 'colmillo', chance: 0.6, n: [1, 2] },
  morveth:   { part: 'seda', chance: 1, n: [2, 2] },
  nayra:     { part: 'seda', chance: 1, n: [2, 2] },
  arana:     { part: 'seda', chance: 0.4 },
  escorpion: { part: 'aguijon', chance: 0.45 },
  karvax:    { part: 'aguijon', chance: 1 },
  selyth:    { part: 'aguijon', chance: 1, n: [2, 2] },
  kabuto:    { part: 'caparazon', chance: 0.4 },
  bruto:     { part: 'cuerno', chance: 0.3 },
  verdugo:   { part: 'cuerno', chance: 0.7, n: [1, 2] },
  coloso:    { part: 'obsidiana', chance: 0.55, n: [1, 2] }
};
const roll = ([a, b]: [number, number]) => a + Math.floor(Math.random() * (b - a + 1));

/** what a slain foe leaves for the forge: its own part, a horn from any sub-boss, a soul from a great boss
 *  and, with luck, a rare element from either */
export function partsDropped(kind: EnemyKind, elite: boolean, boss: boolean, points: number): [MaterialId, number][] {
  const out: [MaterialId, number][] = [];
  const d = DROPS[kind];
  if (d && Math.random() < d.chance) out.push([d.part, d.n ? roll(d.n) : 1]);
  if (boss) out.push(['alma', points >= 3000 ? 2 : 1]);
  else if (elite) out.push(['cuerno', roll([1, 2])]);
  const rare = boss ? rollRare('boss') : elite ? rollRare('elite') : null;
  if (rare) out.push([rare, 1]);
  return out;
}

export const partCount = (id: MaterialId) => Math.max(0, Math.floor(state.parts[id] || 0));
export function addPart(id: MaterialId, n = 1) {
  state.parts[id] = partCount(id) + n;
}
export const partLabel = (id: MaterialId, n: number) => `${n} ${n === 1 ? PARTS[id].name : PARTS[id].plural}`;

// ------------------------------------------------------------ awakening recipes (+16 .. +20)
export type Recipe = Partial<Record<PartId, number>>;
const RECIPES: Recipe[] = [
  { colmillo: 3, cuerno: 2 },                          // +16
  { seda: 3, aguijon: 3 },                             // +17
  { caparazon: 4, obsidiana: 2, colmillo: 3 },         // +18
  { aguijon: 5, cuerno: 4, alma: 1 },                  // +19
  { obsidiana: 4, caparazon: 4, seda: 4, alma: 2 }     // +20
];
/** the parts for the `step`-th awakening (0 = the first level past the mastery cap) */
export const awakenRecipe = (step: number): Recipe | null => RECIPES[step] ?? null;
export const recipeEntries = (r: Recipe) => CRAFT_IDS.filter(id => r[id]).map(id => [id, r[id]!] as [PartId, number]);
export const hasRecipe = (r: Recipe) => recipeEntries(r).every(([id, n]) => partCount(id) >= n);
export function spendRecipe(r: Recipe) {
  for (const [id, n] of recipeEntries(r)) state.parts[id] = partCount(id) - n;
}
/** "3/3 colmillos de lobo · 1/2 cuernos de oni" */
export const recipeText = (r: Recipe) =>
  recipeEntries(r).map(([id, n]) => `${Math.min(partCount(id), n)}/${n} ${n === 1 ? PARTS[id].name : PARTS[id].plural}`).join(' · ');
export const missingText = (r: Recipe) =>
  recipeEntries(r).filter(([id, n]) => partCount(id) < n).map(([id, n]) => partLabel(id, n - partCount(id))).join(', ');
