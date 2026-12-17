import type { Weapon } from './weapons';

// A relic has no shop price, so its tier sets the value of the metal.
type Blade = Pick<Weapon, 'price' | 'tier'>;
const value = (w: Blade) => Math.max(w.price, w.tier * 2500);

export const MASTERY_MAX = 15;

export function forgePrice(w: Blade, level: number) {
  const base = 350 + value(w) * .14;
  // A rising marginal cost, with an extra premium for each awakened level.
  const awakened = Math.max(0, level + 1 - MASTERY_MAX);
  const factor = 1 + .6 * level + .055 * level * level + .5 * awakened * awakened;
  return Math.round(base * factor / 50) * 50;
}

export function refinementPrice(w: Blade, base: number, rank: number) {
  return Math.round((base + .1 * value(w)) * Math.pow(1.55, rank) / 100) * 100;
}
