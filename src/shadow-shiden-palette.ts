// Only summoned Shidens use these colours. Keep stable objects for the crescent material cache.
import type { EnemyKind } from './types';
import type { EnemyMove } from './enemy-moves';
import type { ElementInk } from './melee-elements';
import type { Palette } from './shiden-fx';

export const SHADOW_BLADE: Palette = {
  core: 0xcaffff, mid: 0x00efff, edge: 0x008bbd, spark: 'plasma', accent: 0x38faff
};
export const SHADOW_FINISHER: Palette = {
  core: 0xeaffff, mid: 0x20faff, edge: 0x00aedb, spark: 'plasma', accent: 0x80ffff
};

// Keep the original elemental shapes and the frost crescent's stagger bonus.
const colors = { glow: SHADOW_BLADE.mid, edge: SHADOW_BLADE.core };
const lightning: ElementInk = { id: 'rayo', ...colors };
const fire: ElementInk = { id: 'fuego', ...colors, smoke: 0x064b60 };
const ice: ElementInk = { id: 'hielo', ...colors };
export function shidenShadowInk(kind: EnemyKind, move: EnemyMove) {
  if (kind === 'shidenNeon') return lightning;
  if (kind === 'shidenCarmesi') return move === 'crescent' ? ice : move === 'storm' || move === 'thunder' ? lightning : fire;
}
