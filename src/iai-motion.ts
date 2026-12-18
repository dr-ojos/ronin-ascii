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

// Each leg can hit a body once, even if it remains inside the swept capsule
// for several frames. The keys are also the targets of the sheathing strike.
export function iaiContact<T>(hits: Map<T, number>, target: T, pass: number,
  a: Vector3, b: Vector3, p: Vector3, radius: number) {
  const mask = hits.get(target) ?? 0;
  const bit = 1 << pass;
  if (mask & bit) return false;
  const dx = b.x - a.x, dz = b.z - a.z, lengthSq = dx*dx + dz*dz;
  if (lengthSq < .000001) return false;
  const u = Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.z-a.z)*dz) / lengthSq));
  if ((p.x-a.x-dx*u)**2 + (p.z-a.z-dz*u)**2 >= radius*radius) return false;
  hits.set(target, mask | bit);
  return true;
}
