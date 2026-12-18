import type { Vector3 } from 'three';

// Space → Ñ borrows the second jump. Starting a cast never adds another
// impulse if the player already spent that jump or is on the way down.
export function orbAscent(now: number, until: number, vy: number, y: number, peak: number, gravity: number) {
  if (now > until || vy <= 0 || peak <= y) return 0;
  return Math.sqrt(2 * (peak - y) / gravity);
}

// Aim at keydown. Only the extra impulse depends on the double-tap window.
// After a manual double jump use its actual apex. Late casts get a short wind-up.
export function orbAirRelease(jumpY: number, vy: number, boostTime: number, gravity: number) {
  if (jumpY <= 0 && vy <= 0) return null;
  return boostTime || Math.max(.14, vy / gravity);
}

// The pose reaches the release key at the same instant as the projectile,
// independently of the delay between Space and Ñ.
export function castPose(elapsed: number, release: number, duration: number) {
  return elapsed <= release ? .62 * elapsed / release
    : .62 + .38 * Math.min(1, (elapsed - release) / (duration - release));
}

// Pitch below horizontal.
export const ORB_PITCH = Math.PI / 6;

// Trace the release ray to its first contact, even across a roof edge or slope.
export function orbLanding(start: Vector3, face: number, floor: (point: Vector3) => number) {
  const point = start.clone();
  const dx = Math.sin(face) * Math.cos(ORB_PITCH);
  const dz = Math.cos(face) * Math.cos(ORB_PITCH);
  const dy = -Math.sin(ORB_PITCH);
  function above(distance: number) {
    point.set(start.x + dx * distance, start.y + dy * distance, start.z + dz * distance);
    return point.y > floor(point) + .12;
  }
  let hi = .25;
  while (hi < 64 && above(hi)) hi += .25;
  let lo = hi - .25;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (above(mid)) lo = mid;
    else hi = mid;
  }
  return point;
}

export const BLAST_RADIUS = 5.6;
export function blastContains(dx: number, dy: number, dz: number, size: number) {
  return Math.abs(dy) < 2.3 + .5 * size && Math.hypot(dx,dz) <= BLAST_RADIUS + .5 * size;
}
