// One permanent purchase per tier. Keep level gates and prices together so the
// catalogue and the transaction cannot disagree about the next recruit.
export const SKELETON_TIERS = [
  { count: 2, minLevel: 8, price: 4800 },
  { count: 3, minLevel: 20, price: 9500 },
  { count: 4, minLevel: 35, price: 18000 },
  { count: 5, minLevel: 50, price: 32000 }
] as const;
export const BASE_SKELETONS: number = SKELETON_TIERS[0].count;
export const MAX_SKELETONS = SKELETON_TIERS[SKELETON_TIERS.length - 1].count;

export function skeletonCount(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value)
    ? Math.max(BASE_SKELETONS, Math.min(MAX_SKELETONS, value))
    : BASE_SKELETONS;
}

export function nextSkeletonTier(count: number) {
  return SKELETON_TIERS.find(tier => tier.count === count + 1);
}
