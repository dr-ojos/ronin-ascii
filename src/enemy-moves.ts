import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { collide } from './physics';
import { scene } from './renderer';
import { surfaceY } from './structures';
import { wezaemonMoves } from './wezaemon-moves';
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
  range: number;
  windup: number;
  recovery: number;
  power: number;
  color: number;
} & (
  | { shape: 'arc'; radius: number; angle: number; innerRadius?: number; pull?: number; parry?: boolean; heal?: number }
  | { shape: 'charge'; length: number; width: number; duration?: number }
  /** Waves thrown at once, spread radians apart, each with its own ground mark. */
  | { shape: 'wave'; length: number; width: number; fan?: number; spread?: number }
  | { shape: 'zones'; radius: number; layout: 'single' | 'line' | 'cross' | 'ring' | 'pincers' | 'silk'; effect: 'curse' | 'wind' | 'thunder' | 'fire' | 'web' | 'blades' }
  | { shape: 'volley'; arrows: number; angle: number }
);

const MOVES = {
  ...wezaemonMoves,
  ...shidenTechniques,
  ...roninTechniques,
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
  wolfPounce: { shape: 'charge', range: 4.4, length: 5.2, width: 0.69, duration: 0.29, windup: 0.56, recovery: 1.05, power: 1, color: 0xfecb8c },
  alphaPounce: { shape: 'charge', range: 5.7, length: 6.6, width: 0.92, duration: 0.34, windup: 0.64, recovery: 1.14, power: 1.08, color: 0xffb772 },
  bite:       { shape: 'arc', range: 1.8, radius: 2.65, angle: 0.86, windup: 0.49, recovery: 0.82, power: 0.92, color: 0xfecb8c },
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
  /** seconds since the attack was prepared (drives the 1 s ground mark) */
  age: number;
  warning: WarningMesh;
  animateWarning?: (progress: number) => void;
  followUp?: boolean;
  skipTurn?: boolean;
}

type WarningMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** how long the ground mark is shown: it appears for the last second before the blow */
export const WARN_T = 1;

const WARN_VERT = /* glsl */`
  attribute float aEdge;
  attribute float aFar;
  attribute float aSweep;
  varying float vEdge;
  varying float vFar;
  varying float vSweep;
  void main() {
    vEdge = aEdge; vFar = aFar; vSweep = aSweep;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Thin feathered outline + faint glow inside it + a soft fill that sweeps out towards the far end,
// where everything dissolves.
const WARN_FRAG = /* glsl */`
  uniform vec3 uFill;
  uniform vec3 uEdge;
  uniform float uAlpha;
  uniform float uProgress;
  varying float vEdge;
  varying float vFar;
  varying float vSweep;
  void main() {
    float line = 1.0 - smoothstep(0.0, 0.055, abs(vEdge - 0.075));
    float glow = 1.0 - smoothstep(0.075, 0.55, vEdge);
    float front = smoothstep(uProgress + 0.12, uProgress - 0.04, vSweep);
    float farFade = 1.0 - smoothstep(0.35, 1.0, vFar);
    float lineFade = 1.0 - 0.9 * smoothstep(0.45, 1.0, vFar);
    float fill = (0.07 + 0.13 * front) * farFade;
    float rim = (0.82 * line + 0.2 * glow) * lineFade;
    float a = clamp(fill + rim, 0.0, 1.0) * uAlpha;
    vec3 col = mix(uFill, uEdge, clamp(line * 0.85 + glow * 0.25, 0.0, 1.0));
    gl_FragColor = vec4(col, a);
  }
`;

function distToSegment(px: number, pz: number, a: XZ, b: XZ) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 > 1e-9 ? THREE.MathUtils.clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}

// Project the soft warning onto the ground, including slopes and bridges.
// `farOf` gives 0 near the attacker and 1 at the far end, where the mark fades out;
// `sweepOf` is how far the timing fill has to travel to reach that point.
function groundWarning(outlines: XZ[][], color: number, innerRadiusRatio: number,
  farOf: (x: number, z: number) => number, sweepOf: (x: number, z: number, fraction: number) => number) {
  const indices: number[] = [], positions: number[] = [], edges: number[] = [], fars: number[] = [], sweeps: number[] = [];
  // dense rings close to the border so the outline stays thin and smooth
  const bands = [0, 0.3, 0.55, 0.72, 0.84, 0.91, 0.95, 0.975, 0.99, 1];
  for (const outline of outlines) {
    const center = { x: 0, z: 0 };
    for (const p of outline) { center.x += p.x / outline.length; center.z += p.z / outline.length; }
    const inner = innerRadiusRatio > 0 ? outline.map(p => ({
      x: THREE.MathUtils.lerp(center.x, p.x, innerRadiusRatio), z: THREE.MathUtils.lerp(center.z, p.z, innerRadiusRatio)
    })) : null;
    const edgeDist = (x: number, z: number) => {
      let d = Infinity;
      for (let i = 0; i < outline.length; i++) {
        const j = (i + 1) % outline.length;
        d = Math.min(d, distToSegment(x, z, outline[i], outline[j]));
        if (inner) d = Math.min(d, distToSegment(x, z, inner[i], inner[j]));
      }
      return d;
    };
    const vertex = (point: XZ, fraction: number) => {
      const radial = THREE.MathUtils.lerp(innerRadiusRatio, 1, fraction);
      const x = THREE.MathUtils.lerp(center.x, point.x, radial), z = THREE.MathUtils.lerp(center.z, point.z, radial);
      positions.push(x, surfaceY(x, z) + 0.09, z);
      edges.push(edgeDist(x, z));
      fars.push(THREE.MathUtils.clamp(farOf(x, z), 0, 1));
      sweeps.push(THREE.MathUtils.clamp(sweepOf(x, z, fraction), 0, 1));
    };
    const ringBands = inner ? [0, 0.01, 0.025, 0.05, 0.09, 0.16, 0.3, 0.5, ...bands.slice(3)] : bands;
    const start = edges.length, stride = ringBands.length;
    for (let i = 0; i < outline.length; i++) {
      for (const f of ringBands) vertex(outline[i], f);
      const a = start + i * stride, b = start + ((i + 1) % outline.length) * stride;
      for (let j = 1; j < stride; j++) {
        indices.push(a+j-1, a+j, b+j, a+j-1, b+j, b+j-1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  geo.setAttribute('aFar', new THREE.Float32BufferAttribute(fars, 1));
  geo.setAttribute('aSweep', new THREE.Float32BufferAttribute(sweeps, 1));
  const fill = new THREE.Color(color), edge = fill.clone().lerp(new THREE.Color(0xfff4da), 0.5);
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: {
      uFill: { value: fill }, uEdge: { value: edge },
      uAlpha: { value: 0 }, uProgress: { value: 0 }
    },
    vertexShader: WARN_VERT, fragmentShader: WARN_FRAG,
    transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false
  }), CLS.fx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  scene.add(markCombatFx(mesh));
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
  const fadeOut = 1 - THREE.MathUtils.smoothstep(t, WARN_T - 0.12, WARN_T);
  setWarning(attack.warning, fadeIn * fadeOut, Math.min(1, t / span));
}

function arcOutline(center: XZ, yaw: number, radius: number, angle: number) {
  const steps = Math.ceil(angle * 10), outline: XZ[] = [];
  const sector = angle < Math.PI;
  if (sector) outline.push(center);
  for (let i = 0; i < steps + Number(sector); i++) {
    const a = yaw - angle + i / steps * angle * 2;
    outline.push({ x: center.x + Math.sin(a) * radius, z: center.z + Math.cos(a) * radius });
  }
  return outline;
}

/** The first obstacle also stops the stripe, so a charge cannot cross a wall. */
export function chargeBlocked(en: Enemy, x: number, z: number) {
  const p = { x, z };
  collide(p, en.scale * 0.5);
  return Math.hypot(p.x - x, p.z - z) > 0.04;
}

export function prepareEnemyAttack(en: Enemy, move: Move, target: THREE.Vector3, yaw: number): EnemyAttack {
  const origin = en.g.position.clone();
  const blocked = (dx: number, dz: number) => chargeBlocked(en, origin.x + dx, origin.z + dz);
  let lanes: EnemyAttack['lanes'] = [];
  if (move.shape === 'charge' && (move.motion === 'vault' || move.motion === 'flank')) {
    const d = Math.hypot(target.x - origin.x, target.z - origin.z);
    const lane = specialLane(move.motion, yaw, d, move.length, en.seed + (en.phase ?? 1), (angle, length) =>
      attackLanes({ ...move, length }, angle, (dx, dz) => blocked(dx, dz) ||
        Math.hypot(origin.x + dx - en.camp.x, origin.z + dz - en.camp.z) >= en.camp.leash - 1)[0]);
    yaw = lane.yaw;
    lanes.push(lane);
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const scaled = move.windup * (en.phase === 3 ? 0.78 : en.enraged ? 0.86 : 1) * (en.camp.templeGuard ? 0.84 : 1) * (en.tempo ?? 1) * foeWindupAt(en.fixedLevel ?? level());
  const windup = Math.max(move.minWindup ?? 0, scaled);
  const zones: XZ[] = [];
  let outlines: XZ[][], length = 0;
  if (move.shape === 'charge' || move.shape === 'wave') {
    if (!lanes.length) lanes = attackLanes(move, yaw, blocked);
    length = Math.max(...lanes.map(lane => lane.length));
    outlines = lanes.filter(lane => lane.length > 0).map(lane => {
      const x = Math.sin(lane.yaw), z = Math.cos(lane.yaw);
      const point = (d: number, s: number) => ({ x: origin.x + x * d + z * s, z: origin.z + z * d - x * s });
      const outline: XZ[] = [];
      const steps = Math.ceil(lane.length);
      for (let i = 0; i <= steps; i++) outline.push(point(i / steps * lane.length, -move.width));
      for (let i = steps; i >= 0; i--) outline.push(point(i / steps * lane.length, move.width));
      return outline;
    });
  } else if (move.shape === 'zones') {
    if (move.layout === 'silk') zones.push(...silkKnots(target, yaw, move.radius));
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
    outlines = zones.map(p => arcOutline(p, 0, move.radius, Math.PI));
  } else {
    outlines = [arcOutline(origin, yaw, move.shape === 'arc' ? move.radius : 4.5, move.angle)];
  }
  const innerRadiusRatio = move.shape === 'arc' ? (move.innerRadius ?? 0) / move.radius : 0;
  let farOf: (x: number, z: number) => number;
  let sweepOf: (x: number, z: number, fraction: number) => number;
  if (move.shape === 'zones') {
    // strikes falling on a spot: no far end, the fill grows out from each centre
    farOf = () => 0;
    sweepOf = (_x, _z, fraction) => fraction;
  } else if (move.shape === 'charge' || move.shape === 'wave') {
    const reach = Math.max(0.5, length);
    farOf = lanes.length > 1 ? (x, z) => Math.hypot(x - origin.x, z - origin.z) / reach
      : (x, z) => ((x - origin.x) * fx + (z - origin.z) * fz) / reach;
    sweepOf = farOf;
  } else {
    const inner = move.shape === 'arc' ? move.innerRadius ?? 0 : 0;
    const outer = move.shape === 'arc' ? move.radius : 4.5;
    farOf = (x, z) => (Math.hypot(x - origin.x, z - origin.z) - inner) / Math.max(0.5, outer - inner);
    sweepOf = farOf;
  }
  const warning = groundWarning(outlines, move.color, innerRadiusRatio, move.minWindup ? (x, z) => farOf(x, z) * .54 : farOf, sweepOf);
  // The edge of a raised paving stone can otherwise hide a lunar seal.
  if (isHordeBoss(en.kind)) warning.position.y = .075;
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
