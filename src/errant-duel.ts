import type { Enemy } from './types';

// Each new wanderer may spare the player once, even after healing or a second wind.
const offered = new WeakSet<Enemy>();
export let challenge: Enemy | undefined;

export function peacefulErrant(foe: Enemy) {
  return foe.errant === 'approach' || foe.errant === 'mist' || foe.errant === 'passing';
}

export function holdsMist(foe: Enemy) {
  return foe.hp > 0 && (foe.errant === 'mist' || foe.errant === 'vendetta' ||
    (foe.errant === 'duel' && foe.state !== 'return' && foe.state !== 'idle'));
}

export function errantMistLevel(level: number, dt: number, active: boolean) {
  return active ? Math.min(1, level + dt / 1.4) : Math.max(0, level - dt / 4);
}

export function inviteToDuel(foe: Enemy) {
  if (foe.errant === 'mist' && !challenge) challenge = foe;
}

export function breakTruce(foe: Enemy) {
  if (!peacefulErrant(foe)) return false;
  if (challenge === foe) challenge = undefined;
  foe.errant = 'vendetta';
  return true;
}

export function duelDamage(foe: Enemy | undefined, hp: number, maxHp: number, damage: number) {
  if (foe?.kind !== 'xiakeMaldito' || damage <= 0) return damage;
  if (peacefulErrant(foe)) return 0;
  if (foe.errant === 'vendetta' || offered.has(foe) || hp - damage > maxHp / 3) return damage;
  offered.add(foe);
  challenge = foe;
  // Stop the blade at one third. Arriving wounded must never grant health.
  return Math.max(0, hp - Math.max(1, Math.floor(maxHp / 3)));
}

export function answerChallenge(fight: boolean) {
  const foe = challenge;
  challenge = undefined;
  if (foe?.errant === 'mist') foe.errant = fight ? 'duel' : 'passing';
  return foe;
}
