import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { engrave } from './lord-materials';
import { addRoof } from './physics';
import { CLS, M, tagMat } from './materials';
import { add, box, G, MT, post } from './structures';
import { surfaceMaterial } from './surfaces';
import { lanternPaper, type templeFinishes } from './temple-finishes';
import { seeded, type TemplePlace } from './map';

type Finish = ReturnType<typeof templeFinishes>;
type Group = THREE.Group;
const bronze = tagMat(M(0xb68042, { metalness: .68, roughness: .41 }), CLS.building);
const iron = tagMat(surfaceMaterial(M(0x29292e), 'clay'), CLS.building);
const timber = tagMat(surfaceMaterial(M(0x4a241c), 'wood'), CLS.building);
const deck = tagMat(surfaceMaterial(M(0x52342a), 'boards'), CLS.building);
const slate = tagMat(surfaceMaterial(M(0x646464), 'flagstone'), CLS.ground);
const paper = lanternPaper();
const roundel = new THREE.CircleGeometry(.5, 64);
const bell = new THREE.CylinderGeometry(.24, .5, 1, 10);
const tip = new THREE.CylinderGeometry(.02, .5, 1, 8);
const frost = tagMat(engrave(M(0xdaf5ff, { roughness: .68 }), 'ice', .56, .37), CLS.building);
const ice = tagMat(engrave(M(0x8dd5f5, {
  emissive: 0x28779a, emissiveIntensity: .41, flatShading: true, roughness: .18,
}), 'ice', .48, .83), CLS.building);
const rim = new THREE.TorusGeometry(1, .065, 6, 40);
const halfPipe = new THREE.CylinderGeometry(.5, .5, 1, 8, 1, true);
const joint = new THREE.CylinderGeometry(.5, .5, 1, 5, 1, true);
const stud = new THREE.CircleGeometry(.5, 6);
const axis = new THREE.Vector3(0, 1, 0);

// Merge only static, indexed parts in local space. Keep the monk and curved tile panels separate.
export function batchTemple(g: Group) {
  g.updateMatrixWorld(true);
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  g.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = o.material as THREE.Material;
    const parts = batches.get(mat) ?? [];
    parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
    batches.set(mat, parts);
  });
  g.clear();
  for (const [mat, parts] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), mat);
    if (mat === paper || mat === MT.shoji) mesh.userData.noShadow = true;
    g.add(mesh);
  }
  return g;
}

function rod(g: Group, a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material) {
  const d = b.clone().sub(a);
  const m = add(g, joint, mat, 0, 0, 0, radius * 2, d.length() + radius * .62, radius * 2);
  m.position.lerpVectors(a, b, .5);
  m.quaternion.setFromUnitVectors(axis, d.normalize());
}

// A hip consists of four panels. X stays parallel to the eave on each side so tile courses
// remain straight as the corners sweep upwards. Both panels meet along the same hip curve.
function roofTier(temple: TemplePlace, g: Group, panels: Group, f: Finish, y: number, rise: number, w: number, d: number, topW: number, topD: number, lift: number) {
  // Invert the four trapezoidal panels to sample the same curled eaves underfoot.
  addRoof(temple.x, temple.z, w * 2, d * 2, temple.facing, (x, z) => {
    const tx = (w - Math.abs(x)) / (w - topW), tz = (d - Math.abs(z)) / (d - topD);
    const t = Math.min(1, tx, tz);
    const s = tx < tz ? z / (d + (topD - d) * t) : x / (w + (topW - w) * t);
    return temple.level! + y + rise * (.32 * t + .68 * t * t) + lift * s ** 6 * (1 - t) ** 3;
  });
  for (let face = 0; face < 4; face++) {
    const yaw = face * Math.PI / 2;
    const a = face % 2 ? d : w, b = face % 2 ? w : d;
    const u = face % 2 ? topD : topW, v = face % 2 ? topW : topD;
    const frame = new THREE.Group(); frame.rotation.y = yaw; g.add(frame);
    function point(s: number, t: number) {
      const curl = lift * s ** 6 * (1 - t) ** 3;
      return new THREE.Vector3(s * (a + (u - a) * t), y + rise * (.32 * t + .68 * t * t) + curl, b + (v - b) * t);
    }
    const cols = 24, rows = 9;
    const panel = new THREE.PlaneGeometry(1, 1, cols, rows);
    const pos = panel.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const p = point(2 * (i % (cols + 1)) / cols - 1, 1 - Math.floor(i / (cols + 1)) / rows);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    panel.computeVertexNormals();
    add(panels, panel, f.roof, 0, 0, 0, 1, 1, 1, yaw);

    if (temple.technique === 'hielo') {
      const random = seeded(73 + face + Math.floor(y * 10));
      for (let x = -a + .2; x < a; x += .11 + random() * .24) {
        const h = .19 + .83 * random() ** 2, r = .06 + h * .11;
        add(frame, tip, ice, x, point(x/a,0).y - .16 - h/2, b + .05, r, h, r).rotation.z = Math.PI;
      }
    }

    // Deep shadow line, bronze piping and ridge tiles with individual round end caps.
    for (let j = 0; j < cols; j++) {
      const l = point(2 * j / cols - 1, 0), r = point(2 * (j + 1) / cols - 1, 0);
      const beam = box(frame, r.distanceTo(l) + .02, .28, .24, iron, (l.x + r.x) / 2, (l.y + r.y) / 2 - .265, b - .09);
      beam.rotation.z = Math.atan2(r.y - l.y, r.x - l.x);
      if (temple.technique === 'hielo') {
        rod(frame, l, r, .13, frost);
      }
      l.y -= .2; r.y -= .2; l.z = r.z = b + .04;
      rod(frame, l, r, .029, bronze);
    }
    for (let x = .21 - .42 * Math.floor(a / .42); x < a; x += .42) {
      const p = point(x / a, 0);
      add(frame, halfPipe, iron, x, p.y, b - .02, .19, .32, .19).rotation.x = Math.PI / 2;
      add(frame, stud, iron, x, p.y, b + .14, .19, .19, 1);
      add(frame, stud, bronze, x, p.y, b + .146, .092, .092, 1);
    }
    for (let j = 0; j < rows; j++) {
      const l = point(1, j / rows), r = point(1, (j + 1) / rows);
      rod(frame, l, r, .137, iron);
      l.y += .123; r.y += .123;
      rod(frame, l, r, .04, bronze);
    }
    // Upturned corner horn and a suspended bronze wind bell.
    const corner = point(1, 0);
    const hook = corner.clone().add(new THREE.Vector3(.18, .24, .18));
    rod(frame, corner, hook, .115, bronze);
    add(frame, tip, bronze, hook.x + .055, hook.y + .22, hook.z + .055, .22, .53, .22).rotation.z = -.24;
    const x = a - .28, z = b - .24, h = point(x / a, 0).y;
    post(frame, .018, .69, iron, x, h - .84, z);
    add(frame, bell, bronze, x, h - .91, z, .29, .31, .29);
    add(frame, G.sphere, bronze, x, h - 1.14, z, .09, .17, .09);
  }
}

function lantern(g: Group, x: number, top: number, z: number) {
  post(g, .026, .4, bronze, x, top - .4, z);
  add(g, G.sphere, paper, x, top - .77, z, .55, .87, .55);
  for (const s of [-1, 1]) {
    post(g, .205, .1, iron, x, top - .82 + s * .37, z);
    post(g, .18, .04, bronze, x, top - .79 + s * .44, z);
    for (let i = 1; i <= 2; i++) post(g, .305 - .029 * i, .023, timber, x, top - .77 + s * i * .12, z);
  }
  post(g, .039, .26, bronze, x, top - 1.49, z);
}

function standard(g: Group, x: number, y: number, z: number, f: Finish) {
  const fabric = new THREE.PlaneGeometry(1.25, 2.5, 20, 10);
  const p = fabric.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), fall = 1.25 - p.getY(i);
    p.setXYZ(i, u + .04 * fall, p.getY(i) - .1 * fall * Math.abs(u), .047 * Math.cos(20 * u + fall) + .029 * fall * fall);
  }
  fabric.computeVertexNormals();
  add(g, fabric, f.banner, x, y - 1.25, z, 1, 1, 1);
  box(g, 1.56, .075, .08, bronze, x, y, z);
  for (const s of [-1, 1]) post(g, .018, .36, bronze, x + s * .55, y, z);
}

// Straw rope with folded paper streamers.
function shimenawa(g: Group, span: number, y: number, z: number) {
  const curve = (u: number) => new THREE.Vector3(span * u, y + .45 * u * u, z);
  for (let i = -12; i < 12; i++) rod(g, curve(i / 12), curve((i + 1) / 12), .046, bronze);
  for (let i = -3; i <= 3; i++) {
    const pt = curve(i * .26);
    for (let k = 0; k < 3; k++) {
      const paper = box(g, .105, .16, .014, MT.cloth, pt.x + (k % 2) * .04, pt.y - .14 - k * .115, z + .02 * k);
      paper.rotation.z = k % 2 ? -.51 : .51;
    }
  }
}

function canopy(f: Finish, temple: TemplePlace) {
  const school = temple.technique;
  const g = new THREE.Group(), panels = new THREE.Group();
  const lift = { viento: .96, fuego: .76, agua: .57, rayo: .88, hielo: 1.22 }[school];
  const peak = { viento: 8.46, fuego: 8.92, agua: 8.22, rayo: 9.33, hielo: 10.35 }[school];
  box(g, 10.7, .22, 9.55, timber, 0, 3.98, 0);
  roofTier(temple, g, panels, f, 4.18, 1.47, 7.24, 5.92, 3.52, 2.45, lift);
  box(g, 7.12, 1.14, 4.99, MT.siding, 0, 5.53, 0);
  for (const s of [-1, 1]) {
    box(g, 7.43, .17, 5.2, iron, 0, 6.03 + s * .43, 0);
    for (let j = -3; j <= 3; j++) {
      box(g, .75, .44, .05, paper, j, 5.87, s * 2.51);
      for (let k = -1; k <= 1; k++) box(g, .056, .52, .07, timber, j + .21 * k, 5.83, s * 2.55);
      box(g, .15, .79, .18, f.lacquer, j + .5, 5.72, s * 2.52);
    }
    for (let j = -2; j <= 2; j++) {
      box(g, .05, .44, .75, paper, s * 3.57, 5.87, j);
      for (let k = -1; k <= 1; k++) box(g, .07, .52, .056, timber, s * 3.61, 5.83, j + .21 * k);
    }
    for (let j = -9; j <= 9; j++) box(g, .14, .19, 1.32, timber, j * .56, 3.96, s * 5.14);
  }
  const ridge = school === 'agua' ? 2.65 : 1.92;
  roofTier(temple, g, panels, f, 6.61, peak - 6.61, 4.99, 3.87, ridge, .13, lift * .8);
  box(g, 2 * ridge + .62, .38, .46, iron, 0, peak - .18, 0);
  box(g, 2 * ridge + .73, .057, .48, bronze, 0, peak + .09, 0);
  for (const s of [-1, 1]) {
    add(g, bell, bronze, s * (ridge + .28), peak + .27, 0, .44, .76, .44).rotation.z = -s * .42;
  }
  post(g, .41, .39, iron, 0, peak, 0);
  for (let i = 0; i < 5; i++) post(g, .41 - i * .05, .073, bronze, 0, peak + .38 + i * .155, 0);
  add(g, tip, bronze, 0, peak + 1.03, 0, .41, 1.78, .41);
  return batchTemple(g).add(panels);
}

function prayerHall(g: Group, f: Finish) {
  add(g, G.plane, f.runner, 0, .258, .46, 2.63, 7.83, 1).rotation.x = -Math.PI / 2;
  // A narrow ledge against the wall keeps the aisle free.
  box(g, 4.32, .34, .44, iron, 0, .25, -4.03);
  box(g, 4.52, .075, .5, bronze, 0, .59, -4.03);
  box(g, 4.6, .07, .52, timber, 0, .665, -4.03);
  const random = seeded(38);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = s * (.46 + .177 * i), z = -4.02 + .29 * random(), h = .1 + .36 * random();
      add(g, G.cyl6, MT.cloth, x, .735 + h / 2, z, .1, h, .1);
      add(g, tip, MT.fire, x, .79 + h, z, .06, .135, .06);
    }
  }
  post(g, .2, .058, bronze, 0, .735, -3.88);
  add(g, bell, iron, 0, .9, -3.88, .55, .25, .55).rotation.x = Math.PI;
  post(g, .29, .041, bronze, 0, 1, -3.88);
  for (let i = -1; i <= 1; i++) {
    const stick = post(g, .009, .45, timber, .1 * i, 1.025, -3.88);
    stick.rotation.z = -.2 * i;
  }
}

function hall(g: Group, f: Finish) {
  prayerHall(g, f);
  box(g, 11.5, .2, 9.4, MT.foundation, 0, -.01, 0);
  box(g, 11.48, .065, 9.38, deck, 0, .185, 0);
  box(g, 5.4, .13, .65, slate, 0, 0, 5);
  box(g, 5.35, .027, .04, bronze, 0, .089, 5.33);
  box(g, 10.1, 3.8, .32, MT.siding, 0, .25, -4.4);
  // A recessed moon window flanked by glowing shoji and dark rails.
  for (const side of [-1, 1]) {
    for (const x of [2.3, 3.8]) {
      add(g, G.plane, MT.shoji, side * x, 2.09, -4.22, 1.29, 2.37, 1);
      box(g, .13, 3.8, .19, timber, side * (x - .75), .25, -4.16);
    }
    const x = side * 4.95;
    box(g, .3, 3.79, 6.3, MT.siding, x, .25, -1.35);
    for (const y of [.67, 3.46]) box(g, .43, .18, 6.55, timber, x, y, -1.35);
    for (const z of [-3, -1.42, .16]) for (const face of [-1, 1]) {
      add(g, G.plane, MT.shoji, x + .16 * face, 2.05, z, 1.32, 2.2, 1, face * Math.PI / 2);
    }
    for (const z of [-4.25, .5, 4.25]) {
      box(g, .74, .24, .74, slate, x, .25, z);
      post(g, .37, .22, iron, x, .49, z);
      post(g, .278, 3, f.lacquer, x, .7, z);
      for (const y of [.68, .86, 3.05, 3.32]) post(g, .302, .066, bronze, x, y, z);
      for (let j = 0; j < 3; j++) {
        const w = .76 + .52 * j, y = 3.41 + j * .19;
        box(g, w, .19, .57, j === 1 ? f.lacquer : timber, x, y, z);
        box(g, .54, .18, w + .12, timber, x, y + .018, z);
        for (const end of [-1, 1]) box(g, .08, .19, .59, bronze, x + w * end / 2, y, z);
      }
    }
    standard(g, side * 3.58, 3.49, 4.68, f);
    lantern(g, side * 2.45, 3.76, 4.96);
  }
  for (const z of [-4.11, 4.28]) {
    box(g, 11.1, .43, .5, timber, 0, 3.56, z);
    box(g, 11.15, .058, .53, bronze, 0, 3.62, z);
  }
  for (const y of [.74, 3.32]) box(g, 9.55, .14, .19, timber, 0, y, -4.11);
  add(g, roundel, f.crest, 0, 2.06, -3.95, 2.54, 2.54, 1);
  add(g, rim, bronze, 0, 2.06, -3.94, 1.27, 1.27, 1);
  shimenawa(g, 2.33, 3.19, 4.61);
}

function gate(g: Group, top: Group, f: Finish) {
  const z = 21.7;
  for (const side of [-1, 1]) {
    const x = side * 2.645;
    box(g, .86, .23, .86, MT.foundation, x, .03, z);
    post(g, .41, .31, slate, x, .26, z);
    post(g, .3, .66, f.lacquer, x, .55, z);
    post(top, .3, 3.73, f.lacquer, x, 1.21, z);
    for (const y of [.51, 1.05, 3.68, 4.58]) {
      post(y > 2 ? top : g, .336, .19, iron, x, y, z);
      post(y > 2 ? top : g, .345, .037, bronze, x, y + .15, z);
    }
    lantern(top, 3.79 * side, 4.88, z);
  }
  box(top, 6.85, .28, .43, f.lacquer, 0, 3.84, z);
  box(top, 6.94, .058, .46, bronze, 0, 3.84, z);
  const y = (u: number) => 4.9 + .52 * u ** 4;
  for (let j = -12; j < 12; j++) {
    const a = y(j / 12), b = y((j + 1) / 12);
    for (const [dy, h, depth, mat] of [[-.16, .3, .59, timber], [.14, .075, .76, bronze], [.215, .22, .93, iron]] as const) {
      box(top, Math.hypot(.35, b - a) + .024, h, depth, mat, (j + .5) * .35, (a + b) / 2 + dy, z).rotation.z = Math.atan2(b - a, .35);
    }
  }
  add(top, new THREE.CylinderGeometry(.71, .71, .94, 32), iron, 0, 4.49, z, 1, 1, 1).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    add(top, roundel, f.crest, 0, 4.49, z + side * .48, 1.42, 1.42, 1, side === 1 ? 0 : Math.PI);
    add(top, rim, bronze, 0, 4.49, z + side * .49, .72, .72, .72);
  }
  shimenawa(top, 2.61, 3.34, z + .17);
}

function toro(g: Group, x: number, z: number, f: Finish) {
  box(g, .82, .18, .82, slate, x, .04, z);
  post(g, .34, .19, MT.stoneD, x, .22, z);
  post(g, .19, .66, slate, x, .4, z);
  post(g, .31, .08, bronze, x, .96, z);
  box(g, .8, .14, .8, iron, x, 1.04, z);
  box(g, .55, .59, .55, paper, x, 1.18, z);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) box(g, .074, .61, .074, timber, x + .266 * s, 1.17, z + .266 * t);
    box(g, .61, .032, .61, bronze, x, 1.46 + s * .17, z);
  }
  box(g, .95, .092, .95, iron, x, 1.76, z);
  add(g, G.pyr, slate, x, 1.85, z, .96, .34, .96);
  post(g, .135, .12, bronze, x, 2.13, z);
  add(g, G.sphere, f.lacquer, x, 2.33, z, .23, .28, .23);
  add(g, tip, bronze, x, 2.51, z, .13, .23, .13);
}

// Break up the paving edge where the grass meets the temple. All stones stay
// ankle-high, leaving the sides open for dodging out of the guardian fight.
function border(g: Group) {
  const rnd = seeded(843);
  const rubble = new THREE.IcosahedronGeometry(.5);
  // PolyhedronGeometry is non-indexed. The other parts in the batch are indexed.
  rubble.setIndex(Array.from({ length: rubble.attributes.position.count }, (_, i) => i));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 30; i++) {
      const z = i - 6.5;
      box(g, .48, .12 + .1 * rnd(), .96, slate, side * 9.27, -.03, z, rnd() * .05);
      if (rnd() < .42) continue;
      for (let k = 0; k < 4; k++) {
        const r = .24 + .64 * rnd();
        add(g, rubble, MT.stoneD, side * (8.66 + rnd() * 1.03), .043, z + rnd(), r, .45 * r, r, 6 * rnd());
      }
    }
    for (const z of [-6.86, 22.86]) for (let i = z > 0 ? 2 : 0; i < 9; i++) {
      box(g, .97, .14, .35, slate, side * (i + .5), -.01, z, rnd() * .04);
    }
  }
}

export const courtLamps = [[5, 11.7], [3.8, 18.6]] as const;

// Faceted crystal clusters grow from the kerb, outside the fighting circle.
export const iceBeds = [[8.8, 2], [8.8, 9], [8.8, 16], [6.6, 22]] as const;
function winterCourt(g: Group, lintel: Group) {
  const random = seeded(131);
  const shard = new THREE.LatheGeometry([
    new THREE.Vector2(.24, 0), new THREE.Vector2(.42, .62),
    new THREE.Vector2(.39, .78), new THREE.Vector2(0, 1),
  ], 6);
  for (const side of [-1, 1]) for (const [x,z] of iceBeds) {
    add(g, G.sphere, frost, side*x, .08, z, 2.45, .56, 2.15);
    for (let i = -3; i <= 3; i++) {
      const h = (3.6 - Math.abs(i) * .82) * (.76 + .52 * random());
      const w = .36 + .14 * h;
      const spire = add(g, shard, i % 3 ? ice : frost, side*x+i*.16, .08, z+random()-.5, w, h, w, random()*.65);
      spire.rotation.z = -.19*i;
      spire.rotation.x = random()*.38-.19;
    }
  }
  for (let j = -12; j < 12; j++) {
    const rise = (n: number) => 5.34 + .52 * (n / 12) ** 4;
    rod(lintel, new THREE.Vector3(j*.35,rise(j),21.7), new THREE.Vector3((j+1)*.35,rise(j+1),21.7), .17, frost);
    if (Math.abs(j) < 3) continue;
    const h = .25 + random() * .66;
    add(lintel, tip, ice, j*.35, rise(j)-.28-h/2, 22.1, .16, h, .16).rotation.z = Math.PI;
  }
}

export function templeArchitecture(temple: TemplePlace, f: Finish) {
  const fixed = new THREE.Group(), lintel = new THREE.Group();
  hall(fixed, f);
  border(fixed);
  gate(fixed, lintel, f);
  if (temple.technique === 'hielo') winterCourt(fixed, lintel);
  for (const s of [-1, 1]) for (const [x, z] of courtLamps) toro(fixed, s * x, z, f);
  add(fixed, roundel, f.mosaic, 0, .064, 14, 2.12, 2.12, 1).rotation.x = -Math.PI / 2;
  return { hall: batchTemple(fixed), roof: canopy(f, temple), gate: batchTemple(lintel) };
}
