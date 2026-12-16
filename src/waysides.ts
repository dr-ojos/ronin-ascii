// Details at walking height. All coordinates are in the same space as the roads.
import * as THREE from 'three';
import { CLS, M, tagMat } from './materials';
import { addCollider } from './physics';
import { groundY } from './terrain';
import { place, seeded, pavedRect, pavedDisc } from './map';
import { MT, G, add, box, disc, hangingLantern, post, site } from './structures';

const straw = tagMat(M(0xb08a4a, { roughness: 1 }), CLS.wood);
const paper = tagMat(M(0xfff5db, { side: THREE.DoubleSide, roughness: 1 }), CLS.wood);

function cord(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, sag: number, radius: number, mat: THREE.Material) {
  const points = Array.from({ length: 21 }, (_, i) => {
    const t = i / 20, p = a.clone().lerp(b, t);
    p.y -= sag * Math.sin(t * Math.PI);
    return p;
  });
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, radius, 6), mat));
  return points;
}

/** A sagging shimenawa, folded shide and straw tassels under the crossbeam. */
export function dressGate(g: THREE.Group) {
  const rope = cord(g, new THREE.Vector3(-2.3, 3.42, 0.21), new THREE.Vector3(2.3, 3.42, 0.21), 0.38, 0.057, straw);
  for (const i of [2, 6, 10, 14, 18]) {
    const p = rope[i];
    for (let k = 0; k < 4; k++) {
      const fold = add(g, G.plane, paper, p.x + k * 0.036, p.y - 0.09 - 0.093 * k, p.z + 0.017 * k, 0.136, 0.16, 1);
      fold.rotation.z = k % 2 ? 0.83 : -0.19;
    }
  }
  for (const i of [4, 8, 12, 16]) {
    const p = rope[i];
    add(g, new THREE.CylinderGeometry(0.027, 0.072, 0.28, 7), straw, p.x, p.y - 0.15, p.z, 1, 1, 1);
  }
  for (const x of [-2.3, 2.3]) {
    post(g, 0.39, 0.27, MT.foundation, x, 0, 0);
    post(g, 0.28, 0.55, MT.black, x, 0.26, 0);
    for (const y of [0.78, 3.28, 3.36]) post(g, 0.29, 0.045, straw, x, y, 0);
  }
}

const slate = tagMat(M(0x777468, { roughness: 0.96 }), CLS.ground);
/** Flush, segmented stone bands around the well and the shrine crossroads. */
function stoneRing(g: THREE.Group, x: number, y: number, z: number, r: number, width: number) {
  const n = Math.round(r * 7), ring = new THREE.InstancedMesh(G.box, slate, n);
  const random = seeded(n), m = new THREE.Matrix4(), color = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    m.makeRotationY(a).scale(new THREE.Vector3(6.18 * r / n, 0.12, width));
    ring.setMatrixAt(i, m.setPosition(x + Math.sin(a) * r, y - 0.039 + random() * 0.008, z + Math.cos(a) * r));
    ring.setColorAt(i, color.setScalar(0.48 + random() * 0.54));
  }
  g.add(ring);
}

function villageLanterns() {
  const pl = place('aldea'), y = pl.level!, g = new THREE.Group();
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.36, x = pl.x + Math.cos(a) * 13, z = pl.z + Math.sin(a) * 13;
    post(g, 0.1, 4.8, MT.wood, x, y, z); addCollider({ x, z, r: 0.2 }); ring.push(new THREE.Vector3(x, y + 4.6, z));
  }
  stoneRing(g, pl.x, y + 0.06, pl.z, 14.87, 0.46);
  stoneRing(g, pl.x, y + 0.06, pl.z, 3.7, 0.34);
  for (const [i, a] of ring.entries()) {
    const points = cord(g, a, ring[(i + 1) % ring.length], 0.56, 0.025, MT.wood);
    post(g, 0.18, 0.43, MT.stoneD, a.x, y, a.z);
    post(g, 0.14, 0.11, MT.red, a.x, a.y + 0.13, a.z);
    for (const k of [4, 8, 12, 16]) {
      const p = points[k];
      hangingLantern(g, p.x, p.y - 0.249, p.z, 0.69);
    }
  }
  site(g, pl.x, pl.z, 16, false);
}

function signFace(left: string, right: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const ctx = c.getContext('2d')!, random = seeded(51);
  ctx.fillStyle = '#361e19'; ctx.fillRect(0, 0, 512, 192);
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = i % 2 ? '#eb94541b' : '#170e1252';
    ctx.fillRect(random() * 640 - 140, random() * 192, 80 + random() * 290, random() * 3);
  }
  ctx.strokeStyle = '#c69353'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, 496, 176);
  ctx.font = 'bold 68px Georgia, serif'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff0b9'; ctx.fillText(left, 113, 58, 368);
  ctx.textAlign = 'right'; ctx.fillText(right, 399, 141, 368);
  for (let i = 0; i < 2; i++) {
    ctx.beginPath(); ctx.moveTo(84, 34); ctx.lineTo(39, 56); ctx.lineTo(84, 78);
    ctx.strokeStyle = '#ffb252'; ctx.lineWidth = 12; ctx.stroke();
    ctx.translate(512, 192); ctx.rotate(Math.PI);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return tagMat(M(0xffffff, { map, emissiveMap: map, emissive: 0x7e705b, roughness: 1 }), CLS.wood);
}

// Face the incoming traveller. The reverse swaps the arrows for the return trip.
function waypost(x: number, z: number, yaw: number, left: string, right: string) {
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = yaw;
  g.name = 'waypost-' + left + '-' + right;
  post(g, 0.34, 0.36, MT.foundation, 0, -0.12, 0);
  box(g, 0.21, 2.95, 0.21, MT.wood, 0, 0, 0);
  for (const h of [0.37, 0.49, 1.15, 2.31]) box(g, 0.25, 0.07, 0.25, MT.red, 0, h, 0);
  box(g, 2.53, 0.96, 0.25, MT.woodL, 0, 1.29, 0);
  add(g, G.plane, signFace(left, right), 0, 1.77, 0.129, 2.48, 0.93, 1);
  add(g, G.plane, signFace(right, left), 0, 1.77, -0.129, 2.48, 0.93, 1, Math.PI);
  for (const s of [-1, 1]) {
    const roof = box(g, 3.12, 0.10, 0.77, MT.roof, 0, 2.62, s * 0.34);
    roof.rotation.x = s * 0.51;
  }
  box(g, 3.2, 0.15, 0.21, MT.black, 0, 2.86, 0);
  box(g, 3.69, 0.12, 0.16, MT.red, 0, 2.36, 0);
  for (const s of [-1, 1]) hangingLantern(g, s * 1.62, 1.99, 0, 0.86);
  addCollider({ x, z, r: 0.32 }); disc(x, z, 0.45);
  site(g, x, z, 3);
}

export function buildWaysides() {
  villageLanterns();
  const g = new THREE.Group();
  const court = new THREE.Mesh(new THREE.CircleGeometry(3.85, 56), MT.pavers);
  court.rotation.x = -Math.PI / 2; court.position.set(0, 0.058, 9); g.add(court);
  pavedDisc(0, 9, 3.85, 3.96);
  // The entry path and the shrine court already have exact limits in grassKeep.
  pavedRect([0, -4.4, 3.12, 21.4, 0], false);
  pavedRect([0, -23, 24, 16, 0], false);
  stoneRing(g, 0, 0.058, 9, 3.79, 0.32);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 21.4), MT.lane);
  bed.rotation.x = -Math.PI / 2; bed.position.set(0, 0.009, -4.4); g.add(bed);
  site(g, 0, -2, 17, false);
  waypost(5.25, 6.45, Math.PI - 0.45, 'Kiri', 'Lago');
  waypost(66.4, 2.9, -1.13, 'Kuro', 'Kiri');
  waypost(-75, 20, 1.39, 'Lago', 'Pagoda');
  waypost(-115, -60, 0.52, 'Viento', 'Pagoda');
  waypost(146, -62, -0.85, 'Kiri', 'Brasas');
  waypost(154, 251, -2.45, 'Bambú', 'Marea');
  waypost(355, 153, Math.PI, 'Torii', 'Cerezos');
  waypost(356, -161, -1.28, 'Rayo', 'Asagiri');
}
