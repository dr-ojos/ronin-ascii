import type { RareId } from './rare-elements';
import type { JadeTechniqueId, TechniqueId } from './techniques';

export const mixtures = {
  fenix: ['meteorito', 'pluma'],
  caldera: ['meteorito', 'escama'],
  corona: ['pluma', 'escama'],
  solNegro: ['meteorito', 'pluma', 'escama'],
  siega: ['pluma', 'meteorito'],
  gemelos: ['escama', 'meteorito'],
  leviatan: ['escama', 'pluma'],
  juicio: ['meteorito', 'pluma', 'escama'],
  catedral: ['meteorito', 'pluma', 'escama']
} as const satisfies Record<string, readonly RareId[]>;

export type FusionId = keyof typeof mixtures;
export const templeBases = {
  siega: 'guadanas', gemelos: 'aliento', leviatan: 'geiser', juicio: 'cadena', catedral: 'prision'
} as const satisfies Partial<Record<FusionId, JadeTechniqueId>>;
export const fusionBase = (id: FusionId): JadeTechniqueId | undefined =>
  Object.hasOwn(templeBases,id) ? templeBases[id as keyof typeof templeBases] : undefined;
export const fusionIds = Object.keys(mixtures) as FusionId[];
export const isFusion = (id: TechniqueId): id is FusionId => Object.hasOwn(mixtures, id);

// One of each ingredient, consumed together. Do not displace the current loadout.
export function learnFusion(id: FusionId, parts: Partial<Record<RareId, number>>, learned: TechniqueId[]) {
  if (learned.includes(id)) return 'known';
  const base = fusionBase(id);
  if (base && !learned.includes(base)) return 'locked';
  if (!mixtures[id].every(key => (parts[key] ?? 0) >= 1)) return 'missing';
  for (const key of mixtures[id]) parts[key] = parts[key]! - 1;
  learned.push(id);
  return 'ok';
}
