// The pact keeps the cursed swordsman's timing and reach, with cyan steel and a blood-red spark.
import * as THREE from 'three';
import { canTargetHostile, enemies } from './enemies';
import { shieldRadius } from './calamity-ward';
import { collide } from './physics';
import { panOf, sfx } from './sfx';
import { shidenAfterimage, shidenDash, shidenDashCut, shidenGlint, type Palette } from './shiden-fx';
import { CROSS_REACH, IAI_RANGE, inJudgment } from './shadow-shiden-arts';
import type { ArtBody, ArtHit } from './shadow-shiden';
import type { Enemy } from './types';

export const CURSED: Palette = {
  core: 0xf6ffff, mid: 0x00efff, edge: 0x6235ff, spark: 'plasma', accent: 0xff2349, accentSpark: 'filament'
};

// Sample the same colliders as the companion, including thin walls and the world boundary.
export function freeLane(origin: THREE.Vector3, yaw: number, distance: number, radius: number) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), probe = { x: 0, z: 0 };
  let length = 0;
  while (length < distance) {
    const next = Math.min(distance, length + .22);
    const x = probe.x = origin.x + fx * next, z = probe.z = origin.z + fz * next;
    collide(probe, radius);
    if (Math.abs(probe.x - x) + Math.abs(probe.z - z) > .001) break;
    length = next;
  }
  return length;
}

export function clearCut(from: THREE.Vector3, to: THREE.Vector3) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
  return freeLane(from, Math.atan2(dx, dz), d, .12) >= d;
}

function underCross(e: Enemy, at: THREE.Vector3, fx: number, fz: number) {
  const dx = e.g.position.x - at.x, dz = e.g.position.z - at.z;
  return inJudgment(dx * fx + dz * fz, dx * fz - dz * fx, shieldRadius(e) || .4 * e.scale);
}

// Prefer the centre that catches the most enemies while keeping the original prey in the cross.
// Only score a local group once per special, never during pursuit or recovery.
export function judgmentTarget(c: ArtBody, prey: Enemy) {
  const pool = enemies.filter(e => canTargetHostile(e) && e.state !== 'return' &&
    e.g.position.distanceToSquared(prey.g.position) <= (CROSS_REACH * 2 + 2) ** 2);
  let best: Enemy | null = null, count = 1;
  for (const e of pool) {
    const at = e.g.position, dx = at.x - c.pos.x, dz = at.z - c.pos.z;
    if (dx * dx + dz * dz > IAI_RANGE ** 2) continue;
    const yaw = Math.atan2(dx, dz), fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (!underCross(prey, at, fx, fz)) continue;
    let n = 0;
    for (const other of pool) if (underCross(other, at, fx, fz)) n++;
    if (n > count && clearCut(c.pos, at)) { best = e; count = n; }
    if (count === pool.length) break;
  }
  return { best, count };
}

export function roninDistance(c: ArtBody) {
  const e = c.target;
  if (!e || !canTargetHostile(e) || e.state === 'return') return Infinity;
  const p = e.g.position;
  return Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
}

export function castJudgment(c: ArtBody, power: number, hit: ArtHit) {
  const distance = roninDistance(c);
  if (!c.target || distance > IAI_RANGE + .5 || !clearCut(c.pos, c.target.g.position)) return;
  const at = c.target.g.position.clone(), fx = Math.sin(c.face), fz = Math.cos(c.face);
  for (const yaw of [c.face, c.face + Math.PI / 2]) {
    const start = at.clone();
    start.x -= Math.sin(yaw) * CROSS_REACH;
    start.z -= Math.cos(yaw) * CROSS_REACH;
    shidenDash('neon', start, yaw, 2 * CROSS_REACH, .085, .78, CURSED);
  }
  shidenGlint(at.clone().setY(at.y + .9), CURSED, 2.3);
  for (const e of enemies) {
    if (!canTargetHostile(e) || e.state === 'return') continue;
    if (underCross(e, at, fx, fz) && clearCut(at, e.g.position))
      hit(e, power, at, { knock: -4, stun: 1.15 });
  }
  sfx.taiko(.6);
}

// Each pass owns its hit list. Resolve contact during travel, independently of the lifetime of the FX.
export function drawThrough(c: ArtBody, duration: number, power: number, hit: ArtHit,
  tone = CURSED, width = 1, past = 1.85) {
  const origin = c.pos.clone(), yaw = c.face, sc = c.def.scale;
  const want = Math.min(IAI_RANGE, roninDistance(c)) + past;
  const length = freeLane(origin, yaw, want, c.def.radius);
  const fx = Math.sin(yaw), fz = Math.cos(yaw), cut = new Set<Enemy>();
  shidenDash('neon', origin, yaw, length, duration, sc, tone);
  shidenAfterimage(origin, yaw, 1, tone.mid);
  if (past > 0) shidenDashCut(tone, origin, yaw, length, sc, duration * .68, false);
  sfx.dash();
  const start = origin.clone();
  let traveled = 0;
  return (dt: number) => {
    const step = Math.min(length - traveled, length * dt / duration);
    if (step <= 0) return;
    start.copy(c.pos);
    if (freeLane(start, yaw, step, c.def.radius) < step) { traveled = length; return; }
    c.pos.x += fx * step;
    c.pos.z += fz * step;
    traveled += step;
    let n = 0;
    for (const e of enemies) {
      if (cut.has(e) || !canTargetHostile(e) || e.state === 'return') continue;
      const dx = e.g.position.x - start.x, dz = e.g.position.z - start.z;
      const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (along < -.4 || along > step + (past < 0 ? 1.2 : .35) || side > width + (shieldRadius(e) || .4 * e.scale)) continue;
      if (!clearCut(start, e.g.position)) continue;
      if (hit(e, power, start, { knock: past > 0 ? 1.4 : 4.8, stun: 1.1 })) { cut.add(e); n++; }
    }
    if (n) sfx.hit({ heavy: true, pan: panOf(c.pos.x, c.pos.z), count: n });
  };
}
