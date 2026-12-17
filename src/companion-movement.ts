import type { XZ } from './types';

export const SHADOW_SLOTS = [2, 3, 4, 5, 6] as const;
export type PackSlot = 0 | 1 | typeof SHADOW_SLOTS[number];
const shadowFormation = [[-2.55, -3.8], [2.55, -3.8], [0, -5.3], [-5.45, -4.6], [5.45, -4.6]];

// Screen-right and camera depth. The inner file stays clear of the hero even
// when a melee attack turns the player through 180 degrees.
const files = [[0, 0], [.65, 2.15], [.65, -2.15], [2.35, 1.1], [2.35, -1.1], [4.05, 0]];
const flank = (slot: PackSlot) => slot === 0 || slot === 3 || slot === 6 ? 1 : -1;

function offset(center: XZ, yaw: number, right: number, depth: number) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return { x: center.x + cos * right + sin * depth, z: center.z - sin * right + cos * depth };
}

// Three pairs flank Jin when his guard is the only squad. Keep the path directly ahead clear.
export function guardPoint(center: XZ, yaw: number, member: number) {
  const rank = Math.floor(member / 2);
  return offset(center, yaw, (member % 2 ? -1 : 1) * (2.66 + rank * 1.41), -1.93 + rank * 1.52);
}

export function formationPoint(center: XZ, yaw: number, slot: PackSlot, member: number, radius: number) {
  if (slot >= 2) {
    const [right, depth] = shadowFormation[slot - 2];
    return offset(center, yaw, right, depth);
  }
  const [row, depth] = files[member];
  return offset(center, yaw, flank(slot) * (2.95 + 1.9 * radius + row), depth);
}

// Walk around the protected space instead of repeatedly walking into its edge.
// Choose the shorter tangent, breaking head-on ties on the far side of the hero.
export function approach(pos: XZ, goal: XZ, center: XZ, yaw: number, clearance: number, step: number) {
  const dx = goal.x - pos.x, dz = goal.z - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-5 || step <= 0) return;
  const rx = pos.x - center.x, rz = pos.z - center.z;
  const r = Math.hypot(rx, rz);
  let ux = dx / dist, uz = dz / dist;
  const across = rx * uz - rz * ux;
  const inward = -(rx * ux + rz * uz);
  if (r > 1e-4 && inward > 0 && inward < dist && Math.abs(across) < clearance) {
    const side = Math.abs(across) > .01 ? Math.sign(across) : (rx * Math.cos(yaw) - rz * Math.sin(yaw) >= 0 ? -1 : 1);
    const tangent = side * Math.min(1, clearance / r);
    const radial = -Math.sqrt(1 - tangent * tangent);
    ux = (radial * rx - tangent * rz) / r;
    uz = (radial * rz + tangent * rx) / r;
  }
  pos.x += ux * Math.min(dist, step);
  pos.z += uz * Math.min(dist, step);
}

export function separateFromHero(pos: XZ, center: XZ, yaw: number, slot: PackSlot, clearance: number, maxPush: number) {
  const x = pos.x - center.x, z = pos.z - center.z;
  const r = Math.hypot(x, z);
  if (r >= clearance) return;
  const push = Math.min(maxPush, clearance - r);
  pos.x += push * (r > 1e-5 ? x / r : flank(slot) * Math.cos(yaw));
  pos.z += push * (r > 1e-5 ? z / r : -flank(slot) * Math.sin(yaw));
}

// While waiting between attacks, step out of the foreground if there is room
// to do so without losing the target. Larger actors need a wider sight line.
export function stepAside(pos: XZ, center: XZ, yaw: number, slot: PackSlot, radius: number, step: number) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const x = pos.x - center.x, z = pos.z - center.z;
  const depth = x * sin + z * cos;
  if (depth <= 0 || depth > 5) return;
  const right = x * cos - z * sin;
  const gap = .55 + radius * 1.9 - Math.abs(right);
  if (gap <= 0) return;
  const shift = (Math.sign(right) || flank(slot)) * Math.min(gap, step);
  pos.x += shift * cos;
  pos.z -= shift * sin;
}

// Continuous oval above one flank. Lead with its tangent so the bird never
// brakes to a stop at each moving waypoint.
export const PATROL_RATE = 1.35;
export function patrolPoint(center: XZ, yaw: number, slot: PackSlot, phase: number) {
  const wide = flank(slot) * 2.2;
  const cos = Math.cos(phase), sin = Math.sin(phase);
  const point = offset(center, yaw, flank(slot) * 5.55 + wide * cos, 3.65 * sin);
  const tangent = offset({ x: 0, z: 0 }, yaw, -wide * sin * PATROL_RATE, 3.65 * cos * PATROL_RATE);
  return { ...point, tangent };
}

export function steerFlight(pos: XZ, velocity: XZ, vx: number, vz: number, limit: number, dt: number) {
  const scale = limit / Math.max(limit, Math.hypot(vx, vz));
  const response = 1 - Math.exp(-9 * dt);
  velocity.x += (vx * scale - velocity.x) * response;
  velocity.z += (vz * scale - velocity.z) * response;
  pos.x += velocity.x * dt;
  pos.z += velocity.z * dt;
}

export function followPatrol(pos: XZ, velocity: XZ, goal: ReturnType<typeof patrolPoint>, heroSpeed: XZ, limit: number, dt: number) {
  const vx = heroSpeed.x + goal.tangent.x + (goal.x - pos.x) * 4;
  const vz = heroSpeed.z + goal.tangent.z + (goal.z - pos.z) * 4;
  steerFlight(pos, velocity, vx, vz, limit, dt);
}
