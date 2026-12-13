// Skeletal retainers. Local +Z is forward. Each joint gets one indexed mesh, including
// its rivets, bindings and exposed bones. UVs select a finish on the shared atlas.
import * as THREE from 'three';
import { taperTube } from './beast-art';
import { heightToNormalTex } from './class-armor';
import { M } from './materials';
import { tatteredCloth } from './companion-art';

// Soldier.glb bind pose with the same (.95, 1.03, .95) holder as createRealSamurai.
// Keep dimensions on the joint offsets and fit only the rigid art, never scale a
// parent bone non-uniformly (that would shear the wrist and ankle as they turn).
export const FRAME = {
  hipsY: 1.0931,
  thighX: 0.093,
  thighDrop: 0.0543,
  thigh: 0.4466,
  shin: 0.458,
  ankle: 0.1362,
  shoulderX: 0.1981,
  shoulderRise: 0.4305,
  headRise: 0.5226,
  upperArm: 0.22,
  forearm: 0.2287,
  head: 0.2642,
};
const chestY = 0.046;
const chestScale = (FRAME.shoulderRise - chestY) / 0.506;
const chestWidth = FRAME.shoulderX / 0.253;

type V = [number, number, number];
const { sin, cos, PI } = Math;
const bone = 0xffebc6,
  aged = 0xc9a87a,
  recess = 0x130f13,
  iron = 0x424954,
  edge = 0x92918c;
const bronze = 0xd69a50,
  gold = 0xffcf76,
  silk = 0x921e27,
  leather = 0x462521;
const tooth = 0xfff1d4,
  steel = 0xc0d9df;
const grain = (n: number) => THREE.MathUtils.euclideanModulo(sin(n * 42.318) * 13758, 1);

function makeAtlas() {
  // Ivory, pitted metal, woven silk. Green and blue pack roughness and metalness.
  const s = 256;
  function layer() {
    const c = document.createElement('canvas');
    c.width = s * 3;
    c.height = s;
    return c.getContext('2d')!;
  }
  const paint = layer(),
    height = layer(),
    surface = layer();
  height.fillStyle = '#888';
  height.fillRect(0, 0, 3 * s, s);
  for (let i = 0; i < 3; ++i) {
    const x = i * s;
    const ramp = paint.createLinearGradient(x, 0, x, s);
    ramp.addColorStop(0, ['#bfa584', '#77736e', '#8a7573'][i]);
    ramp.addColorStop(0.16, '#fffcf6');
    ramp.addColorStop(0.76, ['#f7efe2', '#b2bac1', '#d3bfb6'][i]);
    ramp.addColorStop(1, ['#a58e73', '#ffedd4', '#5d4948'][i]);
    paint.fillStyle = ramp;
    paint.fillRect(x, 0, s, s);
    surface.fillStyle = ['#00bf04', '#00789e', '#00ed00'][i];
    surface.fillRect(x, 0, s, s);
    for (let n = 0; n < 2200; n++) {
      const X = x + grain(3 * n) * s,
        Y = grain(3 * n + 1) * s,
        r = grain(3 * n + 2);
      const w = i === 1 ? r * 6 : 0.8;
      const h = i === 1 ? (n % 3 ? 0.8 : w) : 1 + r * 13;
      paint.fillStyle = n % 2 ? '#31180b32' : '#fff8e13b';
      height.fillStyle = n % 2 ? '#69696969' : '#bcbcbc6a';
      if (i === 1 && n % 3 === 0) {
        surface.fillStyle = '#00de3266';
        surface.fillRect(X, Y, w, h);
      }
      for (const ctx of [paint, height]) {
        ctx.beginPath();
        ctx.ellipse(X, Y, w, h, r * 0.16, 0, PI * 2);
        ctx.fill();
      }
    }
  }
  for (let n = 0; n < 256; n += 3) {
    height.fillStyle = '#696969';
    height.fillRect(512, n, 256, 1);
    paint.fillStyle = '#30141744';
    paint.fillRect(512 + n, 0, 1, 256);
  }
  const map = new THREE.CanvasTexture(paint.canvas),
    packed = new THREE.CanvasTexture(surface.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = packed.anisotropy = 4;
  return { map, normalMap: heightToNormalTex(height.canvas, 1.2, false), roughnessMap: packed, metalnessMap: packed };
}
let atlas: ReturnType<typeof makeAtlas> | undefined;

// Accumulate in joint space at construction, then discard the primitive geometries.
class Sculpt {
  private pos: number[] = [];
  private uv: number[] = [];
  private color: number[] = [];
  private indices: number[] = [];
  add(g: THREE.BufferGeometry, tint: number) {
    const tile = [iron, edge, bronze, gold, steel].includes(tint) ? 1 : [silk, leather].includes(tint) ? 2 : 0;
    const p = g.attributes.position,
      uv = g.attributes.uv,
      start = this.pos.length / 3;
    const c = new THREE.Color(tint);
    for (let i = 0; i < p.count; ++i) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.uv.push((tile + 0.035 + 0.93 * uv.getX(i)) / 3, 0.025 + 0.95 * uv.getY(i));
      this.color.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < (g.index?.count ?? p.count); ++i) this.indices.push(start + (g.index ? g.index.getX(i) : i));
    g.dispose();
  }
  oval(tint: number, at: V, size: V, roll = 0, yaw = 0, segments = 10) {
    this.add(
      new THREE.SphereGeometry(1, segments, Math.max(5, segments / 2))
        .scale(...size)
        .rotateZ(roll)
        .rotateY(yaw)
        .translate(...at),
      tint
    );
  }
  cord(tint: number, points: V[], r: number, tip = r, segments = 8) {
    this.add(taperTube(points, r, tip, 6, segments), tint);
  }
  // Curved, overlapping plates; the lower edge and raised piping follow the same contour.
  plate(
    tint: number,
    y: number,
    h: number,
    rx: number,
    rz: number,
    flare: number,
    angle = 0,
    span = PI * 2,
    trim = bronze,
    dip = 0,
    z = 0
  ) {
    const n = Math.ceil(span * 5);
    const g = new THREE.PlaneGeometry(1, 1, n, 3);
    const p = g.attributes.position;
    for (let j = 0; j <= 3; ++j)
      for (let i = 0; i <= n; ++i) {
        const a = angle + span * (i / n - 0.5),
          f = [0, 0.14, 0.91, 1][j],
          b = j === 1 || j === 2 ? 0.004 : 0;
        p.setXYZ(
          j * (n + 1) + i,
          (rx + flare * f + b) * sin(a),
          y - h * f - dip * sin((PI * i) / n),
          z + (rz + flare * f + b) * cos(a)
        );
      }
    this.add(g, tint);
    if (trim) {
      const rim: V[] = [];
      for (let i = 0; i <= n; ++i) {
        const a = angle + span * (i / n - 0.5);
        rim.push([(rx + flare) * sin(a), y - h - dip * sin((PI * i) / n), z + (rz + flare) * cos(a)]);
      }
      this.cord(trim, rim, 0.005, 0.005, n);
    }
  }
  mesh(parent: THREE.Group, material: THREE.Material, size: V = [1, 1, 1], offset: V = [0, 0, 0]) {
    const g = new THREE.BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.scale(...size).translate(...offset);
    g.computeVertexNormals();
    parent.add(new THREE.Mesh(g, material));
  }
}
function joint(parent: THREE.Group, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function skull(head: THREE.Group, material: THREE.Material, twin: boolean) {
  const face = new Sculpt(),
    mandible = new Sculpt();
  const jaw = joint(head, 0, 0.006, 0.025);
  face.oval(bone, [0, 0.099, -0.014], [0.131, 0.142, 0.14], 0, 0, 24);
  face.oval(aged, [0, 0.052, 0.071], [0.103, 0.086, 0.059]);
  face.oval(bone, [0, 0.018, 0.119], [0.07, 0.042, 0.043]);
  face.oval(recess, [0, -0.015, 0.105], [0.072, 0.041, 0.048]);
  for (const s of [-1, 1]) {
    // Overhanging orbital arch, maxilla, temporal arch and divided nasal cavity.
    face.oval(recess, [s * 0.058, 0.08, 0.123], [0.051, 0.041, 0.036], s * 0.31, s * 0.32, 16);
    face.cord(
      bone,
      [
        [s * 0.007, 0.091, 0.152],
        [s * 0.051, 0.114, 0.155],
        [s * 0.093, 0.136, 0.127],
        [s * 0.121, 0.107, 0.073],
      ],
      0.017,
      0.011
    );
    face.cord(
      bone,
      [
        [s * 0.119, 0.098, 0.068],
        [s * 0.111, 0.052, 0.103],
        [s * 0.078, 0.038, 0.137],
        [s * 0.039, 0.044, 0.143],
      ],
      0.014,
      0.009
    );
    face.cord(
      aged,
      [
        [s * 0.118, 0.07, -0.013],
        [s * 0.128, 0.046, 0.06],
        [s * 0.09, 0.037, 0.123],
      ],
      0.014,
      0.019
    );
    face.oval(bone, [s * 0.086, 0.035, 0.112], [0.032, 0.019, 0.03], s * 0.38);
    face.oval(recess, [s * 0.009, 0.046, 0.159], [0.01, 0.023, 0.009], s * 0.29);
    mandible.cord(
      aged,
      [
        [s * 0.094, 0.035, 0.005],
        [s * 0.083, -0.047, 0.026],
        [s * 0.048, -0.059, 0.105],
        [0, -0.059, 0.124],
      ],
      0.019,
      0.014
    );
  }
  mandible.oval(bone, [0, -0.058, 0.113], [0.053, 0.02, 0.028]);
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.238,
      z = 0.113 + 0.047 * cos(a);
    face.oval(tooth, [0.066 * sin(a), -0.005, z], [0.008, 0.015 + (Math.abs(i) === 3 ? 0.005 : 0), 0.008], 0, a, 7);
    mandible.oval(aged, [0.061 * sin(a), -0.04, z - 0.03], [0.007, 0.012, 0.007], 0, a, 7);
  }
  // Fluted iron bowl and neck lames, cut away at the temples.
  face.oval(iron, [0, 0.148, -0.02], [0.159, 0.116, 0.173], 0, 0, 24);
  for (let i = 0; i < 14; i++) {
    const a = (i * PI) / 7;
    face.cord(
      i % 2 ? edge : bronze,
      [
        [0, 0.267, -0.02],
        [0.105 * sin(a), 0.237, 0.114 * cos(a) - 0.02],
        [0.147 * sin(a), 0.196, 0.16 * cos(a) - 0.02],
        [0.161 * sin(a), 0.15, 0.174 * cos(a) - 0.02],
      ],
      0.005,
      0.003
    );
  }
  for (let i = 0; i < 3; i++)
    face.plate(
      iron,
      0.164 - 0.046 * i,
      0.054,
      0.148 + i * 0.011,
      0.158 + i * 0.012,
      0.019,
      PI,
      3.64,
      i === 2 ? bronze : edge,
      0.04,
      -0.02
    );
  face.plate(iron, 0.184, 0.039, 0.156, 0.173, 0.015, 0, 2.92, gold, 0, -0.018);
  face.oval(bronze, [0, 0.261, -0.02], [0.046, 0.016, 0.046]);
  face.oval(gold, [0, 0.172, 0.177], [0.033, 0.042, 0.013]);
  face.oval(silk, [0, 0.173, 0.19], [0.017, 0.024, 0.007]);
  for (const s of [-1, 1]) {
    // Two different maedate: a broad crescent and tall divided antlers.
    const path: V[] = twin
      ? [
          [0, 0.163, 0.179],
          [s * 0.096, 0.19, 0.172],
          [s * 0.135, 0.266, 0.127],
          [s * 0.14, 0.343, 0.078],
          [s * 0.18, 0.41, 0.018],
        ]
      : [
          [0, 0.171, 0.177],
          [s * 0.097, 0.174, 0.171],
          [s * 0.188, 0.21, 0.143],
          [s * 0.257, 0.274, 0.106],
          [s * 0.288, 0.353, 0.067],
        ];
    const crest = taperTube(path, 0.032, 0.0005, 8, 18, (t) => 0.001 + 0.031 * (1 - t * t));
    const p = crest.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i));
      p.setZ(i, p.getZ(i) * 0.42 + 0.58 * (0.18 - x * x * (twin ? 4 : 1.32)));
    }
    face.add(crest, bronze);
    if (twin)
      face.cord(
        gold,
        [
          [s * 0.116, 0.223, 0.146],
          [s * 0.188, 0.266, 0.1],
          [s * 0.23, 0.325, 0.048],
        ],
        0.019,
        0.0005
      );
  }
  face.mesh(head, material);
  mandible.mesh(jaw, material);
  return jaw;
}

function chest(torso: THREE.Group, material: THREE.Material) {
  const b = new Sculpt();
  b.cord(
    aged,
    [
      [0, 0, -0.057],
      [0, 0.29, -0.132],
      [0, 0.51, -0.103],
      [0, 0.64, 0.033],
    ],
    0.032,
    0.027
  );
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    b.oval(i % 2 ? bone : aged, [0, 0.025 + 0.535 * t, -0.058 - 0.073 * sin(PI * t)], [0.052, 0.024, 0.047]);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const y = 0.504 - 0.05 * i,
        w = [0.131, 0.166, 0.185, 0.19, 0.184, 0.17, 0.14][i];
      const x = [0.024, 0.025, 0.021, 0.02, 0.036, 0.073, 0.095][i];
      const rib = taperTube(
        [
          [0, y, -0.117],
          [s * w * 0.7, y + 0.008, -0.086],
          [s * w, y - 0.024, 0.017],
          [s * w * 0.79, y - 0.071, 0.113 - i * 0.004],
          [s * x, y - 0.054 + Math.min(i, 4) * 0.009, 0.154 - i * i * 0.0021],
        ],
        0.019,
        0.012,
        7,
        16,
        (t) => 0.017 + 0.004 * sin(t * PI) - (i > 3 ? 0.015 : 0.005) * t ** 5
      );
      b.add(rib, i === 6 ? aged : bone);
    }
    b.cord(
      bone,
      [
        [s * 0.01, 0.46, 0.145],
        [s * 0.1, 0.501, 0.116],
        [s * 0.18, 0.519, 0.049],
        [s * 0.257, 0.505, 0],
      ],
      0.022,
      0.027
    );
    b.oval(aged, [s * 0.126, 0.434, -0.086], [0.087, 0.102, 0.025], -s * 0.48, -s * 0.4);
    b.cord(
      leather,
      [
        [s * 0.227, 0.49, -0.006],
        [s * 0.167, 0.537, -0.083],
        [s * 0.095, 0.403, -0.15],
        [0, 0.31, -0.174],
      ],
      0.033,
      0.024
    );
    b.cord(
      leather,
      [
        [s * 0.223, 0.5, 0.03],
        [s * 0.166, 0.527, 0.09],
        [s * 0.135, 0.437, 0.135],
        [s * 0.178, 0.391, 0.08],
      ],
      0.027
    );
    b.oval(bronze, [s * 0.148, 0.457, 0.154], [0.023, 0.026, 0.01]);
  }
  b.cord(
    bone,
    [
      [0, 0.478, 0.144],
      [0, 0.395, 0.162],
      [0, 0.295, 0.153],
      [0, 0.242, 0.132],
    ],
    0.031,
    0.012
  );
  b.oval(bronze, [0, 0.323, -0.176], [0.064, 0.067, 0.015]);
  b.oval(iron, [0, 0.323, -0.19], [0.05, 0.053, 0.009]);
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3;
    b.oval(gold, [0.021 * sin(a), 0.323 + 0.021 * cos(a), -0.2], [0.009, 0.021, 0.004], -a + 0.65);
    b.oval(silk, [0, 0.54 + i * 0.027, 0.009], [0.195 - i * 0.022, 0.044, 0.156 - i * 0.015], 0.1 - i * 0.12);
  }
  b.mesh(torso, material, [chestWidth, chestScale, 0.8]);
}

function armRig(torso: THREE.Group, s: number, material: THREE.Material, large: boolean) {
  const arm = joint(torso, s * FRAME.shoulderX, FRAME.shoulderRise - chestY),
    elbow = joint(arm, 0, -FRAME.upperArm),
    wrist = joint(elbow, 0, -FRAME.forearm);
  const shoulder = joint(torso, arm.position.x, arm.position.y);
  const upper = new Sculpt(),
    fore = new Sculpt(),
    palm = new Sculpt(),
    guard = new Sculpt();
  upper.oval(bone, [0, 0, 0], [0.055, 0.056, 0.055]);
  upper.cord(
    bone,
    [
      [0, 0, 0],
      [0, -0.14, -0.01],
      [0, -0.26, 0.004],
      [0, -0.34, 0],
    ],
    0.037,
    0.025
  );
  upper.oval(aged, [0, -0.333, 0], [0.05, 0.034, 0.043]);
  upper.plate(leather, -0.232, 0.045, 0.038, 0.039, 0, 0, PI * 2, bronze);
  for (const side of [-1, 1]) {
    fore.cord(
      bone,
      [
        [side * 0.02, 0, 0],
        [side * 0.027, -0.11, side * 0.014],
        [side * 0.014, -0.305, 0],
      ],
      0.021,
      0.014
    );
  }
  fore.plate(leather, -0.128, 0.169, 0.061, 0.056, -0.016);
  for (let i = 0; i < 3; i++)
    fore.plate(
      iron,
      -0.11 - 0.055 * i,
      0.059,
      0.065 - i * 0.004,
      0.058 - i * 0.004,
      -0.005,
      s * 1.1,
      3.7,
      i === 2 ? bronze : edge,
      0.012
    );
  fore.plate(silk, -0.266, 0.039, 0.048, 0.043, -0.004);
  palm.oval(aged, [0, -0.018, 0], [0.041, 0.045, 0.05]);
  // Both the grip and fingers run along local Z.
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.023;
    if (s < 0)
      palm.cord(
        bone,
        [
          [-0.029, -0.019, z],
          [-0.029, -0.076, z],
          [0.009, -0.091, z],
          [0.028, -0.061, z],
        ],
        0.011,
        0.008
      );
    else
      palm.cord(
        bone,
        [
          [0.024, -0.023, z],
          [0.021, -0.078, z],
          [-0.004, -0.123 + Math.abs(z), z * 1.35],
          [-0.034, -0.14 + Math.abs(z), z * 1.55],
        ],
        0.011,
        0.005
      );
  }
  palm.cord(
    bone,
    [
      [-s * 0.02, -0.01, 0.026],
      [-s * 0.042, -0.044, 0.048],
      [-s * 0.012, -0.08, 0.05],
    ],
    0.015,
    0.01
  );
  guard.oval(iron, [s * 0.022, 0.021, -0.012], [0.148, 0.098, 0.153]);
  const rows = large ? 4 : 3;
  for (let i = 0; i < rows; i++) {
    const r = 0.132 + i * 0.018,
      y = 0.078 - i * 0.061;
    guard.plate(iron, y, 0.07, r, 0.139, 0.028, (s * PI) / 2, 3.15, i === rows - 1 ? gold : edge, 0.035);
    for (let j = -2; j <= 2; j++) {
      const a = (s * PI) / 2 + j * 0.565;
      guard.oval(
        i === 0 || i === rows - 1 ? gold : silk,
        [(r + 0.023) * sin(a), y - 0.037 - 0.035 * cos(j * 0.565), 0.162 * cos(a)],
        [0.009, 0.012, 0.009],
        0,
        0,
        6
      );
    }
  }
  for (const side of [-1, 1]) {
    guard.cord(
      bronze,
      [
        [0, 0.072, side * 0.13],
        [s * 0.11, 0.086, side * 0.105],
        [s * 0.175, 0.097, side * 0.067],
        [s * 0.226, 0.143, side * 0.044],
      ],
      0.019,
      0.001
    );
  }
  if (large)
    guard.cord(
      iron,
      [
        [s * 0.09, 0.078, 0],
        [s * 0.167, 0.117, 0],
        [s * 0.211, 0.192, -0.02],
      ],
      0.041,
      0.001
    );
  upper.mesh(arm, material, [0.78, FRAME.upperArm / 0.34, 0.78]);
  fore.mesh(elbow, material, [0.81, FRAME.forearm / 0.316, 0.81]);
  palm.mesh(wrist, material, [0.94, 1, 1]);
  guard.mesh(shoulder, material, [0.74, 0.72, 0.76]);
  return { arm, elbow, wrist, shoulder };
}

function weapon(wrist: THREE.Group, material: THREE.Material) {
  const hilt = joint(wrist, 0, -0.06, 0);
  const blade = new Sculpt();
  blade.cord(
    leather,
    [
      [0, 0, -0.235],
      [0, 0, 0.102],
    ],
    0.019
  );
  for (let i = 0; i < 10; i++) blade.oval(i === 0 ? gold : iron, [0, 0, -0.225 + i * 0.032], [0.023, 0.024, 0.011], 0, 0.4, 8);
  blade.oval(bronze, [0, 0, 0.106], [0.078, 0.078, 0.012], 0, 0, 16);
  blade.oval(iron, [0, 0, 0.114], [0.064, 0.064, 0.012], 0, 0, 16);
  blade.oval(gold, [0, 0, 0.136], [0.02, 0.037, 0.052]);
  // Faceted blade faces and a separate luminous cutting edge.
  const g = new THREE.PlaneGeometry(1, 1, 4, 18);
  for (let i = 0; i <= 18; i++)
    for (let j = 0; j <= 4; j++) {
      const t = i / 18,
        f = i === 18 ? 0.015 : 1 - 0.23 * t;
      g.attributes.position.setXYZ(
        i * 5 + j,
        [0, 0.011, 0, -0.011, 0][j] * f,
        0.105 * t * t + [0.032, 0.009, -0.032, 0.009, 0.032][j] * f,
        0.14 + t * 1.18
      );
    }
  blade.add(g, steel);
  blade.mesh(hilt, material);
  return hilt;
}

function legRig(hips: THREE.Group, s: number, material: THREE.Material) {
  const hip = joint(hips, FRAME.thighX * s, -FRAME.thighDrop),
    knee = joint(hip, 0, -FRAME.thigh),
    foot = joint(knee, 0, -FRAME.shin);
  const upper = new Sculpt(),
    lower = new Sculpt(),
    shoe = new Sculpt();
  upper.add(
    taperTube(
      [
        [0, 0, 0],
        [0, -0.136, 0.01],
        [0, -0.28, 0.014],
        [0, -0.44, 0],
      ],
      0.043,
      0.032,
      9,
      12,
      (t) => 0.028 + 0.016 * (2 * t - 1) ** 4
    ),
    bone
  );
  upper.oval(aged, [0, -0.426, 0], [0.06, 0.051, 0.053]);
  upper.plate(leather, -0.31, 0.066, 0.053, 0.05, 0.004);
  upper.plate(silk, -0.321, 0.022, 0.059, 0.054, 0, 0, PI * 2, 0);
  lower.cord(
    bone,
    [
      [0, 0, 0],
      [0, -0.21, 0.012],
      [0, -0.44, 0],
    ],
    0.038,
    0.026
  );
  lower.cord(
    aged,
    [
      [s * 0.028, -0.032, 0],
      [s * 0.045, -0.15, -0.025],
      [s * 0.025, -0.42, -0.012],
    ],
    0.018,
    0.011
  );
  lower.plate(leather, -0.126, 0.257, 0.082, 0.075, -0.027);
  lower.plate(leather, -0.074, 0.067, 0.057, 0.043, 0.017);
  lower.plate(iron, -0.073, 0.291, 0.088, 0.083, -0.026, 0, 3.84, gold, 0.014);
  lower.cord(
    bronze,
    [
      [0, -0.081, 0.089],
      [0, -0.218, 0.079],
      [0, -0.38, 0.059],
    ],
    0.01,
    0.004
  );
  lower.oval(iron, [0, -0.012, 0.046], [0.08, 0.083, 0.051]);
  lower.oval(bronze, [0, -0.017, 0.094], [0.021, 0.041, 0.009]);
  lower.plate(silk, -0.366, 0.052, 0.064, 0.061, -0.002);
  shoe.oval(leather, [0, -0.042, 0.046], [0.084, 0.034, 0.149]);
  shoe.oval(iron, [0, -0.018, 0.092], [0.079, 0.045, 0.098]);
  shoe.oval(leather, [0, 0.005, 0], [0.066, 0.061, 0.081]);
  for (let i = 0; i < 3; i++)
    shoe.cord(
      i === 2 ? bronze : edge,
      [
        [-0.073, -0.035, 0.06 + i * 0.043],
        [0, 0.037 - i * 0.01, 0.06 + i * 0.043],
        [0.073, -0.035, 0.06 + i * 0.043],
      ],
      0.006
    );
  upper.mesh(hip, material, [0.86, FRAME.thigh / 0.443, 0.86]);
  lower.mesh(knee, material, [0.86, FRAME.shin / 0.443, 0.86]);
  shoe.oval(leather, [0, 0.024, 0], [0.061, 0.086, 0.066]);
  shoe.mesh(foot, material, [0.9, 1, 1], [0, 0.076 - FRAME.ankle, 0]);
  return { hip, knee, foot };
}

function sculptWarrior(root: THREE.Group, twin: boolean) {
  const material = M(0xffffff, {
    ...(atlas ??= makeAtlas()),
    metalness: 1,
    roughness: 1,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const hips = joint(root, 0, FRAME.hipsY),
    torso = joint(hips, 0, chestY),
    head = joint(torso, 0, FRAME.headRise - chestY, 0.033);
  head.scale.set(FRAME.head / 0.36, FRAME.head / 0.326, FRAME.head / 0.354);
  const waist = new Sculpt();
  waist.oval(aged, [0, 0.004, -0.036], [0.163, 0.097, 0.112]);
  waist.plate(leather, 0.113, 0.139, 0.176, 0.136, 0.038);
  waist.plate(silk, 0.078, 0.064, 0.197, 0.166, 0.018);
  waist.oval(bronze, [0, 0.047, 0.19], [0.078, 0.059, 0.021]);
  waist.oval(iron, [0, 0.047, 0.208], [0.057, 0.042, 0.009]);
  waist.oval(gold, [0, 0.047, 0.217], [0.019, 0.033, 0.005]);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * PI) / 3;
    for (let j = 0; j < 3; j++)
      waist.plate(iron, 0.006 - 0.072 * j, 0.084, 0.21 + j * 0.032, 0.174 + j * 0.029, 0.04, a, 0.96, j === 2 ? bronze : edge, 0.018);
    for (const off of [-0.29, 0, 0.29])
      waist.oval(gold, [0.244 * sin(a + off), -0.06, 0.209 * cos(a + off)], [0.011, 0.012, 0.011], 0, 0, 6);
  }
  waist.mesh(hips, material, [0.82, 0.87, 0.8]);
  const skirt = joint(hips, 0, -0.095, -0.137),
    flag = joint(torso, twin ? 0.095 : -0.095, 0.559 * chestScale, -0.103);
  const tabard = joint(hips, 0, 0.029, 0.145);
  for (const [pivot, w, h, wrap, tint] of [
    [skirt, 0.49, 0.65, 0.175, leather],
    [tabard, 0.135, 0.49, 0, silk],
    [flag, 0.105, 0.72, 0, silk],
  ] as const) {
    const fabric = new Sculpt();
    const g = tatteredCloth(w, h, wrap, twin ? 13 : 6, 0.31);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = g.attributes.uv.getX(i),
        v = 1 - g.attributes.uv.getY(i);
      p.setXYZ(
        i,
        p.getX(i) * (1 + 0.42 * v),
        p.getY(i),
        p.getZ(i) + 0.013 * sin(18 * u + 2 * v) + (pivot === flag ? -0.21 : 0.18) * v
      );
    }
    if (pivot === skirt) g.rotateY(PI);
    fabric.add(g, tint);
    if (pivot === tabard) {
      for (const s of [-1, 1])
        fabric.cord(
          bronze,
          [
            [0, -0.14, 0.076],
            [s * 0.042, -0.211, 0.107],
            [0, -0.287, 0.139],
          ],
          0.006,
          0.003
        );
    }
    fabric.mesh(pivot, material);
  }

  chest(torso, material);
  const jaw = skull(head, material, twin);
  const right = armRig(torso, -1, material, twin),
    left = armRig(torso, 1, material, !twin);
  const blade = weapon(right.wrist, material);
  return {
    hips,
    torso,
    head,
    jaw,
    skirt,
    tabard,
    flag,
    right,
    left,
    blade,
    material,
    legR: legRig(hips, -1, material),
    legL: legRig(hips, 1, material),
  };
}

// Keep just the two unanimated suits in memory. Summons share their geometry
// and atlas, but each has its own pose, recoil and flash material.
type Suit = ReturnType<typeof sculptWarrior>;
const suits = new Map<boolean, Suit>();
export function skeletonRig(root: THREE.Group, twin: boolean) {
  let suit = suits.get(twin);
  if (!suit) {
    suit = sculptWarrior(new THREE.Group(), twin);
    suits.set(twin, suit);
  }
  const material = suit.material.clone();
  const joints = new Map<THREE.Group, THREE.Group>();
  function copy(source: THREE.Group, parent: THREE.Group) {
    const node = source.clone(false);
    parent.add(node);
    joints.set(source, node);
    for (const part of source.children) {
      if (part instanceof THREE.Group) copy(part, node);
      else if (part instanceof THREE.Mesh) node.add(new THREE.Mesh(part.geometry, material));
    }
  }
  copy(suit.hips, root);
  function remap<T extends Record<string, THREE.Group>>(parts: T): T {
    return Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, joints.get(part)!])) as T;
  }
  const { right, left, legR, legL, material: _template, ...body } = suit;
  return { ...remap(body), material, right: remap(right), left: remap(left), legR: remap(legR), legL: remap(legL) };
}
