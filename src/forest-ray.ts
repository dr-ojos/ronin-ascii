import * as THREE from 'three';

// Merged trees are static. Adjacent triangles generally belong to the same
// branch. Reject whole runs before asking Three for exact triangle hits.
// This index lives only as long as the chunk and never changes its GPU buffers.
const BLOCK = 128 * 3;
export function indexTreeRaycast(mesh: THREE.Mesh) {
  const geometry = mesh.geometry;
  const { index, attributes: { position }, drawRange } = geometry;
  const size = index ? index.count : position.count;
  if (size <= BLOCK || Array.isArray(mesh.material)) return;
  const boxes: THREE.Box3[] = [];
  const vertex = new THREE.Vector3();
  for (let start = 0; start < size; start += BLOCK) {
    const box = new THREE.Box3();
    for (let i = start, end = Math.min(size, start + BLOCK); i < end; i++) {
      vertex.fromBufferAttribute(position, index ? index.getX(i) : i);
      box.expandByPoint(vertex);
    }
    boxes.push(box.expandByScalar(1e-5));
  }
  const ray = new THREE.Ray(), inverse = new THREE.Matrix4();
  const exact = mesh.raycast;
  mesh.raycast = function (caster, hits) {
    if (this.geometry !== geometry || drawRange.start !== 0 || drawRange.count !== Infinity) {
      return exact.call(this, caster, hits);
    }
    ray.copy(caster.ray).applyMatrix4(inverse.copy(this.matrixWorld).invert());
    try {
      for (let i = 0; i < boxes.length; i++) {
        if (!ray.intersectsBox(boxes[i])) continue;
        geometry.setDrawRange(i * BLOCK, BLOCK);
        exact.call(this, caster, hits);
      }
    } finally {
      geometry.setDrawRange(0, Infinity);
    }
  };
}
