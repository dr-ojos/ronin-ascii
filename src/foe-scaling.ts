// The oni of the world grow with you, as monsters do in Diablo 4: their strength follows your level and
// only your level. What you own never hardens them, so every blade bought or tempered makes you stronger.
// The curves are tuned to the power a ronin of that level usually has (attributes, perks and the gear the
// level puts within reach): a well-equipped warrior still cuts the common oni in about three quarters of the
// blows it took at level 1 and endures about 1.4 times as many, instead of slicing through them as before
// (tools/test-foe-scaling.mjs keeps those bounds).
//
// Pure numbers, no game state: progression.ts applies them to the current level.
/** the gear threat a ronin of `lv` usually carries (0..3): it used to come from what you owned */
export const foeGearAt = (lv: number) => Math.min(3, 0.1 * Math.max(0, lv - 1));
/** how threatening the world is at `lv` (0..3): which reinforcements join a camp and how much a kill is worth */
export const foeRankAt = (lv: number) => lv >= 70 ? 3 : lv >= 45 ? 2 : lv >= 20 ? 1 : 0;
/** life of the oni of `lv`: the common ones follow the expected power of the ronin (×6 at level 50, ×12.8 at 100);
 *  elites, guardians and bosses keep their slower curve and the gear expected at that level (×3.7 and ×7.0) */
export const foeHpAt = (lv: number, elite = false) => {
  const n = Math.max(0, lv - 1);
  return elite ? (1 + 0.024 * n + 0.00014 * n * n) * (1 + 0.16 * foeGearAt(lv)) : 1 + 0.085 * n + 0.00035 * n * n;
};
/** damage of the oni of `lv` (common: ×4 at level 50, ×7.6 at 100; elites and bosses: ×2.6 and ×4.3) */
export const foeDmgAt = (lv: number, elite = false) => {
  const n = Math.max(0, lv - 1);
  return elite ? (1 + 0.016 * n + 0.00007 * n * n) * (1 + 0.11 * foeGearAt(lv)) : 1 + 0.055 * n + 0.00012 * n * n;
};
/** experience a common kill gives at `lv`, as in Diablo 4 where the reward follows the monster's level:
 *  ×1.7 at level 50, ×2.5 at level 100. Against the longer fights of the steeper common curve, the experience
 *  per minute stays within about 10 % of what it was up to level 30 and grows a little beyond (×1.36 at 100),
 *  so the slow road to 100 stays slow; the points of the score and the mon stay as they were */
export const foeXpAt = (lv: number) => 1 + 0.015 * Math.max(0, lv - 1);
export const foeSpeedAt = (lv: number) => {
  const n = Math.max(0, lv - 1);
  return 1 + Math.min(0.24, 0.0024 * n);
};
export const foeWindupAt = (lv: number) => {
  const n = Math.max(0, lv - 1);
  return Math.max(0.76, 1 - 0.0024 * n);
};
export const foeRecoveryAt = (lv: number) => {
  const n = Math.max(0, lv - 1);
  return Math.max(0.72, 1 - 0.0028 * n);
};
