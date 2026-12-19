// Every link has its own locked target, warning and dodge window.
import type { Move } from './enemy-moves';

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
export const wezaemonMoves = {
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
