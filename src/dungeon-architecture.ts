import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addPropBox, DM } from './dungeon-art';
import type { DungeonFinish } from './dungeon-finishes';
import { CLS, M, tagMat } from './materials';
import { surfaceMaterial } from './surfaces';
import { DUNGEON_ORIGIN } from './state';

const brass = tagMat(M(0xcd984c, { metalness: .62, roughness: .4, emissive: 0x673819, emissiveIntensity: .31 }), CLS.wood);
const slate = tagMat(surfaceMaterial(M(0x383944), 'stone'), CLS.ground);
const sight = new THREE.Ray(), hit = new THREE.Vector3();
const overhead = new Map<THREE.Group, THREE.Box3>();

const walls: THREE.Box3[] = [];
export function clearDungeonView() { overhead.clear(); walls.length = 0; }
export function registerWall(x: number, y: number, z: number, halfX: number, halfZ: number, height: number) {
  walls.push(new THREE.Box3(
    new THREE.Vector3(x - halfX, y, z - halfZ),
    new THREE.Vector3(x + halfX, y + height, z + halfZ)
  ));
}

export function registerPassage(group: THREE.Group, width: number, bottom: number, top: number) {
  group.updateMatrix();
  overhead.set(group, new THREE.Box3(
    new THREE.Vector3(-width / 2, bottom, -1.1), new THREE.Vector3(width / 2, top, 1.1)
  ).applyMatrix4(group.matrix));
}

export function updateDungeonView(camera: THREE.Vector3, target: THREE.Vector3) {
  sight.origin.set(target.x - DUNGEON_ORIGIN.x, target.y, target.z - DUNGEON_ORIGIN.z);
  let length = sight.direction.subVectors(camera, target).length();
  sight.direction.normalize();
  // Keep the camera on the player's side of the wall when looking along a side passage.
  for (const box of walls) {
    if (!sight.intersectBox(box, hit)) continue;
    const distance = hit.distanceTo(sight.origin);
    if (distance < length + .4) length = Math.min(length, Math.max(1.5, distance - .4));
  }
  camera.copy(target).addScaledVector(sight.direction, length);
  for (const [object, box] of overhead) {
    object.visible = !sight.intersectBox(box, hit) || hit.distanceTo(sight.origin) > length;
  }
}

// Bake the fixed ornaments by material, retaining separate spans for camera cutaways.
export function bakeStonework(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.Material;
    let list = parts.get(m);
    if (!list) parts.set(m, list = []);
    list.push(o.geometry.applyMatrix4(o.matrixWorld));
  });
  group.clear();
  for (const [mat, list] of parts) {
    group.add(new THREE.Mesh(mergeGeometries(list), mat));
    for (const part of list) part.dispose();
  }
  return group;
}

function post(g: THREE.Group, x: number, y: number, z: number, r: number, h: number, mat: THREE.Material, top = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 8), mat);
  m.position.set(x, y + h / 2, z); g.add(m);
  return m;
}

function lantern(g: THREE.Group, f: DungeonFinish, x: number, y: number, z: number, r: number) {
  post(g, x, y, z, r * 1.15, .11, brass);
  post(g, x, y + .11, z, r, 2.45 * r, f.lamp);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    post(g, x + r * Math.cos(a), y, z + r * Math.sin(a), .025, 2.45 * r + .12, DM.iron);
  }
  const cap = y + .11 + 2.45 * r;
  post(g, x, cap, z, r * 1.5, r, slate, r * .45);
  post(g, x, cap + r, z, r * .42, r * .65, brass, .018);
}

export function gate(parent: THREE.Group, f: DungeonFinish, x: number, y: number, z: number, span: number, across: boolean) {
  const g = new THREE.Group(), half = span / 2;
  for (const side of [-1, 1]) {
    const px = side * half;
    addPropBox(g, 1.48, .42, 1.58, slate, px, 0, 0);
    post(g, px, .42, 0, .74, .46, brass, .53);
    post(g, px, .88, 0, .53, 4.25, f.lacquer, .45);
    for (const h of [.9, 1.12, 3.95, 4.15]) post(g, px, h, 0, .55, .09, brass);
    for (let i = 0; i < 3; i++) {
      addPropBox(g, 1.3 + i * .58, .22, 1.4 + i * .21, i === 1 ? brass : slate, px, 4.31 + .22 * i, 0);
    }
    const lx = side * (half - 1.23);
    post(g, lx, 4, 0, .034, 1.34, brass);
    lantern(g, f, lx, 3.23, 0, .325);
    for (const face of [-1, 1]) {
      addPropBox(g, span / 2 - 1, .08, .08, brass, side * (half / 2 + .38), 5.57, face * .67);
    }
  }
  for (const face of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.85, 48), f.crest);
    disc.position.set(0, 5.53, face * .78); disc.rotation.y = face < 0 ? Math.PI : 0;
    g.add(disc);
  }
  addPropBox(g, span + 2.8, .84, 1.32, f.lacquer, 0, 5.02, 0);
  // The cap curves up towards its ends, with a gilded edge under the eaves.
  const w = half + 1.95, lift = (t: number) => .79 * t ** 6;
  for (let i = -10; i < 10; i++) {
    const a = lift(i / 10), b = lift((i + 1) / 10), l = Math.hypot(w / 10, b - a);
    for (const [dy, h, d, mat] of [[0, .14, 2.04, brass], [.14, .41, 2.18, slate]] as const) {
      const m = addPropBox(g, l + .1, h, d, mat, (i + .5) * w / 10, 5.86 + (a + b) / 2 + dy, 0);
      m.rotation.z = Math.atan2(b - a, w / 10);
    }
  }
  bakeStonework(g);
  g.position.set(x, y, z); g.rotation.y = across ? Math.PI / 2 : 0;
  parent.add(g);
  registerPassage(g, span + 3, 3.2, 7.4);
}

export function medallion(parent: THREE.Group, f: DungeonFinish, x: number, y: number, z: number, r: number) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 80), f.mosaic);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + .059, z); parent.add(m);
  // Recess the enamel between two raised rims. Light catches the enamel studs
  // at oblique angles without placing any obstacles on the combat floor.
  const frame = new THREE.Group();
  for (const offset of [0,.24]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r+offset,.041,5,96),brass);
    rim.rotation.x = -Math.PI/2;
    frame.add(rim);
  }
  const band = new THREE.Mesh(new THREE.RingGeometry(r,r+.24,96),slate);
  band.rotation.x = -Math.PI/2;
  frame.add(band);
  for (let i=0; i<48; ++i) {
    const a = i*Math.PI/24;
    const stud = new THREE.Mesh(new THREE.OctahedronGeometry(i%3 ? .065 : .129), i%3 ? brass : f.lamp);
    stud.position.set((r+.12)*Math.sin(a),.008,(r+.12)*Math.cos(a));
    stud.scale.y = .36;
    stud.rotation.y = a;
    // Match indexed torus and ring geometry before batching by material.
    stud.geometry.setIndex(Array.from({length:stud.geometry.attributes.position.count}, (_,j) => j));
    frame.add(stud);
  }
  bakeStonework(frame);
  frame.position.set(x,y+.057,z);
  parent.add(frame);
}

// Local +Z faces the path. Memorial tablets occupy the bays between the crypt's pilasters.
export function wallBay(g: THREE.Group, f: DungeonFinish, x: number, y: number, z: number,
  angle: number, bridge: boolean, tall: boolean, lit: boolean) {
  if (!bridge && !tall) return;
  const bay = new THREE.Group();
  bay.position.set(x, y, z); bay.rotation.y = angle; g.add(bay);
  if (bridge) {
    addPropBox(bay, 4, .38, 1.21, slate, 0, -.26, 0);
    for (const h of [.38, .87]) addPropBox(bay, 4.05, .14, .22, f.lacquer, 0, h, 0);
    addPropBox(bay, 4.05, .04, .24, brass, 0, 1.01, 0);
    addPropBox(bay, .47, 1.15, .47, slate, 0, 0, 0);
    if (lit) lantern(bay, f, 0, 1.15, 0, .22);
    else post(bay, 0, 1.15, 0, .32, .26, brass, .09);
    return;
  }
  addPropBox(bay, 4.04, .075, .11, brass, 0, .5, .78);
  addPropBox(bay, .49, 3.69, .15, f.lacquer, 0, .57, .99);
  for (const h of [.65, 2.4, 4.1]) addPropBox(bay, .79, .12, .33, brass, 0, h, .96);
  if (f.style === 'catacumbas') {
    for (const s of [-1, 1]) {
      const tx = 1.15 * s;
      addPropBox(bay, 1.26, 2.22, .14, DM.obsidian, tx, .67, .76);
      addPropBox(bay, 1.36, .13, .57, slate, tx, .72, .93);
      addPropBox(bay, .4, 1.28, .17, f.lacquer, tx, 1.04, .87);
      for (const h of [1.29, 1.57, 1.85]) addPropBox(bay, .09, .09, .04, brass, tx, h, .958).rotation.z = .785;
      for (const off of [-.38, .38]) {
        post(bay, tx + off, .85, 1.04, .06, .23, DM.bone);
        post(bay, tx + off, 1.08, 1.04, .045, .16, f.lamp, .002);
      }
    }
  }
}
