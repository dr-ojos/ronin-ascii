// Architecture and animated surfaces shared by the dungeon and the local portal viewer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CLS, M, tagMat } from './materials';
import { seeded } from './map';

export type PortalRole = 'overworld' | 'retreat' | 'victory';
export interface PortalPalette {
  tones: readonly [number, number, number];
  stone?: 'white' | 'crimson';
}

export const PORTAL_PALETTES = {
  ironMaldito: { tones: [0x510507, 0xff3a08, 0xffb335] },
  iron: { tones: [0x192056, 0x00c7e9, 0x94ffff] },
  senorCripta: { tones: [0x3b1278, 0x9b4dff, 0x8af6ff] },
  enma: { tones: [0x560a14, 0xff3735, 0xffc190], stone: 'crimson' },
  yukiOnna: { tones: [0x575b65, 0xe8e6de, 0xfffdf4], stone: 'white' },
  kagutsuchi: { tones: [0x521d08, 0xff7b24, 0xfff099] },
  mordrath: { tones: [0x37101b, 0xff5214, 0x51ffde] },
  shuten: { tones: [0x4e0810, 0xe8283c, 0xffc864], stone: 'crimson' },
  daimyoHueso: { tones: [0x0e4432, 0x4ef5a8, 0xe6ffe8] },
  kuro: { tones: [0x4a0810, 0xe82838, 0xffd27a] },
  victory: { tones: [0x146648, 0x4ef5a8, 0xfff2a6] }
} as const satisfies Record<string, PortalPalette>;

const SILL = 0.38;
const PROFILES = {
  overworld: { halfWidth: 1.40, spring: 3.04, rise: 1.19, pier: 0.66, depth: 0.92, stones: 9 },
  retreat: { halfWidth: 1.42, spring: 2.90, rise: 1.57, pier: 0.69, depth: 1.06, stones: 9 },
  victory: { halfWidth: 1.37, spring: 2.82, rise: 1.46, pier: 0.57, depth: 0.82, stones: 11 }
} satisfies Record<PortalRole, {
  halfWidth: number; spring: number; rise: number; pier: number; depth: number; stones: number;
}>;

type Profile = (typeof PROFILES)[PortalRole];
type Point2 = readonly [number, number];

const noise3 = /* glsl */`
  float portalHash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.13, 0.27, 0.41)) * 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float portalNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(portalHash(i), portalHash(i + vec3(1,0,0)), f.x),
          mix(portalHash(i + vec3(0,1,0)), portalHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(portalHash(i + vec3(0,0,1)), portalHash(i + vec3(1,0,1)), f.x),
          mix(portalHash(i + vec3(0,1,1)), portalHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

function carvedMaterial(color: number, roughness: number, metalness: number, patina: number) {
  const mat = M(color, { roughness, metalness });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uPortalPatina = { value: new THREE.Color(patina) };
    shader.vertexShader = 'varying vec3 vCarving;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvCarving = position;'
    );
    shader.fragmentShader = `varying vec3 vCarving;
uniform vec3 uPortalPatina;
${noise3}` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float strata = portalNoise(vCarving * vec3(4.5, 10.0, 5.0));
        float grain = portalNoise(vCarving * 53.0);
        float weather = portalNoise(vCarving * 4.2 + strata * 0.48);
        float splits = portalNoise(vCarving * 7.5 + vec3(strata * 0.30));
        float veins = (1.0 - smoothstep(0.012, 0.050 + fwidth(splits), abs(splits - 0.47)))
          * smoothstep(0.47, 0.72, weather);
        float pits = smoothstep(0.70, 0.94, grain);
        diffuseColor.rgb *= 0.73 + 0.31 * strata + 0.21 * grain - 0.51 * veins - 0.24 * pits;
        diffuseColor.rgb = mix(diffuseColor.rgb, uPortalPatina, smoothstep(0.52, 0.84, weather) * 0.53);
        float surfaceHeight = 0.22 * strata + 0.16 * grain - 0.14 * veins - 0.12 * pits;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + 0.25 * (weather - 0.5) + 0.13 * pits, 0.12, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
        vec3 rx = cross(dpdy, normal), ry = cross(normal, dpdx);
        float det = dot(dpdx, rx);
        vec3 grad = sign(det) * (dFdx(surfaceHeight) * rx + dFdy(surfaceHeight) * ry);
        normal = normalize(max(abs(det), 1e-8) * normal - 0.025 * grad);`);
  };
  return tagMat(mat, CLS.ground);
}

const materials = {
  overworld: {
    stone: carvedMaterial(0x535565, 0.84, 0.10, 0x696551),
    trim: carvedMaterial(0x373d45, 0.77, 0.14, 0x514e42),
    metal: carvedMaterial(0xa67d47, 0.47, 0.51, 0x456553),
  },
  white: {
    stone: carvedMaterial(0xc1bcb2, 0.70, 0.06, 0x8a8e9c),
    trim: carvedMaterial(0x86848d, 0.65, 0.12, 0xa4a8ae),
    metal: carvedMaterial(0xcabda7, 0.38, 0.51, 0x8c939d),
  },
  crimson: {
    stone: carvedMaterial(0x544247, 0.74, 0.12, 0x583135),
    trim: carvedMaterial(0x35242a, 0.64, 0.22, 0x662c30),
    metal: carvedMaterial(0xb18152, 0.48, 0.56, 0x613d30),
  },
  retreat: {
    stone: carvedMaterial(0x505362, 0.79, 0.12, 0x626474),
    trim: carvedMaterial(0x3d272d, 0.51, 0.24, 0x542c2b),
    metal: carvedMaterial(0xbd9059, 0.42, 0.57, 0x6d4a33),
  },
  victory: {
    stone: carvedMaterial(0x466961, 0.69, 0.19, 0x719283),
    trim: carvedMaterial(0x253b39, 0.58, 0.24, 0x4a6e62),
    metal: carvedMaterial(0xe2bc74, 0.36, 0.53, 0x937554),
  }
};

function polygon(points: readonly Point2[]) {
  const shape = new THREE.Shape();
  const [first, ...rest] = points;
  shape.moveTo(...first);
  for (const point of rest) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

function extrusion(points: readonly Point2[], depth: number, bevel: number, z: number) {
  return new THREE.ExtrudeGeometry(polygon(points), {
    depth, steps: 1, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1
  }).translate(0, 0, z - depth / 2);
}

function archPoint({ halfWidth, spring, rise }: Profile, angle: number, offset: number): Point2 {
  return [(halfWidth + offset) * Math.cos(angle), spring + (rise + offset) * Math.sin(angle)];
}

function archBand(profile: Profile, start: number, end: number, inner: number, outer: number, segments: number) {
  const points: Point2[] = [];
  for (let i = 0; i <= segments; i++) points.push(archPoint(profile, THREE.MathUtils.lerp(start, end, i / segments), inner));
  for (let i = segments; i >= 0; i--) points.push(archPoint(profile, THREE.MathUtils.lerp(start, end, i / segments), outer));
  return points;
}

function masonry(
  group: THREE.Group, role: PortalRole, profile: Profile, stoneFinish: PortalPalette['stone'],
  rune: THREE.Material, crystal: THREE.Material
) {
  const { stone, trim, metal } = materials[stoneFinish ?? role];
  const { halfWidth, spring, rise, pier, depth, stones } = profile;
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const list = batches.get(material) ?? [];
    list.push(geometry.index ? geometry.toNonIndexed() : geometry);
    if (geometry.index) geometry.dispose();
    batches.set(material, list);
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, radius = 0.035) =>
    add(new RoundedBoxGeometry(w, h, d, 1, radius).translate(x, y, z), material);
  const plate = (points: readonly Point2[], d: number, bevel: number, z: number, material: THREE.Material) =>
    add(extrusion(points, d, bevel, z), material);
  const diamond = (x: number, y: number, w: number, h: number, z: number, material: THREE.Material) =>
    plate([[x, y - h], [x + w, y], [x, y + h], [x - w, y]], 0.035, 0.012, z, material);

  // Two stone courses leave a walkable sill between the buttresses.
  box(5.22, 0.21, 2.85, 0, 0.065, 0, trim, 0.07);
  box(4.68, 0.18, 2.29, 0, 0.22, 0, stone, 0.055);
  box(2.93, 0.09, 1.65, 0, 0.335, 0, trim);
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + pier * 0.5);
    box(pier + 0.58, 0.25, depth + 0.65, x, 0.42, 0, trim, 0.065);
    box(pier + 0.33, 0.17, depth + 0.35, x, 0.60, 0, metal);
    box(pier + 0.28, 0.27, depth + 0.30, x, 0.78, 0, stone, 0.065);
    box(pier - 0.052, spring - 0.86, depth, x, (spring + 0.86) / 2, 0, stone, 0.045);
    box(pier + 0.19, 0.15, depth + 0.17, x, spring - 0.079, 0, trim);
    const outer = side * (halfWidth + pier);
    if (role === 'victory') {
      plate([[outer, 0.77], [outer + side * 0.55, 0.94], [outer + side * 0.62, 1.62],
        [outer + side * 0.38, 2.72], [outer, 2.20]], depth * 0.66, 0.045, 0, trim);
    } else if (role === 'overworld') {
      plate([[outer - side * 0.02, 0.80], [outer + side * 0.43, 0.84], [outer + side * 0.36, 1.46],
        [outer + side * 0.06, 1.96]], depth * 0.78, 0.035, side * 0.18, stone);
    }

    for (const face of [-1, 1]) {
      const z = face * depth / 2;
      plate([[x - 0.23, 1.08], [x + 0.23, 1.08], [x + 0.24, spring - 0.32],
        [x, spring - 0.15], [x - 0.24, spring - 0.32]], 0.075, 0.020, z, metal);
      plate([[x - 0.165, 1.19], [x + 0.165, 1.19], [x + 0.17, spring - 0.39],
        [x, spring - 0.26], [x - 0.17, spring - 0.39]], 0.052, 0.012, z + face * 0.055, trim);
      const innerRail = side * (halfWidth + 0.067);
      box(0.046, spring - 0.84, 0.044, innerRail, (spring + 0.84) / 2, z + face * 0.056, metal, 0.009);
      for (let j = 0; j < 3; j++) {
        const y = (spring + 0.72) * 0.5 + (j - 1) * 0.44;
        diamond(x, y, 0.111, 0.165, z + face * 0.082, metal);
        diamond(x, y, 0.063, j === 1 ? 0.106 : 0.076, z + face * 0.110, rune);
      }
      diamond(x, 1.29, 0.048, 0.055, z + face * 0.093, stone);
    }
  }

  // Chamfered, individually jointed voussoirs and a thin inlaid arch moulding.
  for (let i = 0; i < stones; i++) {
    const start = Math.PI * i / stones + 0.021, end = Math.PI * (i + 1) / stones - 0.021;
    const chipped = role === 'overworld' && stoneFinish !== 'white';
    const variation = chipped ? Math.sin(i * 3.4) * 0.072 : 0;
    plate(archBand(profile, start, end, 0.02, pier + variation, 5), depth, 0.028, 0, i % 4 === 0 ? trim : stone);
    if (i !== Math.floor(stones / 2)) {
      const a = (start + end) / 2;
      const [x, y] = archPoint(profile, a, pier * 0.59);
      const pin = new THREE.CylinderGeometry(0.045, 0.055, 0.06, 6).rotateX(Math.PI / 2);
      add(pin.clone().translate(x, y, depth * 0.53), metal);
      add(pin.translate(x, y, -depth * 0.53), metal);
    }
  }
  for (const face of [-1, 1]) {
    plate(archBand(profile, 0, Math.PI, 0.044, 0.114, 36), 0.085, 0.014, face * (depth / 2 + 0.02), metal);
    if (role !== 'overworld') {
      plate(archBand(profile, 0.035, Math.PI - 0.035, pier - 0.114, pier - 0.067, 32),
        0.07, 0.010, face * (depth / 2 + 0.025), metal);
    }
    for (const x of [-0.94, -0.47, 0, 0.47, 0.94]) diamond(x, 0.266, 0.08, 0.035, face * 1.154, rune);
  }

  const crown = spring + rise;
  if (role === 'overworld' && stoneFinish === 'white') {
    plate([[-2.43, crown + 0.42], [-1.72, crown + 0.44], [-0.85, crown + 0.61], [0, crown + 0.96],
      [0.85, crown + 0.61], [1.72, crown + 0.44], [2.43, crown + 0.42], [2.20, crown + 0.21],
      [1.22, crown + 0.27], [0, crown + 0.49], [-1.22, crown + 0.27], [-2.20, crown + 0.21]], 1.03, 0.065, 0, stone);
    plate([[-1.59, crown + 0.52], [-0.72, crown + 0.69], [0, crown + 0.98], [0.72, crown + 0.69],
      [1.59, crown + 0.52], [1.32, crown + 0.46], [0, crown + 0.82], [-1.32, crown + 0.46]], 1.14, 0.025, 0, metal);
  } else if (role === 'overworld') {
    const lintel: Point2[] = [[-2.64, crown + 0.38], [-2.5, crown + 0.74], [-1.57, crown + 0.58],
      [-0.58, crown + 0.58], [-0.31, crown + 0.29], [-0.55, crown + 0.12],
      [-1.67, crown + 0.16], [-2.31, crown + 0.24]];
    plate(lintel, 1.24, 0.06, 0, trim);
    plate(lintel.map(([x, y]) => [-x, y + 0.06 * (1 + x)]), 1.24, 0.065, 0, trim);
    const cap: Point2[] = [[-2.69, crown + 0.77], [-2.55, crown + 0.89], [-1.68, crown + 0.73],
      [-0.48, crown + 0.72], [-0.61, crown + 0.59], [-1.59, crown + 0.59], [-2.5, crown + 0.71]];
    plate(cap, 1.39, 0.037, 0, stone);
    plate(cap.map(([x, y]) => [-x, y + 0.06 * (1 + x)]), 1.39, 0.037, 0, stone);
    if (stoneFinish === 'crimson') {
      for (const side of [-1, 1]) {
        plate([[1.58 * side, crown + 0.53], [2.05 * side, crown + 0.71], [2.36 * side, crown + 1.12],
          [2.48 * side, crown + 0.72], [2.38 * side, crown + 0.35]], 0.87, 0.043, 0, trim);
      }
    }
  } else if (role === 'retreat') {
    plate([[-0.66, crown + 0.30], [-0.51, crown + 0.75], [0, crown + 1.04], [0.51, crown + 0.75],
      [0.66, crown + 0.30], [0, crown + 0.03]], 1.19, 0.055, 0, trim);
  } else {
    for (const side of [-1, 1]) {
      plate([[side * 0.07, crown + 0.33], [side * 0.76, crown + 0.44], [side * 1.13, crown + 0.84],
        [side * 0.62, crown + 0.72], [side * 0.26, crown + 0.87]], 0.70, 0.038, 0, metal);
    }
  }

  for (const face of [-1, 1]) {
    const y = crown + 0.42, z = face * (depth / 2 + 0.15);
    diamond(0, y, role === 'victory' ? 0.38 : 0.31, 0.40, z, metal);
    diamond(0, y, 0.22, 0.30, z + face * 0.040, trim);
    add(new THREE.OctahedronGeometry(1).scale(0.16, 0.25, 0.15).rotateY(0.22 * face)
      .translate(0, y, z + face * 0.12), crystal);
  }

  for (const [material, geometries] of batches) {
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) throw new Error('Failed to merge portal masonry geometry');
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = material !== rune && material !== crystal;
    mesh.receiveShadow = mesh.castShadow;
    group.add(mesh);
  }
}

function portalShader(uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, transparent = false) {
  return tagMat(new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms },
    vertexShader, fragmentShader, transparent,
    depthWrite: !transparent,
    blending: transparent ? THREE.AdditiveBlending : THREE.NormalBlending
  }), transparent ? CLS.fx : CLS.light);
}

const surfaceVertex = /* glsl */`
  varying vec2 vField;
  #include <fog_pars_vertex>
  void main() {
    vField = position.xy;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

function veil(profile: Profile, uniforms: Record<string, THREE.IUniform>) {
  const { halfWidth, spring, rise } = profile;
  const overlap = 0.042;
  const points: Point2[] = [[-halfWidth - overlap, SILL], [halfWidth + overlap, SILL]];
  for (let i = 0; i <= 48; i++) points.push(archPoint(profile, i * Math.PI / 48, overlap));
  const mat = portalShader({
    ...uniforms,
    uShape: { value: new THREE.Vector4(halfWidth, spring, rise, SILL) }
  }, surfaceVertex, /* glsl */`
    varying vec2 vField;
    uniform vec3 uDeep, uColor, uGlint;
    uniform vec4 uShape;
    uniform float uTime;
    #include <fog_pars_fragment>
    ${noise3}
    void main() {
      float x = vField.x / uShape.x;
      float y = (vField.y - uShape.w) / (uShape.y + uShape.z - uShape.w);
      float border = 1.0 - length(vec2(x, max(0.0, vField.y - uShape.y) / uShape.z));
      float edge = min(border, (vField.y - uShape.w) * 0.81);
      vec2 p = vec2(x * 1.12, (y - 0.49) * 2.17);
      p.x *= gl_FrontFacing ? 1.0 : -1.0;
      float r = length(p);
      float t = uTime * 0.54;
      float a = atan(p.y, p.x + 1e-5);
      float cloud = portalNoise(vec3(p * 3.1 - vec2(0.0, t * 0.52), t * 0.16));
      float fine = portalNoise(vec3(p * 12.0 + cloud * 0.55, t * 0.26));
      float drift = portalNoise(vec3(p * 5.5 + vec2(t * 0.12, -t * 0.28), 6.7));
      float twist = a * 3.0 + 11.0 * r + t * 1.8 + cloud * 2.9;
      float ribbon = pow(0.5 + 0.5 * sin(twist), 4.0) * (0.22 + 0.78 * drift);
      float silks = pow(0.5 + 0.5 * sin(twist * 3.0 + fine * 2.0 + 0.6), 12.0);
      silks *= smoothstep(0.23, 0.74, drift) * (1.0 - smoothstep(0.58, 1.14, r));
      float hollow = smoothstep(0.08, 0.54, r);
      float halo = exp(-max(0.0, edge) * 10.0) * (0.21 + 0.79 * drift);
      float wire = 1.0 - smoothstep(0.002, 0.016 + fwidth(edge), abs(edge - 0.021 - cloud * 0.028));
      float veil = smoothstep(0.31, 0.82, cloud * 0.64 + fine * 0.36);
      vec3 col = uDeep * (0.24 + veil * 0.94) + uColor * (0.008 + veil * 0.084);
      col += uColor * (hollow * (ribbon * 0.61 + silks * 0.27) + halo * 0.48 + wire * 0.43);
      col += uGlint * (wire * (0.07 + 0.27 * fine) + silks * ribbon * hollow * 0.22);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `);
  return new THREE.Mesh(new THREE.ShapeGeometry(polygon(points)), mat);
}

function motes(profile: Profile, uniforms: Record<string, THREE.IUniform>) {
  const random = seeded(907);
  const positions = new Float32Array(52 * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = random();
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = portalShader({
    ...uniforms,
    uWidth: { value: profile.halfWidth },
    uTop: { value: profile.spring + profile.rise }
  }, /* glsl */`
    uniform float uTime, uWidth, uTop;
    varying float vFade, vTint;
    #include <fog_pars_vertex>
    void main() {
      vec3 seed = position;
      float life = fract(seed.y + uTime * (0.12 + seed.z * 0.10));
      float angle = seed.x * 6.283 + life * (1.1 + seed.z);
      float radius = 0.50 + seed.z * 0.62 + life * 0.15;
      vec3 p = vec3(cos(angle) * radius * uWidth, 0.45 + life * uTop, sin(angle) * radius * 0.81);
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_PointSize = clamp((65.0 + seed.z * 72.0) / max(1.0, -mvPosition.z), 1.0, 12.0);
      vFade = sin(life * 3.1416) * (0.37 + 0.63 * seed.z);
      vTint = seed.x;
      #include <fog_vertex>
    }
  `, /* glsl */`
    uniform vec3 uColor, uGlint;
    varying float vFade, vTint;
    #include <fog_pars_fragment>
    void main() {
      float radius = length(gl_PointCoord - 0.5) * 2.0;
      float alpha = pow(max(0.0, 1.0 - radius), 2.7) * vFade;
      gl_FragColor = vec4(mix(uColor, uGlint, vTint * vTint + (1.0 - vTint) * 0.2), alpha * 0.87);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #ifdef USE_FOG
        gl_FragColor.a *= 1.0 - smoothstep(12.0, 90.0, vFogDepth);
      #endif
    }
  `, true);
  const points = new THREE.Points(geometry, mat);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, profile.spring * 0.65, 0), profile.spring);
  return points;
}

function beacon(uniforms: Record<string, THREE.IUniform>, base: number) {
  const mat = portalShader(uniforms, /* glsl */`
    varying vec2 vBeam;
    #include <fog_pars_vertex>
    void main() {
      vBeam = uv;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `, /* glsl */`
    varying vec2 vBeam;
    uniform vec3 uColor, uGlint;
    uniform float uTime;
    #include <fog_pars_fragment>
    void main() {
      float y = vBeam.y;
      float rays = 0.65 + 0.35 * sin(vBeam.x * 50.2655 + y * 9.0 - uTime * 0.7);
      float envelope = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.1, 1.0, y));
      gl_FragColor = vec4(mix(uColor, uGlint, rays * 0.24), envelope * rays * 0.18);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #ifdef USE_FOG
        gl_FragColor.a *= 1.0 - smoothstep(70.0, 210.0, vFogDepth);
      #endif
    }
  `, true);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.45, 19, 20, 1, true), mat);
  beam.position.y = base + 9.5;
  return beam;
}

export interface PortalVisual {
  group: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

export function buildPortalGateway(
  parent: THREE.Object3D, x: number, y: number, z: number, rotation: number, role: PortalRole, palette: PortalPalette
): PortalVisual {
  const group = new THREE.Group();
  group.name = `dungeon-portal-${role}`;
  group.position.set(x, y, z);
  group.rotation.y = rotation;
  const profile = PROFILES[role];
  const colors = palette.tones;
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color(colors[0]) },
    uColor: { value: new THREE.Color(colors[1]) },
    uGlint: { value: new THREE.Color(colors[2]) }
  };
  const rune = tagMat(M(colors[1], { emissive: colors[1], emissiveIntensity: 0.92, roughness: 0.46 }), CLS.light);
  const crystal = tagMat(M(colors[2], { emissive: colors[1], emissiveIntensity: 0.41, roughness: 0.29, metalness: 0.2 }), CLS.light);
  masonry(group, role, profile, role === 'overworld' ? palette.stone : undefined, rune, crystal);
  const field = veil(profile, uniforms);
  const particles = motes(profile, uniforms);
  const landmark = role === 'overworld' ? beacon(uniforms, profile.spring + profile.rise + 0.75) : null;
  group.add(field, particles);
  if (landmark) group.add(landmark);
  parent.add(group);

  return {
    group,
    update(time) {
      uniforms.uTime.value = time;
      rune.emissiveIntensity = 0.88 + Math.sin(time * 1.8) * 0.12;
    },
    dispose() {
      group.removeFromParent();
      for (const object of group.children as (THREE.Mesh | THREE.Points)[]) object.geometry.dispose();
      for (const material of [rune, crystal, field.material, particles.material, landmark?.material]) material?.dispose();
    }
  };
}
