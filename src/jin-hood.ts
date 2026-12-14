// Jin-Woo's raised hood: a loose shell cut round the head and the hair, its brim drawn forward over the brow and
// its skirt falling over the collar. Built in the head's own frame (its units are about a centimetre) at the
// rest pose, then skinned to the live skeleton: the crown follows the head, the skirt the neck and the chest.
import * as T from 'three';

const TAU = Math.PI * 2;
const ss = T.MathUtils.smoothstep, mix = T.MathUtils.lerp;
type Rig = Record<string, T.Object3D>;

/** how far round the front the face opening reaches (radians from the front) at height y */
const opening = (y: number) => y > 15 ? 0.95 * (1 - ss(y, 17, 24.5)) : y > 4 ? 0.95 : mix(0.5, 0.95, ss(y, -9, 4));

export function raisedHood(bones: Rig, material: T.Material) {
  const names = ['Head', 'Neck', 'Spine2'].filter(n => bones[n]);
  const joint = (n: string) => Math.max(0, names.indexOf(n));
  const skeleton = new T.Skeleton(names.map(n => bones[n] as T.Bone));
  const head = bones.Head.matrixWorld;
  // rows from the crown down: [height, half-width, depth, centre z] in the head's frame (y up, z forward)
  const rows: number[][] = [];
  for (let i = 0; i <= 12; i++) {
    const phi = (i / 12) * Math.PI / 2;
    rows.push([9 + 18 * Math.cos(phi), 15 * Math.sin(phi), 18 * Math.sin(phi), 0]);
  }
  rows.push([3, 14.6, 17, -0.6], [-2.5, 13.8, 15.6, -1.8], [-7, 13.6, 14.2, -2.6], [-10.5, 15, 14.8, -3], [-13, 16.6, 15.6, -3.4]);
  const cols = 44;
  const pos: number[] = [], skin: number[] = [], weight: number[] = [], piping: number[] = [], uv: number[] = [], index: number[] = [];
  const p = new T.Vector3();
  rows.forEach(([y, rx, rz, cz], i) => {
    const open = opening(y);
    for (let j = 0; j <= cols; j++) {
      const a = mix(open, TAU - open, j / cols);
      const fromEdge = Math.min(a - open, TAU - open - a);
      const edge = open > 0.05 ? Math.max(0, 1 - fromEdge / 0.8) : 0;
      const front = Math.max(0, Math.cos(a)), back = Math.max(0, -Math.cos(a));
      let z = cz + rz * Math.cos(a), py = y;
      // the brim stands forward of the brow and droops a little; the crown rises to a soft point at the back
      const brow = ss(y, 10, 21) * (1 - ss(y, 23.5, 27));
      z += 3 * Math.max(edge, 0.35 * front * (1 - ss(open, 0, 0.3))) * brow;
      py -= 1.2 * edge * ss(y, 14, 22);
      z -= 1.6 * back ** 2 * ss(y, 17, 23) * (1 - ss(y, 25, 27));
      // loose folds gather where the skirt meets the shoulders
      const fold = 0.45 * Math.sin(7 * a + i) * ss(-y, 0, 12);
      p.set((rx + fold) * Math.sin(a), py, z + fold * Math.cos(a)).applyMatrix4(head);
      pos.push(p.x, p.y, p.z);
      uv.push(j / cols, i / (rows.length - 1));
      piping.push(open > 0.05 ? 1 - ss(fromEdge, 0.035, 0.08) : 0);
      const [a0, a1, w] = y > -4 ? ['Head', 'Neck', 1 - ss(y, -4, 6)] as const : ['Neck', 'Spine2', ss(-y, 4, 13)] as const;
      skin.push(joint(a0), joint(a1), 0, 0);
      weight.push(1 - w, w, 0, 0);
      if (i < rows.length - 1 && j < cols) {
        const q = i * (cols + 1) + j;
        index.push(q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('piping', new T.Float32BufferAttribute(piping, 1));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(skin, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weight, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new T.SkinnedMesh(g, material);
  mesh.bind(skeleton, new T.Matrix4());
  mesh.frustumCulled = false;
  mesh.name = 'jinwoo-capucha';
  return mesh;
}
