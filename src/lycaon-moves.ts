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
  windup: 1.12,
  minWindup: 0.78,
  recovery: 1.36,
  power: 0.94,
  color: frost,
};
const fang: Move = {
  title: 'Mordida de luna',
  shape: 'arc',
  range: 4.4,
  radius: 4.95,
  angle: 0.89,
  windup: 0.89,
  minWindup: 0.57,
  recovery: 1.23,
  power: 1.03,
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
  windup: 1.31,
  minWindup: 0.91,
  recovery: 1.44,
  power: 0.86,
  color: frost,
};
const eclipse: Move = {
  title: 'Eclipse de sangre',
  shape: 'arc',
  range: 6.8,
  radius: 7,
  angle: Math.PI,
  innerRadius: 2.4,
  windup: 1.52,
  minWindup: 1.04,
  recovery: 1.73,
  power: 1.32,
  color: blood,
};
export const lycaonMoves = {
  lycaonHunt: hunt,
  // Only chained from the veil. Lock the player's position at the instant of the reveal.
  lycaonAmbush: {
    ...hunt, title: 'Emboscada del eclipse', range: 16, length: 16, width: 1.55,
    windup: .18, minWindup: .18, duration: .42, recovery: 1.5, power: 1.1, color: 0x00faff,
  },
  lycaonFang: fang,
  lycaonHowl: howl,
  lycaonEclipse: eclipse,
  lycaonClaw: { ...fang, title: 'Zarpazo carmesí', angle: 1.63, parry: true, windup: 1.09, minWindup: 0.72 },
  lycaonReturn: { ...hunt, next: { ...hunt, title: 'Caza de regreso', range: 15, color: blood } },
  lycaonMoon: { ...howl, next: eclipse },
} satisfies Record<string, Move>;
