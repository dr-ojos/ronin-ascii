// Calamity phase breaks (world-events.ts): when a titan of a calamity event crosses into Phase II or III
// it gathers its element and lets it out as a shockwave that runs along the ground and stuns whoever is
// standing when the front passes (a jump clears it). At the same moment it wraps itself in an elemental
// ward (a dome of ice, storm, magma, miasma…) that takes every blow meant for it: only once the ward is
// broken does the titan's life move again, so the next phase has to be earned.
import * as THREE from 'three';
import { scene } from './renderer';
import { CLS, tagMat } from './materials';
import { spray, type ParticleKind } from './particles';
import { burst, impactRing } from './fx';
import { bolt, skyFlash } from './special';
import { impactFlash } from './cinematic';
import { showMsg } from './hud';
import { enemies } from './enemies';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import { surfaceY } from './structures';
import { rnd } from './utils';
import { WARD_SHARE } from './ward-boundary';
import { nextErrantWard } from './errant-duel';
import type { Enemy } from './types';
import type { WorldEventId } from './world-events';

interface Element {
  /** the ward's name, e.g. «Prisión de Escarcha» */
  ward: string;
  /** the shockwave's name, called out just before it leaves */
  wave: string;
  /** what the shockwave does to you, shown when it stuns you */
  stun: string;
  /** pattern drawn on the dome: 0 hex cells · 1 storm arcs · 2 rising flame · 3 ice facets · 4 bubbling miasma · 5 void grid */
  mode: number;
  a: number;     // main colour
  b: number;     // highlight
  part: ParticleKind;
  gravity: number;
}

const ELEMENTS: Record<WorldEventId, Element> = {
  eclipse:   { ward: 'Corona del Eclipse',      wave: 'Onda del Eclipse', stun: 'CEGADO POR EL ECLIPSE', mode: 0, a: 0xff1f3a, b: 0xffb0a0, part: 'smoke', gravity: -1.5 },
  tempestad: { ward: 'Égida de la Tormenta',    wave: 'Onda de Trueno', stun: 'ELECTROCUTADO',         mode: 1, a: 0x6fb8ff, b: 0xeaf6ff, part: 'streak', gravity: 0 },
  forja:     { ward: 'Coraza de Magma',         wave: 'Onda de Magma', stun: 'ABRASADO',              mode: 2, a: 0xff5a14, b: 0xffd27a, part: 'flame', gravity: -3 },
  invierno:  { ward: 'Prisión de Escarcha',     wave: 'Onda de Escarcha', stun: 'CONGELADO',             mode: 3, a: 0x8fe2ff, b: 0xffffff, part: 'glow', gravity: 4 },
  pantano:   { ward: 'Miasma Ancestral',        wave: 'Onda de Miasma', stun: 'ENVENENADO',            mode: 4, a: 0x6dff3a, b: 0xd8ff6a, part: 'smoke', gravity: -1 },
  guerra:    { ward: 'Égida Dorada',            wave: 'Onda de Conquista', stun: 'APLASTADO',             mode: 0, a: 0xffb52a, b: 0xfff2b0, part: 'glow', gravity: 3 },
  vacio:     { ward: 'Singularidad Cian',       wave: 'Onda del Vacío', stun: 'DISTORSIONADO',         mode: 5, a: 0x00f5ff, b: 0xffffff, part: 'streak', gravity: 0 },
  abismo:    { ward: 'Velo de Llama Violeta',   wave: 'Onda de Llama Violeta', stun: 'CONSUMIDO',             mode: 2, a: 0xb45cff, b: 0xff9cff, part: 'flame', gravity: -3 },
};

const CHARGE = 1.5;        // seconds the titan gathers its element (the phase banner plays meanwhile) before the wave leaves
const WARN = 0.75;         // seconds before it leaves that the warning shows
const WAVE_SPEED = 17;     // m/s of the front
const WAVE_R = 27;         // m the front travels before it dies
const JUMP_CLEAR = 0.45;   // m off the ground that let the front pass beneath you
const STUN = { 2: 2.2, 3: 2.8 } as const;          // seconds stunned

// ------------------------------------------------------------ shaders
const NOISE = /* glsl */`
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 19.19), h31(p + 47.7)); }
float vn3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vn3(p); p = p * 2.03 + vec3(3.1, 1.7, 5.3); a *= 0.5; }
  return s;
}
// x: distance to the nearest cell point, y: distance to the cell's edge, z: the cell's id
vec3 vor3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = h33(i + g);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = h31(i + g); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2 - d1, id);
}
`;

const WARD_VERT = /* glsl */`
varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
void main() {
  vP = position; vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WARD_FRAG = /* glsl */`
uniform float uTime, uMode, uHit, uDmg, uBreak, uFade, uGround;
uniform vec3 uA, uB, uHitDir;
varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
${NOISE}
float hexEdge(vec2 p) {
  p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5;
  vec2 f = abs(fract(p) - 0.5);
  return abs(max(f.x * 1.5 + f.y, f.y * 2.0) - 1.0);
}
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float facing = abs(dot(n, v));
  float fres = pow(1.0 - facing, 2.4);
  vec3 p = vP;
  float t = uTime;
  float pat = 0.0, glow = 0.0;
  if (uMode < 0.5) {                       // hex cells that breathe
    float e = hexEdge(vec2(atan(p.z, p.x) * 3.8, p.y * 6.0));
    pat = smoothstep(0.14, 0.0, e);
    glow = 0.35 + 0.65 * vn3(p * 3.0 + vec3(0.0, t * 0.8, 0.0));
  } else if (uMode < 1.5) {                // storm arcs crawling over the dome
    float a = abs(fbm3(p * 2.6 + vec3(t * 0.9, t * 1.7, 0.0)) - 0.5);
    float b = abs(fbm3(p * 4.3 - vec3(0.0, t * 2.3, t)) - 0.5);
    pat = smoothstep(0.035, 0.0, a) + 0.6 * smoothstep(0.025, 0.0, b);
    glow = 0.25 + 0.75 * step(0.8, h31(floor(vec3(t * 14.0))));
  } else if (uMode < 2.5) {                // flame licking upward
    float f = fbm3(vec3(p.x * 3.0, p.y * 2.4 - t * 1.6, p.z * 3.0));
    float tongue = smoothstep(0.42, 0.78, f + (0.4 - p.y) * 0.35);
    pat = tongue;
    glow = 0.6 + 0.4 * f;
  } else if (uMode < 3.5) {                // ice facets with glints
    vec3 c = vor3(p * 3.2);
    pat = smoothstep(0.07, 0.0, c.y) * 0.9 + 0.25 * c.z;
    glow = 0.5 + 0.5 * pow(max(0.0, sin(c.z * 40.0 + t * 2.4)), 12.0) * 3.0;
  } else if (uMode < 4.5) {                // miasma bubbles
    vec3 c = vor3(p * 3.6 + vec3(0.0, -t * 0.5, 0.0));
    float bubble = smoothstep(0.45, 0.2, c.x) * (0.5 + 0.5 * sin(t * 3.0 + c.z * 30.0));
    pat = bubble * 0.8 + smoothstep(0.05, 0.0, c.y) * 0.5;
    glow = 0.5 + 0.5 * fbm3(p * 2.0 + t * 0.3);
  } else {                                 // void grid and a scan line
    vec2 g = abs(fract(vec2(atan(p.z, p.x) * 4.0, p.y * 8.0)) - 0.5);
    pat = smoothstep(0.06, 0.0, 0.5 - max(g.x, g.y));
    float scan = fract(p.y * 0.5 - t * 0.6);
    glow = 0.35 + smoothstep(0.96, 1.0, scan) * 3.0 + 0.4 * step(0.93, h31(floor(vec3(vUv * 40.0, floor(t * 6.0)))));
  }
  // cracks spread over the dome as it is worn down
  vec3 cr = vor3(p * 2.1 + 7.0);
  float crack = smoothstep(0.05, 0.0, cr.y) * step(cr.z, uDmg * 1.15);
  // a blow lights up the side it came from
  float side = pow(max(0.0, dot(normalize(p), uHitDir)), 3.0);
  // where the dome meets the ground it burns a bright seam
  float seam = exp(-abs(vW.y - uGround) * 2.2);
  // shattering: the dome burns away in flakes
  float dis = fbm3(p * 5.0);
  if (uBreak > 0.0 && dis < uBreak * 1.2 - 0.1) discard;
  float edge = uBreak > 0.0 ? smoothstep(0.12, 0.0, dis - (uBreak * 1.2 - 0.1)) : 0.0;

  float back = gl_FrontFacing ? 1.0 : 0.4;   // the far side of the dome shows faintly through
  vec3 col = (uA * (0.03 + fres * 1.1) + uB * pat * glow * (0.18 + fres * 0.7)) * back;
  col += uA * seam * 1.4 + uB * crack * (1.2 + uDmg) + vec3(1.0) * edge * 2.0;
  col += mix(uB, vec3(1.0), 0.5) * uHit * (0.25 + side * 1.6);
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

const WAVE_VERT = /* glsl */`
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// a flat disc whose rim is the front: bright and broken at the edge, a faint trail behind it
const FLOOR_FRAG = /* glsl */`
uniform float uR, uFade, uTime, uMode;
uniform vec3 uA, uB;
varying vec3 vP;
${NOISE}
void main() {
  float rr = length(vP.xy);
  float behind = (1.0 - rr) * uR;          // metres behind the front
  float ang = atan(vP.y, vP.x);
  float rag = fbm3(vec3(cos(ang) * 4.0, sin(ang) * 4.0, uTime * 1.5));
  float front = exp(-max(0.0, behind - rag * 0.6) / 0.55) * step(0.0, behind);
  float trail = exp(-behind / 4.5) * 0.28 * (0.5 + rag);
  float rings = uMode > 0.5 && uMode < 1.5 ? smoothstep(0.08, 0.0, abs(fract(behind * 0.7 - uTime * 3.0) - 0.5) - 0.4) * 0.35 * exp(-behind / 3.0) : 0.0;
  vec3 col = uA * (front * 1.6 + trail + rings) + uB * pow(front, 3.0) * 1.4;
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

// the upright wall of the wave, fading as it climbs
const WALL_FRAG = /* glsl */`
uniform float uFade, uTime, uMode;
uniform vec3 uA, uB;
varying vec3 vP;
${NOISE}
void main() {
  float h = vP.y + 0.5;                    // 0 at the ground, 1 at the top
  float ang = atan(vP.z, vP.x);
  float n = fbm3(vec3(cos(ang) * 5.0, h * 2.0 - uTime * (uMode > 1.5 && uMode < 2.5 ? 3.0 : 1.4), sin(ang) * 5.0));
  float body = pow(1.0 - h, 1.6) * smoothstep(0.25, 0.75, n + (1.0 - h) * 0.4);
  vec3 col = uA * body * 1.3 + uB * pow(body, 3.0) * 1.2;
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

function fxShader(uniforms: Record<string, THREE.IUniform>, vert: string, frag: string, side: THREE.Side = THREE.DoubleSide) {
  return tagMat(new THREE.ShaderMaterial({
    uniforms, vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, side, blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
}

let sphereGeo: THREE.SphereGeometry | null = null;
let discGeo: THREE.CircleGeometry | null = null;
let wallGeo: THREE.CylinderGeometry | null = null;

// ------------------------------------------------------------ the ward
interface Ward {
  en: Enemy;
  el: Element;
  minPhase: number;
  hp: number;
  max: number;
  bossMax: number;
  lock: number;            // the titan's life is held here while the ward stands
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  fade: number;
  hit: number;
  breakT: number;          // > 0: shattering
  sparkT: number;
  soundT: number;
  onBreak: () => void;
}

interface Wave {
  owner: Enemy;
  avoided: boolean;
  el: Element;
  phase: 2 | 3;
  at: THREE.Vector3;
  charge: number;
  r: number;
  prevR: number;
  struck: boolean;
  bolts: number;
  floor: THREE.Mesh;
  wall: THREE.Mesh;
  floorMat: THREE.ShaderMaterial;
  wallMat: THREE.ShaderMaterial;
  sprayT: number;
  t: number;
}

const wards = new Map<Enemy, Ward>();
const waves: Wave[] = [];
// Let the phase counter follow the titan's actual wave, including jump timing.
export const calamityFront = (en: Enemy) => waves.find(w => w.owner === en && w.phase === en.phase);
let stunEl: Element | null = null;
let stunSprayT = 0;
const tmp = new THREE.Vector3();

const wardRadius = (en: Enemy) => (en.kind === 'wezaemonOscuro' || en.kind === 'xiakeMaldito' ? 1.34 : 1.8) * en.scale;
const wardCenter = (en: Enemy, out: THREE.Vector3) => out.set(en.g.position.x, en.g.position.y + 1.15 * en.scale, en.g.position.z);

// Attacks touch the shield's surface. The temporary pulse pushes bodies a
// little farther during formation, then they can approach the solid edge.
export function shieldRadius(en: Enemy) {
  return isWarded(en) ? wardRadius(en) : 0;
}
export function solidWard() {
  for (const w of wards.values()) {
    if (w.breakT > 0 || w.en.state === 'return' || w.en.state === 'idle') continue;
    const pulse = Math.sin(Math.PI * Math.min(1, w.fade / .45));
    return { center: w.en.g.position, radius: wardRadius(w.en) + 1.35 * pulse };
  }
}

/** The titan crosses into a new phase: it raises its ward and lets out its shockwave. */
export function calamityPhaseBreak(en: Enemy, id: WorldEventId, phase: 2 | 3, onBreak: () => void) {
  const el = ELEMENTS[id];
  clearWard(en);
  raiseWard(en, el, phase, WARD_SHARE[phase], onBreak);
  launchWave(en, el, phase);
}

// A bound ward has no shockwave or damage budget. Each guardian sustains half.
export function bindEclipseWard(en: Enemy) {
  clearWard(en);
  raiseWard(en, ELEMENTS.eclipse, 2, WARD_SHARE[2], () => showMsg('Escudo roto · Wetzermon Oscuro vuelve al combate', 2.2));
}

export function endEclipseWard(en: Enemy, retreat: boolean) {
  const w = wards.get(en);
  if (!w) return;
  if (retreat) clearWard(en);
  else shatter(w);
}

function raiseWard(en: Enemy, el: Element, minPhase: number, share: number, onBreak: () => void) {
  sphereGeo ??= new THREE.SphereGeometry(1, 64, 40);
  const mat = fxShader({
    uTime: { value: 0 }, uMode: { value: el.mode }, uHit: { value: 0 }, uDmg: { value: 0 }, uBreak: { value: 0 },
    uFade: { value: 0 }, uGround: { value: en.g.position.y },
    uA: { value: new THREE.Color(el.a) }, uB: { value: new THREE.Color(el.b) }, uHitDir: { value: new THREE.Vector3(0, 0, 1) },
  }, WARD_VERT, WARD_FRAG);
  const mesh = new THREE.Mesh(sphereGeo, mat);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const max = Math.max(1, Math.round(en.maxHp * share));
  const w: Ward = { en, el, minPhase, hp: max, max, bossMax: en.maxHp, lock: en.hp, mesh, mat, fade: 0, hit: 0, breakT: 0, sparkT: 0, soundT: 0, onBreak };
  wards.set(en, w);
  placeWard(w);
}

function placeWard(w: Ward) {
  const r = wardRadius(w.en);
  wardCenter(w.en, w.mesh.position);
  w.mesh.scale.set(r, r * 1.08, r);
}

function launchWave(en: Enemy, el: Element, phase: 2 | 3) {
  discGeo ??= new THREE.CircleGeometry(1, 128);
  wallGeo ??= new THREE.CylinderGeometry(1, 1, 1, 96, 1, true);
  const common = () => ({ uFade: { value: 0 }, uTime: { value: 0 }, uMode: { value: el.mode }, uA: { value: new THREE.Color(el.a) }, uB: { value: new THREE.Color(el.b) } });
  const floorMat = fxShader({ ...common(), uR: { value: 1 } }, WAVE_VERT, FLOOR_FRAG);
  const wallMat = fxShader(common(), WAVE_VERT, WALL_FRAG);
  const floor = new THREE.Mesh(discGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  const wall = new THREE.Mesh(wallGeo, wallMat);
  floor.frustumCulled = wall.frustumCulled = false;
  floor.renderOrder = wall.renderOrder = 5;
  floor.visible = wall.visible = false;
  scene.add(floor, wall);
  const p = en.g.position;
  waves.push({
    owner: en, avoided: false, el, phase, at: new THREE.Vector3(p.x, p.y, p.z), charge: CHARGE, r: 0.5, prevR: 0, struck: false, bolts: 0,
    floor, wall, floorMat, wallMat, sprayT: 0, t: 0,
  });
}

// Protect the attack on the crossing hit too, before the next AI tick creates the mesh.
export const errantPoise = (en: Enemy) => en.kind === 'xiakeMaldito' && (isWarded(en) || !!nextErrantWard(en));

function guardErrant(en: Enemy) {
  if (en.state === 'return' || (en.state === 'idle' && en.hp === en.maxHp)) {
    clearWard(en);
    en.errantWards = 0;
    return;
  }
  if (isWarded(en)) {
    en.knock.set(0, 0, 0);
    return;
  }
  const veil = nextErrantWard(en);
  if (!veil) return;
  clearWard(en); // a previous veil may still be dissolving
  en.errantWards = (en.errantWards ?? 0) + 1;
  en.hp = en.maxHp * veil.at;
  en.knock.set(0, 0, 0);
  en.stagger = en.dazedT = 0;
  if (en.state === 'recover') en.t = Math.min(en.t, .2);
  // No sentries, shockwave or phase stun. Leave the current attack and its target intact.
  const el = { ...ELEMENTS.invierno, ward: veil.name, mode: veil.mode, a: veil.color };
  raiseWard(en, el, 1, veil.share, () => showMsg('Velo lunar roto', 1.1));
  impactRing(en.g.position.clone(), el.a, wardRadius(en));
  sfx.taiko(.7);
}

/** Resolve shields before death and phase checks. */
export function guardWard(en: Enemy) {
  if (en.kind === 'xiakeMaldito') guardErrant(en);
  const w = wards.get(en);
  if (!w || w.breakT > 0) return;
  // A stronger weapon or a level gained from the escort changes both bars proportionally.
  if (w.bossMax !== en.maxHp) {
    const ratio = en.maxHp / w.bossMax;
    w.lock *= ratio; w.hp *= ratio; w.max *= ratio; w.bossMax = en.maxHp;
  }
  if (en.eclipseGuards) {
    en.hp = w.lock = en.maxHp * .5;
    w.hp = w.max * en.eclipseGuards.filter(g => g.hp > 0).length / en.eclipseGuards.length;
    return;
  }
  if (en.hp > w.lock) { w.lock = en.hp; return; }   // it healed: hold the new mark
  const lost = w.lock - en.hp;
  if (lost <= 0) return;
  en.hp = w.lock;
  w.hp -= lost;
  w.hit = 1;
  // the side of the dome facing the attacker flares up, sparks fly where the blow landed
  const c = wardCenter(en, tmp);
  const dir = new THREE.Vector3(player.pos.x - c.x, player.pos.y + 1.1 - c.y, player.pos.z - c.z).normalize();
  (w.mat.uniforms.uHitDir.value as THREE.Vector3).copy(dir);
  if (state.time > w.sparkT) {
    w.sparkT = state.time + 0.07;
    const at = c.clone().addScaledVector(dir, wardRadius(en) * 0.98);
    spray('streak', at, w.el.b, 14, 7, 0.07, { color2: w.el.a, life: 0.4, gravity: 6, jitter: 0.25, drift: dir.clone().multiplyScalar(3) });
    spray(w.el.part, at, w.el.a, 6, 2.5, 0.2, { color2: w.el.b, life: 0.6, gravity: w.el.gravity, jitter: 0.4 });
  }
  if (state.time > w.soundT) { w.soundT = state.time + 0.12; sfx.crystalShard(panOf(c.x, c.z)); }
  if (w.hp <= 0) shatter(w);
}

function shatter(w: Ward) {
  w.breakT = 0.001;
  w.hp = 0;
  const c = wardCenter(w.en, tmp).clone(), r = wardRadius(w.en);
  for (let i = 0; i < 4; i++) {
    const a = rnd(0, Math.PI * 2), y = rnd(-0.3, 0.8);
    const at = c.clone().add(new THREE.Vector3(Math.cos(a) * r * 0.8, y * r, Math.sin(a) * r * 0.8));
    burst(at, w.el.a, 40, 9, 0.16);
  }
  burst(c, w.el.b, 120, 13, 0.2);
  spray(w.el.part, c, w.el.a, 60, 9, 0.35, { color2: w.el.b, life: 1.4, gravity: w.el.gravity, jitter: r * 0.6 });
  impactRing(new THREE.Vector3(c.x, w.en.g.position.y + 0.12, c.z), w.el.a, r * 2.4);
  skyFlash(0.45);
  impactFlash(w.el.a, 0.5);
  state.hitStop = Math.max(state.hitStop, 0.2);
  state.shake = Math.max(state.shake, 0.8);
  sfx.crystalShatter(panOf(c.x, c.z));
  sfx.taiko(1.3);
  if (!w.en.eclipseGuards && w.en.kind !== 'xiakeMaldito') showMsg(`¡ ESCUDO ROTO · ${w.el.ward.toUpperCase()} !\nel titán se tambalea · ¡ataca!`, 2.2);
  w.onBreak();
}

function clearWard(en: Enemy) {
  const w = wards.get(en);
  if (!w) return;
  scene.remove(w.mesh);
  w.mat.dispose();
  wards.delete(en);
}

function stunPlayer(el: Element, phase: 2 | 3) {
  const dur = STUN[phase];
  player.stunT = Math.max(player.stunT, dur);
  stunEl = el;
  // the blow you were swinging is lost
  if (player.attackT >= 0 && !player.dancing) { player.attackT = -1; player.melee = false; player.hitDone = true; }
  player.dashT = 0;
  const at = player.pos.clone().setY(player.pos.y + 1.1);
  burst(at, el.a, 70, 7, 0.16);
  spray(el.part, at, el.a, 30, 4, 0.3, { color2: el.b, life: 1, gravity: el.gravity, jitter: 0.5 });
  impactFlash(el.a, 0.4);
  state.shake = Math.max(state.shake, 0.7);
  state.lastHurt = state.time;
  sfx.hurt();
  showMsg(`¡ ATURDIDO · ${el.stun} !`, Math.min(2, dur));
}

/** every frame: the waves run, the wards follow their titans, and a stunned ronin sees stars */
export function updateCalamityWards(dt: number) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.t += dt;
    if (w.charge > 0) {
      // the titan draws its element in
      const before = w.charge;
      w.charge -= dt;
      if (before > WARN && w.charge <= WARN) {
        showMsg(`⚠ ${w.el.wave.toUpperCase()} ⚠\n¡salta para que pase bajo tus pies!`, 1.3);
        sfx.warn(panOf(w.at.x, w.at.z));
        impactRing(new THREE.Vector3(w.at.x, surfaceY(w.at.x, w.at.z) + 0.12, w.at.z), w.el.a, 3);
      }
      if ((w.sprayT -= dt) <= 0) {
        w.sprayT = 0.04;
        for (let k = 0; k < 3; k++) {
          const a = rnd(0, Math.PI * 2), d = rnd(5, 8);
          const at = new THREE.Vector3(w.at.x + Math.cos(a) * d, w.at.y + rnd(0.3, 3), w.at.z + Math.sin(a) * d);
          spray(w.el.part === 'smoke' ? 'glow' : w.el.part, at, w.el.a, 2, 0.5, 0.16, {
            color2: w.el.b, life: 0.45, gravity: 0, jitter: 0.2, noFloor: true,
            drift: new THREE.Vector3(-Math.cos(a) * d * 2, 0, -Math.sin(a) * d * 2),
          });
        }
      }
      if (w.charge <= 0) release(w);
      continue;
    }
    w.prevR = w.r;
    w.r += WAVE_SPEED * dt;
    const life = w.r / WAVE_R;
    const fade = Math.min(1, w.t * 6) * (1 - Math.pow(Math.min(1, life), 3));
    const gy = surfaceY(w.at.x, w.at.z);
    w.floor.position.set(w.at.x, gy + 0.08, w.at.z);
    w.floor.scale.setScalar(w.r);
    w.wall.position.set(w.at.x, gy + 1.4 * (1 - life * 0.4), w.at.z);
    w.wall.scale.set(w.r, 2.8 * (1 - life * 0.4), w.r);
    w.floorMat.uniforms.uR.value = w.r;
    for (const m of [w.floorMat, w.wallMat]) { m.uniforms.uFade.value = fade; m.uniforms.uTime.value = w.t; }
    // the front throws up its element as it goes
    if ((w.sprayT -= dt) <= 0) {
      w.sprayT = 0.05;
      const n = Math.min(10, 3 + Math.round(w.r / 3));
      for (let k = 0; k < n; k++) {
        const a = rnd(0, Math.PI * 2);
        const at = new THREE.Vector3(w.at.x + Math.cos(a) * w.r, 0, w.at.z + Math.sin(a) * w.r);
        at.y = surfaceY(at.x, at.z) + 0.2;
        spray(w.el.part, at, w.el.a, 2, 1.6, w.el.part === 'streak' ? 0.08 : 0.28, {
          color2: w.el.b, life: 0.7, gravity: w.el.gravity, jitter: 0.3, lift: 0.8,
          drift: new THREE.Vector3(Math.cos(a) * 4, 1.5, Math.sin(a) * 4),
        });
      }
    }
    // the storm and the void crack lightning along the front
    if ((w.el.mode === 1 || w.el.mode === 5) && w.bolts < 3 && life > 0.18 * (w.bolts + 1)) {
      w.bolts++;
      const a = rnd(0, Math.PI * 2);
      const at = new THREE.Vector3(w.at.x + Math.cos(a) * w.r, 0, w.at.z + Math.sin(a) * w.r);
      at.y = surfaceY(at.x, at.z);
      bolt(at);
    }
    // the front passes the ronin: stunned, unless he is in the air
    if (!w.struck && !state.dead) {
      const d = Math.hypot(player.pos.x - w.at.x, player.pos.z - w.at.z);
      if (d <= w.r + 0.4 && d >= w.prevR - 1.2) {
        w.struck = true;
        if (player.jumpY > JUMP_CLEAR) { w.avoided = true; showMsg('¡ SALTASTE LA ONDA !', 1.2); }
        else stunPlayer(w.el, w.phase);
      } else if (d < w.prevR - 1.2) w.struck = true;   // it started already past you (you were inside the ward)
    }
    if (w.r >= WAVE_R) {
      scene.remove(w.floor, w.wall);
      w.floorMat.dispose(); w.wallMat.dispose();
      waves.splice(i, 1);
    }
  }

  for (const w of wards.values()) {
    const en = w.en;
    if (en.hp <= 0 || !enemies.includes(en) || (en.phase ?? 1) < w.minPhase) { clearWard(en); continue; }
    placeWard(w);
    w.mat.uniforms.uTime.value = state.time;
    w.mat.uniforms.uGround.value = surfaceY(en.g.position.x, en.g.position.z);
    w.hit = Math.max(0, w.hit - dt * 4);
    w.mat.uniforms.uHit.value = w.hit;
    w.mat.uniforms.uDmg.value = 1 - Math.max(0, w.hp) / w.max;
    if (w.breakT > 0) {
      w.breakT += dt;
      w.mat.uniforms.uBreak.value = Math.min(1, w.breakT / 0.6);
      w.mesh.scale.multiplyScalar(1 + w.breakT * 0.25);
      if (w.breakT >= 0.6) clearWard(en);
      continue;
    }
    w.fade = Math.min(1, w.fade + dt * 1.6);
    w.mat.uniforms.uFade.value = w.fade * (0.9 + 0.1 * Math.sin(state.time * 5));
    // a slow drift of motes off the dome
    if (Math.random() < dt * 14) {
      const c = wardCenter(en, tmp), r = wardRadius(en);
      const a = rnd(0, Math.PI * 2), y = rnd(-0.2, 0.9);
      const k = Math.sqrt(Math.max(0, 1 - y * y));
      spray(w.el.part, new THREE.Vector3(c.x + Math.cos(a) * r * k, c.y + y * r * 1.08, c.z + Math.sin(a) * r * k), w.el.a, 1, 0.6, 0.22, {
        color2: w.el.b, life: 0.9, gravity: w.el.gravity, jitter: 0.1, noFloor: true,
      });
    }
  }

  // the stunned ronin: his element clings to him and stars wheel over his head
  if (player.stunT > 0 && stunEl) {
    if ((stunSprayT -= dt) <= 0) {
      stunSprayT = 0.05;
      const el = stunEl, t = state.time * 7;
      for (let k = 0; k < 3; k++) {
        const a = t + (k * Math.PI * 2) / 3;
        spray('glow', new THREE.Vector3(player.pos.x + Math.cos(a) * 0.5, player.pos.y + 2.05, player.pos.z + Math.sin(a) * 0.5), el.b, 1, 0, 0.13, {
          color2: el.a, life: 0.22, gravity: 0, noFloor: true,
        });
      }
      spray(el.part, new THREE.Vector3(player.pos.x, player.pos.y + 0.9, player.pos.z), el.a, 1, 0.8, el.part === 'streak' ? 0.06 : 0.2, {
        color2: el.b, life: 0.6, gravity: el.gravity, jitter: 0.45,
      });
    }
  } else stunEl = null;
}

function release(w: Wave) {
  w.floor.visible = w.wall.visible = true;
  const gy = surfaceY(w.at.x, w.at.z);
  const at = new THREE.Vector3(w.at.x, gy + 0.15, w.at.z);
  impactRing(at, w.el.a, 6);
  burst(at.clone().setY(gy + 1.2), w.el.a, 120, 12, 0.2);
  spray(w.el.part, at.clone().setY(gy + 0.6), w.el.a, 50, 8, 0.32, { color2: w.el.b, life: 1.1, gravity: w.el.gravity, jitter: 1.2, lift: 0.4 });
  if (w.el.mode === 1 || w.el.mode === 5) bolt(at.clone());
  state.shake = Math.max(state.shake, w.phase === 3 ? 1 : 0.85);
  impactFlash(w.el.a, 0.35);
  sfx.taiko(1.5);
  sfx.roar({ big: true, pan: panOf(w.at.x, w.at.z) });
}

/** for the boss card: how much ward is left, its name and the life it holds the titan at */
export function wardInfo(en: Enemy) {
  const w = wards.get(en);
  if (!w || w.breakT > 0) return null;
  return { frac: Math.max(0, w.hp / w.max), name: w.el.ward, color: '#' + new THREE.Color(w.el.a).getHexString(), lock: w.lock };
}

export const isWarded = (en: Enemy) => { const w = wards.get(en); return !!w && w.breakT <= 0; };

export function clearCalamityWards() {
  for (const en of [...wards.keys()]) clearWard(en);
  for (const w of waves) { scene.remove(w.floor, w.wall); w.floorMat.dispose(); w.wallMat.dispose(); }
  waves.length = 0;
  stunEl = null;
}
