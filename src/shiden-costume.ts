import * as THREE from 'three';
import { HangingCloth, type Capsule } from './cloth';
import { ARMORED_HILT_RADIUS } from './armored-grip';
import { spray, type SprayOpts } from './particles';
import { BLADE_PROFILE, mesh, openCyl } from './samurai';
import type { TailoredPalette } from './jin-outfit';
import { weather } from './weathering';
import { blueSteel } from './shiden-steel';
import { CLS, tagMat } from './materials';

/** The red-portal boss wears its plume burning, its ice reflection frozen, the wanderer's fire
 *  reflection is all embers (shiden-boss.ts). */
export type ShidenVariant = 'neon' | 'crimson' | 'flame' | 'ice' | 'ember';

const TAU = Math.PI * 2;
const { lerp, smoothstep } = THREE.MathUtils;

export const shidenPalette: TailoredPalette = {
  shirt: 0x182145, collar: 0x313e67, coat: 0x142041, lining: 0x30488f, facing: 0x435488,
  lapel: 0x283761, hood: 0x131b32, hoodEdge: 0x374671, cuff: 0x263b65,
  pants: 0x15182d, forearm: 0x243560, boot: 0x10172c, sole: 0x111628, welt: 0x364977, lace: 0x4b5581,
};

function fabricTexture(hemmed: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = hemmed ? 256 : 128;
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.fillStyle = '#d8d6d4';
  ctx.fillRect(0, 0, width, height);
  // Broken twill ribs and slubs in the warp, with sufficient contrast to survive mipmapping.
  for (let y = 0; y < height; y += 2) {
    ctx.fillStyle = y % 4 ? '#b6b4b2' : '#e0dedd';
    for (let x = -4; x < width; x += 8) ctx.fillRect(x + (y % 8), y, 4, 1);
  }
  for (let x = 0; x < width; x += 3) {
    ctx.fillStyle = x % 5 ? '#00000015' : '#ffffff49';
    ctx.fillRect(x, 0, 1, height);
    ctx.fillStyle = '#514a432b';
    ctx.fillRect(x, (x * 73) % height, 2, 7 + x % 12);
  }
  if (hemmed) {
    const dye = ctx.createLinearGradient(0, 0, width, 0);
    dye.addColorStop(0, '#3c150a75');
    dye.addColorStop(0.15, '#2a030b46');
    dye.addColorStop(0.43, '#ffffff00');
    dye.addColorStop(0.76, '#29071130');
    dye.addColorStop(1, '#3c150a68');
    ctx.fillStyle = dye;
    ctx.fillRect(0, 0, width, height);
    for (const x of [5, width - 7]) {
      ctx.fillStyle = '#3a191750';
      ctx.fillRect(x - 1, 0, 4, height);
      ctx.fillStyle = '#fdf0d4a0';
      for (let y = 0; y < height; y += 7) ctx.fillRect(x, y, 1.5, 3);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (!hemmed) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(4, 3);
  }
  const bump = map.clone();
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;
  return { map, bumpMap: bump };
}

let twill: ReturnType<typeof fabricTexture> | undefined;
let ribbon: ReturnType<typeof fabricTexture> | undefined;

export function finishShidenCloth(mat: THREE.MeshStandardMaterial) {
  mat.roughness = 0.97;
  mat.metalness = 0;
  mat.userData.illustrated = true;
  twill ??= fabricTexture(false);
  Object.assign(mat, twill, { bumpScale: 0.012 });
}

function fabric(color: number) {
  const mat = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide });
  finishShidenCloth(mat);
  return mat;
}

const TAIL_COLS = 7, TAIL_ROWS = 21;

/** Cross section of a folded textile band, with a stitched edge and a forked cut at the end. */
function stripRest(points: number[][], width: number, twist: number, cut: boolean) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const center = new THREE.Vector3(), tangent = center.clone(), across = center.clone(), normal = center.clone();
  return (column: number, row: number, out: THREE.Vector3) => {
    const t = row / TAIL_ROWS, u = (column / (TAIL_COLS - 1)) * 2 - 1;
    path.getPoint(t, center);
    path.getTangent(t, tangent);
    if (cut) across.set(1, 0, 0).addScaledVector(tangent, -tangent.x).normalize();
    else across.set(-tangent.y, tangent.x, 0).normalize();
    across.applyAxisAngle(tangent, twist * t);
    normal.crossVectors(tangent, across);
    const spread = width * (0.64 + 0.36 * smoothstep(t, 0, 0.26))
      * (cut ? 1 - 0.16 * t : 1 - 0.42 * smoothstep(t, 0.65, 1));
    const fold = width * (0.13 * (1 - u * u) + 0.032 * Math.sin(u * 8 + t * 7));
    const notch = cut ? width * (0.29 * (1 - Math.abs(u)) + 0.07 * Math.sin(column * 11)) * smoothstep(t, 0.86, 1) : 0;
    return out.copy(center).addScaledVector(across, u * spread / 2).addScaledVector(normal, fold).addScaledVector(tangent, -notch);
  };
}

function fixedStrip(mat: THREE.Material, points: number[][], width: number, twist: number) {
  const geo = new THREE.PlaneGeometry(1, 1, TAIL_COLS - 1, TAIL_ROWS);
  const pos = geo.attributes.position, p = new THREE.Vector3(), rest = stripRest(points, width, twist, false);
  for (let row = 0; row <= TAIL_ROWS; row++) for (let col = 0; col < TAIL_COLS; col++) {
    rest(col, row, p);
    pos.setXYZ(row * TAIL_COLS + col, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// The burning plume: the band keeps the plume's cut, but it is drawn as fire. White-gold at the knot,
// orange along the body, and it tears into flickering licks that redden towards the forked tip.
const FLAME_GLSL = /* glsl */`
  float h = clamp(1.0 - vUv.y, 0.0, 1.0);
  float across = abs(vUv.x - 0.5) * 2.0;
  float ft = uFlameT;
  float n = 0.5 + 0.26 * sin(vUv.x * 17.0 + h * 9.0 - ft * 9.0) + 0.24 * sin(vUv.x * 41.0 - h * 23.0 - ft * 15.0 + 1.7);
  float n2 = 0.5 + 0.5 * sin(h * 31.0 - ft * 19.0 + vUv.x * 7.0);
  float body = 1.0 - smoothstep(0.62 - 0.34 * h, 1.02 - 0.3 * h, across + (n - 0.5) * 0.7 * h);
  float licks = smoothstep(0.12 + h * 0.62, 0.3 + h * 0.62, n * 0.7 + n2 * 0.3 + (1.0 - h) * 0.25);
  float heat = body * mix(1.0, licks, smoothstep(0.22, 0.88, h));
  if (heat < 0.34) discard;
  float k = clamp(h * 0.92 + across * 0.42 + (1.0 - heat) * 0.55, 0.0, 1.0);
  vec3 fire = mix(vec3(1.0, 0.94, 0.64), vec3(1.0, 0.5, 0.11), smoothstep(0.0, 0.45, k));
  fire = mix(fire, vec3(0.88, 0.14, 0.04), smoothstep(0.45, 1.0, k));
  diffuseColor.rgb *= fire * (1.2 + 0.4 * n2);
  #ifdef FIRE_CREST
    // Fast gold streaks run out from the socket between darker red folds.
    float flow = sin(vUv.x * 31.0 + 1.7 * sin(h * 16.0 - ft * 8.0) + h * 7.0 - ft * 3.0);
    float gold = smoothstep(-0.65, 0.94, flow + 0.6 * n2 - k);
    diffuseColor.rgb = mix(vec3(0.92,0.018,0.001), diffuseColor.rgb, gold);
  #endif
`;

function flameMaterial(clock: { value: number }, tint?: number) {
  const mat = new THREE.MeshBasicMaterial({ color: tint ?? 0xffffff, side: THREE.DoubleSide, toneMapped: false });
  mat.defines = tint === undefined ? { USE_UV: '' } : { USE_UV: '', FIRE_CREST: 1 };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uFlameT = clock;
    sh.fragmentShader = 'uniform float uFlameT;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + FLAME_GLSL);
  };
  mat.customProgramCacheKey = () => 'shiden-flame';
  mat.userData.noGlyphs = true;
  return tagMat(mat, CLS.light);
}

/** Sheds rising sparks from random points of the burning bands, in world space. */
function flameSparks(meshes: THREE.Mesh[]) {
  const at = new THREE.Vector3(), drift = new THREE.Vector3(), scale = new THREE.Vector3();
  const opts: SprayOpts = {
    gravity: -2.7, life: 0.78, drag: 0.95, grow: -0.85, flutter: 0.34,
    jitter: 0.025, drift, noFloor: true, color2: 0xff3412
  };
  let credit = 0;
  return (dt: number, moving: number) => {
    credit += dt * (62 + moving * 34);
    while (credit >= 1) {
      credit -= 1;
      const mesh = meshes[Math.random() < 0.7 ? 0 : meshes.length - 1];
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      // mostly from the upper half and the tips, where a real flame tears loose
      const rows = TAIL_ROWS + 1, row = Math.min(rows - 1, Math.floor(rows * Math.sqrt(Math.random())));
      at.fromBufferAttribute(pos, row * TAIL_COLS + Math.floor(Math.random() * TAIL_COLS)).applyMatrix4(mesh.matrixWorld);
      const k = scale.setFromMatrixScale(mesh.matrixWorld).x;
      drift.set(0, 0.45 * k, 0);
      const hot = row < rows * 0.45;
      spray('plasma', at, hot ? 0xffe08a : 0xffa040, 1, 0.42 * k, (hot ? 0.055 : 0.07) * k, opts);
    }
  };
}
/** A cloth plume tied into the helmet's rear crest. It uses the player's world-space cloth solver. */
function shidenKnot(color: number, variant: ShidenVariant, standalone = false) {
  ribbon ??= fabricTexture(true);
  const burning = variant === 'flame' || variant === 'ember', clock = { value: Math.random() * 10 };
  const crimson = variant === 'crimson';
  const red = burning ? flameMaterial(clock, standalone ? color : undefined) : new THREE.MeshPhysicalMaterial({
    color, ...ribbon, bumpScale:.003, roughness: crimson ? .62 : .38,
    specularIntensity: crimson ? .24 : 1,
    emissive: new THREE.Color(color).multiplyScalar(.54), emissiveIntensity:.74, sheen:.72, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), crimson ? .015 : .18), side:THREE.DoubleSide
  });
  const group = new THREE.Group();
  group.name = 'shiden-knot';
  group.position.set(0, .15, -.061);
  // A stiff swept crest carries the loose cloth tails past the back of the helmet.
  for(let i=-3;i<=3;i++) {
    const u=i/3, drop=Math.abs(u);
    const curve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(0,0,0), new THREE.Vector3(.039*u,.085,-.017),
      new THREE.Vector3(.078*u+.024,.236-.072*drop,-.154),
      new THREE.Vector3(.122*u+.059,.218-.092*drop,-.321),
      new THREE.Vector3(.126*u+.095,.057-.086*drop,-.423),
      new THREE.Vector3(.115*u+.141,-.183-.065*drop,-.465)
    ]);
    const plume = new THREE.TubeGeometry(curve,28,.047,9,false);
    const pos=plume.attributes.position;
    for(let j=0;j<=28;j++) {
      const t=j/28, point=curve.getPointAt(t);
      const radius=(.33+Math.sin(t*Math.PI)*.88)*(1-smoothstep(t,.7,1)*.98);
      for(let k=j*10;k<j*10+10;k++) {
        // Without the kabuto socket, the hot core must reach the very first ring.
        // Tube U runs lengthwise, while the flame shader follows decreasing V.
        if (standalone) {
          const around = Math.cos(TAU * (k % 10) / 9);
          plume.attributes.uv.setXY(k, .5 + .27 * around, 1 - t * .84);
        }
        pos.setXYZ(k,point.x+(pos.getX(k)-point.x)*radius*.76,point.y+(pos.getY(k)-point.y)*radius,
          point.z+(pos.getZ(k)-point.z)*radius);
      }
    }
    plume.computeVertexNormals();
    mesh(plume,red,group);
  }
  const tailMaterial = burning ? red : red.clone();
  tailMaterial.userData.glyphRest = !burning;
  // a flame rises and never hangs still: upward pull and a constant flicker through the band
  const physics = burning
    ? { gravity: -2.4, drape: 20, drapeMoving: 11, drag: 4.4, flutter: 3.6 }
    : { gravity: 1.85, drape: 24, drapeMoving: 12, drag: 3.5, flutter: variant === 'neon' || crimson ? 3.8 : 0 };
  const tail = (path: number[][], width: number, twist: number) => {
    const cloth = new HangingCloth({
      cols: TAIL_COLS, rows: TAIL_ROWS, closed: false, material: tailMaterial,
      ...physics, rest: stripRest(path, width, twist, true)
    });
    cloth.mesh.name = 'shiden-plume-tail';
    group.add(cloth.mesh);
    return cloth;
  };
  const long = tail([[.098,.115,-.38],[.13,-.02,-.46],[.18,-.18,-.48],
    [.26,-.36,-.46],[.30,-.52,-.39],[.36,-.66,-.48]],.133,.81);
  const short = tail([[.023,.124,-.342],[.038,-.06,-.40],[-.02,-.23,-.48],
    [-.101,-.36,-.454],[-.18,-.45,-.55]],.079,-1.1);
  const sparks = burning ? flameSparks([long.mesh, short.mesh]) : undefined;
  return {
    group, tails: [long.mesh, short.mesh],
    update(dt: number, speed: number, colliders: Capsule[], ground: number, emitSparks = true) {
      const moving = THREE.MathUtils.clamp(speed / 5, 0, 1);
      clock.value = (clock.value + dt) % 600;
      if (variant === 'neon' || crimson || variant === 'flame') {
        const t = clock.value;
        group.rotation.x = .065*Math.sin(t*3.7) + .036*Math.sin(t*6.1) + .22*moving;
        group.rotation.y = .14*Math.sin(t*2.85) + .063*Math.cos(t*5.3);
        group.rotation.z = .07*Math.cos(t*4.2);
      }
      long.update(dt, moving, colliders, ground);
      short.update(dt, moving, colliders, ground);
      if (sparks && emitSparks && dt > 0) sparks(dt, moving);
    }
  };
}

export function burningPlume() {
  return shidenKnot(0xff982e, 'flame', true);
}

let forge: THREE.CanvasTexture | undefined;
function forgeGrain() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const x = canvas.getContext('2d')!;
  x.fillStyle = '#888';
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 140; i++) {
    const cx = i * 37 % 128, cy = i * 61 % 128, r = 1 + i % 5;
    const pit = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    pit.addColorStop(0, i % 2 ? '#5557' : '#ddd7');
    pit.addColorStop(1, '#8880');
    x.fillStyle = pit;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  for (let i = 0; i < 35; i++) {
    const cx = i * 57 % 128, cy = i * 43 % 128;
    x.strokeStyle = i % 2 ? '#c9c965' : '#47475c';
    x.lineWidth = 0.5;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 3 + i % 14, cy - 1 - i % 6); x.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 4;
  return map;
}

function forgedIron(color: number, exposed = false) {
  return weather(blueSteel(color, exposed), 'metal', {
    under: exposed ? 0x7591bf : 0x445885, scale: 38, wear: exposed ? .16 : .075, mottle:.1, grime:.07
  });
}

function neon(color: number, intensity: number) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x32616b, emissive: color, emissiveIntensity: intensity, roughness: 0.95, side: THREE.DoubleSide
  });
  mat.userData.noGlyphs = true;
  mat.userData.shidenLight = true;
  return mat;
}

function surface(cols: number, rows: number, point: (u: number, v: number) => [number, number, number]) {
  const geo = new THREE.PlaneGeometry(2, 1, cols, rows);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...point(pos.getX(i), pos.getY(i) + 0.5));
  geo.computeVertexNormals();
  return geo;
}

function solidPlate(cols: number, rows: number, point: (u: number, v: number) => [number, number, number], thickness: number) {
  const geo = surface(cols, rows, point);
  const source = geo.attributes.position, sourceUV = geo.attributes.uv;
  const positions = [...source.array], uv = [...sourceUV.array], index = Array.from(geo.index!.array);
  const width = cols + 1;
  const outline = [
    ...Array.from({ length: cols }, (_, i) => i),
    ...Array.from({ length: rows }, (_, i) => i * width + cols),
    ...Array.from({ length: cols }, (_, i) => rows * width + cols - i),
    ...Array.from({ length: rows }, (_, i) => (rows - i) * width)
  ];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length], n = positions.length / 3;
    for (const [j, depth] of [[a, 0], [b, 0], [a, thickness], [b, thickness]]) {
      positions.push(source.getX(j), source.getY(j), source.getZ(j) - depth);
      uv.push(sourceUV.getX(j), sourceUV.getY(j));
    }
    index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.deleteAttribute('normal');
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function seam(group: THREE.Group, mat: THREE.Material, points: number[][], radius: number) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  mesh(new THREE.TubeGeometry(curve, points.length * 4, radius, 5, false), mat, group);
}

const shellRows = [
  [-0.113, 0.082, 0.103, 0.026], [-0.086, 0.103, 0.115, 0.046], [-0.047, 0.106, 0.115, 0.061],
  [0.025, 0.111, 0.116, 0.066], [0.077, 0.099, 0.102, 0.067], [0.113, 0.069, 0.078, 0.046],
  [0.142, 0.024, 0.041, 0.025], [0.148, 0.004, 0.012, 0.012]
];
const visorRows = [
  [-0.105, 0.030, 0.107], [-0.082, 0.055, 0.126], [-0.050, 0.091, 0.139],
  [-0.010, 0.104, 0.148], [0.023, 0.104, 0.137], [0.055, 0.100, 0.127], [0.087, 0.073, 0.118]
];

function visorDepth(x: number, y: number) {
  const index = visorRows.findIndex(([height]) => height >= y);
  const hi = index < 0 ? visorRows.length - 1 : Math.max(1, index);
  const [bottom, narrow, near] = visorRows[hi - 1], [top, wide, far] = visorRows[hi];
  const v = THREE.MathUtils.clamp((y - bottom) / (top - bottom), 0, 1);
  const u = Math.abs(x) / lerp(narrow, wide, v);
  const ridge = 0.009 * Math.exp(-u * 7);
  return lerp(near, far, v) + ridge - 0.076 * u ** 1.44;
}

function visorInlay(group: THREE.Group, mat: THREE.Material, points: number[][], offset: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ShapeGeometry(shape);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, visorDepth(pos.getX(i), pos.getY(i)) + offset);
  geo.computeVertexNormals();
  mesh(geo, mat, group);
}

/** Shiden's kabuto: shaped cheeks, inset cyan gaze, forked crest and a red cloth plume. */
export function shidenHead(color: number, glow: number, variant: ShidenVariant = 'neon') {
  const group = new THREE.Group();
  group.name = 'shiden-helmet';
  const shell = forgedIron(0x364887), face = forgedIron(0x526197), edge = forgedIron(0x9aadff, true);
  const recess = new THREE.MeshBasicMaterial({ color: 0x100d16, side: THREE.DoubleSide });
  const light = neon(glow, 2.4);
  const shellGeo = surface(40, 28, (u, v) => {
    const h = v * (shellRows.length - 1);
    const low = Math.min(shellRows.length - 2, Math.floor(h));
    const [a, rx0, rz0, face0] = shellRows[low], [b, rx1, rz1, face1] = shellRows[low + 1];
    const t = h - low, angle = Math.PI * u;
    const radius = Math.cos(angle) > 0 ? lerp(face0, face1, t) : lerp(rz0, rz1, t);
    return [Math.sin(angle) * lerp(rx0, rx1, t), lerp(a, b, t), Math.cos(angle) * radius - 0.011];
  });
  mesh(shellGeo, shell, group);
  const visorGeo = surface(24, 18, (u, v) => {
    const h = v * (visorRows.length - 1);
    const low = Math.min(visorRows.length - 2, Math.floor(h));
    const [y0, w0] = visorRows[low], [y1, w1] = visorRows[low + 1];
    const t = h - low, x = u * lerp(w0, w1, t), y = lerp(y0, y1, t);
    return [x, y, visorDepth(x, y)];
  });
  mesh(visorGeo, face, group);

  for (const side of [-1, 1]) {
    const points = (p: number[][]) => p.map(([x, y]) => [side * x, y]);
    visorInlay(group, recess, points([[0.013, 0.013], [0.043, 0.017], [0.083, 0.03],
      [0.084, 0.014], [0.067, 0.008], [0.021, 0.004]]), 0.007);
    visorInlay(group, light, points([[0.022, 0.013], [0.042, 0.014], [0.074, 0.023],
      [0.068, 0.014], [0.041, 0.009], [0.028, 0.009]]), 0.010);
    const contour = points([[0.031, -0.086], [0.055, -0.063], [0.086, -0.041], [0.091, -0.015]]);
    seam(group, edge, contour.map(([x, y]) => [x, y, visorDepth(x, y) + 0.003]), 0.0020);
    for (const [x, y] of points([[0.037, -0.049], [0.052, -0.042]])) {
      visorInlay(group, recess, [[x - 0.0025, y - 0.010], [x + 0.0025, y - 0.008],
        [x + side * 0.008, y + 0.006], [x + side * 0.003, y + 0.004]], 0.004);
    }
    // Steel cheek flanges sweep backwards along the skull, with no projections above the brow.
    const flange = surface(14, 8, (u, v) => {
      const t = (u + 1) * 0.5;
      return [side * (0.092 + 0.025 * Math.sin(t * Math.PI) - 0.011 * v),
        lerp(-0.091 + t * 0.047, 0.053 + t * 0.015, v),
        0.064 - 0.191 * t + 0.010 * v];
    });
    mesh(flange, shell, group);
  }
  // A fluted trident grows out of the brow. Each point has a raised central facet.
  for (const side of [-1,0,1]) {
    const height=side ? .222 : .275;
    const tine=solidPlate(8,14,(u,v)=>[
      side*(.072+.042*v)+u*(side?.044:.052)*(1-v**1.3),
      .043+height*v-.025*Math.abs(u)*(1-v),
      .113-.049*Math.abs(side)-.097*v+.03*(1-Math.abs(u))*(1-v)
    ],.012);
    mesh(tine,shell,group);
    if(side) {
      seam(group,light,[[0,-.025,.162],[side*.04,.012,.153],[side*.083,.041,.095],[side*.139,.093,.007]],.0051);
      seam(group,edge,[[0,.008,.164],[side*.046,.048,.14],[side*.075,.123,.075],[side*.103,.232,.012]],.0036);
    }
  }
  seam(group,light,[[0,-.098,.122],[0,-.045,.156],[0,-.02,.162],[0,.03,.15]],.0041);
  // The swept center ridge narrows into the plume's socket at the back of the helmet.
  const crest = solidPlate(10, 16, (u, v) => [
    u * lerp(0.018, 0.025, v),
    lerp(0.083, 0.179, smoothstep(v, 0, 0.76)) - 0.018 * Math.abs(u),
    lerp(0.121, -0.102, v) - 0.003 * Math.abs(u)
  ], 0.006);
  mesh(crest, shell, group);
  const nape = mesh(openCyl(0.085, 0.106, 0.054, 0.94, TAU - 1.88, 28), shell, group, 0, -0.112, -0.013);
  nape.scale.z = 0.82;
  const throat = mesh(openCyl(0.071, 0.090, 0.041, -1.48, 2.96, 23), forgedIron(0x383640), group, 0, -0.117, -0.007);
  throat.scale.z = 0.93;
  const socket = mesh(new THREE.CylinderGeometry(0.019, 0.027, 0.044, 16), shell, group, 0.002, 0.152, -0.080);
  socket.rotation.x = -0.60;
  const plume = shidenKnot(color, variant);
  group.add(plume.group);
  return { group, knot: plume.group, tails: plume.tails, update: plume.update };
}

let frost: THREE.CanvasTexture | undefined, frostBump: THREE.CanvasTexture | undefined;
/** Clear ice with frosted facets and white fracture lines: the surface of Shiden's reflection. */
function iceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const x = canvas.getContext('2d')!;
  const base = x.createLinearGradient(0, 0, 256, 256);
  base.addColorStop(0, '#b5e2f6');
  base.addColorStop(0.5, '#e3f7ff');
  base.addColorStop(1, '#9ccfe9');
  x.fillStyle = base;
  x.fillRect(0, 0, 256, 256);
  // angular facets, some frosted and some clear
  for (let i = 0; i < 46; i++) {
    const cx = (i * 97) % 256, cy = (i * 59 + 31) % 256, r = 18 + (i * 13) % 34;
    x.fillStyle = i % 3 ? '#ffffff22' : '#3f86b322';
    x.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU + i;
      x.lineTo(cx + Math.cos(a) * r * (0.6 + 0.4 * Math.sin(i + k * 3)), cy + Math.sin(a) * r);
    }
    x.closePath();
    x.fill();
  }
  // branching fractures: a dark seam with a bright edge
  for (let i = 0; i < 18; i++) {
    let px = (i * 71) % 256, py = (i * 113) % 256, a = i * 2.3;
    for (let k = 0; k < 7; k++) {
      const nx = px + Math.cos(a) * (10 + (i * k) % 14), ny = py + Math.sin(a) * (10 + (i + k) % 12);
      x.lineWidth = 1.6; x.strokeStyle = '#2d6f9a66';
      x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke();
      x.lineWidth = 0.8; x.strokeStyle = '#ffffffd0';
      x.beginPath(); x.moveTo(px + 1, py - 1); x.lineTo(nx + 1, ny - 1); x.stroke();
      px = nx; py = ny; a += Math.sin(i * 7 + k * 5) * 0.9;
    }
  }
  for (let i = 0; i < 420; i++) {
    x.fillStyle = i % 4 ? '#ffffff90' : '#d8f6ff';
    x.fillRect((i * 37) % 256, (i * 151) % 256, 1 + i % 2, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** One ice material for every surface of the reflection (cloth, plates, blade). */
export function shidenIce(glyphRest = false) {
  frost ??= iceTexture();
  if (!frostBump) {
    frostBump = frost.clone();
    frostBump.colorSpace = THREE.NoColorSpace;
  }
  const bump = frostBump;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe6f8ff, map: frost, bumpMap: bump, bumpScale: 0.012, roughness: 0.12, metalness: 0.04,
    emissive: 0x5cb8e8, emissiveIntensity: 0.5, emissiveMap: frost, side: THREE.DoubleSide
  });
  mat.userData.noGlyphs = true;
  mat.userData.glyphRest = glyphRest;
  return mat;
}

let lava: THREE.CanvasTexture | undefined;
/** Charred iron split by glowing seams: the surface of the fire reflection. Bright where it burns. */
function emberTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const x = canvas.getContext('2d')!;
  x.fillStyle = '#4a1a0c';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    x.fillStyle = i % 2 ? '#7a2a10' : '#2a0c06';
    x.fillRect((i * 83) % 256, (i * 47) % 256, 14 + i % 22, 8 + i % 15);
  }
  // seams of fire: a wide red glow under a thin white-gold core
  for (let i = 0; i < 34; i++) {
    let px = (i * 67) % 256, py = (i * 109) % 256, a = i * 1.9;
    const path: [number, number][] = [[px, py]];
    for (let k = 0; k < 8; k++) {
      px += Math.cos(a) * (9 + (i * k) % 13); py += Math.sin(a) * (9 + (i + k) % 11);
      a += Math.sin(i * 5 + k * 3) * 0.8;
      path.push([px, py]);
    }
    for (const [w, c] of [[10, '#ff3a1258'], [4.2, '#ff7a20d8'], [1.6, '#ffe7a0']] as const) {
      x.lineWidth = w; x.strokeStyle = c;
      x.beginPath();
      path.forEach(([u, v], k) => k ? x.lineTo(u, v) : x.moveTo(u, v));
      x.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** One ember material for every surface of the fire reflection (cloth, plates, blade). */
export function shidenEmber(glyphRest = false) {
  lava ??= emberTexture();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffc0a0, map: lava, roughness: 0.62, metalness: 0.2,
    emissive: 0xff7a2a, emissiveIntensity: 0.75, emissiveMap: lava, side: THREE.DoubleSide
  });
  mat.userData.noGlyphs = true;
  mat.userData.glyphRest = glyphRest;
  return mat;
}

/** Separate plates for the torso and limbs. Each follows an existing bone of the player's rig. */
export function shidenArmor(glow: number, luminousTrim = false, playerFit = false) {
  const iron = forgedIron(0x566cc0);
  const under = forgedIron(0x2b3978);
  const edge = forgedIron(0xa1bdff, true);
  const inset = neon(glow, luminousTrim ? 1.32 : 0.67);
  const lacing = fabric(0x556695), lining = fabric(0x222859);
  const chest = new THREE.Group();
  chest.name = 'shiden-cuirass';

  // The upper breastplate wraps around the ribs. Four articulated-looking lames descend to the obi.
  for (let i = 0; i < 5; i++) {
    const top = -0.062 - i * 0.063, height = i === 0 ? 0.115 : 0.082;
    const width = .215 - i * .017, depth = .183 - i * .009;
    const arc = (u: number, v: number): [number, number, number] => {
      const edgeLift = Math.abs(u) * (i === 0 ? 0.057 : 0.035);
      return [u * (width + 0.008 * v), top - (1 - v) * height + edgeLift,
        depth + 0.014 * (1 - v) - 0.092 * u * u + 0.011 * (1 - Math.abs(u))];
    };
    mesh(solidPlate(20, 7, arc, 0.010), i % 2 ? under : iron, chest);
    for (const side of [-1, 1]) {
      const line = [0.11, 0.33, 0.57, 0.78].map(u => {
        const [x, y, z] = arc(u * side, 0.19);
        return [x, y, z + 0.003];
      });
      seam(chest, luminousTrim || i === 0 || i === 2 || i === 4 ? inset : edge, line, i === 0 ? 0.0044 : 0.0029);
      if (luminousTrim && i === 0) {
        seam(chest, inset, [0.28, 0.44, 0.60, 0.76, 0.88].map(u => {
          const [x, y, z] = arc(u * side, 0.78);
          return [x, y, z + 0.003];
        }), 0.0026);
      }
    }
  }

  // Narrow overlapping chevrons lead the eye from the gorget into the waist.
  for(const side of [-1,1]){
    for(let i=0;i<4;i++) {
      const y=-.17-.062*i;
      const wedge=surface(16,3,(u,v)=>{
        const t=(u+1)*.5;
        return [side*(.003+(.134-.018*i)*t),y+.069*t+.022*v*Math.sin(Math.PI*t),
          .205-.009*i-.052*t*t+.003*v];
      });
      mesh(wedge,inset,chest);
    }
    // The loot version follows the clavicles. Shorten only the free tips
    // so the spines stay seated in the collar when the arms cross.
    const extension = playerFit ? .55 : 1;
    for(let i=0;i<2;i++){
      const spike=solidPlate(6,12,(u,v)=>[
        side*(.183+.046*i+(.18+.10*i)*v*extension)+u*.038*(1-v),
        -.023-i*.066+(.255-.077*i)*v*extension-.037*Math.abs(u)*(1-v),
        -.065-.158*v*extension+.048*(1-Math.abs(u))*(1-v)
      ],.015);
      mesh(spike,iron,chest);
    }
    seam(chest,edge,[[0,-.179,.21],[side*.101,-.113,.18],[side*.19,-.05,.112],[side*.226,.006,.017]],.009);
  }
  // Fluted gorget. The three lit chevrons sit between the mask and the upper lame.
  for (let i=0; i<3; i++) {
    const throat = surface(12, 3, (u,v) => [
      u * (.063 + i*.013), -.038 - .028*i + .045*Math.abs(u) + v*.017,
      .152 + i*.025 - .056*u*u + .005*v
    ]);
    mesh(throat, inset, chest);
  }
  const collar = mesh(openCyl(0.072, 0.115, 0.072, -1.48, 2.96, 28), under, chest, 0, -0.024, 0.022);
  collar.rotation.x = 0.29;

  const belt = new THREE.Group();
  belt.name = 'shiden-obi';
  const wraps = [fabric(0x151a35), fabric(0x242b57), lining];
  for (let i = 0; i < 3; i++) {
    const band = mesh(openCyl(0.146 - i * 0.003, 0.144 - i * 0.003, 0.035, 0, TAU, 40), wraps[i], belt,
      0, 0.018 - 0.024 * i, 0);
    band.scale.z = 0.90;
    band.rotation.z = i % 2 ? -0.065 : 0.045;
  }
  belt.add(fixedStrip(lacing, [[0.027, -0.041, 0.134], [0.056, -0.007, 0.15], [0.078, 0.011, 0.127],
    [0.096, -0.011, 0.107]], 0.035, -0.2));

  // Raised ridges break up the belt and run into the articulated thigh plates.
  for (const side of [-1, 1]) {
    seam(belt, edge, [[0,-.079,.152], [.079*side,-.037,.135], [.137*side,.015,.066]], .009);
    seam(belt, inset, [[0,-.048,.158], [.052*side,-.026,.146], [.11*side,.015,.102]], .006);
    const skirt = solidPlate(12, 12, (u,v) => [
      side*(.14+.052*(1-v)+u*.062), -.206+.234*v+.093*Math.abs(u)*(1-v),
      .023-.08*u+.059*(1-u*u)
    ],.013);
    mesh(skirt, under, belt);
  }
  const clasp = mesh(new THREE.OctahedronGeometry(1), inset, belt, 0, -.014, .157);
  clasp.scale.set(.027,.049,.012);

  function shoulder(large: boolean, side: number) {
    const group = new THREE.Group();
    group.name = 'shiden-sode';
    const count = 3;
    for (let i = 0; i < count; i++) {
      const w = (large ? .151 : .145) + i * .006, h = .091;
      const arc = (u: number, v: number): [number, number, number] => {
        const flare = Math.max(0, u * side);
        return [u * w + side * (0.012 + 0.024 * v) * flare,
          v * h - i * 0.045 + (i === 0 ? 0.087 : 0.043) * flare ** 1.8 + 0.010 * Math.abs(u),
          .106 + .024 * v - .089 * u * u];
      };
      mesh(solidPlate(18, 6, arc, 0.008), i === 0 ? iron : under, group);
      const hem = [-0.88, -0.58, -0.26, 0.08, 0.40, 0.75].map(u => {
        const [x, y, z] = arc(u, 0.14);
        return [x, y, z + 0.0028];
      });
      seam(group, luminousTrim || i === 0 ? inset : edge, hem, i === 0 ? 0.0033 : 0.0023);
      if (luminousTrim && i === 0) seam(group, inset, [-0.67, -0.24, 0.23, 0.67].map(u => {
        const [x, y, z] = arc(u, 0.84);
        return [x, y, z + 0.003];
      }), 0.0022);
      for (const u of [-0.51, 0.51]) {
        const [x, y, z] = arc(u, 0.53);
        mesh(new THREE.CapsuleGeometry(0.0044, 0.013, 3, 6), lacing, group, x, y, z + 0.003);
      }
    }
    return group;
  }

  function guard(shin: boolean) {
    const group = new THREE.Group();
    group.name = shin ? 'shiden-greave' : 'shiden-bracer';
    const w = shin ? .087 : .068, h = shin ? .33 : .188, depth = shin ? .092 : .068;
    const arc = (u: number, v: number): [number, number, number] => [
      u * w * lerp(0.6, 1, v), (v - 0.48) * h - 0.018 * Math.abs(u), depth - 0.041 * u * u + 0.006 * Math.sin(v * Math.PI)
    ];
    mesh(solidPlate(20, 11, arc, 0.008), iron, group);
    for (const t of [0.12, 0.34, 0.84]) {
      const points = [-0.83, -0.41, 0, 0.41, 0.83].map(u => {
        const [x, y, z] = arc(u, t + 0.1 * Math.abs(u));
        return [x, y, z + 0.0028];
      });
      seam(group, luminousTrim || t === 0.84 ? inset : edge, points, t === 0.84 ? 0.0031 : 0.0023);
    }
    if (luminousTrim) for (const side of [-1, 1]) {
      seam(group, inset, [0.27, 0.46, 0.66, 0.81].map(v => {
        const [x, y, z] = arc(0.78 * side, v);
        return [x, y, z + 0.003];
      }), 0.0023);
    }
    if (shin) {
      const knee = solidPlate(14, 9, (u,v) => [
        u*(.052+.034*v), .066+.181*v+(.075-.117*v)*Math.abs(u), .109-.062*u*u+.019*v
      ], .012);
      mesh(knee, under, group);
      seam(group, edge, [[-.081,.211,.065],[0,.252,.132],[.081,.211,.065]],.005);
      seam(group, inset, [[-.06,.181,.09],[0,.117,.12],[.06,.181,.09]],.003);
    }
    return group;
  }

  function sabaton() {
    const group = new THREE.Group();
    group.name = 'shiden-sabaton';
    for (let i=0; i<3; i++) {
      const cap = solidPlate(14, 6, (u,v) => [
        u*(.064-.007*i), -.006-.022*i-.022*v-.048*u*u,
        .021+.041*i+.054*v+.034*(1-Math.abs(u))-.018*u*u
      ], .009);
      mesh(cap, i===1 ? iron : under, group);
    }
    return group;
  }
  function tasset() {
    const group = new THREE.Group();
    group.name = 'shiden-thigh';
    for (let i = 0; i < 3; i++) {
      const arc = (u: number, v: number): [number, number, number] => [
        u * (0.096 - i * 0.005) * lerp(0.83, 1, v),
        0.048 - i * 0.084 + v * 0.106 + 0.038 * Math.abs(u),
        0.104 - i * 0.004 - 0.059 * u * u + 0.010 * (1 - v)
      ];
      mesh(solidPlate(18, 6, arc, 0.008), i === 1 ? under : iron, group);
      const cut = [-0.73, -0.36, 0, 0.36, 0.73].map(u => {
        const [x, y, z] = arc(u, 0.17);
        return [x, y, z + 0.0038];
      });
      seam(group, i === 1 ? inset : edge, cut, i === 1 ? 0.0034 : 0.0027);
    }
    return group;
  }
  return { chest, belt, shoulder, guard, tasset, sabaton };
}

export function fitShidenArmor(P: (bone: string) => THREE.Vector3,
  attach: (bone: string, obj: THREE.Object3D) => void, aura: number, mantle: THREE.Object3D, fit: 'hunter' | 'player' = 'hunter') {
  const playerFit = fit === 'player';
  const sw = Math.abs(P('LeftArm').x - P('RightArm').x) / 2;
  const neck = P('Neck'), hips = P('Hips');
  const { chest, shoulder, belt, guard, tasset, sabaton } = shidenArmor(aura, true, playerFit);
  chest.add(mantle);
  // Use the player's joint spans rather than shrinking the whole skeleton.
  // Keep the last lame at the belt and leave room behind the sword grip.
  chest.scale.set(sw / (playerFit ? .216 : .183), (neck.y - hips.y) / .43, playerFit ? .88 : 1.07);
  chest.position.copy(neck);
  attach('Spine2', chest);
  for (const side of ['Left', 'Right']) {
    const sign = Math.sign(P(side + 'Arm').x);
    const plate = shoulder(side === 'Left', sign);
    plate.position.copy(P(side + 'Arm')).lerp(P(side + 'ForeArm'), 0.12);
    if (playerFit) plate.scale.set(.77, .82, .83);
    plate.position.x += sign * (playerFit ? .005 : .022);
    plate.position.z += 0.013;
    plate.rotation.set(0, sign * 0.60, sign * -0.38);
    attach(side + 'Arm', plate);

    const bracer = guard(false);
    bracer.position.copy(P(side + 'ForeArm')).lerp(P(side + 'Hand'), 0.54);
    if (playerFit) bracer.scale.set(.87, P(side+'ForeArm').distanceTo(P(side+'Hand')) * .7 / .188, .89);
    bracer.rotation.z = -sign * Math.PI / 2;
    attach(side + 'ForeArm', bracer);
    const thigh = tasset();
    thigh.position.copy(P(side + 'UpLeg')).lerp(P(side + 'Leg'), 0.32);
    if (playerFit) {
      thigh.scale.set(.94, .94, 1.04);
      thigh.position.z += .007;
    }
    thigh.rotation.y = sign * 0.13;
    attach(side + 'UpLeg', thigh);
    const greave = guard(true);
    greave.position.copy(P(side + 'Leg')).lerp(P(side + 'Foot'), 0.47);
    if (playerFit) greave.scale.set(.89, P(side+'Leg').distanceTo(P(side+'Foot')) * .92 / .41, .87);
    attach(side + 'Leg', greave);
    const boot = sabaton();
    if (playerFit) boot.scale.set(.92,.94,.94);
    boot.position.copy(P(side + 'Foot'));
    attach(side + 'Foot', boot);
  }
  const waist = sw / (playerFit ? .224 : .205);
  belt.scale.set(waist, playerFit ? .91 : 1, waist);
  belt.position.set(hips.x, hips.y + 0.032, hips.z);
  attach('Hips', belt);
}

/** Changes the player katana's blade and furniture while preserving the rig's hilt axis. */
export function shidenSword(weapon: THREE.Object3D, steel: THREE.MeshStandardMaterial, glow: number) {
  const blade = weapon.getObjectByName('katana-blade') as THREE.Mesh;
  const hilt = blade.parent!;
  const { base, length } = BLADE_PROFILE;
  const bevel = new THREE.Shape();
  bevel.moveTo(0,-.061);
  bevel.lineTo(.056,-.089);
  bevel.quadraticCurveTo(.062,-.058,.132,-.055);
  bevel.lineTo(.119,-.076);
  bevel.quadraticCurveTo(.24,-.054,.42,-.055);
  bevel.lineTo(length,-.004);
  bevel.lineTo(.53,.046);
  bevel.quadraticCurveTo(.24,.059,.16,.045);
  bevel.lineTo(.111,.065);
  bevel.lineTo(.064,.056);
  bevel.lineTo(.022,.096);
  bevel.lineTo(0,.063);
  const geo = new THREE.ExtrudeGeometry(bevel, {
    depth: 0.007, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.0035, 0, base);
  blade.geometry = geo;
  steel.color.setHex(0x41598e);
  steel.roughness = .34;
  steel.emissiveIntensity = .018;
  steel.bumpMap = forge ??= forgeGrain();
  steel.bumpScale = 0.004;
  weather(steel, 'metal', { under: 0x687d86, mottle: 0.17, wear: 0.15, grime: 0.14 });
  blade.material = steel;

  const accents = new THREE.Group();
  const inlay = neon(glow, 1.5);
  for (const side of [-1, 1]) {
    const x = side * .008;
    // A tapered cutting edge runs from the ricasso to the point.
    const edge = surface(24, 3, (u,v) => {
      const t = .5*(u+1);
      return [x, (.046-.012*v)*(1-t) - .004*t, base+.16+(length-.16)*t];
    });
    mesh(edge, inlay, accents);
    seam(accents, inlay, [[x,.048,base],[x,.026,base+.123],[x,.041,base+.28],
      [x,.034,base+.52],[x,-.004,base+length]],.0036);
    seam(accents, inlay, [[x,-.058,base+.047],[x,-.016,base+.124],[x,.008,base+.196],
      [x,.029,base+.35]],.0022);
    const rib = solidPlate(12,5,(u,v)=>[x+side*.011*(1-v),.022*u*(1-v),base+v*.59],.002);
    mesh(rib, forgedIron(0x5675bb), accents);
  }
  blade.add(accents);
  hilt.rotation.z = .92;  // cant the cutting edge about the grip, leaving both palms seated
  // The visible fittings are the forged koshirae. The rig's original grip is hidden.
  const binding = fabric(0x302a30);
  const wrapThickness = 0.0025;
  for (let i = 0; i < 8; i++) {
    const wrap = mesh(new THREE.TorusGeometry(ARMORED_HILT_RADIUS - wrapThickness, wrapThickness, 5, 14), binding, hilt, 0, 0, -0.113 + i * 0.031);
    wrap.rotation.y = (i % 2 ? 1 : -1) * 0.40;
  }
  return hilt;
}

/** Cold mist rises from the shoulder and waist plates and drifts in world space. */
const VAPOR_TONES: Record<ShidenVariant, [number, number]> = {
  crimson: [0xff6076, 0xf0002c],
  neon: [0x8ffbff, 0x00cde8], flame: [0xffb878, 0xff4a1e], ice: [0xf0fcff, 0x8fe6ff], ember: [0xffc07a, 0xff5a1e]
};

export function shidenVapor(root: THREE.Object3D, shoulders: THREE.Object3D, waist: THREE.Object3D, variant: ShidenVariant = 'neon') {
  const origin = new THREE.Vector3(), outward = new THREE.Vector3(), drift = new THREE.Vector3();
  const [tone, tone2] = VAPOR_TONES[variant];
  const opts: SprayOpts = {
    gravity: -0.52, life: 1.46, drag: 0.984, grow: 0.20, flutter: 0.21,
    jitter: 0.12, drift, noFloor: true, color2: tone2
  };
  let credit = 20, nextPort = 0;

  return (dt: number, moving: number, charging: boolean) => {
    if (dt <= 0) return;
    credit += dt * (43 + moving * 15 + (charging ? 20 : 0));
    if (credit < 1) return;

    const yaw = root.rotation.y, size = root.scale.x;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const rear = (0.21 + moving * 0.45) * size;
    while (credit >= 1) {
      credit -= 1;
      const port = nextPort++ % 5, low = port === 4;
      const side = port % 2 ? -1 : 1;
      outward.set(cos * side, 0, -sin * side);
      (low ? waist : shoulders).getWorldPosition(origin);
      origin.addScaledVector(outward, (low ? 0.13 : 0.24) * size);
      origin.x -= sin * 0.18 * size;
      origin.y += (low ? 0.09 : 0.13) * size;
      origin.z -= cos * 0.18 * size;
      drift.set(-sin * rear, (low ? 0.27 : 0.56) * size, -cos * rear).addScaledVector(outward, 0.21 * size);
      spray('plasma', origin, tone, 1, 0.31 * size, (low ? 0.051 : 0.066) * size, opts);
    }
  };
}

// The mantle is pinned to the shoulder blades and streams behind the torso.
export function shidenMantle() {
  const cols=39, rows=25;
  const velvet=fabric(0x192354);
  velvet.userData.glyphRest=true;
  const cloth = new HangingCloth({
    cols, rows, closed:false, material:velvet, gravity:5.7, drape:18, drapeMoving:6,
    drag:3.2, flutter:4.1, ceiling:true, behind:.105,
    rest(i,j,p) {
      const u=i/(cols-1)*2-1, v=j/rows;
      return p.set(u*(.233+.431*v)+.63*v*v, -.028-1.25*v-.041*u*u,
        -.126-.52*v+.048*Math.cos(14*u+v*3)*(.53+v)-.05*Math.abs(u));
    }
  });
  cloth.mesh.name='shiden-mantle';
  // Taper the torn edge after the solve so no ragged column stretches its neighbours.
  const pos = cloth.mesh.geometry.attributes.position;
  const tears = Array.from({length: cols}, (_,i) => {
    const u = i/(cols-1)*2-1;
    return .09 + .053*Math.sin(13*u) + .035*Math.sin(24*u)
      + Math.max(0, .27-.14*Math.abs(i-10), .31-.15*Math.abs(i-23), .19-.12*Math.abs(i-32));
  });
  const tip = new THREE.Vector3(), anchor = new THREE.Vector3();
  function trimHem() {
    const start = rows - 9;
    for (let i=0; i<cols; i++) {
      anchor.fromBufferAttribute(pos, start*cols+i);
      for (let j=start+1; j<=rows; j++) {
        const index = j*cols+i;
        tip.fromBufferAttribute(pos,index).lerp(anchor,tears[i]*1.74);
        pos.setXYZ(index,tip.x,tip.y,tip.z);
      }
    }
  }
  return {
    mesh: cloth.mesh,
    update(dt: number, moving: number, colliders: Capsule[], ground: number) {
      cloth.update(dt, moving, colliders, ground, trimHem);
    }
  };
}
