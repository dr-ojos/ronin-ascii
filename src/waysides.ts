// Details at walking height. All coordinates are in the same space as the roads.
import * as THREE from 'three';
import { CLS, M, tagMat } from './materials';
import { addCollider } from './physics';
import { place, seeded, pavedRect, pavedDisc } from './map';
import { MT, G, add, hangingLantern, post, site } from './structures';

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
}
