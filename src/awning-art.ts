// Cloth is cut from one dye atlas so the settlement baker can still batch every
// merchant, curtain and repair together. Atlas coordinates start at the top left.
import * as THREE from 'three';
import { M, CLS, tagMat } from './materials';
import { surfaceMaterial } from './surfaces';
import { seeded } from './map';
import { MT, box, type Obj } from './structures';

const linen = tagMat(surfaceMaterial(M(0xb4996c, {
  roughness: 1, metalness: 0, side: THREE.DoubleSide
}), 'cloth'), CLS.building);
new THREE.TextureLoader().load('./textures/toldos.webp', map => {
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  linen.map = map;
  linen.color.set(0xffffff);
  linen.needsUpdate = true;
});

type Cut = [left: number, top: number, width: number, height: number];
type Drape = (u: number, v: number) => [number, number, number];

// The first four rows contain 512 x 380 roofs and matching 68 px skirts.
// The last row has four 512 x 256 sets of shop curtains, three panels each.
function panel(g: Obj, nx: number, ny: number, [x, y, w, h]: Cut, drape: Drape) {
  const geometry = new THREE.PlaneGeometry(1, 1, nx, ny);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i);
    position.setXYZ(i, ...drape(u, v));
    uv.setXY(i, (x + w * u) / 2048, 1 - (y + h * v) / 2048);
  }
  geometry.computeVertexNormals();
  g.add(new THREE.Mesh(geometry, linen));
}

const sin = Math.sin, pi = Math.PI;
const tabs = [5, 4, 3, 5, 6, 4, 3, 5];

export function marketCanvas(g: Obj, dye: number, tension: number) {
  const random = seeded(721 + dye), count = tabs[dye % 8];
  const x = dye % 4 * 512, y = Math.floor(dye / 4) * 448;
  const phase = random() * pi * 2;
  // Taut over the two rails, slack between them. The crossbars pin both ends.
  panel(g, 32, 8, [x + 5, y + 5, 502, 370], (u, v) => {
    const a = (u - .5) * 3.28, b = (v - .5) * 3.1;
    const span = Math.max(0, 1 - (a / 1.31) ** 2);
    const folds = .024 * sin(10 * pi * u + phase + .7 * v) + .011 * sin(22 * pi * u - 2 * v);
    const sag = (.045 + tension * .055) * span * sin(pi * v);
    const hem = Math.max(0, Math.abs(a) - 1.35) * (.28 + .12 * sin(13 * v + phase));
    return [a, 2.76 - b * Math.tan(.18) - sag + (folds - hem) * sin(pi * v), b - .1];
  });
  box(g, 3.26, .075, .08, MT.wood, 0, 2.95, -1.60);

  // Cut each hanging piece separately. Keep each printed flower centred even
  // when adjacent pieces have different lengths and rolled corners.
  for (let j = 0; j < count; j++) {
    const length = .32 + .105 * random(), curl = random() - .5;
    const torn = random() < .52 ? .16 : .038, notch = .25 + random() * .5;
    panel(g, 12, 3, [x + 512 * j / count + 2, y + 384, 512 / count - 4, 59], (u, v) => {
      const a = (j + .5) / count - .5, edge = (2 * u - 1) ** 2;
      const scallop = dye % 3 === 0 ? .10 * edge : dye % 3 === 1 ? .05 * Math.abs(2 * u - 1) : 0;
      const wear = torn * Math.max(0, 1 - Math.abs(u - notch) * 9) + .025 * sin(29 * u + j);
      return [a * 3.24 + (u - .5) * (3.24 / count - .012 - v * .022),
        2.475 - length * v + v ** 3 * (scallop + wear + curl * .1 * (u - .5)),
        1.466 + .038 * v * sin(9 * u + j) + .06 * v * v * (edge + curl)];
    });
  }
  panel(g, 16, 3, [x + 6, y + 278, 500, 98], (u, v) => [
    (u - .5) * 2.53, .84 - .64 * v + .027 * v * sin(11 * u + phase),
    .874 + .018 * sin(24 * u + phase) * v
  ]);
}

export function shopCurtain(g: Obj, x: number, y: number, z: number, motif: number, seed: number) {
  const random = seeded(seed);
  box(g, 2.12, .07, .07, MT.woodL, x, y, z);
  for (let j = 0; j < 3; j++) {
    const length = .89 + random() * .14, twist = random() - .5, phase = random() * pi;
    panel(g, 9, 3, [512 * (motif + j / 3) + 3, 1798, 512 / 3 - 6, 244], (u, v) => [
      x + (j - 1) * (.61 + .026 * v) + (u - .5) * .59 + .042 * twist * v,
      y - v * length + v * v * (.027 * sin(7 * u + phase) + .035 * twist * u),
      z + .038 * sin(12 * u + phase + v) * (.45 + v) + .085 * v * v
    ]);
  }
}

// A shallow sunshade under selected eaves. Each shop uses the dye family of
// its own sign. Brackets stop above the doorway and leave the porch clear.
export function porchShade(g: Obj, x: number, front: number, motif: number, seed: number, village: boolean) {
  const random = seeded(seed + 873);
  if (random() < .42) return;
  const dye = (village ? [10, 8, 12, 9] : [0, 6, 3, 2])[motif];
  const left = dye % 4 * 512, top = Math.floor(dye / 4) * 448;
  const width = 2.32 + random() * .54, depth = .75 + random() * .35;
  const y = village ? 2.69 : 2.91, z = front + 1.09;
  const fall = .19 + .07 * random();
  for (const s of [-1, 1]) {
    box(g, .08, .19, .09, MT.wood, x + s * (width / 2 - .12), y - .10, z - .02);
    const support = box(g, .066, .062, Math.hypot(depth, fall), MT.woodL,
      x + s * (width / 2 - .12), y - fall / 2 - .106, z + depth / 2);
    support.rotation.x = Math.atan2(fall, depth);
  }
  box(g, width, .078, .06, MT.wood, x, y - fall - .084, z + depth - .042);
  panel(g, 18, 4, [left + 5, top + 196, 502, 180], (u, v) => [
    x + width * (u - .5), y - v * fall - .065 * sin(pi * u) * sin(pi * v) + .014 * sin(33 * u + seed) * sin(pi * v),
    z + depth * v
  ]);
  panel(g, 24, 2, [left + 5, top + 384, 502, 59], (u, v) => [
    x + width * (u - .5), y - fall - v * (.168 + .032 * sin(2 * pi * tabs[dye % 8] * u - pi / 2)),
    z + depth + .008 + .028 * v * sin(29 * u + seed)
  ]);
}
