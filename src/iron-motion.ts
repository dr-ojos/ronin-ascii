// One stride runs from heel strike to the next strike of the same foot.
// Distances are in model space, so a summoned Iron takes shorter steps.
export function ironStride(speed: number) {
  return Math.min(5.2, 1.27 + .32 * speed);
}

export function ironStep(phase: number, stride: number) {
  const sprint = Math.min(1, Math.max(0, (stride - 1.4) / 2.8));
  const span = Math.min(.51 * stride, .66 + .43 * sprint);
  const stance = span / stride;
  // During contact the sole retreats by exactly the distance the root advances.
  if (phase < stance) return { reach: span * .5 - phase * stride, lift: 0, pitch: 0, planted: true };
  const t = (phase - stance) / (1 - stance);
  const bend = Math.sin(Math.PI * t);
  // Match velocity at both ends of the swing. Fold the heel back first, then lead with the knee.
  const reach = span * .5 - phase * stride + stride * t * t * (3 - 2 * t);
  const lift = (.19 + .22 * sprint) * bend * bend * (1.25 - .5 * t);
  const pitch = (.5 + .5 * sprint) * bend * bend * (1.6 - 2.25 * t);
  return { reach, lift, pitch, planted: false };
}

// The haft runs along +Y and the ground edge faces -X. Twist around the
// haft *after* aiming it, so the same edge leads both perpendicular cuts.
export function ironCut(horizontal: boolean, release: number, follow: number) {
  return horizontal
    ? { yaw: -1.52 + 1.64*release + .77*follow, pitch: Math.PI/2, roll: Math.PI }
    : { yaw: 0, pitch: -.92 + 2.65*release + .29*follow, roll: Math.PI/2 };
}
