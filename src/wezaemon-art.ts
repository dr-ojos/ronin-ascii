import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLS, tagMat } from './materials';

type Point = [number, number, number];
type Section = [y: number, halfWidth: number, depth: number, z?: number, x?: number];
const ink = 0x121420,
  joint = 0x37313a,
  steel = 0x8993a6,
  bone = 0xf8f8f4,
  pearl = 0xcdd3da,
  red = 0xad4539;
const V = T.Vector3;

// Seeded enamel, oxidized pits and scoring. The same map drives colour, relief
// and roughness so chipped areas catch the light at a different angle.
function enamel() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  let seed = 87;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = '#f8f6ef';
  ctx.fillRect(0, 0, 768, 768);
  // Several scales of accumulated dust, tiled across the cylindrical pieces.
  for (let i = 0; i < 320; i++) {
    const x = random() * 768,
      y = random() * 768,
      r = 12 + random() ** 3 * 152;
    for (const dx of [-768, 0, 768])
      for (const dy of [-768, 0, 768]) {
        const a = x + dx,
          b = y + dy;
        if (a + r < 0 || b + r < 0 || a - r > 768 || b - r > 768) continue;
        const dust = ctx.createRadialGradient(a, b, 0, a, b, r);
        dust.addColorStop(0, 'rgba(85,59,34,.24)');
        dust.addColorStop(1, 'rgba(123,95,67,0)');
        ctx.fillStyle = dust;
        ctx.fillRect(a - r, b - r, r * 2, r * 2);
      }
  }
  for (let i = 0; i < 23000; i++) {
    ctx.fillStyle = i % 5 ? 'rgba(60,51,42,.105)' : 'rgba(255,255,251,.54)';
    ctx.fillRect(random() * 768, random() * 768, random() * 6, 1.2);
  }
  for (let i = 0; i < 92; i++) {
    ctx.save();
    ctx.translate(random() * 768, random() * 768);
    ctx.rotate(random() * Math.PI);
    const size = 1 + random() ** 3 * 5;
    for (let j = 0; j < 23; j++) {
      const x = (random() - 0.5) * size * 14,
        y = (random() - 0.5) * size * 5,
        r = 0.6 + random() ** 3 * size;
      ctx.fillStyle = '#fffef0';
      ctx.fillRect(x, y + 1.8, r * 1.8, r);
      ctx.fillStyle = j % 3 ? '#4f4b4a' : '#936c47';
      ctx.fillRect(x, y, r * 1.8, r);
    }
    ctx.restore();
  }
  for (let i = 0; i < 68; i++) {
    ctx.save();
    ctx.translate(random() * 768, random() * 768);
    ctx.rotate(-0.33 - random() * 0.89);
    const length = 15 + random() ** 3 * 158;
    for (let j = 0; j < 3; j++) {
      const x = random() * 12,
        y = j * 6,
        w = (j === 0 ? 1 : 0.35) * length,
        d = 1 + random() * 3;
      for (const offset of [1.8, 0]) {
        ctx.fillStyle = offset ? '#fffef8' : j === 0 ? '#575155' : '#857a6b';
        ctx.beginPath();
        ctx.moveTo(x, y + offset);
        ctx.lineTo(x + w * 0.33, y + d + offset);
        ctx.lineTo(x + w, y + offset);
        ctx.lineTo(x + w * 0.58, y + offset - 0.3);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function wezaemonRig() {
  const surface = enamel();
  const armor = new T.MeshStandardMaterial({
    vertexColors: true,
    map: surface,
    bumpMap: surface,
    bumpScale: 1.1,
    roughnessMap: surface,
    roughness: 0.64,
    metalness: 0.27,
  });
  const lamp = tagMat(new T.MeshBasicMaterial({ color: 0x89ffff, toneMapped: false }), CLS.fx);
  const eyes = lamp.clone();
  const bladeLight = lamp.clone();
  const root = new T.Group();
  const pivot = (parent: T.Group, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  // Sculpt in millimetres. Bake the rigid pieces together per joint and material.
  const body = pivot(root);
  body.scale.setScalar(0.001);
  const batches = new Map<T.Group, Map<T.Material, T.BufferGeometry[]>>();
  let tile = 0;
  function part(g: T.Group, geo: T.BufferGeometry, c: number | T.Material) {
    const mat = typeof c === 'number' ? armor : c;
    if (mat === armor) {
      const color = new T.Color(c as number),
        colors = [];
      // Offset the grain on opposing plates so battle damage is asymmetric.
      const uv = geo.attributes.uv;
      tile++;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + ((tile * 0.61) % 1), uv.getY(i) + ((tile * 0.37) % 1));
      for (let i = 0; i < geo.attributes.position.count; i++) colors.push(color.r, color.g, color.b);
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    }
    if (!batches.has(g)) batches.set(g, new Map());
    const batch = batches.get(g)!;
    if (!batch.has(mat)) batch.set(mat, []);
    batch.get(mat)!.push(geo);
  }
  function surfaceMesh(g: T.Group, c: number | T.Material, p: number[], uv: number[], idx: number[]) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    part(g, geo, c);
    return geo;
  }
  // Superelliptic cross sections, with a duplicate seam so the grain wraps continuously.
  function shell(g: T.Group, c: number | T.Material, sections: Section[], power = 0.76, n = 20) {
    const p: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), power);
    for (const [j, [y, w, d, z = 0, x = 0]] of sections.entries()) {
      for (let i = 0; i <= n; i++) {
        const a = (2 * Math.PI * i) / n,
          k = p.length / 3;
        p.push(x + w * curve(Math.sin(a)), y, z + d * curve(Math.cos(a)));
        uv.push(i / n, y / 340);
        if (j && i) idx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    }
    const end = (sections.length - 1) * (n + 1);
    for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, end, end + i, end + i + 1);
    surfaceMesh(g, c, p, uv, idx);
  }
  function cord(g: T.Group, c: number | T.Material, r: number, ...points: Point[]) {
    part(
      g,
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => new V(...a))), Math.max(2, points.length * 3), r, 6, false),
      c
    );
  }
  // Forged face with a raised central ridge and contrasting receding bevel.
  function plate(g: T.Group, c: number | T.Material, ridge: Point, outline: Point[], thick = 8) {
    const points = outline.map((q) => new V(...q)),
      center = new V(...ridge);
    const normal = new V();
    for (let i = 0; i < points.length; i++) normal.add(new V().crossVectors(points[i], points[(i + 1) % points.length]));
    if (normal.z < 0) points.reverse();
    const p = [...ridge],
      uv = [ridge[0] / 320, ridge[1] / 320],
      idx: number[] = [],
      n = points.length;
    for (const v of points) {
      const a = v.clone().lerp(center, 0.095);
      p.push(...a.toArray());
      uv.push(a.x / 320, a.y / 320);
    }
    for (const [i, v] of points.entries()) {
      p.push(v.x, v.y, v.z - thick);
      uv.push(v.x / 320, v.y / 320);
      const a = 1 + i,
        b = 1 + ((i + 1) % n);
      idx.push(0, a, b, a, a + n, b + n, a, b + n, b);
    }
    const geo = surfaceMesh(g, c, p, uv, idx);
    const colors = geo.attributes.color;
    if (colors && thick >= 6) {
      for (let i = n + 1; i <= 2 * n; i++) {
        const k = i % 3 === 0 ? 0.16 : 0.36;
        colors.setXYZ(i, colors.getX(i) * k, colors.getY(i) * k * 0.89, colors.getZ(i) * k * 0.77);
      }
    }
    if (thick >= 6) cord(g, ink, 2.3, ...points.map((v) => [v.x, v.y, v.z - thick] as Point), points[0].toArray());
  }
  function stud(g: T.Group, x: number, y: number, z: number, r: number) {
    for (const [i, c] of [ink, steel, ink].entries()) {
      const a = r * [1, 0.83, 0.54][i];
      part(g, new T.CylinderGeometry(a, a, 6, 12).rotateX(Math.PI / 2).translate(x, y, z + i * 5), c);
    }
  }
  const hips = pivot(body, 0, 1110),
    spine = pivot(hips, 0, 125),
    head = pivot(spine, 0, 676, 34);
  head.scale.set(0.84, 0.86, 0.86);
  shell(hips, joint, [
    [-96, 120, 94],
    [4, 203, 123],
    [140, 184, 120],
    [184, 125, 90],
  ]);
  shell(hips, ink, [
    [65, 201, 137],
    [92, 212, 136],
    [140, 190, 124],
  ]);
  plate(
    hips,
    pearl,
    [0, 35, 179],
    [
      [-101, 134, 115],
      [101, 134, 115],
      [162, 33, 96],
      [115, -91, 116],
      [0, -152, 135],
      [-115, -91, 116],
      [-162, 33, 96],
    ]
  );
  plate(
    hips,
    bone,
    [0, -111, 198],
    [
      [-48, 25, 181],
      [48, 25, 181],
      [88, -64, 172],
      [51, -233, 154],
      [0, -264, 157],
      [-51, -233, 154],
      [-88, -64, 172],
    ]
  );
  shell(spine, ink, [
    [-24, 151, 93],
    [144, 177, 115],
    [361, 268, 148],
    [451, 242, 115],
    [516, 102, 85],
    [570, 65, 65],
  ]);
  shell(spine, pearl, [
    [6, 142, 116],
    [110, 177, 124],
    [223, 205, 139],
    [306, 215, 132],
  ]);
  for (let j = 0; j < 2; j++) {
    const y = 12 + 116 * j,
      w = 122 + 18 * j,
      z = 146 + 15 * j;
    plate(
      spine,
      bone,
      [0, y + 65, z + 23],
      [
        [-w, y + 108, z - 31],
        [-w * 0.7, y + 157, z],
        [w * 0.7, y + 157, z],
        [w, y + 108, z - 31],
        [w * 0.84, y + 14, z - 19],
        [w * 0.57, y - 11, z],
        [-w * 0.57, y - 11, z],
        [-w * 0.84, y + 14, z - 19],
      ]
    );
  }
  shell(spine, bone, [
    [217, 169, 132],
    [237, 221, 145],
    [343, 265, 161],
    [400, 252, 154],
    [473, 189, 127],
    [503, 117, 106],
  ]);
  plate(
    spine,
    bone,
    [0, 360, 213],
    [
      [-215, 301, 153],
      [-181, 453, 108],
      [-83, 484, 127],
      [83, 484, 127],
      [181, 453, 108],
      [215, 301, 153],
      [162, 222, 153],
      [90, 272, 185],
      [-90, 272, 185],
      [-162, 222, 153],
    ]
  );
  cord(spine, ink, 3, [-156, 231, 148], [-98, 268, 181], [0, 271, 184], [98, 268, 181], [156, 231, 148]);
  // Low gorget and a flexible stack of neck lames leave the jaw clear of the breastplate.
  shell(spine, ink, [
    [450, 119, 129],
    [483, 133, 137],
    [510, 111, 103],
  ]);
  shell(spine, pearl, [
    [464, 110, 135],
    [486, 122, 136],
    [516, 95, 100],
    [526, 81, 87],
  ]);
  shell(spine, ink, [
    [490, 107, 104, 11],
    [549, 78, 81, 16],
    [637, 70, 72, 23],
    [676, 62, 62, 24],
  ]);
  for (let i = 0; i < 4; i++) {
    const y = 519 + i * 28,
      w = 92 - i * 6;
    shell(spine, i === 0 ? steel : pearl, [
      [y, w - 5, w, 17],
      [y + 6, w, w + 4, 17],
      [y + 25, w - 3, w, 19],
    ]);
  }
  plate(
    spine,
    bone,
    [0, 566, 129],
    [
      [-54, 608, 97],
      [54, 608, 97],
      [63, 541, 101],
      [0, 512, 121],
      [-63, 541, 101],
    ]
  );
  cord(spine, ink, 3, [-53, 566, 101], [0, 550, 128], [53, 566, 101]);
  shell(
    head,
    ink,
    [
      [-80, 53, 58, 16],
      [-5, 104, 105],
      [85, 118, 123, -8],
      [154, 107, 111, -17],
      [201, 72, 76, -25],
      [222, 24, 33, -31],
      [225, 4, 9, -30],
    ],
    1
  );
  shell(
    head,
    joint,
    [
      [5, 105, 117, -20],
      [66, 130, 141, -24],
      [150, 114, 122, -23],
      [210, 71, 82, -22],
      [228, 12, 19, -29],
    ],
    1
  );
  shell(head, ink, [
    [-33, 96, 110, 18],
    [58, 114, 130, 9],
    [99, 105, 121, 8],
  ]);
  plate(
    head,
    bone,
    [0, 2, 178],
    [
      [-54, 6, 140],
      [-27, 44, 147],
      [0, 55, 149],
      [27, 44, 147],
      [54, 6, 140],
      [32, -35, 149],
      [0, -53, 158],
      [-32, -35, 149],
    ]
  );
  plate(
    head,
    pearl,
    [0, -45, 160],
    [
      [-32, -28, 146],
      [0, -21, 175],
      [32, -28, 146],
      [24, -63, 141],
      [0, -71, 144],
      [-24, -63, 141],
    ]
  );
  // Articulated lamellar back and the central lightning channel, visible after the pass.
  const back = pivot(spine);
  back.rotation.y = Math.PI;
  for (let j = 0; j < 4; j++) {
    const y = 21 + j * 96,
      w = 141 + j * 20,
      z = 141 + j * 14;
    plate(
      back,
      j % 2 ? pearl : steel,
      [0, y + 35, z + 14],
      [
        [-w, y + 6, z - 47],
        [-w + 13, y + 95, z - 39],
        [0, y + 122, z + 5],
        [w - 13, y + 95, z - 39],
        [w, y + 6, z - 47],
        [0, y - 18, z],
      ]
    );
    cord(back, ink, 8, [0, y + 5, z + 15], [0, y + 51, z + 13], [0, y + 78, z + 11]);
    cord(back, lamp, 3, [0, y + 8, z + 22], [0, y + 46, z + 21], [0, y + 69, z + 18]);
  }
  const strips: { base: T.Group; side: number; cloth: boolean }[] = [];
  const hipGuard = pivot(hips);
  hipGuard.rotation.y = Math.PI;
  const limbs = [-1, 1].map((s) => {
    const mirror = (list: Point[]): Point[] => list.map(([x, y, z]) => [s * x, y, z]);
    const face = (c: number | T.Material, x: number, y: number, z: number, q: Point[], d = 6) =>
      plate(head, c, [s * x, y, z], mirror(q), d);
    for (let j = 0; j < 3; j++) {
      const h = j * 30;
      face(j === 2 ? bone : pearl, 117, 8 + h, 68, [
        [72, 14 + h, 99],
        [116, 39 + h, 64],
        [157, 5 + h, 9],
        [133, -39 + h, 17],
        [92, -26 + h, 79],
      ]);
      shell(head, steel, [
        [-38 + h, 138, 93, -40],
        [-24 + h, 147, 105, -40],
        [21 + h, 115, 96, -31],
      ]);
    }
    face(pearl, 59, 4, 146, [
      [26, 33, 156],
      [62, 16, 139],
      [89, 50, 96],
      [99, 1, 82],
      [53, -25, 131],
      [43, -65, 116],
      [29, -48, 146],
    ]);
    face(
      eyes,
      49,
      60,
      150,
      [
        [13, 50, 150],
        [91, 90, 116],
        [67, 56, 139],
        [32, 42, 149],
      ],
      2
    );
    face(bone, 82, 103, 157, [
      [10, 68, 160],
      [28, 102, 147],
      [99, 129, 105],
      [160, 241, 48],
      [144, 132, 76],
      [110, 93, 112],
      [36, 59, 155],
    ]);
    face(
      bone,
      26,
      131,
      134,
      [
        [12, 96, 150],
        [23, 173, 109],
        [45, 188, 87],
        [34, 128, 128],
        [48, 105, 125],
      ],
      3
    );
    cord(
      head,
      steel,
      2,
      ...mirror([
        [12, 67, 157],
        [9, 90, 155],
        [8, 109, 143],
      ])
    );
    for (let j = 0; j < 3; j++)
      cord(
        head,
        ink,
        2,
        ...mirror([
          [15 + j * 7, -15, 169 - j * 3],
          [18 + j * 7, -28, 163 - j * 3],
        ])
      );
    strips.push({ base: pivot(head, s * 49, 51, -125), side: s, cloth: false });
    cord(
      spine,
      ink,
      10,
      ...mirror([
        [83, 477, 120],
        [156, 447, 141],
        [202, 379, 120],
        [248, 303, 86],
      ])
    );
    plate(
      spine,
      pearl,
      [s * 200, 485, 120],
      mirror([
        [96, 493, 99],
        [139, 549, 66],
        [237, 508, 61],
        [264, 445, 55],
        [197, 432, 109],
      ])
    );
    stud(spine, s * 185, 493, 113, 17);
    for (let i = 0; i < 3; i++)
      cord(
        hips,
        i === 1 ? lamp : steel,
        3,
        ...mirror([
          [66 + i * 4, 59, 164],
          [93 + i * 4, 112, 138],
        ])
      );
    const skirt = pivot(hips, s * 180, 116);
    shell(skirt, ink, [
      [-218, 40, 113],
      [-185, 58, 134],
      [0, 52, 113],
      [34, 27, 76],
    ]);
    shell(skirt, bone, [
      [-204, 45, 119],
      [-178, 62, 140],
      [-17, 65, 126],
      [20, 50, 107],
      [37, 22, 82],
    ]);
    stud(skirt, 0, -142, 139, 20);
    plate(
      hipGuard,
      pearl,
      [s * 93, 7, 164],
      mirror([
        [9, 114, 141],
        [154, 104, 99],
        [184, -68, 84],
        [69, -162, 111],
        [11, -119, 144],
      ])
    );
    const thigh = pivot(hips, s * 135, 0),
      shin = pivot(thigh, 0, -505);
    shell(thigh, ink, [
      [-494, 80, 82],
      [-290, 101, 99],
      [-90, 119, 115],
      [54, 86, 91],
    ]);
    for (let i = 0; i < 5; i++) {
      const y = -130 - i * 68,
        r = 117 - i * 5;
      shell(thigh, joint, [
        [y - 55, r - 5, r - 5],
        [y - 50, r, r],
        [y + 11, r + 2, r + 2],
      ]);
    }
    shell(thigh, bone, [
      [-446, 83, 97, -3, s * 25],
      [-342, 83, 122, 8, s * 37],
      [-166, 64, 130, 0, s * 62],
      [-71, 47, 83, 0, s * 68],
    ]);
    shell(shin, ink, [
      [-206, 74, 76],
      [7, 99, 95],
      [85, 67, 63],
    ]);
    shell(shin, pearl, [
      [-200, 71, 75],
      [-184, 97, 99],
      [-106, 117, 107],
      [-61, 108, 112],
    ]);
    shell(shin, bone, [
      [-129, 95, 108],
      [-97, 119, 119],
      [-56, 116, 119],
      [-49, 106, 109],
    ]);
    plate(
      shin,
      bone,
      [0, 17, 161],
      [
        [-108, -18, 81],
        [-64, 124, 99],
        [21, 157, 97],
        [89, 101, 79],
        [114, -27, 81],
        [54, -84, 126],
        [-49, -74, 129],
      ]
    );
    shell(shin, steel, [
      [-605, 29, 43, 28],
      [-578, 40, 51, 25],
      [-215, 68, 72],
      [-172, 82, 80],
    ]);
    const helix: Point[] = [];
    for (let i = 0; i <= 96; i++) {
      const u = i / 96,
        a = u * Math.PI * 10,
        r = 40 + 31 * u;
      helix.push([r * Math.cos(a), -582 + 392 * u, 27 * (1 - u) + (r + 9) * Math.sin(a)]);
    }
    cord(shin, pearl, 4, ...helix);
    const arm = pivot(spine, s * 285, 438),
      fore = pivot(arm, 0, -315),
      hand = pivot(fore, 0, -292);
    shell(arm, ink, [
      [-339, 54, 60],
      [-180, 77, 81],
      [-89, 95, 99],
      [46, 83, 84],
    ]);
    shell(arm, pearl, [
      [-280, 60, 64],
      [-219, 78, 79],
      [-92, 95, 100],
      [-69, 91, 89],
    ]);
    for (let i = 0; i < 3; i++) {
      const y = -198 + i * 34,
        r = 89 + i * 5;
      shell(arm, i === 1 ? 0x90382e : red, [
        [y, r - 6, r - 4],
        [y + 5, r, r + 1],
        [y + 32, r + 5, r + 6],
        [y + 36, r, r],
      ]);
    }
    shell(arm, ink, [
      [-113, 97, 109],
      [-65, 123, 122],
      [52, 100, 98],
    ]);
    shell(
      arm,
      bone,
      [
        [-92, 102, 111],
        [-56, 127, 130],
        [32, 121, 120],
        [86, 84, 87],
        [98, 30, 45],
      ],
      0.94
    );
    if (s === 1) {
      const pad = pivot(arm, 103, 10);
      pad.rotation.z = 0.14;
      shell(pad, pearl, [
        [-217, 41, 102],
        [-193, 47, 117],
        [19, 53, 120],
        [72, 26, 81],
      ]);
      for (let i = 0; i < 3; i++) {
        const y = -114 + i * 32;
        shell(pad, i === 1 ? 0x973d32 : red, [
          [y, 51, 120],
          [y + 4, 58, 127],
          [y + 30, 58, 128],
          [y + 32, 53, 121],
        ]);
      }
      stud(pad, 0, -162, 116, 19);
    } else {
      for (const i of [-1, 1]) strips.push({ base: pivot(arm, -89, -143 + i * 17, -1), side: i, cloth: true });
    }
    shell(fore, ink, [
      [-305, 45, 49],
      [-100, 64, 68],
      [-36, 67, 78],
      [42, 56, 62],
    ]);
    shell(fore, bone, [
      [-273, 71, 74],
      [-248, 65, 69],
      [-101, 86, 92],
      [-46, 75, 81],
      [-9, 58, 58],
    ]);
    plate(
      fore,
      pearl,
      [s * 26, -124, 109],
      mirror([
        [-32, -57, 76],
        [8, 8, 63],
        [65, -55, 57],
        [71, -113, 68],
        [45, -262, 68],
        [-6, -259, 75],
      ])
    );
    shell(fore, pearl, [
      [-293, 61, 64],
      [-281, 82, 84],
      [-257, 71, 74],
    ]);
    shell(hand, ink, [
      [-109, 39, 53],
      [-60, 52, 62],
      [6, 39, 43],
    ]);
    shell(hand, bone, [
      [-86, 48, 60],
      [-52, 59, 66],
      [-12, 47, 51],
    ]);
    for (let i = 0; i < 4; i++) {
      if (s < 0) {
        const z = 38 - i * 25;
        cord(hand, pearl, 13, [-16, -69, z], [-12, -112, z], [27, -134, z], [62, -108, z]);
        cord(hand, bone, 11, [45, -124, z], [58, -111, z], [61, -95, z]);
        continue;
      }
      const finger = pivot(hand, 0, -82, 38 - i * 25);
      finger.rotation.x = (i - 1.5) * 0.07;
      for (let j = 0; j < 3; j++) {
        const y = -39 * j,
          x = -j * j * 3;
        shell(
          finger,
          j === 1 ? pearl : bone,
          [
            [y - 38, 11, 9, 0, x - s * 6],
            [y - 13, 16, 12, 0, x],
            [y, 14, 11, 0, x],
          ],
          0.68,
          8
        );
      }
    }
    cord(hand, pearl, 16, [-s * 26, -33, 45], [-s * 52, -65, 57], [-s * 56, -94, 34]);
    return { skirt, thigh, shin, arm, fore, hand, s };
  });
  const hair = pivot(head, 0, 108, -94);
  shell(
    hair,
    ink,
    [
      [-252, 30, 44, -91],
      [-147, 89, 108, -104],
      [-10, 96, 93, -78],
      [68, 42, 65, -61],
      [87, 22, 30, -52],
    ],
    1
  );
  const hilt = pivot(limbs[0].hand, 24, -95, 0);
  shell(
    hilt,
    ink,
    [
      [-309, 23, 24],
      [-284, 20, 20],
      [128, 22, 22],
    ],
    1
  );
  for (let i = 0; i < 16; i++) {
    const y = -282 + i * 25;
    shell(
      hilt,
      i % 2 === 0 ? red : 0x742520,
      [
        [y, 20, 20],
        [y + 12, 24, 24],
        [y + 25, 20, 20],
      ],
      1,
      10
    );
  }
  shell(
    hilt,
    ink,
    [
      [109, 35, 35],
      [126, 82, 82],
      [148, 83, 83],
      [159, 46, 46],
    ],
    0.6,
    8
  );
  shell(
    hilt,
    lamp,
    [
      [135, 85, 85],
      [141, 85, 85],
    ],
    0.6,
    8
  );
  shell(hilt, steel, [
    [158, 29, 16],
    [206, 26, 11],
  ]);
  const sword: Section[] = [],
    edge: Point[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20,
      x = u * u * 104,
      y = 191 + 1380 * u,
      w = i === 20 ? 1 : 27 - 8 * u;
    sword.push([y, w, 8 - u * 5, 0, x]);
    edge.push([x - w, y, 0]);
  }
  shell(hilt, steel, sword, 0.94, 4);
  cord(hilt, bladeLight, 5.5, ...edge);
  const tip = pivot(hilt, 104, 1571),
    guard = pivot(hilt, 0, 187);
  for (const [g, batch] of batches)
    for (const [m, geos] of batch) {
      g.add(new T.Mesh(mergeGeometries(geos)!, m));
      for (const geo of geos) geo.dispose();
    }
  return { root, body, hips, spine, head, hair, limbs, strips, hilt, guard, tip, armor, eyes, bladeLight, surface };
}
