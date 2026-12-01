// The weight of a hit, shared by the strike code (player.ts), the enemies (enemy-ai.ts) and the camera.
// Built after studying gameplay animators' combat reels and the classic "game feel" talks:
//  - Sakurai's hitstop: attacker and victim freeze together, and while the freeze lasts the victim
//    vibrates along the blow (side to side on the ground), so the stop reads as impact, not as a hiccup
//  - Eiserloh's trauma camera (GDC 2016, "Juicing Your Cameras With Math"): the visible shake is
//    trauma^1.5 driven by smooth noise rather than white noise, with a little roll
//  - the camera of gameplay reels (Artur Hwang, Arthur Muñoz): it rides the weight of the cut, jolting
//    along the blow and punching in on the heavy ones before springing back
// Everything here runs on real time, so it keeps moving through hitstop and slow motion.
import * as THREE from 'three';
import type { Enemy } from './types';

const now = () => performance.now() / 1000;

// ---------------------------------------------------------------- the victim's shake
interface Shake { t0: number; x: number; z: number; amp: number }
const shakes = new WeakMap<Enemy, Shake>();
const applied = new WeakMap<Enemy, { x: number; z: number }>();

/** the blow landed on `en`, travelling along (dirX, dirZ): it vibrates along it for a moment */
export function hitShake(en: Enemy, dirX: number, dirZ: number, amp: number) {
  const l = Math.hypot(dirX, dirZ) || 1;
  const prev = shakes.get(en), carry = prev ? prev.amp * Math.exp(-(now() - prev.t0) * 11) * 0.5 : 0;
  shakes.set(en, { t0: now(), x: dirX / l, z: dirZ / l, amp: Math.min(0.24, amp + carry) });
}

/** before the enemy's logic runs: take last frame's shake back out of its position */
export function unshakeEnemy(en: Enemy) {
  const o = applied.get(en);
  if (!o || (!o.x && !o.z)) return;
  en.g.position.x -= o.x; en.g.position.z -= o.z;
  o.x = o.z = 0;
}

/** after the enemy's logic: offset it along the blow, alternating sides like the classic fighting games */
export function shakeEnemy(en: Enemy) {
  const s = shakes.get(en);
  if (!s) return;
  const age = now() - s.t0;
  if (age > 0.32) { shakes.delete(en); return; }
  const v = s.amp * Math.exp(-age * 10) * Math.cos(age * Math.PI * 2 * 24);
  let o = applied.get(en);
  if (!o) applied.set(en, o = { x: 0, z: 0 });
  o.x = s.x * v; o.z = s.z * v;
  en.g.position.x += o.x; en.g.position.z += o.z;
}

// ---------------------------------------------------------------- the camera
const kick = new THREE.Vector3(), kickV = new THREE.Vector3();
let punch = 0, punchV = 0, last = now();

/** jolt the camera along the blow (world xz direction); `strength` is an impulse in m/s */
export function cameraKick(dirX: number, dirZ: number, strength: number) {
  const l = Math.hypot(dirX, dirZ) || 1;
  kickV.x += dirX / l * strength; kickV.z += dirZ / l * strength;
  kickV.y -= strength * 0.35;   // and a little down, as if the ground took the weight
}
/** push the camera in towards the action for a beat (impulse in m/s along the view) */
export function cameraPunch(strength: number) { punchV += strength; }

/** smooth 1D noise in -1..1 from a few incommensurate sines: continuous, never jittery */
const wobble = (t: number, s: number) =>
  Math.sin(t * 1.0 + s) * 0.5 + Math.sin(t * 2.31 + s * 1.7) * 0.3 + Math.sin(t * 4.13 + s * 2.9) * 0.2;

/** camera.ts, once the shot is framed: add the trauma shake, the kick and the punch-in */
export function applyCameraFeel(camera: THREE.Camera, trauma: number) {
  const t = now(), dt = Math.min(0.05, Math.max(0, t - last));
  last = t;
  // critically-damped-ish springs back to rest
  const K = 210, C = 2 * Math.sqrt(K) * 0.62;
  kickV.addScaledVector(kick, -K * dt).multiplyScalar(Math.max(0, 1 - C * dt));
  kick.addScaledVector(kickV, dt);
  punchV += -K * 0.6 * punch * dt; punchV *= Math.max(0, 1 - C * 0.8 * dt);
  punch += punchV * dt;
  camera.position.add(kick);
  if (punch) camera.translateZ(-punch);
  const tr = Math.min(1, Math.max(0, trauma));
  if (tr <= 0) return;
  const amt = Math.pow(tr, 1.5), f = t * 23;
  camera.translateX(wobble(f, 0.0) * amt * 0.42);
  camera.translateY(wobble(f, 7.3) * amt * 0.42);
  camera.rotateZ(wobble(f * 0.8, 3.1) * amt * 0.035);
}

export function resetHitFeel() { kick.set(0, 0, 0); kickV.set(0, 0, 0); punch = punchV = 0; }
