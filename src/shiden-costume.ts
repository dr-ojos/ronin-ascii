import * as THREE from 'three';
import { HangingCloth, type Capsule } from './cloth';
import { ARMORED_HILT_RADIUS } from './armored-grip';
import { spray, type SprayOpts } from './particles';
import { BLADE_PROFILE, mesh, openCyl } from './samurai';
import type { TailoredPalette } from './jin-outfit';
import { weather } from './weathering';

const TAU = Math.PI * 2;
const { lerp, smoothstep } = THREE.MathUtils;

export const shidenPalette: TailoredPalette = {
  shirt: 0x48414a, collar: 0x514954, coat: 0x322f3a, lining: 0x64525a, facing: 0x68555e,
  lapel: 0x4d424d, hood: 0x2b2731, hoodEdge: 0x4b414b, cuff: 0x4b3b43,
  pants: 0x35313d, forearm: 0x34313a, boot: 0x242532, sole: 0x211d24, welt: 0x3e3941, lace: 0x38333d,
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

/** A cloth plume tied into the helmet's rear crest. It uses the player's world-space cloth solver. */
function shidenKnot(color: number) {
  ribbon ??= fabricTexture(true);
  const red = new THREE.MeshStandardMaterial({
    color, ...ribbon, bumpScale: 0.009, roughness: 0.98, side: THREE.DoubleSide
  });
  red.userData.illustrated = true;
  const group = new THREE.Group();
  group.name = 'shiden-knot';
  group.position.set(0.002, 0.176, -0.084);
  group.add(fixedStrip(red, [[-0.029, -0.01, 0.017], [-0.019, 0.011, -0.009], [0.01, 0.014, -0.016],
    [0.035, -0.005, -0.009]], 0.047, -0.42));

  const tailMaterial = red.clone();
  tailMaterial.userData.glyphRest = true;
  const tail = (path: number[][], width: number, twist: number) => {
    const cloth = new HangingCloth({
      cols: TAIL_COLS, rows: TAIL_ROWS, closed: false, material: tailMaterial,
      gravity: 2.6, drape: 26, drapeMoving: 13, drag: 3.6, rest: stripRest(path, width, twist, true)
    });
    cloth.mesh.name = 'shiden-plume-tail';
    group.add(cloth.mesh);
    return cloth;
  };
  const long = tail([[0.003, 0.005, -0.011], [0.028, 0.096, -0.047], [0.071, 0.149, -0.144],
    [0.108, 0.09, -0.264], [0.129, -0.056, -0.361], [0.13, -0.23, -0.407], [0.132, -0.416, -0.459]], 0.116, 0.41);
  const short = tail([[-0.008, 0.001, -0.015], [-0.021, 0.085, -0.057], [-0.043, 0.121, -0.14],
    [-0.044, 0.059, -0.218], [-0.052, -0.063, -0.294], [-0.054, -0.273, -0.364]], 0.067, -0.76);
  return {
    group,
    update(dt: number, speed: number, colliders: Capsule[], ground: number) {
      const moving = THREE.MathUtils.clamp(speed / 5, 0, 1);
      long.update(dt, moving, colliders, ground);
      short.update(dt, moving, colliders, ground);
    }
  };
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
  forge ??= forgeGrain();
  const iron = weather(new THREE.MeshStandardMaterial({ color, roughness: 0.77, metalness: 0.48,
    bumpMap: forge, bumpScale: 0.009, side: THREE.DoubleSide
  }), 'metal', { under: exposed ? 0x8d8385 : 0x62606a, scale: 27, wear: exposed ? 0.20 : 0.09, mottle: 0.18, grime: 0.15 });
  iron.userData.illustrated = true;
  return iron;
}

function neon(color: number, intensity: number) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x32616b, emissive: color, emissiveIntensity: intensity, roughness: 0.95, side: THREE.DoubleSide
  });
  mat.userData.noGlyphs = true;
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
export function shidenHead(color: number, glow: number) {
  const group = new THREE.Group();
  group.name = 'shiden-helmet';
  const shell = forgedIron(0x3c3c46), face = forgedIron(0x45454e), edge = forgedIron(0x675e67, true);
  const recess = new THREE.MeshBasicMaterial({ color: 0x100d16, side: THREE.DoubleSide });
  const light = neon(glow, 0.89);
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
  const plume = shidenKnot(color);
  group.add(plume.group);
  return { group, update: plume.update };
}

/** Separate plates for the torso and limbs. Each follows an existing bone of the player's rig. */
export function shidenArmor(glow: number, luminousTrim = false) {
  const iron = forgedIron(luminousTrim ? 0x222630 : 0x4d4852);
  const under = forgedIron(luminousTrim ? 0x161922 : 0x3e3945);
  const edge = forgedIron(luminousTrim ? 0x323e48 : 0x6d626a, true);
  const inset = neon(glow, luminousTrim ? 1.76 : 0.67);
  const lacing = fabric(0x80514f), lining = fabric(0x48424a);
  if (luminousTrim) {
    inset.color.setHex(0x2a9fa4);
    inset.userData.noGlyphs = false;
    for (const mat of [iron, under, edge, inset, lacing, lining]) mat.userData.fineGlyphs = true;
  }
  const chest = new THREE.Group();
  chest.name = 'shiden-cuirass';

  // The upper breastplate wraps around the ribs. Four articulated-looking lames descend to the obi.
  for (let i = 0; i < 5; i++) {
    const top = -0.062 - i * 0.063, height = i === 0 ? 0.115 : 0.082;
    const width = 0.165 - i * 0.0045, depth = 0.164 - i * 0.004;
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

  const collar = mesh(openCyl(0.072, 0.115, 0.072, -1.48, 2.96, 28), under, chest, 0, -0.024, 0.022);
  collar.rotation.x = 0.29;

  const belt = new THREE.Group();
  belt.name = 'shiden-obi';
  const wraps = [fabric(0x39323a), fabric(0x4e3b3e), lining];
  for (let i = 0; i < 3; i++) {
    const band = mesh(openCyl(0.146 - i * 0.003, 0.144 - i * 0.003, 0.035, 0, TAU, 40), wraps[i], belt,
      0, 0.018 - 0.024 * i, 0);
    band.scale.z = 0.90;
    band.rotation.z = i % 2 ? -0.065 : 0.045;
  }
  belt.add(fixedStrip(lacing, [[0.027, -0.041, 0.134], [0.056, -0.007, 0.15], [0.078, 0.011, 0.127],
    [0.096, -0.011, 0.107]], 0.035, -0.2));

  function shoulder(large: boolean, side: number) {
    const group = new THREE.Group();
    group.name = 'shiden-sode';
    const count = large ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const w = (large ? 0.108 : 0.098) + i * 0.006, h = 0.071;
      const arc = (u: number, v: number): [number, number, number] => {
        const flare = Math.max(0, u * side);
        return [u * w + side * (0.012 + 0.024 * v) * flare,
          v * h - i * 0.045 + (i === 0 ? 0.087 : 0.043) * flare ** 1.8 + 0.010 * Math.abs(u),
          0.079 + 0.019 * v - 0.064 * u * u];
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
    const w = shin ? 0.071 : 0.047, h = shin ? 0.25 : 0.133, depth = shin ? 0.079 : 0.057;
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
    return group;
  }
  function tasset() {
    const group = new THREE.Group();
    group.name = 'shiden-thigh';
    for (let i = 0; i < 3; i++) {
      const arc = (u: number, v: number): [number, number, number] => [
        u * (0.083 - i * 0.005) * lerp(0.83, 1, v),
        0.075 - i * 0.058 + v * 0.080 + 0.025 * Math.abs(u),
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
  return { chest, belt, shoulder, guard, tasset };
}

/** Changes the player katana's blade and furniture while preserving the rig's hilt axis. */
export function shidenSword(weapon: THREE.Object3D, steel: THREE.MeshStandardMaterial, glow: number) {
  const blade = weapon.getObjectByName('katana-blade') as THREE.Mesh;
  const hilt = blade.parent!;
  const { base, length } = BLADE_PROFILE;
  const bevel = new THREE.Shape();
  bevel.moveTo(0, -0.032);
  bevel.quadraticCurveTo(length * 0.43, -0.047, length * 0.72, -0.032);
  bevel.lineTo(length, 0.015);
  bevel.lineTo(length * 0.77, 0.038);
  bevel.quadraticCurveTo(length * 0.44, 0.047, length * 0.10, 0.036);
  bevel.lineTo(0, 0.027);
  const geo = new THREE.ExtrudeGeometry(bevel, {
    depth: 0.007, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.0035, 0, base);
  blade.geometry = geo;
  steel.bumpMap = forge ??= forgeGrain();
  steel.bumpScale = 0.004;
  weather(steel, 'metal', { under: 0x687d86, mottle: 0.17, wear: 0.15, grime: 0.14 });
  blade.material = steel;

  const accents = new THREE.Group();
  const inlay = neon(glow, 0.51);
  for (const side of [-1, 1]) {
    const depth = side * 0.007;
    seam(accents, inlay, [[depth, 0.012, base + 0.049], [depth, 0.016, base + 0.20],
      [depth, 0.02, base + 0.36], [depth, 0.018, base + 0.48]], 0.0027);
  }
  blade.add(accents);
  const [grip, guard, collar] = hilt.children as THREE.Mesh[];
  const binding = fabric(0x302a30);
  const fittings = forgedIron(0x46414a);
  grip.material = binding;
  guard.material = collar.material = fittings;
  guard.scale.set(1.38, 1, 0.84);
  const wrapThickness = 0.0025;
  for (let i = 0; i < 8; i++) {
    const wrap = mesh(new THREE.TorusGeometry(ARMORED_HILT_RADIUS - wrapThickness, wrapThickness, 5, 14), binding, hilt, 0, 0, -0.113 + i * 0.031);
    wrap.rotation.y = (i % 2 ? 1 : -1) * 0.40;
  }
  return hilt;
}

/** ASCII vapor rises from the shoulder and waist plates and drifts in world space. */
export function shidenVapor(root: THREE.Object3D, shoulders: THREE.Object3D, waist: THREE.Object3D, glyphScale = 1) {
  const origin = new THREE.Vector3(), outward = new THREE.Vector3(), drift = new THREE.Vector3();
  const opts: SprayOpts = {
    gravity: -0.52, life: 1.46, drag: 0.984, grow: 0.20, flutter: 0.21,
    jitter: 0.12, drift, noFloor: true, color2: 0x00cde8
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
      spray('vapor', origin, 0x8ffbff, 1, 0.31 * size, (low ? 0.051 : 0.066) * size * glyphScale, opts);
    }
  };
}
