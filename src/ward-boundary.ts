import type { XZ } from './types';

export const WARD_SHARE = { 2: .22, 3: .28 } as const;

// The same horizontal radius as the widest part of the dome. Try both sides
// of a blocked exit in short steps, so the burst cannot throw anyone through a wall.
export function repelFromDome(pos: XZ, center: XZ, radius: number, body: number, fallback: number,
  collide: (point: XZ, gap: number, feet?: number) => unknown, feet?: number) {
  const dx = pos.x - center.x, dz = pos.z - center.z;
  const outside = radius + body;
  if (dx * dx + dz * dz >= outside * outside) return false;
  const heading = Math.abs(dx) + Math.abs(dz) < 1e-5 ? fallback : Math.atan2(dz, dx);
  const probe = { x: pos.x, z: pos.z };
  let best = Math.hypot(dx, dz);
  for (let i = 0; i <= 24; i++) {
    const angle = heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 12;
    const vx = Math.cos(angle) * (outside + .015) - dx;
    const vz = Math.sin(angle) * (outside + .015) - dz;
    const steps = Math.ceil(Math.hypot(vx, vz) / .25);
    probe.x = center.x + dx; probe.z = center.z + dz;
    for (let j = 0; j < steps; j++) {
      probe.x += vx / steps; probe.z += vz / steps;
      collide(probe, body, feet);
    }
    const distance = Math.hypot(probe.x - center.x, probe.z - center.z);
    if (distance > best) {
      best = distance;
      pos.x = probe.x; pos.z = probe.z;
      if (distance >= outside) break;
    }
  }
  return true;
}
