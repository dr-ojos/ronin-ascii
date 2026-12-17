import { guardianFinish, type Inlay } from './wezaemon-inlay';
import { thunderBlade } from './wezaemon-blade';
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

function workshop(dark?: boolean) {
  const grain = enamel();
  const inlay = dark === undefined ? undefined : guardianFinish(grain, dark);
  const surface = inlay?.map ?? grain;
  const armor = new T.MeshStandardMaterial({
    vertexColors: true,
    map: surface,
    bumpMap: surface,
    bumpScale: inlay ? 0.19 : 1.1,
    roughnessMap: inlay ? null : surface,
    roughness: 0.64,
    metalness: inlay ? 0.39 : 0.27,
  });
  if (inlay) armor.userData.titanSurface = true;
  const lamp = tagMat(new T.MeshBasicMaterial({ color: 0x89ffff, toneMapped: false }), CLS.fx);
  const bladeLight = lamp.clone();
  const pivot = (parent: T.Group, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  // Sculpt in millimetres. Bake the rigid pieces together per joint and material.
  const batches = new Map<T.Group, Map<T.Material, T.BufferGeometry[]>>();
  let tile = 0;
  function part(g: T.Group, geo: T.BufferGeometry, c: number | T.Material, die?: Inlay, mirror = false) {
    const mat = typeof c === 'number' ? armor : c;
    if (mat === armor) {
      const color = new T.Color(die ? 0xffffff : c as number),
        colors = [];
      // Offset the grain on opposing plates so battle damage is asymmetric.
      const uv = geo.attributes.uv;
      tile++;
      if (die && inlay) inlay.stamp(geo, die, mirror);
      else if (inlay) {
        inlay.hardware(geo, tile);
      } else {
        for (let i=0;i<uv.count;i++) uv.setXY(i, uv.getX(i) + ((tile * .61) % 1), uv.getY(i) + ((tile * .37) % 1));
      }
      for (let i = 0; i < geo.attributes.position.count; i++) colors.push(color.r, color.g, color.b);
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    }
    if (!batches.has(g)) batches.set(g, new Map());
    const batch = batches.get(g)!;
    if (!batch.has(mat)) batch.set(mat, []);
    batch.get(mat)!.push(geo);
  }
  function surfaceMesh(g: T.Group, c: number | T.Material, p: number[], uv: number[], idx: number[], die?: Inlay, mirror = false) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    part(g, geo, c, die, mirror);
    return geo;
  }
  // Superelliptic cross sections, with a duplicate seam so the grain wraps continuously.
  function shell(g: T.Group, c: number | T.Material, sections: Section[], power = 0.76, n = 20, die?: Inlay) {
    const p: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), power);
    for (const [j, [y, w, d, z = 0, x = 0]] of sections.entries()) {
      for (let i = 0; i <= n; i++) {
        const a = (2 * Math.PI * i) / n + (die ? Math.PI : 0),
          k = p.length / 3;
        p.push(x + w * curve(Math.sin(a)), y, z + d * curve(Math.cos(a)));
        uv.push(i / n, die ? (y-sections[0][0])/(sections[sections.length-1][0]-sections[0][0]) : y / 340);
        if (j && i) idx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    }
    const end = (sections.length - 1) * (n + 1);
    for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, end, end + i, end + i + 1);
    return surfaceMesh(g, c, p, uv, idx, die);
  }
  function cord(g: T.Group, c: number | T.Material, r: number, ...points: Point[]) {
    part(
      g,
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => new V(...a))), Math.max(2, points.length * 3), r, 6, false),
      c
    );
  }
  // Forged face with a raised central ridge and contrasting receding bevel.
  function plate(g: T.Group, c: number | T.Material, ridge: Point, outline: Point[], thick = 8, die?: Inlay, mirror = false) {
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
    if (die) {
      // Project across the whole face before packing it, including the bevel.
      const box = new T.Box3().setFromPoints(points);
      for (let i=0;i<uv.length;i+=2) {
        uv[i] = (p[(i/2)*3]-box.min.x)/(box.max.x-box.min.x);
        uv[i+1] = (p[(i/2)*3+1]-box.min.y)/(box.max.y-box.min.y);
      }
    }
    const geo = surfaceMesh(g, c, p, uv, idx, die, mirror);
    const colors = geo.attributes.color;
    if (colors && thick >= 6) {
      for (let i = n + 1; i <= 2 * n; i++) {
        const k = i % 3 === 0 ? 0.16 : 0.36;
        colors.setXYZ(i, colors.getX(i) * k, colors.getY(i) * k * 0.89, colors.getZ(i) * k * 0.77);
      }
    }
    if (die) {
      // The rolled bronze lip sits on the inset ridge, with a darker bevel behind it.
      const rim = points.map(v => v.clone().lerp(center, .097));
      part(g, new T.TubeGeometry(new T.CatmullRomCurve3(rim, true, 'catmullrom', .18), n*4, die === 'breast' ? 4.2 : 2.7, 6, true), 0xc39b64);
    } else if (thick >= 6) {
      const rim = points.map(v => new V(v.x,v.y,v.z-thick));
      part(g, new T.TubeGeometry(new T.CatmullRomCurve3(rim, true, 'catmullrom', .18), n*3, 2.3, 6, true), ink);
    }
  }
  function stud(g: T.Group, x: number, y: number, z: number, r: number) {
    for (const [i, c] of [ink, 0xc59a61, joint].entries()) {
      const a = r * [1, 0.83, 0.54][i];
      part(g, new T.CylinderGeometry(a, a, 6, 12).rotateX(Math.PI / 2).translate(x, y, z + i * 5), c);
    }
  }
  function finish() {
    for (const [g, batch] of batches)
      for (const [m, geos] of batch) {
        g.add(new T.Mesh(mergeGeometries(geos)!, m));
        for (const geo of geos) geo.dispose();
      }
  }
  return { armor, surface, lamp, bladeLight, surfaceMesh, shell, plate, cord, pivot, stud, finish };
}

// The player has an articulated ankle and a 120 mm sole-to-ankle height.
// Keep the guardian's original tapered legs and overall height unchanged.
export const bootAnkle = 485;
// Only the plate finishes vary. Hardware, inlays, silk and the sword always
// use the original palette, including the ivory in the helmet crest.
const palePlates = { outer: bone, inner: pearl, greave: steel };
const darkPlates = { outer: 0x636975, inner: 0x424853, greave: 0x495161 };
function sculptGuardian(wearable = false, plates = palePlates) {
  const kit = workshop(plates === darkPlates);
  const { armor, surface, lamp, bladeLight, shell, plate, cord, pivot, stud } = kit;
  const eyes = lamp.clone();
  const bronze = 0xba8a51;
  const nickel = plates === darkPlates ? 0x9b9488 : 0x77777a;
  const root = new T.Group();
  const body = pivot(root);
  body.scale.setScalar(.001);
  const hips = pivot(body, 0, 1110),
    spine = pivot(hips, 0, 125),
    head = wearable ? pivot(spine, 0, 618, 50) : pivot(spine, 0, 676, 34);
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
    plates.inner,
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
    plates.outer,
    [0, -111, 198],
    [
      [-48, 25, 181],
      [48, 25, 181],
      [88, -64, 172],
      [51, -233, 154],
      [0, -264, 157],
      [-51, -233, 154],
      [-88, -64, 172],
    ], 8, 'belt'
  );
  shell(spine, ink, [
    [-24, 151, 93],
    [144, 177, 115],
    [361, 268, 148],
    [451, 242, 115],
    [516, 102, 85],
    [570, 65, 65],
  ]);
  shell(spine, plates.inner, [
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
      plates.outer,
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
      ], 8, 'belly'
    );
  }
  shell(spine, plates.outer, [
    [217, 169, 132],
    [237, 221, 145],
    [343, 265, 161],
    [400, 252, 154],
    [473, 189, 127],
    [503, 117, 106],
  ]);
  plate(
    spine,
    plates.outer,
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
    ], 11, 'breast'
  );
  // The small stone is set proud of the repoussé. Its facets face the same
  // direction as the helm's crescent even while the spine twists.
  function seal(c: T.Material | number, w: number, h: number, z: number) {
    plate(spine, c, [0, 363, z+9], [[0,363+h,z-9],[w,363,z],[0,363-h,z-4],[-w,363,z]], 3);
  }
  seal(bronze,37,51,220);
  seal(ink,30,43,224);
  seal(nickel,21,32,228);
  seal(lamp,10,24,232);
  for (const s of [-1,1]) {
    // Twin swept ribs cast a fine shadow across the wings.
    cord(spine, bronze, 3.2, [s*43,374,206],[s*100,392,181],[s*145,421,147]);
  }
  // Low gorget and a flexible stack of neck lames leave the jaw clear of the breastplate.
  shell(spine, ink, [
    [450, 119, 129],
    [483, 133, 137],
    [510, 111, 103],
  ]);
  shell(spine, plates.inner, [
    [464, 110, 135],
    [486, 122, 136],
    [516, 95, 100],
    [526, 81, 87],
  ]);
  // The player's visor sits two lames lower than the guardian's kabuto.
  const neckTop = head.position.y;
  shell(spine, ink, [
    [490, 107, 104, 11],
    [549, 78, 81, 16],
    [neckTop - 39, 70, 72, 23],
    [neckTop, 62, 62, 24],
  ]);
  const lames = wearable ? 2 : 4;
  for (let i = 0; i < lames; i++) {
    const y = 519 + i * 28,
      w = 92 - i * 6;
    shell(spine, i === 0 ? steel : plates.inner, [
      [y, w - 5, w, 17],
      [y + 6, w, w + 4, 17],
      [y + 25, w - 3, w, 19],
    ]);
  }
  plate(
    spine,
    plates.outer,
    [0, wearable ? 538 : 566, 129],
    [
      [-54, neckTop - 68, 97],
      [54, neckTop - 68, 97],
      [63, 541, 101],
      [0, 512, 121],
      [-63, 541, 101],
    ]
  );
  if (!wearable) cord(spine, ink, 3, [-53, 566, 101], [0, 550, 128], [53, 566, 101]);
  if (wearable) forgeVisor(kit, head, eyes, plates);
  else forgeKabuto(kit, head, eyes, plates);
  // Articulated lamellar back and the central lightning channel, visible after the pass.
  const back = pivot(spine);
  back.rotation.y = Math.PI;
  for (let j = 0; j < 4; j++) {
    const y = 21 + j * 96,
      w = 141 + j * 20,
      z = 141 + j * 14;
    plate(
      back,
      j % 2 ? plates.inner : plates.greave,
      [0, y + 35, z + 14],
      [
        [-w, y + 6, z - 47],
        [-w + 13, y + 95, z - 39],
        [0, y + 122, z + 5],
        [w - 13, y + 95, z - 39],
        [w, y + 6, z - 47],
        [0, y - 18, z],
      ], 8, 'spine'
    );
    cord(back, ink, 8, [0, y + 5, z + 15], [0, y + 51, z + 13], [0, y + 78, z + 11]);
    cord(back, lamp, 3, [0, y + 8, z + 22], [0, y + 46, z + 21], [0, y + 69, z + 18]);
  }
  const strips: { base: T.Group; side: number; cloth: boolean }[] = [];
  const hipGuard = pivot(hips);
  hipGuard.rotation.y = Math.PI;
  const limbs = [-1, 1].map((s) => {
    const mirror = (list: Point[]): Point[] => list.map(([x, y, z]) => [s * x, y, z]);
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
      plates.inner,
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
    cord(spine, bronze, 4, [s*143,538,72], [s*189,521,97], [s*232,505,68]);
    // The dark backing of the segmented breastplate remains visible at the ribs.
    for (let i=0;i<3;i++){
      const y=36+61*i;
      cord(spine, nickel, 6,[s*(100+13*i),y,111+i*10],[s*(147+16*i),y+18,67+i*8],[s*(162+16*i),y+37,-3]);
    }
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
    shell(skirt, plates.outer, [
      [-204, 45, 119],
      [-178, 62, 140],
      [-17, 65, 126],
      [20, 50, 107],
      [37, 22, 82],
    ], .76, 20, 'skirt');
    stud(skirt, 0, -142, 139, 20);
    plate(
      hipGuard,
      plates.inner,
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
    shell(thigh, plates.outer, [
      [-446, 83, 97, -3, s * 25],
      [-342, 83, 122, 8, s * 37],
      [-166, 64, 130, 0, s * 62],
      [-71, 47, 83, 0, s * 68],
    ], .76, 20, 'thigh');
    shell(shin, ink, [
      [-206, 74, 76],
      [7, 99, 95],
      [85, 67, 63],
    ]);
    shell(shin, plates.inner, [
      [-200, 71, 75],
      [-184, 97, 99],
      [-106, 117, 107],
      [-61, 108, 112],
    ]);
    shell(shin, plates.outer, [
      [-129, 95, 108],
      [-97, 119, 119],
      [-56, 116, 119],
      [-49, 106, 109],
    ]);
    plate(
      shin,
      plates.outer,
      [0, 17, 161],
      [
        [-108, -18, 81],
        [-64, 124, 99],
        [21, 157, 97],
        [89, 101, 79],
        [114, -27, 81],
        [54, -84, 126],
        [-49, -74, 129],
      ], 9, 'knee'
    );
    shell(shin, ink, [[-188,95,99],[-169,105,106],[-155,106,107]]);
    shell(shin, bronze, [[-182,101,104],[-176,104,107],[-170,106,107]]);
    for (const x of [-1,1]) stud(shin, x*69, 12, 112, 8);
    const end = wearable ? -bootAnkle : -582;
    const shift = wearable ? 0 : 27;
    const wrap = (v: number) => Math.sign(v) * Math.abs(v) ** .76;
    shell(shin, plates.greave, [
      [end - 23, 29, 43, shift + 1],
      [end + 4, 40, 51, shift - 2],
      [-215, 68, 72],
      [-172, 82, 80],
    ]);
    const helix: Point[] = [];
    for (let i = 0; i <= 96; i++) {
      const u = i / 96,
        a = u * Math.PI * (wearable ? 8 : 10),
        r = 40 + 31 * u;
      if (wearable) {
        helix.push([(r + 2) * wrap(Math.cos(a)), end + (-190 - end) * u, (52 + 23 * u) * wrap(Math.sin(a))]);
      } else {
        helix.push([r * Math.cos(a), -582 + 392 * u, 27 * (1 - u) + (r + 9) * Math.sin(a)]);
      }
    }
    cord(shin, nickel, 4, ...helix);
    // A raised central splint protects the spiral binding and tapers into the boot.
    const low = end + 54;
    plate(shin, ink, [0,-286,91], [[-38,-189,82],[38,-189,82],[18,low,65+shift],[0,low-28,64+shift],[-18,low,65+shift]], 4);
    plate(shin, plates.inner, [0,-281,97], [[-31,-186,86],[31,-186,86],[12,low,68+shift],[0,low-18,68+shift],[-12,low,68+shift]], 3);
    cord(shin, bronze, 3, [0,-203,87],[0,-281,98],[0,low-4,69+shift]);
    const arm = pivot(spine, s * 285, 438),
      fore = pivot(arm, 0, -315),
      hand = pivot(fore, 0, -292);
    shell(arm, ink, [
      [-339, 54, 60],
      [-180, 77, 81],
      [-89, 95, 99],
      [46, 83, 84],
    ]);
    shell(arm, plates.inner, [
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
      plates.outer,
      [
        [-92, 102, 111],
        [-56, 127, 130],
        [32, 121, 120],
        [86, 84, 87],
        [98, 30, 45],
      ],
      0.94, 28, 'shoulder'
    );
    // Stack the shoulder flange above the silk binding; it rotates with the arm.
    shell(arm, nickel, [[-103,100,113],[-95,120,121],[-79,119,125],[-73,117,122]], .94, 28);
    shell(arm, bronze, [[-98,117,121],[-93,122,124],[-87,122,126]], .94, 28);
    shell(arm, bronze, [[-206,85,85],[-198,94,94],[-193,93,93]]);
    for (const a of [-.62,.62]) stud(arm,Math.sin(a)*118,-58,Math.cos(a)*130,8);
    if (s === 1) {
      const pad = pivot(arm, 103, 10);
      pad.rotation.z = 0.14;
      shell(pad, plates.inner, [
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
    shell(fore, plates.outer, [
      [-273, 71, 74],
      [-248, 65, 69],
      [-101, 86, 92],
      [-46, 75, 81],
      [-9, 58, 58],
    ]);
    plate(
      fore,
      plates.inner,
      [s * 26, -124, 109],
      mirror([
        [-32, -57, 76],
        [8, 8, 63],
        [65, -55, 57],
        [71, -113, 68],
        [45, -262, 68],
        [-6, -259, 75],
      ]), 8, 'bracer', s < 0
    );
    shell(fore, plates.inner, [
      [-293, 61, 64],
      [-281, 82, 84],
      [-257, 71, 74],
    ]);
    shell(fore, bronze, [[-289,73,75],[-281,84,86],[-275,82,85]]);
    shell(fore, nickel, [[-270,76,78],[-264,77,79],[-257,74,77]]);
    shell(hand, ink, [
      [-109, 39, 53],
      [-60, 52, 62],
      [6, 39, 43],
    ]);
    shell(hand, plates.outer, [
      [-86, 48, 60],
      [-52, 59, 66],
      [-12, 47, 51],
    ]);
    for (let i = 0; i < 4; i++) {
      if (s < 0) {
        const z = 38 - i * 25;
        cord(hand, plates.inner, 13, [-16, -69, z], [-12, -112, z], [27, -134, z], [62, -108, z]);
        cord(hand, plates.outer, 11, [45, -124, z], [58, -111, z], [61, -95, z]);
        continue;
      }
      const finger = pivot(hand, 0, -82, 38 - i * 25);
      finger.rotation.x = (i - 1.5) * 0.07;
      for (let j = 0; j < 3; j++) {
        const y = -39 * j,
          x = -j * j * 3;
        shell(
          finger,
          j === 1 ? plates.inner : plates.outer,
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
    cord(hand, plates.inner, 16, [-s * 26, -33, 45], [-s * 52, -65, 57], [-s * 56, -94, 34]);
    return { skirt, thigh, shin, arm, fore, hand, s };
  });
  const hair = pivot(head, 0, 108, -94);
  shell(
    hair,
    ink,
    wearable ? [
      [-163, 8, 18, -164],
      [-131, 48, 58, -124],
      [-68, 85, 83, -78],
      [10, 85, 79, -36],
      [47, 44, 45, -12],
    ] : [
      [-252, 30, 44, -91],
      [-147, 89, 108, -104],
      [-10, 96, 93, -78],
      [68, 42, 65, -61],
      [87, 22, 30, -52],
    ],
    1
  );
  return { kit, rig: { root, body, hips, spine, head, hair, limbs, strips, armor, eyes, bladeLight, surface } };
}

function forgeBoot(kit: ReturnType<typeof workshop>, shin: T.Group, side: number, plates: typeof palePlates) {
  const { pivot, shell, cord } = kit;
  const boot = pivot(shin, 0, -bootAnkle);
  boot.name = side < 0 ? 'wetzermon-boot-right' : 'wetzermon-boot-left';
  // A rounded heel and a bevelled toe follow the ankle roll. Longitudinal
  // sections run from heel to toe, with their fourth coordinate measured down.
  const last = (color: number, sections: Section[], power = .64) =>
    shell(boot, color, sections, power, 16).rotateX(Math.PI / 2);
  last(ink, [
    [-84, 42, 8, 100], [-64, 61, 15, 105], [9, 65, 15, 105],
    [65, 60, 10, 99], [122, 72, 16, 104], [190, 75, 16, 104],
    [232, 55, 13, 95], [244, 34, 6, 88],
  ], .46);
  last(joint, [
    [-72, 29, 29, 49], [-48, 52, 55, 39], [8, 56, 59, 37],
    [68, 58, 44, 53], [135, 66, 30, 67], [211, 62, 23, 69], [237, 32, 16, 68],
  ]);
  // Heel cup and silver binding continue the spiral of the greave.
  shell(boot, plates.greave, [[-100, 57, 64, -19], [-88, 66, 70, -18], [-49, 65, 65, -18], [-14, 57, 55, -23]]);
  cord(boot, pearl, 4, [-64,-55,-36], [-43,-60,-74], [0,-64,-86], [43,-60,-74], [64,-55,-36]);
  shell(boot, ink, [[-24, 64, 70], [2, 65, 68], [42, 53, 58]]);
  shell(boot, plates.inner, [[-21, 65, 71], [-12, 70, 76], [19, 65, 70], [28, 55, 59]]);
  shell(boot, plates.greave, [[-14, 70, 76], [7, 68, 74], [20, 65, 70]]);
  shell(boot, ink, [[-6, 28, 28], [2, 28, 28], [6, 21, 21]]).rotateZ(-side * Math.PI / 2).translate(side * 68, 0, 0);
  shell(boot, plates.inner, [[5, 19, 19], [9, 16, 16]]).rotateZ(-side * Math.PI / 2).translate(side * 68, 0, 0);
  // Three overlapping lames narrow into a raised toe cap.
  for (let i = 0; i < 3; i++) {
    const z = 35 + i * 36, y = 34 + i * 10, w = 65 + i * 3;
    last(ink, [[z, w, 91-y, y], [z+46, w+2, 83-y, y+12]]);
    last(i === 0 ? plates.inner : plates.greave, [
      [z, w-3, 93-y, y], [z+7, w+1, 96-y, y], [z+34, w+4, 89-y, y+7], [z+40, w, 82-y, y+10],
    ]);
    cord(boot, pearl, 3, [-w, -y-4, z+31], [-w*.77, 75-2*y, z+31], [0, 82-2*y, z+31], [w*.77, 75-2*y, z+31], [w,-y-4,z+31]);
  }
  last(plates.inner, [[148, 69, 40, 56], [160, 76, 43, 55], [204, 78, 37, 60], [235, 60, 30, 61], [247, 33, 19, 65]]);
  cord(boot, bone, 3, [0, -12, 158], [0, -19, 190], [0, -31, 231], [0, -48, 247]);
  return boot;
}

// A folded strip has two faces meeting at a raised ridge. Close it on the
// inside so the thin tips and overlapping lames also read from behind.
type Fold = [Point, Point, Point];
function forgeVisor(kit: ReturnType<typeof workshop>, head: T.Group, eyes: T.Material, plates: typeof palePlates) {
  const { shell, plate, surfaceMesh } = kit;
  const obsidian = 0x1a1a21,
    graphite = 0x34343b;
  const { outer, inner } = plates;
  const shade = plates === darkPlates ? 0x30303b : 0x96979f;
  const edge = plates === darkPlates ? 0x9b9fab : bone;
  const glow = tagMat(
    new T.MeshBasicMaterial({
      color: 0x33efff,
      blending: T.AdditiveBlending,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      toneMapped: false,
    }),
    CLS.fx
  );
  // Tall, uninterrupted lacquer crown with a narrow central keel.
  shell(
    head,
    obsidian,
    [
      [-68, 93, 94, -5],
      [-18, 115, 121, -3],
      [55, 126, 140, -2],
      [114, 112, 130, -5],
      [163, 87, 109, -7],
      [200, 53, 76, -9],
      [224, 19, 36, -12],
      [228, 5, 19, -13],
    ],
    0.86,
    24
  );
  shell(head, ink, [
    [-117, 38, 46, 81],
    [-94, 64, 67, 62],
    [-36, 91, 96, 45],
    [13, 104, 117, 28],
    [58, 108, 110, 24],
  ]);
  // Recessed jaw, showing through the cut-out between the cheek guards.
  plate(
    head,
    inner,
    [0, -75, 163],
    [
      [-39, -30, 143],
      [39, -30, 143],
      [33, -89, 143],
      [16, -108, 146],
      [-16, -108, 146],
      [-33, -89, 143],
    ]
  );
  plate(
    head,
    outer,
    [0, -101, 164],
    [
      [-20, -87, 157],
      [0, -95, 163],
      [20, -87, 157],
      [22, -109, 153],
      [0, -115, 152],
      [-22, -109, 153],
    ],
    5
  );
  for (const s of [-1, 1]) {
    const mirror = ([x, y, z]: Point) => new V(x * s, y, z);
    function fold(colors: [number, number], inset: Point, rows: Fold[], lip = 0) {
      const back = mirror(inset);
      const rings = rows.map((row) => {
        const [a, b, c] = row.map(mirror);
        return [a, b, c, c.clone().add(back), a.clone().add(back)];
      });
      const [a, b] = rings[0];
      const reverse = b.clone().sub(a).cross(rings[1][0].clone().sub(a)).dot(back) > 0;
      const pos: number[] = [],
        uv: number[] = [],
        idx: number[] = [],
        rgb: number[] = [];
      // Split vertices at the folds for a sharp edge, with continuous enamel across it.
      function facet(color: number, points: T.Vector3[]) {
        const offset = pos.length / 3;
        const tint = new T.Color(color);
        if (color !== graphite) tint.multiply(new T.Color(1.2, 1.36, 1.5));
        for (const p of reverse ? points.reverse() : points) {
          pos.push(p.x, p.y, p.z);
          uv.push((p.x - s * p.z) / 235, p.y / 235);
          rgb.push(tint.r, tint.g, tint.b);
        }
        for (let j = 2; j < points.length; j++) idx.push(offset, offset + j - 1, offset + j);
      }
      for (let i = 1; i < rings.length; i++) {
        const prev = rings[i - 1],
          next = rings[i];
        for (let j = 0; j < 5; j++) {
          const k = (j + 1) % 5;
          if (j === 0 && lip) {
            const lo = prev[0].clone().lerp(prev[1], lip);
            const hi = next[0].clone().lerp(next[1], lip);
            facet(graphite, [prev[0], lo, hi, next[0]]);
            facet(colors[0], [lo, prev[1], next[1], hi]);
          } else facet(colors[j] ?? graphite, [prev[j], prev[k], next[k], next[j]]);
        }
      }
      facet(graphite, [...rings[0]].reverse());
      facet(graphite, rings[rings.length - 1]);
      const geo = surfaceMesh(head, 0xffffff, pos, uv, idx);
      geo.attributes.color.array.set(rgb);
    }
    const face = (color: number | T.Material, ridge: Point, outline: Point[], depth = 5) =>
      plate(
        head,
        color,
        mirror(ridge).toArray(),
        outline.map((q) => mirror(q).toArray()),
        depth
      );
    // The brow is the root of the crescent, swept outwards and then nearly vertical.
    fold(
      [inner, edge],
      [0, 0, -15],
      [
        [[18, 11, 158], [13, 47, 165], [22, 83, 150]],
        [[55, 30, 143], [52, 53, 155], [57, 88, 135]],
        [[103, 54, 101], [112, 78, 118], [103, 113, 101]],
        [[135, 98, 71], [142, 125, 81], [126, 144, 73]],
        [[161, 187, 45], [159, 199, 51], [148, 203, 47]],
        [[174, 266, 33], [173, 268, 34], [172, 267, 33]],
      ]
    );
    // Twin ivory blades set into the dome and short rear-facing spurs.
    fold(
      [inner, edge],
      [0, 0, -7],
      [
        [[27, 62, 141], [41, 63, 144], [53, 61, 133]],
        [[36, 96, 131], [44, 98, 135], [51, 94, 125]],
        [[32, 128, 121], [44, 135, 122], [53, 137, 110]],
        [[53, 151, 103], [58, 158, 101], [59, 159, 100]],
      ]
    );
    fold(
      [shade, inner],
      [-3, -9, -9],
      [
        [[100, 96, 13], [114, 121, 22], [111, 131, 0]],
        [[141, 123, -20], [149, 141, -10], [146, 144, -25]],
        [[186, 146, -52], [188, 148, -51], [185, 149, -55]],
      ]
    );
    // Three flared, overlapping temple plates. The lower leaves step back
    // away from the face, exposing the hinge in profile.
    for (let i = 0; i < 3; i++) {
      const y = -34 * i,
        x = 7 * i,
        z = -14 * i;
      fold(
        [outer, inner],
        [-9, -3, -6],
        [
          [[94 + x, 3 + y, 119 + z], [92 + x, 27 + y, 118 + z], [88 + x, 48 + y, 120 + z]],
          [[119 + x, 9 + y, 106 + z], [115 + x, 32 + y, 109 + z], [107 + x, 53 + y, 105 + z]],
          [[149 + x, 24 + y, 62 + z], [146 + x, 48 + y, 61 + z], [130 + x, 69 + y, 60 + z]],
          [[157 + x, 45 + y, 6 + z], [146 + x, 66 + y, 4 + z], [129 + x, 91 + y, 2 + z]],
          [[140 + x, 67 + y, -53 + z], [130 + x, 81 + y, -52 + z], [119 + x, 96 + y, -40 + z]],
        ],
        0.13
      );
    }
    face(
      graphite,
      [47, 11, 157],
      [
        [0, -10, 160],
        [18, 36, 151],
        [97, 61, 103],
        [79, -25, 118],
        [43, -40, 145],
      ]
    );
    face(
      eyes,
      [44, 13, 162],
      [
        [11, -1, 163],
        [26, 13, 162],
        [85, 43, 128],
        [63, 14, 148],
        [34, -4, 160],
      ],
      2
    );
    // Taper the light along the eye slit, with the brightest point just above the cheek.
    const light = [s * 43, 13, 166],
      intensity = [1, 1, 1],
      triangles: number[] = [];
    const segments = 16;
    for (let i = 0; i < segments; i++) {
      const a = (s * i * 2 * Math.PI) / segments,
        u = 46 * Math.cos(a),
        v = 26 * Math.sin(a);
      light.push(s * (43 + u), 13 + 0.52 * u + v, 166 - 0.34 * u - 0.006 * u * u);
      intensity.push(0, 0, 0);
      triangles.push(0, i + 1, ((i + 1) % segments) + 1);
    }
    const halo = surfaceMesh(head, glow, light, new Array((segments + 1) * 2).fill(0), triangles);
    halo.setAttribute('color', new T.Float32BufferAttribute(intensity, 3));
    face(
      graphite,
      [8, 30, 162],
      [
        [3, 4, 158],
        [5, 52, 146],
        [12, 49, 150],
        [13, 13, 155],
      ],
      2
    );
    // Bridge and angular cheekbone split around the darker mouth panel.
    fold(
      [outer, inner],
      [0, 0, -11],
      [
        [[0, -59, 170], [0, -31, 179], [0, -11, 169]],
        [[21, -53, 162], [25, -27, 171], [27, -5, 162]],
        [[44, -43, 151], [48, -30, 154], [45, -9, 150]],
        [[65, -57, 133], [68, -39, 141], [66, -27, 136]],
      ]
    );
    fold(
      [outer, inner],
      [0, 0, -9],
      [
        [[33, -40, 158], [50, -34, 160], [69, -54, 142]],
        [[31, -68, 154], [50, -71, 156], [61, -73, 135]],
        [[35, -119, 143], [45, -120, 147], [54, -116, 132]],
      ]
    );
    fold(
      [outer, inner],
      [-8, 0, -8],
      [
        [[56, -80, 138], [60, -60, 147], [57, -38, 148]],
        [[83, -62, 113], [89, -40, 120], [79, -12, 122]],
        [[98, -39, 74], [105, -18, 84], [89, 21, 96]],
      ]
    );
  }
}

export function wetzermonArmorRig(dark = false) {
  const plates = dark ? darkPlates : palePlates;
  const { kit, rig } = sculptGuardian(true, plates);
  const limbs = rig.limbs.map(limb => ({ ...limb, boot: forgeBoot(kit, limb.shin, limb.s, plates) }));
  kit.finish();
  return { ...rig, limbs };
}

export function wezaemonRig(dark = false) {
  const { kit, rig } = sculptGuardian(false, dark ? darkPlates : palePlates);
  const hilt = kit.pivot(rig.limbs[0].hand, 24, -95, 0);
  const blade = forgeSword(kit, hilt);
  kit.finish();
  return { ...rig, hilt, blade };
}

function forgeKabuto(kit: ReturnType<typeof workshop>, head: T.Group, eyes: T.Material, plates: typeof palePlates) {
  const { plate, shell, cord, stud, lamp } = kit;
  // Compact kabuto. The lacquered bowl fits inside the former crest silhouette.
  const brass = 0xd4a464,
    lacquer = 0x212638;
  shell(
    head,
    ink,
    [
      [-74, 53, 58, 16],
      [-10, 104, 103],
      [95, 117, 119, -8],
      [141, 94, 114, -14],
    ],
    1
  );
  const bowl: Section[] = [
    [78, 133, 144, -13],
    [104, 134, 143, -13],
    [153, 113, 123, -14],
    [185, 74, 85, -15],
    [199, 24, 30, -17],
  ];
  shell(head, lacquer, bowl, 1, 32);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    cord(head, i % 4 ? 0x515563 : brass, 2.6, ...bowl.map(([y, w, d, z]) => [w * Math.sin(a), y, z! + d * Math.cos(a)] as Point));
  }
  shell(
    head,
    brass,
    [
      [195, 34, 39, -17],
      [201, 31, 36, -17],
      [207, 13, 17, -17],
    ],
    1
  );
  shell(
    head,
    ink,
    [
      [81, 130, 142, -11],
      [87, 142, 160, -3],
      [102, 135, 146, -10],
      [115, 129, 139, -11],
    ],
    1,
    32
  );
  shell(
    head,
    brass,
    [
      [85, 142, 162, -3],
      [89, 142, 162, -3],
    ],
    1,
    32
  );
  // Curved nape lames taper toward the face, leaving the throat clear.
  for (let j = 0; j < 4; j++) {
    const w = 149 - j * 5,
      y = -34 + 31 * j;
    shell(
      head,
      ink,
      [
        [y - 7, w, 105, -41],
        [y + 5, w + 2, 110, -44],
        [y + 36, w - 9, 99, -43],
      ],
      0.9
    );
    shell(
      head,
      j === 0 ? brass : steel,
      [
        [y - 3, w + 1, 108, -42],
        [y + 1, w + 3, 109, -42],
      ],
      0.9
    );
    for (let k = 0; k < 10; k++) {
      const a = 1.23 + k * 0.42;
      cord(head, red, 3.4, [Math.sin(a) * w, y + 4, Math.cos(a) * 111 - 44], [Math.sin(a) * (w - 6), y + 25, Math.cos(a) * 105 - 43]);
    }
  }
  plate(
    head,
    brass,
    [0, 131, 185],
    [
      [0, 184, 141],
      [33, 132, 156],
      [0, 80, 177],
      [-33, 132, 156],
    ]
  );
  plate(
    head,
    ink,
    [0, 129, 190],
    [
      [0, 167, 156],
      [22, 130, 172],
      [0, 94, 183],
      [-22, 130, 172],
    ],
    3
  );
  plate(
    head,
    lamp,
    [0, 130, 194],
    [
      [0, 151, 175],
      [10, 129, 188],
      [0, 109, 189],
      [-10, 129, 188],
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
    plates.outer,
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
    plates.inner,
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
  for (const s of [-1, 1]) {
    const mirror = (list: Point[]): Point[] => list.map(([x, y, z]) => [s * x, y, z]);
    const face = (c: number | T.Material, x: number, y: number, z: number, q: Point[], d = 6) =>
      plate(head, c, [s * x, y, z], mirror(q), d);
    face(plates.inner, 59, 4, 146, [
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
    face(ink, 76, 98, 165, [
      [0, 77, 178],
      [45, 113, 157],
      [124, 115, 78],
      [136, 84, 74],
      [78, 82, 145],
      [19, 65, 172],
    ]);
    cord(
      head,
      brass,
      3,
      ...mirror([
        [13, 71, 176],
        [65, 88, 162],
        [129, 91, 86],
      ])
    );
    // Swept crescent and turned-back ear plates.
    face(
      brass,
      77,
      145,
      157,
      [
        [11, 103, 168],
        [32, 138, 168],
        [84, 158, 142],
        [141, 224, 91],
        [126, 153, 111],
        [77, 115, 150],
        [20, 99, 170],
      ],
      4
    );
    face(
      bone,
      91,
      153,
      152,
      [
        [38, 126, 170],
        [83, 157, 145],
        [138, 217, 98],
        [112, 159, 138],
        [73, 133, 163],
      ],
      2
    );
    face(lacquer, 125, 60, 108, [
      [83, 81, 106],
      [132, 100, 69],
      [157, 64, 54],
      [131, 23, 77],
      [96, 25, 92],
    ]);
    cord(
      head,
      brass,
      3,
      ...mirror([
        [94, 33, 97],
        [131, 27, 84],
        [153, 63, 64],
        [132, 96, 79],
      ])
    );
    stud(head, s * 124, 62, 102, 11);
    cord(head, brass, 2.4, [s*5,22,166],[s*31,7,157],[s*48,1,143]);
    cord(head, brass, 2.1, [s*8,-47,156],[s*23,-42,150],[s*37,-26,145]);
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
  }
}

let armorPickup: T.Group | undefined;
export function wetzermonArmorPickup() {
  if (!armorPickup) {
    const { root, limbs } = wetzermonArmorRig();
    for (const { arm, s, fore } of limbs) {
      arm.rotation.z = s * .13;
      fore.rotation.x = -.35;
    }
    armorPickup = root;
  }
  return armorPickup.clone();
}

// Shared geometry recipe, separate materials from the boss's flash and dissolution.
function forgeSword(kit: ReturnType<typeof workshop>, hilt: T.Group) {
  const { shell, plate, cord, pivot, bladeLight } = kit;
  const gold = 0xc69658;
  // Lacquer, crossed vermilion silk and small patches of exposed ray skin.
  shell(
    hilt,
    ink,
    [
      [-346, 27, 24],
      [-306, 24, 22],
      [110, 24, 22],
      [128, 34, 30],
    ],
    1
  );
  for (const side of [-1, 1]) {
    const wrap: Point[] = [];
    for (let j = 0; j <= 140; j++) {
      const a = (side * j * Math.PI) / 10;
      wrap.push([24 * Math.sin(a), -298 + j * 2.9, 22 * Math.cos(a)]);
    }
    cord(hilt, side === 1 ? 0xb0362b : 0x842321, 6.7, ...wrap);
    for (let j = 0; j < 7; j++) {
      const y = -270 + j * 58;
      cord(hilt, gold, 3.7, [0, y - 6, side * 23], [0, y + 6, side * 23]);
    }
  }
  for (const y of [-327, 84]) {
    shell(
      hilt,
      gold,
      [
        [y, 32, 30],
        [y + 5, 35, 33],
        [y + 10, 34, 32],
        [y + 23, 32, 30],
        [y + 29, 35, 33],
      ],
      0.7,
      12
    );
    shell(
      hilt,
      ink,
      [
        [y + 7, 36, 34],
        [y + 22, 36, 34],
      ],
      0.7,
      12
    );
  }
  shell(
    hilt,
    steel,
    [
      [-367, 10, 9],
      [-349, 33, 29],
      [-329, 32, 29],
    ],
    0.72,
    8
  );
  shell(
    hilt,
    bladeLight,
    [
      [-339, 34, 31],
      [-333, 34, 31],
    ],
    0.72,
    8
  );
  shell(
    hilt,
    ink,
    [
      [108, 50, 36],
      [121, 86, 60],
      [152, 86, 60],
      [177, 60, 35],
      [226, 55, 22],
    ],
    0.57,
    8
  );
  shell(
    hilt,
    gold,
    [
      [166, 66, 42],
      [181, 65, 37],
      [189, 60, 32],
    ],
    0.66,
    8
  );
  // Two flared ivory horns echo the mask. The socket is visible from either face.
  for (const side of [-1, 1]) {
    const wing = pivot(hilt);
    wing.rotation.y = side === 1 ? 0 : Math.PI;
    shell(
      wing,
      ink,
      [
        [83, 6, 8, 0, 122],
        [119, 47, 42, 0, 93],
        [147, 38, 41, 0, 77],
        [195, 4, 9, 0, 91],
      ],
      0.66,
      10
    );
    for (const f of [-1, 1]) {
      const face = pivot(wing);
      face.scale.z = f;
      plate(
        face,
        bone,
        [91, 129, 56],
        [
          [44, 115, 46],
          [85, 105, 45],
          [128, 73, 19],
          [134, 121, 35],
          [97, 151, 48],
          [92, 195, 17],
          [67, 161, 45],
        ]
      );
      cord(face, gold, 4, [51, 118, 48], [91, 109, 54], [124, 85, 24]);
      cord(face, bladeLight, 4.6, [45, 131, 59], [76, 138, 57], [94, 165, 41]);
    }
    const jewel = pivot(hilt);
    jewel.rotation.y = side === 1 ? 0 : Math.PI;
    plate(
      jewel,
      gold,
      [0, 144, 80],
      [
        [0, 91, 46],
        [46, 135, 62],
        [0, 210, 36],
        [-46, 135, 62],
      ]
    );
    plate(
      jewel,
      ink,
      [0, 142, 87],
      [
        [0, 103, 63],
        [34, 137, 70],
        [0, 198, 48],
        [-34, 137, 70],
      ],
      4
    );
    plate(
      jewel,
      bladeLight,
      [0, 144, 93],
      [
        [0, 115, 76],
        [18, 139, 81],
        [0, 179, 70],
        [-18, 139, 81],
      ],
      2
    );
  }
  return thunderBlade(hilt);
}

function relicModel() {
  const kit = workshop();
  const model = new T.Group(), hilt = kit.pivot(model);
  model.name = 'katana-wetzermon';
  // Local +Y along the boss blade becomes the avatar's +Z, with curvature in +Y.
  hilt.quaternion.set(.5, .5, .5, .5);
  hilt.scale.setScalar(.0008);
  const blade = forgeSword(kit, hilt);
  kit.finish();
  return { model, blade };
}

const relics: Partial<Record<'thunder' | 'eclipse', ReturnType<typeof relicModel>>> = {};
export function wetzermonSword(dark = false) {
  const { model, blade } = relics[dark ? 'eclipse' : 'thunder'] ??= relicModel();
  const copy = model.clone();
  if (dark) copy.name = 'katana-wetzermon-oscuro';
  copy.getObjectByName('wezaemon-katana')!.onBeforeRender = () => blade.update(performance.now() * .001, .48, false, dark);
  return copy;
}
