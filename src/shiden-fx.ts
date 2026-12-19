// Shiden's slashes, crescents and dash use continuous light in both rendering modes.
import { warningDisc } from './ground-warning';
import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { spray, type ParticleKind } from './particles';
import { surfaceY } from './structures';
import { addVfxProp, anamorphicFlareTex, makeEnergyPillarMat, makeShockRingMat, NOISE_GLSL, vfxTime } from './vfx-art';
import { impactRing } from './fx';
import { spiritSword } from './spirit-sword';
import type { EnemyAttack } from './enemy-moves';
import { rnd } from './utils';

export type ShidenElement = 'neon' | 'crimson' | 'flame' | 'ice';
/** `accent`: a second element that sparks through the cuts once he is pressed (phase 2 and 3) */
export interface Palette { core: number; mid: number; edge: number; spark: ParticleKind; hot?: boolean; accent?: number; accentSpark?: ParticleKind }
export const SHIDEN_PALETTES: Record<ShidenElement, Palette> = {
  neon: { core: 0xeaffff, mid: 0x2ef0ff, edge: 0x0a5cff, spark: 'plasma' },
  crimson: { core: 0xff95a3, mid: 0xff0738, edge: 0xb00023, hot: true, spark: 'plasma' },
  flame: { core: 0xfff1c0, mid: 0xff7a24, edge: 0xd0181a, hot: true, spark: 'plasma' },
  ice: { core: 0xffffff, mid: 0xa8ecff, edge: 0x3c8fd8, spark: 'plasma' }
};
// How each form burns as the fight goes on: the neon blade turns to a violet storm with embers in it
// (his fire reflection). The red portal boss intensifies from ruby to a white-hot crimson.
const TONES: Record<ShidenElement, [Palette, Palette, Palette]> = {
  neon: [
    SHIDEN_PALETTES.neon,
    { core: 0xffffff, mid: 0x5cf4ff, edge: 0x6a2cff, spark: 'plasma', accent: 0xff9a3a, accentSpark: 'plasma' },
    { core: 0xffffff, mid: 0x8af8ff, edge: 0x9a1cff, spark: 'plasma', accent: 0xff7a24, accentSpark: 'plasma' }
  ],
  crimson: [
    SHIDEN_PALETTES.crimson,
    { ...SHIDEN_PALETTES.crimson, core: 0xffb2bd, mid: 0xff1035, accent: 0xff2346 },
    { ...SHIDEN_PALETTES.crimson, core: 0xffdae2, mid: 0xff143d, accent: 0xff5265 }
  ],
  flame: [
    SHIDEN_PALETTES.flame,
    { core: 0xfff6dc, mid: 0xff5a1a, edge: 0xb8102a, hot: true, spark: 'plasma', accent: 0xffd27a, accentSpark: 'plasma' },
    { core: 0xffffff, mid: 0xff3a24, edge: 0x6a0a3a, hot: true, spark: 'plasma', accent: 0xbff0ff, accentSpark: 'plasma' }
  ],
  ice: [SHIDEN_PALETTES.ice, SHIDEN_PALETTES.ice, SHIDEN_PALETTES.ice]
};
/** the palette of a form at its phase of the fight (1..3) */
export const shidenTone = (element: ShidenElement, phase: number) => TONES[element][Math.min(3, Math.max(1, phase)) - 1];

const VERT = /* glsl */`
  uniform float uShift;
  varying vec2 vP;
  varying vec2 vUv;
  void main() {
    vP = position.xy - vec2(0.0, uShift);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const HEAD = /* glsl */`
  ${NOISE_GLSL}
  uniform vec3 uCore, uMid, uEdge;
  varying vec2 vP;
  varying vec2 vUv;
  // Two branching streamers. The screen-space derivative keeps distant cuts antialiased.
  float filamentAt(vec2 p) {
    float bend = vnoise(vec2(p.x*.43, 3.)) + .37*vnoise(vec2(p.x*1.83, 8.));
    float d = abs(fract(p.y*.72+bend)-.5);
    float aa = clamp(fwidth(p.y)*.55,.014,.19);
    return (1.-smoothstep(.012,.028+aa,d)) * (.25+.75*vnoise(p*.33));
  }
`;

// A cut. u runs across the arc in the direction of the swing; `since` is how long ago the edge passed.
const SLASH_FRAG = /* glsl */`
  ${HEAD}
  uniform float uAge, uSpan, uInner, uDir, uFull, uRadius;
  void main() {
    float r = length(vP);
    float a = atan(vP.x, -vP.y);
    float u = clamp(a / uSpan * 0.5 + 0.5, 0.0, 1.0);
    if (uDir < 0.0) u = 1.0 - u;
    float since = uAge * 3.3 - u;
    if (since < 0.0) discard;
    float tip = mix(smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.84, u), 1.0, uFull);
    float fade = 1.0 - smoothstep(0.32, 1.0, uAge);
    float ring = (r - uInner) / (1.0 - uInner);
    float edgeR = 0.94 - 0.06 * since;
    float blade = exp(-pow(abs(r - edgeR) / (0.02 + 0.06 * since), 2.0));
    float hot = blade * exp(-since * 2.6);
    float body = smoothstep(0.0, 0.55, ring) * smoothstep(1.02, 0.9, r);
    float streak = vnoise(vec2(u * 28.0 - uAge * 10.0, r * 18.0));
    float shred = vnoise(vec2(u * 64.0, r * 40.0 - uAge * 6.0));
    float wake = body * (0.3 + 0.7 * streak) * exp(-since * 1.9) * (0.75 + 0.5 * shred);
    // Keep the ribbons spaced in metres, independent of the reach of the cut.
    float cellsU = uSpan * 2.0 * uRadius * 3.6, cellsR = (1.0 - uInner) * uRadius * 3.6;
    float filament = filamentAt(vec2(u * cellsU, ring * cellsR - uAge * 2.0)) * body
      * smoothstep(0.06, 0.4, since) * step(0.48, streak) * exp(-since * 0.9);
    float intensity = (hot * 1.7 + wake * 0.75 + filament * 1.05) * tip * fade;
    if (intensity < 0.02) discard;
    vec3 col = mix(uEdge, uMid, clamp(wake * 1.4 + filament, 0.0, 1.0));
    col = mix(col, uCore, clamp(hot * 1.2, 0.0, 1.0));
    gl_FragColor = vec4(col * intensity, min(1.0, intensity));
  }
`;

// A flying crescent: steady shape, its flow and sparks running back from the leading edge.
const WAVE_FRAG = /* glsl */`
  ${HEAD}
  uniform float uTime, uSpan, uInner;
  void main() {
    float r = length(vP);
    float a = atan(vP.x, -vP.y);
    float u = a / uSpan * 0.5 + 0.5;
    float tip = smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.8, u);
    float ring = (r - uInner) / (1.0 - uInner);
    float edge = exp(-pow(abs(r - 0.955) / 0.024, 2.0));
    float flow = vnoise(vec2(u * 22.0, r * 9.0 + uTime * 13.0));
    float shred = vnoise(vec2(u * 60.0, r * 30.0 + uTime * 21.0));
    float body = smoothstep(0.0, 1.0, ring) * smoothstep(1.02, 0.95, r);
    float wake = body * (0.45 + 0.55 * flow) * (0.7 + 0.5 * shred) * (0.35 + 0.65 * ring);
    float filament = filamentAt(vec2(u * 34.0, ring * 4.0 + uTime * 5.0)) * body * step(0.5, flow) * smoothstep(0.1, 0.6, ring);
    float flicker = 0.85 + 0.15 * sin(uTime * 37.0 + u * 9.0);
    float intensity = (edge * 1.8 + wake * 1.25 + filament * 1.0) * tip * flicker;
    if (intensity < 0.02) discard;
    vec3 col = mix(uEdge, uMid, clamp(wake * 1.3 + filament, 0.0, 1.0));
    col = mix(col, uCore, clamp(edge * 1.1, 0.0, 1.0));
    gl_FragColor = vec4(col * intensity, min(1.0, intensity));
  }
`;

// A dash, drawn on a strip along the path: x from start to end, y across it.
const STREAK_FRAG = /* glsl */`
  ${HEAD}
  uniform float uAge, uReveal, uGround;
  void main() {
    float x = vUv.x, y = abs(vUv.y - 0.5) * 2.0;
    float since = uReveal - x;
    if (since < 0.0) discard;
    float fade = 1.0 - smoothstep(uGround > 0.5 ? 0.45 : 0.25, 1.0, uAge);
    float taper = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.94, x);
    float n = vnoise(vec2(x * 34.0 - uAge * 22.0, y * 5.0));
    float core = exp(-pow(y / (0.05 + 0.22 * since), 2.0)) * exp(-since * (uGround > 0.5 ? 0.6 : 1.6));
    float halo = exp(-y * 3.2) * (0.25 + 0.75 * n) * exp(-since * 0.8);
    float filament = filamentAt(vec2(x * 48.0, y * 3.0 + uAge * 3.0)) * step(0.55, n) * exp(-y * 2.0) * smoothstep(0.03, 0.2, since);
    // on the ground the seam cools from white heat to the deep colour, then dies away
    float cool = uGround * smoothstep(0.0, 0.6, uAge);
    float intensity = (core * 1.5 + halo * 0.55 + filament * 0.9) * taper * fade;
    if (intensity < 0.02) discard;
    vec3 col = mix(uEdge, uMid, clamp(halo + filament, 0.0, 1.0));
    col = mix(col, uCore, clamp(core * (1.0 - cool), 0.0, 1.0));
    gl_FragColor = vec4(col * intensity, min(1.0, intensity));
  }
`;

function material(frag: string, palette: Palette, uniforms: Record<string, THREE.IUniform>) {
  return tagMat(new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(palette.core) }, uMid: { value: new THREE.Color(palette.mid) },
      uEdge: { value: new THREE.Color(palette.edge) }, uShift: { value: 0 },
      ...uniforms
    },
    vertexShader: VERT, fragmentShader: frag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false
  }), CLS.fx);
}

const _at = new THREE.Vector3(), _drift = new THREE.Vector3();

/** The afterimage follows the dash in the same continuous pass as the blade. */
export function shidenAfterimage(pos: THREE.Vector3, yaw: number, strength: number, tint: number) {
  const x = Math.sin(yaw), z = Math.cos(yaw);
  _drift.set(-x, 0, -z).multiplyScalar(7 * strength);
  for (let i = 0; i < 7; i++) {
    const offset = (i % 2 ? 1 : -1) * rnd(.12, .33);
    _at.set(pos.x + z * offset, pos.y + .18 + i * .21, pos.z - x * offset);
    spray('filament', _at, tint, 1, .38, .044, { drift: _drift, life: .16, gravity: 0, noFloor: true });
  }
}

/** Sparks thrown off `n` random points of an arc of `radius` around `origin`. */
function arcSparks(palette: Palette, origin: THREE.Vector3, yaw: number, radius: number, span: number, height: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = yaw + rnd(-span, span), r = radius * rnd(0.82, 1.02);
    _at.set(origin.x + Math.sin(a) * r, origin.y + height + rnd(-0.15, 0.2), origin.z + Math.cos(a) * r);
    _drift.set(Math.sin(a) * 2.4, rnd(0.4, 1.4), Math.cos(a) * 2.4);
    const kind = palette.spark === 'plasma' && i % 3 ? 'filament' : palette.spark;
    spray(kind, _at, i % 3 ? palette.mid : palette.core, 1, 1.2, kind === 'filament' ? rnd(0.04, 0.06) : rnd(0.07, 0.11),
      { gravity: palette.hot ? -2.2 : -0.3, life: rnd(0.45, 0.8), drag: 0.92, drift: _drift, noFloor: true, color2: palette.edge, jitter: 0.06 });
  }
  if (palette.accent === undefined) return;
  // the second element, thrown off the same arc
  for (let i = 0; i < Math.ceil(n * 0.4); i++) {
    const a = yaw + rnd(-span, span), r = radius * rnd(0.7, 1);
    _at.set(origin.x + Math.sin(a) * r, origin.y + height + rnd(-0.2, 0.3), origin.z + Math.cos(a) * r);
    _drift.set(Math.sin(a) * 1.4, rnd(0.6, 1.8), Math.cos(a) * 1.4);
    spray(palette.accentSpark ?? 'plasma', _at, palette.accent, 1, 0.9, rnd(0.06, 0.1),
      { gravity: palette.accent === 0xbff0ff ? -0.4 : -1.6, life: rnd(0.5, 0.9), drag: 0.93, drift: _drift, noFloor: true, jitter: 0.1 });
  }
}

export interface SlashOpts {
  /** the colours (shidenTone); default: the form's own */
  tone?: Palette;
  /** which way the edge runs across the arc (1 or -1); default random */
  dir?: number;
  /** tilt of the cut's plane (radians, signed): 0 level, ~0.35 a kesa diagonal, ~0.7 a steep rising cut */
  roll?: number;
  /** seconds the blade of light lasts (default 0.5): a counter-draw is shorter */
  life?: number;
  /** height of the edge above the feet, in metres before the scale (default 1.1) */
  height?: number;
  /** width of the band: 0.42 (default) is a broad wake, 0.7 a thin razor */
  inner?: number;
  /** sparks thrown off the arc (default 20, heavy 34) */
  sparks?: number;
}

/**
 * The blade of light of a cut: `radius` and half-angle `span` of the move's reach, at blade height.
 * Heavy cuts (eclipse, whirlwind) get a second, higher echo a beat later, running back the other way.
 */
export function shidenSlash(element: ShidenElement, origin: THREE.Vector3, yaw: number, radius: number, span: number, scale: number, heavy: boolean, o: SlashOpts = {}) {
  const palette = o.tone ?? SHIDEN_PALETTES[element], full = span >= Math.PI * 0.95;
  const dir = o.dir ?? (Math.random() < 0.5 ? 1 : -1), inner = o.inner ?? 0.42, life = o.life ?? 0.5;
  const base = o.height ?? 1.1;
  const layers = heavy ? [[base - 0.05, 0, 1], [base + 0.35, 0.07, 0.82]] : [[base, 0, 1]];
  for (const [height, delay, size] of layers) {
    const theta = full ? Math.PI : Math.min(Math.PI, span * 1.08);
    const geo = new THREE.RingGeometry(inner, 1, full ? 96 : 56, 3, -Math.PI / 2 - theta, theta * 2);
    const mat = material(SLASH_FRAG, palette, {
      uAge: { value: 0 }, uSpan: { value: theta }, uInner: { value: inner }, uDir: { value: dir * (delay ? -1 : 1) }, uFull: { value: full ? 1 : 0 }, uRadius: { value: radius * size }
    });
    const blade = new THREE.Mesh(geo, mat);
    blade.rotation.x = -Math.PI / 2 + rnd(-0.08, 0.08) + (delay ? 0.12 : 0);
    // a plain cut runs on a diagonal; the sweeping ones stay close to level
    const roll = new THREE.Group();
    roll.rotation.z = o.roll !== undefined ? o.roll * (delay ? -0.6 : 1) : (full ? rnd(-0.08, 0.08) : heavy ? rnd(0.08, 0.18) : rnd(0.26, 0.42)) * dir;
    roll.add(blade);
    const g = new THREE.Group();
    g.position.set(origin.x, origin.y + height * scale, origin.z);
    g.rotation.y = yaw;
    g.scale.setScalar(radius * size);
    g.add(roll);
    addVfxProp(g, [mat], life + delay, p => {
      mat.uniforms.uAge.value = Math.max(0, p.t - delay) / life;
    }, [geo]);
  }
  arcSparks(palette, origin, yaw, radius, full ? Math.PI : span, base * scale, o.sparks ?? (heavy ? 34 : 20));
}

const flareMats = new Map<number, THREE.SpriteMaterial>();
/**
 * The glint on the edge just before the blow: a four-pointed star that flashes and is gone.
 * It is the beat to dodge on, so it comes a fixed fraction before every Shiden strike.
 */
export function shidenGlint(at: THREE.Vector3, palette: Palette, size = 1.6, life = 0.26) {
  const g = new THREE.Group();
  g.position.copy(at);
  const mats: THREE.SpriteMaterial[] = [];
  for (const [color, turn, stretch] of [[palette.core, 0, 1], [palette.core, Math.PI / 2, 0.62], [palette.mid, Math.PI / 4, 0.42]] as const) {
    let proto = flareMats.get(color);
    if (!proto) {
      proto = tagMat(new THREE.SpriteMaterial({ map: anamorphicFlareTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), CLS.fx);
      flareMats.set(color, proto);
    }
    const mat = proto.clone();
    mat.rotation = turn;
    mats.push(mat);
    const sprite = new THREE.Sprite(mat);
    sprite.userData.stretch = stretch;
    g.add(sprite);
  }
  addVfxProp(g, mats, life, p => {
    const t = p.t / p.life, pop = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
    for (const [i, sprite] of (g.children as THREE.Sprite[]).entries()) {
      const s = size * (0.35 + 0.65 * Math.sqrt(pop)) * sprite.userData.stretch;
      sprite.scale.set(s, s, 1);
      mats[i].opacity = Math.min(1, pop * 1.4);
      mats[i].rotation += 0.02 * (i ? -1 : 1);
    }
  });
}

const WAVE_SPAN = 1.05, WAVE_INNER = 0.42, WAVE_SHIFT = 0.92;
const waveGeo = new THREE.RingGeometry(WAVE_INNER, 1, 48, 3, -Math.PI / 2 - WAVE_SPAN, WAVE_SPAN * 2).translate(0, WAVE_SHIFT, 0);
const waveMats = new Map<Palette, THREE.ShaderMaterial>();
/** the palette the next waves are cast in (shiden-boss.ts sets it as the move is thrown) */
let castTone: Palette | null = null;
export const castShidenWavesIn = (tone: Palette | null) => { castTone = tone; };

/**
 * A crescent wave mesh, already rotated to lie flat with its edge forward (`rotation.y` turns it to its yaw)
 * and sized so its half-width is `width`. Its material is shared per palette and never freed.
 */
export function shidenWave(element: ShidenElement, width: number) {
  const palette = castTone ?? SHIDEN_PALETTES[element];
  let mat = waveMats.get(palette);
  if (!mat) {
    mat = material(WAVE_FRAG, palette, {
      uTime: vfxTime, uSpan: { value: WAVE_SPAN }, uInner: { value: WAVE_INNER }, uShift: { value: WAVE_SHIFT }
    });
    waveMats.set(palette, mat);
  }
  const wave = new THREE.Mesh(waveGeo, mat);
  wave.userData.tone = palette;
  wave.rotation.order = 'YXZ';
  wave.rotation.x = -Math.PI / 2 + 0.42;   // leaning back, so it reads from low and high cameras alike
  wave.scale.setScalar(width / Math.sin(WAVE_SPAN));
  // a second, smaller blade rides above and behind the first
  const echo = new THREE.Mesh(waveGeo, mat);
  echo.position.set(0, 0.24, 0.3);
  echo.rotation.x = 0.22;
  echo.scale.setScalar(0.78);
  wave.add(echo);
  return wave;
}

/** Every frame of a flying wave: sparks shed from its edge, left drifting behind it. */
export function shidenWaveTrail(element: ShidenElement, wave: THREE.Object3D, velocity: THREE.Vector3, dt: number) {
  const palette: Palette = wave.userData.tone ?? SHIDEN_PALETTES[element], half = wave.scale.x * Math.sin(WAVE_SPAN);
  const fx = Math.sin(wave.rotation.y), fz = Math.cos(wave.rotation.y);
  const n = Math.min(6, Math.ceil(dt * 82));
  for (let i = 0; i < n; i++) {
    const s = rnd(-1, 1) * half, back = (1 - Math.cos(s / half * WAVE_SPAN)) * wave.scale.x;
    _at.set(wave.position.x + fz * s - fx * back, wave.position.y + rnd(-0.05, 0.3), wave.position.z - fx * s - fz * back);
    _drift.copy(velocity).multiplyScalar(-0.08).setY(rnd(0.2, 0.9));
    const kind = palette.spark === 'plasma' && i % 2 ? 'filament' : palette.accent !== undefined && i === 3 ? palette.accentSpark ?? 'plasma' : palette.spark;
    spray(kind, _at, i === 3 && palette.accent !== undefined ? palette.accent : i % 2 ? palette.mid : palette.core, 1, 0.5, kind === 'filament' ? rnd(0.04, 0.06) : rnd(0.06, 0.1),
      { gravity: palette.hot ? -2 : -0.4, life: rnd(0.35, 0.6), drag: 0.9, drift: _drift, noFloor: true, color2: palette.edge });
  }
}

/** A dash from `origin` along `yaw` for `length` metres in `duration` seconds: an energy streak and a burnt seam. */
export function shidenDash(element: ShidenElement, origin: THREE.Vector3, yaw: number, length: number, duration: number, scale: number, tone?: Palette) {
  if (length <= 0.5) return;
  const palette = tone ?? SHIDEN_PALETTES[element];
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const endY = surfaceY(origin.x + fx * length, origin.z + fz * length);
  const g = new THREE.Group();
  g.position.set(origin.x + fx * length / 2, (origin.y + endY) / 2, origin.z + fz * length / 2);
  g.rotation.y = yaw - Math.PI / 2;
  const parts: [THREE.Mesh, THREE.ShaderMaterial, number][] = [];
  // the streak at waist height, crossed so it reads from the side and from above, and the seam on the ground
  for (const [y, upright, width, ground] of [[1.05, false, 1.5, 0], [1.05, true, 1.3, 0], [0.06, false, 0.9, 1]] as const) {
    const mat = material(STREAK_FRAG, palette, { uAge: { value: 0 }, uReveal: { value: 0 }, uGround: { value: ground } });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(length, width * scale), mat);
    strip.position.y = y * (ground ? 1 : scale);
    if (!upright) strip.rotation.x = -Math.PI / 2;
    g.add(strip);
    parts.push([strip, mat, ground ? 1.5 : 0.7]);
  }
  const life = 1.5;
  addVfxProp(g, parts.map(([, mat]) => mat), life, p => {
    for (const [strip, mat, span] of parts) {
      mat.uniforms.uReveal.value = Math.min(1.2, p.t / duration);
      mat.uniforms.uAge.value = Math.min(1, p.t / span);
      strip.visible = p.t < span;
    }
  }, parts.map(([strip]) => strip.geometry));
  // sparks all along the path, thrown out to both sides
  for (let i = 0; i < 26; i++) {
    const d = rnd(0, length), side = Math.random() < 0.5 ? 1 : -1;
    _at.set(origin.x + fx * d, origin.y + rnd(0.3, 1.6) * scale, origin.z + fz * d);
    _drift.set(fz * side * rnd(1, 2.6) + fx * 1.5, rnd(0.3, 1.2), -fx * side * rnd(1, 2.6) + fz * 1.5);
    spray(palette.spark, _at, i % 3 ? palette.mid : palette.core, 1, 0.8, rnd(0.07, 0.11),
      { gravity: palette.hot ? -2 : -0.3, life: rnd(0.5, 0.9), drag: 0.92, drift: _drift, noFloor: true, color2: palette.edge });
  }
}

/**
 * The cut made in passing: a beat after a dash it opens across his path as a crossed X of light, and
 * `onCut` lands the weight of it (shake, hit-stop). `big`: the second step of the twin step, wider and hotter.
 */
export function shidenDashCut(tone: Palette, origin: THREE.Vector3, yaw: number, length: number, scale: number, delay: number, big: boolean, onCut?: () => void) {
  if (length <= 1) return;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), d = length * 0.62;
  const cx = origin.x + fx * d, cz = origin.z + fz * d, gy = surfaceY(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, gy + 1.05 * scale, cz);
  g.rotation.y = yaw - Math.PI / 2;
  g.visible = false;
  const size = (big ? 3.6 : 2.8) * scale, parts: THREE.ShaderMaterial[] = [], geos: THREE.BufferGeometry[] = [];
  // the X, flat at waist height so it reads from the game camera, and the line of the whole pass through it
  for (const [turn, w, len] of [[0.62, 0.34, size], [-0.62, 0.34, size], [0, 0.22, length * 0.9]] as const) {
    const mat = material(STREAK_FRAG, tone, { uAge: { value: 0 }, uReveal: { value: 0 }, uGround: { value: 0 } });
    const geo = new THREE.PlaneGeometry(len, w * scale);
    const strip = new THREE.Mesh(geo, mat);
    strip.rotation.set(-Math.PI / 2, 0, turn);
    if (!turn) strip.position.x = -(d - length * 0.45);
    g.add(strip);
    parts.push(mat); geos.push(geo);
  }
  let opened = false;
  addVfxProp(g, parts, delay + 0.5, p => {
    const t = p.t - delay;
    if (t < 0) return;
    g.visible = true;
    parts.forEach((mat, i) => {
      mat.uniforms.uReveal.value = Math.min(1.2, (t - i * 0.03) / 0.07);
      mat.uniforms.uAge.value = Math.min(1, t / 0.5);
    });
    if (opened) return;
    opened = true;
    _at.set(cx, gy + 1.05 * scale, cz);
    shidenGlint(_at, tone, big ? 2.6 : 2);
    for (let i = 0; i < (big ? 26 : 18); i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(2, big ? 6 : 4.5);
      _drift.set(Math.sin(a) * v, rnd(-0.5, 2), Math.cos(a) * v);
      spray('filament', _at, i % 3 ? tone.mid : tone.core, 1, 0.4, rnd(0.04, 0.07), { gravity: 4, life: rnd(0.25, 0.45), drag: 0.9, drift: _drift, noFloor: true, color2: tone.edge });
    }
    impactRing(_at.setY(gy), tone.mid, big ? 3.2 : 2.4, 'world');
    onCut?.();
  }, geos);
}

const SHOCK = new THREE.PlaneGeometry(2, 2);
/** A ring of light closing in on `origin`, from 1.5 × `radius` to the centre, then a column of light: the
 *  second beat of the hollow eclipse, the inner circle it leaves you, collapsing. */
export function shidenImplode(tone: Palette, origin: THREE.Vector3, radius: number, scale: number) {
  const mat = makeShockRingMat(tone.core, tone.mid, 0.95);
  const ring = new THREE.Mesh(SHOCK, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(origin.x, surfaceY(origin.x, origin.z) + 0.1, origin.z);
  let burst = false;
  addVfxProp(ring, [mat], 0.42, p => {
    const t = p.t / p.life, e = t * t * (3 - 2 * t);
    ring.scale.setScalar(Math.max(0.25, radius * 1.5 * (1 - e)));
    mat.uniforms.uOpacity.value = 1.1 * Math.min(1, t * 4) * (1 - 0.6 * t);
    if (burst || t < 0.8) return;
    burst = true;
    _at.set(origin.x, ring.position.y + 0.2, origin.z);
    for (let i = 0; i < 24; i++) {
      _drift.set(rnd(-0.6, 0.6), rnd(4, 9) * scale, rnd(-0.6, 0.6));
      spray(i % 4 ? 'filament' : tone.spark, _at, i % 2 ? tone.core : tone.mid, 1, 0.3, rnd(0.06, 0.1),
        { gravity: 2, life: rnd(0.4, 0.7), drag: 0.95, drift: _drift, noFloor: true, jitter: 0.5, color2: tone.edge });
    }
  });
}

const PILLAR = new THREE.CylinderGeometry(0.3, 1, 1, 20, 1, true).translate(0, 0.5, 0);
/** A falling blade striking home: a shaft of light where it bit, a ring and sparks thrown low. */
export function shidenBladeImpact(tone: Palette, at: THREE.Vector3, radius: number, final: boolean) {
  const mat = makeEnergyPillarMat(tone.core, tone.mid, 0.85);
  const shaft = new THREE.Mesh(PILLAR, mat);
  shaft.position.copy(at);
  addVfxProp(shaft, [mat], final ? 0.55 : 0.4, p => {
    const t = p.t / p.life;
    shaft.scale.set(radius * (0.25 + 0.35 * t), (final ? 6 : 4.2) * (1 - t * t) + 0.3, radius * (0.25 + 0.35 * t));
    mat.uniforms.uOpacity.value = 0.9 * (1 - t);
  });
  impactRing(at, tone.mid, radius * (final ? 1.6 : 1.15), 'world');
  for (let i = 0; i < (final ? 30 : 16); i++) {
    const a = rnd(0, Math.PI * 2), v = rnd(2.5, final ? 7 : 5);
    _drift.set(Math.sin(a) * v, rnd(1, 3.5), Math.cos(a) * v);
    _at.set(at.x + Math.sin(a) * 0.3, at.y + 0.2, at.z + Math.cos(a) * 0.3);
    spray(i % 3 ? 'filament' : 'plasma', _at, i % 2 ? tone.mid : tone.core, 1, 0.3, rnd(0.04, 0.08), { gravity: 9, life: rnd(0.3, 0.55), drag: 0.93, drift: _drift, color2: tone.edge });
  }
  if (tone.accent !== undefined) spray(tone.accentSpark ?? 'plasma', _at.set(at.x, at.y + 0.4, at.z), tone.accent, final ? 14 : 8, 2.4, 0.08, { gravity: -1, life: 0.7, drag: 0.93, jitter: radius * 0.4, noFloor: true });
}

export interface WindupFx {
  /** where his feet are, and which way he faces, read every frame */
  at: () => THREE.Vector3;
  yaw: () => number;
  /** 0..1 through the wind-up; the effect ends as soon as `alive` turns false (blow thrown, stunned, gone) */
  progress: () => number;
  alive: () => boolean;
  scale: number;
  /** radius of the ring that closes in on his feet (0: none) */
  ring: number;
  /** motes drawn into him per second */
  motes: number;
  /** a dash: the motes stream forward along a lane this long instead */
  lane?: number;
  /** when the glint flashes on the blade (fraction of the wind-up), and its size */
  glintAt: number;
  glint: number;
}

const _c = new THREE.Vector3();
/** The wind-up of a Shiden move: light gathering at his feet, motes of his colour drawn into him,
 *  and at the end the glint on the blade, the beat to dodge on. */
export function shidenWindupFx(tone: Palette, o: WindupFx) {
  const ring = warningDisc(tone.mid);
  ring.visible = o.ring > 0;
  let glinted = false;
  addVfxProp(ring, [ring.material], 6, (p, dt) => {
    if (!o.alive()) { p.life = p.t; return; }
    const k = Math.min(1, Math.max(0, o.progress())), at = o.at(), yaw = o.yaw(), sc = o.scale;
    ring.position.set(at.x, surfaceY(at.x, at.z) + 0.1, at.z);
    ring.scale.setScalar(Math.max(0.4, o.ring * (1 - 0.72 * k * k)));
    ring.material.opacity = .04 + .09 * k;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let n = o.motes * dt * (0.5 + k); n > 0; n--) {
      if (n < 1 && Math.random() > n) break;
      if (o.lane) {
        // a stream along the line he is about to cut
        const d = rnd(0.4, o.lane * 0.5), s = rnd(-0.5, 0.5);
        _at.set(at.x + fx * d + fz * s, at.y + rnd(0.25, 1.2) * sc, at.z + fz * d - fx * s);
        _drift.set(fx * 9, 0, fz * 9);
        spray('filament', _at, Math.random() < 0.3 ? tone.core : tone.mid, 1, 0.2, rnd(0.035, 0.055), { gravity: 0, life: 0.22, drag: 1, drift: _drift, noFloor: true, color2: tone.edge });
        continue;
      }
      // drawn in from round him to the blade at his chest
      const a = rnd(0, Math.PI * 2), r = rnd(1.6, 2.6) * sc;
      _c.set(at.x + fx * 0.4 * sc, at.y + 1.3 * sc, at.z + fz * 0.4 * sc);
      _at.set(at.x + Math.sin(a) * r, at.y + rnd(0.2, 2.2) * sc, at.z + Math.cos(a) * r);
      _drift.subVectors(_c, _at).multiplyScalar(1 / 0.3);
      spray('plasma', _at, Math.random() < 0.35 ? tone.core : tone.mid, 1, 0.1, rnd(0.05, 0.08), { gravity: 0, life: 0.3, drag: 1, drift: _drift, noFloor: true, color2: tone.edge });
    }
    if (glinted || o.glint <= 0 || k < o.glintAt) return;
    glinted = true;
    // the edge, held at his right side in front of the chest
    _at.set(at.x + (fx * 0.55 - fz * 0.35) * sc, at.y + 1.45 * sc, at.z + (fz * 0.55 + fx * 0.35) * sc);
    shidenGlint(_at, tone, o.glint);
  });
}

const swords = new Map<ShidenElement, THREE.Group>();

/** Materialise above the locked mark, then plunge into it. The warning owns the
 * blades, so cancelling the cast also removes them immediately. */
export function fallingBlades(attack: EnemyAttack, element: ShidenElement) {
  const { move, target, warning } = attack;
  if (move.shape !== 'zones' || move.effect !== 'blades') return;
  let proto = swords.get(element);
  if (!proto) {
    proto = spiritSword(SHIDEN_PALETTES[element].mid);
    swords.set(element, proto);
  }
  const group = new THREE.Group();
  group.position.set(target.x, surfaceY(target.x, target.z), target.z);
  // A ring leaves its centre safe. Each falling blade must stay over its own mark.
  const ring = move.layout === 'ring';
  const count = ring ? attack.zones.length : move.next ? 3 : 5;
  for (let i = 0; i < count; i++) {
    const sword = proto.clone(), a = i * 2*Math.PI/count;
    if (ring) {
      const { x, z } = attack.zones[i];
      sword.position.set(x - target.x, surfaceY(x, z) - group.position.y, z - target.z);
    } else sword.position.set(Math.sin(a)*move.radius*.58, i%2*.22, Math.cos(a)*move.radius*.58);
    sword.rotation.order = 'YXZ';
    sword.rotation.set(Math.PI/2 + .24, a, 0);
    group.add(sword);
  }
  group.name = 'shiden-blades';
  warning.add(group);
  const floor = group.position.y;
  attack.animateWarning = t => {
    if (!ring) group.rotation.y = attack.yaw + t * 1.42;
    group.position.y = floor + 1.06 + 2.55 * (1 - t**7);
    const scale = 1.36 * THREE.MathUtils.smoothstep(t, 0, .23);
    for (const sword of group.children) sword.scale.setScalar(scale);
  };
}
