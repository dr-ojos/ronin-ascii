// Keep the old eligibility threshold. In the expanded world the caller
// supplies a distance to the rim instead of limiting the hunt to a disc.
// Spend one roll per attempt, never one per frame or per candidate location.
export const LYCAON_OUTSKIRTS = .8;
export const LYCAON_CHANCE = .4;
export const SUPREME_CHANCE = 1 / 3;

/** The supreme form only answers to someone who has already brought Lycaon down. */
export const lycaonKind = (roll: number, beaten: boolean) =>
  beaten && roll < SUPREME_CHANCE ? 'lycaonSupremo' : 'lycaon';

export function lycaonSite(px: number, pz: number, facing: number, radius: number,
  suitable: (x: number, z: number) => boolean, random = Math.random, clearance?: (x:number,z:number)=>number) {
  const inner = radius * LYCAON_OUTSKIRTS;
  if (Math.hypot(px, pz) < inner || random() >= LYCAON_CHANCE) return;
  for (let i = 0; i < 64; i++) {
    const angle = facing + (random() * 2 - 1) * (i < 32 ? 1.35 : Math.PI);
    const distance = 44 + 28 * random();
    const x = px + Math.sin(angle) * distance, z = pz + Math.cos(angle) * distance;
    const r = Math.hypot(x, z);
    if (r < inner || (clearance ? clearance(x,z)<38 : r > radius - 38) || !suitable(x, z)) continue;
    return { x, z };
  }
}
