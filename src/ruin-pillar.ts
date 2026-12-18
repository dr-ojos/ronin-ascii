// All pieces use indexed geometry so they can be baked with the surrounding masonry.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, M, tagMat } from './materials';
import { surfaceMaterial } from './surfaces';
import { seeded } from './map';

const ashlar = (tint: number) => tagMat(surfaceMaterial(M(tint), 'ruinStone'), CLS.masonry);
export const carvedStone = ashlar(0x99968c);
const slate = ashlar(0x585961),
  recess = ashlar(0x292930);
const brass = tagMat(M(0xb58a52, { metalness: 0.54, roughness: 0.58, emissive: 0x281603 }), CLS.building);
const rib = new THREE.CylinderGeometry(0.88, 1, 1, 7);
const gem = mergeVertices(new THREE.OctahedronGeometry(1));

// Turn a moulding profile around a clipped square. A split follows the same
// vertices on both sides of the rim, so even a fallen column has a closed end.
function course(profile: number[][], random: () => number, broken = false) {
  const vertices: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const outline = [
    [-0.57, 1],
    [0.57, 1],
    [1, 0.57],
    [1, -0.57],
    [0.57, -1],
    [-0.57, -1],
    [-1, -0.57],
    [-1, 0.57]
  ];
  const cuts = outline.map(([x, z]) => (broken ? 0.28 * x - 0.18 * z - random() * 0.62 : 0));
  const last = profile.length - 1;
  for (let j = 0; j <= last; j++) {
    const [h, r] = profile[j];
    for (let i = 0; i < 8; i++) {
      const [x, z] = outline[i],
        w = r * (0.976 + random() * 0.035);
      const cut = j === last ? cuts[i] : 0;
      vertices.push(x * w, h + cut, z * w);
      uv.push(i / 8, h);
      const a = j * 8 + i,
        b = j * 8 + ((i + 1) % 8);
      if (j) indices.push(a - 8, b - 8, a, b - 8, b, a);
      if ((j === 0 || j === last) && i > 0 && i < 7) indices.push(j * 8, j ? a : b, j ? b : a);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return mergeVertices(flat);
}

function lancet(width: number, height: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-width, 0);
  shape.lineTo(-width, height - width * 1.9);
  shape.quadraticCurveTo(-width, height - width * 0.83, 0, height);
  shape.quadraticCurveTo(width, height - width * 0.83, width, height - width * 1.9);
  shape.lineTo(width, 0);
  shape.closePath();
  return mergeVertices(
    new THREE.ExtrudeGeometry(shape, { depth: 0.048, bevelSize: 0.023, bevelThickness: 0.024, bevelSegments: 1, curveSegments: 4 })
  );
}

export function ruinPillar(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  height: number,
  radius: number,
  broken: boolean,
  variant: number
) {
  const g = new THREE.Group(),
    random = seeded(variant + 7723);
  g.position.set(x, y, z);
  g.scale.setScalar(radius);
  parent.add(g);
  const h = height / radius,
    base = Math.min(1, h / 6);
  function band(mat: THREE.Material, profile: number[][], cut = false) {
    g.add(new THREE.Mesh(course(profile, random, cut), mat));
  }
  band(slate, [
    [-0.66, 1.37],
    [0.41 * base, 1.37],
    [0.56 * base, 1.27],
    [0.61 * base, 1.18]
  ]);
  band(
    carvedStone,
    [
      [0.56, 1.25],
      [0.67, 1.36],
      [0.87, 1.36],
      [1.04, 1.11],
      [1.44, 1.05],
      [1.58, 1.22],
      [1.72, 1.22],
      [1.85, 0.96]
    ].map(([a, b]) => [a * base, b])
  );
  band(brass, [
    [1.23 * base, 1.106],
    [1.31 * base, 1.106]
  ]);
  const foot = 1.77 * base,
    end = broken ? h : h - 1.46;
  band(
    variant % 3 === 0 ? slate : carvedStone,
    [
      [foot, 0.96],
      [end, 0.88]
    ],
    broken
  );
  if (!broken) {
    band(slate, [
      [end - 0.14, 1.03],
      [end + 0.05, 1.16],
      [end + 0.38, 1.16],
      [end + 0.47, 1.03]
    ]);
    band(brass, [
      [end + 0.14, 1.18],
      [end + 0.24, 1.18]
    ]);
    band(carvedStone, [
      [end + 0.4, 1.04],
      [h - 0.51, 1.36],
      [h - 0.42, 1.36],
      [h - 0.33, 1.24],
      [h - 0.27, 1.47],
      [h, 1.47]
    ]);
  }
  const span = end - foot - (broken ? 1.1 : 0.14);
  if (span < 1.4) return g;
  const outer = lancet(0.43, span - 0.05),
    inner = lancet(0.308, span - 0.29);
  for (let i = 0; i < 4; i++) {
    const face = new THREE.Group();
    face.rotation.y = (i * Math.PI) / 2;
    g.add(face);
    const ornament = (geo: THREE.BufferGeometry, mat: THREE.Material, u: number, v: number, w: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(u, foot + v, w);
      mesh.scale.set(sx, sy, sz);
      face.add(mesh);
    };
    ornament(rib, carvedStone, 0.72, span / 2, 0.72, 0.207, span, 0.207);
    ornament(outer, carvedStone, 0, 0, 0.914);
    ornament(inner, recess, 0, 0.09, 0.976);
    const cy = span - 0.91;
    ornament(gem, brass, 0, cy, 1.04, 0.236, 0.385, 0.1);
    ornament(gem, slate, 0, cy, 1.105, 0.124, 0.224, 0.073);
    if (span > 2.5) {
      ornament(gem, brass, 0, cy * 0.58, 1.046, 0.052, cy * 0.53, 0.048);
      for (const s of [-1, 1]) ornament(rib, slate, 0.47 * s, (span - 0.8) / 2, 0.93, 0.062, span - 0.8, 0.062);
    }
  }
  return g;
}
