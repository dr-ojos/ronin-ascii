// The stage of a calamity world event: a pillar of living light that climbs into a swirling sky crown,
// a hand-inked ritual seal that burns itself into the ground (and hugs the terrain), aurora curtains on
// its rims, orbiting ofuda talismans and stone shards, and a steady stream of motes, embers and haze.
// Everything is drawn by shaders and canvas textures generated once per event; tagged CLS.fx for ASCII.
import * as THREE from 'three';
import { scene } from './renderer';
import { CLS, tagMat } from './materials';
import { addLight, removeLights, type LightAnchor } from './lights';
import { surfaceY } from './structures';
import { spray } from './particles';
import { anamorphicFlareTex, makeTalismanTex, softGlowTex } from './vfx-art';
import { quality } from './quality';
import { rnd } from './utils';

const BEAM_H = 120;
const SEAL_R = 10.2;       // outer radius of the ritual seal (m)
const SEAL_INNER = 0.56;   // inner seal radius as a fraction of SEAL_R
const CROWN_Y = 92;

// ------------------------------------------------------------ shared GLSL
const NOISE3 = /* glsl */`
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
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
`;

const VERT_VOLUME = /* glsl */`
varying vec3 vP;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vP = position;
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const VERT_UV = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Additive layers go through tagMat's keepAlpha (src·srcAlpha + dst, alpha untouched), so they write
 *  premultiplied light with alpha 1 rather than being scaled by their alpha a second time. */
function fxShader(uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, additive = true) {
  return tagMat(new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false,
  }), CLS.fx);
}

// ------------------------------------------------------------ the ritual seal (canvas, per event kanji)
const RUNES = '天地玄黄宇宙洪荒日月盈昃辰宿列張寒來暑往秋収冬蔵閏餘成歳律呂調陽雲騰致雨露結為霜';
const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

function canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D, c: number, R: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(255,255,255,0.85)';
  ctx.lineCap = 'round';
  draw(ctx, size / 2, size / 2 - 6);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function ring(ctx: CanvasRenderingContext2D, c: number, r: number, w: number, blur = 6) {
  ctx.shadowBlur = blur;
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.stroke();
}

function polygon(ctx: CanvasRenderingContext2D, c: number, r: number, n: number, rot: number, w: number) {
  ctx.lineWidth = w;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.stroke();
}

/** The outer seal band: heavy rims, a scale of ticks, a ring of brushed runes and broken arcs. */
function makeOuterSeal(seed: number) {
  return canvasTex(1024, (ctx, c, R) => {
    ring(ctx, c, R * 0.985, 9, 14);
    ring(ctx, c, R * 0.952, 2.5);
    // tick scale, every sixth one longer
    ctx.shadowBlur = 3;
    for (let i = 0; i < 144; i++) {
      const a = (i / 144) * Math.PI * 2, long = i % 6 === 0;
      const r0 = R * (long ? 0.885 : 0.905), r1 = R * 0.945;
      ctx.lineWidth = long ? 3 : 1.4;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      ctx.stroke();
    }
    ring(ctx, c, R * 0.875, 2);
    ring(ctx, c, R * 0.735, 3.5, 10);
    // runes written around the band, each turned to face the centre
    ctx.shadowBlur = 8;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(R * 0.088)}px ${SERIF}`;
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ch = RUNES[(i * 7 + seed) % RUNES.length];
      ctx.save();
      ctx.translate(c + Math.cos(a) * R * 0.805, c + Math.sin(a) * R * 0.805);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    // a dotted rosary and four broken arcs inside the band
    ctx.shadowBlur = 4;
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(c + Math.cos(a) * R * 0.7, c + Math.sin(a) * R * 0.7, i % 8 === 0 ? 4.5 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 5;
    ctx.shadowBlur = 10;
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI * 2 + 0.16;
      ctx.beginPath(); ctx.arc(c, c, R * 0.655, a0, a0 + Math.PI / 2 - 0.32); ctx.stroke();
      // small sigil circles where the arcs break
      const ab = a0 - 0.16;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(c + Math.cos(ab) * R * 0.655, c + Math.sin(ab) * R * 0.655, R * 0.035, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 5;
    }
  });
}

/** The inner seal: a double square star, a hexagram, spokes, and the event's kanji brushed in the heart. */
function makeInnerSeal(kanji: string) {
  return canvasTex(1024, (ctx, c, R) => {
    ring(ctx, c, R * 0.985, 6, 12);
    ring(ctx, c, R * 0.93, 2);
    ctx.shadowBlur = 9;
    polygon(ctx, c, R * 0.93, 4, 0, 4);
    polygon(ctx, c, R * 0.93, 4, Math.PI / 4, 4);
    ctx.shadowBlur = 5;
    polygon(ctx, c, R * 0.66, 3, -Math.PI / 2, 2.5);
    polygon(ctx, c, R * 0.66, 3, Math.PI / 2, 2.5);
    ring(ctx, c, R * 0.66, 3, 8);
    // little sigils at the star's eight points
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = c + Math.cos(a) * R * 0.93, y = c + Math.sin(a) * R * 0.93;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, R * 0.05, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, R * 0.018, 0, Math.PI * 2); ctx.fill();
    }
    // spokes between the hexagram and the heart
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * R * 0.4, c + Math.sin(a) * R * 0.4);
      ctx.lineTo(c + Math.cos(a) * R * (i % 2 ? 0.5 : 0.58), c + Math.sin(a) * R * (i % 2 ? 0.5 : 0.58));
      ctx.stroke();
    }
    ring(ctx, c, R * 0.38, 4.5, 12);
    ring(ctx, c, R * 0.345, 1.5);
    ctx.shadowBlur = 22;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(R * 0.44)}px ${SERIF}`;
    ctx.fillText(kanji, c, c + R * 0.02);
  });
}

// ------------------------------------------------------------ materials
function beamCoreMat(color: THREE.Color) {
  return fxShader({
    uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: color }, uH: { value: BEAM_H },
  }, VERT_VOLUME, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity, uH;
    uniform vec3 uColor;
    varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main() {
      float ndv = abs(dot(normalize(vN), normalize(vV)));
      float h = vP.y / uH;
      float core = pow(ndv, 14.0);           // a razor-thin white-hot filament
      float body = pow(ndv, 2.2);
      vec3 q = vec3(vP.x * 1.4, vP.y * 0.07 - uTime * 2.2, vP.z * 1.4);
      float flow = fbm3(q);
      // long fibres of light, so the column reads as streaming energy instead of a solid tube
      float fil = smoothstep(0.35, 0.75, fbm3(vec3(vP.x * 4.5, vP.y * 0.018 - uTime * 0.9, vP.z * 4.5)));
      // energy packets racing up the column
      float packets = pow(0.5 + 0.5 * sin(vP.y * 0.21 - uTime * 7.5 + flow * 2.0), 10.0);
      float vfade = smoothstep(0.0, 0.015, h) * (1.0 - smoothstep(0.4, 1.0, h));
      float base = 1.0 + 1.3 * exp(-vP.y * 0.3);
      float hot = clamp(core * 0.9 + packets * fil * 0.5, 0.0, 1.0);
      vec3 col = mix(uColor * 1.15, vec3(1.0, 0.97, 0.93), hot) * (1.0 + packets * 0.5);
      float a = (body * (0.18 + 0.42 * flow) * (0.4 + 0.9 * fil) + core * 0.6 + packets * body * fil * 0.4) * vfade * base * uOpacity;
      a = clamp(a, 0.0, 1.0);
      gl_FragColor = vec4(col * a, 1.0);
    }
  `);
}

function beamShellMat(color: THREE.Color) {
  return fxShader({
    uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: color }, uH: { value: BEAM_H },
  }, VERT_VOLUME, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity, uH;
    uniform vec3 uColor;
    varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main() {
      float ndv = abs(dot(normalize(vN), normalize(vV)));
      float h = vP.y / uH;
      // the haze twists as it climbs
      float tw = vP.y * 0.035 + uTime * 0.35;
      float cs = cos(tw), sn = sin(tw);
      vec2 xz = mat2(cs, -sn, sn, cs) * vP.xz;
      float n = fbm3(vec3(xz.x * 0.42, vP.y * 0.045 - uTime * 0.7, xz.y * 0.42));
      float wisps = smoothstep(0.3, 0.82, n);
      float rays = pow(fbm3(vec3(xz.x * 1.6, vP.y * 0.008 - uTime * 0.12, xz.y * 1.6)), 2.0);
      float body = pow(ndv, 1.8);
      float vfade = smoothstep(0.0, 0.03, h) * (1.0 - smoothstep(0.35, 0.95, h));
      float a = body * (0.12 + 0.7 * wisps + 0.5 * rays) * vfade * uOpacity * 0.55;
      vec3 col = mix(uColor, vec3(1.0), wisps * 0.25) * 1.2;
      gl_FragColor = vec4(col * a, 1.0);
    }
  `);
}

function ribbonMat(color: THREE.Color) {
  return fxShader({
    uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: color }, uSeed: { value: 0 },
  }, VERT_UV, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity, uSeed;
    uniform vec3 uColor;
    varying vec2 vUv;
    void main() {
      float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
      float soft = pow(across, 1.6);
      float spine = pow(across, 9.0);
      float run = vUv.x * 9.0 - uTime * 1.6 + uSeed;
      float dash = smoothstep(0.48, 0.88, fbm3(vec3(run, uSeed, vUv.y * 2.0)));
      float ends = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.55, 1.0, vUv.x));
      float a = (soft * 0.06 + dash * soft * 0.75 + spine * dash * 0.7) * ends * uOpacity;
      vec3 col = mix(uColor * 1.3, vec3(1.0), spine * dash);
      gl_FragColor = vec4(col * a, 1.0);
    }
  `);
}

function crownMat(color: THREE.Color) {
  return fxShader({
    uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: color },
  }, VERT_UV, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity;
    uniform vec3 uColor;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float sw = ang + (1.0 - r) * 3.2 - uTime * 0.25;
      vec3 q = vec3(cos(sw) * r * 3.0, sin(sw) * r * 3.0, r * 2.0 - uTime * 0.15);
      float cloud = fbm3(q);
      float arms = pow(0.5 + 0.5 * sin(sw * 4.0 + cloud * 5.0), 3.0);
      float eye = exp(-r * r * 22.0);
      float rim = smoothstep(1.0, 0.55, r);
      float body = smoothstep(0.3, 0.85, cloud) * (0.4 + 0.6 * arms) * rim;
      float a = clamp((body * 0.55 + eye * 1.1) * uOpacity, 0.0, 1.0);
      vec3 col = mix(uColor, vec3(1.0), eye * 0.8 + arms * body * 0.2) * 1.3;
      gl_FragColor = vec4(col * a, 1.0);
    }
  `);
}

function curtainMat(color: THREE.Color, height: number, strength: number) {
  return fxShader({
    uTime: { value: 0 }, uOpacity: { value: strength }, uColor: { value: color }, uHt: { value: height },
  }, VERT_VOLUME, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity, uHt;
    uniform vec3 uColor;
    varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main() {
      float h = clamp(vP.y / uHt + 0.5, 0.0, 1.0);
      float ang = atan(vP.z, vP.x);
      vec3 q = vec3(cos(ang) * 6.0, sin(ang) * 6.0, h * 1.6 - uTime * 0.9);
      float n = fbm3(q);
      // vertical aurora streaks rising off the seal rim
      float streaks = pow(fbm3(vec3(cos(ang) * 22.0, sin(ang) * 22.0, uTime * 0.3)), 1.5);
      float top = 1.0 - smoothstep(0.05, 0.4 + 0.6 * n * streaks * 1.6, h);
      float base = smoothstep(0.0, 0.06, h);
      float ndv = abs(dot(normalize(vN), normalize(vV)));
      float grazing = 0.55 + 0.45 * (1.0 - ndv);
      float a = clamp(top * base * (0.35 + 1.1 * streaks) * grazing * uOpacity, 0.0, 1.0);
      vec3 col = mix(uColor, vec3(1.0), pow(1.0 - h, 6.0) * 0.6) * 1.25;
      gl_FragColor = vec4(col * a, 1.0);
    }
  `);
}

function sealMat(color: THREE.Color, outer: THREE.Texture, inner: THREE.Texture) {
  return fxShader({
    uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: color },
    uOuter: { value: outer }, uInner: { value: inner },
    uSpinA: { value: 0 }, uSpinB: { value: 0 }, uReveal: { value: 0 }, uInnerR: { value: SEAL_INNER },
  }, VERT_UV, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity, uSpinA, uSpinB, uReveal, uInnerR;
    uniform vec3 uColor;
    uniform sampler2D uOuter, uInner;
    varying vec2 vUv;
    vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float ink = texture2D(uOuter, rot(p, uSpinA) * 0.5 + 0.5).a;
      vec2 pi = rot(p, uSpinB) / uInnerR;
      if (length(pi) < 1.0) ink = max(ink, texture2D(uInner, pi * 0.5 + 0.5).a);
      // energy that crawls along the inked lines
      float flow = fbm3(vec3(cos(ang) * 3.0 + uTime * 0.2, sin(ang) * 3.0, r * 7.0 - uTime * 1.3));
      // a pulse of power that rolls outward from the heart
      float w = fract(uTime * 0.26);
      float wave = exp(-pow((r - w * 1.15) * 10.0, 2.0)) * (1.0 - w);
      // the seal burns itself in with a sweeping, white-hot leading edge
      float sweep = fract(ang / 6.2831853 + 0.25);
      float shown = 1.0 - smoothstep(uReveal - 0.03, uReveal, sweep);
      float edge = exp(-pow((sweep - uReveal) * 45.0, 2.0)) * step(uReveal, 0.999);
      float heart = exp(-r * r * 30.0);
      float lit = ink * (0.5 + 0.75 * flow + 1.6 * wave) * shown + ink * edge * 2.2;
      float a = clamp((lit + heart * 0.35) * uOpacity, 0.0, 1.0);
      vec3 col = mix(uColor * 1.25, vec3(1.0), clamp(ink * flow * 0.5 + wave * 0.7 + edge, 0.0, 1.0));
      gl_FragColor = vec4(col * a, 1.0);
    }
  `);
}

function groundGlowMat(color: THREE.Color) {
  return fxShader({ uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: color } }, VERT_UV, /* glsl */`
    ${NOISE3}
    uniform float uTime, uOpacity;
    uniform vec3 uColor;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float n = fbm3(vec3(p * 2.5, uTime * 0.25));
      float g = exp(-r * r * 3.2) * (0.6 + 0.6 * n) + exp(-pow((r - 0.62) * 9.0, 2.0)) * 0.35;
      float a = clamp(g * 0.42 * uOpacity * (0.85 + 0.15 * sin(uTime * 2.3)), 0.0, 1.0);
      gl_FragColor = vec4(uColor * a, 1.0);
    }
  `);
}

/** Dark, ash-scorched earth under the seal so the light has something to burn against. */
function scorchMat() {
  return fxShader({ uOpacity: { value: 0 } }, VERT_UV, /* glsl */`
    ${NOISE3}
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float n = fbm3(vec3(p * 3.0, 1.7));
      float a = (1.0 - smoothstep(0.55, 1.0, r + (n - 0.5) * 0.35)) * (0.55 + 0.3 * n) * uOpacity;
      gl_FragColor = vec4(vec3(0.02, 0.015, 0.02), clamp(a, 0.0, 0.85));
    }
  `, false);
}

// ------------------------------------------------------------ geometry helpers
/** A disc that drapes over the terrain around (cx, cz) instead of floating flat above slopes. */
function drapedDisc(radius: number, seg: number, cx: number, cz: number, baseY: number, lift: number) {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, surfaceY(cx + x, cz + z) - baseY + lift);
  }
  pos.needsUpdate = true;
  g.computeBoundingSphere();
  return g;
}

/** A vertical ribbon wound around the beam: uv.x runs along the helix, uv.y across its width. */
function helixRibbon(turns: number, height: number, r0: number, r1: number, w0: number, w1: number, phase: number) {
  const N = 220;
  const pos = new Float32Array((N + 1) * 2 * 3), uv = new Float32Array((N + 1) * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = phase + t * turns * Math.PI * 2;
    // an uneven wobble keeps the helix from reading as a clean, machined spring
    const wob = 1 + 0.16 * Math.sin(t * 17 + phase * 3) + 0.09 * Math.sin(t * 41 + phase * 7);
    const r = THREE.MathUtils.lerp(r0, r1, t) * wob, w = THREE.MathUtils.lerp(w0, w1, t) * (0.7 + 0.5 * wob - 0.2), y = t * height;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.set([x, y - w / 2, z, x, y + w / 2, z], i * 6);
    uv.set([t, 0, t, 1], i * 4);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function shardGeo(size: number) {
  const g = new THREE.IcosahedronGeometry(size, 1).toNonIndexed();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const jit = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let j = jit.get(k);
    if (!j) { const r = rnd(0.72, 1.18); j = new THREE.Vector3(r * rnd(0.9, 1.1), r * rnd(1.1, 1.6), r * rnd(0.9, 1.1)); jit.set(k, j); }
    pos.setXYZ(i, pos.getX(i) * j.x, pos.getY(i) * j.y, pos.getZ(i) * j.z);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ the arena
interface Orbiter { obj: THREE.Object3D; r: number; a: number; speed: number; y: number; bob: number; phase: number; spin: THREE.Vector3 }

export interface CalamityArena {
  group: THREE.Group;
  light: LightAnchor;
  /** `dist`: player distance to the boss; `engaged`: the titan has been revealed / is fighting */
  update(dt: number, dist: number, engaged: boolean): void;
  dispose(): void;
}

export function buildCalamityArena(x: number, z: number, colorHex: number, kanji: string): CalamityArena {
  const baseY = surfaceY(x, z);
  const group = new THREE.Group();
  group.position.set(x, baseY, z);
  const color = new THREE.Color(colorHex);
  const hot = color.clone().lerp(new THREE.Color(0xffffff), 0.45);
  const seed = Math.floor(Math.random() * 1000);
  const timed: THREE.ShaderMaterial[] = [];
  const own = <T extends THREE.ShaderMaterial>(m: T) => { timed.push(m); return m; };

  // ---- the pillar of light: hot core, twisting haze, and helical ribbons of power
  const coreGeo = new THREE.CylinderGeometry(0.42, 0.95, BEAM_H, 28, 48, true);
  coreGeo.translate(0, BEAM_H / 2, 0);
  const coreMat = own(beamCoreMat(color.clone().lerp(new THREE.Color(0xffffff), 0.18)));
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.frustumCulled = false;
  group.add(core);

  const shellGeo = new THREE.CylinderGeometry(5.2, 2.6, BEAM_H, 40, 40, true);
  shellGeo.translate(0, BEAM_H / 2, 0);
  const shellMat = own(beamShellMat(color));
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.frustumCulled = false;
  group.add(shell);

  const ribbons = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = own(ribbonMat(i === 1 ? hot : color));
    m.uniforms.uSeed.value = i * 3.7;
    const rib = new THREE.Mesh(helixRibbon(3.2 + i * 0.6, 34 + i * 8, 3.6 - i * 0.3, 0.9, 0.85, 0.12, (i / 3) * Math.PI * 2), m);
    ribbons.add(rib);
  }
  group.add(ribbons);

  // where the beam meets the sky it spreads into a slow vortex of lit cloud
  const crownMatA = own(crownMat(color));
  const crown = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), crownMatA);
  crown.rotation.x = -Math.PI / 2;
  crown.position.y = CROWN_Y;
  crown.frustumCulled = false;
  group.add(crown);

  // base flare: a soft bloom and a horizontal anamorphic streak where the light leaves the ground
  const bloomMat = tagMat(new THREE.SpriteMaterial({ map: softGlowTex, color: hot, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), CLS.fx);
  const bloom = new THREE.Sprite(bloomMat);
  bloom.position.y = 1.4; bloom.scale.set(9, 9, 1);
  const flareMat = tagMat(new THREE.SpriteMaterial({ map: anamorphicFlareTex, color: hot, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), CLS.fx);
  const flare = new THREE.Sprite(flareMat);
  flare.position.y = 1.2; flare.scale.set(26, 6, 1);
  group.add(bloom, flare);

  // ---- the ritual seal, draped over the ground
  const outerTex = makeOuterSeal(seed), innerTex = makeInnerSeal(kanji);
  const scorch = new THREE.Mesh(drapedDisc(SEAL_R * 1.3, 40, x, z, baseY, 0.08), scorchMat());
  scorch.renderOrder = 1;
  const glowMat = own(groundGlowMat(color));
  const glow = new THREE.Mesh(drapedDisc(SEAL_R * 1.6, 40, x, z, baseY, 0.11), glowMat);
  glow.renderOrder = 2;
  const sealM = own(sealMat(color, outerTex, innerTex));
  const seal = new THREE.Mesh(drapedDisc(SEAL_R, 72, x, z, baseY, 0.16), sealM);
  seal.renderOrder = 3;
  group.add(scorch, glow, seal);

  // aurora curtains rising from both rims of the seal
  const outerCurtainMat = own(curtainMat(color, 3.6, 0.85));
  const outerCurtain = new THREE.Mesh(new THREE.CylinderGeometry(SEAL_R * 0.97, SEAL_R * 0.99, 3.6, 120, 6, true), outerCurtainMat);
  outerCurtain.position.y = 1.6;
  const innerCurtainMat = own(curtainMat(hot, 1.8, 0.5));
  const innerCurtain = new THREE.Mesh(new THREE.CylinderGeometry(SEAL_R * SEAL_INNER * 0.98, SEAL_R * SEAL_INNER, 1.8, 80, 4, true), innerCurtainMat);
  innerCurtain.position.y = 0.75;
  group.add(outerCurtain, innerCurtain);

  // ---- things the calamity holds aloft: ofuda talismans and torn-up stone
  const orbiters: Orbiter[] = [];
  const talTex = makeTalismanTex(kanji);
  const talMat = tagMat(new THREE.MeshBasicMaterial({
    map: talTex, color: new THREE.Color(0xffffff).lerp(color, 0.4), transparent: true, opacity: 0.95,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  }), CLS.fx);
  const talGeo = new THREE.PlaneGeometry(0.62, 1.24);
  const nTal = 10;
  for (let i = 0; i < nTal; i++) {
    const m = new THREE.Mesh(talGeo, talMat);
    orbiters.push({ obj: m, r: rnd(7.0, 8.2), a: (i / nTal) * Math.PI * 2, speed: 0.32, y: rnd(2.0, 4.2), bob: rnd(0.25, 0.5), phase: rnd(0, 6.28), spin: new THREE.Vector3(rnd(0.6, 1.4), 0, rnd(0.8, 1.8)) });
    group.add(m);
  }
  const rockMat = tagMat(new THREE.MeshStandardMaterial({
    color: 0x1f1c1a, roughness: 0.95, metalness: 0.05, flatShading: true,
    emissive: color, emissiveIntensity: 0.1,
  }), CLS.ground);
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(shardGeo(rnd(0.22, 0.55)), rockMat);
    m.castShadow = true;
    orbiters.push({ obj: m, r: rnd(10.6, 12.4), a: (i / 7) * Math.PI * 2 + rnd(-0.3, 0.3), speed: -rnd(0.1, 0.18), y: rnd(1.6, 5.2), bob: rnd(0.3, 0.7), phase: rnd(0, 6.28), spin: new THREE.Vector3(rnd(-0.8, 0.8), rnd(-0.6, 0.6), rnd(-0.8, 0.8)) });
    group.add(m);
  }

  scene.add(group);
  const light = addLight({ x, y: baseY + 4.5, z, color: colorHex, intensity: 6.5, distance: 30, decay: 1.25, flicker: 0.35, owner: group });

  // ---- per-frame life
  let t = 0, reveal = 0, power = 0.85;
  const acc = { motes: 0, updraft: 0, embers: 0, haze: 0, sheds: 0 };
  const rate = quality === 'baja' ? 0.45 : quality === 'media' ? 0.75 : 1;
  const _p = new THREE.Vector3(), _d = new THREE.Vector3(0, 0, 0);
  const emit = (key: keyof typeof acc, perSec: number, dt: number, fn: () => void) => {
    acc[key] += perSec * rate * dt;
    while (acc[key] >= 1) { acc[key] -= 1; fn(); }
  };
  const onRing = (r0: number, r1: number, lift: number) => {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(rnd(r0 * r0, r1 * r1));
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    return _p.set(px, surfaceY(px, pz) + lift, pz);
  };

  function update(dt: number, dist: number, engaged: boolean) {
    t += dt;
    reveal = Math.min(1, reveal + dt / 2.6);
    power += ((engaged ? 1.25 : 0.9) - power) * Math.min(1, dt * 1.5);
    // keep the pillar from blinding the fight up close, but let it own the horizon from afar
    const nearFade = THREE.MathUtils.clamp((dist - 9) / 22, 0.22, 1);
    const breathe = 0.9 + 0.1 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 5.3);
    for (const m of timed) m.uniforms.uTime.value = t;
    coreMat.uniforms.uOpacity.value = Math.min(1, reveal * 1.6) * nearFade * breathe * power;
    shellMat.uniforms.uOpacity.value = reveal * (0.35 + 0.65 * nearFade) * power;
    crownMatA.uniforms.uOpacity.value = reveal * 0.75 * power;
    for (const rib of ribbons.children) ((rib as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uOpacity.value = reveal * (0.45 + 0.55 * nearFade) * power;
    ribbons.rotation.y = t * 0.8;
    crown.rotation.z = t * 0.04;

    sealM.uniforms.uReveal.value = reveal;
    sealM.uniforms.uSpinA.value = t * 0.12;
    sealM.uniforms.uSpinB.value = -t * 0.21;
    sealM.uniforms.uOpacity.value = power;
    glowMat.uniforms.uOpacity.value = reveal * power;
    (scorch.material as THREE.ShaderMaterial).uniforms.uOpacity.value = reveal;
    outerCurtainMat.uniforms.uOpacity.value = 0.85 * reveal * power;
    innerCurtainMat.uniforms.uOpacity.value = 0.5 * reveal * power;
    bloomMat.opacity = 0.75 * reveal * breathe * (0.5 + 0.5 * nearFade);
    flareMat.opacity = 0.45 * reveal * breathe * nearFade;
    light.intensity = (5.5 + 2.2 * Math.sin(t * 2.1)) * power * reveal;

    for (const o of orbiters) {
      o.a += o.speed * dt;
      o.obj.position.set(Math.cos(o.a) * o.r, o.y + Math.sin(t * 1.6 + o.phase) * o.bob, Math.sin(o.a) * o.r);
      if ((o.obj as THREE.Mesh).material === talMat) {
        // talismans face outward and flutter like paper caught in an updraft
        o.obj.rotation.set(Math.sin(t * o.spin.x + o.phase) * 0.35, -o.a + Math.PI / 2, Math.sin(t * o.spin.z + o.phase) * 0.22);
      } else {
        o.obj.rotation.x += o.spin.x * dt; o.obj.rotation.y += o.spin.y * dt; o.obj.rotation.z += o.spin.z * dt;
      }
    }

    // particles only where someone could see them
    if (dist > 140) return;
    const k = reveal * power;
    emit('motes', 34 * k, dt, () => spray('glow', onRing(SEAL_R * 0.35, SEAL_R * 0.98, 0.25), color, 1, 0.35, rnd(0.1, 0.22),
      { gravity: -1.7, life: 3.4, drag: 0.992, flutter: 0.9, color2: 0xffffff, noFloor: true }));
    emit('updraft', 22 * k, dt, () => spray('glow', onRing(0, 1.8, rnd(0.3, 2.5)), hot, 1, 0.3, rnd(0.12, 0.24),
      { gravity: -16, life: 2.8, drag: 0.996, color2: 0xffffff, noFloor: true, drift: _d.set(0, 5, 0) }));
    emit('embers', 9 * k, dt, () => spray('ember', onRing(SEAL_R * 0.92, SEAL_R * 1.02, 0.2), hot, 1, 0.7, rnd(0.05, 0.09),
      { gravity: -3.2, life: 2.2, drag: 0.985, flutter: 1.6, color2: color, noFloor: true }));
    emit('haze', 3.2 * k, dt, () => spray('smoke', onRing(SEAL_R * 0.5, SEAL_R * 1.15, 0.3), color.clone().multiplyScalar(0.22), 1, 0.25, rnd(0.9, 1.4),
      { gravity: -0.35, life: 4.5, drag: 0.975, grow: 0.4, spin: 0.3, color2: 0x14121a }));
    // dust shed by the floating stones
    emit('sheds', 5 * k, dt, () => {
      const o = orbiters[nTal + Math.floor(Math.random() * (orbiters.length - nTal))];
      _p.copy(o.obj.position).add(group.position);
      spray('glow', _p, color, 1, 0.2, rnd(0.06, 0.12), { gravity: 1.2, life: 1.6, drag: 0.99, color2: 0x8a7a70, noFloor: true });
    });
  }

  function dispose() {
    scene.remove(group);
    removeLights(group);
    const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>();
    group.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry && !(o as THREE.Sprite).isSprite) geos.add(m.geometry);
      if (m.material) mats.add(m.material as THREE.Material);
    });
    geos.forEach(g => g.dispose());
    mats.forEach(m => m.dispose());
    outerTex.dispose(); innerTex.dispose(); talTex.dispose();
  }

  return { group, light, update, dispose };
}
