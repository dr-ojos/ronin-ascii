// Ephemeral rune state belongs to the run. Switching equipment never bypasses the shared cooldown.
import type { Design } from './dawn-catalogue';

export function createResonance() {
  let ready = 0, dash = -99, barrier = 0, expires = 0, mark: object | undefined, until = 0;
  return {
    reset() { ready = expires = barrier = until = 0; mark = undefined; dash = -99; },
    dodge(time: number) { dash = time; },
    absorb(time: number, damage: number) {
      if (time >= expires || !barrier) return damage;
      const spent = Math.min(barrier, damage);
      barrier -= spent;
      return damage - spent;
    },
    bonus(time: number, target: object) { return target === mark && time < until ? 1.08 : 1; },
    trigger(design: Design, target: object, time: number, lastHurt: number, kind: string, combo: number, maxHp: number) {
      if (time < ready) return;
      const core = design.core.id;
      const active = core === 'lobo' ? kind === 'light' && combo === 2
        : core === 'velo' ? time - dash <= 2
        : core === 'cristal' ? kind === 'heavy'
        : core === 'onice' ? time - lastHurt <= 3
        : kind === 'combined';
      if (!active) return;
      ready = time + 6;
      if (design.rune === 2) { barrier = .04 * maxHp; expires = time + 3; }
      if (design.rune === 3) { mark = target; until = time + 4; }
      return design.rune;
    }
  };
}
export const resonance = createResonance();
