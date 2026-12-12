// The same clock drives the body, both hands and the trails. Only a real hit
// stops time (main.ts). Keep all damage frames fixed even on multi-hit moves.
import type { Move } from './combat-moves';

export function attackPose(p: number, { strikes }: Move) {
  if (p <= 0 || p >= 1 || !strikes.length) return p;
  let from = 0, i = 0;
  while (i < strikes.length && p > strikes[i].at) from = strikes[i++].at;
  const to = strikes[i]?.at ?? 1;
  if (to <= from || p === to) return p;
  const u = (p - from) / (to - from);
  // Gather quickly, load the stance, accelerate through contact. Match
  // velocities on both sides of each strike, with less easing between hits.
  const speed = i === 0 ? 0.76 : 0.36;
  const offset = i === strikes.length
    ? 0.36 * u * (1 - u)
    : (speed + (0.36 - speed) * u) * Math.sin(2 * Math.PI * u) / (2 * Math.PI);
  return from + (to - from) * (u + offset);
}

/** Exposure of the edge around each cut, including the release after contact. */
export function cutWindow(p: number, { strikes }: Move) {
  let weight = 0;
  for (const { at } of strikes) {
    const delta = p - at;
    const u = Math.min(1, Math.max(0, 1.6 - Math.abs(delta) / (delta < 0 ? 0.14 : 0.17)));
    weight = Math.max(weight, u * u * (3 - 2 * u));
  }
  return weight;
}

/** Integral of a drive that eases in and brakes at the end of the step. */
export function stepTravel(p: number, from: number, to: number) {
  const u = Math.min(1, Math.max(0, (p - from) / (to - from)));
  return (to - from) * u * u * (3 - 2 * u);
}
