import { MathUtils, Quaternion, Vector3 } from 'three';
import type { XZ } from './types';

const { clamp, smoothstep } = MathUtils;

// The hand reverses first on steel. The shoulders follow, then settle past neutral.
// Use simulation time so both ends of the blow slow down together during hit stop.
function pulse(age: number, peak: number, end: number) {
  return smoothstep(age, 0, peak) * (1 - smoothstep(age, peak, end));
}

export class BodyMotion {
  private struckAt = -Infinity;
  private hurtAt = -Infinity;
  private side = 0;
  private force = 0;
  private blocked = false;
  private direction = 0;
  private severity = 0;
  private pose = { pitch: 0, roll: 0, twist: 0, sink: 0, recoil: 0, deflect: 0 };

  // Once per strike, regardless of how many targets the blade crosses.
  contact(time: number, side: number, blocked: boolean, heavy: boolean, critical: boolean) {
    this.struckAt = time;
    this.side = side;
    this.blocked = blocked;
    this.force = blocked ? 1 : heavy ? .57 : critical ? .42 : .25;
  }

  hurt(time: number, direction: number, fraction: number, absorbed: boolean) {
    this.hurtAt = time;
    this.direction = direction;
    this.severity = absorbed ? .32 : clamp(.64 + 2.2 * fraction, .64, 1.25);
  }

  reset() {
    this.struckAt = this.hurtAt = -Infinity;
  }

  sample(time: number, facing: number) {
    const t = time - this.struckAt, h = time - this.hurtAt;
    if ((t < 0 || t >= .24) && (h < 0 || h >= .44)) return;
    const pose = this.pose;
    const shock = this.force * pulse(t, .027, this.blocked ? .19 : .115);
    const shoulder = this.force * (pulse(t, .05, .175) - .16 * pulse(t - .13, .05, .11));
    const hurt = this.severity * (pulse(h, .075, .30) - .18 * pulse(h - .23, .09, .21));
    const x = Math.sin(this.direction - facing) * hurt, z = Math.cos(this.direction - facing) * hurt;
    pose.pitch = z * .36 - shoulder * .14;
    pose.roll = -x * .32 + this.side * shoulder * .065;
    pose.twist = this.side * shoulder * .21 + x * .16;
    pose.sink = this.severity * pulse(h, .125, .38) * .075 + shoulder * .032;
    pose.recoil = shock + .55 * hurt;
    pose.deflect = this.side * shock;
    return pose;
  }
}

export const heroMotion = new BodyMotion();
export type ImpactPose = NonNullable<ReturnType<BodyMotion['sample']>>;
const recoilRotation = new Quaternion(), recoilAxis = new Vector3();

// Apply to both targets before solving the arms. Never displace the physical root.
export function recoilGrip(hit: ImpactPose | undefined, pos: Vector3, q: Quaternion) {
  if (!hit) return;
  pos.z -= .105 * hit.recoil;
  pos.y += .065 * hit.recoil;
  pos.x += .055 * hit.deflect;
  q.premultiply(recoilRotation.setFromAxisAngle(recoilAxis.set(1, 0, 0), -.23 * hit.recoil));
  q.premultiply(recoilRotation.setFromAxisAngle(recoilAxis.set(0, 1, 0), .28 * hit.deflect));
}

// Acceleration with an exact integral for travel, even on a long frame.
// Releasing input stops immediately. Dashes and authored lunges bypass this.
export class GroundStride {
  private speed = 0;
  private x = 0;
  private z = 0;
  reset() { this.speed = 0; }
  advance(direction: XZ, target: number, dt: number) {
    const alignment = clamp(this.x * direction.x + this.z * direction.z, 0, 1);
    const start = Math.min(target, Math.max(target * .38, this.speed * alignment));
    this.x = direction.x;
    this.z = direction.z;
    const change = (target - start) * -Math.expm1(-dt * 18);
    this.speed = start + change;
    return target * dt - change / 18;
  }
}

// Ignore cliffs and ground beneath a roof. The physical floor remains authoritative.
export function footHeight(surface: number, base: number) {
  const delta = surface - base;
  return clamp(delta, -.16, .18) * (1 - smoothstep(Math.abs(delta), .20, .40));
}
