// Mixto draws selected scenery, actors and combat effects in ASCII over the 3D terrain.
import * as THREE from 'three';
import { renderer, DPR } from './renderer';
import { CLS, asciiGrid, BLADE_SHEEN_ALPHA, BLADE_SPARK_ALPHA, COMBAT_FX_LAYER } from './materials';
import { flareUniforms, MAX_FLARES, projectFlares } from './flare';
import { surfaceGlyphs } from './surface-glyphs';
import { finishWorld } from './world-effects';

export const bufSize = new THREE.Vector2();
renderer.getDrawingBufferSize(bufSize);
const RT_SCALE = bufSize.x * bufSize.y > 4e6 ? 0.6 : 1;
export const asciiSceneDepth = new THREE.DepthTexture(bufSize.x * RT_SCALE, bufSize.y * RT_SCALE, THREE.UnsignedIntType);
const rt = new THREE.WebGLRenderTarget(bufSize.x * RT_SCALE, bufSize.y * RT_SCALE, { type: THREE.HalfFloatType, depthTexture: asciiSceneDepth });
const fxRT = new THREE.WebGLRenderTarget(bufSize.x * RT_SCALE, bufSize.y * RT_SCALE, { type: THREE.HalfFloatType, depthTexture: asciiSceneDepth });

// Glyphs overlap neighbouring cells. The combat grid and finer actor grid share
// the same atlas layout, rasterised at each grid's own pixel size.
const FX_RAMP = " .:+*oO#@";
// The characters are drawn with three ramps chosen by what the pixel is made of (manga-art.ts
// tags it): woven cloth, hard metal / lacquer, and round letters for skin and faces. Light and
// shadow walk each ramp from a sparse dot to a full block, so the volume is in the characters.
const ACTOR_RAMPS = [
  " .,:;~+*xX%#",      // cloth: soft punctuation in the folds, crosses and blocks where lit
  " .-:=+*#%@$H",      // metal / lacquer: hard strokes, sparkling * on the highlights
  " .,:coaeO0@Q"       // skin: round letters model the flesh
];
const EDGE_CHARS = '|\\-/';  // outline strokes, picked by edge direction
const N = 12, FX_ROW = 0, CLOTH_ROW = 1, METAL_ROW = 2, SKIN_ROW = 3, EDGE_ROW = 4;
// The background has its own strokes. Keep their spacing looser than the actors'
// so that the silhouette and the equipment stay legible in dense vegetation.
const SCENERY_RAMPS = [
  ".,:-=+|/TXH#", // beams and roofs
  ".:-=+[]H%8#@", // masonry
  ".,:!i|tlYkXM", // bark
  ".,:~x+o*%&#@", // leaves and blossom
  ".,':/\\ivYVWw"  // grass
];
const SCENERY_ROW = EDGE_ROW + 1, ROWS = SCENERY_ROW + SCENERY_RAMPS.length;
const SPARK_GLYPH = EDGE_ROW * N + EDGE_CHARS.length;
// a cell's alpha = glyph code + glow level * GLOW_STEP (codes stay below it; half floats hold whole numbers exactly up to 2048)
const GLOW_STEP = 512;
if (ROWS * N >= GLOW_STEP) throw new Error('glyph codes overflow GLOW_STEP');
const FONT_FAMILY = '"Courier New", Courier, monospace';
const OVERLAP = 1.8;   // glyph size / cell size (must stay <= 2: at most two glyphs per axis)

// each ramp sorted by ink coverage (measured once on a large reference glyph)
const RAMPS = (() => {
  const gw = 44, gh = 72, c = document.createElement('canvas'); c.width = gw; c.height = gh;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const coverage = (ch: string) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, gw, gh);
    x.fillStyle = '#fff'; x.font = `bold ${Math.round(gh * 0.86)}px ${FONT_FAMILY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(ch, gw / 2, gh / 2 + 2);
    const d = x.getImageData(0, 0, gw, gh).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i];
    return s;
  };
  return [FX_RAMP, ...ACTOR_RAMPS].map(set => {
    const sorted = [...set].map(ch => ({ ch, s: coverage(ch) })).sort((p, q) => p.s - q.s).map(o => o.ch);
    return Array.from({ length: N }, (_, i) => sorted[Math.round(i * (sorted.length - 1) / (N - 1))]);
  });
})();

// The font atlas is rasterised at the exact on-screen glyph size and read with texelFetch
// (1 atlas texel = 1 screen pixel), so characters stay sharp: no scaling, no mipmap blur.
function sceneryPitch(gw: number, gh: number) {
  // Keep small strokes readable at 1x without changing the combat grid.
  return [Math.max(4, Math.round(gw * .52)), Math.max(6, Math.round(gh * .52))];
}
function buildAtlas(gw: number, gh: number, actor: boolean) {
  const a = document.createElement('canvas'); a.width = gw * N; a.height = gh * (actor ? SCENERY_ROW : ROWS);
  const x = a.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, a.width, a.height);
  const size = Math.max(actor ? 5 : 6, Math.floor(Math.min(gh * 0.95, gw / 0.6)));   // Courier advance = 0.6em
  x.fillStyle = '#fff'; x.font = `bold ${size}px ${FONT_FAMILY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const put = (c: string, col: number, row: number) => x.fillText(c, col * gw + gw / 2, row * gh + gh / 2 + (actor ? 0 : 1));
  RAMPS.forEach((ramp, row) => ramp.forEach((c, i) => put(c, i, row)));
  [...EDGE_CHARS].forEach((c, i) => put(c, i, EDGE_ROW));
  put('*', EDGE_CHARS.length, EDGE_ROW);
  if (!actor) {
    const [w, h] = sceneryPitch(gw, gh);
    x.font = `bold ${Math.floor(Math.min(h, w / .6))}px ${FONT_FAMILY}`;
    SCENERY_RAMPS.forEach((ramp, row) => [...ramp].forEach((c, i) =>
      x.fillText(c, i * gw + w / 2, (SCENERY_ROW + row) * gh + h / 2)));
  }
  const t = new THREE.CanvasTexture(a);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false;
  return t;
}
// cell pitch in CSS px (w, h); the glyph itself is OVERLAP times bigger. + / - walk this list
const DENSITY = [[2.5, 4.5], [3, 5.5], [3.5, 6.5], [4, 7.5], [5, 9], [6, 11], [8, 14]];
let densityIdx = 2;

// Full-resolution, single-channel silhouettes keep thin features on the finer actor grid.
const maskRT = new THREE.WebGLRenderTarget(bufSize.x, bufSize.y, { format: THREE.RedFormat });
const maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
maskMat.onBeforeCompile = shader => {
  shader.uniforms.uSceneDepth = { value: asciiSceneDepth };
  shader.uniforms.uMaskSize = { value: bufSize };
  // Use the actor's local slope to allow for sampling between texels when the scene is downscaled.
  const slopeMargin = RT_SCALE < 1 ? 0.5 / RT_SCALE : 0;
  shader.fragmentShader = `uniform sampler2D uSceneDepth;
uniform vec2 uMaskSize;
` + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
    float depth = texture2D(uSceneDepth, gl_FragCoord.xy / uMaskSize).r;
    float margin = 1e-6 + fwidth(gl_FragCoord.z) * ${slopeMargin.toFixed(4)};
    if (gl_FragCoord.z > depth + margin) discard;
    #include <tonemapping_fragment>
  `);
};
export const ACTOR_LAYER = 1;

// one texel per cell: rgb = colour, a = glyph code (row * N + idx)
const cellOpts = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
const cellRT = new THREE.WebGLRenderTarget(1, 1, cellOpts);
const actorCellRT = new THREE.WebGLRenderTarget(1, 1, cellOpts);   // finer grid, actors only
// Characters get their own grid, on whole pixels (a fractional pitch beats against the glyphs into
// horizontal lines). Its size follows how big the ronin is on screen: about ACTOR_ROWS rows of
// characters from head to feet, so far away the figure keeps its detail in small letters and up
// close (photo mode, the shop) the letters grow until each one reads, up to ACTOR_SCALE of the
// environment's cell.
// Small letters: ~56 rows head to feet (at play distance on a retina screen the cells go down to
// 1.5 CSS px), so hands, folds and armour plates each get several characters.
const ACTOR_SCALE = 0.42, ACTOR_OVERLAP = 1.3, ACTOR_ROWS = 56;
let fitPx = 0, envCh = 0;
interface Grid { cw: number; ch: number; gw: number; gh: number; cols: number; rows: number; font: THREE.CanvasTexture }
const grids: { env: Grid | null; actor: Grid | null } = { env: null, actor: null };
export const cellMat = new THREE.ShaderMaterial({
  uniforms: {
    tScene: { value: rt.texture }, tMask: { value: maskRT.texture },
    uRes: { value: bufSize.clone() }, uCell: { value: new THREE.Vector2() },
    uN: { value: N }, uEdgeRow: { value: EDGE_ROW }, uMode: { value: 0 }, uHit: { value: 0 }, uActor: { value: 0 },
    uActorExp: { value: 0.72 },
    uLight: { value: new THREE.Vector2(0, 1) },  // moonlight direction on screen (unit, pixels, y up)
    uFlareA: flareUniforms.uFlareA, uFlareB: flareUniforms.uFlareB   // technique flares (flare.ts)
  },
  vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tScene; uniform sampler2D tMask;
    uniform vec2 uRes; uniform vec2 uCell; uniform float uN; uniform float uEdgeRow; uniform float uMode; uniform float uHit; uniform float uActor;
    uniform float uActorExp;
    uniform vec2 uLight;
    #define MAXF ${MAX_FLARES}
    uniform vec4 uFlareA[MAXF]; uniform vec4 uFlareB[MAXF];
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
    vec3 grade(vec3 c){ return pow(aces(c * 1.9), vec3(1.0 / 2.2)); }
    float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    float Mk(vec2 uv){ return texture2D(tMask, uv).r; }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float L(vec2 uv, vec2 cs, float x, float y){ return luma(grade(texture2D(tScene, uv + vec2(x, y) * cs).rgb)); }
    float M(vec2 uv, vec2 cs, float x, float y){ return Mk(uv + vec2(x, y) * cs); }
    // gradient direction -> stroke along the edge:  0 '|'  1 '\\'  2 '-'  3 '/'
    float bin(vec2 gr){
      float a = mod(atan(gr.y, gr.x), 3.14159265);
      if (a < 0.3927 || a >= 2.7489) return 0.0;
      if (a < 1.1781) return 1.0;
      if (a < 1.9635) return 2.0;
      return 3.0;
    }
    vec3 modeCol(vec3 c, float l){
      float lum = 0.35 + 0.85 * l;
      if (uMode > 2.5) return vec3(0.93) * lum;
      if (uMode > 1.5) return vec3(1.0, 0.68, 0.22) * lum;
      if (uMode > 0.5) return vec3(0.25, 1.0, 0.45) * lum;
      return c;
    }
    void main(){
      vec2 cell = floor(gl_FragCoord.xy);
      vec2 uv = min((cell + 0.5) * uCell / uRes, vec2(0.999));
      vec2 cs = uCell / uRes;
      vec3 hurt = vec3(1.0, 0.12, 0.08);
      float row, idx; vec3 c;
      // how much this cell glows (the glow pass): 0 none, 1 soft (lanterns), 2 strong (technique fx,
      // sparks, flares). Stored in the cell's alpha as glyph code + level * GLOW_STEP.
      float glowLvl = 0.0;
      vec2 dx = vec2(cs.x * 0.3, 0.0), dy = vec2(0.0, cs.y * 0.3);
      float center = 0.0, coverage = 0.0;
      vec4 sides = vec4(0.0);
      if (uActor >= 0.5) {
        center = Mk(uv);
        sides = vec4(Mk(uv + dx), Mk(uv - dx), Mk(uv + dy), Mk(uv - dy));
        coverage = center * 2.0 + dot(sides, vec4(1.0));
      }
      vec4 surface = texelFetch(tScene, ivec2(uv * vec2(textureSize(tScene, 0))), 0);
      if (uActor < 0.5) {
        vec3 fx0 = texture2D(tScene, uv).rgb;
        vec3 fx1 = texture2D(tScene, uv + dx).rgb;
        vec3 fx2 = texture2D(tScene, uv - dx).rgb;
        vec3 fx3 = texture2D(tScene, uv + dy).rgb;
        vec3 fx4 = texture2D(tScene, uv - dy).rgb;
        vec3 fxAvg = (fx0 * 2.0 + fx1 + fx2 + fx3 + fx4) / 6.0;
        vec3 fxMax = max(fx0, max(max(fx1, fx2), max(fx3, fx4)));
        vec3 fxRaw = mix(fxAvg, fxMax, 0.3);
        float peak = max(max(fxRaw.r, fxRaw.g), fxRaw.b);
        if (abs(surface.a - ${BLADE_SPARK_ALPHA.toFixed(2)}) < 0.002) {
          float sp = max(max(surface.r, surface.g), surface.b);
          vec3 tint = sqrt(surface.rgb / max(sp, 0.01));
          c = modeCol(tint * (0.55 + 0.65 * sqrt(min(1.0, sp))), sp);
          row = uEdgeRow; idx = ${EDGE_CHARS.length.toFixed(1)};
          glowLvl = sp > 0.45 ? 1.0 : 0.0;
        } else if (peak > 0.08) {
          // Compress the brightest channel as a unit. Compressing channels
          // independently turned stacked gold, cyan and violet strokes white.
          vec3 col = pow(max(vec3(0.), fxRaw / peak * aces(vec3(peak * 1.45))), vec3(1.0 / 2.2));
          float l = clamp(pow(luma(col) * 1.15, 0.9), 0.0, 0.999);
          vec3 tint = col / max(max(max(col.r, col.g), col.b), 0.04);
          c = modeCol(mix(tint, vec3(1.0), 0.055 * l) * (0.28 + 0.92 * l), l);
          row = ${FX_ROW.toFixed(1)};
          idx = clamp(floor(l * uN), 1.0, uN - 1.0);
          glowLvl = l > 0.58 ? 2.0 : l > 0.28 ? 1.0 : 0.0;
        } else {
          row = 0.0; idx = 0.0; c = vec3(0.0);
        }
      } else if (abs(surface.a - ${BLADE_SPARK_ALPHA.toFixed(2)}) < 0.002 && coverage >= 1.0) {
        // Keep blade sparks saturated and legible as single asterisks at the normal camera distance.
        float peak = max(max(surface.r, surface.g), surface.b);
        vec3 tint = sqrt(surface.rgb / max(peak, 0.01));
        c = modeCol(tint * (0.8 + 0.55 * sqrt(min(1.0, peak))), peak);
        gl_FragColor = vec4(c, ${(SPARK_GLYPH + 2 * GLOW_STEP).toFixed(1)});
        return;
      } else {
        if (coverage < 1.0) { gl_FragColor = vec4(0.0); return; }
        // ---- actors: silhouette drawn with | \\ - / strokes, creases too, body filled with the actor ramp
        // Sample actor colours only, so a narrow horn or blade keeps its colour at the edge.
        vec3 ac = grade(uActorExp * (texture2D(tScene, uv).rgb * (2.0 * center)
          + texture2D(tScene, uv + dx).rgb * sides.x + texture2D(tScene, uv - dx).rgb * sides.y
          + texture2D(tScene, uv + dy).rgb * sides.z + texture2D(tScene, uv - dy).rgb * sides.w) / coverage);
        float al = min(pow(luma(ac), 0.75), 0.999);
        vec2 e = cs;
        float m0 = M(uv, e, -1., 1.), m1 = M(uv, e, 0., 1.), m2 = M(uv, e, 1., 1.), m3 = M(uv, e, -1., 0.);
        float m5 = M(uv, e, 1., 0.), m6 = M(uv, e, -1., -1.), m7 = M(uv, e, 0., -1.), m8 = M(uv, e, 1., -1.);
        vec2 mg = vec2((m2 + 2.*m5 + m8) - (m0 + 2.*m3 + m6), (m0 + 2.*m1 + m2) - (m6 + 2.*m7 + m8));
        float a0 = L(uv, e, -1., 1.), a1 = L(uv, e, 0., 1.), a2 = L(uv, e, 1., 1.), a3 = L(uv, e, -1., 0.);
        float a5 = L(uv, e, 1., 0.), a6 = L(uv, e, -1., -1.), a7 = L(uv, e, 0., -1.), a8 = L(uv, e, 1., -1.);
        vec2 gl = vec2((a2 + 2.*a5 + a8) - (a0 + 2.*a3 + a6), (a0 + 2.*a1 + a2) - (a6 + 2.*a7 + a8));
        bool outline = length(mg) > 1.8;
        // what the pixel is made of (alpha: 0.60 cloth, 0.62 metal / lacquer, 0.64 skin)
        float sub = texture2D(tScene, uv).a;
        bool bladeSheen = abs(surface.a - ${BLADE_SHEEN_ALPHA.toFixed(2)}) < 0.002;
        float ramp = !bladeSheen && sub > 0.63 ? ${SKIN_ROW.toFixed(1)} : sub > 0.61 ? ${METAL_ROW.toFixed(1)} : ${CLOTH_ROW.toFixed(1)};
        // light and shadow pick the density; an ordered jitter keeps neighbouring cells from repeating
        // the same letter in rows, so the shading reads as a gradient of characters
        float dith = (hash(cell) - 0.5) * 0.9 + (mod(cell.x + cell.y * 2.0, 3.0) - 1.0) * 0.25;
        // tonal curve: a steep S so the lit side and the shadow side separate into distinct letters
        float shade = smoothstep(0.03, 0.9, al) * 0.72 + al * 0.28;
        // local contrast: a cell brighter than its neighbours (a ridge, a fold catching light) rises,
        // a cell darker than them (a cavity, under the arm, between plates) sinks -> carved volume
        float nb = (a0 + a1 + a2 + a3 + a5 + a6 + a7 + a8) * 0.125, lc = L(uv, e, 0., 0.);
        shade = clamp(shade + (lc - nb) * 1.6, 0.0, 1.0);
        if (outline) { row = uEdgeRow; idx = bin(mg); }
        else if (length(gl) > 1.35) { row = uEdgeRow; idx = bin(gl); }     // only deep creases get a stroke
        else { row = ramp; idx = clamp(floor(shade * (uN - 1.0) + 0.5 + dith), 1.0, uN - 1.0); }
        vec3 tint = ac / max(max(max(ac.r, ac.g), ac.b), 0.03);
        // stronger light / shadow: dim strokes in the shade (the solid backing carries the form there),
        // white-hot strokes where the light hits
        c = mix(tint, vec3(1.0), 0.04 + 0.2 * shade * shade * shade) * (0.26 + 0.98 * shade);
        // colour temperature: shadows go cool indigo, light goes faintly warm (chiaroscuro)
        c *= mix(vec3(0.72, 0.8, 1.08), vec3(1.07, 1.0, 0.92), smoothstep(0.15, 0.75, shade));
        if (ramp > ${METAL_ROW.toFixed(1)} - 0.5 && ramp < ${METAL_ROW.toFixed(1)} + 0.5 && shade > 0.82)
          c = mix(c, vec3(1.0), (shade - 0.82) * 2.5);                     // specular glint on steel and lacquer
        // light-aware contour: the edge of the silhouette that faces the moon (or is lit by a lantern)
        // becomes a band of bright cool characters; the edge turned away sinks into dark characters
        float rim = smoothstep(1.1, 2.6, length(mg));                      // thin: the outermost cell or so
        if (rim > 0.0) {
          vec2 n = -mg / (e * uRes);                                        // outward normal, in pixels
          float facing = dot(normalize(n + 1e-6), uLight);
          // mostly the moon's direction; a strongly lit cell (lantern, sparks) can light its edge too
          float lit = clamp(smoothstep(0.05, 0.75, facing) * 0.9 + smoothstep(0.55, 0.85, al) * 0.3 * step(-0.3, facing), 0.0, 1.0);
          vec3 rimC = mix(vec3(0.82, 0.9, 1.0), tint, 0.45) * (0.6 + 0.35 * lit);
          c = mix(c, rimC, rim * lit);
          c *= 1.0 - rim * (1.0 - lit) * 0.78;
          if (outline) c = max(c, tint * 0.1);                             // shadow side: dim, but still a character
        }
        if (bladeSheen) {
          float peak = max(max(surface.r, surface.g), surface.b);
          vec3 steel = sqrt(surface.rgb / max(peak, 0.01));
          c = mix(c, steel * (0.30 + 0.95 * sqrt(min(1.0, peak))), 0.86);
        }
        c = modeCol(c, al);
      }
      c = mix(c, hurt * max(luma(c), 0.5), uHit * 0.6);   // damage flash tints the characters, not the background
      float code = row * uN + idx;
      if (uActor < 0.5) {
        // ---- technique flares (flare.ts): a star of strokes,  --- across, | up and down, \ / diagonals, * at the core
        vec2 pc = (cell + 0.5) * uCell;
        float best = 0.0, fcode = 0.0; vec3 fcol = vec3(0.0);
        for (int i = 0; i < MAXF; i++) {
          vec4 A = uFlareA[i], B = uFlareB[i];
          if (B.w <= 0.0) continue;
          vec2 d = pc - A.xy, ad = abs(d);
          float vLen = abs(A.w), s = 0.0, g = 0.0, v;
          if (length(d / uCell) < 0.75) { s = 1.0; g = ${SPARK_GLYPH.toFixed(1)}; }
          else {
            if (ad.y < uCell.y * 0.5 && ad.x < A.z) { v = pow(1.0 - ad.x / A.z, 1.6); if (v > s) { s = v; g = uEdgeRow * uN + 2.0; } }
            if (ad.x < uCell.x * 0.5 && ad.y < vLen && (A.w > 0.0 || d.y > 0.0)) {
              // the full beam fades along its length; the aviso's beam from the sky stays even
              v = A.w > 0.0 ? pow(1.0 - ad.y / vLen, 1.2) : 0.6 + 0.4 * (1.0 - ad.y / vLen);
              if (v > s) { s = v; g = uEdgeRow * uN; }
            }
            float dl = min(A.z, vLen) * 0.22;
            if (A.w > 0.0 && ad.x < dl && abs(ad.x - ad.y) < uCell.x * 0.7) {
              v = 0.8 * pow(1.0 - ad.x / dl, 1.4);
              if (v > s) { s = v; g = uEdgeRow * uN + (d.x * d.y > 0.0 ? 3.0 : 1.0); }
            }
          }
          s *= B.w;
          if (s > best) { best = s; fcode = g; fcol = B.rgb; }
        }
        if (best > 0.05) {
          c = modeCol(mix(fcol, vec3(1.0), 0.15 + 0.6 * best * best) * (0.45 + 1.15 * best), best);
          code = fcode; glowLvl = 2.0;
        }
      }
      gl_FragColor = vec4(c, code + glowLvl * ${GLOW_STEP.toFixed(1)});
    }`
});
const cellScene = new THREE.Scene();
cellScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cellMat));

// ---- glow: the light the characters themselves give off. Glowing cells (lanterns softly, technique
// fx / sparks / flares hard) are picked out of the environment's cell grid and blurred twice, a
// tight halo at one texel per cell and a wide one at half that; the final pass adds them over the
// glyphs (strongly on their ink, faintly between them), so the light comes from the letters.
const glowOpts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
const glowA = new THREE.WebGLRenderTarget(1, 1, glowOpts), glowB = new THREE.WebGLRenderTarget(1, 1, glowOpts);
const wideA = new THREE.WebGLRenderTarget(1, 1, glowOpts), wideB = new THREE.WebGLRenderTarget(1, 1, glowOpts);
const fullVert = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const extractMat = new THREE.ShaderMaterial({
  uniforms: { tCells: { value: cellRT.texture }, uN: { value: N } },
  vertexShader: fullVert,
  fragmentShader: /* glsl */`
    uniform sampler2D tCells; uniform float uN;
    void main(){
      vec4 cd = texelFetch(tCells, ivec2(gl_FragCoord.xy), 0);
      float raw = floor(cd.a + 0.5), lvl = floor(raw / ${GLOW_STEP.toFixed(1)}), code = raw - lvl * ${GLOW_STEP.toFixed(1)};
      float row = floor(code / uN), idx = code - row * uN;
      float dens = abs(row - ${FX_ROW.toFixed(1)}) < 0.5 ? idx / (uN - 1.0) : 1.0;   // a lamp's densest letters shine most
      gl_FragColor = vec4(cd.rgb * dens * (lvl > 1.5 ? 1.0 : lvl > 0.5 ? 0.4 : 0.0), 1.0);
    }`
});
// 9-tap gaussian in 5 linear fetches
const blurMat = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() } },
  vertexShader: fullVert,
  fragmentShader: /* glsl */`
    uniform sampler2D tSrc; uniform vec2 uDir; uniform vec2 uSize;
    void main(){
      vec2 uv = gl_FragCoord.xy / uSize;
      vec3 s = texture2D(tSrc, uv).rgb * 0.2270270270;
      s += (texture2D(tSrc, uv + uDir * 1.3846153846).rgb + texture2D(tSrc, uv - uDir * 1.3846153846).rgb) * 0.3162162162;
      s += (texture2D(tSrc, uv + uDir * 3.2307692308).rgb + texture2D(tSrc, uv - uDir * 3.2307692308).rgb) * 0.0702702703;
      gl_FragColor = vec4(s, 1.0);
    }`
});
const passQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), extractMat);
const passScene = new THREE.Scene(); passScene.add(passQuad);
function blur(src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, dx: number, dy: number) {
  const u = blurMat.uniforms;
  u.tSrc.value = src.texture; u.uDir.value.set(dx / src.width, dy / src.height); u.uSize.value.set(dst.width, dst.height);
  passQuad.material = blurMat;
  renderer.setRenderTarget(dst); renderer.render(passScene, postCam);
}
function renderGlow() {
  passQuad.material = extractMat;
  renderer.setRenderTarget(glowA); renderer.render(passScene, postCam);
  // the cells are about twice as tall as wide: spread less vertically so the halo stays round on screen
  blur(glowA, glowB, 1, 0); blur(glowB, glowA, 0, 0.55);
  blur(glowA, wideB, 1.6, 0); blur(wideB, wideA, 0, 0.9);
}

const postMat = new THREE.ShaderMaterial({
  uniforms: {
    tCells: { value: cellRT.texture }, tFont: { value: null }, tCellsA: { value: actorCellRT.texture }, tFontA: { value: null },
    tMask: { value: maskRT.texture }, uRes: { value: bufSize.clone() }, uN: { value: N },
    tScene: { value: rt.texture }, tWorld: { value: rt.texture }, uMode: cellMat.uniforms.uMode, uHit: cellMat.uniforms.uHit, uRim: { value: 1.15 * DPR },
    uCell: { value: new THREE.Vector2() }, uGlyph: { value: new THREE.Vector2() }, uGrid: { value: new THREE.Vector2() },
    uScenery: { value: new THREE.Vector2() }, tDepth: { value: asciiSceneDepth },
    uClip: { value: new THREE.Vector2() },
    uCellA: { value: new THREE.Vector2() }, uGlyphA: { value: new THREE.Vector2() }, uGridA: { value: new THREE.Vector2() },
    tGlow: { value: glowA.texture }, tGlowW: { value: wideA.texture }, uGlow: flareUniforms.uGlow,
    uSurf: surfaceGlyphs.uSurfGlyph,   // 1: the figures carry their letters on their own surface (surface-glyphs.ts)
    uActorExp: cellMat.uniforms.uActorExp
  },
  vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tCells; uniform sampler2D tFont; uniform sampler2D tCellsA; uniform sampler2D tFontA; uniform sampler2D tMask;
    uniform vec2 uRes; uniform float uN;
    uniform vec2 uScenery, uClip; uniform sampler2D tDepth;
    uniform vec2 uCell; uniform vec2 uGlyph; uniform vec2 uGrid; uniform vec2 uCellA; uniform vec2 uGlyphA; uniform vec2 uGridA;
    uniform sampler2D tScene; uniform sampler2D tWorld; uniform float uMode; uniform float uHit; uniform float uRim;
    uniform sampler2D tGlow; uniform sampler2D tGlowW; uniform float uGlow; uniform float uSurf;
    uniform float uActorExp;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
    vec3 grade(vec3 c){ return pow(aces(c * 1.9), vec3(1.0 / 2.2)); }
    float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    float mask(vec2 p){ return texture2D(tMask, p / uRes).r; }
    // solid colour behind the actor characters, one flat tile per actor cell, cel-shaded in bands
    vec3 actorBacking(vec2 fc){
      vec2 p = (floor(fc / uCellA) + 0.5) * uCellA;
      vec3 bc = grade(uActorExp * texture2D(tScene, (mask(p) > 0.5 ? p : fc) / uRes).rgb);   // same exposure as the characters
      float l = luma(bc);
      float band = l < 0.06 ? 0.02 : l < 0.14 ? 0.1 : l < 0.26 ? 0.24 : l < 0.42 ? 0.42 : l < 0.62 ? 0.6 : 0.8;
      vec3 tint = bc / max(max(max(bc.r, bc.g), bc.b), 0.03);
      tint = mix(vec3(luma(tint)), tint, 1.15);                   // keep armour colours rich
      vec3 b = tint * band;
      if (uMode > 2.5) b = vec3(0.93) * band;
      else if (uMode > 1.5) b = vec3(1.0, 0.68, 0.22) * band;
      else if (uMode > 0.5) b = vec3(0.25, 1.0, 0.45) * band;
      return mix(b, vec3(1.0, 0.12, 0.08) * max(band, 0.3), uHit * 0.5) * 0.4;   // under the characters: the figure reads as one coloured mass
    }
    // Palette and hit tint for strokes already drawn on a surface in the scene render.
    vec3 palette(vec3 c){
      float l = luma(c);
      if (uMode > 2.5) c = vec3(0.93) * l;
      else if (uMode > 1.5) c = vec3(1.0, 0.68, 0.22) * l * 1.3;
      else if (uMode > 0.5) c = vec3(0.25, 1.0, 0.45) * l * 1.3;
      return c;
    }
    vec3 surfaceInk(vec3 c){
      return mix(palette(c), vec3(1.0, 0.12, 0.08) * max(luma(c), 0.3), uHit * 0.5);
    }
    // Read the material from the original frame, never from filtered alpha:
    // a blend between two unrelated IDs could otherwise turn a road into a tree.
    vec3 scenery(vec2 fc) {
      vec2 uv = fc / uRes;
      vec3 base = texture2D(tWorld, uv).rgb;
      float id = texelFetch(tScene, ivec2(uv * vec2(textureSize(tScene, 0))), 0).a;
      int row;
      if (abs(id - ${CLS.building.toFixed(2)}) < .002) row = 0;
      else if (abs(id - ${CLS.masonry.toFixed(2)}) < .002) row = 1;
      else if (abs(id - ${CLS.bark.toFixed(2)}) < .002) row = 2;
      else if (abs(id - ${CLS.foliage.toFixed(2)}) < .002 || abs(id - ${CLS.foliageLeaf.toFixed(2)}) < .002) row = 3;
      else if (abs(id - ${CLS.grass.toFixed(2)}) < .002 || abs(id - ${CLS.grassBlade.toFixed(2)}) < .002) row = 4;
      else return base;

      vec2 cell = floor(fc / uScenery);
      vec2 center = (cell + .5) * uScenery / uRes;
      vec3 colour = texture2D(tWorld, center).rgb;
      float noise = fract(52.982 * fract(dot(cell, vec2(.06711, .00584))));
      float shade = smoothstep(.0, .85, luma(colour));
      int index = int(clamp(2.5 + 7.5 * sqrt(shade) + (noise - .5) * 4., 0., uN - 1.));
      ivec2 p = ivec2(fc - cell * uScenery);
      p.y = int(uScenery.y) - 1 - p.y;
      ivec2 atlas = ivec2(index, row + ${SCENERY_ROW}) * ivec2(uGlyph);
      float ink = texelFetch(tFont, atlas + p, 0).r;
      // Retain the actual fragment's shading at silhouettes and through
      // gaps in the canopy. Do not borrow the sky colour for a narrow branch.
      vec3 pigment = mix(base, colour, .55 * (1. - smoothstep(.08, .32, distance(base, colour))));
      // Keep the same atmospheric perspective as the underlying world.
      float z = texture2D(tDepth, uv).r;
      float depth = uClip.x / (1. - z * uClip.y);
      float mist = smoothstep(18., 82., depth);
      vec3 paper = pigment * .59;
      vec3 stroke = pigment * 1.54 + vec3(.13, .135, .15);
      return mix(mix(paper, palette(stroke), ink), pigment, .72 * mist);
    }
    // Each glyph is at most two pitches wide and tall. Start at the last
    // cell whose glyph can cover this pixel and check only its three neighbours.
    void layer(sampler2D cells, sampler2D font, vec2 C, vec2 Gs, vec2 grid, vec2 fc, out vec3 top, out vec3 sum){
      vec2 cell = floor((fc + .5 * (Gs - C)) / C);
      ivec2 G = ivec2(Gs);
      top = vec3(0.0); sum = vec3(0.0);
      for (int dy = -1; dy <= 0; dy++) for (int dx = -1; dx <= 0; dx++) {
        vec2 nc = cell + vec2(dx, dy);
        if (nc.x < 0.0 || nc.y < 0.0 || nc.x >= grid.x || nc.y >= grid.y) continue;
        vec4 cd = texelFetch(cells, ivec2(nc), 0);
        float code = floor(cd.a + 0.5);
        code -= floor(code / ${GLOW_STEP.toFixed(1)}) * ${GLOW_STEP.toFixed(1)};   // drop the glow level
        float row = floor(code / uN), idx = code - row * uN;
        if (idx < 0.5 && abs(row - ${EDGE_ROW.toFixed(1)}) > 0.5) continue;   // blank cell (the edge row has no blank)
        vec2 lp = floor(fc - (nc + 0.5) * C + Gs * 0.5);  // pixel inside that cell's glyph box
        if (lp.x < 0.0 || lp.y < 0.0 || lp.x >= Gs.x || lp.y >= Gs.y) continue;
        ivec2 t = ivec2(int(idx) * G.x + int(lp.x), int(row) * G.y + (G.y - 1 - int(lp.y)));
        vec3 v = cd.rgb * texelFetch(font, t, 0).r;
        sum += v; top = max(top, v);
      }
    }
    void main(){
      vec2 fc = gl_FragCoord.xy;
      vec3 et, es, at = vec3(0.0), as = vec3(0.0);
      vec3 col;
      bool onActor = mask(fc) > 0.5;
      if (onActor) {
        if (uSurf > 0.5) {
          col = surfaceInk(grade(uActorExp * texture2D(tScene, fc / uRes).rgb));
        } else {
          layer(tCellsA, tFontA, uCellA, uGlyphA, uGridA, fc, at, as);
          col = max(mix(at, as, 0.2), actorBacking(fc));
        }
      } else {
        col = scenery(fc);
        float r = uRim * 2.2, d = r * 0.7;
        float near = max(max(max(mask(fc + vec2(r, 0.)), mask(fc - vec2(r, 0.))), max(mask(fc + vec2(0., r)), mask(fc - vec2(0., r)))),
                         max(max(mask(fc + vec2(d, d)), mask(fc - vec2(d, d))), max(mask(fc + vec2(d, -d)), mask(fc + vec2(-d, d)))));
        col *= 1.0 - near * 0.72;
      }
      layer(tCells, tFont, uCell, uGlyph, uGrid, fc, et, es);
      vec3 fxChar = mix(et, es, 0.3);
      float fxInk = clamp(max(fxChar.r, max(fxChar.g, fxChar.b)) * 1.4, 0.0, 1.0);
      vec2 guv = fc / (uGrid * uCell);
      vec3 glow = (texture2D(tGlow, guv).rgb * 0.65 + texture2D(tGlowW, guv).rgb * 0.95) * uGlow;
      // Keep the gaps between letters clear on armour. Smoke and the wide
      // glow otherwise fill in an entire shield during a heavy contact.
      vec3 light = fxChar + glow * (onActor ? .085 * fxInk : .14 + .32 * fxInk);
      float peak = max(max(light.r, light.g), light.b);
      light /= 1. + max(0., peak - .47) * (onActor ? 1.24 : .67);
      col = col * (1. - fxInk * (onActor ? .23 : .34)) + light * (onActor ? .66 : 1.);
      if (uHit > 0.001) col = mix(col, vec3(1.0, 0.14, 0.08), uHit * 0.25);
      gl_FragColor = vec4(col, 1.0);
    }`
});
const postScene = new THREE.Scene();
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function makeGrid(cw: number, ch: number, ov: number, actor = false): Grid {
  const gw = Math.max(actor ? 3 : 1, Math.round(cw * ov));
  const gh = Math.max(actor ? 5 : 1, Math.round(ch * ov));
  if (gw > cw * 2 || gh > ch * 2) throw new Error('Glyph exceeds the two-cell sampling window');
  return { cw, ch, gw, gh, cols: Math.ceil(bufSize.x / cw), rows: Math.ceil(bufSize.y / ch), font: buildAtlas(gw, gh, actor) };
}
export function applyDensity() {
  const [w, h] = DENSITY[densityIdx];
  const cw = Math.max(3, Math.round(w * DPR)), ch = Math.max(5, Math.round(h * DPR));
  grids.env?.font.dispose();
  const E = grids.env = makeGrid(cw, ch, OVERLAP);
  envCh = ch;
  asciiGrid.uRtPx.value.set(rt.width, rt.height);                               // the scene render's grid, for world-anchored ASCII art
  asciiGrid.uCellPx.value.set(cw * rt.width / bufSize.x, ch * rt.height / bufSize.y);
  cellRT.setSize(E.cols, E.rows);
  glowA.setSize(E.cols, E.rows); glowB.setSize(E.cols, E.rows);
  const wc = Math.max(1, Math.ceil(E.cols / 2)), wr = Math.max(1, Math.ceil(E.rows / 2));
  wideA.setSize(wc, wr); wideB.setSize(wc, wr);
  cellMat.uniforms.uRes.value.copy(bufSize);
  const u = postMat.uniforms;
  u.uRes.value.copy(bufSize);
  const [sw, sh] = sceneryPitch(E.gw, E.gh);
  u.uScenery.value.set(sw, sh);
  u.uCell.value.set(E.cw, E.ch); u.uGlyph.value.set(E.gw, E.gh); u.uGrid.value.set(E.cols, E.rows); u.tFont.value = E.font;
  buildActorGrid(actorPitch(fitPx > 0 ? fitPx / ACTOR_ROWS : Infinity));
}
/** actor cell height for an ideal (fractional) pitch, kept between legible-but-small and the largest */
function actorPitch(ideal: number) {
  const most = Math.max(5, Math.round(envCh * ACTOR_SCALE)), least = Math.min(most, DPR >= 1.5 ? Math.max(3, Math.round(1.5 * DPR)) : 4);
  return Math.min(most, Math.max(least, Math.round(ideal)));
}
function buildActorGrid(ah: number) {
  grids.actor?.font.dispose();
  const A = grids.actor = makeGrid(Math.max(3, Math.round(ah * 0.58)), ah, ACTOR_OVERLAP, true);
  actorCellRT.setSize(A.cols, A.rows);
  const u = postMat.uniforms;
  u.uCellA.value.set(A.cw, A.ch); u.uGlyphA.value.set(A.gw, A.gh); u.uGridA.value.set(A.cols, A.rows); u.tFontA.value = A.font;
}
/** every frame: the ronin's height on screen (device px) sizes the characters' grid */
export function fitActorGrid(px: number) {
  fitPx = px;
  const ideal = px / ACTOR_ROWS, cur = grids.actor!.ch, want = actorPitch(ideal);
  // a little hysteresis, so zooming across a boundary does not flicker between two fonts
  if (want !== cur && (Math.abs(ideal - cur) > 0.75 || want === actorPitch(Infinity) || want === actorPitch(0))) buildActorGrid(want);
}
applyDensity();

/** + / - : step through DENSITY (negative step = smaller cells, more characters) */
export function changeDensity(step: number) {
  densityIdx = Math.min(DENSITY.length - 1, Math.max(0, densityIdx + step));
  applyDensity();
}

/** Hybrid T mode shares the same scene depth across scenery, actors and combat. */
export function renderHybrid(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  postMat.uniforms.uClip.value.set(camera.near, 1 - camera.near / camera.far);
  projectFlares();
  // 1. Render 3D world + actors (excluding combat FX layer) into rt + sceneDepth
  camera.layers.set(0);
  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  // The world pass just updated all transforms. Only the layers change here.
  const prevMatrices = scene.matrixWorldAutoUpdate;
  const bg = scene.background, override = scene.overrideMaterial;
  const prevAutoClear = renderer.autoClear;
  scene.matrixWorldAutoUpdate = false;
  try {
    // 2. Render actor silhouettes against sceneDepth.
    scene.background = null; scene.overrideMaterial = maskMat; camera.layers.set(ACTOR_LAYER);
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(maskRT);
    if (!prevAutoClear) renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = override;
    // 3. Render combat FX against the same depth.
    renderer.autoClear = false;
    camera.layers.set(COMBAT_FX_LAYER);
    renderer.setRenderTarget(fxRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clearColor();
    renderer.render(scene, camera);
  } finally {
    scene.matrixWorldAutoUpdate = prevMatrices;
    renderer.autoClear = prevAutoClear;
    scene.overrideMaterial = override;
    scene.background = bg;
    camera.layers.set(0); camera.layers.enable(COMBAT_FX_LAYER);
  }
  // 4. Convert combat FX + technique flares to ASCII cells
  const cu = cellMat.uniforms;
  cu.tScene.value = fxRT.texture;
  cu.uActor.value = 0; cu.uCell.value.set(grids.env!.cw, grids.env!.ch);
  renderer.setRenderTarget(cellRT); renderer.render(cellScene, postCam);
  // 5. Convert actors to fine ASCII grid when screen-grid mode (G) is active
  if (surfaceGlyphs.uSurfGlyph.value < 0.5) {
    cu.tScene.value = rt.texture;
    cu.uActor.value = 1; cu.uCell.value.set(grids.actor!.cw, grids.actor!.ch);
    renderer.setRenderTarget(actorCellRT); renderer.render(cellScene, postCam);
  }
  renderGlow();
  postMat.uniforms.tWorld.value = finishWorld(rt);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}

/** call after renderer.setSize */
export function resizeAscii() {
  renderer.getDrawingBufferSize(bufSize);
  rt.setSize(bufSize.x * RT_SCALE, bufSize.y * RT_SCALE);
  fxRT.setSize(bufSize.x * RT_SCALE, bufSize.y * RT_SCALE);
  maskRT.setSize(bufSize.x, bufSize.y);
  postMat.uniforms.uRim.value = 1.15 * DPR;   // the graphics quality can change DPR while playing
  applyDensity();   // grid size + glyph atlas follow the new canvas size
}
