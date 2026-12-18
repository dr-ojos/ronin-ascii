import type { Vector3 } from 'three';

// Each stop lasts longer than a simulation step, so even a slow frame
// reaches the exact endpoint before the next draw begins.
export const IAI_TIME = .22;
const TURN = .12;
const BEAT = IAI_TIME + TURN;
export const IAI_DURATION = 2 * BEAT + IAI_TIME;
export function iaiPass(elapsed: number) {
  const index = Math.min(2, Math.floor(elapsed / BEAT));
  const t = elapsed - index * BEAT;
  const progress = t >= IAI_TIME - 1e-9 ? 1 : t / IAI_TIME;
  const travel = progress * progress * (3 - 2 * progress);
  return { index, t, travel, returning: index === 1, arrived: progress >= 1 };
}

// Never let a fast step skip a narrow wall. Stop on the last clear sample
// instead of sliding around it and changing the line of the return stroke.
export function advanceIai(pos: Vector3, start: Vector3, end: Vector3, travel: number,
  sample: Vector3, floorAt: (sample: Vector3, previous: Vector3) => number) {
  const goalX = start.x + (end.x-start.x)*travel, goalZ = start.z + (end.z-start.z)*travel;
  const x = pos.x, z = pos.z, dx = goalX-x, dz = goalZ-z;
  const steps = Math.ceil(Math.hypot(dx, dz)/.24);
  for (let i = 1; i <= steps; i++) {
    const px = x + dx*i/steps, pz = z + dz*i/steps;
    sample.set(px,pos.y,pz);
    const floor = floorAt(sample,pos);
    if (Math.abs(sample.x-px) > 1e-5 || Math.abs(sample.z-pz) > 1e-5) return false;
    pos.set(px, floor, pz);
  }
  return true;
}
