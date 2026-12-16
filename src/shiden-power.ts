// Shiden measures you. The other oni follow your level only (foe-scaling.ts); Shiden, in both his forms,
// also answers the power you really carry against what a ronin of your level usually has:
//  - his life follows your offense (blade damage and temper, its speed, strength, crits, the run's whetstones),
//    so a sharper ronin still needs about as many cuts as an ordinary one;
//  - his damage follows your endurance (life over the share of damage you take), so a sturdier ronin still
//    falls in about as many of his blows.
// Never below his own level's strength, up to a limit. Measured again every moment: change blades mid-fight
// and he changes with you, keeping the share of life he has left. Ki and the battle spirit are fleeting and
// do not count. His reflections take their share of whatever he has become (shiden-boss.ts).
import { cls } from './classes';
import { expectedRoninAt, powerScale } from './foe-scaling';
import { critChance, critMult, grantedHp, level, statDmg } from './progression';
import { player } from './state';
import { hurtMult, lvl } from './upgrades';
import { weapon } from './weapons';
import { weaponDmg, weaponSpeed } from './weapon-upgrades';
import type { Enemy } from './types';

/** the most his life and his damage can grow over his level's strength */
const LIFE_CAP = 3, DAMAGE_CAP = 2.4;

/** your power over the power a ronin of your level usually has (1 = as expected) */
export function powerRead() {
  const expected = expectedRoninAt(level()), w = weapon(), c = cls();
  // a quicker blade cuts more often: damage per swing over the time a swing takes (the katana's is 1)
  const offense = (1 + 0.4 * lvl('filo')) * statDmg() * (1 + critChance() * (critMult() - 1))
    * weaponDmg(w) / Math.max(0.6, weaponSpeed(w));
  // each class's own life and guard, and the life every warrior is lifted to (grantedHp), are the game's
  // design, not power: the expectation starts from them and adds what the level usually brings
  const endurance = player.maxHp / Math.max(0.05, hurtMult());
  const expectedEndurance = (c.hp + grantedHp() + expected.lifeGrowth) / (expected.hurt * (1 - c.guard));
  return { offense: offense / expected.offense, endurance: endurance / expectedEndurance };
}

const applied = new WeakMap<Enemy, { life: number; damage: number }>();

/** Bring Shiden's life and damage in step with your power (the Rōnin Maldito too, with his own caps,
 *  ronin-maldito.ts); returns the life multiplier now applied. */
export function answerPower(en: Enemy, lifeCap = LIFE_CAP, damageCap = DAMAGE_CAP) {
  const read = powerRead();
  const life = powerScale(read.offense, lifeCap), damage = powerScale(read.endurance, damageCap);
  const was = applied.get(en) ?? { life: 1, damage: 1 };
  if (Math.abs(life / was.life - 1) > 0.01) {
    const k = life / was.life;
    en.maxHp = Math.max(1, Math.round(en.maxHp * k));
    en.hp = Math.min(en.maxHp, en.hp * k);
    if (en.staggerNeed) en.staggerNeed *= k;   // the stun bar is a share of his life (boss-mechanics.ts)
    was.life = life;
  }
  if (Math.abs(damage / was.damage - 1) > 0.01) {
    en.dmg = Math.max(1, Math.round(en.dmg * damage / was.damage));
    was.damage = damage;
  }
  applied.set(en, was);
  return was;
}
