import type { Move } from './enemy-moves';

const frost = 0x83eaff,
  blood = 0xff315b;
const hunt: Move = {
  title: 'Caza polar',
  shape: 'charge',
  range: 12,
  length: 13,
  width: 1.56,
  duration: 0.51,
  windup: 1.03,
  minWindup: 0.76,
  recovery: 1.09,
  power: 1.05,
  color: frost,
};
const fang: Move = {
  title: 'Mordida de luna',
  shape: 'arc',
  range: 4.4,
  radius: 4.95,
  angle: 0.89,
  windup: 0.82,
  minWindup: 0.58,
  recovery: 0.98,
  power: 1.15,
  color: blood,
};
const howl: Move = {
  title: 'Aullido boreal',
  shape: 'wave',
  range: 15,
  length: 18,
  width: 0.66,
  fan: 5,
  spread: 0.42,
  windup: 1.21,
  minWindup: 0.87,
  recovery: 1.15,
  power: 0.96,
  color: frost,
};
const eclipse: Move = {
  title: 'Eclipse de sangre',
  shape: 'arc',
  range: 6.8,
  radius: 7,
  angle: Math.PI,
  innerRadius: 2.4,
  windup: 1.4,
  minWindup: 0.98,
  recovery: 1.38,
  power: 1.48,
  color: blood,
};
export const lycaonMoves = {
  lycaonHunt: hunt,
  // Only chained from the veil. Lock the player's position at the instant of the reveal.
  lycaonAmbush: {
    ...hunt, title: 'Emboscada del eclipse', range: 16, length: 16, width: 1.55,
    windup: .28, minWindup: .28, duration: .42, recovery: 1.2, power: 1.23, color: 0x00faff,
  },
  lycaonFang: fang,
  lycaonHowl: howl,
  lycaonEclipse: eclipse,
  lycaonClaw: { ...fang, title: 'Zarpazo carmesí', angle: 1.63, parry: true, windup: 1.0, minWindup: 0.71 },
  lycaonReturn: { ...hunt, next: { ...hunt, title: 'Caza de regreso', range: 15, color: blood } },
  lycaonMoon: { ...howl, next: eclipse },
} satisfies Record<string, Move>;
