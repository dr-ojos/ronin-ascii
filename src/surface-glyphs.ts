// Surface glyphs: the characters' letters are printed ON their 3D surface instead of being laid
// out on a screen grid. Every lit material of a figure (manga-art.ts installs this) tiles its own
// skin with character cells anchored to the bind pose, so the letters ride on the cloth as it
// folds, turn with the body and foreshorten with the perspective. Light picks how dense the
// letter is (punctuation in the shadow, lower case in the half-tones, capitals and blocks where
// lit) and how bright it shines; between the strokes the surface sinks to a dark backing, so the
// figure stays a solid volume made of text.
//
// The letter size follows how big the ronin is on screen (fitGlyphs), in steps, so the letters
// stay legible far away and get finer close up without swimming every frame.
import * as THREE from 'three';
import { DPR } from './renderer';
import { detailedSurfaces } from './surfaces';

const COLS = 16;
// three bands per material: shadow, half-tone, light
const SETS = [
  // cloth: soft, woven
  ".,:;'`-~.,:;'`-~", "sczeouvnrxawmcos", "SZ52%&$#8NMWQ@Bs",
  // metal / lacquer: hard strokes
  ".-:=_'.-:=_'.-:=", "=+|/\\ilt17ji=+|/", "#H$%&8@MNWE#H$%E",
  // skin: round letters
  ".,:o.,:o.,:o.,:o", "coaeoucanoeaucoe", "OQ0@GDCOQ0@GDBO8",
  // Shiden's woven fabric: low strokes, diagonal threads, then denser stitching.
  ".,:;'~.,:;'~.,:;", "~:;x~:;x~:;x~:;x", "x+*%x+*%x+*%x+*%",
  // Shiden's iron: straight score marks, angled faces and hard highlights.
  ".-:=_.-:=_.-:=_.", "-=+|/\\<>-=+|/\\<>", "#%XH#%XH#%XH#%XH"
];
for (const s of SETS) if (s.length !== COLS) throw new Error('glyph set must have ' + COLS + ' letters: ' + s);
const ROWS = SETS.length;

const atlas = (() => {
  const gw = 40, gh = 64, c = document.createElement('canvas');
  c.width = gw * COLS; c.height = gh * ROWS;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `bold ${Math.round(gh * 0.95)}px "Courier New", Courier, monospace`;   // big: neighbouring letters nearly touch
  SETS.forEach((set, r) => [...set].forEach((ch, i) => x.fillText(ch, i * gw + gw / 2, r * gh + gh / 2 + 2)));
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
})();

/** shared by every figure material and by the final ASCII pass (ascii.ts) */
export const surfaceGlyphs = {
  uSurfGlyph: { value: 1 },        // 1: letters on the surface; 0: the classic screen-grid characters
  uActorAscii: { value: 0 },       // 1: figures rendered in ASCII (full ASCII or Hybrid mode); 0: plain 3D
  uGlyphH: { value: 0.06 },        // letter height in metres
  tGlyphs: { value: atlas }
};

export function setActorAscii(enabled: boolean) {
  surfaceGlyphs.uActorAscii.value = enabled ? 1 : 0;
}

const VERT = /* glsl */`
{
  // anchor: the bind-pose position, in metres (local -> world scale, skinning included)
  mat3 gM = mat3(modelMatrix);
#if defined(CROWD_COSTUME) && defined(USE_INSTANCING)
  gM = gM * mat3(instanceMatrix);
#endif
#ifdef USE_SKINNING
  gM = gM * mat3(skinMatrix);
#endif
  float gS = (length(gM[0]) + length(gM[1]) + length(gM[2])) / 3.0;
#ifdef GLYPH_REST
  // simulated cloth (cloth.ts): anchor to its rest drape, not to where it flaps now
  vGlyphP = glyphRest * gS; vGlyphN = glyphRestN;
#else
  vGlyphP = position * gS; vGlyphN = normal;
#endif
#if defined(USE_SKINNING) && !defined(GLYPH_Y_UP)
  // the mocap bodies are modelled Z-up: turn them Y-up like everything else
  vGlyphP = vec3(vGlyphP.x, vGlyphP.z, -vGlyphP.y); vGlyphN = vec3(vGlyphN.x, vGlyphN.z, -vGlyphN.y);
#endif
}
`;

const FRAG = /* glsl */`
#ifndef PIXEL_CLS
  float pixelCls = 0.0;
#endif
// Figures with their own ASCII finish keep it in 3D. The classic character grid still
// takes over in the modes that use it.
#ifdef GLYPH_IN_3D
if (uActorAscii < 0.5 || uSurfGlyph > 0.5) {
#else
if (uActorAscii > 0.5 && uSurfGlyph > 0.5) {
#endif
  // pick the plane the surface faces most, so the letters stand upright on it
  vec3 n = abs(vGlyphN), P = vGlyphP;
  vec2 q; float face;
  if (n.x > n.y && n.x > n.z) { q = vec2(-P.z * sign(vGlyphN.x), P.y); face = 0.0; }
  else if (n.z > n.y) { q = vec2(P.x * sign(vGlyphN.z), P.y); face = 1.0; }
  else { q = P.xz; face = 2.0; }
  float glyphH = uGlyphH;
#if defined(GLYPH_FINE)
  glyphH = clamp(uGlyphH * 0.66, 0.027, 0.068);
#elif defined(GLYPH_IN_3D)
  glyphH = 0.078;
#endif
  vec2 g = q / vec2(glyphH * 0.58, glyphH);
  vec2 cell = floor(g), f = g - cell;
  float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
#ifdef GLYPH_IN_3D
  // The dark armour still needs enough ink to resolve at the encounter distance.
  float L = 1.0 - exp(-lum * 5.2);
  float band = L < 0.065 ? 0.0 : L < 0.26 ? 1.0 : 2.0;
#else
  float L = 1.0 - exp(-lum * 2.6);
  float band = L < 0.16 ? 0.0 : L < 0.46 ? 1.0 : 2.0;
#endif
  float sub = GLYPH_SUB;
  if (pixelCls > 0.63) sub = 2.0;                                      // painted skin on the body
  else if (pixelCls > 0.61) sub = 1.0;                                 // embroidered trim reads as metal
#if defined(GLYPH_IN_3D) && !defined(GLYPH_FINE)
  sub = 3.0 + min(sub, 1.0);
#endif
#ifdef GLYPH_PLATING
  // A single skin can contain fabric, fossil shell, metal and luminous inlay.
  sub = id == 4. || id == 11. ? 3. : id == 2. || id == 3. ? 2. : 4.;
#endif
  float h = fract(sin(dot(cell + face * 37.17, vec2(12.9898, 78.233))) * 43758.5453);
  float idx = floor(h * ${COLS.toFixed(1)});
  vec2 fi = mix(vec2(0.03), vec2(0.97), f);
  vec2 auv = vec2((idx + fi.x) / ${COLS.toFixed(1)}, 1.0 - (sub * 3.0 + band + 1.0 - fi.y) / ${ROWS.toFixed(1)});
  vec2 k = vec2(0.86 / ${COLS.toFixed(1)}, 0.86 / ${ROWS.toFixed(1)});
  float ink = textureGrad(tGlyphs, auv, dFdx(g) * k, dFdy(g) * k).r;
  ink = smoothstep(0.18, 0.62, ink);
  vec3 tint = outgoingLight / max(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), 1e-3);
#ifdef GLYPH_IN_3D
  vec3 letter = mix(tint, vec3(0.63, 0.87, 1.0), 0.13) * (0.055 + 0.57 * L);
#else
  vec3 letter = mix(tint, vec3(1.0), 0.18 + 0.5 * L * L) * (0.12 + 1.25 * L);
#endif
  // a far oni's letters shrink below a few pixels: fade back to its plain shading instead of shimmering
  float cellPx = 1.0 / max(fwidth(g.y), 1e-4);
  // between the strokes the surface sinks; the brighter it is lit, the deeper, so a sunlit kasa still reads as letters
  vec3 backing = outgoingLight * mix(0.14, 0.045, L);
#ifdef GLYPH_IN_3D
  backing = mix(backing, outgoingLight, 0.15);
#endif
#ifdef GLYPH_FINE
  backing = max(backing, outgoingLight * 0.42);
  letter = mix(outgoingLight, letter, GLYPH_SUB > 1.5 ? 0.26 : 0.70);
#ifndef GLYPH_LUMINOUS
  if (GLYPH_SUB < 1.5) {
    float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
    float contour = smoothstep(0.68, 0.99, rim);
    vec3 cyan = vec3(0.003, 0.66, 0.91);
    backing += cyan * contour * 0.055;
    letter += cyan * contour * (0.28 + 0.42 * h);
  }
#endif
#endif
#ifdef GLYPH_LUMINOUS
  backing = outgoingLight * 0.43;
  letter = outgoingLight * 1.18;
#endif
#ifdef GLYPH_FINE
  float coverage = smoothstep(1.6, 3.5, cellPx);
#else
  float coverage = smoothstep(2.5, 5.0, cellPx);
#endif
  outgoingLight = mix(outgoingLight, mix(backing, letter, ink), coverage);
}
`;

interface GlyphOptions {
  rest: boolean;
  in3d: boolean;
  yUp: boolean;
  fine: boolean;
  luminous: boolean;
  plating?: boolean;
}

/** Installs the surface letters on a figure material inside onBeforeCompile. */
export function glyphShader(sh: THREE.WebGLProgramParametersWithUniforms, sub: number, options: GlyphOptions) {
  Object.assign(sh.uniforms, surfaceGlyphs, { uDetailedSurfaces: detailedSurfaces });
  sh.vertexShader = 'varying vec3 vGlyphP; varying vec3 vGlyphN;\n'
    + (options.rest ? '#define GLYPH_REST\nattribute vec3 glyphRest; attribute vec3 glyphRestN;\n' : '')
    + (options.yUp ? '#define GLYPH_Y_UP\n' : '')
    + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
  sh.fragmentShader = `varying vec3 vGlyphP; varying vec3 vGlyphN;
uniform float uSurfGlyph; uniform float uActorAscii; uniform float uDetailedSurfaces; uniform float uGlyphH; uniform sampler2D tGlyphs;
#define GLYPH_SUB ${sub.toFixed(1)}
${options.in3d ? '#define GLYPH_IN_3D' : ''}
${options.plating ? '#define GLYPH_PLATING' : ''}
${options.fine ? '#define GLYPH_FINE' : ''}
${options.luminous ? '#define GLYPH_LUMINOUS' : ''}
` + sh.fragmentShader.replace('#include <opaque_fragment>', FRAG + '#include <opaque_fragment>');
}

// ---- letter size from the ronin's height on screen (device px), in steps with hysteresis
const BODY = 1.75;   // metres, kasa included
let rows = 0;
export function fitGlyphs(px: number) {
  const ideal = THREE.MathUtils.clamp(px / (3.0 * DPR), 16, 52);
  if (!rows || Math.abs(ideal - rows) > 3) rows = Math.round(ideal / 2) * 2;
  surfaceGlyphs.uGlyphH.value = BODY / rows;
}

export function toggleSurfaceGlyphs() {
  surfaceGlyphs.uSurfGlyph.value = surfaceGlyphs.uSurfGlyph.value > 0.5 ? 0 : 1;
}
