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
/** past level 100 the gear stops growing and the attributes fill up, so the oni only grow a little more:
 *  their curves stay where level 100 left them, times these gentle slopes per level (×1.3 life, ×1.2 damage at 150) */
const PAST_HP = 0.006, PAST_DMG = 0.004;
const past = (lv: number) => Math.max(0, lv - 100);
/** life of the oni of `lv`: the common ones follow the expected power of the ronin (×6 at level 50, ×12.8 at 100);
 *  elites, guardians and bosses keep their slower curve and the gear expected at that level (×3.7 and ×7.0) */
export const foeHpAt = (lv: number, elite = false) => {
  const n = Math.max(0, Math.min(lv, 100) - 1);
  const base = elite ? (1 + 0.024 * n + 0.00014 * n * n) * (1 + 0.16 * foeGearAt(lv)) : 1 + 0.085 * n + 0.00035 * n * n;
  return base * (1 + PAST_HP * past(lv));
};
/** damage of the oni of `lv` (common: ×4 at level 50, ×7.6 at 100; elites and bosses: ×2.6 and ×4.3) */
export const foeDmgAt = (lv: number, elite = false) => {
  const n = Math.max(0, Math.min(lv, 100) - 1);
  const base = elite ? (1 + 0.016 * n + 0.00007 * n * n) * (1 + 0.11 * foeGearAt(lv)) : 1 + 0.055 * n + 0.00012 * n * n;
  return base * (1 + PAST_DMG * past(lv));
};
/** experience a common kill gives at `lv`, as in Diablo 4 where the reward follows the monster's level:
 *  ×1.7 at level 50, ×2.5 at level 100. Against the longer fights of the steeper common curve, the experience
 *  per minute stays within about 10 % of what it was up to level 30 and grows a little beyond (×1.36 at 100),
 *  so the slow road to 100 stays slow (and xpToNext, progression.ts, compounds every level on top); the points of the score and the mon stay as they were */
/*  past level 100 it barely grows (×1.025 at 150) while the oni's life still does, so every level there costs
 *  more minutes of fighting, on top of the steeper xpToNext */
export const foeXpAt = (lv: number) => (1 + 0.015 * Math.max(0, Math.min(lv, 100) - 1)) * (1 + 0.0005 * past(lv));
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

// The power a ronin of each level usually has: attributes spent sensibly (45 % strength, 30 % vigour,
// 25 % temper), the level's perks, and the blade (damage × temper) and armour within reach. Relative to a
// level-1 ronin of 110 life with no guard. tools/test-foe-scaling.mjs holds the curves above against it, and
// Shiden (shiden-power.ts) measures your real power against it.
const BLADE: [number, number][] = [[1, 1], [10, 1.4], [20, 2.2], [30, 3.2], [50, 4.2], [70, 4.6], [85, 5.8], [100, 7.2]];
const ARMOUR: [number, number, number][] = [[1, 0, 0], [10, 28, 0.12], [20, 55, 0.22], [30, 95, 0.32], [50, 130, 0.38], [70, 150, 0.42], [100, 170, 0.45]];
const along = <T extends number[]>(tab: T[], l: number): number[] => {
  for (let i = 1; i < tab.length; i++) {
    const a = tab[i - 1], b = tab[i];
    if (l <= b[0]) return a.slice(1).map((v, k) => v + (b[k + 1] - v) * (l - a[0]) / (b[0] - a[0]));
  }
  return tab[tab.length - 1].slice(1);
};
export const EXPECTED_BASE_HP = 110;
/** offense (damage multiplier of a cut) and endurance (life over the share of damage taken) expected at `lv` */
export function expectedRoninAt(lv: number) {
  const points = 2 * (lv - 1) + 3 * Math.floor(lv / 10);
  const fuerza = Math.min(50, Math.round(points * 0.45)), vigor = Math.min(50, Math.round(points * 0.3)), temple = Math.min(50, Math.round(points * 0.25));
  const crit = 0.05 + (lv >= 10 ? 0.08 : 0), critMult = lv >= 65 ? 2.5 : 1.75;
  const [blade] = along(BLADE, lv), [armourHp, guard] = along(ARMOUR, lv);
  const levelHp = (lv - 1) + 3 * Math.floor(lv / 10);
  /** life gained over the starting life, and the share of each blow that gets through */
  const lifeGrowth = levelHp + 2 * vigor + armourHp + (lv >= 100 ? 25 : 0);
  const hurt = (1 - guard) * (1 - 0.006 * temple) * (lv >= 80 ? 0.88 : 1);
  return {
    offense: (1 + 0.02 * fuerza) * (lv >= 100 ? 1.15 : 1) * (1 + crit * (critMult - 1)) * blade,
    endurance: (EXPECTED_BASE_HP + lifeGrowth) / hurt,
    lifeGrowth, hurt
  };
}
/** how much a foe that answers your power grows: in step with how far above the expected you are, never
 *  below its own level's strength (a weaker ronin does not make it softer), up to `cap` */
export const powerScale = (ratio: number, cap: number) => Math.min(cap, Math.max(1, ratio));
