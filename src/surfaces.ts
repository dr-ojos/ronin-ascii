// Materials and rounded geometry for the direct 3D view.
import { stageTexture } from './world-textures';
import * as THREE from 'three';
import { siteAreas, siteFade, siteGroundGLSL, siteRock } from './lord-ground';
import { northMaps, northUniforms, trailFinish } from './eclipse-materials';
import { eclipseShade } from './eclipse-shadows';
import { MEADOW_PALETTE, meadowMap, grassMask, VERGE_GLSL } from './landscape';
import { KEEP_PAVING, CRYPT_PAVING, OBSIDIAN, BASALT_POOLS, WALL_SEEPAGE } from './dungeon-surfaces';
import { KURO_HALL, KURO_PATH, KURO_YARD } from './kuro-surfaces';
import { courtyardFinishes } from './courtyard-finishes';
import { seeded } from './map';
import { DIRT, FINISH_HELPERS, MASONRY, PAVERS, VILLAGE_PAVING, PLASTER, SIDING, THATCH, TILES, ASCII_HELPERS, ASCII_TILES, ASCII_THATCH, ASCII_SIDING, ASCII_PLASTER, ASCII_MASONRY, ASCII_WOOD, ASCII_MOTTLE } from './architecture-finishes';

export const detailedSurfaces = { value: 0 };
export const surfaceWeather = { value: new THREE.Vector3() }; // rain, retained moisture, time
/** Dramatic mid-afternoon sun direction (~27° elevation) shared by surface and foliage shaders in Mode T. */
export const sunsetSunDir = { value: new THREE.Vector3(-0.74, 0.46, -0.49).normalize() };
interface SurfaceVariant {
  geometry: THREE.BufferGeometry;
  material: THREE.Mesh['material'];
  depth: THREE.Material | undefined;
}
const surfaceVariants = new Map<THREE.Mesh, [SurfaceVariant, SurfaceVariant]>();
const modeDetails: { object: THREE.Object3D; detailed: boolean }[] = [];

export function setDetailedSurfaces(enabled: boolean) {
  const value = Number(enabled);
  if (detailedSurfaces.value === value) return;
  detailedSurfaces.value = value;
  for (const [mesh, variants] of surfaceVariants) applySurfaceVariant(mesh, variants[enabled ? 1 : 0]);
  for (const { object, detailed } of modeDetails) object.visible = enabled === detailed;
}

export function addRoundedSurface(mesh: THREE.Mesh, rounded: THREE.BufferGeometry) {
  addSurfaceVariant(mesh, rounded, mesh.material, mesh.customDepthMaterial);
}

function applySurfaceVariant(mesh: THREE.Mesh, variant: SurfaceVariant) {
  mesh.geometry = variant.geometry;
  mesh.material = variant.material;
  mesh.customDepthMaterial = variant.depth;
}

export function addSurfaceVariant(mesh: THREE.Mesh, geometry: THREE.BufferGeometry, material: THREE.Mesh['material'], depth: THREE.Material | undefined) {
  const detailed = { geometry, material, depth };
  surfaceVariants.set(mesh, [{ geometry: mesh.geometry, material: mesh.material, depth: mesh.customDepthMaterial }, detailed]);
  if (detailedSurfaces.value) applySurfaceVariant(mesh, detailed);
}

export function removeSurfaceVariant(mesh: THREE.Mesh) {
  surfaceVariants.delete(mesh);
}

export function showSurfaceDetail(object: THREE.Object3D, detailed = true) {
  object.visible = detailedSurfaces.value === Number(detailed);
  if (detailed) object.raycast = () => {};
  modeDetails.push({ object, detailed });
}

function tileNoise(width: number, height: number, random: () => number) {
  const grid = Float32Array.from({ length: width * height }, random);
  return (u: number, v: number) => {
    const x = u * width, y = v * height;
    const i = Math.floor(x), j = Math.floor(y);
    const at = (c: number, r: number) => grid[THREE.MathUtils.euclideanModulo(r, height) * width + THREE.MathUtils.euclideanModulo(c, width)];
    const tx = THREE.MathUtils.smoothstep(x - i, 0, 1), ty = THREE.MathUtils.smoothstep(y - j, 0, 1);
    const mix = THREE.MathUtils.lerp;
    return mix(mix(at(i, j), at(i + 1, j), tx), mix(at(i, j + 1), at(i + 1, j + 1), tx), ty);
  };
}

// One mipmapped tile packs broad stains, mineral grit and curved wood fibres into RGB.
function surfaceTexture() {
  const size = 512, data = new Uint8Array(size * size * 4), rng = seeded(6162);
  const stain = tileNoise(5, 5, rng), patches = tileNoise(17, 17, rng);
  const chips = tileNoise(38, 38, rng), dust = tileNoise(91, 91, rng);
  const rings = tileNoise(38, 4, rng), fibres = tileNoise(85, 9, rng);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = 4 * (y * size + x), u = x / size, v = y / size;
    const broad = stain(u, v), medium = patches(u, v);
    const grit = chips(u + broad * 0.023, v + medium * 0.033);
    const bend = u + 0.11 * stain(u, v + 0.2); // horizontal displacement varies slowly along the grain
    data[i] = 255 * (broad * 0.61 + medium * 0.39);
    data[i + 1] = 255 * (grit * 0.74 + dust(u, v) * 0.26);
    data[i + 2] = 255 * (rings(bend, v) * 0.62 + fibres(bend, v) * 0.38);
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

let texture: THREE.DataTexture | undefined;
export function surfaceNoise() { return texture ??= surfaceTexture(); }
interface GroundPhotos {
  color: { value: THREE.Texture };
  detail: { value: THREE.Texture };
  ready: { value: number };
}
const groundPhotos = new Map<string, GroundPhotos>();

function groundTextures(kind: 'forest' | 'stone') {
  const cached = groundPhotos.get(kind);
  if (cached) return cached;
  const ready = { value: 0 };
  let loaded = 0;
  const loader = new THREE.TextureLoader();
  const load = (map: 'color' | 'detail') => {
    const value = loader.load(`./textures/terrain/${kind}-${map}.webp`, () => {
      if (++loaded === 2) ready.value = 1;
    }, undefined, error => console.warn(`No se pudo cargar la textura ${kind}-${map}`, error));
    value.wrapS = value.wrapT = THREE.RepeatWrapping;
    value.anisotropy = 4;
    if (map === 'color') value.colorSpace = THREE.SRGBColorSpace;
    stageTexture(value);
    return { value };
  };
  const photos = { color: load('color'), detail: load('detail'), ready };
  groundPhotos.set(kind, photos);
  return photos;
}

const TRACK = '#define WORN_TRACK\n' + DIRT;
const SWEPT_TILES = '#define SWEPT_EAVES\n' + TILES;
const flagstone = /* glsl */`
  float patina = texture2D(uSurfaceTile, vSurfacePosition.xz * 0.28 + vec2(0.17, 0.41)).r;
  float lichen = smoothstep(0.57, 0.80, grit * 0.27 + stain * 0.39 + patina * 0.34);
  float crack = fissure * smoothstep(0.38, 0.70, patina);
  vec3 slate = diffuseColor.rgb * stoneTint * (0.80 + 0.32 * patina - 0.52 * crack);
  diffuseColor.rgb = mix(slate, vec3(0.084, 0.094, 0.041), lichen * 0.74);
  relief = mineral - 0.18 * crack;
`;
const wornPaving = /* glsl */`
  vec2 ground = vSurfacePosition.xz;
  vec2 grid = ground / vec2(1.46, 1.15);
  float row = floor(grid.y);
  grid.x = grid.x * (0.88 + 0.26 * cellVariation(vec2(row, -3.0))) + mod(row, 2.0) * 0.5;
  float block = cellVariation(floor(grid));
  float joint = stoneJoint(grid + (tex.rg - 0.5) * 0.031, 0.10);
  float face = 1.0 - smoothstep(-0.030, max(0.012, fwidth(joint)), joint);
  float wear = (1.0 - smoothstep(0.65, 2.65, abs(ground.x - vPavingCentre) + (stain - 0.5) * 0.72))
    * smoothstep(0.48, 0.95, worldNormal.y);
  float runoff = texture2D(uSurfaceTile, ground * 0.093 + vec2(0.22, 0.45)).r;
  float damp = smoothstep(0.35, 0.75, 0.49 * stain + 0.16 * grit + 0.35 * runoff);
  float moss = damp * (1.0 - wear) * (1.0 - face);
  vec3 slate = diffuseColor.rgb * (0.77 + block * 0.23 + stain * 0.13 + wear * 0.18 - damp * 0.16);
  vec3 mortar = mix(slate * 0.47, vec3(0.047, 0.061, 0.029), moss * 0.87);
  float topFace = smoothstep(0.42, 0.89, worldNormal.y);
  diffuseColor.rgb = mix(slate * (0.81 - damp * 0.18), mix(mortar, slate, face), topFace);
  roughnessFactor = mix(roughnessFactor, 0.45, wear * face * 0.86);
  relief = 0.42 * mix(0.85, face, topFace) + grit * mix(0.21, 0.05, wear);
`;
const paper = /* glsl */`
  float fibres = texture2D(uSurfaceTile, vSurfacePosition.xy * vec2(1.1, 0.52)).b;
  float paperAge = smoothstep(0.33, 0.72, stain * 0.73 + fibres * 0.27);
  // Preserve the separate paper light and stain it in the same places as the diffuse texture.
  paperTint = mix(vec3(1.0, 0.96, 0.86), vec3(0.75, 0.64, 0.49), paperAge);
  diffuseColor.rgb *= paperTint;
  relief = grit * 0.12;
`;
const cloth = /* glsl */`
  vec3 weave = surfaceSample(vSurfacePosition * vec3(0.92, 0.77, 0.92), worldNormal);
  float bleached = smoothstep(0.32, 0.75, stain * 0.59 + weave.b * 0.41);
  vec3 dyed = diffuseColor.rgb * (0.72 + 0.32 * grit + 0.13 * weave.b);
  diffuseColor.rgb = mix(dyed, mix(dyed, vec3(0.30, 0.218, 0.135), 0.25), bleached);
  relief = weave.g * 0.46 + weave.b * 0.26;
`;
const bark = /* glsl */`
  vec3 cork = tex;
  float seam = 1.0 - smoothstep(0.012, 0.094, abs(cork.b - 0.42 + 0.17 * (cork.r - 0.5)));
  seam *= smoothstep(0.24, 0.64, tex.r + cork.g * 0.17);
  float scale = smoothstep(0.27, 0.76, cork.g * 0.64 + cork.r * 0.36);
  vec3 tint = mix(vec3(0.65, 0.41, 0.27), vec3(1.85, 1.45, 1.03), scale);
  vec3 cambium = diffuseColor.rgb * tint * (1.0 - seam * 0.55);
  float rootMoss = (1.0 - smoothstep(0.06, 1.02, vBarkHeight)) * smoothstep(0.39, 0.64, tex.r * 0.7 + cork.g * 0.3);
  float lichen = smoothstep(0.61, 0.83, cork.r * 0.65 + grit * 0.35) * (1.0 - seam);
  cambium = mix(cambium, vec3(0.071, 0.080, 0.045), lichen * 0.56);
  diffuseColor.rgb = mix(cambium, vec3(0.044, 0.071, 0.022) * (0.73 + grit * 0.57), rootMoss * 0.79);
  relief = 0.44 * scale + 0.25 * grit - 0.43 * seam;
`;
const bamboo = /* glsl */`
  vec3 fibre = tex;
  float sap = smoothstep(0.24, 0.82, fibre.b * 0.64 + fibre.r * 0.36);
  float age = smoothstep(0.59, 0.83, stain * 0.61 + grit * 0.39);
  vec3 rind = mix(vec3(0.043, 0.091, 0.021), vec3(0.177, 0.244, 0.068), sap);
  diffuseColor.rgb = mix(rind, vec3(0.194, 0.148, 0.054), age * 0.62);
  relief = 0.25 * fibre.b + 0.23 * grit;
`;
const leafBlade = /* glsl */`
  vec2 blade = vBambooUv;
  float line = abs(blade.x - 0.5);
  float midrib = 1.0 - smoothstep(0.014, 0.043 + fwidth(line), line);
  float vein = pow(0.5 + 0.5 * sin((blade.y * 12.0 - line * 1.85) * 6.2832), 10.0);
  vein *= 1.0 - smoothstep(0.026, 0.073, fwidth(blade.y));
  vec3 leaf = diffuseColor.rgb * (0.66 + 0.40 * blade.y + 0.17 * grit);
  diffuseColor.rgb = leaf + vec3(0.043, 0.062, 0.018) * (midrib + vein * 0.19);
  relief = midrib * 0.32 + vein * 0.15 + grit * 0.13;
`;
// Bedding follows the cliff across separate meshes. Narrow mineral seams
// break up in the grain, with lichen only on damp upward-facing ledges.
const boulder = /* glsl */`
  vec3 stone = vSurfacePosition;
  vec3 weather = surfaceSample(stone * 0.11, worldNormal);
  float layer = dot(stone, vec3(0.108, 0.86, -0.195)) + weather.r * 0.81 + tex.r * 0.14;
  float band = texture2D(uSurfaceTile, vec2(layer * 0.17, weather.g * 0.16)).r;
  float line = abs(fract(layer * 0.49) - 0.5);
  float split = (1.0 - smoothstep(0.003, 0.026 + fwidth(line), line)) * smoothstep(0.26, 0.68, weather.b);
  float quartz = (1.0 - smoothstep(0.0, 0.032, abs(weather.g + tex.b * 0.06 - 0.54))) * stain;
  float lichen = smoothstep(0.76, 0.98, worldNormal.y * 0.57 + weather.r * 0.52 + stain * 0.26 + grit * 0.12);
  vec3 rock = mix(vec3(0.061, 0.073, 0.093), vec3(0.21, 0.175, 0.135), smoothstep(0.28, 0.78, band));
  rock *= 0.53 + mineral * 0.76 + weather.g * 0.21;
  rock += vec3(0.116, 0.111, 0.093) * quartz;
  diffuseColor.rgb = mix(rock, vec3(0.064, 0.098, 0.032) * (0.42 + grit), lichen) * (1.0 - split * 0.74);
  relief = mineral * 0.53 + band * 0.54 - split * 0.81 + lichen * 0.27 + quartz * 0.12;
`;
// Rain tracks down carved faces. Hairline splits become deep chips in the soft strata.
const ruinStone = /* glsl */`
  vec3 pits = surfaceSample(p * 3.1, worldNormal);
  vec3 runs = surfaceSample(p * vec3(.91,.13,.91), worldNormal);
  float split = abs(tex.r + .064 * pits.g - .448);
  float fracture = (1. - smoothstep(.003,.018 + fwidth(split),split)) * smoothstep(.19,.62,runs.r);
  float pore = smoothstep(.64,.84,pits.g + .12 * tex.g);
  float wash = smoothstep(.24,.8,runs.b * .62 + runs.r * .38);
  float lichen = smoothstep(.55,.77,.42*runs.r + .35*tex.r + .23*pits.g + .14*max(0.,worldNormal.y));
  vec3 face = diffuseColor.rgb * stoneTint * (.56 + .52*wash + .29*pits.g);
  face = mix(face,vec3(.071,.091,.034)*(.38+grit),lichen*.87);
  diffuseColor.rgb = face * (1.-.81*fracture) * (1.-.59*pore);
  relief = .32*mineral + .33*pits.g - .73*fracture - .34*pore + .29*lichen;
`;
interface FinishSpec {
  scale: number;
  stretch: number;
  bump: number;
  height: string;
  color: string;
  roughness: number;
  metalness?: number;
  sunGlow?: number;
  shader?: string;
}
const finishes = {
  ...courtyardFinishes,
  ruinStone: { scale: .51, stretch: 1, bump: .026, height: 'mineral', color: '', shader: ruinStone, roughness: .91, sunGlow: .18 },
  stone: { scale: 0.46, stretch: 1, bump: 0.020, height: 'mineral', color: 'stoneTint', roughness: 0.78, sunGlow: 0.28 },
  boulder: { scale: 0.46, stretch: 1, bump: 0.033, height: 'mineral', color: '', shader: boulder, roughness: 0.86, sunGlow: 0.22 },
  gravel: { scale: 0.73, stretch: 1, bump: 0.015, height: 'grit', color: 'gravelTint', roughness: 0.90 },
  wood: { scale: 0.48, stretch: 0.45, bump: 0.013, height: 'grain', color: 'woodTint', roughness: 0.68, sunGlow: 0.42 },
  boards: { scale: 0.48, stretch: 0.45, bump: 0.011, height: 'grain', color: 'woodTint', roughness: 0.70, sunGlow: 0.36 },
  clay: { scale: 0.53, stretch: 1, bump: 0.009, height: 'mineral', color: 'clayTint', roughness: 0.50, metalness: 0.16, sunGlow: 0.52 },
  foliage: { scale: 0.85, stretch: 1, bump: 0.005, height: 'grit', color: 'leafTint', roughness: 0.64, sunGlow: 0.45 },
  terrain: { scale: 0.34, stretch: 1, bump: 0.045, height: 'mineral', color: 'stoneTint', roughness: 0.96 },
  track: { scale: 0.75, stretch: 1, bump: 0.030, height: 'grit', color: '', roughness: 0.96, shader: TRACK },
  lane: { scale: 0.65, stretch: 1, bump: 0.024, height: 'grit', color: '', roughness: 0.95, shader: DIRT },
  pavers: { scale: 0.62, stretch: 1, bump: 0.027, height: 'mineral', color: '', roughness: 0.76, sunGlow: 0.26, shader: PAVERS },
  villagePaving: { scale: .78, stretch: 1, bump: .062, height: 'mineral', color: '', roughness: .92, shader: VILLAGE_PAVING },
  flagstone: { scale: 0.55, stretch: 1, bump: 0.009, height: 'mineral', color: '', roughness: 0.74, sunGlow: 0.18, shader: flagstone },
  keepPaving: { scale: .37, stretch: 1, bump: .043, height: 'mineral', color: '', roughness: .76, shader: KEEP_PAVING },
  cryptPaving: { scale: .35, stretch: 1, bump: .041, height: 'mineral', color: '', roughness: .66, shader: CRYPT_PAVING },
  cavern: { scale: .28, stretch: 1, bump: .027, height: 'mineral', color: '', roughness: .68, shader: flagstone + BASALT_POOLS },
  throne: { scale: .35, stretch: 1, bump: .016, height: 'mineral', color: '', roughness: .54, metalness: .25, shader: OBSIDIAN },
  keepWall: { scale: .43, stretch: 1, bump: .021, height: 'mineral', color: '', roughness: .84, shader: WALL_SEEPAGE },
  kuroHall: { scale: .37, stretch: 1, bump: .045, height: 'mineral', color: '', roughness: .83, shader: KEEP_PAVING + KURO_HALL },
  kuroPath: { scale: .48, stretch: 1, bump: .046, height: 'mineral', color: '', roughness: .85, shader: KURO_PATH },
  kuroYard: { scale: .59, stretch: 1, bump: .042, height: 'mineral', color: '', roughness: .92, shader: PAVERS + KURO_YARD },
  wornPaving: { scale: 0.41, stretch: 1, bump: 0.013, height: 'mineral', color: '', roughness: 0.82, shader: wornPaving },
  tiles: { scale: 0.45, stretch: 1, bump: 0.016, height: 'mineral', color: '', roughness: 0.42, metalness: 0.22, sunGlow: 0.65, shader: TILES },
  sweptTiles: { scale: 0.45, stretch: 1, bump: 0.018, height: 'mineral', color: '', roughness: 0.40, metalness: 0.24, sunGlow: 0.68, shader: SWEPT_TILES },
  thatch: { scale: 0.43, stretch: 1, bump: 0.013, height: 'grit', color: '', roughness: 0.82, sunGlow: 0.36, shader: THATCH },
  siding: { scale: 0.42, stretch: 0.5, bump: 0.018, height: 'grain', color: '', roughness: 0.70, sunGlow: 0.38, shader: SIDING },
  plaster: { scale: 0.54, stretch: 1, bump: 0.008, height: 'grit', color: '', roughness: 0.76, sunGlow: 0.32, shader: PLASTER },
  masonry: { scale: 0.46, stretch: 1, bump: 0.036, height: 'mineral', color: '', roughness: 0.76, sunGlow: 0.30, shader: MASONRY },
  paper: { scale: 0.67, stretch: 1, bump: 0.003, height: 'grit', color: '', roughness: 0.88, sunGlow: 0.20, shader: paper },
  cloth: { scale: 0.42, stretch: 1, bump: 0.005, height: 'grit', color: '', roughness: 0.90, sunGlow: 0.24, shader: cloth },
  bark: { scale: 0.90, stretch: 0.35, bump: 0.018, height: 'grain', color: '', roughness: 0.76, sunGlow: 0.38, shader: bark },
  bamboo: { scale: 0.90, stretch: 0.32, bump: 0.006, height: 'grain', color: '', roughness: 0.36, metalness: 0.06, sunGlow: 0.55, shader: bamboo },
  leafBlade: { scale: 0.82, stretch: 1, bump: 0.002, height: 'grit', color: '', roughness: 0.44, sunGlow: 0.55, shader: leafBlade },
} satisfies Record<string, FinishSpec>;

/** what the buildings show in the text view, where the detailed finishes above are switched off */
const asciiFinishes: Partial<Record<keyof typeof finishes, string>> = {
  tiles: ASCII_TILES(false), sweptTiles: ASCII_TILES(true), clay: ASCII_MOTTLE, thatch: ASCII_THATCH,
  siding: ASCII_SIDING, plaster: ASCII_PLASTER, masonry: ASCII_MASONRY, wood: ASCII_WOOD, boards: ASCII_WOOD,
  keepPaving: ASCII_MOTTLE, cryptPaving: ASCII_MOTTLE, keepWall: ASCII_MASONRY,
  ruinStone: ASCII_MOTTLE, stone: ASCII_MOTTLE, boulder: ASCII_MOTTLE, wornPaving: ASCII_MOTTLE
};

export function surfaceMaterial(mat: THREE.MeshStandardMaterial, style: keyof typeof finishes, smooth?: 'mesh' | 'rounded') {
  const finish: FinishSpec = finishes[style], compile = mat.onBeforeCompile, cacheKey = mat.customProgramCacheKey();
  const stone = ['ruinStone','stone','flagstone','pavers','villagePaving','kuroPath','kuroYard','wornPaving','masonry','boulder','gravel','lane'].includes(style);
  const exposed = stone || style in courtyardFinishes || ['boards','wood','tiles','sweptTiles','terrain'].includes(style);
  const photos = style === 'pavers' || style === 'kuroYard' ? groundTextures('stone')
    : style === 'terrain' || style === 'track' || style === 'lane' ? groundTextures('forest') : undefined;
  const pattern = finish.shader ?? '', ascii = asciiFinishes[style] ?? '';
  const sunGlow = finish.sunGlow ?? 0;
  const finishMetal = finish.metalness ?? 0;
  const finishVarying = style === 'sweptTiles' ? 'varying vec2 vRoofPanelPosition;\n'
    : style === 'villagePaving' ? 'varying float vVillageEdge;\n'
    : style === 'lane' ? 'varying vec2 vLaneDistance;\n'
    : style === 'limewash' ? 'varying vec2 vRenderUV;\n'
    : style === 'bark' ? 'varying float vBarkHeight;\n'
    : style === 'leafBlade' ? 'varying vec2 vBambooUv;\n'
    : style === 'wornPaving' || style === 'kuroPath' ? 'varying float vPavingCentre;\n' : '';
  mat.onBeforeCompile = (sh, renderer) => {
    compile.call(mat, sh, renderer);
    if (style === 'terrain') {
      Object.assign(sh.uniforms,northMaps);
      sh.uniforms.uEclipseShade = eclipseShade;
      sh.uniforms.uMeadow = meadowMap;
      sh.uniforms.uMask = { value: grassMask() };
      sh.uniforms.uSiteArea = siteAreas;
      sh.uniforms.uSiteFade = siteFade;
      sh.uniforms.uSiteRock = siteRock;
    }
    sh.uniforms.uDetailedSurfaces = detailedSurfaces;
    sh.uniforms.uSurfaceTile = { value: surfaceNoise() };
    sh.uniforms.uSurfaceWeather = surfaceWeather;
    sh.uniforms.uSunDir = sunsetSunDir;
    if (photos) {
      sh.uniforms.uGroundColor = photos.color;
      sh.uniforms.uGroundDetail = photos.detail;
      sh.uniforms.uGroundReady = photos.ready;
    }
    const smoothVarying = smooth ? 'varying vec3 vSurfaceNormal;\n' : '';
    sh.vertexShader = `varying vec3 vSurfacePosition;
uniform float uDetailedSurfaces;
${smoothVarying}${finishVarying}${smooth === 'rounded' ? 'attribute vec3 aRoundedNormal;\n' : ''}
${style === 'bark' ? 'attribute float aBarkHeight;\n' : ''}` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${smooth === 'rounded' ? 'if (uDetailedSurfaces > 0.5) objectNormal = aRoundedNormal;' : ''}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        ${smooth ? 'vSurfaceNormal = normalize(transformedNormal);' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${style === 'sweptTiles' ? 'vRoofPanelPosition = position.xz;' : ''}
        ${style === 'bark' ? 'vBarkHeight = aBarkHeight;' : ''}
        ${style === 'leafBlade' ? 'vBambooUv = uv;' : ''}
        ${style === 'villagePaving' ? 'vVillageEdge = uv.x;' : ''}
        ${style === 'lane' ? 'vLaneDistance = uv;' : ''}
        ${style === 'limewash' ? 'vRenderUV = uv;' : ''}
        ${style === 'wornPaving' || style === 'kuroPath' ? 'vPavingCentre = modelMatrix[3].x;' : ''}
        vSurfacePosition = vec3(0.0);
        if (uDetailedSurfaces > 0.5 || ${ascii ? 'true' : 'false'}) {
          vec4 surfacePosition = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            surfacePosition = instanceMatrix * surfacePosition;
          #endif
          vSurfacePosition = (modelMatrix * surfacePosition).xyz;
        }`);
    sh.fragmentShader = `varying vec3 vSurfacePosition;
${smoothVarying}${finishVarying}
uniform float uDetailedSurfaces;
uniform sampler2D uSurfaceTile;
uniform vec3 uSurfaceWeather;
${style === 'terrain' ? northUniforms + MEADOW_PALETTE + VERGE_GLSL + siteGroundGLSL + 'uniform sampler2D uSiteRock;' : ''}
uniform vec3 uSunDir;
${photos ? 'uniform sampler2D uGroundColor; uniform sampler2D uGroundDetail; uniform float uGroundReady;' : ''}

vec3 surfaceSample(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(5.0));
  w /= w.x + w.y + w.z;
  vec2 scale = vec2(1.0, ${finish.stretch.toFixed(2)});
  return texture2D(uSurfaceTile, p.zy * scale).rgb * w.x
       + texture2D(uSurfaceTile, p.xz * scale + vec2(0.31, 0.62)).rgb * w.y
       + texture2D(uSurfaceTile, p.xy * scale + vec2(0.63, 0.27)).rgb * w.z;
}

vec3 surfaceRelief(vec3 n, float h, vec3 p) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 rx = cross(dy, n), ry = cross(n, dx);
  float det = dot(dx, rx);
  vec3 gradient = (dFdx(h) * rx + dFdy(h) * ry) * sign(det) / max(abs(det), 0.000001);
  return normalize(n - gradient / max(1.0, length(gradient) * 1.5));
}
${pattern || ascii ? FINISH_HELPERS : ''}
${ascii ? ASCII_HELPERS : ''}
` + sh.fragmentShader
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    if (uDetailedSurfaces > 0.5) {
      ${style === 'boulder' ? 'normal = normalize(mix(normal, vSurfaceNormal * faceDirection, 0.56));'
        : smooth ? 'normal = normalize(vSurfaceNormal * faceDirection);' : ''}
      vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
      vec3 p = vSurfacePosition * ${finish.scale.toFixed(2)};
      ${style === 'boards' ? `float board = vSurfacePosition.x / 0.29;
        float offset = fract(sin(floor(board) * 31.87) * 47.51);
        p += vec3(offset * 0.5, 0.0, offset);` : ''}
      ${style === 'terrain' ? 'vec3 tex = texture2D(uSurfaceTile, p.xz).rgb;' : 'vec3 tex = surfaceSample(p, worldNormal);'}
      float stain = smoothstep(0.25, 0.77, tex.r);
      float grit = smoothstep(0.28, 0.77, tex.g);
      float grain = smoothstep(0.23, 0.76, tex.b);
      float fissure = 1.0 - smoothstep(0.007, 0.053, abs(tex.r - 0.38));
      float mineral = stain * 0.53 + grit * 0.47 - fissure * 0.13;
      vec3 stoneTint = mix(vec3(0.37, 0.41, 0.47), vec3(1.24, 1.19, 1.05), mineral);
      vec3 gravelTint = mix(vec3(0.40, 0.35, 0.30), vec3(1.63, 1.39, 1.13), grit * (0.6 + 0.4 * stain));
      vec3 woodTint = mix(vec3(0.43, 0.31, 0.24), vec3(1.32, 1.15, 0.98), grain * 0.7 + stain * 0.3);
      vec3 clayTint = mix(vec3(0.39, 0.44, 0.53), vec3(1.07, 1.03, 0.96), mineral);
      vec3 leafTint = mix(vec3(0.68, 0.66, 0.62), vec3(1.14, 1.16, 1.07), grit);
      ${finish.color ? `diffuseColor.rgb *= ${finish.color};` : ''}
      ${style === 'terrain' ? `vec3 turf = meadowAt(vSurfacePosition.xz).rgb * (0.36 + 0.44 * stain);
        turf = mix(turf, vec3(0.016, 0.062, 0.020), smoothstep(0.55, 0.92, 1.0 - grit) * 0.30);
        diffuseColor.rgb = mix(turf * (0.78 + 0.44 * grit), diffuseColor.rgb, smoothstep(0.1, 0.75, vRock));` : ''}
      ${style === 'boards' ? `float joint = abs(fract(board + 0.5) - 0.5);
        float seam = smoothstep(0.013, 0.020 + fwidth(board), joint);
        diffuseColor.rgb *= mix(0.36, 0.86 + offset * 0.22, mix(1.0, seam, abs(worldNormal.y)));` : ''}
      float relief = ${finish.height};
      ${pattern}
      ${photos ? `vec2 groundUv = vSurfacePosition.xz / ${style === 'pavers' ? '2.0' : '3.2'};
      vec3 groundColor = texture2D(uGroundColor, groundUv).rgb;
      vec2 groundDetail = texture2D(uGroundDetail, groundUv).rg;
      float photoWeight = uGroundReady * smoothstep(0.35, 0.8, worldNormal.y);
      ${style === 'terrain' ? `photoWeight *= 1.0 - smoothstep(0.1, 0.75, vRock);
      groundColor = mix(groundColor * vec3(0.52, 0.69, 0.49), diffuseColor.rgb, 0.67);`
        : style === 'pavers' ? 'groundColor *= 0.84 + 0.24 * stain;'
        : style === 'kuroYard' ? 'groundColor *= .48; photoWeight *= .63*(1.-burial);'
        : style === 'track' ? 'photoWeight *= 0.27 * (1.0 - laidStone);' : 'photoWeight *= 0.38;'}
      diffuseColor.rgb = mix(diffuseColor.rgb, groundColor, photoWeight);
      relief = mix(relief, groundDetail.r, photoWeight);
      roughnessFactor = mix(roughnessFactor, groundDetail.g, photoWeight);` : ''}
      ${style === 'lane' ? `
        float margin = min(vLaneDistance.x,vLaneDistance.y);
        float edge = margin - (.07 + .49*weather.r + .18*grit + .21*(stones.r-.5));
        if (edge < 0.) discard;
        float worn = smoothstep(.0,.56,edge);
        vec3 verge = mix(vec3(.04,.027,.014),vec3(.057,.076,.025),moss+.33*stain);
        diffuseColor.rgb = mix(verge*(.62+.73*grit),diffuseColor.rgb*(.77+.22*stain),worn);
        relief += .28*gravel-.24*damp;` : ''}
      ${style === 'terrain' ? `vec4 cover = groundCover(vSurfacePosition.xz);
      float meadowCover = (1.-smoothstep(.1,.75,vRock)) * (1.-max(cover.r,max(cover.g,cover.b)));
      vec3 shade = meadowShade(vSurfacePosition.xz,uSurfaceTile);
      diffuseColor.rgb *= mix(vec3(1.),shade,dryMeadow(uSurfaceWeather.x)*meadowCover);
      float trampled = vergeWear(vSurfacePosition.xz, cover.a) * (1.0 - cover.g) * (1.0 - vRock);
      vec3 loam = mix(vec3(0.068, 0.042, 0.029), vec3(0.146, 0.103, 0.065), 0.56 * stain + 0.44 * grit);
      loam *= 0.56 + 0.52 * groundDetail.r + 0.39 * grit;
      diffuseColor.rgb = mix(diffuseColor.rgb, loam, smoothstep(0.08, 0.99, trampled) * 0.90);
      vec2 valley = vSurfacePosition.xz;
      vec2 lair=siteAt(valley);
      if(lair.x>0.) {
        vec2 block=vec2(mod(lair.y,2.),1.-floor(lair.y*.5));
        vec2 floorUV=abs(fract(valley*.103+.013*tex.rb)-.5);
        vec3 earth=texture2D(uSiteRock,.5*block+.019+.924*floorUV).rgb;
        float mud=clamp(lair.x*(.5+.67*stain+.23*grit),0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,earth*(.61+.42*groundDetail.r),mud);
        relief=mix(relief,dot(earth,vec3(.62))+.34*grit,mud);
      }
      // Exposed rock beyond the old basin. Project minerals along the
      // face to avoid stretching the turf texture down a near-vertical wall.
      if (vRock > .05 && dot(valley,valley) > 1755625.) {
        vec3 bedrock = surfaceSample(p*.36,worldNormal);
        float strata = .39*vSurfacePosition.y + .045*valley.x + .031*valley.y
                     + bedrock.r*.73 + .64*sin(valley.x*.23 + valley.y*.18);
        float fracture = 1.-smoothstep(.02,.14,abs(fract(strata)-.5));
        float frost = smoothstep(34.,75.,vSurfacePosition.y + 14.*bedrock.b)
                    * smoothstep(.18,.66,worldNormal.y + .28*(bedrock.r-.5));
        vec3 slab = mix(vec3(.025,.034,.047),vec3(.165,.153,.134),bedrock.g);
        slab *= .47+.74*bedrock.b-.16*fracture+.24*(grain-.5);
        slab = mix(slab,vec3(.68,.77,.86)*(.72+.4*grit),frost);
        float exposure = smoothstep(.15,.88,vRock);
        diffuseColor.rgb = mix(diffuseColor.rgb,slab,exposure);
        relief = mix(relief,bedrock.g + .36*grit - .18*fracture,exposure);
      }
      if (valley.y < -1080. && abs(valley.x) < 165.) {
        float extent = mix(19.,122.,smoothstep(1250.,1310.,-valley.y));
        float ash = smoothstep(1150.,1216.,-valley.y)*(1.-smoothstep(extent,extent+28.,abs(valley.x)));
        vec3 dirt = texture2D(uGroundColor,groundUv + .023*tex.rb).rgb;
        vec3 gritMap = texture2D(uSurfaceTile, valley*.082).rgb;
        float chips = dot(dirt,vec3(.34,.55,.11));
        float edge = vTrack + (gritMap.r-.5)*1.55 + (grain-.5)*.6 + (grit-.5)*.42;
        float bed = 1.-smoothstep(2.05,3.65,edge);
        float rut = (1.-smoothstep(.045,.29,abs(vTrack-1.02+(gritMap.b-.5)*.29))) * (.2+.8*gritMap.r);
        float puddle = smoothstep(.61,.74,gritMap.r*.65+gritMap.b*.23+rut*.37+groundDetail.r*.16);
        vec3 shale = vec3(.078,.079,.088)*(.24+.81*mineral+.48*grain+chips*3.3);
        shale *= mix(vec3(.54,.45,.4),vec3(1.18,1.26,1.35),gritMap.b);
        vec3 soil = texture2D(uGroundColor, groundUv*1.67+gritMap.rg*.023).rgb;
        vec3 clay = vec3(.19,.102,.054)*(.16+chips*3.8+.46*groundDetail.r+.53*grit);
        clay *= (.62 + 1.6*soil.r + .35*grain);
        shale *= (.55 + 1.75*soil.g + .25*gritMap.g);
        clay *= (.69+.54*gritMap.g)*(1.-rut*.55)*(1.-puddle*.56);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb,shale,ash),clay,bed);
        float occlusion = texture2D(uEclipseShade, (valley+vec2(160.,1400.))/320.).r;
        diffuseColor.rgb *= 1.-occlusion;
        float region = max(ash,bed);
        relief = mix(relief,groundDetail.r*1.28+.37*mineral+soil.g*.54-.37*rut,region);
        roughnessFactor = mix(roughnessFactor,.86-.39*puddle+.24*occlusion,region);
        ${trailFinish}
      }` : ''}
      roughnessFactor = clamp(min(roughnessFactor, ${finish.roughness.toFixed(2)}) + (0.5 - relief) * 0.18, 0.24, 0.98);
      metalnessFactor = ${finishMetal > 0 ? `max(metalnessFactor, ${finishMetal.toFixed(2)})` : '0.0'};
      ${exposed ? `
      // Rain darkens the porous face first. Water collects in shallow hollows,
      // smoothing the micro-normal while leaving dry ridges and chipped edges.
      float soak = max(uSurfaceWeather.x * .75, uSurfaceWeather.y);
      if (soak > .001) {
        vec2 paving = vSurfacePosition.xz;
        vec2 patchNoise = texture2D(uSurfaceTile, paving * .084).rg;
        float depression = .62*patchNoise.r + .22*patchNoise.g + .16*(1.-relief);
        float top = smoothstep(.44,.98,worldNormal.y);
        float film = top * soak * smoothstep(.38,.70,depression);
        float wet = soak * (.22 + .48*top) + .3*film;
        diffuseColor.rgb *= mix(vec3(1.),vec3(.44,.49,.56), wet);
        roughnessFactor = mix(roughnessFactor, .35 - .12*film, wet);
        relief = mix(relief,.5,film*.68);
        ${stone ? `
        // Each cell has its own impact clock, so the ring travels across joints.
        vec2 cell = paving * 2.6;
        vec2 seed = fract(sin(mat2(32.1,17.7,48.6,97.3)*floor(cell))*4375.6);
        float age = fract(uSurfaceWeather.z * 1.53 + seed.y);
        float dist = length(fract(cell) - .32 - seed*.36);
        float ring = 1. - smoothstep(.015,.075,abs(dist-.30*age));
        ring *= (1.-age) * film * uSurfaceWeather.x * smoothstep(.34,.74,seed.x);
        totalEmissiveRadiance += vec3(.09,.16,.22)*ring;
        relief += .12*ring;
        ` : ''}
      }` : ''}
      ${style === 'villagePaving' || style === 'lane' ? `
      float detailFade = 1.-smoothstep(29.,56.,length(vViewPosition));
      normal = normalize(mix(normal, surfaceRelief(normal,relief*${finish.bump.toFixed(3)},-vViewPosition),detailFade));` :
      `if (dot(vViewPosition, vViewPosition) < 1600.0) normal = surfaceRelief(normal, relief * ${finish.bump.toFixed(3)}, -vViewPosition);`}
    }${ascii ? ` else {
      vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
      ${ascii}
    }` : ''}`);
    if (sunGlow > 0) {
      // Shadow-aware warm mid-afternoon sheen & sunlight rim on sunlit building and tree surfaces in Mode T.
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (uDetailedSurfaces > 0.5) {
        float sunLit = smoothstep(0.02, 0.24, length(reflectedLight.directDiffuse));
        vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        float sunSide = smoothstep(-0.15, 0.65, dot(geometryNormal, sunV));
        float fres = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 2.3);
        reflectedLight.directSpecular += vec3(1.0, 0.86, 0.58) * fres * sunSide * sunLit * ${(sunGlow * 1.25).toFixed(2)};
        reflectedLight.directDiffuse += reflectedLight.directDiffuse * vec3(0.24, 0.16, 0.05) * sunSide * ${(sunGlow * 0.85).toFixed(2)};
      }`);
    }
    if (ascii.includes('asciiLift')) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', 'vec3 asciiLift = vec3(0.0);\n#include <map_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += asciiLift;');
    }
    if (style === 'paper') {
      // The paper light uses an emissive map, applied after the normal and diffuse weathering.
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', 'vec3 paperTint = vec3(1.0);\n#include <map_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= paperTint;');
    }
  };
  mat.customProgramCacheKey = () => `${cacheKey}|surface:${style}:${smooth ?? ''}`;
  return mat;
}
