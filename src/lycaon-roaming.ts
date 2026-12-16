// The encounter is rolled while exploring the outer fifth of the world radius.
// Spend one roll per attempt, never one per frame or per candidate location.
export const LYCAON_OUTSKIRTS = .8;
export const LYCAON_CHANCE = .4;

export function lycaonSite(px: number, pz: number, facing: number, radius: number,
  suitable: (x: number, z: number) => boolean, random = Math.random) {
  const inner = radius * LYCAON_OUTSKIRTS;
  if (Math.hypot(px, pz) < inner || random() >= LYCAON_CHANCE) return;
  for (let i = 0; i < 64; i++) {
    const angle = facing + (random() * 2 - 1) * (i < 32 ? 1.35 : Math.PI);
    const distance = 44 + 28 * random();
    const x = px + Math.sin(angle) * distance, z = pz + Math.cos(angle) * distance;
    const r = Math.hypot(x, z);
    if (r < inner || r > radius - 38 || !suitable(x, z)) continue;
    return { x, z };
  }
}
