import type { EnemyMove, Move } from './enemy-moves';

// The first two strikes must still reach a target carried to the edge of the ring.
const sequences = {
  karvax: ['faultTeeth', 'carapaceRush', 'ironPincer', 'cinderSting'],
  selyth: ['queenKiss', 'jadeSpines', 'twinStings', 'queenKiss'],
  morveth: ['widowLeap', 'widowBite', 'bloodShroud', 'widowLeap'],
  nayra: ['silkFan', 'abyssKnots', 'silkStep', 'silkFan']
} as const satisfies Record<string, readonly EnemyMove[]>;

export type BroodBoss = keyof typeof sequences;
export const isBroodBoss = (kind: string): kind is BroodBoss => Object.hasOwn(sequences, kind);

export const FRONT_TIME = .4;
export const shockFront = (progress: number) => 1 - (1 - Math.min(1, Math.max(0, progress))) ** 2.6;

/** Borrow the lords' animation, palette and warning shapes, never their full combos or crowd control. */
export function broodCounter(kind: BroodBoss, phase: number, moveDef: (id: EnemyMove) => Move): Move {
  const ids = sequences[kind].slice(0, phase + 1);
  let next: Move | undefined;
  for (let i = ids.length - 1; i >= 0; i--) {
    const windup = i === 0 ? .54 : next ? .4 : .48;
    const move: Move = {
      ...moveDef(ids[i]), next, windup, minWindup: windup, recovery: 2.65,
      power: next ? .4 : .55
    };
    if (move.shape === 'charge') {
      move.duration = .32;
      move.width = .94;
    } else if (move.shape === 'arc') {
      move.pull = 0;
      move.angle = .92;
    } else if (move.shape === 'wave') {
      move.fan = 3;
      move.width = .56;
    } else if (move.shape === 'zones') {
      move.radius = Math.min(1.48, move.radius);
      move.effect = 'curse';
    }
    next = move;
  }
  return next!;
}
