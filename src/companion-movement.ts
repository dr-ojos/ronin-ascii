import type { XZ } from './types';

export const SHADOW_SLOTS = [2, 3, 4, 5, 6] as const;
export type PackSlot = 0 | 1 | typeof SHADOW_SLOTS[number];
const shadowFormation = [[-2.55, -3.8], [2.55, -3.8], [0, -5.3], [-5.45, -4.6], [5.45, -4.6]];

// Screen-right and camera depth. The inner file stays clear of the hero even
// when a melee attack turns the player through 180 degrees.
const files = [[0, 0], [.65, 2.15], [.65, -2.15], [2.35, 1.1], [2.35, -1.1], [4.05, 0],
  [2.35, 3.25], [4.05, -2.2], [4.05, 2.2], [5.75, -1.1]];
const flank = (slot: PackSlot) => slot === 0 || slot === 3 || slot === 6 ? 1 : -1;

function offset(center: XZ, yaw: number, right: number, depth: number) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return { x: center.x + cos * right + sin * depth, z: center.z - sin * right + cos * depth };
}

// The full battalion adds two pairs behind the first three, keeping the centre clear.
export function guardPoint(center: XZ, yaw: number, member: number) {
  const rank = Math.floor(member / 2);
  if (rank >= 3) return offset(center, yaw, (member % 2 ? -1 : 1) * (3.1 + (rank - 3) * 2.15), 3.18);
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

// Spread reactions within a pack even if everyone was summoned on the same frame.
export function createFollow(slot: PackSlot, member: number, face: number, random = Math.random) {
  const patience = (.18 + member * .618 + slot * .279) % 1;
  return {
    slot, patience, random, speed: 0, resting: true, bearing: face, glance: 0,
    next: .7 + 2.4 * patience, right: 0, depth: 0, aimRight: 0, aimDepth: 0, pace: 1,
  };
}

// Pick a nearby destination and keep it for a few seconds. At rest most
// decisions are just a glance, so feet stay planted between short excursions.
export function followGround(
  f: ReturnType<typeof createFollow>, pos: XZ, anchor: XZ, center: XZ, yaw: number,
  clearance: number, travel: number, walk: number, sprint: number, dt: number,
) {
  const { patience, random } = f;
  const traveling = travel > .5;
  if ((f.next -= dt) <= 0) {
    f.next += traveling ? 1.1 + random() * 1.8 : 2 + random() * 3;
    f.glance = (random() - .5) * 1.65;
    if (traveling || random() < .38) {
      f.aimRight = (random() - .5) * 1.6;
      f.aimDepth = (random() - .5) * 2.2;
      f.pace = .74 + random() * .56;
    }
  }
  // Blend the change of course so a new offset can't reverse a running actor.
  const blend = 1 - Math.exp(-3.5 * dt);
  f.right += (f.aimRight - f.right) * blend;
  f.depth += (f.aimDepth - f.depth) * blend;
  const goal = offset(anchor, yaw, f.right, f.depth);
  // A variation on the inner flank must never lead back inside the hero's space.
  separateFromHero(goal, center, yaw, f.slot, clearance + .12, Infinity);
  const distance = Math.hypot(goal.x - pos.x, goal.z - pos.z);
  if (distance < .12) f.resting = true;
  else if (distance > .45 + 1.05 * patience) f.resting = false;
  if (f.resting) {
    f.speed = 0;
    return;
  }

  // Ease into a personal stride, then close large gaps at full speed.
  const catchUp = Math.min(1, Math.max(0, (distance - 2) / 3));
  const cruise = traveling ? Math.min(sprint, Math.max(walk, travel * 1.14)) : Math.min(walk, 2.8);
  const response = (5.8 - 2.6 * patience) * f.pace;
  const target = Math.min(cruise + (sprint - cruise) * catchUp, distance * response);
  f.speed += (target - f.speed) * (1 - Math.exp(-(12 - 6 * patience + 10 * catchUp) * dt));
  const step = Math.min(f.speed * dt, distance * (1 - Math.exp(-9 * dt)));
  approach(pos, goal, center, yaw, clearance, step);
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
export const patrolRate = (time: number) => PATROL_RATE + .23 * Math.sin(time * 1.17) + .1 * Math.sin(time * .51);
export function patrolPoint(center: XZ, yaw: number, slot: PackSlot, phase: number, rate = PATROL_RATE) {
  const wide = flank(slot) * 2.2;
  const cos = Math.cos(phase), sin = Math.sin(phase);
  const point = offset(center, yaw, flank(slot) * 5.55 + wide * cos, 3.65 * sin);
  const tangent = offset({ x: 0, z: 0 }, yaw, -wide * sin * rate, 3.65 * cos * rate);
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
