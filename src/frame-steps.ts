// Keep physics in its original stable range. A slow frame can cover up to
// three steps, but a suspended tab must never replay seconds of combat.
const MAX_STEP = 0.05;
const MAX_STEPS = 3;

export function advanceFrame(elapsed: number, active: boolean, step: (seconds: number, realSeconds: number) => number) {
  const count = active ? Math.min(MAX_STEPS, Math.max(1, Math.ceil(elapsed / MAX_STEP))) : 1;
  const realSeconds = elapsed / count;
  const seconds = Math.min(MAX_STEP, realSeconds);
  let total = 0;
  for (let i = 0; i < count; i++) total += step(seconds, realSeconds);
  return total;
}
