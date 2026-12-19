// Procedural weathering for the oni's armour, weapons and cloth: the surfaces stop reading as clean
// injected plastic and start reading as things that were made and used.
//  - lacquer: layered urushi, deeper and more saturated where it pooled, worn through to the black
//    undercoat on the high spots (negoro-nuri), fine scuffs, and a satin sheen that varies across the plate
//  - metal: hammered, patinated iron with dark oxide blooms, rubbed bright where it is handled
//  - cloth: uneven dye, sun-faded and grimy patches and a fine weave
// Everything runs in the mesh's own space, so it needs no UVs and stays glued to the piece as it moves.
import * as THREE from 'three';

export type WearKind = 'lacquer' | 'metal' | 'cloth' | 'leather' | 'bone' | 'wood';

export interface WearOptions {
  /** noise frequency per local unit (metres for the costume): bigger = smaller patches */
  scale?: number;
  /** how much of the surface is worn through to the undercoat (0..1) */
  wear?: number;
  /** what shows through where it is worn */
  under?: THREE.ColorRepresentation;
  /** how much the colour breaks up (0..1) */
  mottle?: number;
  /** darkening of the grimy, pooled patches (0..1) */
  grime?: number;
}

const DEFAULTS: Record<WearKind, Required<WearOptions>> = {
  lacquer: { scale: 15, wear: 0.2, under: 0x120c0c, mottle: 0.45, grime: 0.5 },
  metal: { scale: 16, wear: 0.22, under: 0xa9a49a, mottle: 0.55, grime: 0.5 },
  cloth: { scale: 12, wear: 0.0, under: 0x000000, mottle: 0.5, grime: 0.45 },
  leather: { scale: 19, wear: 0.22, under: 0x995535, mottle: 0.46, grime: 0.42 },
  bone: { scale: 18, wear: 0.0, under: 0x4a3a2a, mottle: 0.35, grime: 0.5 },
  wood: { scale: 10, wear: 0.12, under: 0x8a6a48, mottle: 0.5, grime: 0.35 },
};

const NOISE = /* glsl */ `
varying vec3 vWear;
uniform float uWearScale, uWearAmt, uWearMottle, uWearGrime;
uniform vec3 uWearUnder;
float wHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float wFbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += a * wNoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s / 0.875;
}
`;

// colour: runs after the base colour and any texture map, so the maps keep their own detail
// shared cues: which way the surface faces in the world (dust settles on top, colour pools below) and how
// sharply it curves (edges and rims are what gets rubbed through first)
const CUES = /* glsl */ `
  float wUp = 0.5, wCurv = 0.0;
#ifndef FLAT_SHADED
  wUp = 0.5 + 0.5 * normalize((vec4(vNormal, 0.0) * viewMatrix).xyz).y;
  wCurv = clamp(length(fwidth(vNormal)) / max(length(fwidth(vViewPosition)), 1e-4) * 0.035 - 0.25, 0.0, 1.0);
#endif
`;
const COLOR: Record<WearKind, string> = {
  lacquer: /* glsl */ `
  vec3 wp = vWear * uWearScale;
  float wN = wFbm(wp), wF = wNoise(wp * 4.0), wS = wNoise(wp * vec3(9.0, 1.2, 1.2) + 3.0);
  vec3 base = diffuseColor.rgb;
  float lum = dot(base, vec3(0.3, 0.59, 0.11));
  // pooled lacquer is deep and saturated; the thin coats on the rises are sun-dried, browner and duller
  vec3 deep = base * base * 1.2 + base * 0.08;
  vec3 dry = mix(base, vec3(lum) * 1.2 + base * 0.25, 0.3) * vec3(1.06, 1.0, 0.9);
  vec3 col = mix(deep, dry, smoothstep(0.2, 0.85, wN * 0.65 + wUp * 0.45));
  col *= 0.78 + 0.26 * wUp;                                                                   // undersides sink
  col *= (1.0 + uWearMottle * (wF - 0.5)) * (0.93 + 0.14 * wNoise(wp * vec3(1.5, 7.0, 1.5)));   // brush strokes
  col = mix(col, vec3(0.085, 0.07, 0.055), uWearGrime * 0.7 * (1.0 - smoothstep(0.12, 0.4, wN)));      // dust in the hollows
  // worn through to the black undercoat: ragged islands on the high spots plus thin rubbed scuffs
  float worn = smoothstep(1.0 - uWearAmt, 1.04 - uWearAmt, wN + 0.22 * (wF - 0.5) + wCurv * 0.55 * (0.6 + wF));
  worn = max(worn, smoothstep(0.9, 0.97, wS) * smoothstep(0.35, 0.6, wN) * 0.8);
  col = mix(col, uWearUnder, worn * 0.9);
  diffuseColor.rgb = col;
  float wHeight = 0.0012 * wN - 0.0008 * worn + 0.0003 * wS;
  float wRough = 0.55 + 0.75 * (1.0 - smoothstep(0.2, 0.8, wN)) + 0.6 * worn;`,
  metal: /* glsl */ `
  vec3 wp = vWear * uWearScale;
  float wN = wFbm(wp), wF = wNoise(wp * 4.0), wH = wNoise(wp * 3.5 + 7.0);
  vec3 base = diffuseColor.rgb;
  // hammer marks and dark oxide blooms, warm rust in the deepest of them
  vec3 col = base * (0.78 + 0.44 * wH) * (1.0 + uWearMottle * (wF - 0.5));
  float ox = (1.0 - smoothstep(0.18, 0.52, wN));
  col = mix(col, col * vec3(0.55, 0.46, 0.40) + vec3(0.035, 0.016, 0.006), ox * uWearGrime * 1.6);
  // rubbed bright where it is gripped and struck
  float worn = smoothstep(1.0 - uWearAmt, 1.05 - uWearAmt, wN + 0.25 * (wF - 0.5) + wCurv * 0.6);
  col = mix(col, max(col, uWearUnder * 0.55), worn);
  col *= 0.8 + 0.25 * wUp;
  diffuseColor.rgb = col;
  float wHeight = 0.0021 * wH - 0.0016 * ox + 0.0006 * wF;
  float wRough = 0.75 + 0.9 * ox - 0.4 * worn + 0.3 * (wF - 0.5);`,
  cloth: /* glsl */ `
  vec3 wp = vWear * uWearScale;
  float wN = wFbm(wp), wF = wNoise(wp * 3.0);
  vec2 thread = vec2(vWear.x, vWear.y + vWear.z * 0.78) * 900.0;
  float resolved = 1.0 - smoothstep(1.2, 3.14, length(fwidth(thread)));
  float weave = 0.5 + 0.5 * resolved * sin(thread.x) * sin(thread.y);
  vec3 base = diffuseColor.rgb;
  // uneven dye: richer in the folds, sun-faded and dusty on top
  vec3 faded = mix(base, vec3(dot(base, vec3(0.33))) * 1.15 + 0.02, 0.35);
  vec3 col = mix(base * base * 1.5 + base * 0.2, faded, smoothstep(0.25, 0.85, wN));
  col *= (1.0 + uWearMottle * (wF - 0.5)) * (0.93 + 0.1 * weave);
  col *= 1.0 - uWearGrime * (1.0 - smoothstep(0.15, 0.45, wN));
  col *= 0.8 + 0.25 * wUp;
  diffuseColor.rgb = col;
  float wHeight = 0.0004 * weave + 0.001 * wF;
  float wRough = 0.98 + 0.13 * (1.0 - weave);`,
  leather: /* glsl */ `
  vec3 wp = vWear * uWearScale;
  float wN = wFbm(wp), pebble = wNoise(wp * 5.0);
  float crease = 1.0 - smoothstep(0.02, 0.125, abs(wNoise(wp * vec3(1.6, 3.2, 1.2) + wN) - 0.5));
  float rub = smoothstep(1.0 - uWearAmt, 1.0, wN + 0.39 * wCurv) * (1.0 - crease);
  diffuseColor.rgb *= (1.0 + uWearMottle * (pebble - 0.5)) * (1.0 - uWearGrime * crease);
  diffuseColor.rgb = mix(diffuseColor.rgb, uWearUnder, rub * 0.46);
  float wHeight = 0.0012 * pebble - 0.0014 * crease;
  float wRough = 0.88 + 0.24 * crease - 0.35 * rub;`,
  bone: /* glsl */ `
  vec3 wp = vWear * uWearScale;
  float wN = wFbm(wp), wF = wNoise(wp * 4.0), wR = wNoise(wp * vec3(2.0, 14.0, 2.0));
  vec3 base = diffuseColor.rgb;
  // old ivory: yellowed and stained in the grooves, growth rings along the length
  vec3 col = mix(base * vec3(0.72, 0.6, 0.45), base, smoothstep(0.2, 0.75, wN));
  col *= (1.0 + uWearMottle * (wF - 0.5)) * (0.92 + 0.12 * wR);
  col *= 1.0 - uWearGrime * (1.0 - smoothstep(0.1, 0.4, wN));
  diffuseColor.rgb = col;
  float wHeight = 0.0005 * wR + 0.0013 * wN;
  float wRough = 0.8 + 0.6 * (1.0 - wN);`,
  wood: /* glsl */ `
  vec3 wp = vWear * uWearScale;
  float wN = wFbm(wp), wF = wNoise(wp * 3.0);
  // grain running down the shaft (the longest local axis is y for the hafts)
  float grain = 0.5 + 0.5 * sin((vWear.x + vWear.z) * 140.0 + wFbm(wp * vec3(3.0, 0.4, 3.0)) * 9.0);
  vec3 base = diffuseColor.rgb;
  vec3 col = base * (0.72 + 0.5 * grain) * (1.0 + uWearMottle * (wF - 0.5));
  float worn = smoothstep(1.0 - uWearAmt, 1.05 - uWearAmt, wN);
  col = mix(col, uWearUnder * (0.8 + 0.3 * grain), worn * 0.6);
  col *= 1.0 - uWearGrime * (1.0 - smoothstep(0.15, 0.45, wN));
  diffuseColor.rgb = col;
  float wHeight = 0.0014 * grain + 0.0006 * wF;
  float wRough = 0.9 + 0.4 * (1.0 - grain);`,
};

// Add local relief on top of any authored normal map. Limit the gradient
// near silhouettes where the projected area of a triangle approaches zero.
const RELIEF = /* glsl */ `
  vec3 wx = dFdx(-vViewPosition), wy = dFdy(-vViewPosition);
  vec3 wrx = cross(wy, normal), wry = cross(normal, wx);
  float wArea = dot(wx, wrx);
  vec3 wSlope = sign(wArea) * (dFdx(wHeight) * wrx + dFdy(wHeight) * wry);
  normal = normalize(normal - wSlope / max(max(abs(wArea), length(wSlope) * 3.0), 1e-9));
`;

const done = new WeakSet<THREE.Material>();

/** gives the material a weathered, hand-made surface. Safe to call more than once */
export function weather<M extends THREE.MeshStandardMaterial>(mat: M, kind: WearKind, opts: WearOptions = {}): M {
  if (done.has(mat)) return mat;
  done.add(mat);
  const o = { ...DEFAULTS[kind], ...opts };
  // kept in userData (plain numbers) so a clone of the material can be weathered the same way: see rewear
  mat.userData.wear = { kind, opts: { ...o, under: new THREE.Color(o.under).getHex() } };
  const uniforms = {
    uWearScale: { value: o.scale }, uWearAmt: { value: o.wear }, uWearMottle: { value: o.mottle },
    uWearGrime: { value: o.grime }, uWearUnder: { value: new THREE.Color(o.under) }
  };
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vWear;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = position;');
    sh.fragmentShader = NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + CUES + COLOR[kind])
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + RELIEF)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * wRough, 0.05, 1.0);');
    if (kind === 'metal') {
      sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor * (1.0 - 0.68 * ox), 0.95, worn);`);
    }
  };
  mat.customProgramCacheKey = () => prevKey() + '|wear-' + kind;
  mat.needsUpdate = true;
  return mat;
}

/** material.clone() drops onBeforeCompile: give the copy the same weathering as its source */
export function rewear<M extends THREE.Material>(mat: M): M {
  const w = mat.userData.wear as { kind: WearKind; opts: WearOptions } | undefined;
  if (w && (mat as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial) weather(mat as unknown as THREE.MeshStandardMaterial, w.kind, w.opts);
  return mat;
}
