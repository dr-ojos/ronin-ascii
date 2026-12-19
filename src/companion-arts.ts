import type { CompanionKind } from './companion-models';

export interface CompanionBlow {
  motion: 'bite' | 'howl' | 'claw' | 'cut' | 'thrust' | 'quake' | 'talon' | 'gust';
  wind: number;
  power: number;
  reach: number;
  style: number;
  /** Half angle in radians, or half width for a straight thrust. */
  arc?: number;
  lane?: number;
  step?: number;
  flank?: number;
  leap?: boolean;
  block?: boolean;
  knock?: number;
  stun?: number;
  execute?: boolean;
  limit?: number;
}

export interface CompanionArt {
  title: string;
  blows: CompanionBlow[];
}

// Each row has a gap closer, a crowd response and a single-target combination.
// Short links hold the prey in place until the last hit.
export const companionArts: Record<CompanionKind, [CompanionArt, CompanionArt, CompanionArt]> = {
  lobo: [
    { title: 'Salto de la manada', blows: [
      { motion: 'bite', style: 0, wind: .42, leap: true, step: 4.5, flank: 1.15, reach: 2.35, arc: 1.15, power: 1.6, stun: 1.45, limit: 1 },
    ] },
    { title: 'Aullido de caza', blows: [
      { motion: 'howl', style: 1, wind: .34, reach: 4.3, power: .58, stun: 1.5, knock: 0 },
      { motion: 'bite', style: 0, wind: .19, step: 2.8, reach: 2.3, arc: 1.1, power: 1.08, limit: 1 },
    ] },
    { title: 'Presa herida', blows: [
      { motion: 'bite', style: 1, wind: .18, step: 1.5, flank: .8, reach: 2.2, arc: 1, power: .65, knock: 0, limit: 1 },
      { motion: 'bite', style: 0, wind: .16, step: 1.2, reach: 2.3, arc: .95, power: 1.1, execute: true, limit: 1 },
    ] },
  ],
  esqueleto: [
    { title: 'Desenvainado espectral', blows: [
      { motion: 'thrust', style: 2, wind: .36, step: 3.2, reach: 4.2, lane: .76, power: 1.55 },
    ] },
    { title: 'Rueda de huesos', blows: [
      { motion: 'cut', style: 1, wind: .29, step: 1.5, reach: 3.35, power: .84, knock: -2 },
      { motion: 'cut', style: 0, wind: .21, reach: 3.6, power: .92, knock: 4.2 },
    ] },
    { title: 'Guardia de la cripta', blows: [
      { motion: 'cut', style: 3, wind: .46, block: true, reach: 3.15, arc: 1.2, power: 1.86, stun: 1.6 },
    ] },
  ],
  aguila: [
    { title: 'Picada imperial', blows: [
      { motion: 'talon', style: 0, wind: .16, reach: 2.8, arc: 1.35, power: 2.05, stun: 1.8, knock: 6 },
    ] },
    { title: 'Ojo del huracán', blows: [
      { motion: 'gust', style: 1, wind: .24, reach: 4.8, power: 1.45, knock: -7, stun: 1.4 },
    ] },
    { title: 'Doble pasada', blows: [
      { motion: 'talon', style: 1, wind: .12, reach: 2.65, arc: 1.4, power: .95, knock: 0 },
      { motion: 'talon', style: 0, wind: .12, reach: 2.8, arc: 1.4, power: 1.25, execute: true },
    ] },
  ],
  leon: [
    { title: 'Salto del rey', blows: [
      { motion: 'claw', style: 1, wind: .53, leap: true, step: 5.25, reach: 3.4, power: 1.88, knock: 7, stun: 1.4 },
    ] },
    { title: 'Rugido dorado', blows: [
      { motion: 'howl', style: 0, wind: .44, reach: 5.4, power: .76, stun: 1.85, knock: 0 },
      { motion: 'claw', style: 1, wind: .26, step: 2.8, reach: 3.2, arc: 1.95, power: 1.17, knock: 6 },
    ] },
    { title: 'Garras cruzadas', blows: [
      { motion: 'claw', style: 0, wind: .22, step: 1.45, reach: 2.9, arc: 1.5, power: .64, knock: 0 },
      { motion: 'claw', style: 1, wind: .16, reach: 2.9, arc: 1.5, power: .68, knock: 0 },
      { motion: 'bite', style: 0, wind: .23, step: 1, reach: 2.65, arc: .94, power: .95, execute: true, limit: 1 },
    ] },
  ],
  golem: [
    { title: 'Falla tectónica', blows: [
      { motion: 'thrust', style: 2, wind: .47, step: 2.6, reach: 6.8, lane: 1.3, power: 1.82, knock: 7, stun: 1.55 },
    ] },
    { title: 'Corazón de montaña', blows: [
      { motion: 'quake', style: 1, wind: .39, reach: 5.8, power: .65, knock: -10, block: true },
      { motion: 'quake', style: 3, wind: .52, reach: 5, power: 1.65, knock: 9, stun: 1.8 },
    ] },
    { title: 'Martillos gemelos', blows: [
      { motion: 'quake', style: 0, wind: .29, step: 1, reach: 3.55, arc: 1.45, power: .92, knock: 0 },
      { motion: 'quake', style: 1, wind: .24, reach: 3.9, arc: 1.7, power: 1.32, knock: 8, stun: 1.6 },
    ] },
  ],
  soldado: [
    { title: 'Paso del centinela', blows: [
      { motion: 'cut', style: 2, wind: .27, step: 4.8, flank: 1.35, reach: 2.85, arc: 1.45, power: 1.54, stun: 1.5 },
    ] },
    { title: 'Cerco de medianoche', blows: [
      { motion: 'cut', style: 1, wind: .35, step: 2.4, flank: 1.6, reach: 3.45, power: 1.44, knock: -4.5 },
    ] },
    { title: 'Juramento de Jin', blows: [
      { motion: 'cut', style: 0, wind: .32, block: true, reach: 2.85, arc: 1.2, power: .72, knock: 0 },
      { motion: 'thrust', style: 3, wind: .16, step: 1.5, reach: 3.6, lane: .62, power: .98, execute: true },
    ] },
  ],
  batallon: [
    { title: 'Carga de la vanguardia', blows: [
      { motion: 'thrust', style: 2, wind: .32, step: 4.4, reach: 3.25, lane: .76, power: 1.36, knock: 2 },
    ] },
    { title: 'Pinza del eclipse', blows: [
      { motion: 'cut', style: 1, wind: .37, step: 2.7, flank: 1.95, reach: 3.15, arc: 2.2, power: 1.28, knock: 1 },
    ] },
    { title: 'Filos en relevo', blows: [
      { motion: 'cut', style: 0, wind: .19, step: .9, reach: 2.9, arc: 1.36, power: .61, knock: 0 },
      { motion: 'cut', style: 1, wind: .15, flank: .9, step: 1, reach: 2.95, arc: 1.36, power: .83, limit: 1 },
    ] },
  ],
};

export function chooseCompanionArt(used: number, far: boolean, group: boolean, wounded: boolean) {
  const order = far ? [0, 1, 2] : wounded ? [2, 0, 1] : group ? [1, 2, 0] : [2, 1, 0];
  return order.find(i => !(used & (1 << i))) ?? order[0];
}

export function inCompanionBlow(b: CompanionBlow, forward: number, side: number, radius: number) {
  if (b.lane) return forward >= -radius && forward <= b.reach + radius && Math.abs(side) <= b.lane + radius;
  const dist = Math.hypot(forward, side);
  return dist <= b.reach + radius && (!b.arc || dist <= radius || forward >= dist * Math.cos(b.arc));
}
