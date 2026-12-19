import type { RareId } from './rare-elements';
import type { TechniqueId } from './techniques';

export const mixtures = {
  fenix: ['meteorito', 'pluma'],
  caldera: ['meteorito', 'escama'],
  corona: ['pluma', 'escama'],
  solNegro: ['meteorito', 'pluma', 'escama']
} as const satisfies Record<string, readonly RareId[]>;

export type FusionId = keyof typeof mixtures;
export const fusionIds = Object.keys(mixtures) as FusionId[];
export const isFusion = (id: TechniqueId): id is FusionId => Object.hasOwn(mixtures, id);

// One of each ingredient, consumed together. Do not displace the current loadout.
export function learnFusion(id: FusionId, parts: Partial<Record<RareId, number>>, learned: TechniqueId[]) {
  if (learned.includes(id)) return 'known';
  if (!mixtures[id].every(key => (parts[key] ?? 0) >= 1)) return 'missing';
  for (const key of mixtures[id]) parts[key] = parts[key]! - 1;
  learned.push(id);
  return 'ok';
}
