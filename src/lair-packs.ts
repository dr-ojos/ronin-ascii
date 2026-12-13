import type { EnemyKind, LairKind, XZ } from './types';

/** Fixed garrisons and dungeon rooms get a pair. In the wild the group
 * grows with distance. Avoid adding more marks to a ranged-heavy squad. */
export function lairPack(roster: readonly EnemyKind[], roll: number, wildTier?: number): LairKind[] {
  const count = wildTier === undefined || wildTier < .3 ? 2 : wildTier < .65 ? 3 : 4;
  const shooters = roster.filter(k => k === 'arquero' || k === 'hechicero' || k === 'piromante' || k === 'arana').length;
  const pack: LairKind[] = ['goblin'];
  if ((wildTier !== undefined && wildTier < .2) || roll < .24) pack.push('goblin');
  else if (roll < .64 && shooters < 2) pack.push('chamanGoblin');
  else pack.push('kabuto');
  if (count >= 3) pack.push(roll < .24 ? 'kabuto' : 'goblin');
  if (count >= 4) pack.push(pack.includes('kabuto') && shooters < 2 ? 'chamanGoblin' : 'kabuto');
  return pack;
}

/** Keep the best valid fallback in tight quarters instead of accepting the
 * last random sample, which might be inside a wall or another defender. */
export function spreadSpawn(placed: XZ[], sample: (attempt: number) => XZ, valid?: (x: number, z: number) => boolean) {
  let best = sample(0), clearance = -1;
  for (let attempt = 0; attempt < 24; attempt++) {
    const p = attempt ? sample(attempt) : best;
    if (valid && !valid(p.x, p.z)) continue;
    let distance = Infinity;
    for (const q of placed) distance = Math.min(distance, Math.hypot(p.x - q.x, p.z - q.z));
    if (distance > clearance) { best = p; clearance = distance; }
    if (clearance >= 2.1) break;
  }
  placed.push(best);
  return best;
}
