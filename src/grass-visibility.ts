import * as THREE from 'three';

export const GRASS_TILE = 84;
const SIDE = 21, CELL = GRASS_TILE / SIDE, HALF = GRASS_TILE / 2;
const wrap = (i: number) => ((i % SIDE) + SIDE) % SIDE;

// The grass shader wraps every anchor around the player, then moves individual
// blades. Test whole 4 m cells, including both copies of a cell cut by the seam.
// Only the submitted prefix changes. Never regenerate the random transforms.
export function grassVisibility(grass: THREE.InstancedMesh, heights: Float32Array, width: number, spacing: number) {
  const matrix = grass.instanceMatrix, data = matrix.array;
  const lists = Array.from({ length: SIDE * SIDE }, () => [] as number[]);
  for (let i = 0; i < grass.count * 16; i += 16) {
    const x = wrap(Math.floor((data[i + 12] + HALF) / CELL));
    const z = wrap(Math.floor((data[i + 14] + HALF) / CELL));
    const list = lists[z * SIDE + x];
    for (let j = 0; j < 16; ++j) list.push(data[i + j]);
  }
  const cells = lists.map(a => new Float32Array(a));
  const visible = new Uint8Array(cells.length), last = new Uint8Array(cells.length).fill(2);
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), box = new THREE.Box3();
  // The north extension adds rows before the original square. The south
  // edge is still +HALF, so the world origin is no longer the middle row.
  const rows = heights.length / width;
  const grid = (x: number, count = width) => THREE.MathUtils.clamp(Math.floor(x / spacing + count - 1 - (width - 1) / 2), 0, count - 2);
  matrix.setUsage(THREE.DynamicDrawUsage);
  return (camera: THREE.Camera, center: THREE.Vector2, pushes: THREE.Vector4[]) => {
    if (!grass.visible) return;
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const x0 = Math.floor(center.x / CELL), z0 = Math.floor(center.y / CELL);
    visible.fill(0);
    for (let j = z0; j <= z0 + SIDE; ++j) {
      const z = j * CELL - HALF, row = wrap(j) * SIDE;
      const za = grid(z - .5, rows), zb = grid(z + CELL + .5, rows) + 1;
      for (let i = x0; i <= x0 + SIDE; ++i) {
        const x = i * CELL - HALF, slot = row + wrap(i);
        if (visible[slot]) continue;
        // Bilinear terrainH cannot exceed its four source samples. Include
        // the 0.30 * 1.35 m root offset and the full scaled blade height.
        const xa = grid(x - .5), xb = grid(x + CELL + .5) + 1;
        let lo = Infinity, hi = -Infinity;
        for (let v = za; v <= zb; ++v) for (let u = xa; u <= xb; ++u) {
          const h = heights[v * width + u];
          lo = Math.min(lo, h); hi = Math.max(hi, h);
        }
        // Root, lean, ribbon width and peak gust fit within 2 m. Each
        // overlapping actor can add at most 0.48 * 1.18 m of displacement.
        let pad = 2;
        for (const p of pushes) {
          const r = p.z + .5;
          if (p.x >= x - r && p.x <= x + CELL + r && p.y >= z - r && p.y <= z + CELL + r) pad += .6;
        }
        box.min.set(x - pad, lo - 1, z - pad);
        box.max.set(x + CELL + pad, hi + 3, z + CELL + pad);
        if (frustum.intersectsBox(box)) visible[slot] = 1;
      }
    }
    let changed = false;
    for (let i = 0; i < cells.length; i++) if (last[i] !== visible[i]) { changed = true; break; }
    if (!changed) return;
    last.set(visible);
    let size = 0;
    for (let i = 0; i < cells.length; ++i) if (visible[i]) {
      data.set(cells[i], size);
      size += cells[i].length;
    }
    grass.count = size / 16;
    matrix.clearUpdateRanges();
    if (size) matrix.addUpdateRange(0, size);
    matrix.needsUpdate = true;
  };
}
