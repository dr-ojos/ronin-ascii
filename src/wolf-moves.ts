import type { Move } from './enemy-moves';

// The warning, collision lane and animated landing use the same clock.
export const wolfMoves = {
  wolfPounce: { shape: 'charge', range: 4.4, length: 5.2, width: 0.69, duration: 0.29, windup: 0.56, recovery: 1.05, power: 1, color: 0xfecb8c },
  alphaPounce: { shape: 'charge', range: 5.7, length: 6.6, width: 0.92, duration: 0.34, windup: 0.64, recovery: 1.14, power: 1.08, color: 0xffb772 },
  bite:       { shape: 'arc', range: 1.8, radius: 2.65, angle: 0.86, windup: 0.49, recovery: 0.82, power: 0.92, color: 0xfecb8c },
} satisfies Record<string, Move>;
