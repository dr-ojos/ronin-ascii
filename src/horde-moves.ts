import type { Move } from './enemy-moves';
import type { XZ } from './types';

// Vórag stops at the locked target. Noctiluma cuts across its flank and
// prefers open ground over her preferred side if a cliff truncates the dash.
export function specialLane(motion: 'vault' | 'flank', yaw: number, distance: number, limit: number, seed: number,
  clip: (yaw: number, length: number) => { yaw: number; length: number }) {
  if (motion === 'vault') return clip(yaw, Math.min(limit, Math.ceil(distance * 4) / 4));
  const forward = Math.max(0, distance - 2.5);
  const step = Math.min(limit, Math.hypot(5, forward));
  const angle = Math.atan2(5, forward) * (Math.floor(seed) % 2 ? 1 : -1);
  const left = clip(yaw + angle, step), right = clip(yaw - angle, step);
  return left.length >= right.length ? left : right;
}

export function lunarRing(target: XZ, yaw: number, radius: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = yaw + i * Math.PI / 3;
    return { x: target.x + Math.sin(angle) * radius * 2.45, z: target.z + Math.cos(angle) * radius * 2.45 };
  });
}

const ember = 0xff5b24, moon = 0x58ffea;
const rush = {
  title: 'Cacería de fuego', shape: 'charge', range: 8, length: 9, width: 1.36, duration: .47,
  windup: 1, minWindup: .72, recovery: 1.46, power: .9, color: ember
} as const;
const nova = {
  title: 'Corona lunar', shape: 'wave', range: 12, length: 14, width: .85, fan: 7, spread: Math.PI * 2 / 7,
  windup: 1.24, minWindup: .91, recovery: 1.8, power: .93, color: moon
} as const;
const vault = {
  title: 'Salto de la caldera', shape: 'charge', motion: 'vault', range: 10, length: 10, width: 1.12,
  duration: .66, windup: 1.08, minWindup: .78, recovery: 1.5, power: .76, color: ember
} as const;
const crush = {
  title: 'Quiebre de la tierra', shape: 'arc', motion: 'crush', range: 5, radius: 4.85, angle: Math.PI,
  windup: 1.04, minWindup: .83, recovery: 1.86, power: 1.27, color: 0xff962c
} as const;
const step = {
  title: 'Paso espectral', shape: 'charge', motion: 'flank', range: 12, length: 8.5, width: .91,
  duration: .48, windup: .86, minWindup: .65, recovery: 1.3, power: .73, color: moon
} as const;
const prison = {
  title: 'Prisión de seis lunas', shape: 'zones', range: 14, layout: 'ring', radius: 1.47, effect: 'curse',
  windup: 1.15, minWindup: .91, recovery: 1.72, power: 1.04, color: moon
} as const;

// Combos lock a fresh aim on each beat. Their warnings, interruption and
// damage use the same path as the other bosses, including against companions.
export const hordeMoves = {
  coalRend: { shape: 'arc', range: 2, radius: 2.47, angle: 1.1, windup: .67, minWindup: .51, recovery: 1, power: .75, color: ember,
    next: { shape: 'arc', range: 2.3, radius: 2.84, angle: .83, windup: .59, minWindup: .49, recovery: 1.48, power: 1.04, color: 0xffac42 } },
  faultSplit: { shape: 'wave', motion: 'crush', range: 7, length: 8, width: .72, fan: 3, spread: .52,
    windup: 1.15, minWindup: .85, recovery: 1.66, power: .91, color: 0xff9c37 },
  veilFork: { shape: 'zones', layout: 'line', effect: 'curse', range: 10, radius: 1.33,
    windup: 1.23, minWindup: .93, recovery: 2.18, power: 1.05, color: 0x9aafff },
  calderaVault: { ...vault, next: crush },
  calderaRupture: { ...vault, next: { ...crush, next: {
    title: 'Grietas de magma', shape: 'wave', range: 14, length: 14, width: .84, fan: 6, spread: Math.PI / 3,
    windup: 1.19, minWindup: .94, recovery: 2.12, power: .94, color: ember
  } } },
  veilStep: { ...step, next: { ...nova, title: 'Agujas del velo', fan: 5, spread: .32 } },
  veilPrison: { ...step, next: { ...prison, next: {
    title: 'Colapso lunar', shape: 'zones', range: 14, radius: 2.65, layout: 'single', effect: 'curse',
    windup: 1.1, minWindup: .9, recovery: 2.05, power: 1.22, color: 0xc287ff
  } } },
  coalLeap: { shape: 'charge', range: 4.4, length: 5.25, width: .69, duration: .34, windup: .71, recovery: 1.14, power: .92, color: ember },
  coalBite: { shape: 'arc', range: 1.74, radius: 2.22, angle: .94, windup: .56, recovery: .92, power: .87, color: ember },
  faultRush: { shape: 'charge', range: 5.9, length: 7, width: 1.14, duration: .56, windup: 1.08, recovery: 1.57, power: 1.04, color: 0xffa647 },
  faultStomp: { shape: 'arc', range: 2.6, radius: 3.25, angle: Math.PI, windup: .95, recovery: 1.39, power: .87, color: 0xffa647 },
  moonDust: { title: 'Polvo lunar', shape: 'zones', range: 10, layout: 'single', radius: 1.64, effect: 'curse', windup: 1.23, recovery: 2.15, power: .95, color: moon },
  tripleHowl: { title: 'Aullido triple', shape: 'wave', range: 11, length: 13, width: .91, fan: 3, spread: .48, windup: 1.14, minWindup: .78, recovery: 1.39, power: .82, color: ember },
  hellBite: { title: 'Fauces del abismo', shape: 'arc', range: 3.55, radius: 4.32, angle: 1.35, pull: 1.2, windup: .88, minWindup: .66, recovery: 1.44, power: .89, color: ember },
  hellRush: rush,
  hellHunt: { ...rush, title: 'Cacería implacable', next: {
    title: 'Golpe de la caldera', shape: 'arc', motion: 'crush', range: 4.4, radius: 5.1, angle: Math.PI, windup: 1.03, minWindup: .82, recovery: 1.9, power: 1.08, color: ember
  } },
  pyre: { title: 'Muralla de brasas', shape: 'zones', range: 11, radius: 1.46, layout: 'line', effect: 'fire', windup: 1.26, minWindup: .87, recovery: 1.8, power: .7, color: ember },
  moonBloom: { title: 'Flor del velo', shape: 'zones', range: 12, radius: 1.52, layout: 'cross', effect: 'curse', windup: 1.35, minWindup: .95, recovery: 1.77, power: .88, color: moon },
  wingGale: { title: 'Vendaval de seda', shape: 'wave', range: 12, length: 14, width: .75, fan: 5, spread: .36, windup: 1.18, minWindup: .86, recovery: 1.64, power: .85, color: moon },
  moonHalo: nova,
  moonEclipse: { title: 'Ojo de la luna', shape: 'arc', range: 7.2, radius: 8.2, innerRadius: 2.95, angle: Math.PI,
    windup: 1.38, minWindup: .98, recovery: 1.83, power: 1.08, color: moon, next: { ...nova, windup: 1.48, minWindup: 1.12 } }
} satisfies Record<string, Move>;
