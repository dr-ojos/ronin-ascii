// Keyframed attack choreography for the oni warriors (rig.ts createOniWarrior).
// One continuous timeline per attack: u 0 → 0.5 is the wind-up (gather, coil, the hang before the blow),
// 0.5 → 0.75 the strike (impact, follow-through) and 0.75 → 1 the recovery back to the guard. The keys are
// joined with a Catmull-Rom curve, so the motion never stops dead on a key: it accelerates into the blow and
// carries through it. Positions are in the oni's own space (before its scale), x mirrored by the weapon side.
import type { EnemyAnimStyle } from './types';

/** a sampled pose. rx/hip/twist are multiplied by -side, lx by +side when applied */
export interface OniPose {
  rx: number; ry: number; rz: number;      // right (weapon) hand target
  lx: number; ly: number; lz: number;      // left hand target
  lw: number;                              // how much the left hand joins in
  hip: number; twist: number;              // hips lead, the chest follows
  pitch: number; lift: number;             // forward bend of the spine, weapon shoulder raised
  drop: number;                            // the body sinks into the blow
  elbow: number;                           // the weapon elbow: up on the coil, down on the cut
  step: number; foot: number;              // the lead foot steps forward (0..1) and lifts on the way
  bx: number; by: number; bz: number;      // where the weapon points (bx multiplied by -side)
}
const FIELDS = ['rx', 'ry', 'rz', 'lx', 'ly', 'lz', 'lw', 'hip', 'twist', 'pitch', 'lift', 'drop', 'elbow', 'step', 'foot', 'bx', 'by', 'bz'] as const;
type Key = [u: number, ...values: number[]];

//                 rx    ry    rz     lx    ly    lz    lw   hip   twist pitch lift  drop   elbow step foot  bx    by    bz
const GUARD = [    .38, 1.06,  .34,   .32, 1.14,  .38,  .45,  0,    0,    0,    0,    0,    -.45,  0,   0,   -.1,  .45,  .88];
const k = (u: number, ...v: number[]): Key => [u, ...v];
const guard = (u: number, step = 0): Key => { const g = GUARD.slice(); g[13] = step; return [u, ...g]; };

export const ONI_ATTACKS: Record<EnemyAnimStyle, Key[]> = {
  overhead: [
    guard(0),
    k(.14,  .30, 1.32,  .22,   .30, 1.30,  .36,  .5,   .04,  .06,  .08,  .06, -.035,  0,    0,   0,    0,  0.8,  0.5),
    k(.40,  .24, 2.24, -.30,   .28, 1.64,  .30,  .6,   .14,  .24, -.32,  .28, -.06,   .1,   0,   0,    0, 0.45, -0.9),
    k(.50,  .22, 2.30, -.36,   .28, 1.70,  .28,  .6,   .16,  .26, -.36,  .30, -.075,  .1,   0,   0,    0,  0.2, -0.98),
    k(.56,  .14, 1.55,  .55,   .28, 1.30,  .10,  .6,   0,    0,    .20,  .10, -.10,  -.2,   .7,  .06,    0, 0.95,  0.3),
    k(.62,  .08,  .66,  .94,   .28, 1.02, -.20,  .6,  -.16, -.24,  .50,  0,   -.14,  -.45,  1,   0,    0, -0.35, 0.94),
    k(.72,  .04,  .52,  .86,   .28,  .98, -.24,  .55, -.19, -.28,  .56,  0,   -.155, -.45,  1,   0,    0, -0.6,  0.8),
    k(.86,  .20,  .86,  .55,   .30, 1.06,  .20,  .5,  -.08, -.10,  .22,  0,   -.08,  -.45,  1,   0, -0.05,  0.1, 0.99),
    k(.94,  .32,  .98,  .40,   .32, 1.12,  .34,  .47, -.02, -.02,  .06,  0,   -.02,  -.45,  .45, .04, -0.08, 0.35, 0.93),
    guard(1),
  ],
  sweep: [
    guard(0),
    k(.14,  .50, 1.20,  .10,   .34, 1.20,  .40,  .5,   .08,  .14, -.02,  .05, -.03,   0,    0,   0,  0.5,  0.5,  0.7),
    k(.40,  .78, 1.50, -.46,   .40, 1.24,  .44,  .7,   .26,  .50, -.12,  .18, -.06,   .1,   0,   0, 0.75, 0.25, -0.6),
    k(.50,  .80, 1.54, -.50,   .40, 1.24,  .44,  .7,   .28,  .54, -.14,  .20, -.07,   .1,   0,   0,  0.8,  0.2, -0.56),
    k(.56,  .30, 1.28,  .78,   .30, 1.24,  .30,  .7,   0,    .05,  .10,  .08, -.10,  -.15,  .7,  .05,  0.2, 0.05, 0.98),
    k(.62, -.52, 1.12,  .76,   .18, 1.24,  .08,  .7,  -.42, -.78,  .28,  0,   -.13,  -.45,  1,   0, -0.9,    0, 0.45),
    k(.72, -.66, 1.06,  .44,   .14, 1.22,  0,    .6,  -.48, -.90,  .30,  0,   -.14,  -.45,  1,   0, -0.98, -0.1,  0.1),
    k(.86, -.20, 1.06,  .50,   .26, 1.16,  .30,  .5,  -.18, -.30,  .12,  0,   -.07,  -.45,  1,   0, -0.5,  0.2,  0.8),
    k(.94,  .22, 1.06,  .40,   .30, 1.14,  .36,  .47, -.04, -.06,  .03,  0,   -.02,  -.45,  .45, .04, -0.2,  0.4, 0.88),
    guard(1),
  ],
  charge: [
    guard(0),
    k(.14,  .42, 1.00,  .10,   .34, 1.12,  .50,  .6,   .10,  .16,  .12,  0,   -.05,   0,    0,   0,    0,  0.3, 0.95),
    k(.40,  .44,  .94, -.24,   .34, 1.12,  .54,  .75,  .22,  .38,  .34,  0,   -.14,   .1,   0,   0,    0,  0.1, 0.99),
    k(.50,  .46,  .92, -.27,   .34, 1.12,  .56,  .75,  .24,  .40,  .36,  0,   -.15,   .1,   0,   0,    0,  0.1, 0.99),
    k(.54,  .30, 1.08,  .30,   .34, 1.12,  .20,  .75,  0,    0,    .44,  0,   -.16,  -.2,   .6,  .06,    0, 0.05,    1),
    k(.60,  .08, 1.26, 1.02,   .34, 1.12, -.24,  .75, -.24, -.34,  .52,  0,   -.17,  -.45,  1,   0,    0, -0.05,    1),
    k(.72,  .06, 1.22,  .96,   .34, 1.12, -.20,  .7,  -.26, -.36,  .50,  0,   -.17,  -.45,  1,   0,    0, -0.05,    1),
    k(.86,  .20, 1.10,  .60,   .32, 1.12,  .20,  .55, -.10, -.14,  .20,  0,   -.08,  -.45,  1,   0, -0.05,  0.2, 0.98),
    k(.94,  .32, 1.06,  .42,   .32, 1.14,  .34,  .47, -.02, -.03,  .05,  0,   -.02,  -.45,  .45, .04, -0.08, 0.38, 0.92),
    guard(1),
  ],
  // the spin's turn itself is driven by spinAng in rig.ts: these keys only shape the arms and the crouch
  spin: [
    guard(0),
    k(.14,  .48, 1.20,  .06,   .42, 1.18,  .20,  .55,  0,    0,   -.02,  .04, -.03,   0,    0,   0,  0.5,  0.4, 0.75),
    k(.40,  .60, 1.32, -.28,   .54, 1.22, -.18,  .65,  0,    0,   -.10,  .10, -.06,   .1,   0,   0,  0.8, 0.15, -0.55),
    k(.50,  .62, 1.34, -.30,   .54, 1.22, -.18,  .65,  0,    0,   -.12,  .10, -.07,   .1,   0,   0, 0.82, 0.12, -0.55),
    k(.60,  .70, 1.18,  .60,   .54, 1.22, -.18,  .65,  0,    0,    .24,  0,   -.12,  -.45,  .5,  .04, 0.95,    0,  0.3),
    k(.78,  .70, 1.16,  .62,   .54, 1.20, -.14,  .6,   0,    0,    .22,  0,   -.12,  -.45,  .5,  0, 0.95,    0,  0.3),
    k(.90,  .46, 1.08,  .44,   .40, 1.16,  .20,  .5,   0,    0,    .06,  0,   -.04,  -.45,  .2,  .03,  0.4,  0.3, 0.85),
    guard(1),
  ],
  cast: [
    guard(0),
    k(.14,  .40, 1.50,  .20,   .40, 1.50,  .20,  .8,   0,    0,   -.08,  .10, -.02,   0,    0,   0,    0,  0.8,  0.5),
    k(.40,  .44, 2.20,  .08,   .46, 2.06,  .14,  .94,  0,    0,   -.34,  .26, -.04,   .1,   0,   0,    0,    1,  0.1),
    k(.50,  .44, 2.26,  .06,   .46, 2.12,  .12,  .94,  0,    0,   -.38,  .28, -.045,  .1,   0,   0,    0,    1, 0.05),
    k(.55,  .34, 1.80,  .50,   .36, 1.70,  .46,  .94,  0,    0,    0,    .12, -.07,  -.2,   .6,  .05,    0,  0.6,  0.8),
    k(.60,  .22, 1.32,  .86,   .26, 1.28,  .78,  .94,  0,    0,    .28,  0,   -.10,  -.45,  1,   0,    0, -0.2, 0.98),
    k(.75,  .20, 1.26,  .82,   .26, 1.24,  .74,  .9,   0,    0,    .30,  0,   -.11,  -.45,  1,   0,    0, -0.2, 0.98),
    k(.88,  .30, 1.10,  .50,   .30, 1.16,  .50,  .6,   0,    0,    .12,  0,   -.05,  -.45,  .8,  0,    0,  0.2, 0.98),
    k(.95,  .36, 1.07,  .38,   .32, 1.14,  .40,  .47,  0,    0,    .03,  0,   -.01,  -.45,  .3,  .03, -0.05, 0.38, 0.92),
    guard(1),
  ],
};

export function emptyPose(): OniPose {
  const p = {} as OniPose;
  FIELDS.forEach((f, i) => { p[f] = GUARD[i]; });
  return p;
}

/** samples the style's timeline at u (0..1) into out: a Catmull-Rom curve through the keys */
export function sampleOniAttack(style: EnemyAnimStyle, u: number, out: OniPose) {
  const keys = ONI_ATTACKS[style];
  u = Math.min(1, Math.max(0, u));
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= u) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const u1 = k1[0], u2 = k2[0], h = Math.max(1e-4, u2 - u1), t = (u - u1) / h;
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  for (let f = 0; f < FIELDS.length; f++) {
    const j = f + 1, p1 = k1[j], p2 = k2[j];
    // tangents from the neighbouring keys (finite differences over the real spacing), scaled to this span
    const m1 = k0 === k1 ? 0 : (p2 - k0[j]) / Math.max(1e-4, u2 - k0[0]) * h;
    const m2 = k3 === k2 ? 0 : (k3[j] - p1) / Math.max(1e-4, k3[0] - u1) * h;
    out[FIELDS[f]] = h00 * p1 + h10 * m1 + h01 * p2 + h11 * m2;
  }
  return out;
}

/** out = a + (b - a) * w, field by field */
export function mixOniPose(a: OniPose, b: OniPose, w: number, out: OniPose) {
  for (const f of FIELDS) out[f] = a[f] + (b[f] - a[f]) * w;
  return out;
}
export function copyOniPose(src: OniPose, out: OniPose) {
  for (const f of FIELDS) out[f] = src[f];
  return out;
}
