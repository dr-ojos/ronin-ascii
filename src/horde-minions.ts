import type { Move } from './enemy-moves';

// The lesser castes of the hordes beyond hounds, rams and acolytes. Each one
// borrows a demon body (enemies.ts `creature`) under its own size and colour
// and asks something different of the player:
//  - brasero errante: fast, and bursts into flame when it dies: step away
//  - heraldo de la horda: its banner quickens every demon around it: kill it first
//  - tejedor de grietas: from afar it opens burning rifts in a cross
//  - verdugo infernal: guards light cuts from the front: break it with a heavy one
export type MinionKind = 'brasero' | 'heraldo' | 'tejedorGrieta' | 'verdugoInfernal';

export const MINION_TINT: Record<MinionKind, number> = {
  brasero: 0xffc79a, heraldo: 0xd9b46a, tejedorGrieta: 0xb79cff, verdugoInfernal: 0xff8a8a
};

const ember = 0xffa020, gold = 0xffc847, rift = 0xb45cff, blood = 0xff2a3a;
export const minionMoves = {
  emberDash: { shape: 'charge', range: 5, length: 5.8, width: .7, duration: .3, windup: .58, minWindup: .45, recovery: 1, power: .9, color: ember },
  emberBurst: { title: 'Estallido de brasas', shape: 'arc', motion: 'crush', range: 2.2, radius: 2.9, angle: Math.PI,
    windup: .82, minWindup: .64, recovery: 1.3, power: 1.05, color: 0xff7a1a },
  bannerSlam: { title: 'Golpe del estandarte', shape: 'arc', motion: 'crush', range: 3, radius: 3.6, angle: 1.2,
    windup: 1, minWindup: .8, recovery: 1.1, power: 1, color: gold,
    next: { title: 'Grito de guerra', shape: 'arc', range: 4, radius: 4.4, innerRadius: 1.4, angle: Math.PI,
      windup: .85, minWindup: .72, recovery: 1.6, power: .7, color: gold } },
  bannerSweep: { shape: 'wave', range: 8, length: 9, width: .8, fan: 3, spread: .4, windup: 1.1, minWindup: .86, recovery: 1.6, power: .8, color: gold },
  riftPools: { title: 'Grietas ardientes', shape: 'zones', range: 11, radius: 1.3, layout: 'cross', effect: 'fire',
    windup: 1.3, minWindup: 1, recovery: 2.2, power: .7, color: rift },
  riftLash: { shape: 'wave', range: 10, length: 11, width: .7, windup: .95, minWindup: .78, recovery: 1.5, power: .9, color: rift },
  hellGuard: { title: 'Guardia del verdugo', shape: 'arc', range: 3, radius: 3.6, angle: .7, parry: true,
    windup: .95, minWindup: .8, recovery: 1, power: 1.15, color: blood },
  executionCleave: { title: 'Tajo de ejecución', shape: 'arc', motion: 'crush', range: 3.4, radius: 4, angle: .8,
    windup: 1.15, minWindup: .9, recovery: 1.2, power: 1.35, color: blood,
    next: { title: 'Surco de sangre', shape: 'wave', range: 9, length: 9, width: .9, windup: .7, minWindup: .6, recovery: 1.7, power: .85, color: blood } },
  bloodSweep: { shape: 'arc', range: 3, radius: 3.8, angle: 1.9, windup: .85, minWindup: .7, recovery: 1.3, power: 1, color: blood }
} satisfies Record<string, Move>;

/** the brasero's death: how long the embers smoulder, how far they reach and how hard */
export const EMBER_DEATH = { delay: .8, radius: 2.7, power: 1.5 };
/** the heraldo's banner: how far it reaches and how much quicker its demons strike */
export const BANNER = { radius: 8, tempo: .78 };
