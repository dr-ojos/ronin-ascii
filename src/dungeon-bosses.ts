// Portal encounters only. Each row is a full rotation, and each chained beat
// goes through the normal windup, interruption and collision code.
import type { EnemyMove, Move } from './enemy-moves';
import type { EnemyKind } from './types';

type Turn = Move | EnemyMove;
type Rotation = readonly [Move, ...Turn[]];
type Fight = readonly [Rotation, Rotation, Rotation, Rotation];

export const phaseNumbers = ['I', 'II', 'III', 'IV'];
export function dungeonPhase(hp: number, max: number) {
  return hp <= max * .2 ? 4 : hp <= max * .42 ? 3 : hp <= max * .7 ? 2 : 1;
}

// A second set turns half a spoke, hitting the gaps in the first warning.
// Its orientation stays relative to the first cast even if the target moves.
export function spokeYaws(yaw: number, count: number) {
  return Array.from({ length: count }, (_, i) => yaw + 2 * Math.PI * i / count);
}

export function inArc(move: Extract<Move, {shape:'arc'}>, yaw: number, dx: number, dz: number, padding = 0) {
  const d = Math.hypot(dx, dz);
  if (d < (move.innerRadius ?? 0) || d >= move.radius + padding) return false;
  const step = 2 * Math.PI / (move.spokes ?? 1);
  const delta = Math.atan2(dx, dz) - yaw;
  return Math.abs(delta - Math.round(delta / step) * step) <= move.angle;
}

function chain(...beats: Move[]): Move {
  // Only a completed three-beat finisher exhausts its caster. Copy the
  // final move so its shorter variants keep their normal recovery.
  if (beats.length === 3) beats[2] = { ...beats[2], exhaustion: 1.15 };
  return beats.reduceRight((next, beat) => ({ ...beat, next }));
}

function crown(title: string, color: number, spokes: number, radius: number, innerRadius = 1.65): Move {
  return { title, color, shape: 'arc', spokes, radius, innerRadius, angle: Math.PI * .48 / spokes,
    range: radius - .6, windup: 1.18, minWindup: .92, recovery: 1.84, power: .94 };
}
function turn(beat: Move): Move {
  if (beat.shape !== 'arc' || !beat.spokes) throw new Error('Expected a radial attack');
  return { ...beat, title: 'Giro · cambia de sector', turn: Math.PI / beat.spokes,
    windup: .98, minWindup: .8, recovery: 2, power: .88 };
}
function circle(title: string, color: number, radius: number, innerRadius = 0): Move {
  return { title, color, shape: 'arc', radius, innerRadius, angle: Math.PI, range: radius - .5,
    windup: 1.14, minWindup: .87, recovery: 2.12, power: 1.06 };
}
function mark(title: string, color: number, layout: Extract<Move,{shape:'zones'}>['layout'],
  effect: Extract<Move,{shape:'zones'}>['effect'], radius: number): Move {
  return { title, color, shape: 'zones', layout, effect, radius, range: 15,
    windup: 1.08, minWindup: .83, recovery: 1.73, power: effect === 'fire' ? .61 : .8 };
}
function fan(title: string, color: number, count: number, spread: number): Move {
  return { title, color, shape: 'wave', range: 13, length: 15, width: .65, fan: count, spread,
    windup: .93, minWindup: .68, recovery: 1.72, power: .76 };
}
function rush(title: string, color: number, motion: 'vault' | 'flank'): Extract<Move, {shape:'charge'}> {
  return { title, color, shape: 'charge', range: 11, width: 1.16, length: 12, duration: .39,
    motion, windup: .89, minWindup: .66, recovery: 1.55, power: .76 };
}

const purple = 0xb479ff, frost = 0x74eaff, ash = 0xff6c21, bone = 0x85ffbb, red = 0xff4623;
const crypt = crown('Cruz de ultratumba', purple, 4, 11);
const verdict = mark('Juicio del trueno', purple, 'cross', 'thunder', 1.55);
const snow = fan('Ventisca', frost, 5, .38);
const winter = circle('Ojo de la ventisca · acércate', frost, 10.5, 4.8);
const thaw = circle('Estallido glacial · sal', frost, 4.9);
const ice = crown('Cristal de invierno', frost, 6, 12, 2.6);
const furnace = mark('Río de ascuas', ash, 'line', 'fire', 1.58);
const crater = crown('Caldera partida', ash, 3, 9.8, 1.2);
const eruption = circle('Erupción · aléjate', ash, 5.2);
const charge = rush('Paso espectral', bone, 'flank');
const spears = fan('Legión sin rostro', bone, 5, .44);
const phalanx = crown('Falange de hueso', bone, 5, 10);
const dusk = mark('Sellos carmesí', red, 'ring', 'blades', 1.55);
const flash = rush('Relámpago rojo', red, 'flank');
const dawn = fan('Alba escarlata', red, 7, .38);
const magma = crown('Fisuras del volcán', 0xff5921, 4, 10.5, 1.25);
const lava = mark('Lava ascendente', 0xff5921, 'single', 'fire', 2.05);
const jade = crown('Corona de veneno', 0x42ffda, 5, 12, 2.1);
const venom = mark('Pinza de jade', 0x42ffda, 'pincers', 'curse', 1.45);
const blood = crown('Rosa de sangre', 0xff3863, 3, 9.6);
const leap = rush('Salto del osario', 0xff3863, 'vault');
const feast = circle('Banquete rojo · sal', 0xff3863, 4.7);
const loom = crown('Telar de sombras', 0xbe87ff, 6, 12, 2);
const knots = mark('Nudos del eclipse', 0xbe87ff, 'silk', 'curse', 1.38);

// The forge teaches the safe lane and the safe core separately before
// combining the leap with two opposite danger zones in the last phase.
const forge = 0xff5214, souls = 0x38ffcf;
const fissure: Move = { ...mark('Surcos de escoria', forge, 'rift', 'fire', 1.32), windup:1.64, minWindup:1.2 };
const choir: Move = { ...fan('Voces del crisol', souls, 5, .38), windup:1.32, minWindup:1 };
const forgeLeap: Move = { ...rush('Caída de la fragua', forge, 'vault'), duration:.74, windup:1.4, minWindup:1.05 };
const sanctuary: Move = { ...circle('Eclipse de ánimas', souls, 10.5, 3.85), windup:1.94, minWindup:1.51 };
const collapse: Move = { ...circle('Colapso del núcleo', forge, 4.62), windup:1.66, minWindup:1.32, recovery:3.31 };

const breach: Move = { title: 'Aríete de Iron', shape: 'charge', range: 11, length: 11.7, width: 1.45, duration: .55,
  windup: 1.13, minWindup: .83, recovery: 1.7, power: .91, color: 0x4ceaff };
const cleave = crown('Hendidura del hacha', 0x30eaff, 4, 10, 1.35);
const anvil = circle('Yunque del abismo · aléjate', 0x67fdff, 5.4);
// The cursed shield closes distance, then forces a switch between the safe
// centre of the outer ring and the unsafe centre of the axe slam.
const cinderRush: Move = { ...breach, title: 'Aríete de ceniza', color: 0xff4911 };
const cinderRing = circle('Cerco de brasas · acércate', 0xff5815, 10.6, 4.4);
const cinderSlam = circle('Yunque maldito · aléjate', 0xff9226, 4.8);
const cinderFan = fan('Filos de escoria', 0xff5915, 5, .38);
export const dungeonFights = {
  ironMaldito: [
    [cinderRush, 'cursedChop', cinderFan, 'cursedGuard'],
    [chain(cinderRush, cinderRing), 'cursedSweep', cinderFan, 'cursedGuard'],
    [chain(cinderRing, cinderSlam), 'cursedCharge', 'cursedChop', chain(cinderFan, cinderRush)],
    [chain(cinderRush, cinderRing, cinderSlam), 'cursedGuard', chain(cinderFan, cinderRush), 'cursedSweep']
  ],
  iron: [
    [breach, 'ironChop', 'ironGuard', 'ironSweep'],
    [chain(breach, anvil), 'ironGuard', cleave, 'ironChop'],
    [chain(cleave, turn(cleave)), chain(breach, anvil), 'ironSweep', 'ironGuard'],
    [chain(breach, cleave, turn(cleave)), 'ironGuard', chain(breach, anvil), chain(cleave, turn(cleave))]
  ],
  mordrath: [
    [fissure, 'titanHook', 'titanCleave', 'titanMarch'],
    [chain(fissure, choir), 'titanHarvest', 'titanMarch', 'titanSplinters'],
    [chain(sanctuary, collapse), 'titanCrucible', 'titanHarvest', 'titanMarch'],
    [chain(forgeLeap, sanctuary, collapse), 'titanSplinters', 'titanHarvest', 'titanCrucible']
  ],
  senorCripta: [
    [crypt, 'bladeRush', 'eclipseSlash', 'quake'],
    [chain(verdict, crypt), 'whirlwind', 'bladeRush', 'storm'],
    [chain(crypt, turn(crypt)), 'bladeRush', verdict, 'eclipseSlash'],
    [chain(crypt, turn(crypt), verdict), 'whirlwind', 'bladeRush', chain(verdict, crypt)]
  ],
  yukiOnna: [
    [snow, 'curse', 'gust', 'crescent'],
    [chain(winter, thaw), 'gust', snow, 'storm'],
    [chain(ice, turn(ice)), 'curse', chain(winter, thaw), snow],
    [chain(ice, winter, thaw), snow, chain(ice, turn(ice)), 'storm']
  ],
  kagutsuchi: [
    [furnace, 'hook', 'slam', 'fire'],
    [chain(crater, eruption), 'hook', furnace, 'whirlwind'],
    [chain(furnace, crater), 'quake', chain(crater, turn(crater)), 'hook'],
    [chain(crater, turn(crater), eruption), 'hook', chain(furnace, crater), 'quake']
  ],
  daimyoHueso: [
    [spears, 'bladeRush', 'riposte', 'crescent'],
    [chain(charge, spears), 'riposte', phalanx, 'bladeRush'],
    [chain(phalanx, turn(phalanx)), 'shockwave', chain(charge, spears), 'riposte'],
    [chain(charge, phalanx, turn(phalanx)), 'riposte', chain(spears, charge), 'shockwave']
  ],
  shidenCarmesi: [
    [dusk, 'twinStep', 'bladeRain', 'shadowCut', 'riposte'],
    [chain(flash, dawn), 'hollowMoon', 'bladeRain', 'twinStep', 'eclipseSlash'],
    [chain(dusk, flash), 'eightMoons', 'twinStep', dawn, 'hollowMoon'],
    [chain(dusk, flash, dawn), 'hollowMoon', 'eightMoons', chain(flash, dawn), 'bladeRain']
  ],
  karvax: [
    [magma, 'carapaceRush', 'ironPincer', 'cinderSting'],
    [chain(magma, lava), 'burningClasp', 'faultTeeth', 'carapaceRush'],
    [chain(magma, turn(magma)), 'calderaMaul', 'faultTeeth', lava],
    [chain(magma, turn(magma), lava), 'carapaceRush', 'calderaMaul', 'faultTeeth']
  ],
  selyth: [
    [venom, 'jadeSpines', 'queenKiss', 'queenScissors'],
    [chain(venom, jade), 'broodDance', 'twinStings', 'queenKiss'],
    [chain(jade, turn(jade)), 'hiveSentence', 'jadeSpines', venom],
    [chain(venom, jade, turn(jade)), 'broodDance', 'hiveSentence', 'queenKiss']
  ],
  morveth: [
    [blood, 'widowLeap', 'widowBite', 'bloodShroud'],
    [chain(leap, blood), 'widowHunt', 'bloodShroud', 'widowBite'],
    [chain(blood, turn(blood)), 'widowFeast', chain(leap, feast), 'widowBite'],
    [chain(leap, blood, feast), 'widowHunt', chain(blood, turn(blood)), 'widowFeast']
  ],
  nayra: [
    [knots, 'silkStep', 'silkFan', 'voidCocoon'],
    [chain(loom, knots), 'silkDance', 'voidCocoon', 'silkFan'],
    [chain(loom, turn(loom)), 'voidLoom', 'silkDance', knots],
    [chain(loom, turn(loom), knots), 'silkDance', 'voidLoom', 'silkFan']
  ]
} satisfies Partial<Record<EnemyKind, Fight>>;

export function dungeonFight(kind: EnemyKind, room: string | undefined, boss: EnemyKind | undefined, castle: boolean): Fight | undefined {
  if (!castle && room && kind === boss && Object.hasOwn(dungeonFights, kind)) return dungeonFights[kind as keyof typeof dungeonFights];
}
