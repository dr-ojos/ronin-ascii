// Fixed-distance samples in world space. Interpolate across slow frames and
// corners instead of rebuilding the wake along the current facing direction.
// Let even a walking stride extend beyond Jin's cape.
export const AURA_LIFE = .65;
export const AURA_STEPS = 112;
const spacing = .08;
type Point = { x: number; y: number; z: number };

export class AuraPath {
  readonly samples = new Float32Array(AURA_STEPS * 4);
  count = 0;
  private head = 0;
  private x = 0;
  private y = 0;
  private z = 0;
  private gap = spacing;
  private last = -1;

  clear() {
    this.head = this.count = 0;
    this.gap = spacing;
    this.last = -1;
  }

  advance(p: Point, time: number, moving: boolean) {
    const dt = time - this.last;
    const dx = p.x - this.x, dy = p.y - this.y, dz = p.z - this.z;
    const distance = Math.hypot(dx, dz);
    if (this.last < 0 || dt < 0 || dt > .25 || distance > .15 + dt * 22 || Math.abs(dy) > 2) {
      this.clear();
    } else if (moving && dt > 0 && distance > .001) {
      for (; this.gap <= distance; this.gap += spacing) {
        const u = this.gap / distance;
        const k = 4 * this.head;
        this.samples[k] = this.x + dx * u;
        this.samples[k + 1] = this.y + dy * u;
        this.samples[k + 2] = this.z + dz * u;
        this.samples[k + 3] = this.last + dt * u;
        this.head = (this.head + 1) % AURA_STEPS;
        if (this.count < AURA_STEPS) this.count++;
      }
      this.gap -= distance;
    } else if (!moving) this.gap = spacing;
    while (this.count && time - this.samples[this.offset(this.count - 1) + 3] >= AURA_LIFE) this.count--;
    this.x = p.x; this.y = p.y; this.z = p.z; this.last = time;
  }

  /** Offset of a sample counting backwards from the most recent. */
  offset(i: number) { return 4 * ((this.head + AURA_STEPS - 1 - i) % AURA_STEPS); }
}
