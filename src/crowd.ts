// Rigid costume pieces share geometry and the original material across oni. The
// model keeps its individual clone for hits. Batch only unchanged opaque copies.
import * as THREE from 'three';

type Piece = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Slot = {
  piece: Piece; source: THREE.MeshStandardMaterial; clone: THREE.MeshStandardMaterial;
  key?: string; geometry?: number; layers?: number; order?: number; shadow?: number;
};

// Layers may be assigned after the outfit or changed for an effect.
// Rebuild the key only then, instead of joining strings per piece per frame.
function batchKey(slot: Slot) {
  const { piece, source } = slot;
  const shadow = +piece.castShadow + 2 * +piece.receiveShadow;
  if (slot.key === undefined || slot.geometry !== piece.geometry.id || slot.layers !== piece.layers.mask
      || slot.order !== piece.renderOrder || slot.shadow !== shadow) {
    slot.geometry = piece.geometry.id;
    slot.layers = piece.layers.mask;
    slot.order = piece.renderOrder;
    slot.shadow = shadow;
    slot.key = [slot.geometry, source.id, slot.layers, slot.order, shadow].join('/');
  }
  return slot.key;
}
const slots = new WeakMap<THREE.Object3D, Slot[]>();

export function registerCostume(root: THREE.Object3D, groups: THREE.Group[], clones: Map<THREE.Material, THREE.MeshStandardMaterial>) {
  const originals = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  for (const [base, copy] of clones) originals.set(copy, base as THREE.MeshStandardMaterial);
  const list: Slot[] = [];
  for (const group of groups) group.traverse(obj => {
    const piece = obj as Piece;
    if (piece.type !== 'Mesh' || piece.children.length || piece.morphTargetInfluences) return;
    if (piece instanceof THREE.InstancedMesh && (piece.instanceColor || !piece.count)) return;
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

type Batch = { present: boolean; members: Piece[]; mesh?: THREE.InstancedMesh };
export function createCrowd() {
  const batches = new Map<string, Batch>();
  const hidden: Piece[] = [];
  const sphere = new THREE.Sphere();
  const local = new THREE.Matrix4(), world = new THREE.Matrix4();
  function prepare(scene: THREE.Scene, enemies: readonly {g: THREE.Object3D}[]) {
    for (const en of enemies) {
      const list = slots.get(en.g);
      if (!list) continue;
      for (const slot of list) {
        const { piece, source, clone } = slot;
        const key = batchKey(slot);
        let batch = batches.get(key);
        // An area hit can flash every fighter simultaneously. Keep the
        // buffer until the last owner leaves, even during an empty draw.
        if (batch) batch.present = true;
        if (piece.material !== clone || !clone.visible || clone.transparent || clone.opacity !== source.opacity
            || !clone.emissive.equals(source.emissive) || clone.emissiveIntensity !== source.emissiveIntensity
            || !clone.color.equals(source.color) || !visible(piece, scene) || piece.matrixWorld.determinant() <= 0) continue;
        if (!batch) batches.set(key, batch = { present: true, members: [] });
        batch.members.push(piece);
      }
    }
    for (const [key, batch] of batches) {
      const parts = batch.members, n = parts.length;
      if (!batch.present) {
        batch.mesh?.dispose();
        batches.delete(key);
        continue;
      }
      if (n < 2) continue;
      const first = parts[0];
      let instances = 0;
      for (const part of parts) instances += part instanceof THREE.InstancedMesh ? part.count : 1;
      if (!batch.mesh || batch.mesh.instanceMatrix.count < instances) {
        batch.mesh?.dispose();
        const mesh = batch.mesh = new THREE.InstancedMesh(first.geometry, first.material, THREE.MathUtils.ceilPowerOfTwo(instances));
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = first.castShadow;
        mesh.receiveShadow = first.receiveShadow;
        mesh.layers.mask = first.layers.mask;
        mesh.renderOrder = first.renderOrder;
        mesh.name = 'oni-costume';
      }
      const mesh = batch.mesh;
      mesh.material = first.material;
      mesh.count = 0;
      // The studs of a club are rigid. Transform the local bound once per
      // weapon instead of walking all 48 matrices again for culling.
      const studs = first instanceof THREE.InstancedMesh;
      if (studs) (mesh.boundingSphere ??= new THREE.Sphere()).makeEmpty();
      for (const part of parts) {
        // A kanabo already instances its studs in weapon space. Compose
        // each local pose with the moving grip, keeping the original mesh.
        if (part instanceof THREE.InstancedMesh) {
          if (!part.boundingSphere) part.computeBoundingSphere();
          if (studs) mesh.boundingSphere!.union(sphere.copy(part.boundingSphere!).applyMatrix4(part.matrixWorld));
          for (let j = 0; j < part.count; ++j) {
            part.getMatrixAt(j, local);
            mesh.setMatrixAt(mesh.count++, world.multiplyMatrices(part.matrixWorld, local));
          }
        } else {
          if (studs) {
            if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
            mesh.boundingSphere!.union(sphere.copy(part.geometry.boundingSphere!).applyMatrix4(part.matrixWorld));
          }
          mesh.setMatrixAt(mesh.count++, part.matrixWorld);
        }
        hidden.push(part);
        part.visible = false;
      }
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, instances * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (!studs) mesh.computeBoundingSphere();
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
        batch.present = false;
      }
    }
  };
}
