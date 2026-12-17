import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  pyr: (() => { const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); g.rotateY(Math.PI / 4); g.translate(0, 0.5, 0); return g; })(),
  sphere: new THREE.SphereGeometry(0.5, 12, 8),
  plane: new THREE.PlaneGeometry(1, 1)
};

export type Obj = THREE.Object3D;
export function add(parent: Obj, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; parent.add(m); return m;
}
export const box = (p: Obj, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => add(p, G.box, mat, x, y + h / 2, z, w, h, d, ry);
export const post = (p: Obj, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number) => add(p, G.cyl, mat, x, y + h / 2, z, r * 2, h, r * 2);
/** hip roof / pyramid: footprint w x d, height h, base at y */
export const pyr = (p: Obj, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => add(p, G.pyr, mat, x, y, z, w, h, d, ry);

/** Merge static town geometry by material before adding it to the scene. */
export function bake(g: THREE.Group) {
  g.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  g.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    const mat = m.material as THREE.Material;
    let parts = byMat.get(mat);
    if (!parts) byMat.set(mat, parts = []);
    parts.push(geo);
  });
  const out = new THREE.Group();
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach(x => x.dispose());
    if (merged) out.add(new THREE.Mesh(merged, mat));
  }
  return out;
}
