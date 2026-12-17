import * as T from 'three';
import type { BeastLook } from './beasts';
import { joint, peltMaterial, Sculpt, skinNeck } from './lycaon-art';
import { createTail, TAIL_LENGTH } from './lycaon-tail';
import { softGlowTex } from './vfx-art';
import { lionArmour, lionHead, lionMane, lionTail, lionTuft } from './lion-art';
import { seeded } from './map';

const { sin, cos, PI } = Math;
type Point = [number, number, number];
export type PackLook = Omit<BeastLook, 'species'> & { species: BeastLook['species'] | 'lion'; guardian?: boolean };
const templates = new WeakMap<PackLook, Map<string, T.BufferGeometry>>();

// Use Lycaon's joint coordinates. Keep the leaner silhouette and warm eyes of
// the wild wolves, with one shared set of rest meshes per coat in the pack.
export function packRig(look: PackLook) {
  const lion = look.species === 'lion';
  const { alpha, coat: base, thunder, guardian } = look;
  const trim = thunder ? 0x527bad : look.trim;
  const cache = templates.get(look) ?? new Map<string, T.BufferGeometry>();
  templates.set(look, cache);
  const coat = peltMaterial();
  const dark = look.saddle ?? (alpha ? 0x465362 : 0x272d38);
  const pale = thunder ? look.trim : guardian ? 0x7794ae : alpha ? 0xe3e9ef : 0xc8bfb2;
  const light = thunder ? 0x6388ad : guardian ? 0x435d7c : alpha ? 0xc2cfdc : trim;
  const sock = thunder ? 0x324665 : guardian ? 0x243850 : alpha ? 0x929fac : 0x74777e;
  const soot = 0x181821;
  const root = new T.Group(),
    hips = joint(root, 'pelvis'),
    spine = joint(hips, 'chest');
  const neck = new T.Bone();
  neck.name = 'neck';
  const head = joint(spine, lion ? 'lion' : 'wolf'),
    jaw = joint(head, 'jaw', 0, -0.061, 0.074);
  const tail = joint(hips, 'tail', 0, 0.03, -0.15);
  const eyes = new T.MeshBasicMaterial({ color: look.eye, toneMapped: false });
  eyes.color.multiplyScalar(thunder ? 1.2 : 1.65);
  if (thunder) {
    const light = new T.SpriteMaterial({
      map: softGlowTex,
      color: 0x00eaff,
      opacity: 0.86,
      transparent: true,
      toneMapped: false,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    for (const side of [-1, 1]) {
      const glow = new T.Sprite(light);
      glow.position.set(side * 0.164, 0.058, 0.225);
      glow.scale.setScalar(0.24);
      head.add(glow);
    }
  }
  const random = seeded(alpha ? 731 : 239);

  function surface(node: T.Group, key: string, paint: (s: Sculpt) => void, material: T.Material = coat.mat) {
    let g = cache.get(key);
    if (!g) {
      const s = new Sculpt(node, material, light);
      paint(s);
      g = s.geometry();
      cache.set(key, g);
    }
    if (node !== tail) node.add(node === spine ? skinNeck(g, material, neck) : new T.Mesh(g, material));
    return g;
  }

  // Layer curved strands in fans. The dark roots overlap the undercoat,
  // and the flexible, finer tips trail the motion of the larger locks.
  function fan(s: Sculpt, start: Point, path: Point, out: Point, width: number, shade: number, tip: number) {
    const origin = new T.Vector3(...start),
      dir = new T.Vector3(...path);
    const normal = new T.Vector3(...out).normalize();
    const edge = new T.Vector3().crossVectors(dir, normal).normalize();
    const color = new T.Color(shade),
      end = new T.Color(tip);
    const length = dir.length();
    for (let j = -2; j <= 2; j++) {
      const u = j * 0.38;
      const off = width * (u + random() * 0.15);
      const a = origin.clone().addScaledVector(edge, off).addScaledVector(normal, -0.005);
      const b = origin
        .clone()
        .addScaledVector(dir, 0.48)
        .addScaledVector(edge, off * 1.27)
        .addScaledVector(normal, width * (0.32 + random() * 0.4));
      const c = origin
        .clone()
        .addScaledVector(dir, 0.85 + 0.31 * random() - 0.18 * Math.abs(u))
        .addScaledVector(edge, off * 0.69)
        .addScaledVector(normal, width * 0.39 * random());
      s.hair(
        a,
        b,
        c,
        normal,
        width * (j === 0 ? 0.55 : 0.31),
        color,
        end.clone().multiplyScalar(0.78 + random() * 0.45),
        Math.min(0.86, length * 2.9),
      );
    }
  }

  surface(spine, 'back', (s) => {
    s.stroke(
      base,
      [
        [0, -0.15, 0, 0.08, 0.095],
        [0, 0.035, 0, 0.205, 0.178],
        [0, 0.31, -0.015, 0.164, 0.146],
        [0, 0.57, -0.026, 0.225, 0.206],
        [0, 0.78, -0.036, 0.262, 0.252],
        [0, 0.96, -0.062, 0.238, 0.213],
        [0, 1.09, -0.086, 0.192, 0.18],
        [0, 1.22, -0.102, 0.115, 0.137],
      ],
      14,
      [1, 0, 0],
      base,
      [520, 0.136],
    );
    // Withers, ruff and pale throat. The alpha has a broader, longer mantle.
    for (let row = 0; row < 9; row++) {
      const y = 0.15 + row * 0.117;
      const r = [0.195, 0.17, 0.162, 0.203, 0.23, 0.257, 0.25, 0.212, 0.174][row];
      const mane = row >= 4;
      const count = mane ? (alpha ? 33 : 27) : 17;
      for (let i = 0; i < count; i++) {
        const a = ((i + random()) * PI * 2) / count,
          x = sin(a),
          z = cos(a);
        const top = z < -0.55,
          belly = z > 0.48;
        const length = (mane ? (alpha ? 0.335 : 0.239) : 0.15) * (0.72 + 0.46 * random());
        const spread = length * (mane ? 0.42 : 0.25);
        const shade = top ? dark : belly ? light : alpha && random() < 0.35 ? trim : base;
        const tip = top ? (random() > 0.62 ? base : trim) : belly ? pale : random() > 0.32 ? light : trim;
        fan(
          s,
          [x * r * 0.96, y + random() * 0.074, z * r * 0.9 - 0.072 * y * y],
          [x * spread, -length, z * spread - 0.04],
          [x, 0, z],
          mane ? 0.064 : 0.044,
          shade,
          tip,
        );
      }
    }
  });
  surface(hips, 'rump', (s) => {
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4,
        x = sin(a),
        z = cos(a);
      fan(
        s,
        [0.16 * x, 0.1 + random() * 0.044, 0.14 * z],
        [0.142 * x, -0.16 - random() * 0.1, 0.09 * z - 0.08],
        [x, 0, z],
        0.05,
        base,
        light,
      );
    }
  });
  const brush = surface(
    tail,
    'brush',
    lion
      ? lionTail
      : (s) => {
          const radius = (u: number) => (0.081 + 0.065 * sin(u * PI)) * (1 - u ** 4);
          s.stroke(
            base,
            Array.from({ length: 19 }, (_, i) => [0, 0, (-TAIL_LENGTH * i) / 18, radius(i / 18) + 0.002]),
            10,
            [1, 0, 0],
            dark,
          );
          for (let i = 0; i < 132; i++) {
            const u = (0.85 * i) / 132,
              a = i * 2.39996 + random() * 0.25,
              x = sin(a),
              y = cos(a);
            const r = radius(u) * 0.94,
              len = Math.min(1 - u, 0.17 + random() * 0.135);
            const spread = radius(u + len) * (1.43 + random() * 0.33) - r;
            fan(
              s,
              [x * r, y * r, -u * TAIL_LENGTH],
              [spread * x, spread * y, -len * TAIL_LENGTH],
              [x, y, 0],
              0.054 * (1 - u ** 4),
              y > 0.3 ? trim : base,
              u > 0.6 ? dark : y > 0.4 ? trim : light,
            );
          }
        },
  );
  tail.scale.setScalar(lion ? 1 : alpha ? 0.84 : 0.79);
  const plume = createTail(brush, coat.mat, root.id * 2.4, lion ? 1 : 0);
  tail.add(plume.mesh);

  function sculptEar(s: Sculpt, x: number) {
    s.stroke(
      trim,
      [
        [x * 0.115, 0.106, -0.025, 0.091, 0.095],
        [x * (thunder ? 0.193 : 0.166), 0.233, -0.055, 0.088, 0.067],
        [x * (thunder ? 0.31 : 0.226), 0.427, -0.113, 0.004],
      ],
      9,
      [1, 0, 0],
      dark,
    );
    s.stroke(
      dark,
      [
        [x * 0.135, 0.143, 0.048, 0.054, 0.016],
        [x * (thunder ? 0.211 : 0.176), 0.25, 0.006, 0.058, 0.018],
        [x * (thunder ? 0.285 : 0.221), 0.388, -0.072, 0.002],
      ],
      7,
    );
  }

  if (!lion) sculptWolfHead();
  function sculptWolfHead() {
    surface(head, 'face', (s) => {
      s.stroke(
        base,
        [
          [0, 0.013, -0.208, 0.12, 0.133],
          [0, 0.03, -0.062, 0.208, 0.203],
          [0, 0.025, 0.082, 0.202, 0.15],
          [0, 0.005, 0.204, 0.105, 0.092],
          [0, -0.012, 0.347, 0.086, 0.061],
          [0, -0.019, 0.446, 0.062, 0.044],
        ],
        14,
      );
      s.stroke(
        soot,
        [
          [0, -0.007, 0.415, 0.078, 0.052],
          [0, -0.012, 0.465, 0.067, 0.046],
          [0, -0.024, 0.483, 0.04, 0.031],
        ],
        9,
      );
      s.stroke(
        trim,
        [
          [0, 0.168, -0.102, 0.063, 0.044],
          [0, 0.178, 0.024, 0.048, 0.021],
          [0, 0.118, 0.171, 0.02, 0.01],
          [0, 0.065, 0.262, 0.003, 0.003],
        ],
        7,
        [1, 0, 0],
        base,
      );
      for (const side of [-1, 1]) {
        const x = side;
        if (!guardian) sculptEar(s, x);
        s.stroke(
          soot,
          [
            [x * 0.075, 0.027, 0.209, 0.008],
            [x * 0.15, 0.058, 0.171, 0.042],
            [x * 0.208, 0.095, 0.109, 0.012],
          ],
          8,
          [0, 1, 0],
        );
        s.stroke(
          base,
          [
            [x * 0.062, 0.073, 0.195, 0.015],
            [x * 0.146, 0.115, 0.138, 0.042],
            [x * 0.19, 0.147, 0.04, 0.018],
          ],
          8,
          [0, 1, 0],
          light,
        );
        s.stroke(
          pale,
          [
            [x * 0.143, -0.025, 0.085, 0.056],
            [x * 0.088, -0.047, 0.2, 0.042],
            [x * 0.049, -0.048, 0.389, 0.023],
          ],
          8,
        );
        s.stroke(
          soot,
          [
            [x * 0.14, -0.061, 0.081, 0.021],
            [x * 0.079, -0.072, 0.232, 0.021],
            [x * 0.044, -0.06, 0.39, 0.01],
          ],
          7,
        );
        s.stroke(
          0xffedd1,
          [
            [x * 0.057, -0.062, 0.324, 0.019],
            [x * 0.055, -0.097, 0.32, 0.014],
            [x * 0.051, -0.143, 0.305, 0.001],
          ],
          6,
        );
        for (let i = 0; i < 39; i++) {
          const u = random(),
            v = random();
          fan(
            s,
            [x * (0.179 + 0.019 * v), 0.135 - 0.21 * u, 0.09 - 0.185 * v],
            [x * (0.078 + 0.059 * v), -0.12 * u, -0.154 - 0.112 * v],
            [x, 0, 0.58],
            0.045,
            u > 0.55 ? light : base,
            u > 0.48 ? pale : trim,
          );
        }
      }
    });
    surface(
      head,
      'eyes',
      (s) => {
        for (const x of [-1, 1])
          s.stroke(
            0xffffff,
            [
              [x * 0.092, 0.035, 0.214, 0.004],
              [x * 0.148, 0.056, 0.209, 0.027, 0.021],
              [x * 0.184, 0.073, 0.176, 0.023],
              [x * 0.211, 0.089, 0.133, 0.002],
            ],
            7,
            [0, 1, 0],
          );
      },
      eyes,
    );
    surface(jaw, 'jaw', (s) => {
      s.stroke(
        light,
        [
          [0, -0.009, -0.06, 0.11, 0.069],
          [0, -0.031, 0.096, 0.079, 0.052],
          [0, -0.022, 0.289, 0.054, 0.038],
          [0, -0.019, 0.345, 0.04, 0.028],
        ],
        9,
      );
      s.stroke(
        0x331723,
        [
          [0, 0.017, 0.01, 0.08, 0.025],
          [0, 0.008, 0.242, 0.058, 0.024],
          [0, 0.003, 0.33, 0.03, 0.007],
        ],
        8,
      );
      for (const x of [-1, 1])
        s.stroke(
          0xf9e9d1,
          [
            [0.046 * x, 0.01, 0.196, 0.013],
            [0.044 * x, 0.054, 0.201, 0.001],
          ],
          6,
        );
    });
  }
  const limbs = [-1, 1].map((s) => {
    const thigh = joint(root, 'thigh'),
      shin = joint(root, 'shin'),
      hock = joint(root, 'hock');
    const shoulder = joint(root, 'scapula'),
      fore = joint(root, 'foreleg');
    surface(thigh, 'thigh', (g) =>
      g.stroke(
        base,
        [
          [0, 0.109, 0, 0.087],
          [0, -0.02, 0, 0.147, 0.181],
          [0, -0.191, 0.025, 0.124, 0.14],
          [0, -0.349, 0.009, 0.082],
          [0, -0.426, 0, 0.059],
        ],
        10,
        [1, 0, 0],
        base,
        [175, 0.145],
      ),
    );
    surface(shin, 'shin', (g) =>
      g.stroke(
        base,
        [
          [0, 0.054, 0, 0.041],
          [0, -0.03, 0, 0.079],
          [0, -0.148, -0.03, 0.073],
          [0, -0.312, -0.023, 0.048],
          [0, -0.376, 0, 0.038],
        ],
        9,
        [1, 0, 0],
        trim,
        [74, 0.081],
      ),
    );
    surface(hock, 'hock', (g) =>
      g.stroke(
        trim,
        [
          [0, 0.042, 0, 0.032],
          [0, 0.005, 0, 0.062],
          [0, -0.13, 0, 0.043],
          [0, -0.23, 0, 0.055],
          [0, -0.261, 0, 0.028],
        ],
        8,
        [1, 0, 0],
        sock,
        [74, 0.074],
      ),
    );
    surface(shoulder, 'shoulder', (g) => {
      g.stroke(
        base,
        [
          [0, 0.108, 0, 0.093],
          [0, -0.05, 0, 0.126, 0.167],
          [0, -0.246, 0, 0.098, 0.113],
          [0, -0.371, 0, 0.075],
          [0, -0.445, 0, 0.033],
        ],
        10,
        [1, 0, 0],
        base,
        [155, 0.143],
      );
      for (let i = 0; i < 27; i++) {
        const a = i * 2.4,
          x = sin(a),
          z = cos(a);
        fan(
          g,
          [x * 0.105, -0.155 - random() * 0.135, z * 0.101],
          [x * 0.044, -0.165, z * 0.04 - 0.054],
          [x, 0, z],
          0.031,
          base,
          light,
        );
      }
    });
    surface(fore, 'fore', (g) =>
      g.stroke(
        base,
        [
          [0, 0.063, 0, 0.044],
          [0, -0.043, 0, 0.077],
          [0, -0.143, 0.016, 0.075],
          [0, -0.312, 0.005, 0.052],
          [0, -0.419, 0, 0.058],
          [0, -0.46, 0, 0.018],
        ],
        9,
        [1, 0, 0],
        sock,
        [122, 0.092],
      ),
    );
    function paw(front: boolean) {
      const node = joint(root, front ? 'front-paw' : 'hind-paw'),
        toes = joint(node, 'toes', 0, -0.175, 0.09);
      const digits = joint(toes, 'digits', 0, 0.175, -0.09);
      surface(node, 'wrist', (g) =>
        g.stroke(
          sock,
          [
            [0, 0.045, 0, 0.031],
            [0, -0.012, 0, 0.064],
            [0, -0.126, 0.041, 0.056],
            [0, -0.196, 0.078, 0.093, 0.066],
            [0, -0.217, 0.133, 0.08, 0.041],
          ],
          9,
          [1, 0, 0],
          light,
          [65, 0.066],
        ),
      );
      surface(digits, 'pads', (g) => {
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 0.052,
            z = 0.212 - 0.027 * Math.abs(i - 1.5);
          g.stroke(
            sock,
            [
              [x * 0.57, -0.201, 0.062, 0.043],
              [x, -0.215, z - 0.045, 0.048, 0.055],
              [x, -0.226, z, 0.039, 0.044],
              [x, -0.234, z + 0.034, 0.02],
            ],
            7,
            [1, 0, 0],
            light,
            [12, 0.032],
          );
          g.stroke(
            lion ? 0xe1c9a0 : soot,
            [
              [x, -0.228, z + 0.017, 0.019],
              [x, -0.239, z + (lion ? 0.063 : 0.047), 0.014],
              [x, -0.263, z + (lion ? 0.105 : 0.078), 0.001],
            ],
            5,
          );
        }
      });
      return { node, toes, digits };
    }
    const front = paw(true),
      hind = paw(false);
    if (lion) {
      // Keep bone lengths unchanged. Fill out the forearms and the splayed pads.
      for (const limb of [thigh, shin, shoulder, fore, hock]) limb.scale.set(1.23, 1, 1.19);
      for (const paw of [front, hind]) paw.node.scale.set(1.29, 1, 1.13);
    }
    return {
      s,
      thigh,
      shin,
      hock,
      shoulder,
      fore,
      front: front.node,
      frontToes: front.toes,
      claws: front.digits,
      hind: hind.node,
      hindToes: hind.toes,
    };
  });
  // The thunder wolf carries his antlers on the skull and the alternating
  // pairs of spines on the rib cage, independent of the gaze correction.
  const storm = thunder
    ? new T.MeshStandardMaterial({
        color: 0x3bc7ff,
        vertexColors: true,
        emissive: 0x4adfff,
        emissiveIntensity: 1.2,
        metalness: 0.32,
        roughness: 0.23,
      })
    : undefined;
  if (storm) {
    surface(head, 'antlers', (g) => {
      for (const x of [-1, 1]) {
        g.stroke(
          dark,
          [
            [x * 0.083, 0.106, 0.098, 0.073],
            [x * 0.147, 0.215, 0.12, 0.055],
            [x * 0.186, 0.399, 0.058, 0.046],
            [x * 0.182, 0.504, -0.061, 0.036],
            [x * 0.158, 0.594, -0.18, 0.019],
            [x * 0.099, 0.655, -0.31, 0.001],
          ],
          11,
          [0, 0, 1],
          trim,
        );
      }
    });
    surface(
      head,
      'lightning',
      (g) => {
        g.stroke(
          0xffffff,
          [
            [0, 0.092, 0.202, 0.003],
            [0, 0.14, 0.166, 0.023],
            [0, 0.197, 0.09, 0.002],
          ],
          8,
        );
        for (const x of [-1, 1]) {
          g.stroke(0xffffff, [
            [x * 0.169, 0.321, 0.083, 0.028],
            [x * 0.28, 0.403, 0.081, 0.019],
            [x * 0.36, 0.55, 0.12, 0.001],
          ]);
          g.stroke(
            0xffffff,
            [
              [x * 0.086, 0.104, 0.178, 0.006],
              [x * 0.153, 0.176, 0.164, 0.014],
              [x * 0.124, 0.202, 0.18, 0.011],
              [x * 0.175, 0.224, 0.168, 0.012],
              [x * 0.186, 0.356, 0.128, 0.002],
            ],
            6,
          );
          g.stroke(0xffffff, [
            [x * 0.061, -0.048, 0.326, 0.022],
            [x * 0.063, -0.122, 0.321, 0.015],
            [x * 0.055, -0.185, 0.283, 0.001],
          ]);
        }
      },
      storm,
    );
    const ridge = joint(spine, 'storm-ridge');
    for (const bright of [false, true]) {
      surface(
        ridge,
        bright ? 'charged' : 'hackles',
        (g) => {
          for (let i = bright ? 0 : 1; i < 5; i += 2) {
            const y = 1.048 - i * 0.18,
              z = -0.216 + i * 0.025;
            for (const x of [-1, 1]) {
              g.stroke(
                bright ? 0x274468 : dark,
                [
                  [x * 0.09, y, z, 0.068],
                  [x * 0.151, y - 0.057, z - 0.128, 0.064],
                  [x * 0.206, y - 0.183, z - 0.208, 0.037],
                  [x * 0.244, y - 0.36, z - 0.25, 0.002],
                ],
                8,
                [1, 0, 0],
                bright ? 0xfaffff : trim,
              );
            }
          }
        },
        bright ? storm : coat.mat,
      );
    }
  }

  const ears: T.Group[] = [],
    mantle: T.Group[] = [];
  const markings = guardian ? new T.MeshBasicMaterial({ toneMapped: false }) : undefined;
  if (markings) {
    // Leave the muzzle clear. The flame shell can obscure the eyes during a bite.
    hips.userData.flame = spine.userData.flame = true;
    tail.userData.flame = !lion;
    coat.mat.userData.flame = true;
    if (lion) {
      ears.push(...lionHead(head, jaw, eyes, markings, surface));
      mantle.push(...lionMane(head, markings, surface));
      lionArmour(head, spine, limbs, markings, surface);
    } else {
      for (const x of [-1, 1]) {
        const ear = joint(head, 'ear', x * 0.115, 0.106, -0.025);
        const shell = joint(ear, 'pinna', -x * 0.115, -0.106, 0.025);
        surface(shell, 'ear' + x, (g) => sculptEar(g, x));
        surface(
          shell,
          'ear-sigil' + x,
          (g) =>
            g.stroke(
              0xffffff,
              [
                [x * 0.209, 0.21, 0.013, 0.004],
                [x * 0.22, 0.273, -0.004, 0.012],
                [x * 0.226, 0.414, -0.101, 0.001],
              ],
              5,
            ),
          markings,
        );
        ears.push(ear);
      }
      surface(
        head,
        'mask',
        (g) => {
          g.stroke(0xffffff, [
            [0, 0.073, 0.252, 0.002],
            [0, 0.158, 0.156, 0.016],
            [0, 0.217, 0.034, 0.009],
            [0, 0.23, -0.087, 0.001],
          ]);
          for (const x of [-1, 1]) {
            g.stroke(
              0xffffff,
              [
                [x * 0.075, 0.095, 0.198, 0.002],
                [x * 0.151, 0.141, 0.14, 0.012],
                [x * 0.18, 0.172, 0.062, 0.002],
              ],
              6,
            );
            g.stroke(
              0xffffff,
              [
                [x * 0.168, 0.047, 0.177, 0.006],
                [x * 0.21, 0.026, 0.108, 0.015],
                [x * 0.259, -0.011, 0.015, 0.009],
                [x * 0.315, -0.045, -0.136, 0.001],
              ],
              6,
            );
          }
        },
        markings,
      );
      const mane = joint(spine, 'mantle');
      surface(
        mane,
        'mane-runes',
        (g) => {
          for (const x of [-1, 1]) {
            g.stroke(
              0xffffff,
              [
                [x * 0.146, 1.066, -0.198, 0.004],
                [x * 0.218, 0.91, -0.261, 0.014],
                [x * 0.24, 0.738, -0.282, 0.01],
                [x * 0.255, 0.58, -0.31, 0.001],
              ],
              6,
            );
            g.stroke(
              0xffffff,
              [
                [x * 0.197, 1.036, 0.054, 0.004],
                [x * 0.29, 0.855, 0.093, 0.011],
                [x * 0.365, 0.648, 0.119, 0.001],
              ],
              6,
            );
          }
        },
        markings,
      );
    }
    for (const { s: x, fore } of limbs) {
      surface(
        fore,
        'paw-sigil' + x,
        (g) =>
          g.stroke(
            0xffffff,
            [
              [x * 0.066, -0.09, 0.061, 0.001],
              [x * 0.072, -0.16, 0.046, 0.01],
              [x * 0.05, -0.226, 0.061, 0.007],
              [x * 0.032, -0.359, 0.05, 0.001],
            ],
            6,
          ),
        markings,
      );
    }
    // Skin the ribbon to the same bones as the brush so it follows every turn.
    const stripe = surface(
      tail,
      'tail-sigil',
      lion
        ? lionTuft
        : (g) => {
            for (const x of [-1, 1]) {
              g.stroke(
                0xffffff,
                [
                  [x * 0.127, 0.08, -0.34, 0.001],
                  [x * 0.165, 0.108, -0.55, 0.013],
                  [x * 0.173, 0.102, -0.72, 0.014],
                  [x * 0.145, 0.092, -0.91, 0.011],
                  [x * 0.086, 0.048, -1.082, 0.006],
                  [0, 0, -TAIL_LENGTH, 0.001],
                ],
                6,
              );
            }
          },
      markings,
    );
    tail.add(plume.overlay(stripe, markings));
  }
  return { root, hips, spine, neck, head, jaw, plume, limbs, coat, eyes, storm, markings, ears, mantle };
}
