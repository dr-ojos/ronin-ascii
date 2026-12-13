// A blade trail for the colossal bosses: a ribbon swept by the weapon's edge over the last few tenths of a
// second, drawn in world space. Hot and nearly white at the edge that is cutting now, it cools to the boss's
// colour and thins away behind; it brightens on the release and the cut and is gone between blows.
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';

const VERT = /* glsl */ `
attribute vec2 aUv;          // x: age along the history (0 = now, 1 = oldest), y: 0 at the hilt end, 1 at the tip
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uCore, uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float age = vUv.x, along = vUv.y;
  // a crescent: widest and brightest towards the tip, tapering at the hilt and with age
  float edge = smoothstep(0.0, 0.45, along) * (0.55 + 0.45 * smoothstep(0.6, 1.0, along));
  float fade = pow(1.0 - age, 1.7) * smoothstep(0.0, 0.05, age + 0.02);
  vec3 col = mix(uCore, uColor, smoothstep(0.0, 0.35, age));
  float alpha = edge * fade * uOpacity;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * (0.6 + 0.4 * along), alpha);
}`;

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class BladeTrail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos: Float32Array;
  private readonly hist: Float32Array;   // n samples × (hilt xyz, tip xyz), newest first
  private filled = 0;
  private level = 0;

  /** a, b: the hilt and tip ends of the edge in the anchor's local space; n: samples kept (one a frame) */
  constructor(private readonly anchor: THREE.Object3D, owner: THREE.Object3D, private readonly a: THREE.Vector3,
              private readonly b: THREE.Vector3, color: THREE.ColorRepresentation, private readonly n = 22) {
    this.pos = new Float32Array(n * 2 * 3);
    this.hist = new Float32Array(n * 6);
    const uv = new Float32Array(n * 2 * 2), index: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      uv.set([t, 0, t, 1], i * 4);
      if (i < n - 1) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    const c = new THREE.Color(color);
    const mat = tagMat(new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uCore: { value: c.clone().lerp(new THREE.Color(0xffffff), 0.65) }, uColor: { value: c }, uOpacity: { value: 0 } }
    }), CLS.fx);
    this.mesh = markCombatFx(new THREE.Mesh(geo, mat));
    this.mesh.name = 'boss-blade-trail';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 3;
    // it lives under the boss (so it goes when the boss goes), but its vertices are already in world space:
    // the vertex shader skips the model matrix
    owner.add(this.mesh);
  }

  /** call after the pose is final; on: 0..1, how strongly the weapon is cutting now */
  update(dt: number, on: number) {
    // rises fast on the release, lingers a moment after the cut
    this.level += (on - this.level) * Math.min(1, dt * (on > this.level ? 22 : 6));
    const visible = this.level > 0.01;
    this.mesh.visible = visible;
    this.anchor.updateWorldMatrix(true, false);
    _a.copy(this.a).applyMatrix4(this.anchor.matrixWorld);
    _b.copy(this.b).applyMatrix4(this.anchor.matrixWorld);
    // shift the history and put the newest sample first
    this.hist.copyWithin(6, 0, (this.n - 1) * 6);
    this.hist.set([_a.x, _a.y, _a.z, _b.x, _b.y, _b.z], 0);
    if (!visible) { this.filled = 1; return; }
    this.filled = Math.min(this.n, this.filled + 1);
    // samples not yet recorded collapse onto the oldest one, so a fresh trail grows out of the blade
    for (let i = 0; i < this.n; i++) {
      const j = Math.min(i, this.filled - 1) * 6;
      this.pos.set(this.hist.subarray(j, j + 6), i * 6);
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    this.mesh.material.uniforms.uOpacity.value = 0.85 * this.level;
  }
}

// ---------------------------------------------------------------------------- glyph halos
// The regalia that float behind a titan's head (the eclipse's black sun, the war drums, the flame mandorla,
// the ice fan, the void's shards) are not solid: they are a cloud of ASCII characters sampled over the shape,
// semi-transparent, each one flickering, changing letter and drifting outwards as it fades, so the shape
// reads as a living sigil of light.

const GLYPHS = '#*+=%@&$o0x:;-~^';
let atlas: THREE.CanvasTexture | null = null;
function glyphAtlas() {
  if (atlas) return atlas;
  const cell = 64, c = document.createElement('canvas');
  c.width = cell * 8; c.height = cell * 2;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `bold ${cell * 0.86}px "Courier New", ui-monospace, monospace`;
  for (let i = 0; i < 16; i++) x.fillText(GLYPHS[i], (i % 8 + 0.5) * cell, (Math.floor(i / 8) + 0.54) * cell);
  atlas = new THREE.CanvasTexture(c);
  atlas.flipY = false;                       // rows top-down, as gl_PointCoord
  atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  return atlas;
}

const HALO_VERT = /* glsl */ `
attribute vec3 aDir;     // outward drift direction (local)
attribute vec4 aSeed;    // x: size factor, y: phase, z: glyph, w: speed
attribute vec3 aCol;
uniform float uTime, uPix, uSize, uDrift, uJit;
varying vec3 vCol;
varying float vA, vGlyph;
void main() {
  float s = aSeed.y * 6.2832;
  // two kinds of glyph: most stay on the outline and breathe there (the shape reads), a third break off as sparks
  float spark = step(0.66, aSeed.w);
  float life = fract(uTime * (0.16 + 0.22 * aSeed.w) + aSeed.y);
  vec3 p = position + aDir * (life * uDrift * spark)
    + uJit * vec3(sin(uTime * 1.7 + s * 3.0), sin(uTime * 1.3 + s * 5.0), cos(uTime * 1.1 + s * 7.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float sc = length(modelMatrix[1].xyz);
  gl_PointSize = uSize * aSeed.x * sc * uPix / max(0.05, -mv.z) * (1.0 - 0.35 * life * spark);
  // sparks are born bright on the shape and fade as they drift off; the outline glyphs only flicker
  float fadeLife = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.45, 1.0, life));
  float flick = 0.55 + 0.45 * sin(uTime * (3.0 + 6.0 * aSeed.w) + s * 11.0);
  vA = mix(0.5 + 0.5 * flick, fadeLife * flick, spark);
  vGlyph = mod(floor(aSeed.z * 16.0 + uTime * (1.5 + 3.5 * aSeed.w)), 16.0);
  vCol = aCol;
}`;

const HALO_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uOpacity;
varying vec3 vCol;
varying float vA, vGlyph;
void main() {
  vec2 cell = vec2(mod(vGlyph, 8.0), floor(vGlyph / 8.0));
  float a = texture2D(uAtlas, (cell + gl_PointCoord) / vec2(8.0, 2.0)).a;
  float alpha = a * vA * uOpacity;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(vCol, alpha);
}`;

const haloMats = new Map<string, THREE.ShaderMaterial>();
const _buf2 = new THREE.Vector2();
function haloMaterial(size: number, drift: number) {
  const key = size + ':' + drift;
  let mat = haloMats.get(key);
  if (mat) return mat;
  const m = tagMat(new THREE.ShaderMaterial({
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uPix: { value: 500 }, uSize: { value: size }, uDrift: { value: drift }, uJit: { value: drift * 0.15 },
      uOpacity: { value: 0.78 }, uAtlas: { value: glyphAtlas() }
    }
  }), CLS.fx);
  haloMats.set(key, m);
  return m;
}

/** give the glyph halos under `root` their clock and screen scale (a clone of the costume loses its callbacks) */
export function wakeHalos(root: THREE.Object3D) {
  root.traverse(o => {
    if (o.name !== 'boss-glyph-halo') return;
    const m = (o as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>).material;
    o.onBeforeRender = (renderer, _s, camera) => {
      renderer.getDrawingBufferSize(_buf2);
      m.uniforms.uPix.value = _buf2.y * 0.5 * camera.projectionMatrix.elements[5];
      m.uniforms.uTime.value = performance.now() / 1000;
    };
  });
}

export interface HaloOptions {
  /** the boss's light: the glyphs take the colour of the piece they came from, washed towards it */ glow: number;
  /** glyph size, in the costume's local units */ size: number;
  /** how far a glyph drifts outwards over its life (local units) */ drift: number;
  /** glyphs per unit of surface area (local units²), clamped to [min, max] */ density?: number;
}

/** a cloud of glyphs over these surfaces (geometries already in the costume's local space, each with its colour) */
export function glyphHalo(parts: { geometry: THREE.BufferGeometry; color: THREE.Color }[], o: HaloOptions) {
  // triangle soup with the area of each, to sample the surface evenly
  const tri: number[] = [], cum: number[] = [], cols: THREE.Color[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), centre = new THREE.Vector3();
  let total = 0;
  for (const { geometry, color } of parts) {
    const pos = geometry.attributes.position;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
      if (area <= 0) continue;
      tri.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      total += area; cum.push(total); cols.push(color);
      centre.addScaledVector(a.clone().add(b).add(c), area / 3);
    }
  }
  centre.divideScalar(Math.max(total, 1e-6));
  const n = Math.round(THREE.MathUtils.clamp(total * (o.density ?? 2600), 300, 2000));
  // a fixed seed: every boss of a kind wears the same sigil
  let seed = 1234567;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const glow = new THREE.Color(o.glow);
  const P = new Float32Array(n * 3), D = new Float32Array(n * 3), S = new Float32Array(n * 4), C = new Float32Array(n * 3);
  const p = new THREE.Vector3(), d = new THREE.Vector3(), col = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const r = rnd() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    let u = rnd(), v = rnd();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const t = lo * 9;
    p.set(tri[t], tri[t + 1], tri[t + 2]);
    p.addScaledVector(b.set(tri[t + 3] - tri[t], tri[t + 4] - tri[t + 1], tri[t + 5] - tri[t + 2]), u);
    p.addScaledVector(c.set(tri[t + 6] - tri[t], tri[t + 7] - tri[t + 1], tri[t + 8] - tri[t + 2]), v);
    p.toArray(P, k * 3);
    d.copy(p).sub(centre); d.z *= 0.3;
    if (d.lengthSq() < 1e-8) d.set(0, 1, 0);
    d.normalize().add(a.set(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).multiplyScalar(0.5)).normalize();
    d.toArray(D, k * 3);
    S.set([0.7 + rnd() * 0.6, rnd(), rnd(), rnd()], k * 4);
    // the piece's own hue, washed towards the boss's light and lifted so even black iron reads as glyphs
    col.copy(cols[lo]).lerp(glow, 0.62);
    const lum = col.r * 0.3 + col.g * 0.59 + col.b * 0.11;
    if (lum < 0.45) col.multiplyScalar(0.45 / Math.max(lum, 0.02));
    col.toArray(C, k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('aDir', new THREE.BufferAttribute(D, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(S, 4));
  geo.setAttribute('aCol', new THREE.BufferAttribute(C, 3));
  const pts = new THREE.Points(geo, haloMaterial(o.size, o.drift));
  pts.name = 'boss-glyph-halo';
  pts.frustumCulled = false;
  pts.castShadow = pts.receiveShadow = false;
  pts.renderOrder = 2;
  return markCombatFx(pts);
}
