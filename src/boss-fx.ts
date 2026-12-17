// Weapon trails and the floating regalia of the oni.
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';

// The first quad is a camera-facing glint. The rest is the moving edge,
// sampled in world space so a lunge leaves its tail behind.
const VERT = /* glsl */ `
attribute vec3 film;
uniform vec3 uThrust;
varying vec3 v;
void main() {
  v = film;
  vec4 p = viewMatrix * vec4(position, 1.);
  if (v.z > .5) p.xy += v.xy * .39 * length(modelMatrix[0].xyz);
  // A thrust travels along the shaft. Open its ribbon across the projected
  // axis so the edge cannot collapse into a line when seen from the side.
  if (v.z < 0.) {
    vec2 axis = (viewMatrix * vec4(uThrust,0.)).xy;
    p.xy += vec2(-axis.y,axis.x) / max(.01,length(axis))
          * (v.y-.5) * .18 * (-v.z) * length(modelMatrix[0].xyz);
  }
  gl_Position = projectionMatrix * p;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGlint;
varying vec3 v;
void main() {
  vec3 light;
  if (v.z > .5) {
    float d = length(v.xy);
    float star = exp(-56.*abs(v.x*v.y)) * (1.-smoothstep(.12, .94, d));
    light = uGlint * (uColor*(.78*star + .85*exp(-5.*d)) + vec3(exp(-48.*d*d)));
  } else {
    float age = v.x, r = v.y;
    float fade = 1.-smoothstep(.06, 1., age);
    if (v.z < 0.) r = .935 - abs(r-.5);
    float rim = abs(r-.935);
    float lip = 1.-smoothstep(0., clamp(fwidth(r), .044, .115), rim);
    float veil = smoothstep(.08 + .52*age, .92, r);
    float strand = exp(-62.*abs(r-.68-.13*age)) * fade;
    light = fade * (uColor*(.29*veil + .43*exp(-12.*rim) + .32*strand)
          + mix(uColor, vec3(1.), .69)*lip);
  }
  gl_FragColor = vec4(light, 1.);
}`;

const life = .21, samples = 36, subdivisions = 4;
const corners = [[-1,-1],[1,-1],[-1,1],[1,1]];
const tip = new THREE.Vector3(), base = new THREE.Vector3();
const spline = new THREE.CatmullRomCurve3();

export class BladeTrail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly roots: THREE.Vector3[] = [];
  private readonly tips: THREE.Vector3[] = [];
  private readonly ages = new Float32Array(samples);
  private readonly pool = Array.from({ length: samples }, () => [new THREE.Vector3(), new THREE.Vector3()]);
  private cursor = 0;
  private cutting = false;

  constructor(private readonly anchor: THREE.Object3D, private readonly owner: THREE.Object3D, private readonly a: THREE.Vector3,
              private readonly b: THREE.Vector3, color: THREE.ColorRepresentation) {
    const count = 4 + 2 * ((samples - 1) * subdivisions + 1);
    const geo = new THREE.BufferGeometry(), index = [0,1,2,2,1,3];
    for (let k = 4; k < count-2; k += 2) index.push(k,k+1,k+2,k+1,k+3,k+2);
    for (const name of ['position', 'film']) {
      geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count*3), 3).setUsage(THREE.DynamicDrawUsage));
    }
    geo.setIndex(index);
    const mat = tagMat(new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      forceSinglePass: true, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uGlint: { value: 0 }, uThrust: { value: new THREE.Vector3() } }
    }), CLS.fx);
    this.mesh = markCombatFx(new THREE.Mesh(geo, mat));
    this.mesh.name = 'boss-blade-trail';
    this.mesh.visible = this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    owner.add(this.mesh);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  update(dt: number, glint: number, cut: boolean, interrupted: boolean, thrust = false) {
    if (dt <= 0) return;
    const { tips, roots, ages, mesh } = this;
    if (interrupted || dt >= life || (cut && !this.cutting)) tips.length = roots.length = 0;
    this.cutting = cut;
    if (!cut && !tips.length && !glint) { mesh.visible = false; return; }
    for (let i=0; i<tips.length; i++) ages[i] += dt;
    while (tips.length && ages[tips.length-1] >= life) { tips.pop(); roots.pop(); }

    // Only record the forward stroke. The return to guard cannot paint a second cut.
    const { position, film } = mesh.geometry.attributes;
    if (glint || cut) {
      this.anchor.updateWorldMatrix(true, false);
      tip.copy(this.b).applyMatrix4(this.anchor.matrixWorld);
      if (cut) {
        if (tips.length && tip.distanceToSquared(tips[0]) > 25 * this.owner.scale.x ** 2) tips.length = roots.length = 0;
        const i = Math.min(tips.length, samples-1);
        const [root, end] = this.pool[this.cursor];
        this.cursor = (this.cursor+1) % samples;
        if (tips.length === samples) { roots.pop(); tips.pop(); }
        roots.unshift(root.copy(this.a).applyMatrix4(this.anchor.matrixWorld));
        tips.unshift(end.copy(tip));
        if (thrust) mesh.material.uniforms.uThrust.value.subVectors(end, root);
        ages.copyWithin(1,0,i);
        ages[0] = 0;
      }
      for (let k=0; k<4; k++) {
        position.setXYZ(k,tip.x,tip.y,tip.z);
        film.setXYZ(k,corners[k][0],corners[k][1],1);
      }
    }
    mesh.material.uniforms.uGlint.value = glint;
    const segments = Math.max(0, tips.length-1) * subdivisions;
    mesh.visible = segments > 0 || glint > 0;
    if (!mesh.visible) return;
    const tailSpan = segments ? Math.min(.055, ages[tips.length-1] - ages[0]) : 0;
    for (let i=0; segments && i<=segments; i++) {
      const j = Math.min(Math.floor(i/subdivisions), tips.length-2);
      const age = THREE.MathUtils.lerp(ages[j],ages[j+1],i/subdivisions-j) / life;
      spline.points = roots; spline.getPoint(i/segments,base);
      spline.points = tips; spline.getPoint(i/segments,tip);
      // Narrow the oldest end to a point, even on the first two samples.
      const taper = THREE.MathUtils.smoothstep(ages[tips.length-1] - age*life, 0, tailSpan);
      if (thrust) base.copy(tip);
      else base.lerp(tip, 1-taper);
      const k = 4+i*2;
      position.setXYZ(k,base.x,base.y,base.z);
      position.setXYZ(k+1,tip.x,tip.y,tip.z);
      const width = thrust ? -Math.max(.001, taper * (1-age)) : 0;
      film.setXYZ(k,age,0,width);
      film.setXYZ(k+1,age,1,width);
    }
    mesh.geometry.setDrawRange(0,6*(1+segments));
    position.needsUpdate = film.needsUpdate = true;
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
