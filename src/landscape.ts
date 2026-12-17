// A low-frequency colour map shared by blades and the exposed turf between them.
// Sample in world space, so a hillside keeps its colour as the grass tile wraps.
import * as THREE from 'three';
import { HALF, SIZE, place, vnoise, MASK_RES, groundMask } from './map';

import {provinceAt,TOP,DEPTH} from './frontier';
function meadowPalette() {
  const size = 360, pixels = new Uint8Array(size * size * 4);
  // Linear reflectance of the mid-blade and relative growth in each region.
  type Field = [string, number, number, number, number];
  const fields: Field[] = [
    ['colmillos', .395, .515, .62, .34],
    ['cenital', .16, .131, .068, .65],
    ['ambar', .238, .126, .038, .93],
    ['sierpe', .13, .201, .11, .86],
    ['ascuas', .162, .076, .047, .58],
    ['sauces', .042, .155, .097, 1.05],
    ['umbral', .10, .036, .06, .57],
    ['noche', .069, .043, .137, .84],
    ['claro', 0.048, 0.173, 0.051, 0.80],
    ['aldea', 0.154, 0.175, 0.047, 0.63],
    ['pueblo', 0.173, 0.163, 0.048, 0.74],
    ['llanura', 0.353, 0.206, 0.047, 1.00],
    ['cerezos', 0.115, 0.163, 0.052, 0.76],
    ['bambu', 0.019, 0.119, 0.078, 0.85],
    ['lago', 0.047, 0.166, 0.117, 0.72],
    ['pinos', 0.044, 0.100, 0.067, 0.86],
    ['bosquenegro', 0.016, 0.046, 0.051, 0.83],
    ['castillo', 0.099, 0.085, 0.066, 0.69],
    ['cementerio', 0.089, 0.081, 0.109, 0.65],
    ['ruinas', 0.131, 0.075, 0.039, 0.83],
    ...['riscos', 'pedregal', 'canchal'].map(id => [id, 0.146, 0.105, 0.059, 0.62] as Field)
  ];
  const zones = fields.map(([id, r, g, b, height]) => ({ p: place(id), tint: new THREE.Color(r, g, b), height }));
  const c = new THREE.Color();
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) * SIZE / size - HALF, z = (j + 0.5) * DEPTH / size - TOP;
    const patch = vnoise(x * 0.026, z * 0.026);
    c.setRGB(0.037 + 0.056 * patch, 0.123 + 0.062 * patch, 0.054);
    let h = 0.92;
    for (const { p, tint, height } of zones) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      const t = 1 - THREE.MathUtils.smoothstep(d + (patch - 0.5) * 0.31, 0.53, 1.35);
      c.lerp(tint, t); h += (height - h) * t;
    }
    const index=provinceAt(x,z);
    if(index>=0){
      const zone=zones[index];
      c.lerp(zone.tint,.76).multiplyScalar(.71+.54*patch);
      h=zone.height;
    }
    pixels.set([c.r * 255, c.g * 255, c.b * 255, h * 255], (j * size + i) * 4);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export const meadowMap = { value: meadowPalette() };
export const MEADOW_PALETTE = /* glsl */`
  uniform sampler2D uMeadow;
  // Under clear skies, break the warm wash with broad, cool patches anchored
  // to the soil. Rain already supplies its own blue light and dark exposure.
  float dryMeadow(float rain) { return 1. - smoothstep(.0, .9, rain); }
  vec3 meadowShade(vec2 p, sampler2D tile) {
    vec2 field = texture2D(tile, p * .018 + vec2(.24,.71)).rg;
    float sun = smoothstep(.28,.76,field.r*.76+field.g*.24);
    return mix(vec3(.24,.32,.53), vec3(.50,.61,.77), sun);
  }
  vec4 meadowAt(vec2 p) { return texture2D(uMeadow, (p + vec2(${HALF.toFixed(1)},${TOP.toFixed(1)})) / vec2(${SIZE.toFixed(1)},${DEPTH.toFixed(1)})); }
`;

// One world mask for turf, individual blades and meadow flowers. Created after
// buildMasks, when the first material compiles, and shared across render modes.
let maskTexture: THREE.DataTexture | undefined;
export function grassMask() {
  if (maskTexture) return maskTexture;
  maskTexture = new THREE.DataTexture(groundMask, MASK_RES, MASK_RES, THREE.RGBAFormat);
  maskTexture.minFilter = maskTexture.magFilter = THREE.LinearFilter;
  maskTexture.needsUpdate = true;
  return maskTexture;
}

export const VERGE_GLSL = /* glsl */`
  uniform sampler2D uMask;
  vec4 groundCover(vec2 p) { return texture2D(uMask, (p + vec2(${HALF.toFixed(1)},${TOP.toFixed(1)})) / vec2(${SIZE.toFixed(1)},${DEPTH.toFixed(1)})); }

  // Broad foot-worn hollows interrupted by small surviving clumps. Use the
  // same world coordinates for the turf and blade roots, independent of wind.
  float vergeWear(vec2 p, float margin) {
    if (margin <= 0.0) return 0.0;
    vec2 broad = texture2D(uSurfaceTile, p * 0.047 + vec2(0.57, 0.23)).rg - 0.5;
    vec2 fine = texture2D(uSurfaceTile, p * 0.169 + vec2(0.13, 0.71)).rg - 0.5;
    float scatter = dot(broad, vec2(1.85, 1.05)) + dot(fine, vec2(0.85, 0.51));
    return smoothstep(0.24, 1.20, margin + scatter * smoothstep(0.0, 0.49, margin));
  }
`;
