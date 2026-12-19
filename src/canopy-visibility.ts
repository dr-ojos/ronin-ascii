import * as THREE from 'three';

// Consecutive sprays grow on the same tree. Keep each run in its original order
// and bound the complete geometry, including the maximum excursion of windAt.
type Volume = Pick<THREE.Frustum, 'intersectsBox'>;
export function canopyVisibility(mesh: THREE.InstancedMesh, run = 12) {
  const matrices = mesh.instanceMatrix, colors = mesh.instanceColor!;
  if (!mesh.boundingSphere) mesh.computeBoundingSphere();
  const full = matrices.clone() as THREE.InstancedBufferAttribute, originalColors = colors.array.slice(), total = mesh.count;
  const bounds: THREE.Box3[] = [], m = new THREE.Matrix4(), part = new THREE.Box3();
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  for (let i = 0; i < total; i += run) {
    const box = new THREE.Box3();
    for (let j = i; j < Math.min(i + run, total); j++) {
      mesh.getMatrixAt(j, m);
      box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(m));
    }
    bounds.push(box.expandByScalar(1.5));
  }
  const pending = new Uint8Array(bounds.length), previous = new Uint8Array(bounds.length).fill(255);
  matrices.setUsage(THREE.DynamicDrawUsage);
  colors.setUsage(THREE.DynamicDrawUsage);
  let visible = total, casters = total;
  // The shadow pass comes first. Include trees outside the shot that cast
  // into the light frustum, then draw just the camera prefix in colour.
  mesh.onBeforeShadow = () => { mesh.count = casters; };
  mesh.onBeforeRender = () => { mesh.count = visible; };
  // The camera collision ray may face away from the previous frame.
  const raycast = mesh.raycast;
  mesh.raycast = function (ray, hits) {
    const count = this.count;
    try {
      this.instanceMatrix = full;
      this.count = total;
      raycast.call(this, ray, hits);
    } finally {
      this.instanceMatrix = matrices;
      this.count = count;
    }
  };
  return (view: THREE.Frustum, shadow: Volume) => {
    let changed = false;
    for (let i = 0; i < bounds.length; i++) {
      const b = bounds[i];
      pending[i] = view.intersectsBox(b) ? 1 : shadow.intersectsBox(b) ? 2 : 0;
      if (pending[i] !== previous[i]) changed = true;
    }
    if (!changed) return;
    previous.set(pending);
    let n = 0;
    for (let pass = 1; pass <= 2; pass++) {
      for (let i = 0; i < bounds.length; ++i) {
        if (pending[i] !== pass) continue;
        const start = i * run, end = Math.min(start + run, total);
        matrices.array.set(full.array.subarray(start * 16, end * 16), n * 16);
        colors.array.set(originalColors.subarray(start * 3, end * 3), n * 3);
        n += end - start;
      }
      if (pass === 1) visible = n;
    }
    casters = n;
    for (const attr of [matrices, colors]) {
      attr.clearUpdateRanges();
      if (n) attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = true;
    }
  };
}

// Large merged trunks stay indexed as a single draw. Use separate, reusable
// index lists for the camera and the light. The original triangle order and
// index stay intact for the low-angle camera's collision ray.
export function branchVisibility(mesh: THREE.Mesh) {
  const geometry = mesh.geometry, original = geometry.index!;
  const positions = geometry.attributes.position, point = new THREE.Vector3();
  const block = 128 * 3, bounds: THREE.Box3[] = [];
  for (let i = 0; i < original.count; i += block) {
    const box = new THREE.Box3();
    for (let j = i; j < Math.min(i + block, original.count); j++) {
      box.expandByPoint(point.fromBufferAttribute(positions, original.getX(j)));
    }
    bounds.push(box.expandByScalar(1.5));
  }
  function indices() {
    const index = original.clone().setUsage(THREE.DynamicDrawUsage);
    const previous = new Uint8Array(bounds.length).fill(2);
    let count = 0;
    return {
      select(frustum: Volume) {
        let changed = false, n = 0;
        for (let i = 0; i < bounds.length; ++i) {
          const keep = Number(frustum.intersectsBox(bounds[i]));
          if (keep !== previous[i]) changed = true;
          previous[i] = keep;
          if (!keep) continue;
          const start = i * block, end = Math.min(start + block, original.count);
          if (changed) index.array.set(original.array.subarray(start, end), n);
          n += end - start;
        }
        if (changed) {
          count = n;
          index.clearUpdateRanges();
          if (count) index.addUpdateRange(0, count);
          index.needsUpdate = true;
        }
      },
      bind() {
        geometry.setIndex(index);
        geometry.setDrawRange(0, count);
      }
    };
  }
  const color = indices(), depth = indices();
  mesh.onBeforeRender = color.bind;
  mesh.onBeforeShadow = depth.bind;
  mesh.onAfterRender = mesh.onAfterShadow = () => {
    geometry.setIndex(original);
    geometry.setDrawRange(0, Infinity);
  };
  return (view: THREE.Frustum, shadow: Volume) => {
    color.select(view);
    depth.select(shadow);
  };
}
