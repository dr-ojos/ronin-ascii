// Local coordinates in metres. The original disc meets the pass at t = 0.
// The western and eastern branches curve out of the same fork in the ravine.
import { MathUtils } from 'three';
import type { Camp, EnemyKind, XZ } from './types';
const { smoothstep: smooth, lerp, clamp } = MathUtils;
export const GATE_Z = -1250;
export const gatePost = { x: 0, z: GATE_Z + 6 };
export const eclipseAltar = { x: 3.6, z: GATE_Z + 8.5 };
export const altarDistance = (p: XZ) => Math.hypot(p.x - eclipseAltar.x, p.z - eclipseAltar.z);
export const GATE_RADIUS = 30;
export function opensEclipseGate(kind: EnemyKind, camp: Camp, at: XZ) {
  return kind === 'wezaemonOscuro' && camp.eclipseGuard === true
    && Math.hypot(at.x, at.z - GATE_Z) <= GATE_RADIUS;
}
export const NORTH_END = -1374;
export const northRoad = (t: number) => (5.2 * Math.sin(t * .066) - 2.9 * Math.sin(t * .113))
  * smooth(Math.abs(t), 5, 30) * (1 - smooth(t, 63, 92));
export const sideRoad = (x: number) => 55 + 0.37 * Math.abs(x) + 5 * Math.sin(.114 * x);
export function trackDistance(x: number, t: number) {
  const main = Math.hypot(x - northRoad(t), Math.max(0, t - 114, -t - 147));
  return Math.min(main, Math.hypot(t - sideRoad(x), Math.max(0, Math.abs(x) - 89)) * 1.3);
}
export const northWidth = (t: number) => 3.7 + smooth(t, 3, 59) * 109 - smooth(t, 89, 130) * 29;
export const inValley = (x: number, z: number) => z <= GATE_Z && z >= NORTH_END && Math.abs(x) <= northWidth(GATE_Z - z);
export function worldEdge(p: XZ, radius: number, open: boolean) {
  if (!open && Math.abs(p.x) < 4.5) p.z = Math.max(p.z,GATE_Z+.82);
  const d = Math.hypot(p.x, p.z);
  if (d <= radius) return;
  if (open && p.z < GATE_Z + 1) {
    const width = northWidth(GATE_Z - p.z);
    if (Math.abs(p.x) <= width || (p.z < GATE_Z - 4 && Math.abs(p.x) < 120)) {
      p.z = Math.max(NORTH_END, p.z);
      const w = northWidth(GATE_Z - p.z);
      p.x = clamp(p.x, -w, w);
      return;
    }
  }
  p.x *= radius / d; p.z *= radius / d;
}

export function northHeight(x: number, z: number, original: number, noise: number) {
  const t = GATE_Z - z, ax = Math.abs(x);
  const side = t < 0 ? Math.max(0, Math.abs(x - northRoad(t)) - 7 - .13 * -t) : Math.max(0, ax - northWidth(t) - 4);
  const rim = Math.max(side, t - 126);
  const blend = smooth(t, -160, -106) * (1 - smooth(rim, 8, 31));
  const slope = 2.5 + 6 * smooth(t, -95, -10) + 3 * smooth(t, 50, 90);
  const basin = slope + (noise - .5) * 3.6 * smooth(trackDistance(x,t), 4, 18);
  return lerp(original, basin + smooth(rim, 0, 19) * (15 + noise * 15), blend);
}
// Cut a sunken trail into the denser part of the height field. Its dark wheel
// furrows share a distance coordinate with the wet soil in the terrain shader.
export function cutRoad(d: number) {
  return -.53 * (1 - smooth(d, 2.35, 5.3)) - .083 * (1 - smooth(Math.abs(d - 1.02), .08, .39));
}
export function eclipseWeight(x: number, z: number) {
  return smooth(GATE_Z - z, -80, -8) * (1 - smooth(Math.abs(x), northWidth(GATE_Z-z) + 18, northWidth(GATE_Z-z) + 57));
}
