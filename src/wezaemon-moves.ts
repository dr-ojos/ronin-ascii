// Every link has its own locked target, warning and dodge window.
import type { Move } from './enemy-moves';
import type { Enemy, XZ } from './types';

const ice = 0x74efff,
  hot = 0xff5344;
const returnCut: Move = {
  title: 'Reverso del trueno',
  shape: 'arc',
  range: 4.7,
  radius: 5,
  angle: 1.95,
  windup: 0.84,
  minWindup: 0.6,
  recovery: 1.12,
  power: 1.23,
  color: ice,
  parry: true,
};
const halo: Move = {
  title: 'Ojo de la tormenta',
  shape: 'arc',
  range: 7,
  radius: 7.6,
  innerRadius: 2.4,
  angle: Math.PI,
  windup: 1.36,
  minWindup: 0.92,
  recovery: 1.48,
  power: 1.74,
  color: hot,
};
const draw: Move = {
  title: 'Paso del relámpago',
  shape: 'charge',
  length: 10.5,
  range: 10,
  width: 1.36,
  duration: 0.35,
  windup: 0.97,
  minWindup: 0.68,
  recovery: 1.04,
  power: 1.1,
  color: ice,
};
const sky: Move = {
  title: 'Juicio del cielo',
  shape: 'zones',
  layout: 'cross',
  radius: 2,
  range: 16,
  effect: 'thunder',
  windup: 1.33,
  minWindup: 0.92,
  recovery: 1.09,
  power: 1.28,
  color: ice,
};
// The dark duel alternates a safe centre with a close cut. Each link gets a
// fresh target and ground mark, including the dash back across the first lane.
const violet = 0xb654ff;
const cut: Move = { ...returnCut, title: 'Filo de sombra', radius: 5.6, angle: 2.23,
  color: violet, minWindup: .45, recovery: 1.25 };
const lunge: Move = { ...draw, title: 'Paso umbrío', length: 13, range: 12,
  color: violet, minWindup: .5, duration: .32 };
const cross: Move = { ...sky, title: 'Cruz de medianoche', radius: 2.25, range: 18,
  color: violet, minWindup: .72 };
const eclipse: Move = { ...halo, title: 'Eclipse negro', range: 8.5, radius: 9,
  innerRadius: 2.7, color: 0xd685ff, minWindup: .78,
  next: { ...cut, title: 'Núcleo del eclipse', radius: 3.8, angle: Math.PI,
    minWindup: .65, parry: false, recovery: 1.7 } };
const pursuit: Move = { ...lunge, next: cut };

// The scar runs back along the distance actually travelled. Even a charge
// stopped by a wall only lights up the stretch on this side of it.
export function eclipseWake(from: XZ, to: XZ, radius: number): XZ[] {
  const dx = to.x - from.x, dz = to.z - from.z;
  // Centre each blast inside its segment so the end caps stay close to the blade.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (1.5 * radius)));
  return Array.from({ length: steps }, (_, i) => ({
    x: from.x + dx * (i + .5) / steps, z: from.z + dz * (i + .5) / steps,
  }));
}

const scarlet = 0xff365c;
const reaper: Move = { ...lunge, title: 'Segador del vacío', range: 17, length: 19.5,
  duration: .38, minWindup: .58 };
const wake: Move = { ...cross, title: 'Cicatriz · sal de la estela', layout: 'wake',
  radius: 1.85, range: 20, color: scarlet, minWindup: .64 };
const pursuitWave: Move = { title: 'Colmillos del vacío', shape: 'wave', range: 19,
  length: 21, width: .64, fan: 5, spread: .22, color: violet,
  windup: .93, minWindup: .55, recovery: 1.42, power: 1.08 };
const orbit: Move = { ...pursuitWave, title: 'Doce lunas', fan: 12, spread: Math.PI / 6,
  length: 15, width: .58, minWindup: .69 };
const sever: Move = { ...cut, title: 'Decapitación · a su espalda', angle: 2.35,
  radius: 8, range: 7, color: scarlet, parry: false, power: 1.45, minWindup: .86,
  recovery: 1.9, exhaustion: 1.15 };

// The first scar punishes a retreat with projectiles. Totality instead
// commits to a second pass, even if its target stayed close.
export function wakeFinisher(next: Move, distance: number) {
  return next.shape === 'arc' && distance >= next.radius ? pursuitWave : next;
}

export const wezaemonMoves = {
  umbraScar: { ...reaper, next: { ...wake, next: cut } },
  umbraScissors: { ...cut, title: 'Tijeras de sombra', angle: 1.65, minWindup: .56,
    next: { ...cut, title: 'Tajo inverso', turn: Math.PI, angle: 1.65, parry: false,
      color: scarlet, minWindup: .54, next: cross } },
  umbraVortex: { ...orbit, range: 11, next: {
    ...halo, title: 'Vórtice · entra al centro', radius: 12, innerRadius: 3, pull: 4,
    minWindup: .81, power: 1.05, color: violet, next: {
      ...cut, title: 'Colapso · sal del centro', angle: Math.PI, radius: 4.7,
      parry: false, color: scarlet, minWindup: .76, recovery: 2.2,
    },
  } },
  umbraTotality: { ...reaper, title: 'Eclipse total', color: scarlet, next: {
    ...wake, next: { ...reaper, title: 'Retorno del segador', next: { ...orbit, next: sever } },
  } },
  umbraCut: cut,
  umbraHunt: pursuit,
  umbraCross: cross,
  umbraEclipse: eclipse,
  umbraReturn: { ...lunge, title: 'Doble ocaso', next: { ...pursuit, title: 'Retorno de la sombra' } },
  umbraFan: {
    title: 'Nueve lunas', shape: 'wave', range: 17, length: 19, width: .68, fan: 9, spread: .28,
    windup: 1.1, minWindup: .66, recovery: 1.15, power: 1.05, color: violet, next: cross,
  },
  umbraSentence: { ...cross, title: 'Sentencia del eclipse', next: { ...lunge, range: 18, length: 18, duration: .42, next: eclipse } },
  wezaSky: sky,
  wezaDraw: draw,
  wezaCut: returnCut,
  wezaHalo: halo,
  wezaDouble: { ...draw, next: returnCut },
  wezaFan: {
    title: 'Cinco lunas',
    shape: 'wave',
    range: 15,
    length: 17,
    width: 0.65,
    fan: 5,
    spread: 0.36,
    windup: 1.19,
    minWindup: 0.82,
    recovery: 1.14,
    power: 1.05,
    color: ice,
  },
  wezaJudgment: {
    ...sky,
    title: 'Cielo partido',
    layout: 'ring',
    color: hot,
    next: { ...draw, color: hot, range: 14, length: 13, duration: 0.4, next: halo },
  },
} satisfies Record<string, Move>;

// The guardian is always level 105. Event power follows the player's level,
// including level-ups during a visit. The dark duel has its own choreography.
export function advancedThunder(en: Pick<Enemy, 'kind' | 'eventPower'>) {
  return en.kind === 'wezaemon' && (en.eventPower?.lv ?? 0) > 70;
}

const chase: Move = {
  ...draw, title: 'Relámpago rasante', range: 15, length: 17.5, duration: .39,
  minWindup: .62, next: { ...returnCut, title: 'Revés del guardián', minWindup: .55 },
};
const riposte: Move = {
  ...returnCut, title: 'Guardia del trueno', angle: 1.68,
  next: { ...sky, title: 'Relámpago partido', layout: 'line', radius: 1.8, minWindup: .68 },
};
// A real deflection changes the follow-up. Neither link can parry again.
export const thunderReprisal: Move = {
  ...halo, title: 'Represalia · rompe el cerco', radius: 5.3, innerRadius: 0,
  windup: .91, minWindup: .62, power: 1.45,
  next: { ...sky, title: 'Trueno perseguidor', layout: 'cross', minWindup: .73, power: 1.25 },
};
const moons: Move = {
  ...wezaemonMoves.wezaFan, title: 'Siete lunas', fan: 7, spread: .32, minWindup: .72,
};
const moonStorm: Move = { ...moons, next: sky };
const hunt: Move = { ...sky, title: 'Caza de la tormenta', minWindup: .79, next: chase };

// The second set cuts through the gaps of the first, even if the target
// has moved. In the final phase the safe centre closes, then opens again.
const spokes: Move = {
  shape: 'arc', title: 'Seis relámpagos', spokes: 6, angle: .29, innerRadius: 2.1,
  range: 10, radius: 11, color: ice, windup: 1.2, minWindup: .85, recovery: 1.4, power: 1.17,
};
const turn: Move = {
  ...spokes, title: 'Contracorriente', turn: Math.PI / 6, minWindup: .72, recovery: 1.65,
};
const wheel: Move = { ...spokes, next: turn };
const finale: Move = {
  ...spokes, title: 'Rueda carmesí', color: hot,
  next: { ...turn, color: hot, next: {
    ...halo, title: 'Estallido · sal del centro', innerRadius: 0, radius: 4.6,
    minWindup: .74, power: 1.24,
    next: { ...halo, title: 'Calma · vuelve al centro', innerRadius: 3.1, radius: 11,
      minWindup: .92, exhaustion: 1.35 },
  } },
};

// Decide only while chasing. Once a warning appears every link is committed.
export function thunderTurn(phase: number, swings: number, distance: number): Move {
  const response = distance <= riposte.range ? riposte : chase;
  const slot = swings % 4;
  if (slot === 0) return phase === 3 ? finale : phase === 2 ? wheel : hunt;
  if (slot === 1) return response;
  if (slot === 2) return phase === 1 ? moons : moonStorm;
  return phase === 1 ? wezaemonMoves.wezaDouble : phase === 2 ? hunt : wezaemonMoves.wezaJudgment;
}
