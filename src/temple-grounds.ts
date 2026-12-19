import * as THREE from 'three';
import { createSeal } from './temple-seal';
import { addLight } from './lights';
import { pavedRect, TEMPLES, type TemplePlace } from './map';
import { player } from './state';
import { addCollider } from './physics';
import { add, floors, G, site, solidBox, toWorld } from './structures';
import { createTempleMonk, type TempleMonkRig } from './temple-monks';
import { courtLamps, iceBeds, templeArchitecture } from './temple-architecture';
import { templeFinishes, templePaving } from './temple-finishes';

const courtZ = 8;

export const templeMasters: { temple: TemplePlace; seal: ReturnType<typeof createSeal>; figure: THREE.Group; rig: TempleMonkRig; x: number; z: number }[] = [];

const overhead: { object: THREE.Group; bounds: THREE.Box3[]; above?: number; inverse?: THREE.Matrix4 }[] = [];
const localRay = new THREE.Ray();

/** Ruined halls have arbitrary headings. Test the roof in its local frame. */
export function registerRuinedRoof(hall: THREE.Group, roof: THREE.Group) {
  hall.updateMatrix();
  const inverse = hall.matrix.clone().invert();
  const bounds = [new THREE.Box3().setFromObject(roof)];
  overhead.push({ object: roof, bounds, above: hall.position.y + 3, inverse });
  roof.traverse(child => { child.raycast = () => {}; });
}
const sight = new THREE.Ray(), hit = new THREE.Vector3();

// The torii and hall run along cardinal axes. Test their spans instead of raycasting
// every tile, and cut them away only when they pass between the player and camera.
export function updateTempleView(camera: THREE.Vector3, target: THREE.Vector3) {
  sight.origin.copy(target);
  const length = sight.direction.subVectors(camera, target).length();
  sight.direction.normalize();
  for (const { object, bounds, above, inverse } of overhead) {
    object.visible = true;
    if (above !== undefined && player.pos.y >= above) continue;
    const ray = inverse ? localRay.copy(sight).applyMatrix4(inverse) : sight;
    for (const box of bounds) {
      if (ray.intersectBox(box, hit) && hit.distanceTo(ray.origin) <= length) {
        object.visible = false;
        break;
      }
    }
  }
}

export function templeDusk(x: number, z: number) {
  let distance = 52;
  for (const master of templeMasters) distance = Math.min(distance, Math.hypot(master.x - x, master.z - z));
  return 1 - THREE.MathUtils.smoothstep(distance, 17, 52);
}

export function buildTemples() {
  const paving = templePaving();
  for (const temple of TEMPLES) {
    const { x, z, facing } = temple, y = temple.level!;
    const f = templeFinishes(temple);
    const g = new THREE.Group(); g.name = temple.name; g.position.set(x, y, z); g.rotation.y = facing;
    const worldAt = (lx: number, lz: number) => toWorld(x, z, facing, lx, lz);
    const { hall, roof, gate } = templeArchitecture(temple, f);
    g.add(hall, roof, gate);
    g.updateMatrixWorld();
    const span = (x: number, z: number, base: number, width: number, depth: number, height: number) =>
      new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, base + height / 2, z), new THREE.Vector3(width, height, depth)
      ).applyMatrix4(g.matrixWorld);
    overhead.push(
      { object: roof, above: y + 4.16, bounds: [span(0, 0, 3.7, 14.5, 11.9, 6.5)] },
      { object: gate, bounds: [span(0, 21.7, 2.9, 8.4, 1, 3),
        ...[-2.645, 2.645].map(x => span(x, 21.7, 1.2, .8, .8, 1.7))] }
    );
    for (const object of [roof, gate]) object.traverse(child => { child.raycast = () => {}; });
    const court = add(g, G.plane, paving, 0, .056, courtZ, 19, 30, 1);
    court.rotation.x = -Math.PI / 2;
    court.userData.noShadow = true;
    const [cx, cz] = worldAt(0, courtZ);
    pavedRect([cx, cz, 19, 30, facing]);

    floors.push((wx, wz) => {
      const [lx, lz] = toWorld(0, 0, -facing, wx - x, wz - z);
      if (Math.abs(lx) <= 5.75 && Math.abs(lz) <= 4.7) return y + 0.25;
      if (Math.abs(lx) <= 2.7 && lz > 4.7 && lz < 5.32) return y + 0.13;
      return Math.abs(lx) <= 9.5 && Math.abs(lz - courtZ) <= 15 ? y + .056 : null;
    });
    for (const side of [-1, 1]) {
      const [sx, sz] = worldAt(side * 4.95, -1.35);
      solidBox(sx, sz, 0.3, 6.3, facing, false, y + 4.04);
      for (const pz of [-4.25, 0.5, 4.25]) {
        const [px, wz] = worldAt(side * 4.95, pz); addCollider({ x: px, z: wz, r: 0.33, top: y + 4 });
      }
      if (temple.technique === 'hielo') for (const [lx, lz] of iceBeds) {
        const [wx, wz] = worldAt(side * lx, lz);
        addCollider({ x: wx, z: wz, r: 1.08, top: y + 3.5 });
      }
      for (const [lx, lz] of courtLamps) {
        const [wx, wz] = worldAt(side * lx, lz);
        addCollider({ x: wx, z: wz, r: 0.39, top: y + 2.62 });
        addLight({ x: wx, y: y + 1.46, z: wz, color: temple.technique === 'hielo' ? 0x63ceff : 0xff8a36, intensity: 6, distance: 10, decay: 1.5, flicker: .45 });
      }
      const [tx, tz] = worldAt(side * 2.645, 21.7);
      addCollider({ x: tx, z: tz, r: 0.34 });
      const [ax, az] = worldAt(side * 2.45, 4.96);
      addLight({ x: ax, y: y + 3, z: az, color: 0xff943e, intensity: 8, distance: 10, decay: 1.5, flicker: .38 });
    }
    const [bx, bz] = worldAt(0, -4.4); solidBox(bx, bz, 10, 0.32, facing, false, y + 4.05);
    const [altarX, altarZ] = worldAt(0, -3.36);
    addLight({ x: altarX, y: y + 1.31, z: altarZ, color: 0xff8631, intensity: 5, distance: 7, decay: 1.5, flicker: .63 });
    const rig = createTempleMonk(temple);
    const figure = rig.root;
    figure.position.set(0, .056, courtZ); g.add(figure);
    const seal = createSeal(temple,cx,cz);
    seal.mesh.position.set(0,1.76,courtZ);
    g.add(seal.mesh);
    templeMasters.push({ temple, seal, figure, rig, x: cx, z: cz });
    addCollider({ x: cx, z: cz, r: 0.38 });
    addLight({ x: cx, y: y + 2.8, z: cz, color: f.color, intensity: 6, distance: 12, decay: 1.45 });
    site(g, x, z, temple.r);
  }
}
