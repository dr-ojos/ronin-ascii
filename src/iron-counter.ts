import type { Move } from './enemy-moves';
import type { IronKind } from './iron';
import type { ElementInk } from './melee-elements';

export const ironCounterName = (kind: IronKind) => kind === 'iron' ? 'Yunque espectral' : 'Sentencia de ceniza';

// Aim each beat independently. Phase IV uses the dungeon finale instead.
export function ironCounter(kind: IronKind, phase: number, ink: ElementInk): Move {
  const cursed = kind === 'ironMaldito';
  const base = (windup: number, next?: Move) => ({
    title: ironCounterName(kind), next, color: ink.glow, range: 15, windup, minWindup: windup,
    recovery: 2.65, power: next ? .4 : .55
  });
  const end: Move | undefined = phase < 3 ? undefined : cursed
    ? { ...base(.5), shape: 'wave', length: 16, width: .85, fan: 1, spread: .44 }
    : { ...base(.5), shape: 'zones', radius: 1.28, layout: 'ring', effect: 'thunder' };
  const slam: Move | undefined = phase < 2 ? undefined : {
    ...base(end ? .42 : .5, end), shape: 'arc', radius: 4.8, angle: Math.PI, motion: 'crush'
  };
  const rush: Move = {
    ...base(slam ? .42 : .5, slam), shape: 'charge', width: .96, duration: cursed ? .38 : .32,
    length: cursed ? 14 : 10, motion: cursed ? 'vault' : undefined
  };
  return cursed
    ? { ...base(.56, rush), shape: 'wave', length: 16, width: .51, fan: 5, spread: .31 }
    : { ...base(.56, rush), shape: 'zones', radius: 1.28, layout: 'line', effect: 'thunder' };
}
