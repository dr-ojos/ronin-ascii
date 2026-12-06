import * as THREE from 'three';
import { headAsset, jinHead } from './assets';
import { realHead } from './real-head';
import { mangaFinish } from './manga-art';
import { CLS, tagTree } from './materials';
import { ACTOR_LAYER } from './ascii';

// A drawn cloth opening around the eyes, fitted in Jin's head units.
export function buildJinHead() {
  const group = new THREE.Group();
  group.userData.part = 'head-monarca';
  const fallback = headAsset ? realHead({ hair: 0x181d24, tint: 0xe5c6ab }).group : new THREE.Group();
  if (!headAsset) {
    const face = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), new THREE.MeshStandardMaterial({ color: 0xad8269 }));
    face.scale.set(1.58, 2.21, 1.83);
    face.position.set(0, 1.42, 0.18);
    fallback.add(face);
  }
  group.add(fallback);
  void jinHead.then(asset => {
    if (!asset) return;
    const face = asset.clone();
    face.name = 'jin-rostro-detallado';
    const hair = face.getObjectByName('Hair');
    hair?.removeFromParent();
    face.traverse(part => {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!mesh.isMesh) return;
      mesh.material = mesh.material.clone();
      Object.assign(mesh.material.userData, { asciiSkin: true, fineGlyphs: true });
      mesh.layers.enable(ACTOR_LAYER);
    });
    mangaFinish(face);
    tagTree(face, CLS.actor);
    fallback.removeFromParent();
    group.add(face);
  });

  const cloth = new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.94, side: THREE.DoubleSide });
  const veil = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.96, side: THREE.DoubleSide });
  const stitch = new THREE.MeshStandardMaterial({ color: 0x394952, roughness: 0.9 });
  const tie = new THREE.MeshStandardMaterial({ color: 0x2a222c, roughness: 0.9, side: THREE.DoubleSide });
  const shell = new THREE.MeshStandardMaterial({ color: 0x232d38, metalness: 0.48, roughness: 0.52, side: THREE.DoubleSide });
  const visorLight = new THREE.MeshBasicMaterial({ color: 0x19dff4, toneMapped: false });
  for (const mat of [cloth, veil, stitch, tie, shell]) Object.assign(mat.userData, { illustrated: true, fineGlyphs: true });
  type Ring = [height: number, width: number, front: number, back: number];
  const brow: Ring = [2.10, 2.16, 2.56, 2.96];
  const cheek: Ring = [1.23, 2.12, 2.93, 2.68];
  const slit = 1.10;
  const ringPoint = ([y, width, front, back]: Ring, a: number) => {
    const c = Math.cos(a);
    return new THREE.Vector3(
      width * Math.sin(a), y + 0.12 * (1 - c) + 0.036 * Math.sin(5 * a),
      (c >= 0 ? front : back) * c - (c >= 0 ? 0.08 * c * Math.sin(3 * a) : 0),
    );
  };
  function panel(name: string, rows: Ring[], from: number, to: number, material: THREE.Material) {
    const positions: number[] = [], indices: number[] = [], cols = 48;
    for (let i = 0; i < rows.length; i++) for (let j = 0; j <= cols; j++) {
      const a = THREE.MathUtils.lerp(from, to, j / cols);
      positions.push(...ringPoint(rows[i], a).toArray());
      if (i < rows.length - 1 && j < cols) {
        const k = i * (cols + 1) + j;
        indices.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const part = new THREE.Mesh(geo, material);
    part.name = name;
    group.add(part);
  }

  panel('jin-capucha', [brow, [2.48, 2.15, 2.63, 2.98], [2.96, 2.11, 2.62, 2.97],
    [3.48, 1.99, 2.49, 2.90], [3.77, 1.59, 1.95, 2.45], [3.99, 0.98, 1.23, 1.58],
    [4.16, 0.39, 0.47, 0.8], [4.25, 0.015, 0.02, 0.15]], 0, Math.PI * 2, cloth);
  panel('jin-sienes', [cheek, [1.66, 2.15, 2.69, 2.84], brow], slit, Math.PI * 2 - slit, cloth);
  panel('jin-mascara', [[-1.93, 1.54, 1.44, 2.11], [-1.46, 1.43, 1.79, 2.18],
    [-0.7, 1.58, 2.13, 2.40], [0.04, 1.84, 2.46, 2.47], [0.74, 2.03, 2.85, 2.53], cheek], 0, Math.PI * 2, veil);
  for (const ring of [brow, cheek]) {
    const points = Array.from({ length: 17 }, (_, i) => ringPoint(ring, THREE.MathUtils.lerp(-slit, slit, i / 16)));
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.047, 5), stitch);
    group.add(seam);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), tie);
  knot.position.set(0.36, 1.47, -2.72);
  knot.scale.set(0.36, 0.27, 0.28);
  group.add(knot);
  for (const side of [-1, 1]) {
    const temple = side * 1.07;
    const shellRows: Ring[] = [[0.08, 1.91, 2.52, 2.55], [0.68, 2.11, 2.93, 2.66],
      [1.25, 2.22, 3.00, 2.76], [2.09, 2.26, 2.71, 3.07], [2.73, 2.24, 2.75, 3.11], [3.03, 2.18, 2.73, 3.07]];
    panel('jin-placa-visor', shellRows, temple - 0.15, temple + 0.18, shell);
    const points = shellRows.map((row, i) => ringPoint(row, temple + side * (0.02 + i * 0.013)).add(new THREE.Vector3(0, 0, 0.045)));
    const visor = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, 0.041, 5), visorLight);
    visor.name = 'jin-linea-visor';
    visor.layers.enable(ACTOR_LAYER);
    group.add(visor);
    const center = new THREE.CatmullRomCurve3([
      knot.position.clone(), new THREE.Vector3(0.40 + 0.34 * side, 1.17, -2.94),
      new THREE.Vector3(0.43 + 0.55 * side, 0.48, -3.58), new THREE.Vector3(0.50 + 0.59 * side, -0.49 + 0.20 * side, -3.83),
    ]);
    const positions: number[] = [], indices: number[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, p = center.getPoint(t), w = THREE.MathUtils.lerp(0.19, 0.03, t);
      positions.push(p.x - w, p.y + 0.13 * t, p.z, p.x + w, p.y - 0.11 * t, p.z + 0.10 * t);
      if (i < 10) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, tie));
  }
  return group;
}
