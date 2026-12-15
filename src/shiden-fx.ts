// The art of Shiden's attacks, in the colour of the form that throws them (shiden-boss.ts):
//  - a cut draws a sweeping blade of light: a razor edge that runs across the arc, and behind it a
//    wake of streaks that breaks into ASCII glyphs before it fades;
//  - a crescent wave flies as a two-layer blade, its flow running backwards and shedding glyphs;
//  - a dash leaves a crossed streak of energy along its path and a seam burnt into the ground.
// Everything is additive light tagged as combat FX, so it reads in 3D, ASCII and hybrid modes alike.
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { spray, type ParticleKind } from './particles';
import { surfaceY } from './structures';
import { addVfxProp, jinAuraGlyphTex, JIN_AURA_GLYPH_COUNT, NOISE_GLSL, vfxTime } from './vfx-art';
import { spiritSword } from './spirit-sword';
import type { EnemyAttack } from './enemy-moves';
import { rnd } from './utils';

export type ShidenElement = 'neon' | 'flame' | 'ice';
interface Palette { core: number; mid: number; edge: number; spark: ParticleKind }
export const SHIDEN_PALETTES: Record<ShidenElement, Palette> = {
  neon: { core: 0xeaffff, mid: 0x2ef0ff, edge: 0x0a5cff, spark: 'jinGlyph' },
  flame: { core: 0xfff1c0, mid: 0xff7a24, edge: 0xd0181a, spark: 'flame' },
  ice: { core: 0xffffff, mid: 0xa8ecff, edge: 0x3c8fd8, spark: 'vapor' }
};

const GLYPHS = JIN_AURA_GLYPH_COUNT.toFixed(1);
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
  uniform sampler2D tGlyphs;
  varying vec2 vP;
  varying vec2 vUv;
  float glyphAt(vec2 grid) {
    float cell = mod(floor(grid.x) * 5.0 + floor(grid.y) * 3.0, ${GLYPHS});
    return texture2D(tGlyphs, vec2((cell + fract(grid.x)) / ${GLYPHS}, fract(grid.y))).a;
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
    // glyph cells about a quarter metre wide, whatever the reach of the cut
    float cellsU = uSpan * 2.0 * uRadius * 3.6, cellsR = (1.0 - uInner) * uRadius * 3.6;
    float glyph = glyphAt(vec2(u * cellsU, ring * cellsR - uAge * 2.0)) * body
      * smoothstep(0.06, 0.4, since) * step(0.48, streak) * exp(-since * 0.9);
    float intensity = (hot * 1.7 + wake * 0.75 + glyph * 1.05) * tip * fade;
    if (intensity < 0.02) discard;
    vec3 col = mix(uEdge, uMid, clamp(wake * 1.4 + glyph, 0.0, 1.0));
    col = mix(col, uCore, clamp(hot * 1.2, 0.0, 1.0));
    gl_FragColor = vec4(col * intensity, min(1.0, intensity));
  }
`;

// A flying crescent: steady shape, its flow and glyphs running back from the leading edge.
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
    float glyph = glyphAt(vec2(u * 34.0, ring * 4.0 + uTime * 5.0)) * body * step(0.5, flow) * smoothstep(0.1, 0.6, ring);
    float flicker = 0.85 + 0.15 * sin(uTime * 37.0 + u * 9.0);
    float intensity = (edge * 1.8 + wake * 1.25 + glyph * 1.0) * tip * flicker;
    if (intensity < 0.02) discard;
    vec3 col = mix(uEdge, uMid, clamp(wake * 1.3 + glyph, 0.0, 1.0));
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
    float glyph = glyphAt(vec2(x * 48.0, y * 3.0 + uAge * 3.0)) * step(0.55, n) * exp(-y * 2.0) * smoothstep(0.03, 0.2, since);
    // on the ground the seam cools from white heat to the deep colour, then dies away
    float cool = uGround * smoothstep(0.0, 0.6, uAge);
    float intensity = (core * 1.5 + halo * 0.55 + glyph * 0.9) * taper * fade;
    if (intensity < 0.02) discard;
    vec3 col = mix(uEdge, uMid, clamp(halo + glyph, 0.0, 1.0));
    col = mix(col, uCore, clamp(core * (1.0 - cool), 0.0, 1.0));
    gl_FragColor = vec4(col * intensity, min(1.0, intensity));
  }
`;

function material(frag: string, palette: Palette, uniforms: Record<string, THREE.IUniform>) {
  return tagMat(new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(palette.core) }, uMid: { value: new THREE.Color(palette.mid) },
      uEdge: { value: new THREE.Color(palette.edge) }, tGlyphs: { value: jinAuraGlyphTex }, uShift: { value: 0 },
      ...uniforms
    },
    vertexShader: VERT, fragmentShader: frag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false
  }), CLS.fx);
}

const _at = new THREE.Vector3(), _drift = new THREE.Vector3();

/** Glyph sparks thrown off `n` random points of an arc of `radius` around `origin`. */
function arcSparks(palette: Palette, origin: THREE.Vector3, yaw: number, radius: number, span: number, height: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = yaw + rnd(-span, span), r = radius * rnd(0.82, 1.02);
    _at.set(origin.x + Math.sin(a) * r, origin.y + height + rnd(-0.15, 0.2), origin.z + Math.cos(a) * r);
    _drift.set(Math.sin(a) * 2.4, rnd(0.4, 1.4), Math.cos(a) * 2.4);
    spray(palette.spark, _at, i % 3 ? palette.mid : palette.core, 1, 1.2, rnd(0.07, 0.11),
      { gravity: palette.spark === 'flame' ? -2.2 : -0.3, life: rnd(0.45, 0.8), drag: 0.92, drift: _drift, noFloor: true, color2: palette.edge, jitter: 0.06 });
  }
}

/**
 * The blade of light of a cut: `radius` and half-angle `span` of the move's reach, at blade height.
 * Heavy cuts (eclipse, whirlwind) get a second, higher echo a beat later.
 */
export function shidenSlash(element: ShidenElement, origin: THREE.Vector3, yaw: number, radius: number, span: number, scale: number, heavy: boolean) {
  const palette = SHIDEN_PALETTES[element], full = span >= Math.PI * 0.95;
  const dir = Math.random() < 0.5 ? 1 : -1;
  const layers = heavy ? [[1.05, 0, 1], [1.45, 0.07, 0.82]] : [[1.1, 0, 1]];
  for (const [height, delay, size] of layers) {
    const theta = full ? Math.PI : Math.min(Math.PI, span * 1.08);
    const geo = new THREE.RingGeometry(0.42, 1, full ? 96 : 56, 3, -Math.PI / 2 - theta, theta * 2);
    const mat = material(SLASH_FRAG, palette, {
      uAge: { value: 0 }, uSpan: { value: theta }, uInner: { value: 0.42 }, uDir: { value: dir * (delay ? -1 : 1) }, uFull: { value: full ? 1 : 0 }, uRadius: { value: radius * size }
    });
    const blade = new THREE.Mesh(geo, mat);
    blade.rotation.x = -Math.PI / 2 + rnd(-0.08, 0.08) + (delay ? 0.12 : 0);
    // a plain cut runs on a diagonal; the sweeping ones stay close to level
    const roll = new THREE.Group();
    roll.rotation.z = (full ? rnd(-0.08, 0.08) : heavy ? rnd(0.08, 0.18) : rnd(0.26, 0.42)) * dir;
    roll.add(blade);
    const g = new THREE.Group();
    g.position.set(origin.x, origin.y + height * scale, origin.z);
    g.rotation.y = yaw;
    g.scale.setScalar(radius * size);
    g.add(roll);
    const life = 0.5;
    addVfxProp(markCombatFx(g), [mat], life + delay, p => {
      mat.uniforms.uAge.value = Math.max(0, p.t - delay) / life;
    }, [geo]);
  }
  arcSparks(palette, origin, yaw, radius, full ? Math.PI : span, 1.1 * scale, heavy ? 34 : 20);
}

const WAVE_SPAN = 1.05, WAVE_INNER = 0.42, WAVE_SHIFT = 0.92;
const waveGeo = new THREE.RingGeometry(WAVE_INNER, 1, 48, 3, -Math.PI / 2 - WAVE_SPAN, WAVE_SPAN * 2).translate(0, WAVE_SHIFT, 0);
const waveMats = new Map<ShidenElement, THREE.ShaderMaterial>();

/**
 * A crescent wave mesh, already rotated to lie flat with its edge forward (`rotation.y` turns it to its yaw)
 * and sized so its half-width is `width`. Its material is shared and never freed.
 */
export function shidenWave(element: ShidenElement, width: number) {
  let mat = waveMats.get(element);
  if (!mat) {
    mat = material(WAVE_FRAG, SHIDEN_PALETTES[element], {
      uTime: vfxTime, uSpan: { value: WAVE_SPAN }, uInner: { value: WAVE_INNER }, uShift: { value: WAVE_SHIFT }
    });
    waveMats.set(element, mat);
  }
  const wave = new THREE.Mesh(waveGeo, mat);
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

/** Every frame of a flying wave: glyphs shed from its edge, left drifting behind it. */
export function shidenWaveTrail(element: ShidenElement, wave: THREE.Object3D, velocity: THREE.Vector3, dt: number) {
  const palette = SHIDEN_PALETTES[element], half = wave.scale.x * Math.sin(WAVE_SPAN);
  const fx = Math.sin(wave.rotation.y), fz = Math.cos(wave.rotation.y);
  const n = Math.min(6, Math.ceil(dt * 82));
  for (let i = 0; i < n; i++) {
    const s = rnd(-1, 1) * half, back = (1 - Math.cos(s / half * WAVE_SPAN)) * wave.scale.x;
    _at.set(wave.position.x + fz * s - fx * back, wave.position.y + rnd(-0.05, 0.3), wave.position.z - fx * s - fz * back);
    _drift.copy(velocity).multiplyScalar(-0.08).setY(rnd(0.2, 0.9));
    spray(palette.spark, _at, i % 2 ? palette.mid : palette.core, 1, 0.5, rnd(0.06, 0.1),
      { gravity: palette.spark === 'flame' ? -2 : -0.4, life: rnd(0.35, 0.6), drag: 0.9, drift: _drift, noFloor: true, color2: palette.edge });
  }
}

/** A dash from `origin` along `yaw` for `length` metres in `duration` seconds: an energy streak and a burnt seam. */
export function shidenDash(element: ShidenElement, origin: THREE.Vector3, yaw: number, length: number, duration: number, scale: number) {
  if (length <= 0.5) return;
  const palette = SHIDEN_PALETTES[element];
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
  addVfxProp(markCombatFx(g), parts.map(([, mat]) => mat), life, p => {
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
      { gravity: palette.spark === 'flame' ? -2 : -0.3, life: rnd(0.5, 0.9), drag: 0.92, drift: _drift, noFloor: true, color2: palette.edge });
  }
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
  const count = move.next ? 3 : 5;
  for (let i = 0; i < count; i++) {
    const sword = proto.clone(), a = i * 2*Math.PI/count;
    sword.position.set(Math.sin(a)*move.radius*.58, i%2*.22, Math.cos(a)*move.radius*.58);
    sword.rotation.order = 'YXZ';
    sword.rotation.set(Math.PI/2 + .24, a, 0);
    group.add(sword);
  }
  group.name = 'shiden-blades';
  warning.add(markCombatFx(group));
  const floor = group.position.y;
  attack.animateWarning = t => {
    group.rotation.y = attack.yaw + t * 1.42;
    group.position.y = floor + 1.06 + 2.55 * (1 - t**7);
    const scale = 1.36 * THREE.MathUtils.smoothstep(t, 0, .23);
    for (const sword of group.children) sword.scale.setScalar(scale);
  };
}
