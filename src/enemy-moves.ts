import * as THREE from 'three';
import { spokeYaws, dungeonFight } from './dungeon-bosses';
import { state } from './state';
import { warningMaterial } from './ground-warning';
import { collide } from './physics';
import { scene } from './renderer';
import { surfaceY } from './structures';
import { titanMoves, forgeRift } from './mordrath';
import { northernMoves } from './northern-bosses';
import { realmMoves } from './realms';
import { legionMoves } from './legion';
import { eclipseMoves } from './eclipse-foes';
import { golemMoves } from './golem-moves';
import { wolfMoves } from './wolf-moves';
import { frozenJaws, isAmbush, lycaonMoves } from './lycaon-moves';
import { advancedThunder, eclipseWake, wezaemonMoves } from './wezaemon-moves';
import { foeWindupAt, level } from './progression';
import type { Enemy, XZ } from './types';
import { hordeMoves, lunarRing, specialLane } from './horde-moves';
import { silkKnots, spiderMoves } from './spider-moves';
import { pincerRows, scorpionMoves } from './scorpion-moves';
import { minionMoves } from './horde-minions';
import { isHordeBoss } from './hordes';
import { attackLanes, shidenTechniques } from './shiden-techniques';
import { roninTechniques } from './ronin-techniques';

export type Move = {
  motion?: 'vault' | 'flank' | 'crush';
  title?: string;
  next?: Move;
  minWindup?: number;
  exhaustion?: number;
  range: number;
  windup: number;
  recovery: number;
  power: number;
  color: number;
} & (
  | { shape: 'arc'; radius: number; angle: number; spokes?: number; turn?: number; innerRadius?: number; pull?: number; parry?: boolean; heal?: number }
  | { shape: 'charge'; length: number; width: number; duration?: number }
  /** Waves thrown at once, spread radians apart, each with its own ground mark. */
  | { shape: 'wave'; length: number; width: number; fan?: number; spread?: number }
  | { shape: 'zones'; radius: number; layout: 'single' | 'line' | 'cross' | 'ring' | 'pincers' | 'silk' | 'rift' | 'wake' | 'jaws'; effect: 'curse' | 'wind' | 'thunder' | 'fire' | 'web' | 'blades' }
  | { shape: 'volley'; arrows: number; angle: number }
);

const ironMoves = {
  ironCharge: { title: 'Embestida del baluarte', shape: 'charge', range: 9, length: 10.5, width: 1.32, duration: .54,
    windup: 1, minWindup: .74, recovery: 1.6, power: .94, color: 0x26e8ff },
  ironChop: { title: 'Hacha del verdugo', shape: 'arc', range: 3.9, radius: 4.65, angle: .73, motion: 'crush',
    windup: 1.02, minWindup: .74, recovery: 1.6, power: 1.18, color: 0x60f7ff },
  ironGuard: { title: 'Guardia de hierro', shape: 'arc', range: 3.2, radius: 3.9, angle: 1.03, parry: true,
    windup: 1.14, minWindup: .82, recovery: 1.6, power: .83, color: 0x6ecaff },
  ironSweep: { title: 'Barrido del abismo', shape: 'arc', range: 4.25, radius: 5, angle: 2.22,
    windup: .93, minWindup: .68, recovery: 1.55, power: .96, color: 0x3be9ff },
} as const satisfies Record<string, Move>;
const MOVES = {
  ...ironMoves,
  cursedCharge: { ...ironMoves.ironCharge, title: 'Embestida de brasas', color: 0xff4812 },
  cursedChop: { ...ironMoves.ironChop, title: 'Hacha incandescente', color: 0xff8f26 },
  cursedGuard: { ...ironMoves.ironGuard, title: 'Guardia maldita', color: 0xff3812 },
  cursedSweep: { ...ironMoves.ironSweep, title: 'Barrido de ceniza', color: 0xff6318 },
  ...realmMoves,
  ...northernMoves,
  ...titanMoves,
  ...legionMoves,
  ...eclipseMoves,
  ...golemMoves,
  ...lycaonMoves,
  grifoPicado: { title: 'Picado de la cumbre', shape: 'charge', range: 14, length: 14, width: 1.82, duration: .63, windup: 1.32, minWindup: .83, recovery: 1.16, power: 1.16, color: 0xffcd72 },
  grifoGarra: { title: 'Zarpazo', shape: 'arc', range: 4.7, radius: 5.3, angle: 1.23, windup: .89, minWindup: .55, recovery: .95, power: 1.04, color: 0xffb54b },
  grifoVendaval: { title: 'Vendaval de plumas', shape: 'wave', range: 15, length: 18, width: .62, fan: 5, spread: .41, windup: 1.31, minWindup: .84, recovery: 1.33, power: .93, color: 0xacdcff },
  grifoRayo: { title: 'Tormenta de altura', shape: 'zones', layout: 'cross', effect: 'thunder', range: 16, radius: 2.3, windup: 1.48, minWindup: .92, recovery: 1.09, power: 1.12, color: 0xc7a0ff },
  ...wezaemonMoves,
  ...shidenTechniques,
  ...roninTechniques,
  pasoBlanco: { title: 'Paso espectral', shape: 'charge', range: 9, length: 10, width: 1.25, duration: .21,
    windup: .78, minWindup: .51, recovery: 1, power: .82, color: 0xffffff,
    next: { shape: 'arc', range: 4, radius: 4.6, angle: 1.85, windup: .61, minWindup: .44,
      recovery: 1.35, power: 1.08, color: 0xffffff } },
  filoErrante: { shape: 'arc', range: 3.3, radius: 4, angle: 1.28, windup: .55, minWindup: .37,
    recovery: .86, power: .87, color: 0xffffff },
  lunaBlanca: { title: 'Luna blanca', shape: 'arc', range: 4.4, radius: 5, angle: Math.PI,
    windup: .94, minWindup: .6, recovery: 1.48, power: 1.28, color: 0xffffff },
  ...hordeMoves,
  ...scorpionMoves,
  ...spiderMoves,
  ...minionMoves,
  thornLeap:  { shape: 'charge', range: 4.2, length: 4.9, width: 0.68, duration: 0.32, windup: 0.61, recovery: 1.05, power: 1, color: 0xffac48 },
  thornClaw:  { shape: 'arc', range: 1.65, radius: 2.15, angle: 1.16, windup: 0.54, recovery: 0.94, power: 0.9, color: 0xffac48 },
  wisp:       { shape: 'zones', range: 10, radius: 1.8, layout: 'single', effect: 'curse', windup: 1.14, recovery: 1.65, power: 1, color: 0x58ffdb },
  mistLine:   { shape: 'zones', range: 10, radius: 1.36, layout: 'line', effect: 'curse', windup: 1.32, recovery: 1.85, power: 0.92, color: 0x58ffdb },
  hornRush:   { shape: 'charge', range: 5.6, length: 6.5, width: 1.03, duration: 0.48, windup: 0.92, recovery: 1.55, power: 1.05, color: 0xff5e46 },
  hornLift:   { shape: 'arc', range: 2.25, radius: 2.95, angle: 0.92, windup: 0.75, recovery: 1.13, power: 1, color: 0xff5e46 },
  pounce:     { shape: 'charge', range: 5.8, length: 7, width: 0.95, windup: 0.55, recovery: 0.95, power: 1, color: 0xff663d },
  curse:      { shape: 'zones', range: 11, radius: 2.2, layout: 'single', effect: 'curse', windup: 0.95, recovery: 1.45, power: 1, color: 0xed7dff },
  crush:      { shape: 'arc', range: 3.3, radius: 4.2, angle: 1.12, windup: 0.67, recovery: 0.9, power: 0.9, color: 0xff5938 },
  slam:       { shape: 'arc', range: 3.8, radius: 4.8, angle: Math.PI, windup: 0.9, recovery: 1.25, power: 1, color: 0xff8944 },
  quake:      { shape: 'arc', range: 5, radius: 6.2, angle: Math.PI, windup: 1.1, recovery: 1.45, power: 1.17, color: 0xff5938 },
  blade:      { shape: 'arc', range: 3.6, radius: 4.4, angle: 1.35, windup: 0.64, recovery: 0.85, power: 0.9, color: 0xff433e },
  bladeRush:  { shape: 'charge', range: 8, length: 9, width: 1.45, windup: 0.76, recovery: 1.05, power: 1.1, color: 0xff433e },
  whirlwind:  { shape: 'arc', range: 4.2, radius: 5.1, angle: Math.PI, windup: 0.88, recovery: 1.3, power: 1.12, color: 0xff433e },
  arrows:     { shape: 'volley', range: 15, arrows: 5, angle: 0.35, windup: 0.83, recovery: 0.95, power: 1, color: 0xa9f9cb },
  arrowStorm: { shape: 'volley', range: 15, arrows: 7, angle: 0.59, windup: 0.87, recovery: 1.05, power: 1.1, color: 0xa9f9cb },
  gust:       { shape: 'zones', range: 13, radius: 2.2, layout: 'line', effect: 'wind', windup: 1.05, recovery: 1.15, power: 1.15, color: 0xa9f9cb },
  thunder:    { shape: 'zones', range: 13, radius: 2, layout: 'line', effect: 'thunder', windup: 1.03, recovery: 1.05, power: 0.85, color: 0x9fbbff },
  storm:      { shape: 'zones', range: 14, radius: 2.25, layout: 'cross', effect: 'thunder', windup: 1.2, recovery: 1.3, power: 1.05, color: 0x9fbbff },
  hook:       { shape: 'arc', range: 3.6, radius: 4.45, angle: 1.06, windup: 0.78, recovery: 0.9, power: 0.8, pull: 1.55, color: 0xc6e4a7 },
  staffStrike: { shape: 'arc', range: 2.8, radius: 3.5, angle: 0.9, windup: 0.62, recovery: 0.8, power: 1, color: 0xffaf50 },
  fire:       { shape: 'zones', range: 12, radius: 2.35, layout: 'single', effect: 'fire', windup: 0.98, recovery: 1.38, power: 0.78, color: 0xff7530 },
  // the wandering Shiden's flourishes: a lightning-fast step through you, and three crescents fanned out
  flashStep:  { shape: 'charge', range: 10, length: 11.5, width: 1.3, duration: 0.26, windup: 0.62, recovery: 0.72, power: 1.15, color: 0x57e8ff },
  neonFan:    { shape: 'wave', range: 11, length: 13, width: 1.15, fan: 3, spread: 0.34, windup: 0.92, recovery: 1.12, power: 0.95, color: 0x57e8ff },
  // Shiden's answer to a cut: a short, fast draw straight back at you (shiden-boss.ts)
  counterCut: { shape: 'arc', range: 3.8, radius: 4.3, angle: 1.2, windup: 0.42, recovery: 0.72, power: 1.0, color: 0xff6a2a },
  riposte:    { shape: 'arc', range: 3.0, radius: 3.75, angle: 0.58, windup: 0.88, recovery: 1.02, power: 1.10, parry: true, color: 0xe7c47a },
  rally:      { shape: 'arc', range: 8.5, radius: 7, angle: Math.PI, windup: 0.85, recovery: 1.45, power: 0, heal: 0.24, color: 0x8bdc7a },
  shadowCut:  { shape: 'arc', range: 3.35, radius: 4.0, angle: 1.45, windup: 0.57, recovery: 0.82, power: 1, color: 0xcaa2ff },
  shockwave:  { shape: 'arc', range: 5.9, radius: 7.25, innerRadius: 2.4, angle: Math.PI, windup: 1.03, recovery: 1.45, power: 1.06, color: 0x86d9ff },
  ...wolfMoves,
  bearSwipe:  { shape: 'arc', range: 3.2, radius: 4.05, angle: 1.52, windup: 0.88, recovery: 1.1, power: 1, color: 0xf69a61 },
  bearRush:   { shape: 'charge', range: 6.5, length: 7.6, width: 1.22, duration: 0.53, windup: 0.97, recovery: 1.65, power: 1.12, color: 0xfa8e5b },
  boarRush:   { shape: 'charge', range: 7, length: 8.9, width: 0.77, duration: 0.48, windup: 0.8, recovery: 1.35, power: 1.08, color: 0xe5ac70 },
  web:        { shape: 'zones', range: 9.7, radius: 2.05, layout: 'single', effect: 'web', windup: 0.87, recovery: 1.12, power: 0.78, color: 0xd6bedf },
  scorpionSting: { shape: 'arc', range: 3.1, radius: 4.1, angle: 0.76, windup: 0.62, recovery: 0.88, power: 1.05, color: 0x7ef3ff },
  crystalShard:  { shape: 'wave', range: 9.5, length: 11.2, width: 1.05, windup: 0.78, recovery: 1.15, power: 0.90, color: 0x7ef3ff },
  crescent:   { shape: 'wave', range: 10.5, length: 12.2, width: 1.32, windup: 0.91, recovery: 1.32, power: 0.92, color: 0x9aeaff },
  eclipseSlash: { shape: 'arc', range: 5.4, radius: 6.6, angle: 1.78, windup: 0.90, recovery: 1.05, power: 1.38, color: 0xff2848 },
  cataclysm:  { shape: 'arc', range: 7.4, radius: 8.8, innerRadius: 2.3, angle: Math.PI, windup: 1.18, recovery: 1.42, power: 1.48, color: 0xff9438 }
} satisfies Record<string, Move>;
export type EnemyMove = keyof typeof MOVES;
export const moveDef = (id: EnemyMove): Move => MOVES[id];

export interface EnemyAttack {
  move: Move;
  origin: THREE.Vector3;
  target: THREE.Vector3;
  yaw: number;
  windup: number;
  zones: XZ[];
  length: number;
  lanes: ReturnType<typeof attackLanes>;
  hit: boolean;
  wardHits?: Set<number>;
  /** seconds since the attack was prepared (drives the 1 s ground mark) */
  age: number;
  warning: WarningMesh;
  animateWarning?: (progress: number) => void;
  followUp?: boolean;
  parried?: boolean;
  skipTurn?: boolean;
}

type WarningMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** how long the ground mark is shown: it appears for the last second before the blow */
export const WARN_T = 1;

// Project a regular grid onto the terrain. UVs measure distance across the strike
// (-1..1) and along it (0..1), so the feather scales with each individual lane.
function groundWarning(move: Move, origin: XZ, yaw: number, lanes: EnemyAttack['lanes'], zones: XZ[], ritual: boolean) {
  const indices: number[] = [], positions: number[] = [], uv: number[] = [];
  function grid(cols: number, rows: number, fullCircle: boolean, point: (side: number, t: number) => XZ) {
    const start = positions.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const side = 2 * i / cols - 1, t = j / rows;
        const { x, z } = point(side, t);
        positions.push(x, surfaceY(x, z) + .09, z);
        uv.push(fullCircle ? 0 : side, t);
        if (i && j) {
          const a = start + j * (cols + 1) + i, b = a - cols - 1;
          indices.push(b - 1, a - 1, a, b - 1, a, b);
        }
      }
    }
  }

  let startFade: number, endFade: number;
  if (move.shape === 'charge' || move.shape === 'wave') {
    startFade = lanes.length > 1 ? .26 : .14;
    endFade = .52;
    for (const lane of lanes) {
      if (!lane.length) continue;
      const x = Math.sin(lane.yaw), z = Math.cos(lane.yaw);
      grid(4, Math.ceil(lane.length * 1.5), false, (side, t) => ({
        x: origin.x + x * lane.length * t + z * side * move.width,
        z: origin.z + z * lane.length * t - x * side * move.width
      }));
    }
  } else {
    const angle = move.shape === 'zones' ? Math.PI : move.angle;
    const outer = move.shape === 'volley' ? 4.5 : move.radius;
    const inner = move.shape === 'arc' ? move.innerRadius ?? 0 : 0;
    startFade = inner ? .44 : angle < Math.PI ? .12 : 0;
    endFade = inner ? .45 : .18;
    const axes = move.shape === 'arc' && move.spokes ? spokeYaws(yaw, move.spokes) : [yaw];
    for (const center of move.shape === 'zones' ? zones : [origin]) {
      for (const axis of axes) {
        grid(Math.ceil(angle * 12), Math.max(4, Math.ceil((outer - inner) * 1.5)), angle === Math.PI, (side, t) => {
          const a = axis + side * angle, r = THREE.MathUtils.lerp(inner, outer, t);
          return { x: center.x + Math.sin(a) * r, z: center.z + Math.cos(a) * r };
        });
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mat = warningMaterial(move.color, startFade, endFade, ritual);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

/** overall strength of a ground mark (0..1) and how far its timing fill has swept (0..1) */
export function setWarning(warning: WarningMesh, alpha: number, progress = 1) {
  warning.material.uniforms.uAlpha.value = alpha;
  warning.material.uniforms.uProgress.value = progress;
  warning.visible = alpha > 0.002;
}

/** The mark shows only during the last WARN_T seconds of the windup: quick fade in, fill sweeps out, fades away. */
export function updateEnemyWarning(attack: EnemyAttack, dt: number) {
  attack.age += dt;
  attack.animateWarning?.(Math.min(1, attack.age / attack.windup));
  const span = Math.min(WARN_T, attack.windup), t = attack.age - (attack.windup - span);
  if (t < 0) { setWarning(attack.warning, 0, 0); return; }
  const fadeIn = THREE.MathUtils.smoothstep(t, 0, 0.12);
  const fadeOut = 1 - THREE.MathUtils.smoothstep(t, span - Math.min(.12, span * .15), span);
  setWarning(attack.warning, fadeIn * fadeOut, Math.min(1, t / span));
}

/** How wide a body is against walls and trees. Supreme Lycaon only counts the span of his legs. */
export const bodyRadius = (en: Enemy) => Math.min(en.scale * 0.5, 1.7);

/** The first obstacle also stops the stripe, so a charge cannot cross a wall. */
export function chargeBlocked(en: Enemy, x: number, z: number) {
  const p = { x, z };
  collide(p, bodyRadius(en));
  return Math.hypot(p.x - x, p.z - z) > 0.04;
}

export function prepareEnemyAttack(en: Enemy, move: Move, target: THREE.Vector3, yaw: number): EnemyAttack {
  const origin = en.g.position.clone();
  const blocked = (dx: number, dz: number) => chargeBlocked(en, origin.x + dx, origin.z + dz);
  let lanes: EnemyAttack['lanes'] = [];
  if (en.kind === 'grifo' && move.shape === 'charge') {
    // The end of the telegraph marks claw contact, not the hips.
    const length = Math.min(move.length, Math.hypot(target.x-origin.x,target.z-origin.z)+.5);
    lanes = attackLanes({ ...move, length }, yaw, blocked);
  } else if (move.shape === 'charge' && (isAmbush(move) || (en.kind === 'lycaonSupremo' && move.motion !== 'flank') || en.kind === 'xiakeMaldito' || en.kind === 'wezaemonOscuro' || advancedThunder(en))) {
    // Stop just beyond the locked target, in reach of the follow-up even at close range.
    const distance = Math.hypot(target.x - origin.x, target.z - origin.z);
    const length = Math.min(move.length, Math.max(4, distance + 2.5));
    lanes = attackLanes({ ...move, length }, yaw, (dx, dz) => blocked(dx, dz) ||
      Math.hypot(origin.x + dx - en.camp.x, origin.z + dz - en.camp.z) > en.camp.leash - 1);
  } else if (move.shape === 'charge' && (move.motion === 'vault' || move.motion === 'flank')) {
    const d = Math.hypot(target.x - origin.x, target.z - origin.z);
    const lane = specialLane(move.motion, yaw, d, move.length, en.seed + (en.phase ?? 1), (angle, length) =>
      attackLanes({ ...move, length }, angle, (dx, dz) => blocked(dx, dz) ||
        Math.hypot(origin.x + dx - en.camp.x, origin.z + dz - en.camp.z) >= en.camp.leash - 1)[0]);
    yaw = lane.yaw;
    lanes.push(lane);
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const scaled = move.windup * ((en.phase ?? 1) >= 3 ? 0.78 : en.enraged ? 0.86 : 1) * (en.camp.templeGuard ? 0.84 : 1) * (en.tempo ?? 1) * foeWindupAt(en.fixedLevel ?? level());
  const windup = Math.max(move.minWindup ?? (en.eventPower ? .38 : 0), scaled);
  const zones: XZ[] = [];
  let length = 0;
  if (move.shape === 'charge' || move.shape === 'wave') {
    if (!lanes.length) lanes = attackLanes(move, yaw, blocked);
    length = Math.max(...lanes.map(lane => lane.length));
  } else if (move.shape === 'zones') {
    if (move.layout === 'jaws') zones.push(...frozenJaws(target, yaw, move.radius));
    else if (move.layout === 'wake') zones.push(...eclipseWake(origin, target, move.radius));
    else if (move.layout === 'rift') zones.push(...forgeRift(target,yaw,move.radius));
    else if (move.layout === 'silk') zones.push(...silkKnots(target, yaw, move.radius));
    else if (move.layout === 'pincers') zones.push(...pincerRows(target, yaw, move.radius));
    else if (move.layout === 'ring') zones.push(...lunarRing(target, yaw, move.radius));
    else zones.push({ x: target.x, z: target.z });
    const gap = move.radius * 1.75;
    if (move.layout === 'line' || move.layout === 'cross') {
      zones.push({ x: target.x + fz * gap, z: target.z - fx * gap }, { x: target.x - fz * gap, z: target.z + fx * gap });
    }
    if (move.layout === 'cross') {
      zones.push({ x: target.x + fx * gap, z: target.z + fz * gap }, { x: target.x - fx * gap, z: target.z - fz * gap });
    }
  }
  const ritual = !!dungeonFight(en.kind, en.camp.dungeonRoom, en.camp.boss, state.inKuroCastle);
  const warning = groundWarning(move, origin, yaw, lanes, zones, ritual);
  // The edge of a raised paving stone can otherwise hide a lunar seal.
  if (ritual || isHordeBoss(en.kind)) warning.position.y = .075;
  return { move, origin, target: target.clone(), yaw, windup, zones, length, lanes, hit: false, age: 0, warning };
}

export function removeEnemyWarning(warning: EnemyAttack['warning']) {
  scene.remove(warning);
  warning.geometry.dispose();
  warning.material.dispose();
}

export function clearEnemyAttack(en: Enemy) {
  if (!en.attack) return;
  removeEnemyWarning(en.attack.warning);
  en.attack = undefined;
}
