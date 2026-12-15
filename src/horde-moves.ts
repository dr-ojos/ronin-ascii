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

// ---- the four later lords: same shapes, warnings and pacing, their own element
const magma = 0xffa22a, frost = 0x9fe6ff, storm = 0xa78bff, venom = 0x9dff3c;
const basaltDrop = {
  title: 'Caída del coloso', shape: 'charge', motion: 'vault', range: 9, length: 9, width: 1.3,
  duration: .74, windup: 1.18, minWindup: .86, recovery: 1.6, power: .8, color: magma
} as const;
const basaltCrush = {
  title: 'Puño de basalto', shape: 'arc', motion: 'crush', range: 5.4, radius: 5.4, angle: Math.PI,
  windup: 1.08, minWindup: .86, recovery: 1.95, power: 1.3, color: 0xffc04a
} as const;
const rimeStep = {
  title: 'Paso de escarcha', shape: 'charge', motion: 'flank', range: 12, length: 8.8, width: .88,
  duration: .46, windup: .88, minWindup: .66, recovery: 1.3, power: .72, color: frost
} as const;
const snowCrown = {
  title: 'Corona de nieve', shape: 'wave', range: 12, length: 14, width: .82, fan: 8, spread: Math.PI / 4,
  windup: 1.28, minWindup: .94, recovery: 1.85, power: .9, color: frost
} as const;
const stormLunge = {
  title: 'Embestida del trueno', shape: 'charge', range: 8.5, length: 9.5, width: 1.2, duration: .38,
  windup: .96, minWindup: .7, recovery: 1.4, power: .88, color: storm
} as const;
const skyStep = {
  title: 'Paso del relámpago', shape: 'charge', motion: 'flank', range: 12, length: 9, width: .95,
  duration: .34, windup: .84, minWindup: .64, recovery: 1.25, power: .76, color: storm
} as const;
const motherLeap = {
  title: 'Salto de la madre', shape: 'charge', range: 7.5, length: 8.2, width: 1.05, duration: .36,
  windup: .82, minWindup: .62, recovery: 1.3, power: .84, color: venom
} as const;
const claw = (title: string, radius: number, power: number, recovery: number) => ({
  title, shape: 'arc', range: radius - .8, radius, angle: 1.25, windup: .58, minWindup: .48, recovery, power, color: venom
} as const);

export const lordMoves = {
  // Grathul, Coloso de Basalto: slow, huge reach, magma left on the ground
  basaltSlam: { ...basaltCrush, title: 'Martillo de basalto', motion: undefined, range: 4.2, radius: 5, windup: 1.12, recovery: 1.7, power: 1.1 },
  magmaBreach: { title: 'Avalancha de magma', shape: 'charge', range: 7.5, length: 8.5, width: 1.45, duration: .62, windup: 1.12, minWindup: .86,
    recovery: 1.3, power: .98, color: magma, next: basaltCrush },
  slagLine: { title: 'Río de escoria', shape: 'zones', range: 11, radius: 1.6, layout: 'line', effect: 'fire', windup: 1.3, minWindup: .92, recovery: 1.85, power: .72, color: magma },
  slagCross: { title: 'Cruz de escoria', shape: 'zones', range: 12, radius: 1.62, layout: 'cross', effect: 'fire', windup: 1.36, minWindup: .96, recovery: 1.9, power: .76, color: magma },
  faultFan: { title: 'Fallas del coloso', shape: 'wave', motion: 'crush', range: 11, length: 12, width: .9, fan: 5, spread: .42,
    windup: 1.22, minWindup: .9, recovery: 1.8, power: .92, color: 0xffb648 },
  quakeVault: { ...basaltDrop, next: basaltCrush },
  mountainFall: { ...basaltDrop, next: { ...basaltCrush, next: {
    title: 'Anillo de lava', shape: 'zones', range: 14, radius: 1.55, layout: 'ring', effect: 'fire',
    windup: 1.2, minWindup: .95, recovery: 2.15, power: .86, color: magma
  } } },
  cinderNova: { title: 'Corazón de la montaña', shape: 'arc', range: 7.5, radius: 8.4, innerRadius: 3, angle: Math.PI,
    windup: 1.4, minWindup: 1, recovery: 1.9, power: 1.12, color: 0xffc04a },

  // Hielmora, Reina de la Escarcha: ice that erupts underfoot, crowns of shards
  frostSpikes: { title: 'Lanzas de hielo', shape: 'zones', range: 11, radius: 1.75, layout: 'single', effect: 'blades', windup: 1.18, minWindup: .9, recovery: 1.9, power: .94, color: frost },
  glacialFan: { title: 'Abanico glacial', shape: 'wave', range: 11, length: 12.5, width: .7, fan: 3, spread: .36, windup: 1.12, minWindup: .84, recovery: 1.6, power: .84, color: frost },
  rimeStep: { ...rimeStep, next: { ...snowCrown, title: 'Agujas de escarcha', fan: 5, spread: .3 } },
  icicleCross: { title: 'Cruz de carámbanos', shape: 'zones', range: 12, radius: 1.5, layout: 'cross', effect: 'blades', windup: 1.32, minWindup: .95, recovery: 1.8, power: .9, color: frost },
  frostRing: { title: 'Jardín de escarcha', shape: 'zones', range: 13, radius: 1.45, layout: 'ring', effect: 'blades', windup: 1.24, minWindup: .94, recovery: 1.85, power: .92, color: frost },
  snowCrown,
  whiteCage: { ...rimeStep, next: { title: 'Jaula blanca', shape: 'zones', range: 14, radius: 1.45, layout: 'ring', effect: 'blades',
    windup: 1.15, minWindup: .92, recovery: 1.7, power: 1, color: frost, next: {
      title: 'Invierno eterno', shape: 'zones', range: 14, radius: 2.7, layout: 'single', effect: 'blades',
      windup: 1.12, minWindup: .92, recovery: 2.1, power: 1.2, color: 0xe2f8ff
  } } },
  frozenEye: { title: 'Ojo del invierno', shape: 'arc', range: 7.2, radius: 8.1, innerRadius: 2.9, angle: Math.PI,
    windup: 1.4, minWindup: 1, recovery: 1.85, power: 1.06, color: frost, next: { ...snowCrown, windup: 1.46, minWindup: 1.1 } },

  // Azhrak, Heraldo de la Tormenta: fast lunges, bolts that fall in lines and crosses
  stormLunge: { ...stormLunge, next: {
    title: 'Garra del rayo', shape: 'arc', range: 3.4, radius: 4, angle: 1.3, windup: .66, minWindup: .54, recovery: 1.55, power: .86, color: 0xc9b8ff
  } },
  boltLine: { title: 'Lluvia de rayos', shape: 'zones', range: 13, radius: 1.75, layout: 'line', effect: 'thunder', windup: 1.12, minWindup: .86, recovery: 1.5, power: .84, color: storm },
  stormCross: { title: 'Cruz de la tormenta', shape: 'zones', range: 14, radius: 1.9, layout: 'cross', effect: 'thunder', windup: 1.26, minWindup: .92, recovery: 1.65, power: .9, color: storm },
  thunderFan: { title: 'Abanico de truenos', shape: 'wave', range: 11, length: 13, width: .9, fan: 3, spread: .44, windup: 1.08, minWindup: .8, recovery: 1.45, power: .84, color: storm },
  skyStep: { ...skyStep, next: { title: 'Juicio del cielo', shape: 'zones', range: 12, radius: 1.8, layout: 'cross', effect: 'thunder',
    windup: 1.08, minWindup: .88, recovery: 1.7, power: .92, color: storm } },
  thunderCrown: { title: 'Corona de tormenta', shape: 'wave', range: 12, length: 14, width: .85, fan: 8, spread: Math.PI / 4,
    windup: 1.3, minWindup: .95, recovery: 1.85, power: .9, color: storm },
  heavenSplit: { title: 'Cielo partido', shape: 'charge', motion: 'vault', range: 10, length: 10, width: 1.15, duration: .6,
    windup: 1.08, minWindup: .8, recovery: 1.5, power: .78, color: storm, next: {
      title: 'Martillo del trueno', shape: 'arc', motion: 'crush', range: 5, radius: 5, angle: Math.PI,
      windup: 1, minWindup: .82, recovery: 1.6, power: 1.2, color: 0xc9b8ff, next: {
        title: 'Anillo de relámpagos', shape: 'zones', range: 14, radius: 1.6, layout: 'ring', effect: 'thunder',
        windup: 1.16, minWindup: .94, recovery: 2.1, power: .92, color: storm
  } } },

  // Ulkra, Madre de la Jauría: never still, claws in threes, venom and webs
  motherPounce: { ...motherLeap, next: claw('Mordisco de la madre', 3.4, .86, 1.5) },
  venomSpit: { title: 'Escupitajo de veneno', shape: 'zones', range: 10, radius: 1.8, layout: 'single', effect: 'curse', windup: 1.05, minWindup: .82, recovery: 1.7, power: .88, color: venom },
  rendFrenzy: { ...claw('Desgarro', 3, .7, .5), next: { ...claw('Desgarro', 3.2, .74, .5), next: claw('Desgarro final', 3.6, .92, 2.05) } },
  huntingCircle: { title: 'Círculo de caza', shape: 'charge', motion: 'flank', range: 11, length: 8.4, width: .95, duration: .4,
    windup: .8, minWindup: .62, recovery: 1.2, power: .78, color: venom, next: claw('Zarpazo por la espalda', 3.4, .9, 1.55) },
  webSnare: { title: 'Red de la cría', shape: 'zones', range: 11, radius: 1.55, layout: 'line', effect: 'web', windup: 1.18, minWindup: .9, recovery: 1.75, power: .7, color: 0xd8ffb0 },
  howlFan: { title: 'Aullido de la madre', shape: 'wave', range: 11, length: 13, width: .85, fan: 5, spread: .4, windup: 1.14, minWindup: .82, recovery: 1.6, power: .84, color: venom },
  broodFeast: { ...motherLeap, title: 'Festín de la camada', next: { ...claw('Desgarro', 3.4, .82, .6), next: {
    title: 'Nido de veneno', shape: 'zones', range: 14, radius: 1.55, layout: 'ring', effect: 'curse',
    windup: 1.18, minWindup: .94, recovery: 2.1, power: .94, color: venom
  } } }
} satisfies Record<string, Move>;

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
  // the pack's signature: leap in, then bite again where you dodged to
  packPounce: { shape: 'charge', range: 5, length: 5.6, width: .72, duration: .33, windup: .69, minWindup: .5, recovery: 1.1, power: .86, color: ember,
    next: { shape: 'arc', range: 2, radius: 2.35, angle: 1.05, windup: .5, minWindup: .42, recovery: 1.22, power: .8, color: 0xffac42 } },
  faultRush: { shape: 'charge', range: 5.9, length: 7, width: 1.14, duration: .56, windup: 1.08, recovery: 1.57, power: 1.04, color: 0xffa647 },
  faultStomp: { shape: 'arc', range: 2.6, radius: 3.25, angle: Math.PI, windup: .95, recovery: 1.39, power: .87, color: 0xffa647 },
  // the ram charges through and stamps where it stops
  faultBreach: { shape: 'charge', range: 6.4, length: 7.4, width: 1.18, duration: .55, windup: 1.04, minWindup: .82, recovery: 1.2, power: 1, color: 0xffa647,
    next: { shape: 'arc', motion: 'crush', range: 2.8, radius: 3.4, angle: Math.PI, windup: .78, minWindup: .66, recovery: 1.6, power: .9, color: 0xff9c37 } },
  moonDust: { title: 'Polvo lunar', shape: 'zones', range: 10, layout: 'single', radius: 1.64, effect: 'curse', windup: 1.23, recovery: 2.15, power: .95, color: moon },
  veilNeedles: { shape: 'wave', range: 10, length: 11, width: .62, fan: 3, spread: .3, windup: 1.06, minWindup: .82, recovery: 1.7, power: .78, color: moon },
  // Vórag in its first phase already chains: a hunting rush into the maw
  hellPounce: { ...rush, title: 'Zarpazo de la caldera', range: 9, next: {
    title: 'Fauces del abismo', shape: 'arc', range: 3.6, radius: 4.1, angle: 1.3, pull: 1, windup: .74, minWindup: .6, recovery: 1.6, power: .84, color: ember
  } },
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
    windup: 1.38, minWindup: .98, recovery: 1.83, power: 1.08, color: moon, next: { ...nova, windup: 1.48, minWindup: 1.12 } },
  ...lordMoves
} satisfies Record<string, Move>;
