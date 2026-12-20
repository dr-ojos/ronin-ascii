import type { XZ } from './types';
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
const ambush = {
  ...hunt, title: 'Emboscada del eclipse', range: 16, length: 16, width: 1.55,
  windup: .28, minWindup: .28, duration: .42, recovery: 1.2, power: 1.23, color: 0x00faff,
} satisfies Move;
// The shared strikes keep the original tells. Supreme hunts link them with a new rhythm.
const supremeHunt: Move = { ...hunt, title: 'Caza suprema', range: 15, length: 17, width: 2.5, duration: .6 };
const supremeFang: Move = { ...fang, title: 'Mordida de luna llena', range: 7.1, radius: 7.8 };
const supremeHowl: Move = { ...howl, title: 'Aullido supremo', range: 18, length: 22, width: .9 };
const supremeEclipse: Move = { ...eclipse, title: 'Eclipse supremo', range: 10, radius: 11, innerRadius: 4.4 };
// Paired rows converge towards the far end. Stay in the throat until the
// teeth erupt, then dodge the leap. Damage and warnings share these sites.
export function frozenJaws(target: XZ, yaw: number, radius: number): XZ[] {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), sites: XZ[] = [];
  for (let i = 0; i < 4; i++) {
    const along = (i - 1.5) * 1.7 * radius;
    for (const side of [-1, 1]) {
      const across = side * (2.4 - .28 * i) * radius;
      sites.push({ x: target.x + along * fx + across * fz, z: target.z + along * fz - across * fx });
    }
  }
  return sites;
}

const jaws: Move = {
  shape: 'zones', title: 'Mandíbulas de hielo', layout: 'jaws', effect: 'blades',
  range: 17, radius: 1.8, windup: 1.25, minWindup: .85, recovery: 1.1, power: 1.24, color: frost,
};
const pounce: Move = {
  ...supremeHunt, title: 'Salto del depredador', motion: 'vault', range: 21, length: 23, duration: .45,
  windup: .9, minWindup: .62, power: 1.23,
};
const rake: Move = {
  ...supremeFang, title: 'Garra de sangre', angle: 1.82, parry: true, minWindup: .64, power: 1.27,
};
const flank: Move = {
  ...supremeHunt, title: 'Acecho lateral', motion: 'flank', width: 1.9, duration: .43, minWindup: .6,
};
const howlFan: Move = {
  ...supremeHowl, title: 'Aullido de la manada', fan: 7, spread: .37, minWindup: .71, power: 1.14,
};
const slam: Move = {
  ...supremeEclipse, title: 'Sismo · sal del centro', innerRadius: 0, radius: 5.7, range: 5.5,
  windup: 1.1, minWindup: .74, power: 1.38,
};
const aftershock: Move = {
  ...supremeEclipse, title: 'Réplica · vuelve al centro', innerRadius: 4.5, radius: 13,
  minWindup: .85, color: frost, exhaustion: 1.15,
};
const ambushSupreme = { ...ambush, title: 'Emboscada suprema', range: 19, length: 18, width: 2.5 };
const veilHunt = { ...ambushSupreme, next: rake };
const veilEclipse = { ...ambushSupreme, next: { ...howlFan, next: slam } };
export const lycaonMoves = {
  lycaonHunt: hunt,
  // Only chained from the veil. Lock the player's position at the instant of the reveal.
  lycaonAmbush: ambush,
  lycaonFang: fang,
  lycaonHowl: howl,
  lycaonEclipse: eclipse,
  lycaonClaw: { ...fang, title: 'Zarpazo carmesí', angle: 1.63, parry: true, windup: 1.0, minWindup: 0.71 },
  lycaonReturn: { ...hunt, next: { ...hunt, title: 'Caza de regreso', range: 15, color: blood } },
  lycaonMoon: { ...howl, next: eclipse },
  supremoHunt: supremeHunt,
  supremoAmbush: ambushSupreme,
  supremoVeilHunt: veilHunt,
  supremoVeilEclipse: veilEclipse,
  supremoJaws: { ...jaws, next: { ...pounce, next: rake } },
  supremoFlank: { ...flank, next: { ...howlFan, next: supremeFang } },
  supremoQuake: { ...pounce, next: { ...slam, next: aftershock } },
  supremoPack: { ...howlFan, next: { ...flank, next: { ...rake, next: pounce } } },
  supremoFinale: {
    ...jaws, title: 'Invierno eterno',
    next: { ...pounce, next: { ...rake, next: { ...howlFan, next: { ...slam, next: aftershock } } } },
  },
  supremoFang: supremeFang,
  supremoHowl: supremeHowl,
  supremoEclipse: supremeEclipse,
  supremoClaw: { ...supremeFang, title: 'Zarpazo supremo', angle: 1.63, parry: true, windup: 1.0, minWindup: 0.71 },
  supremoReturn: { ...supremeHunt, next: { ...supremeHunt, title: 'Caza de regreso', range: 18, color: blood } },
  supremoMoon: { ...supremeHowl, next: supremeEclipse },
} satisfies Record<string, Move>;

/** The leap out of the veil has its own pose, warning and landing. */
export const isAmbush = (move?: object) => move === lycaonMoves.lycaonAmbush || move === ambushSupreme || move === veilHunt || move === veilEclipse;
