import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crystalBladeGeo, crystalLoft, crystalShardGeo, loftMesh, taperTube } from './beast-art';

type Point = [number, number, number];
const ink = 0x21192c,
  wine = 0x653046,
  rust = 0xc36c53,
  bone = 0xffd496;
const abyss = 0x10203e,
  blue = 0x205281,
  jade = 0x25c8df,
  ice = 0xafffff;
const sides = [-1, 1];

// Bake paint, grooves and rigid details together once per joint. Only joints move at runtime.
class Sculpt {
  pieces: T.BufferGeometry[] = [];
  add(g: T.BufferGeometry, tint: number, [x, y, z]: Point = [0, 0, 0], [rx, ry, rz]: Point = [0, 0, 0]) {
    const paint = new T.Color(tint);
    const c = g.attributes.color;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, paint.r * c.getX(i), paint.g * c.getY(i), paint.b * c.getZ(i));
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    this.pieces.push(g.index ? g.toNonIndexed() : g);
  }
  solid() {
    return mergeGeometries(this.pieces);
  }
}

function shell(crystal: boolean, rows: [number, number, number, number][], n = crystal ? 10 : 16) {
  return (crystal ? crystalLoft : loftMesh)(
    rows.map(([z, y, rx, r]) => ({
      z,
      y,
      rx,
      ryTop: r,
      ryBot: r * 0.8,
      topPinch: 0.28,
      square: 0.17,
      shadeTop: 1.16,
      shadeSide: 0.9,
      shadeBot: 0.37,
    })),
    n
  );
}
function bead(x: number, y: number, z: number) {
  return shell(
    false,
    [
      [-0.84, 0, 0.53, 0.58],
      [0, 0, 1, 1],
      [0.84, 0, 0.53, 0.58],
    ],
    10
  ).scale(x, y, z);
}

// A shared, seamless height field. Jagged mineral veins and fine directional chitin fibres
// modulate colour, highlights and relief in the same UV space, including on the legs.
function cuticle(crystal: boolean) {
  const n = 256,
    pixels = new Uint8Array(n * n * 4);
  const sin = Math.sin,
    cos = Math.cos;
  let seed = 1729;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = (i * 2 * Math.PI) / n,
        v = (j * 2 * Math.PI) / n;
      const grit = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
      const stria = sin(37 * u + 5 * sin(v * 2) + 2 * sin(7 * u - v * 3) + grit);
      const fault = Math.abs(sin(4 * u + 2 * v + 0.6 * sin(7 * v + 3 * u) + 0.14 * sin(17 * v - 6 * u) + grit * 0.13));
      const tone = crystal
        ? 0.64 + 0.13 * sin(12 * u - 5 * v) + 0.1 * cos(29 * u - 12 * v) + 0.44 * Math.exp(-fault * 10)
        : 0.7 + 0.12 * sin(7 * u + 3 * cos(2 * v)) + 0.11 * stria + 0.06 * cos(25 * v + 3 * stria);
      const c = T.MathUtils.clamp(tone + grit * 0.25, 0.2, 1);
      pixels.set([c * 255, c * 255, c * 255, 255], (i + j * n) * 4);
    }
  const map = new T.DataTexture(pixels, n, n);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

// All leg links run along local +Z, with the ridge on +Y. Bands follow the cut
// of the shell and transition to exposed horn at the very end of the tarsus.
function leg(crystal: boolean, lower: boolean) {
  const s = new Sculpt(),
    dark = crystal ? abyss : ink,
    mid = crystal ? blue : wine,
    bright = crystal ? jade : rust;
  const g = shell(
    crystal,
    lower
      ? [
          [-0.04, 0, 0.046, 0.045],
          [0.03, 0.012, 0.09, 0.09],
          [0.13, 0.019, 0.078, 0.075],
          [0.19, 0.021, 0.054, 0.055],
          [0.26, 0.022, 0.056, 0.056],
          [0.58, 0.022, 0.039, 0.044],
          [0.7, 0.01, 0.028, 0.031],
          [0.78, 0.013, 0.035, 0.034],
          [0.93, 0.017, 0.016, 0.022],
          [0.99, 0, 0.002, 0.003],
        ]
      : [
          [-0.025, 0, 0.06, 0.05],
          [0.1, 0, 0.1, 0.102],
          [0.26, 0.018, 0.083, 0.09],
          [0.54, 0.024, 0.061, 0.068],
          [0.68, 0.019, 0.072, 0.08],
          [0.79, 0.011, 0.075, 0.071],
          [0.84, 0.01, 0.071, 0.069],
          [0.93, 0, 0.055, 0.055],
          [1, 0, 0.045, 0.05],
        ],
    8
  );
  const c = g.attributes.color,
    p = g.attributes.position;
  const dye = new T.Color();
  for (let i = 0; i < c.count; i++) {
    const z = p.getZ(i);
    dye.setHex(
      lower
        ? z > 0.9
          ? crystal
            ? ice
            : bone
          : z > 0.7
            ? mid
            : z < 0.15
              ? bright
              : z < 0.22
                ? mid
                : dark
        : z > 0.83
          ? dark
          : z > 0.77
            ? crystal
              ? ice
              : bone
            : z > 0.65
              ? bright
              : z > 0.3
                ? dark
                : mid
    );
    dye.multiplyScalar(c.getX(i));
    c.setXYZ(i, dye.r, dye.g, dye.b);
  }
  s.add(g, 0xffffff);
  for (let j = 0; j < (lower ? 3 : 2); j++) {
    const z = lower ? 0.08 + j * 0.16 : 0.76 - j * 0.2;
    const h = (lower ? 0.16 : 0.19) - j * 0.034;
    s.add(
      crystal
        ? crystalShardGeo(h, 0.036)
        : taperTube(
            [
              [0, 0, 0],
              [0, h * 0.64, 0.038],
              [0, h, 0.11],
            ],
            0.027,
            0.001,
            5,
            5
          ),
      j === 0 ? bright : mid,
      [0, lower ? 0.059 : 0.075, z],
      [crystal ? -1.05 : 0, 0, 0]
    );
  }
  if (!crystal)
    for (let j = 0; j < 28; j++) {
      const z = ((j * 17) % 29) / 40 + 0.08,
        a = j * 2.4,
        r = lower ? 0.075 - z * 0.055 : 0.068;
      const k = r + 0.032 + 0.034 * Math.sin(j * 13) ** 2;
      s.add(
        taperTube(
          [
            [0, 0, 0],
            [Math.sin(a) * k, Math.cos(a) * k, 0.054],
          ],
          0.008,
          0.0005,
          3,
          1
        ),
        j % 3 ? wine : rust,
        [0, 0.018, z]
      );
    }
  return s.solid();
}

function scorpionArt() {
  const body = new Sculpt(),
    seams = new Sculpt(),
    face = new Sculpt(),
    tail = new Sculpt(),
    claw = new Sculpt(),
    finger = new Sculpt();
  body.add(
    shell(true, [
      [-0.83, 0.44, 0.15, 0.12],
      [-0.53, 0.45, 0.32, 0.16],
      [-0.05, 0.45, 0.428, 0.2],
      [0.3, 0.46, 0.38, 0.18],
      [0.55, 0.4, 0.215, 0.116],
    ]),
    abyss
  );
  for (let j = 0; j < 6; j++) {
    const z = 0.26 - j * 0.18,
      w = 1 - Math.abs(j - 1) * 0.112,
      y = 0.57 - Math.max(0, j - 1) * 0.022;
    body.add(
      shell(true, [
        [-0.155, 0, 0.31, 0.038],
        [-0.09, 0.026, 0.417, 0.138],
        [0.028, 0.015, 0.42, 0.132],
        [0.09, -0.016, 0.34, 0.08],
      ]).scale(w, 1, 1),
      j % 2 ? 0x286392 : 0x3379a0,
      [0, y, z]
    );
    for (const d of sides) {
      const x = d * w;
      seams.add(
        crystalBladeGeo(
          [
            [0, 0.13, 0],
            [x * 0.21, 0.098, -0.04],
            [x * 0.39, 0.014, -0.1],
          ],
          0.022,
          0.009,
          4,
          5
        ),
        jade,
        [0, y, z + 0.063]
      );
      body.add(
        crystalShardGeo(0.34 - j * 0.024, 0.081),
        j % 2 ? blue : jade,
        [x * 0.216, y + 0.04, z],
        [-2.34, d * 0.46, 0]
      );
    }
    body.add(crystalShardGeo(0.41 - j * 0.034, 0.092), j % 2 ? jade : ice, [0, y + 0.09, z], [-2.43, 0, 0]);
  }
  for (const d of sides) {
    body.add(
      shell(true, [
        [-0.16, 0, 0.13, 0.08],
        [0, 0.028, 0.18, 0.088],
        [0.23, -0.027, 0.055, 0.027],
      ]),
      blue,
      [d * 0.152, 0.592, 0.388],
      [0, -d * 0.21, -d * 0.27]
    );
    body.add(
      crystalBladeGeo(
        [
          [d * 0.135, 0.43, 0.47],
          [d * 0.16, 0.39, 0.66],
          [d * 0.063, 0.35, 0.8],
          [d * 0.034, 0.385, 0.81],
        ],
        0.081,
        0.002
      ),
      jade
    );
    for (let j = 0; j < 3; j++)
      face.add(
        bead(0.048 - j * 0.007, 0.028, 0.04),
        ice,
        [d * (0.076 + j * 0.073), 0.531 - j * 0.009, 0.606 - j * 0.04],
        [0, d * 0.4, d * 0.26]
      );
  }
  // Each scale overlaps the soft joint of the next segment.
  tail.add(
    shell(true, [
      [-0.04, 0, 0.091, 0.09],
      [0.05, 0, 0.135, 0.115],
      [0.24, 0, 0.117, 0.118],
      [0.316, 0, 0.083, 0.078],
      [0.36, 0, 0.077, 0.08],
    ]),
    blue
  );
  tail.add(
    shell(true, [
      [0.176, 0, 0.12, 0.12],
      [0.23, 0, 0.129, 0.13],
      [0.265, 0, 0.116, 0.11],
    ]),
    jade
  );
  tail.add(crystalShardGeo(0.25, 0.059), ice, [0, 0.077, 0.206], [-1.03, 0, 0]);
  for (const d of sides) tail.add(crystalShardGeo(0.19, 0.047), jade, [d * 0.092, 0, 0.13], [0, d * 1.06, 0]);
  const bulb = shell(true, [
    [-0.05, 0, 0.086, 0.085],
    [0.071, 0.02, 0.171, 0.174],
    [0.22, 0.015, 0.159, 0.139],
    [0.325, -0.025, 0.074, 0.08],
  ]);
  const paint = new T.Color();
  for (let i = 0; i < bulb.attributes.position.count; i++) {
    const p = bulb.attributes.position;
    paint.setHex(p.getZ(i) > 0.15 ? jade : abyss);
    bulb.attributes.color.setXYZ(i, paint.r, paint.g, paint.b);
  }
  const barb = crystalBladeGeo(
    [
      [0, 0.005, 0.195],
      [0, -0.02, 0.37],
      [0, -0.12, 0.509],
      [0, -0.29, 0.565],
      [0, -0.502, 0.496],
    ],
    0.099,
    0.002,
    7,
    14
  );
  const arm = new Sculpt();
  arm.add(
    shell(true, [
      [-0.07, 0, 0.1, 0.09],
      [0.17, 0, 0.129, 0.119],
      [0.33, 0.03, 0.109, 0.111],
      [0.46, 0.013, 0.082, 0.077],
    ]),
    abyss
  );
  arm.add(
    shell(true, [
      [0.014, 0, 0.101, 0.092],
      [0.132, 0, 0.144, 0.134],
      [0.23, 0.01, 0.115, 0.112],
    ]),
    blue
  );
  arm.add(
    shell(true, [
      [0.201, 0, 0.121, 0.106],
      [0.248, 0.008, 0.129, 0.124],
      [0.277, 0.013, 0.118, 0.11],
    ]),
    jade
  );
  claw.add(
    shell(true, [
      [-0.075, 0, 0.086, 0.087],
      [0.118, 0.012, 0.164, 0.144],
      [0.26, 0.026, 0.233, 0.193],
      [0.4, 0.02, 0.187, 0.163],
      [0.536, 0.014, 0.123, 0.098],
    ]),
    blue
  );
  claw.add(
    shell(true, [
      [0, 0, 0.108, 0.055],
      [0.16, 0.063, 0.192, 0.093],
      [0.4, 0.018, 0.095, 0.036],
    ]),
    0x418dad,
    [0.018, 0.104, 0.064]
  );
  for (let j = 0; j < 3; j++)
    claw.add(
      crystalShardGeo(0.325 - j * 0.046, 0.077 - j * 0.007),
      j % 2 ? ice : jade,
      [0.147, 0.083, 0.31 - j * 0.104],
      [-2.63, 0.85, 0]
    );
  claw.add(
    crystalBladeGeo(
      [
        [0.097, 0.02, 0.364],
        [0.195, 0.007, 0.55],
        [0.21, 0, 0.724],
        [0.129, -0.008, 0.899],
        [-0.012, 0, 0.982],
      ],
      0.118,
      0.003,
      7,
      14
    ),
    jade
  );
  finger.add(
    crystalBladeGeo(
      [
        [0, 0, 0],
        [-0.078, 0, 0.18],
        [-0.038, 0, 0.347],
        [0.088, 0, 0.49],
      ],
      0.089,
      0.002,
      7,
      12
    ),
    ice
  );
  for (let j = 0; j < 4; j++) {
    claw.add(
      crystalShardGeo(0.096 - j * 0.009, 0.029),
      ice,
      [0.104 + 0.037 * Math.sin(j), 0, 0.535 + j * 0.09],
      [0, -1.32, 0]
    );
    finger.add(crystalShardGeo(0.073 - j * 0.008, 0.026), jade, [-0.034, 0, 0.096 + j * 0.081], [0, 1.31, 0]);
  }
  return {
    body: body.solid(),
    seams: seams.solid(),
    face: face.solid(),
    tail: tail.solid(),
    bulb,
    barb,
    arm: arm.solid(),
    claw: claw.solid(),
    finger: finger.solid(),
  };
}

function spiderArt() {
  const abdomen = new Sculpt(),
    sigil = new Sculpt(),
    head = new Sculpt(),
    eyes = new Sculpt(),
    palp = new Sculpt(),
    fang = new Sculpt();
  // Tapered silk sac. Sample the same surface for the crimson chevrons and guard hairs.
  function sac(a: number, t: number, offset = 0): Point {
    const r = Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.25 * t);
    return [Math.sin(a) * (0.505 * r + offset), 0.76 - 0.07 * t + Math.cos(a) * (0.47 * r + offset), -0.61 + 0.646 * t];
  }
  const sacGeo = new T.SphereGeometry(1, 56, 36);
  const pos = sacGeo.attributes.position,
    uv = sacGeo.attributes.uv;
  const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  for (let j = 0; j < pos.count; j++) {
    const a = (0.5 - uv.getX(j)) * 2 * Math.PI,
      t = -Math.cos(uv.getY(j) * Math.PI);
    pos.setXYZ(j, ...sac(a, t));
    const angle = Math.abs(a),
      rib = Math.cos(15 * t - 2.4 * angle);
    const dye = new T.Color(ink).lerp(new T.Color(0x954053), 0.24 + 0.21 * rib + 0.15 * Math.cos(a));
    if (angle < 1.65 && angle > 0.37 && rib > 0.68) dye.lerp(new T.Color(0xf1b887), (0.85 * (rib - 0.68)) / 0.32);
    dye.multiplyScalar(0.88 + 0.42 * Math.cos(a));
    color.setXYZ(j, dye.r, dye.g, dye.b);
  }
  sacGeo.setAttribute('color', color);
  sacGeo.computeVertexNormals();
  abdomen.add(sacGeo, 0xffffff);
  for (const d of sides) {
    for (let j = 0; j < 3; j++) {
      const t = 0.35 - j * 0.4;
      sigil.add(
        taperTube(
          [sac(0, t), sac(d * 0.27, t + 0.045), sac(d * 0.56, t + 0.195), sac(d * 0.84, t + 0.26)],
          0.057,
          0.002,
          6,
          12
        ),
        0xff3924
      );
      abdomen.add(
        taperTube([sac(d * 0.64, t, -0.055), sac(d * 0.74, t - 0.09, 0.07), sac(d * 0.89, t - 0.26, 0.143)], 0.085, 0.001),
        wine
      );
    }
    abdomen.add(
      taperTube(
        [
          [d * 0.065, 0.69, -1.15],
          [d * 0.094, 0.64, -1.28],
          [d * 0.06, 0.6, -1.398],
        ],
        0.069,
        0.009
      ),
      rust
    );
    for (let j = 0; j < 190; j++) {
      const a = d * (0.36 + ((j * 0.75488) % 1) * 1.85),
        t = ((j * 0.56984) % 1) * 1.62 - 0.8;
      abdomen.add(
        taperTube([sac(a, t, -0.012), sac(a + 0.055 * d, t - 0.083, 0.02 + 0.043 * Math.cos(j) ** 2)], 0.007, 0.0006, 3, 1),
        j % 4 ? wine : rust
      );
    }
    head.add(
      shell(false, [
        [-0.18, 0, 0.097, 0.087],
        [0.02, 0.033, 0.136, 0.1],
        [0.23, -0.025, 0.044, 0.026],
      ]),
      0x583242,
      [d * 0.163, 0.145, 0.075],
      [0, -0.27 * d, -0.42 * d]
    );
    head.add(
      taperTube(
        [
          [d * 0.185, 0.1, 0.046],
          [d * 0.268, 0.243, -0.074],
          [d * 0.32, 0.297, -0.254],
        ],
        0.082,
        0.001
      ),
      wine
    );
    head.add(
      taperTube(
        [
          [d * 0.04, 0.139, 0.35],
          [d * 0.167, 0.169, 0.276],
          [d * 0.285, 0.135, 0.12],
        ],
        0.029,
        0.003
      ),
      rust
    );
    for (let j = 0; j < 4; j++) {
      const x = [0.069, 0.16, 0.108, 0.218][j],
        y = [0.038, 0.057, 0.115, 0.102][j],
        z = [0.368, 0.325, 0.321, 0.241][j],
        r = [0.056, 0.038, 0.027, 0.025][j];
      head.add(bead(r * 1.37, r * 1.27, r), 0x100a18, [d * x, y, z - 0.013]);
      eyes.add(bead(r, r * 0.88, r * 0.83), j ? 0xff5319 : 0xffbc42, [d * x, y, z + 0.008], [0, d * 0.19, d * 0.39]);
    }
  }
  sigil.add(
    taperTube(
      [sac(0, -0.8), sac(0, -0.46), sac(0, -0.04), sac(0, 0.35), sac(0, 0.76)],
      0.04,
      0.003,
      8,
      24,
      (t) => 0.009 + 0.058 * Math.sin(t * Math.PI) ** 2
    ),
    0xff471e
  );
  head.add(
    shell(false, [
      [-0.42, 0.023, 0.183, 0.14],
      [-0.24, 0.024, 0.315, 0.208],
      [0.04, 0.024, 0.374, 0.242],
      [0.224, 0.035, 0.31, 0.186],
      [0.363, 0, 0.127, 0.094],
    ]),
    0x39243b
  );
  fang.add(
    shell(false, [
      [-0.042, 0, 0.09, 0.087],
      [0.08, -0.028, 0.099, 0.091],
      [0.15, -0.092, 0.073, 0.061],
    ]),
    wine
  );
  fang.add(
    taperTube(
      [
        [0, -0.067, 0.104],
        [0.038, -0.167, 0.201],
        [0.023, -0.286, 0.214],
        [-0.068, -0.386, 0.156],
      ],
      0.06,
      0.002
    ),
    bone
  );
  palp.add(
    taperTube(
      [
        [0, 0, 0],
        [0.158, 0.022, 0.121],
        [0.195, -0.047, 0.261],
        [0.168, -0.144, 0.351],
      ],
      0.071,
      0.027
    ),
    wine
  );
  palp.add(
    taperTube(
      [
        [0.173, -0.119, 0.33],
        [0.13, -0.2, 0.4],
        [0.056, -0.219, 0.407],
      ],
      0.034,
      0.001
    ),
    rust
  );
  return {
    abdomen: abdomen.solid(),
    sigil: sigil.solid(),
    head: head.solid(),
    eyes: eyes.solid(),
    fang: fang.solid(),
    palp: palp.solid(),
  };
}

function common(crystal: boolean) {
  return { upper: leg(crystal, false), lower: leg(crystal, true), texture: cuticle(crystal) };
}
let spider: (ReturnType<typeof spiderArt> & ReturnType<typeof common>) | undefined;
let scorpion: (ReturnType<typeof scorpionArt> & ReturnType<typeof common>) | undefined;
export const silkArt = () => (spider ??= { ...spiderArt(), ...common(false) });
export const prismArt = () => (scorpion ??= { ...scorpionArt(), ...common(true) });
