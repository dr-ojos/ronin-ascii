import type { AvatarInput } from './types';

/** A ledge can change the distance to the ground mid-flight. Only actual
 * contact restarts the stride, even after a second impulse or an air dash. */
export class JumpAnimation {
  private blend = 0;
  airborne = false;
  weight = 0;

  update(dt: number, { jumpY = 0, vy = 0 }: AvatarInput) {
    this.airborne = jumpY > 0 || vy > 0;
    this.blend = this.airborne
      ? Math.min(1, this.blend + dt / 0.08)
      : Math.max(0, this.blend - dt / 0.1);
    this.weight = this.blend * this.blend * (3 - 2 * this.blend);
  }
}
