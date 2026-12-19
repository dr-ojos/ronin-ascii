// A hollow strongbox and a separately hinged, barrel-vaulted lid. Each kind is
// built only once and batched by finish. Local +Z faces the lock.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, M, tagMat } from './materials';
import { makeEnergyPillarMat } from './vfx-art';
import { agedOak, forged } from './chest-finishes';
import { seeded } from './map';
import type { Chest } from './types';

const styles = {
  oculto: { wood: 0xb17a4c, band: 0x535356, rim: 0xb89565, jewel: 0x63d4ab, rise: 0.205, ribs: 2 },
  guarida: { wood: 0xa84228, band: 0x875439, rim: 0xe7ac55, jewel: 0xff9223, rise: 0.296, ribs: 3 },
  guardian: { wood: 0x684280, band: 0x53637b, rim: 0xd4d9e3, jewel: 0xc276ff, rise: 0.342, ribs: 3 },
  shiden: { wood: 0x0a1433, band: 0x253968, rim: 0x8accfb, jewel: 0x00f5ff, rise: 0.383, ribs: 5 },
  eclipse: { wood: 0x0b0a10, band: 0x201e2a, rim: 0x877796, jewel: 0xbd4dff, rise: 0.383, ribs: 5 },
  legendario: { wood: 0x093d3d, band: 0xc07a22, rim: 0xffdf86, jewel: 0x46ffcb, rise: 0.41, ribs: 5 },
  jefe: { wood: 0x58282a, band: 0xa36431, rim: 0xffc667, jewel: 0xff3012, rise: 0.383, ribs: 5 }
};
const box = new THREE.BoxGeometry(),
  stud = new THREE.SphereGeometry(1, 8, 5);
const jewel = new THREE.OctahedronGeometry(1),
  ring = new THREE.TorusGeometry(1, 0.128, 6, 24);
const plate = new THREE.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8);
const velvet = tagMat(M(0x380e16, { roughness: 1 }), CLS.wood);
const coin = tagMat(M(0xffc656, { metalness: 0.63, emissive: 0x9c580c }), CLS.light);
const mon = new THREE.CylinderGeometry(0.052, 0.052, 0.014, 12);
const dark = forged(0x39373a);
const hinge = 0.64,
  depth = 0.7;
const round = (w: number, h: number, d: number, r = 0.009) => new RoundedBoxGeometry(w, h, d, 1, r);

type Parts = Map<THREE.Material, THREE.BufferGeometry[]>;
function put(
  parts: Parts,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.scale(sx, sy, sz)
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)))
    .translate(x, y, z);
  // Project after assembly so a thin strap and a wide board share the
  // same scratch scale, with independent grain across adjacent staves.
  if ((mat as THREE.MeshStandardMaterial).map) {
    const { position: p, normal: n, uv } = g.attributes;
    const size = mat === dark ? 3.7 : 2.45;
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.68,
        top = Math.abs(n.getY(i)) > 0.68;
      uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) * size + y, (top ? p.getZ(i) : p.getY(i)) * size + z);
    }
  }
  let list = parts.get(mat);
  if (!list) parts.set(mat, (list = []));
  list.push(g);
}
function merged(parts: Parts) {
  const g = new THREE.Group();
  for (const [mat, geos] of parts) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// Raised, bevelled appliqués on either side of the key escutcheon.
function relief(points: number[][], side: number) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * side, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 1 });
}
const templates = new Map<Chest['kind'], { body: THREE.Group; lid: THREE.Group; loot: THREE.Group }>();
function template(kind: Chest['kind']) {
  const cached = templates.get(kind);
  if (cached) return cached;
  const style = styles[kind],
    boss = kind === 'legendario' || kind === 'jefe' || kind === 'eclipse' || kind === 'shiden',
    rare = boss || kind === 'guardian';
  const wood = kind === 'legendario' || kind === 'eclipse' || kind === 'shiden' ? forged(style.wood) : agedOak(style.wood),
    metal = forged(style.band),
    rim = forged(style.rim, true);
  const crystal = tagMat(
    M(style.jewel, { emissive: style.jewel, emissiveIntensity: 1.45, flatShading: true, roughness: 0.19 }),
    CLS.light
  );
  const body: Parts = new Map(),
    lid: Parts = new Map(),
    loot: Parts = new Map();
  const random = seeded(style.wood);
  const foot = round(0.158, 0.124, 0.163, 0.019),
    board = round(1.1, 0.146, 0.06);
  put(body, round(1.163, 0.105, 0.765, 0.017), dark, 0, 0.123, 0);
  put(body, round(1.133, 0.022, 0.755), rim, 0, 0.157, 0);
  put(body, box, velvet, 0, 0.213, 0, 0.996, 0.095, 0.615);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = 0.248 + i * 0.15;
      put(body, board, wood, 0, y, s * 0.322, 1, 1, 1, 0, 0, random() * 0.005);
      put(body, board, wood, s * 0.52, y, 0, 0.53, 1, 1, 0, Math.PI / 2);
    }
    put(body, box, dark, 0, 0.608, s * 0.332, 1.165, 0.062, 0.084);
    put(body, box, dark, s * 0.544, 0.608, 0, 0.074, 0.062, 0.612);
    put(body, box, rim, 0, 0.583, s * 0.372, 1.135, 0.012, 0.012);
    put(body, plate, metal, s * 0.563, 0.46, 0, 0.11, 0.1, 0.037, 0, Math.PI / 2);
    put(body, ring, rim, s * 0.599, 0.36, 0, 0.103, 0.092, 0.11, 0, Math.PI / 2);
    for (const t of [-1, 1]) {
      put(body, foot, metal, s * 0.481, 0.065, t * 0.301);
      put(body, box, rim, s * 0.481, 0.025, t * 0.301, 0.158, 0.017, 0.166);
      for (const x of [0.328, 0.508]) {
        put(body, box, x > 0.4 ? dark : metal, x * s, 0.379, t * 0.355, 0.103, 0.424, 0.037);
        for (const dx of [-0.041, 0.041]) put(body, box, rim, x * s + dx, 0.38, t * 0.375, 0.008, 0.414, 0.009);
        for (const y of [0.215, 0.38, 0.546]) put(body, stud, rim, x * s, y, t * 0.376, 0.017, 0.017, 0.011);
      }
      put(body, box, dark, s * 0.555, 0.38, t * 0.299, 0.031, 0.427, 0.123);
      for (const y of [0.21, 0.538]) put(body, stud, rim, s * 0.575, y, t * 0.29, 0.013, 0.022, 0.022);
    }
    put(
      body,
      relief(
        [
          [0.55, 0.17],
          [0.55, 0.31],
          [0.477, 0.271],
          [0.39, 0.258],
          [0.286, 0.18]
        ],
        s
      ),
      metal,
      0,
      0,
      0.381
    );
    if (kind !== 'oculto') {
      const wing = boss
        ? [
            [0.042, 0.564],
            [0.448, 0.695],
            [0.383, 0.57],
            [0.239, 0.51],
            [0.305, 0.505],
            [0.253, 0.438],
            [0.12, 0.421]
          ]
        : [
            [0.059, 0.54],
            [0.298, 0.567],
            [0.224, 0.483],
            [0.285, 0.483],
            [0.167, 0.388],
            [0.097, 0.39]
          ];
      put(body, relief(wing, s), rim, 0, 0, 0.392);
      put(
        body,
        relief(
          [
            [0.095, 0.526],
            [boss ? 0.389 : 0.246, boss ? 0.634 : 0.545],
            [0.182, 0.494]
          ],
          s
        ),
        metal,
        0,
        0,
        0.411
      );
    }
  }
  // Layers of dark iron show through the worn gilt edges. The gemstone is cut in relief.
  const teeth = boss ? 12 : rare ? 8 : 4;
  for (let i = 0; i < teeth; i++) {
    const a = (i * 2 * Math.PI) / teeth;
    put(body, jewel, rim, 0.129 * Math.sin(a), 0.452 + 0.142 * Math.cos(a), 0.411, 0.043, i % 2 ? 0.048 : 0.077, 0.025, 0, 0, -a);
  }
  put(body, plate, dark, 0, 0.453, 0.415, 0.159, 0.164, 0.04);
  put(body, plate, rim, 0, 0.453, 0.439, 0.144, 0.147, 0.016);
  put(body, plate, metal, 0, 0.453, 0.454, 0.116, 0.121, 0.019);
  put(body, ring, dark, 0, 0.453, 0.47, 0.083, 0.087, 0.09);
  put(body, jewel, crystal, 0, 0.453, 0.482, 0.061, 0.092, 0.046);
  // Barrel staves and the forged hoops follow the same ellipse. The inside
  // remains hollow when the whole assembly swings up around its rear edge.
  const rise = style.rise,
    zc = depth / 2;
  const point = (angle: number, r = 0) => new THREE.Vector2(0.051 + (rise + r) * Math.sin(angle), zc + (0.355 + r) * Math.cos(angle));
  const arc = (x: number, width: number, r: number, thickness: number, mat: THREE.Material, n: number, gap = 0) => {
    if (gap <= 0) {
      const profile = new THREE.Shape();
      const outside = r + thickness / 2,
        inside = r - thickness / 2;
      for (const edge of [outside, inside])
        for (let j = 0; j <= n; j++) {
          const a = point(((edge === outside ? j : n - j) * Math.PI) / n, edge);
          if (j === 0 && edge === outside) profile.moveTo(zc - a.y, a.x);
          else profile.lineTo(zc - a.y, a.x);
        }
      profile.closePath();
      put(
        lid,
        new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false }),
        mat,
        x - width / 2,
        0,
        zc,
        1,
        1,
        1,
        0,
        Math.PI / 2
      );
      return;
    }
    for (let j = 0; j < n; j++) {
      const a = point((j * Math.PI) / n, r),
        b = point(((j + 1) * Math.PI) / n, r);
      put(
        lid,
        box,
        mat,
        x,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2,
        width,
        thickness,
        a.distanceTo(b) - gap,
        Math.atan2(a.x - b.x, b.y - a.y)
      );
    }
  };
  for (const s of [-1, 1]) {
    put(lid, box, metal, 0, 0.037, zc + s * 0.347, 1.155, 0.074, 0.058);
    put(lid, box, rim, 0, 0.016, zc + s * 0.379, 1.161, 0.016, 0.011);
    // Recessed end panels close the vault and frame the carrying rings.
    const side = new THREE.Shape();
    side.moveTo(-0.356, 0);
    side.lineTo(0.356, 0);
    side.absellipse(0, 0.05, 0.356, rise, 0, Math.PI, false, 0);
    side.closePath();
    put(
      lid,
      new THREE.ExtrudeGeometry(side, { depth: 0.047, bevelEnabled: false }),
      wood,
      s * 0.517,
      0,
      zc,
      1,
      1,
      1,
      0,
      (s * Math.PI) / 2
    );
    put(lid, plate, metal, s * 0.568, rise * 0.4, zc, 0.105, 0.104, 0.028, 0, Math.PI / 2);
    put(lid, stud, rim, s * 0.584, rise * 0.4, zc, 0.018, 0.047, 0.047);
    put(body, plate, metal, s * 0.338, 0.643, -0.381, 0.044, 0.044, 0.151, 0, Math.PI / 2);
  }
  arc(0, 1.054, -0.035, 0.04, dark, 16);
  arc(0, 1.06, 0, 0.043, wood, 11, 0.005);
  const ribs = [-0.519, -0.328, 0.328, 0.519];
  if (style.ribs >= 3) ribs.push(0);
  if (style.ribs === 5) ribs.push(-0.196, 0.196);
  for (const x of ribs) {
    const width = Math.abs(x) === 0.196 ? 0.046 : x === 0 ? 0.14 : 0.106;
    arc(x, width, 0.033, 0.046, metal, 24);
    for (const s of [-1, 1]) arc(x + s * (width / 2 - 0.009), 0.014, 0.056, 0.014, rim, 24);
    for (let j = 0; j < 7; j++) {
      const a = ((j + 0.5) * Math.PI) / 7,
        p = point(a, 0.06);
      put(lid, stud, rim, x, p.x, p.y, 0.017, 0.017, 0.017);
    }
  }
  if (rare) {
    for (const s of [-1, 1])
      for (let i = 0; i < (boss ? 3 : 2); i++) {
        const x = s * (0.12 + i * 0.066),
          h = (boss ? 0.227 : 0.162) - i * 0.035;
        put(lid, jewel, metal, x, rise + 0.053 + h * 0.45, zc, 0.048, h * 0.61, 0.109, 0, 0, -s * 0.36);
        put(lid, jewel, kind === 'jefe' ? rim : crystal, x, rise + 0.064 + h * 0.45, zc, 0.019, h * 0.62, 0.112, 0, 0, -s * 0.36);
      }
    put(lid, ring, rim, 0, rise + 0.084, zc, 0.103, 0.104, 0.105, Math.PI / 2);
    put(lid, jewel, crystal, 0, rise + 0.087, zc, 0.062, 0.036, 0.073);
  }
  if (kind === 'legendario') {
    // A rising sun between two fans of hammered gold, hinged with the lid.
    const y = rise + .235;
    put(lid, ring, rim, 0, y, zc, .165, .165, .16);
    put(lid, jewel, crystal, 0, y, zc, .092, .14, .076);
    for (let i = -3; i <= 3; i++) {
      const a = i * Math.PI / 7;
      put(lid, jewel, rim, Math.sin(a)*.205, y+Math.cos(a)*.205, zc, .033, i%2 ? .079 : .125, .036, 0, 0, -a);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = s*(.32+i*.086), h = rise+.14-i*.031;
        put(lid, jewel, rim, x,h,zc, .053,.237,.09, 0,0,-s*(.73+i*.13));
        put(lid, jewel, metal, x,h,zc, .021,.18,.094, 0,0,-s*(.73+i*.13));
      }
    }
  }
  put(lid, box, metal, 0, 0.024, depth + 0.048, 0.13, 0.121, 0.033);
  put(lid, stud, rim, 0, 0.032, depth + 0.072, 0.029, 0.029, 0.017);
  for (let i = 0; i < 68; i++) {
    const a = random() * Math.PI * 2,
      d = Math.sqrt(random());
    put(
      loot,
      mon,
      coin,
      Math.cos(a) * d * 0.431,
      0.515 + (1 - d) * 0.105 + random() * 0.033,
      Math.sin(a) * d * 0.239,
      1,
      1,
      1,
      random() * 0.48,
      0,
      random() - 0.5
    );
  }
  const result = { body: merged(body), lid: merged(lid), loot: merged(loot) };
  if (kind === 'legendario') {
    // The beacon shares the coins' opening animation and cached resources.
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.14, .42, 4.6, 20, 1, true),
      makeEnergyPillarMat(0xfff5ba, 0xffa51c, .76));
    beacon.name = 'luz-legendaria';
    beacon.position.y = 3.1;
    result.loot.add(beacon);
  }
  templates.set(kind, result);
  return result;
}

function buildSeal() {
  const parts: Parts = new Map(),
    wax = tagMat(M(0xa30f0b, { roughness: 0.37, emissive: 0x360605 }), CLS.wood);
  const paper = agedOak(0xe4c891),
    ink = forged(0x9d3328),
    chain = forged(0x796454, true);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      put(
        parts,
        ring,
        chain,
        s * 0.56 * t,
        0.45 + 0.26 * t * t,
        0.545 - 0.141 * t,
        0.027,
        0.016,
        0.022,
        i % 2 ? 1.1 : 0.1,
        0,
        s * t * 0.72
      );
    }
    const strip = new THREE.Group();
    strip.position.set(0, 0.468, 0.546);
    strip.rotation.z = s * 0.51;
    const at = (x: number, y: number) => strip.localToWorld(new THREE.Vector3(x, y, 0));
    put(parts, box, paper, 0, 0.468, 0.546 + s * 0.003, 0.09, 0.521, 0.004, 0, 0, s * 0.51);
    for (const dx of [-0.034, 0.034]) {
      const p = at(dx, 0);
      put(parts, box, ink, p.x, p.y, 0.554, 0.004, 0.49, 0.004, 0, 0, s * 0.51);
    }
    for (const t of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const p = at(0, t * (0.138 + i * 0.024));
        put(parts, box, ink, p.x, p.y, 0.554, 0.022 + (i % 2) * 0.022, 0.009, 0.004, 0, 0, s * 0.51 + i * 0.19);
      }
  }
  put(parts, plate, wax, 0, 0.467, 0.562, 0.116, 0.118, 0.03);
  put(parts, ring, chain, 0, 0.467, 0.58, 0.081, 0.081, 0.084);
  put(parts, jewel, chain, 0, 0.467, 0.584, 0.039, 0.061, 0.017);
  const seal = merged(parts);
  seal.name = 'seal';
  return seal;
}
let seal: THREE.Group | undefined;
const seam = new THREE.BoxGeometry(1.144, 0.016, 0.759);
export function chestModel(kind: Chest['kind'], state: Chest['state']) {
  const t = template(kind),
    g = t.body.clone(),
    lid = t.lid.clone(),
    loot = t.loot.clone();
  g.name = 'cofre-' + kind;
  loot.name = 'loot';
  loot.visible = state !== 'open';
  lid.position.set(0, hinge, -depth / 2);
  if (state === 'open') lid.rotation.x = -1.9;
  if (state === 'sealed') g.add((seal ??= buildSeal()).clone());
  const glow = new THREE.Mesh(
    seam,
    tagMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(styles[kind].jewel).multiplyScalar(6),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      }),
      CLS.fx
    )
  );
  glow.name = 'glow';
  glow.position.y = hinge;
  g.add(lid, loot, glow);
  g.scale.setScalar(kind === 'legendario' ? 1.6 : kind === 'jefe' || kind === 'eclipse' || kind === 'shiden' ? 1.35 : kind === 'guardian' ? 1.18 : 1);
  return { g, lid };
}
