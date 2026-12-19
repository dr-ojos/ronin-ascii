import type { Enemy } from './types';

// Each new wanderer may spare the player once, even after healing or a second wind.
const offered = new WeakSet<Enemy>();
export let challenge: Enemy | undefined;

export function peacefulErrant(foe: Enemy) {
  return foe.errant === 'approach' || foe.errant === 'mist' || foe.errant === 'passing';
}

// Each barrier holds its threshold even if a single burst would skip it or kill him.
const veils = [
  { at: .75, share: .12, name: 'Velo lunar I', mode: 3, color: 0xadebff },
  { at: .50, share: .16, name: 'Velo lunar II', mode: 1, color: 0xb7bcff },
  { at: .25, share: .20, name: 'Velo lunar III', mode: 2, color: 0xffc680 },
] as const;

export function nextErrantWard(foe: Enemy) {
  if (foe.kind !== 'xiakeMaldito' || peacefulErrant(foe) || foe.state === 'return') return;
  const veil = veils[foe.errantWards ?? 0];
  if (veil && foe.hp <= foe.maxHp * veil.at) return veil;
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
