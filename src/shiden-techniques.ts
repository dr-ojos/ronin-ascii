import type { Move } from './enemy-moves';

// Follow-ups are moves, too. Each one locks its own aim when the previous blow
// lands. No timers survive a stun, a retreat or the death of the caster.
const step = {
  shape: 'charge', range: 10, length: 10.5, width: 1.16, duration: .24,
  windup: .84, minWindup: .54, recovery: 1.32, power: .86, color: 0x48edff
} as const;
const rain = {
  shape: 'zones', layout: 'single', effect: 'blades', range: 14, radius: 1.78,
  windup: .8, minWindup: .53, recovery: 1.38, power: .66, color: 0xffb358
} as const;

export const shidenTechniques = {
  twinStep: {
    ...step, title: 'Paso doble', next: { ...step, windup: .72, power: 1.08 }
  },
  bladeRain: {
    ...rain, title: 'Lluvia de filos', windup: 1, minWindup: .66,
    next: { ...rain, next: { ...rain, radius: 2.42, power: 1, windup: .98, minWindup: .65 } }
  },
  hollowMoon: {
    title: 'Eclipse hueco', shape: 'arc', range: 7, radius: 7.6, innerRadius: 3, angle: Math.PI,
    windup: 1.14, minWindup: .78, recovery: 1.4, power: 1.13, color: 0xff6430,
    next: {
      shape: 'arc', range: 3.45, radius: 3.45, angle: Math.PI,
      windup: .9, minWindup: .65, recovery: 1.54, power: 1.21, color: 0xff6430
    }
  },
  eightMoons: {
    title: 'Ocho lunas', shape: 'wave', range: 11, length: 13, width: .93, fan: 8, spread: Math.PI / 4,
    windup: 1.12, minWindup: .78, recovery: 1.38, power: 1.04, color: 0x48edff
  }
} satisfies Record<string, Move>;

// Use the same obstacle-clipped lanes for the preview and the actual projectiles.
export function attackLanes(move: Extract<Move, { shape: 'wave' | 'charge' }>, yaw: number,
  blocked: (dx: number, dz: number) => boolean) {
  const count = move.shape === 'wave' ? move.fan ?? 1 : 1;
  const spread = move.shape === 'wave' ? move.spread ?? 0 : 0;
  return Array.from({ length: count }, (_, i) => {
    // A complete wheel has a spoke aimed at the locked target, a fan is centred on it.
    const wheel = Math.abs(count * spread - 2 * Math.PI) < 1e-6;
    const angle = yaw + (i - (wheel ? 0 : (count - 1) / 2)) * spread;
    const x = Math.sin(angle), z = Math.cos(angle);
    let length = 0;
    for (let d = .25; d <= move.length; d += .25) {
      if (blocked(x * d, z * d)) break;
      length = d;
    }
    return { yaw: angle, length };
  });
}
