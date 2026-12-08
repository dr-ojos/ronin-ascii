// Timing of the player's cuts: the avatar holds the wind-up, snaps through the swing and freezes
// on the impact before recovering. It remaps attack progress, so every channel (weapon keys,
// twist, lean, spin, rise, blade trails) follows the same rhythm. Impact times stay fixed points,
// so the blade still meets the target exactly when player.ts resolves the hit.

/** impact times (attack progress 0..1) of the move in progress, set by player.ts */
let impacts: readonly number[] = [];
export function setAttackImpacts(at: readonly number[]) { impacts = at; }

/** 0 = the keyframes' own timing, 1 = full hold/snap */
const PUNCH = 1;
// wind-up: reach the guard fast and settle (to SETTLE of the way at RAISED), creep to TENSE
// while the body holds, then snap into the blow over the last stretch
const RAISED = 0.55, SETTLE = 0.62, COIL = 0.8, TENSE = 0.7;
/** part of the gap between two strikes spent frozen on the first one */
const LINK_HOLD = 0.25;
/** part of the recovery spent frozen on the last impact */
const RECOVER_HOLD = 0.35;

const easeOut = (x: number) => 1 - (1 - x) * (1 - x);
const easeIn = (x: number) => x * x;

function windUp(u: number) {
  if (u < RAISED) return SETTLE * easeOut(u / RAISED);
  if (u < COIL) return SETTLE + (TENSE - SETTLE) * (u - RAISED) / (COIL - RAISED);
  return TENSE + (1 - TENSE) * easeIn((u - COIL) / (1 - COIL));
}
const link = (u: number) => u < LINK_HOLD ? 0 : Math.pow((u - LINK_HOLD) / (1 - LINK_HOLD), 1.6);
const recover = (u: number) => u < RECOVER_HOLD ? 0 : easeOut((u - RECOVER_HOLD) / (1 - RECOVER_HOLD));

/** the progress the avatar should show at raw attack progress `p` */
export function attackPose(p: number, at: readonly number[] = impacts) {
  if (p <= 0 || p >= 1 || !at.length || PUNCH <= 0) return p;
  let from = 0, i = 0;
  while (i < at.length && p > at[i]) from = at[i++];
  const to = i < at.length ? at[i] : 1;
  if (to <= from) return p;
  const u = (p - from) / (to - from);
  const shaped = i === 0 ? windUp(u) : i === at.length ? recover(u) : link(u);
  return from + (to - from) * (u + (shaped - u) * PUNCH);
}
