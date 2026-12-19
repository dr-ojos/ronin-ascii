// Only summoned Shidens use these colours. Keep stable objects for the crescent material cache.
import type { EnemyKind } from './types';
import type { EnemyMove } from './enemy-moves';
import type { ElementInk } from './melee-elements';
import type { Palette } from './shiden-fx';

const SHADOW_BLADE: Palette = {
  core: 0xcaffff, mid: 0x00efff, edge: 0x008bbd, spark: 'plasma', accent: 0x38faff
};
const SHADOW_FINISHER: Palette = {
  core: 0xeaffff, mid: 0x20faff, edge: 0x00aedb, spark: 'plasma', accent: 0x80ffff
};

const CRIMSON_BLADE: Palette = {
  core: 0xff95a3, mid: 0xff0738, edge: 0xb00023, spark: 'plasma', accent: 0xff2747
};
const CRIMSON_FINISHER: Palette = {
  core: 0xffc3cb, mid: 0xff143d, edge: 0xdc0027, spark: 'plasma', accent: 0xff5265
};

export function shidenShadowTone(kind?: EnemyKind, finisher = false) {
  if (kind === 'shidenCarmesi') return finisher ? CRIMSON_FINISHER : CRIMSON_BLADE;
  return finisher ? SHADOW_FINISHER : SHADOW_BLADE;
}

// Keep the original elemental shapes and the frost crescent's stagger bonus.
const lightning: ElementInk = { id: 'rayo', glow: SHADOW_BLADE.mid, edge: SHADOW_BLADE.core };
const crimson = { glow: CRIMSON_BLADE.mid, edge: CRIMSON_BLADE.core };
const storm: ElementInk = { id: 'rayo', ...crimson };
const fire: ElementInk = { id: 'fuego', ...crimson, smoke: 0x59071c };
const ice: ElementInk = { id: 'hielo', ...crimson };
export function shidenShadowInk(kind: EnemyKind, move: EnemyMove) {
  if (kind === 'shidenNeon') return lightning;
  if (kind === 'shidenCarmesi') return move === 'crescent' ? ice : move === 'storm' || move === 'thunder' ? storm : fire;
}
