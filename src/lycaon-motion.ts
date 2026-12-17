// One unit is the flight time. Zero is push-off and 1 is forepaw contact.
// Each joint has its own timing so momentum travels through the skeleton.
type Key = [number, number];
function track(...keys: Key[]) {
  const slope = keys.map(([t, v], i) => {
    if (i === 0 || i === keys.length - 1) return 0;
    const left = (v - keys[i - 1][1]) / (t - keys[i - 1][0]);
    const right = (keys[i + 1][1] - v) / (keys[i + 1][0] - t);
    return left * right > 0 ? 2 * left * right / (left + right) : 0;
  });
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [end, b] = keys[i];
      if (t > end) continue;
      const [start, a] = keys[i - 1], d = end - start, u = (t - start) / d;
      return a + (b - a) * u * u * (3 - 2 * u)
        + d * u * (1 - u) * ((1 - u) * slope[i - 1] - u * slope[i]);
    }
    return keys[keys.length - 1][1];
  };
}

export const pounce = {
  // Compress the haunches, extend up and forward, then absorb the landing through the chest.
  pelvis: track([-.43, 0], [-.17, -.24], [.06, .025], [.55, .045], [.93, .08], [1.24, -.19], [1.58, .025], [2, 0]),
  thrust: track([-.43, 0], [-.2, -.16], [.13, .055], [.58, -.015], [1.16, .14], [1.8, 0]),
  pitch: track([-.43, 0], [-.26, .13], [.065, -.25], [.49, -.025], [.92, .29], [1.09, .33], [1.38, -.055], [1.84, 0]),
  neck: track([-.43, 0], [-.16, -.08], [.33, .16], [.86, .11], [1.15, -.055], [1.62, 0]),
  nod: track([-.43, 0], [-.14, -.12], [.42, .035], [.91, .19], [1.14, .25], [1.47, -.1], [1.93, 0]),
  gape: track([-.43, 0], [.12, .37], [.58, .75], [.87, .09], [1.2, .26], [1.95, 0]),
  tail: track([-.43, 0], [-.14, -.29], [.37, .17], [.98, .69], [1.48, -.24], [1.86, .08], [2.3, 0]),
  // The leading wrists fold under the chest, open for the catch and brace on contact.
  foreZ: track([-.31, 0], [-.06, .065], [.18, -.19], [.63, .56], [.91, .39], [1.09, .14], [1.42, .1], [1.78, 0]),
  foreY: track([-.12, 0], [.21, .4], [.58, .31], [.81, .075], [.985, 0], [1.37, 0], [1.54, .09], [1.75, 0]),
  wrist: track([-.1, 0], [.16, .91], [.53, -.54], [.76, -.34], [.985, 0], [1.38, 0], [1.55, .17], [1.74, 0]),
  // The hind legs push off last, stream behind, then gather underneath the pelvis.
  rearZ: track([-.08, 0], [.32, -.62], [.57, -.48], [1.04, .38], [1.28, .21], [1.77, 0]),
  rearY: track([0, 0], [.32, .32], [.64, .24], [.94, .39], [1.23, 0], [1.36, 0], [1.56, .095], [1.78, 0]),
  ankle: track([0, 0], [.28, 1.05], [.69, .71], [1.04, -.21], [1.23, 0], [1.38, 0], [1.55, .17], [1.78, 0]),
};

export function flightHeight(t: number) {
  return Math.max(0, 4 * t * (1 - t)) * .65;
}

// A paw sweeps back at ground speed during stance, then lifts and swings forward.
// During a gallop the rear pair leads and the front pair receives the weight.
export function pawCycle(phase: number, gallop: boolean, front: boolean, side: number, running = 0) {
  if (running <= 0 || gallop) return pawPose(phase, gallop, front, side);
  const run = pawPose(phase, true, front, side);
  if (running >= 1) return run;
  const walk = pawPose(phase, false, front, side);
  const mix = (a: number, b: number) => a + (b - a) * running;
  return {
    z: mix(walk.z, run.z), lift: mix(walk.lift, run.lift), flex: mix(walk.flex, run.flex),
    load: mix(walk.load, run.load), heel: mix(walk.heel, run.heel),
  };
}

function pawPose(phase: number, gallop: boolean, front: boolean, side: number) {
  const offset = gallop ? (front ? .49 : 0) + side * .067 : (front === (side > 0) ? .5 : 0);
  const f = phase + offset - Math.floor(phase + offset);
  const stance = gallop ? .28 : .54;
  if (f <= stance) {
    const u = f / stance;
    return { z: .5 - u, lift: 0, flex: 0, load: Math.sin(Math.PI * u) ** 2, heel: u ** 4 * (5 - 4 * u) };
  }
  const swing = (f - stance) / (1 - stance);
  const arc = Math.sin(Math.PI * swing) ** 2, early = Math.cos(Math.PI * swing);
  // Preserve ground velocity at both ends. The wrist folds before the paw
  // passes under the chest, then extends in advance of touchdown.
  const z = swing * swing * (3 - 2 * swing) - .5
    - (1 - stance) / stance * swing * (1 - swing) * (1 - 2 * swing);
  return { z, lift: arc * (1 + .24 * early), flex: arc * (early + .18), load: 0, heel: (1 - swing) ** 4 * (1 + 4 * swing) };
}

// Bias the ankle behind the line of the leg. Blend toward the body axis as
// the paw gathers under the belly, where small shifts would flip the joint.
export function hockAngle(extension: number, line: number, load: number) {
  const reach = Math.max(0, Math.min(1, (extension - .38) / .61));
  const follow = reach * (2 - reach);
  return line * follow + (1.14 + .12 * load) * (1 - reach * reach);
}

// The companion's hit lands at zero, between its windup and recovery.
// Swing across the target and roll the wrist before replanting the pads.
export const lionStrike = {
  load: track([-1,0],[-.42,1],[0,.29],[.36,.58],[1,0]),
  reach: track([-1,0],[-.48,-.11],[0,.19],[.26,.21],[1,0]),
  twist: track([-1,0],[-.35,-.24],[0,.19],[.27,.28],[1,0]),
  raise: track([-1,0],[-.55,.28],[-.21,1],[.18,1],[1,0]),
  across: track([-1,.24],[-.36,.71],[0,.045],[.28,-.18],[1,.24]),
  height: track([-1,.27],[-.34,1.03],[0,.88],[.42,.53],[1,.27]),
  forward: track([-1,.32],[-.46,.53],[0,1.096],[.26,.96],[1,.32]),
  wrist: track([-1,0],[-.42,.59],[0,-.34],[.42,.48],[1,0]),
};
