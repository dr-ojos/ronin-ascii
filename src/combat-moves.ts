import type { ClassId } from './classes';
import type { TechniqueId } from './techniques';
import type { AttackKind, WeaponForm } from './types';

/** `daze`: seconds the oni struck stays dazed (the sōhei's staff), scaled by the weapon's own `daze` */
export interface Strike { at: number; arc: number; power: number; offset?: number; quake?: boolean; daze?: number }
export interface Move {
  duration: number; reach: number; strikes: readonly Strike[];
  /** forward speed (m/s) while the move carries you, and when (attack progress) */
  lunge: number; lungeAt?: readonly [number, number];
  /** leaps (weapon-poses.ts `rise`): untouchable while in the air */
  air?: boolean;
}
// Each weapon has a chain of three cuts on K (index 0..2) and its own heavy attack on L (index 3).
// Strike times match the impact keyframes of the animations (samurai.ts, weapon-poses.ts).
const doubleCut = (first: number): Move => ({
  duration: 0.52, lunge: 3.2, reach: 2.7, strikes: [
    { at: 0.36, arc: 1.13, offset: first * 0.23, power: 0.62 },
    { at: 0.60, arc: 1.13, offset: -first * 0.23, power: 0.61 }
  ]
});
export const moves: Record<WeaponForm, readonly [Move, Move, Move, Move]> = {
  katana: [
    { duration: 0.38, lunge: 3, reach: 2.8, strikes: [{ at: 0.45, arc: 1.35, power: 1 }] },                    // kesa-giri
    { duration: 0.4, lunge: 3, reach: 2.8, strikes: [{ at: 0.43, arc: 1.35, power: 1.05 }] },                   // kiriage
    { duration: 0.55, lunge: 3, reach: 3.3, strikes: [{ at: 0.5, arc: Math.PI, power: 1.8 }] },                // full turn
    { duration: 0.78, lunge: 0, reach: 3.4, strikes: [{ at: 0.45, arc: 1.25, power: 2.6 }] }  // iai
  ],
  spear: [
    { duration: 0.42, lunge: 3.8, reach: 2.8, strikes: [{ at: 0.41, arc: 0.40, power: 1 }] },
    { duration: 0.5, lunge: 3.4, reach: 2.8, strikes: [{ at: 0.28, arc: 0.40, power: 0.65 }, { at: 0.52, arc: 0.40, power: 0.75 }] },
    { duration: 0.59, lunge: 2.1, reach: 2.9, strikes: [{ at: 0.48, arc: 1.55, power: 1.62 }] },
    { duration: 0.95, lunge: 0, reach: 3.1,
      strikes: [{ at: 0.36, arc: Math.PI, power: 0.9 }, { at: 0.72, arc: 0.42, power: 2.3 }] }
  ],
  broad: [
    { duration: 0.46, lunge: 2.2, reach: 2.85, strikes: [{ at: 0.52, arc: 1.57, power: 1 }] },
    { duration: 0.46, lunge: 2.2, reach: 2.85, strikes: [{ at: 0.52, arc: 1.57, power: 1 }] },
    { duration: 0.7, lunge: 1.5, reach: 3.2, strikes: [{ at: 0.52, arc: Math.PI, power: 2 }] },
    { duration: 0.92, lunge: 0, reach: 3.4, air: true, strikes: [{ at: 0.55, arc: Math.PI, power: 2.9, quake: true }] }
  ],
  dual: [
    doubleCut(-1), doubleCut(1),
    { duration: 0.62, lunge: 3.2, reach: 2.9, strikes: [{ at: 0.49, arc: 1.7, power: 1.2 }, { at: 0.7, arc: 1.7, power: 0.7 }] },
    { duration: 1.05, lunge: 0, reach: 2.9, air: true, strikes: [
      { at: 0.34, arc: Math.PI, power: 0.55 }, { at: 0.5, arc: Math.PI, power: 0.55 }, { at: 0.66, arc: Math.PI, power: 0.55 },
      { at: 0.82, arc: Math.PI, power: 1.4, quake: true }] }
  ],
  // the bō: wide swings, an overhead blow and the wheel; every blow dazes the oni it lands on
  staff: [
    { duration: 0.46, lunge: 2.8, reach: 3.0, strikes: [{ at: 0.48, arc: 1.45, power: 0.95, daze: 0.45 }] },
    { duration: 0.46, lunge: 2.8, reach: 3.0, strikes: [{ at: 0.48, arc: 1.45, power: 0.95, daze: 0.45 }] },
    { duration: 0.62, lunge: 2.4, reach: 3.2, strikes: [{ at: 0.54, arc: 0.9, power: 1.7, daze: 1.2 }] },
    { duration: 1.0, lunge: 0, reach: 3.3, strikes: [
      { at: 0.3, arc: Math.PI, power: 0.8, daze: 0.5 }, { at: 0.72, arc: Math.PI, power: 2.2, quake: true, daze: 1.8 }] }
  ],
  // odachi: long sweeping rising draw, wide horizontal sweep, lunging overhead cleave, and 360 horizon crescent
  odachi: [
    { duration: 0.48, lunge: 3.0, reach: 3.1, strikes: [{ at: 0.48, arc: 1.55, power: 1.05 }] },
    { duration: 0.50, lunge: 2.6, reach: 3.25, strikes: [{ at: 0.46, arc: 1.9, power: 1.15 }] },
    { duration: 0.64, lunge: 6.5, lungeAt: [0.22, 0.54], reach: 3.4, strikes: [{ at: 0.54, arc: 1.3, power: 1.95 }] },
    { duration: 0.92, lunge: 0, reach: 3.6, strikes: [
      { at: 0.42, arc: Math.PI, power: 1.2 }, { at: 0.62, arc: Math.PI, power: 1.8 }] }
  ],
  // rapier: ultra-fast piercing thrusts, flick + thrust, triple needle flurry, and a blinding lightning dash-skewer
  rapier: [
    { duration: 0.34, lunge: 5.5, reach: 3.0, strikes: [{ at: 0.38, arc: 0.48, power: 0.95 }] },
    { duration: 0.46, lunge: 4.5, reach: 3.0, strikes: [
      { at: 0.30, arc: 1.1, power: 0.62 }, { at: 0.58, arc: 0.48, power: 0.78 }] },
    { duration: 0.58, lunge: 4.0, reach: 3.1, strikes: [
      { at: 0.26, arc: 0.52, power: 0.55 }, { at: 0.48, arc: 0.52, power: 0.62 }, { at: 0.70, arc: 0.52, power: 0.88 }] },
    { duration: 0.84, lunge: 0, reach: 3.5, strikes: [
      { at: 0.44, arc: 0.58, power: 2.1 }, { at: 0.70, arc: 1.45, power: 1.1 }] }
  ],
  // cleaver (zanbato): brutal earth-scraping uppercut, seismic vertical slam, 360 colossal cleave, and leaping earth hammer
  cleaver: [
    { duration: 0.52, lunge: 2.0, reach: 3.0, strikes: [{ at: 0.52, arc: 1.45, power: 1.15 }] },
    { duration: 0.56, lunge: 2.4, reach: 3.1, strikes: [{ at: 0.54, arc: 1.15, power: 1.35, quake: true }] },
    { duration: 0.76, lunge: 1.6, reach: 3.4, strikes: [{ at: 0.54, arc: Math.PI, power: 2.2 }] },
    { duration: 1.06, lunge: 0, reach: 3.6, air: true, strikes: [
      { at: 0.34, arc: Math.PI, power: 0.9 }, { at: 0.68, arc: Math.PI, power: 3.1, quake: true, daze: 1.4 }] }
  ]
};

// A projected edge helps short weapons most. Keep the ordering of long
// weapons and apply tempering and rune bonuses after the base adjustment.
export function projectedReach(base: number) {
  return base + Math.max(.45, Math.min(1.2, 1.12 - .4*base));
}

export function followDistance(distance: number, reach: number) {
  return Math.min(.6, Math.max(0, distance - Math.max(2.4,reach - 1.4)));
}

// V and L share their launch speed and duration. L replaces the old per-weapon
// step and always arrives by the first strike, even on a fully upgraded blade.
export const DASH_SPEED = 18, DASH_TIME = .2;
export function rushStep(elapsed: number, dt: number, duration: number) {
  const end = Math.min(duration, elapsed + dt);
  return DASH_SPEED * DASH_TIME * Math.max(0, end - elapsed) / duration;
}

// Clip the forward step only against targets inside the path of the charge.
// Leave room for the blade and never pull the player backwards at close range.
export function stopBeforeTarget(step: number, forward: number, sideways: number, size: number) {
  const gap = .64 + .4 * size;
  if (forward <= 0 || Math.abs(sideways) >= gap) return step;
  return Math.min(step, Math.max(0, forward - gap));
}

// K+L has a single contact frame across all forms. The short hop, hands,
// damage event and ground fracture use the same normalized clock.
export const plunge: Move = {
  duration: .9, reach: 3.35, lunge: 0, lungeAt: [.12,.61],
  strikes: [{ at: .61, arc: 1.58, power: 5.4, quake: true, daze: .75 }]
};
// A fixed distance rather than a speed keeps faster weapons from falling short.
export function plungeDistance(targetDistance = Infinity) {
  return Math.min(3.2, Math.max(0, targetDistance-1.38));
}
export function plungeMotion(p: number, initialHeight = 0) {
  const [start, end] = plunge.lungeAt!;
  const u = Math.min(1, Math.max(0, (p-start)/(end-start)));
  const travel = u*u*(3-2*u);
  return { travel, height: initialHeight*(1-travel) + 4*.83*u*(1-u) };
}

// Several single blades use the katana mesh but have a different fighting style.
// Keep the model, inventory and class restrictions independent of the choreography.
const bladeStyles: Record<string, WeaponForm> = {
  sakura: 'rapier', jangdo: 'rapier', 'dao-tigre': 'broad', nodachi: 'odachi',
  marea: 'odachi', susanoo: 'cleaver', sainggeom: 'odachi', raiken: 'rapier'
};
export function attackForm(id: string, model: WeaponForm = 'katana'): WeaponForm {
  return model === 'katana' ? bladeStyles[id] ?? model : model;
}

// J always clears space around the player. The second hit of the rapier is
// deliberately directional. Power is the full value, independent of K3.
interface Sweep extends Move { name: string; comboName: string; heavyName: string }
export const sweeps: Record<WeaponForm, Sweep> = {
  katana: { name: 'Luna creciente', comboName: 'Cortes alternos y giro', heavyName: 'Desenvaine veloz',
    duration: .55, reach: 3.3, lunge: 0, strikes: [{ at: .49, arc: Math.PI, power: 1.44 }] },
  spear: { name: 'Órbita del dragón', comboName: 'Estocadas y barrido', heavyName: 'Giro y embestida',
    duration: .64, reach: 3.1, lunge: 0, strikes: [{ at: .45, arc: Math.PI, power: 1.34 }] },
  broad: { name: 'Siega de hierro', comboName: 'Diagonales y giro', heavyName: 'Salto quebrador',
    duration: .72, reach: 3.25, lunge: 0, strikes: [{ at: .56, arc: Math.PI, power: 1.65, daze: .32 }] },
  dual: { name: 'Tijera del eclipse', comboName: 'Cortes dobles y cruce', heavyName: 'Torbellino aéreo',
    duration: .63, reach: 2.9, lunge: 0, strikes: [
      { at: .36, arc: Math.PI, power: .72 }, { at: .65, arc: Math.PI, power: .82 }] },
  staff: { name: 'Eco del templo', comboName: 'Vaivén y golpe vertical', heavyName: 'Rueda sísmica',
    duration: .73, reach: 3.2, lunge: 0, strikes: [
      { at: .35, arc: Math.PI, power: .52, daze: .38 }, { at: .69, arc: Math.PI, power: .92, daze: 1.2 }] },
  odachi: { name: 'Horizonte ascendente', comboName: 'Alzada y corte vertical', heavyName: 'Doble horizonte',
    duration: .68, reach: 3.5, lunge: 0, strikes: [{ at: .51, arc: Math.PI, power: 1.63 }] },
  rapier: { name: 'Rosa de agujas', comboName: 'Ráfaga de estocadas', heavyName: 'Finta y contraataque',
    duration: .59, reach: 3.1, lunge: 0, strikes: [
      { at: .39, arc: Math.PI, power: .88 }, { at: .78, arc: .53, power: .8 }] },
  cleaver: { name: 'Ruptura de tierra', comboName: 'Alzada y aplastamiento', heavyName: 'Martillo aéreo',
    duration: .82, reach: 3.4, lunge: 0, strikes: [{ at: .61, arc: Math.PI, power: 1.82, quake: true }] }
};

// Single impacts have their own anticipation. Keep the weapon's duration,
// reach, power, and all paired beats (including the directional riposte).
export const sweepSchools: Record<ClassId, { name: string; cue: TechniqueId; at: number }> = {
  ronin:   { name: 'Relámpago de plata', cue: 'iai', at: .40 },
  lumen:   { name: 'Alas del vendaval', cue: 'viento', at: .44 },
  jinwoo:  { name: 'Garras del umbral', cue: 'espectros', at: .36 },
  igris:   { name: 'Corona de brasas', cue: 'fuego', at: .62 },
  sohei:   { name: 'Campana de bronce', cue: 'campana', at: .58 },
  xia:     { name: 'Constelación de jade', cue: 'feijian', at: .50 },
  hwarang: { name: 'Flor de Silla', cue: 'petalos', at: .54 }
};
const schoolMoves = new Map<string, Move>();
export function attackMove(form: WeaponForm, kind: AttackKind, combo: number, style?: ClassId): Move {
  if (kind === 'combined') return plunge;
  if (kind !== 'sweep') return moves[form][combo];
  const base = sweeps[form];
  if (!style || base.strikes.length > 1) return base;
  const key = style + form;
  let move = schoolMoves.get(key);
  if (!move) {
    move = { ...base, strikes: [{ ...base.strikes[0], at: sweepSchools[style].at }] };
    schoolMoves.set(key, move);
  }
  return move;
}
