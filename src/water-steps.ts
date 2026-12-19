// Match the running clip's 2.75 m cycle and 2.85 cycles/s ceiling. Measure
// actual travel after collisions, so pushing into a wall makes no sound.
export function waterSteps() {
  let travel = 0, delay = 0, side = 1, wet = false;
  return (dt: number, distance: number, contact: boolean, landing: boolean) => {
    delay = Math.max(0, delay - dt);
    if (!contact) { wet = false; travel = 0; return 0; }
    if (landing) { delay = .17; travel = 0; wet = true; return 0; }
    if (distance < dt * .15 || !dt) { travel = 0; wet = false; return 0; }
    travel += distance;
    const first = !wet;
    wet = true;
    if (delay > 0 || (!first && travel < 1.375)) return 0;
    travel = first ? 0 : Math.min(.25, travel - 1.375);
    delay = .17;
    side *= -1;
    return side;
  };
}
