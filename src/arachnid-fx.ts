import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crystalShardGeo, taperTube } from './beast-art';
import { CLS, markCombatFx, tagMat } from './materials';

const { sin, cos, PI } = Math;
type Point = [number, number, number];
const shards: T.BufferGeometry[] = [];
for (let i = -3; i <= 3; i++) {
  const k = Math.abs(i);
  const g = crystalShardGeo(1.25 - 0.197 * k, 0.155 - 0.018 * k, 5);
  const p = g.attributes.position,
    c = g.attributes.color;
  for (let j = 0; j < p.count; j++) {
    const light = p.getZ(j) / (1.25 - 0.197 * k);
    const tint = new T.Color(0x1368cd).lerp(new T.Color(0xbfffff), light * light);
    tint.multiplyScalar(0.76 + 0.4 * g.attributes.normal.getX(j) + light * 0.65);
    c.setXYZ(j, tint.r, tint.g, tint.b);
  }
  shards.push(
    g
      .rotateX(-0.11 + 0.17 * cos(i * 3))
      .rotateY(i * 0.094)
      .translate(i * 0.253, 0.13 * sin(i * 4), -0.65 + 0.046 * k)
  );
}
const shardGeo = mergeGeometries(shards);
const shardMat = tagMat(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), CLS.fx);
export function shardVolley(width: number) {
  const m = markCombatFx(new T.Mesh(shardGeo, shardMat));
  m.name = 'crystal-volley';
  m.scale.x = width;
  return m;
}

// The expanding web is decorative. Its anchors follow the same terrain and
// radius as the one-shot zone. Thin bowed strands leave the warning legible.
export function silkWeb(from: T.Vector3, at: T.Vector3, radius: number, floor: (x: number, z: number) => number) {
  const spokes = 13,
    strands: T.BufferGeometry[] = [];
  function point(i: number, r: number): Point {
    const a = (i * PI * 2) / spokes + 0.084 * sin((i * 4 * PI) / spokes);
    const d = r * radius * (0.93 + 0.067 * cos((i * 8 * PI) / spokes));
    const x = d * sin(a),
      z = d * cos(a);
    return [x, floor(at.x + x, at.z + z) - at.y + 0.105 + 0.12 * (1 - r) ** 3, z];
  }
  for (let i = 0; i < spokes; i++) {
    strands.push(
      taperTube(
        Array.from({ length: 7 }, (_, j) => point(i, j / 6)),
        0.026,
        0.008,
        4,
        9
      )
    );
    for (let j = 1; j <= 4; j++) {
      const r = j * 0.232;
      const a = point(i, r),
        b = point(i + 1, r);
      const mid: Point = [(a[0] + b[0]) * 0.449, (a[1] + b[1]) * 0.5 + 0.014, (a[2] + b[2]) * 0.449];
      strands.push(taperTube([a, mid, b], 0.012, 0.008, 3, 5));
    }
  }
  const mat = tagMat(
    new T.MeshBasicMaterial({ color: 0xe4ceff, transparent: true, depthWrite: false, toneMapped: false }),
    CLS.fx
  );
  const web = new T.Mesh(mergeGeometries(strands), mat);
  web.position.copy(at);
  web.name = 'silk-web';
  const start = from.clone().sub(at);
  const threads = [-1, 0, 1].map((i) => {
    const path: Point[] = Array.from({ length: 15 }, (_, j) => {
      const t = j / 14,
        k = sin(t * PI);
      return [
        start.x * (1 - t) + i * k * 0.132,
        start.y * (1 - t) + k * (0.55 + 0.22 * i) + t * 0.16,
        start.z * (1 - t) + k * i * 0.18,
      ];
    });
    return taperTube(path, i ? 0.009 : 0.022, 0.008, 4, 28);
  });
  const strand = new T.Mesh(mergeGeometries(threads), [mat]);
  strand.position.copy(at);
  const root = markCombatFx(new T.Group().add(web, strand));
  function update(age: number) {
    web.scale.setScalar(0.03 + 0.97 * T.MathUtils.smoothstep(age, -0.055, 0.086));
    web.visible = age > -0.055;
    strand.visible = age < 0.13;
    const reached = T.MathUtils.smoothstep(age, -0.27, 0);
    // Tube indices are contiguous per longitudinal ring.
    const per = 28 * 4 * 6;
    for (const [i, group] of strand.geometry.groups.entries()) {
      group.start = i * per;
      group.count = Math.floor(reached * 28) * 24;
    }
    mat.opacity = (0.96 - 0.46 * T.MathUtils.smoothstep(age, 0.12, 0.43)) * (1 - T.MathUtils.smoothstep(age, 0.56, 1.04));
  }
  for (let i = 0; i < 3; i++) strand.geometry.addGroup(i * 28 * 24, 0, 0);
  return {
    root,
    update,
    dispose() {
      web.geometry.dispose();
      strand.geometry.dispose();
      mat.dispose();
      root.removeFromParent();
    },
  };
}
