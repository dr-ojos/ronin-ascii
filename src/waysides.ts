// Details at walking height. All coordinates are in the same space as the roads.
import { REFUGE, SOUTH, START_POINT } from './market-villages';
import * as THREE from 'three';
import { finish } from './courtyard-art';
import { CLS, M, tagMat } from './materials';
import { addCollider, removeColliders } from './physics';
import { place, seeded, pavedRect, pavedDisc, TRAVEL_GATES, FOOTPRINTS } from './map';
import { bake } from './building-parts';
import { laneBed } from './village-art';
import { groundY } from './terrain';
import { addLight, removeLights } from './lights';
import { gateOpen, villageGates, type Destination } from './village-gates';
import { MT, G, add, hangingLantern, post, site, toWorld } from './structures';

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

// The travel torii share the sanctuary's lacquer, cast fittings and rope.
// Bake in local space so both arches use the same geometry and materials.
const travelArches: THREE.Group[] = [];
const villageArches: { destination: Destination; site: THREE.Group; arch: THREE.Group }[] = [];

// A locked arch has no geometry in the scene, light sources or collisions.
// The site stays registered for distance culling across character switches.
export function syncVillageGates() {
  for (const { destination, site, arch } of villageArches) {
    const open = gateOpen(destination);
    if (open === !!arch.parent) continue;
    if (!open) {
      arch.removeFromParent();
      removeColliders(arch);
      removeLights(arch);
      continue;
    }
    site.add(arch);
    arch.updateWorldMatrix(true,true);
    const { x,z,yaw = 0 } = destination;
    for (const s of [-1,1]) {
      const [px,pz] = toWorld(x,z,yaw,s*2.3*arch.scale.x,0);
      addCollider({x:px,z:pz,r:.49},arch);
      const [lx,lz] = toWorld(x,z,yaw,s*1.85*arch.scale.x,0);
      addLight({ x:lx, y:site.position.y+2.61*arch.scale.x, z:lz, color:0xff993d,
        intensity:9,distance:10,decay:1.45,flicker:.32,owner:arch });
    }
  }
}
export function buildTravelGates(sanctuary: THREE.Group, postWood: THREE.Material, beamWood: THREE.Material) {
  const model = sanctuary.clone();
  model.position.set(0,0,0);
  for (const s of [-1,1]) {
    post(model,.022,.67,MT.black,s*1.85,2.85,0);
    hangingLantern(model,s*1.85,2.61,0,.74);
  }
  const arch = bake(model), scale = 1.6;
  // Bright cinnabar against the cherry trees of Alba. Keep the lacquer grain
  // and the dark iron fittings of the other arches.
  const red = finish(0xf73212,'redPost'), lintel = finish(0xe9310f,'redBeam');
  for (const mat of [red,lintel]) {
    mat.emissive.setHex(0xff2606);
    mat.emissiveIntensity = .23;
  }
  // Smaller arches fit between the well and the traders. Reuse the baked
  // sanctuary meshes and the starting gate's cinnabar lacquer.
  const villageModel = arch.clone();
  for (const mesh of villageModel.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    if (mesh.material===postWood) mesh.material=red;
    if (mesh.material===beamWood) mesh.material=lintel;
  }
  const villageScale = 1.16;
  for (const destination of villageGates) {
    const {id,x,z,yaw = 0} = destination;
    const root = new THREE.Group(), gate = villageModel.clone();
    root.position.set(x,groundY(x,z),z);
    root.rotation.y = yaw;
    gate.name = 'torii-'+id;
    gate.scale.setScalar(villageScale);
    for (const s of [-1,1]) {
      post(gate,.42,.28,MT.foundation,s*2.3,-.08,0);
      post(gate,.36,.2,MT.stoneD,s*2.3,.17,0);
    }
    // Apply the same shadow and lantern rules as the permanent arches.
    root.add(gate);
    site(root,x,z,6,false);
    root.remove(gate);
    villageArches.push({ destination, site:root, arch:gate });
    travelArches.push(gate);
  }
  syncVillageGates();
  for (const { id, x, z } of TRAVEL_GATES) {
    const root = new THREE.Group(), gate = (id==='start' ? villageModel : arch).clone();
    const elevation = groundY(x,z);
    root.name = 'torii-'+id;
    root.position.set(x,elevation,z);
    gate.scale.setScalar(scale);
    root.add(gate);
    travelArches.push(gate);
    for (const s of [-1,1]) {
      const dx = s*2.3*scale, h = groundY(x+dx,z)-elevation;
      // The sunken pass has higher shoulders than the centre of the paving.
      post(root,.68,.72,MT.foundation,dx,h-.54,0);
      post(root,.58,.25,MT.stoneD,dx,h+.15,0);
      addCollider({ x:x+dx, z, r:.68 });
      FOOTPRINTS.discs.push([x+dx,z]); FOOTPRINTS.discR.push(.84);
      addLight({x:x+s*1.85*scale,y:elevation+2.61*scale,z,color:0xff993d,intensity:12,distance:12,decay:1.45,flicker:.32});
    }
    site(root,x,z,8);
  }
}

export function updateTravelGateView(camera: THREE.Vector3, target: THREE.Vector3) {
  for (const gate of travelArches) {
    if (!gate.parent?.visible) continue;
    const { x,y,z } = gate.parent.position;
    const yaw = gate.parent.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const from = (target.x-x)*s + (target.z-z)*c;
    const to = (camera.x-x)*s + (camera.z-z)*c;
    const t = THREE.MathUtils.clamp(-from/(to-from || .001),0,1);
    const height = THREE.MathUtils.lerp(target.y,camera.y,t)-y;
    const dx = Math.abs((THREE.MathUtils.lerp(target.x,camera.x,t)-x)*c -
      (THREE.MathUtils.lerp(target.z,camera.z,t)-z)*s);
    const k = gate.scale.x;
    gate.visible = !(Math.abs(THREE.MathUtils.lerp(from,to,t))<.6 &&
      dx < 3.44*k && height < 5*k && (height>2.125*k || Math.abs(dx-2.3*k)<.4*k));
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
  for (const m of [SOUTH, REFUGE]) {
    pavedRect([m.x, m.z-4.4, 3.12, 21.4, 0]);
    pavedRect([m.x+3, m.z-23, 30.5, 16.6, 0]);
    FOOTPRINTS.clearings.push([m.x,m.z-11,37]);
  }
  stoneRing(g, 0, 0.058, 9, 3.79, 0.32);
  const bed = new THREE.Mesh(laneBed(3.12, 21.4), MT.lane);
  bed.rotation.x = -Math.PI / 2; bed.position.set(0, 0.009, -4.4); g.add(bed);
  const landing = new THREE.Group(), step = court.clone();
  const {x,y,z}=START_POINT;
  step.position.set(x,y+.06,z);
  landing.add(step);
  stoneRing(landing,x,y+.06,z,3.78,.34);
  pavedDisc(x,z,3.85,4.05);
  site(landing,x,z,4,false);
  for (const m of [SOUTH, REFUGE]) {
    const lane = bed.clone();
    lane.position.set(m.x,m.y+.009,m.z-4.4);
    site(lane,m.x,m.z-4.4,14,false);
  }
  site(g, 0, -2, 17, false);
}
