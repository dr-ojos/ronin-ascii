import { Group, type Vector3 } from 'three';
import { impactRing } from './fx';
import { spray } from './particles';
import { addVfxProp, mandalaTex, spawnGroundSeal } from './vfx-art';

const cyan = 0x00faff;

export function veilMist(p: Vector3, yaw: number, returning: boolean, k = 1) {
  impactRing(p, returning ? cyan : 0xff2047, 5 * k);
  const center = p.clone();
  for (let i = -2; i <= 2; i++) {
    center.set(p.x + i * k * Math.sin(yaw), p.y + 2.15 * k, p.z + i * k * Math.cos(yaw));
    spray('smoke', center, 0x20162c, 9, 2.3 * k, 1.85 * k, { color2: 0x344668, jitter: .95 * k, life: .76, grow: 1.45, gravity: -k });
    spray('streak', center, cyan, 13, 4 * k, .17 * k, { color2: returning ? 0xeaffff : 0xff1848, jitter: 1.1 * k, life: .68, gravity: -3 * k });
  }
}

// Two threads of light twist through the shadow. Sample by distance, independent of frame rate.
export function veilTrail(from: Vector3, to: Vector3, life: number, k = 1) {
  const start = from.clone(), end = to.clone(), point = start.clone();
  const strand = point.clone();
  const across = end.clone().sub(start).setY(0).normalize();
  const steps = Math.min(205, Math.ceil(start.distanceTo(end) / (.073 * k)));
  let next = 0;
  addVfxProp(new Group(), [], life, p => {
    const progress = .5 - .5 * Math.cos(Math.PI * p.t / life);
    while (next < steps * progress) {
      const u = ++next / steps, arc = Math.sin(Math.PI * u), twist = u * Math.PI * 4;
      point.lerpVectors(start, end, u);
      point.y += k * (2.15 * (1 - u) + 2.1 * arc + .16);
      spray('smoke', point, 0x160e25, 1, .55 * k, 1.1 * k, { life: .68, gravity: -k, grow: 1.3 });
      for (let sign = -1; sign <= 1; sign += 2) {
        const r = sign * arc * .56 * k;
        strand.copy(point);
        strand.x += across.z * r * Math.sin(twist);
        strand.z -= across.x * r * Math.sin(twist);
        strand.y += r * Math.cos(twist);
        spray('glow', strand, sign > 0 ? cyan : 0x9974ff, 1, .22 * k, .64 * k, { life: .47, gravity: 0 });
      }
    }
  });
}

export function veilMark(p: Vector3, k = 1) {
  spawnGroundSeal(p, mandalaTex, cyan, { size: 6.8 * k, spin: -2.3, life: 1.5, opacity: .93 });
  // Rising sparks keep the warning visible in tall grass.
  spray('streak', p, cyan, 56, 1.3 * k, .13 * k, { jitter: 1.5 * k, lift: 3.1, gravity: -3 * k, life: 1.1, color2: 0xeeffff });
}
