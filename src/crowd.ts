// Rigid costume pieces share geometry and the original material across oni. The
// model keeps its individual clone for hits. Batch only unchanged opaque copies.
import * as THREE from 'three';

type Piece = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Slot = { piece: Piece; source: THREE.MeshStandardMaterial; clone: THREE.MeshStandardMaterial };
const slots = new WeakMap<THREE.Object3D, Slot[]>();

export function registerCostume(root: THREE.Object3D, groups: THREE.Group[], clones: Map<THREE.Material, THREE.MeshStandardMaterial>) {
  const originals = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  for (const [base, copy] of clones) originals.set(copy, base as THREE.MeshStandardMaterial);
  const list: Slot[] = [];
  for (const group of groups) group.traverse(obj => {
    const piece = obj as Piece;
    if (piece.type !== 'Mesh' || piece.children.length || piece.morphTargetInfluences) return;
    const clone = piece.material, source = originals.get(clone);
    if (source && !clone.transparent && !piece.customDepthMaterial) {
      clone.defines = { ...clone.defines, CROWD_COSTUME: 1 };
      list.push({ piece, source, clone });
    }
  });
  slots.set(root, list);
}

function visible(piece: THREE.Object3D, scene: THREE.Scene) {
  for (let o: THREE.Object3D | null = piece; o; o = o.parent) {
    if (!o.visible) return false;
    if (o === scene) return true;
  }
  return false;
}

type Batch = { members: Piece[]; mesh?: THREE.InstancedMesh };
export function createCrowd() {
  const batches = new Map<string, Batch>();
  const hidden: Piece[] = [];
  function prepare(scene: THREE.Scene, enemies: readonly {g: THREE.Object3D}[]) {
    for (const en of enemies) {
      if (!en.g.visible) continue;
      const list = slots.get(en.g);
      if (!list) continue;
      for (const { piece, source, clone } of list) {
        if (piece.material !== clone || !clone.visible || clone.transparent || clone.opacity !== source.opacity
            || !clone.emissive.equals(source.emissive) || clone.emissiveIntensity !== source.emissiveIntensity
            || !clone.color.equals(source.color) || !visible(piece, scene) || piece.matrixWorld.determinant() <= 0) continue;
        const key = [piece.geometry.id, source.id, piece.layers.mask, piece.renderOrder, +piece.castShadow, +piece.receiveShadow].join('/');
        let batch = batches.get(key);
        if (!batch) batches.set(key, batch = { members: [] });
        batch.members.push(piece);
      }
    }
    for (const [key, batch] of batches) {
      const parts = batch.members, n = parts.length;
      if (!n) {
        batch.mesh?.dispose();
        batches.delete(key);
        continue;
      }
      if (n < 2) continue;
      const first = parts[0];
      if (!batch.mesh || batch.mesh.instanceMatrix.count < n) {
        batch.mesh?.dispose();
        const mesh = batch.mesh = new THREE.InstancedMesh(first.geometry, first.material, THREE.MathUtils.ceilPowerOfTwo(n));
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = first.castShadow;
        mesh.receiveShadow = first.receiveShadow;
        mesh.layers.mask = first.layers.mask;
        mesh.renderOrder = first.renderOrder;
        mesh.name = 'oni-costume';
      }
      const mesh = batch.mesh;
      mesh.material = first.material;
      mesh.count = n;
      for (let i = 0; i < n; ++i) {
        mesh.setMatrixAt(i, parts[i].matrixWorld);
        hidden.push(parts[i]);
        parts[i].visible = false;
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  }
  // The scene root is identity. Reuse the same pose for shadows, colour and
  // the Mixto silhouette. Nothing stays hidden for simulation or inspection.
  return function draw(scene: THREE.Scene, enemies: readonly {g: THREE.Object3D}[], render: () => void) {
    if (enemies.length < 2 && !batches.size) return render();
    const auto = scene.matrixWorldAutoUpdate;
    if (auto) scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    try {
      prepare(scene, enemies);
      render();
    } finally {
      scene.matrixWorldAutoUpdate = auto;
      for (const part of hidden) part.visible = true;
      hidden.length = 0;
      for (const batch of batches.values()) {
        batch.mesh?.removeFromParent();
        batch.members.length = 0;
      }
    }
  };
}
