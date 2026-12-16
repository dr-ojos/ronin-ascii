import { MathUtils } from 'three';
import type { OniPose } from './oni-motion';
import type { OniLook } from './oni-costume';
import type { EnemyAnimStyle } from './types';

const { lerp, smoothstep: smooth } = MathUtils;

// Peak on the same tick that the AI resolves the blow, then carry its weight
// into the first frames of recoil. The charge's flight has its own clock.
export function bossContact(state: string, p: number) {
  return state === 'windup' ? smooth(p, 0.76, 1) : state === 'strike' ? 1 - smooth(p, 0.13, 1) : 0;
}

// Hand position and blade axis in unscaled model space, before handedness and IK.
const guards: Record<OniLook['weapon'], number[]> = {
  club: [0.46, 1.16, 0.28, 0.36, 0.89, -0.27],
  bigclub: [0.55, 1.35, 0.29, 0.35, 0.78, -0.54],
  spear: [0.49, 0.92, 0.37, -0.26, 0.19, 1],
  bow: [0.28, 1.12, 0.34, 0, 1, 0],
  sword: [0.44, 0.97, 0.46, -0.48, 0.45, 0.82],
  staff: [0.54, 1.04, 0.36, 0.19, 0.98, 0.14],
  scythe: [0.61, 1.13, 0.34, 0.73, 0.63, 0.29],
  drum: [0.49, 1.35, 0.21, 0.13, 0.87, 0.44],
};

export function shapeBossPose(p: OniPose, weapon: OniLook['weapon'], style: EnemyAnimStyle, u: number, t: number, phase: number) {
  const guard = 1 - smooth(u, 0, 0.24) + smooth(u, 0.78, 1);
  const [x, y, z, bx, by, bz] = guards[weapon];
  const lift = Math.sin(t * (1.96 + 0.38 * (phase - 1)) - 0.36);
  const rock = Math.sin(t * 1.19 + 0.7),
    wrist = Math.sin(t * 2.05 - 1.1);
  const heavy = weapon === 'bigclub' || weapon === 'club';
  const magic = style === 'cast';
  const reach = style === 'charge' || style === 'sweep';
  const coil = smooth(u, 0.08, 0.38) * (1 - smooth(u, 0.41, 0.58));
  const drive = smooth(u, 0.42, 0.6) * (1 - smooth(u, 0.71, 0.99));
  p.rx = lerp(p.rx, x + 0.05 * rock, guard);
  p.ry = lerp(p.ry, y + 0.043 * lift + 0.024 * rock, guard);
  p.rz = lerp(p.rz, z + 0.054 * wrist, guard);
  p.lx = lerp(p.lx, (heavy ? 0.32 : 0.39) - 0.061 * rock, guard);
  p.ly = lerp(p.ly, (weapon === 'drum' ? 1.25 : heavy ? 0.98 : 1.2) - 0.066 * wrist, guard);
  p.lz = lerp(p.lz, (heavy ? 0.23 : 0.43) - 0.041 * lift, guard);
  p.elbow = lerp(p.elbow, -0.42 + 0.14 * wrist, guard);
  p.bx = lerp(p.bx, bx + 0.09 * wrist, guard);
  p.by = lerp(p.by, by + 0.054 * rock, guard);
  p.bz = lerp(p.bz, bz - 0.08 * lift, guard);

  // Unwind the pelvis before the upper body. Carry the free shoulder
  // higher for a cast and drop onto the front knee for a heavy blow.
  p.hip += 0.14 * coil - 0.23 * drive;
  p.twist += 0.17 * coil - 0.15 * drive;
  p.pitch += 0.12 * Math.sin(Math.PI * smooth(u, 0, 0.36)) - 0.08 * coil + (reach ? 0.19 : 0.12) * drive;
  p.drop -= (magic ? 0.018 : 0.061) * coil + (heavy ? 0.077 : 0.051) * drive;
  p.lift += 0.08 * coil;
  p.foot += 0.072 * Math.sin(Math.PI * smooth(u, 0.34, 0.6));
  if (magic) {
    p.ly -= 0.28 * coil;
    p.lx += 0.17 * coil;
    p.lz += 0.12 * drive;
  }
}
