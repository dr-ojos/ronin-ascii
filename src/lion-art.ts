import * as T from 'three';
import { furLocks, joint, type Sculpt } from './lycaon-art';
import { TAIL_LENGTH } from './lycaon-tail';
import { forgedMetalPBR } from './class-armor';
import { lionFaceMaterial, lionEyes, lionJaw, lionTeeth, sculptLionFace } from './lion-face';
import { seeded } from './map';

const { sin, cos, PI } = Math;
const ink = 0x080f20,
  coal = 0x152237,
  slate = 0x283e5a,
  silver = 0x738daa;
type Surface = (node: T.Group, key: string, paint: (s: Sculpt) => void, material?: T.Material) => T.BufferGeometry;

// The narrow cord and the fan of hair at its tip share a continuous bind pose.
export function lionTail(g: Sculpt) {
  const lock = furLocks(seeded(379));
  g.stroke(
    slate,
    Array.from({ length: 25 }, (_, i) => [
      0,
      0,
      (-i * TAIL_LENGTH) / 24,
      0.032 + 0.021 * (1 - i / 24) ** 3 + 0.025 * Math.exp(-((i - 21) ** 2) / 4),
    ]),
    9,
    [1, 0, 0],
    coal,
    [126, 0.044],
  );
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      x = sin(a),
      y = cos(a);
    lock(
      g,
      [0.028 * x, 0.028 * y, -0.948 - 0.042 * sin(a * 3)],
      [0.052 * x, 0.052 * y + 0.027, -0.235 - 0.051 * cos(i * 5)],
      0.034,
      coal,
      i % 4 ? slate : silver,
    );
  }
}

export function lionTuft(g: Sculpt) {
  for (const x of [-1, 1]) {
    g.stroke(
      0xffffff,
      [
        [x * 0.029, 0.01, -0.934, 0.001],
        [x * 0.057, 0.021, -1.054, 0.012],
        [x * 0.069, 0.035, -1.15, 0.008],
        [x * 0.05, 0.048, -1.24, 0.001],
      ],
      6,
    );
  }
}

export function lionHead(head: T.Group, jaw: T.Group, eyes: T.MeshBasicMaterial, glow: T.Material, surface: Surface) {
  // Rounded ears, a heavy brow and split whisker pads on a short, wide muzzle.
  const ears: T.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = joint(head, 'ear', side * 0.148, 0.149, -0.023);
    ears.push(ear);
    surface(ear, 'lion-ear', (g) => {
      g.stroke(
        slate,
        [
          [0, -0.032, 0, 0.064, 0.044],
          [0, 0.054, -0.006, 0.082, 0.052],
          [0, 0.106, -0.007, 0.062, 0.039],
          [0, 0.135, -0.01, 0.025, 0.014],
          [0, 0.14, -0.01, 0.001],
        ],
        10,
        [1, 0, 0],
        silver,
        [80, 0.033],
      );
      g.stroke(
        ink,
        [
          [0, 0.025, 0.035, 0.041, 0.013],
          [0, 0.069, 0.037, 0.06, 0.012],
          [0, 0.113, 0.019, 0.029, 0.007],
        ],
        9,
      );
    });
    surface(
      ear,
      'ear-trim' + side,
      (g) =>
        g.stroke(
          0xffffff,
          [
            [side * 0.06, 0.036, 0.029, 0.003],
            [side * 0.056, 0.091, 0.024, 0.008],
            [0, 0.129, 0.009, 0.001],
          ],
          6,
        ),
      glow,
    );
  }
  eyes.vertexColors = true;
  const pelt = lionFaceMaterial();
  surface(head, 'lion-face', sculptLionFace, lionFaceMaterial(jaw));
  surface(head, 'eyes', lionEyes, eyes);
  surface(jaw, 'lion-jaw', lionJaw, pelt);
  surface(head, 'fangs', lionTeeth, pelt);
  return ears;
}

// Stagger the mantle from a short facial ruff to long, trailing shoulder locks.
// Each layer and its glowing filaments share a pivot, with more lag at the back.
export function lionMane(head: T.Group, glow: T.Material, surface: Surface) {
  const layers = [];
  for (let row = 0; row < 3; row++) {
    const layer = joint(head, 'mane-' + row, 0, -0.035, -0.105 - row * 0.147);
    layers.push(layer);
    const n = 26 + row * 4;
    function comb(g: Sculpt, luminous: boolean) {
      const random = seeded(401 + row),
        lock = furLocks(seeded(811 + row));
      for (let i = 0; i < n; i++) {
        const a = ((i + row * 0.47 + random() * 0.16) * 2 * PI) / n,
          x = sin(a),
          y = cos(a);
        const top = Math.max(0, y),
          bib = Math.max(0, -y);
        const r = 0.17 + row * 0.048;
        const length = (0.193 + 0.042 * row) * (0.7 + 0.44 * random());
        const dx = x * length,
          dy = y * length * (0.94 - 0.04 * bib) - 0.056 - 0.07 * bib;
        const dz = -(0.177 + 0.068 * row + 0.08 * top) * (0.8 + 0.3 * random());
        const start: [number, number, number] = [x * r, y * r, 0.035 * cos(i * 13)];
        if (luminous) {
          if ((i + row) % 5 !== 0) continue;
          g.stroke(
            0xffffff,
            [
              [x * r, y * r, start[2], 0.001],
              [x * (r + 0.071) + dx * 0.39, y * (r + 0.077) + dy * 0.39, start[2] + dz * 0.34, 0.009],
              [x * (r + 0.063) + dx * 0.69, y * (r + 0.065) + dy * 0.69, start[2] + dz * 0.65, 0.007],
              [x * r + dx, y * r + dy, start[2] + dz, 0.001],
            ],
            5,
          );
        } else {
          lock(g, start, [dx, dy, dz], 0.086 + 0.012 * row, i % 3 ? coal : ink, i % 4 ? 0x4c5363 : 0xa17e57);
          lock(
            g,
            [x * (r + 0.045), y * (r + 0.048), start[2] + 0.042],
            [dx * 0.72, dy * 0.81, dz * 0.72],
            0.048,
            slate,
            i % 5 ? 0x596074 : 0xb5966b,
          );
        }
      }
    }
    surface(layer, 'mantle-' + row, (g) => {
      g.stroke(
        coal,
        [
          [0, 0, 0.071, 0.173 + row * 0.029, 0.209 + row * 0.035],
          [0, -0.039, -0.057, 0.258 + row * 0.045, 0.27 + row * 0.054],
          [0, -0.077, -0.234, 0.221 + row * 0.04, 0.256 + row * 0.047],
        ],
        12,
      );
      comb(g, false);
    });
    surface(layer, 'mane-light-' + row, (g) => comb(g, true), glow);
  }
  return layers;
}

// A blackened iron diadem with chased gold edges. Rigid pieces ride their
// own bones, clear of the swaying locks and the opening jaw.
export function lionArmour(
  head: T.Group,
  spine: T.Group,
  limbs: { s: number; fore: T.Group; hock: T.Group }[],
  glow: T.Material,
  surface: Surface,
) {
  const { normal, rough } = forgedMetalPBR();
  const metal = new T.MeshPhongMaterial({
    vertexColors: true,
    normalMap: normal,
    normalScale: new T.Vector2(0.94, 0.94),
    specularMap: rough,
    specular: 0xffdd9d,
    shininess: 42,
  });
  const iron = 0x15151e,
    brass = 0x683d29,
    gold = 0xb68243,
    glint = 0xffde91;
  surface(
    head,
    'diadem',
    (g) => {
      // Pointed brow plate with fluted ridges and an open central setting.
      g.stroke(
        iron,
        [
          [0, 0.067, 0.237, 0.003],
          [0, 0.134, 0.195, 0.077, 0.026],
          [0, 0.184, 0.144, 0.097, 0.035],
          [0, 0.242, 0.053, 0.078, 0.026],
          [0, 0.289, -0.053, 0.046, 0.025],
          [0, 0.37, -0.143, 0.001],
        ],
        6,
        [1, 0, 0],
        brass,
      );
      g.stroke(
        gold,
        [
          [0, 0.216, 0.142, 0.014],
          [0, 0.268, 0.064, 0.027],
          [0, 0.319, -0.031, 0.017],
          [0, 0.377, -0.143, 0.001],
        ],
        5,
        [1, 0, 0],
        glint,
      );
      for (const x of [-1, 1]) {
        g.stroke(
          brass,
          [
            [x * 0.019, 0.093, 0.209, 0.015],
            [x * 0.102, 0.139, 0.169, 0.036, 0.026],
            [x * 0.17, 0.174, 0.062, 0.023],
            [x * 0.223, 0.212, -0.067, 0.012],
            [x * 0.283, 0.236, -0.179, 0.001],
          ],
          6,
          [0, 1, 0],
          gold,
        );
        g.stroke(
          gold,
          [
            [0, 0.065, 0.244, 0.002],
            [x * 0.052, 0.145, 0.211, 0.011],
            [x * 0.062, 0.189, 0.167, 0.009],
            [x * 0.028, 0.229, 0.119, 0.012],
            [0, 0.252, 0.079, 0.003],
          ],
          6,
          [1, 0, 0],
          glint,
        );
        g.stroke(
          brass,
          [
            [x * 0.055, 0.17, 0.161, 0.011],
            [x * 0.098, 0.224, 0.059, 0.023],
            [x * 0.095, 0.284, -0.017, 0.014],
            [x * 0.079, 0.323, -0.092, 0.001],
          ],
          5,
          [1, 0, 0],
          glint,
        );
        g.stroke(
          iron,
          [
            [x * 0.167, 0.126, 0.135, 0.011],
            [x * 0.212, 0.091, 0.077, 0.046, 0.023],
            [x * 0.219, 0.024, 0.089, 0.037, 0.022],
            [x * 0.231, -0.049, 0.053, 0.024],
            [x * 0.266, -0.137, -0.009, 0.002],
          ],
          6,
          [0, 0, 1],
          brass,
        );
        g.stroke(
          gold,
          [
            [x * 0.185, 0.122, 0.147, 0.001],
            [x * 0.209, 0.072, 0.123, 0.008],
            [x * 0.217, 0.017, 0.122, 0.011],
            [x * 0.237, -0.051, 0.081, 0.007],
            [x * 0.269, -0.14, -0.012, 0.001],
          ],
          5,
          [0, 0, 1],
          glint,
        );
        // Stepped relief around the central setting and a cut edge at the temple.
        g.stroke(
          iron,
          [
            [x * 0.056, 0.11, 0.203, 0.001],
            [x * 0.088, 0.135, 0.198, 0.009],
            [x * 0.131, 0.16, 0.147, 0.007],
            [x * 0.194, 0.19, 0.039, 0.001],
          ],
          6,
          [0, 1, 0],
        );
        g.stroke(
          gold,
          [
            [x * 0.075, 0.125, 0.201, 0.001],
            [x * 0.1, 0.153, 0.186, 0.006],
            [x * 0.134, 0.168, 0.137, 0.003],
            [x * 0.17, 0.179, 0.081, 0.001],
          ],
          6,
          [0, 1, 0],
        );
        g.stroke(
          brass,
          [
            [x * 0.009, 0.126, 0.213, 0.001],
            [x * 0.039, 0.173, 0.197, 0.005],
            [x * 0.02, 0.213, 0.148, 0.005],
            [0, 0.237, 0.117, 0.001],
          ],
          6,
        );
        for (let i = 0; i < 4; i++) {
          const u = i / 3;
          g.stroke(
            gold,
            [
              [x * (0.054 - 0.023 * u), 0.15 + 0.073 * u, 0.208 - 0.078 * u, 0.007],
              [x * (0.054 - 0.023 * u), 0.15 + 0.073 * u, 0.219 - 0.078 * u, 0.004],
            ],
            6,
            [1, 0, 0],
            glint,
          );
        }
        // Nested blades overlap the mantle on either side of the face.
        for (let i = 0; i < 3; i++) {
          const y = 0.052 - i * 0.107,
            r = 0.239 + i * 0.015,
            z = 0.036 - i * 0.024;
          g.stroke(
            iron,
            [
              [x * (r - 0.023), y + 0.06, z, 0.021],
              [x * r, y, z, 0.068, 0.048],
              [x * (r + 0.063), y - 0.067, z - 0.025, 0.07, 0.055],
              [x * (r + 0.142), y - 0.115, z - 0.14, 0.039, 0.027],
              [x * (r + 0.171), y - 0.15, z - 0.255, 0.001],
            ],
            6,
            [0, 1, 0],
            0x4f3840,
          );
          g.stroke(
            0x270e18,
            [
              [x * (r + 0.016), y + 0.014, z + 0.043, 0.001],
              [x * (r + 0.072), y - 0.049, z + 0.034, 0.018],
              [x * (r + 0.165), y - 0.094, z - 0.138, 0.001],
            ],
            5,
            [0, 1, 0],
          );
          g.stroke(
            gold,
            [
              [x * (r + 0.033), y + 0.004, z + 0.062, 0.003],
              [x * (r + 0.052), y - 0.013, z + 0.061, 0.008],
              [x * (r + 0.075), y - 0.054, z + 0.052, 0.001],
            ],
            5,
          );
          g.stroke(
            brass,
            [
              [x * r, y + 0.048, z + 0.029, 0.006],
              [x * (r + 0.054), y - 0.012, z + 0.029, 0.014],
              [x * (r + 0.142), y - 0.081, z - 0.117, 0.009],
              [x * (r + 0.171), y - 0.151, z - 0.255, 0.001],
            ],
            6,
            [0, 1, 0],
            glint,
          );
          g.stroke(
            gold,
            [
              [x * r, y + 0.014, z + 0.052, 0.002],
              [x * (r + 0.058), y - 0.064, z + 0.039, 0.012],
              [x * (r + 0.154), y - 0.117, z - 0.121, 0.007],
              [x * (r + 0.171), y - 0.151, z - 0.255, 0.001],
            ],
            5,
          );
        }
      }
    },
    metal,
  );
  surface(
    head,
    'diadem-stone',
    (g) => {
      g.stroke(
        0xffffff,
        [
          [0, 0.12, 0.222, 0.001],
          [0, 0.165, 0.207, 0.023, 0.014],
          [0, 0.215, 0.148, 0.001],
        ],
        5,
      );
      for (const x of [-1, 1])
        g.stroke(
          0xffffff,
          [
            [x * 0.237, 0.101, 0.083, 0.001],
            [x * 0.243, 0.075, 0.079, 0.014],
            [x * 0.246, 0.038, 0.089, 0.002],
          ],
          5,
        );
    },
    glow,
  );
  // The player usually sees the guardian from behind. Run a short articulated
  // ridge over the saddle, leaving the long mantle and hips free to swing.
  const saddle = joint(spine, 'lion-saddle');
  surface(
    saddle,
    'saddle',
    (g) => {
      for (let i = 0; i < 4; i++) {
        const y = 0.245 + i * 0.121,
          z = -0.188 - i * i * 0.009;
        g.stroke(
          iron,
          [
            [0, y - 0.152, z - 0.037, 0.001],
            [0, y - 0.046, z - 0.029, 0.11, 0.033],
            [0, y + 0.046, z, 0.13, 0.048],
            [0, y + 0.119, z + 0.035, 0.066, 0.047],
          ],
          6,
          [1, 0, 0],
          brass,
        );
        for (const x of [-1, 1]) {
          g.stroke(
            brass,
            [
              [0, y - 0.156, z - 0.038, 0.002],
              [x * 0.104, y - 0.049, z - 0.043, 0.014],
              [x * 0.147, y + 0.079, z + 0.008, 0.007],
            ],
            5,
            [0, 0, 1],
            glint,
          );
          g.stroke(
            iron,
            [
              [x * 0.093, y + 0.08, z + 0.026, 0.045],
              [x * 0.172, y + 0.033, z + 0.053, 0.064],
              [x * 0.226, y - 0.054, z + 0.081, 0.036],
              [x * 0.248, y - 0.182, z + 0.123, 0.001],
            ],
            6,
            [0, 1, 0],
            brass,
          );
          g.stroke(
            gold,
            [
              [x * 0.119, y + 0.046, z - 0.003, 0.002],
              [x * 0.189, y + 0.009, z - 0.004, 0.011],
              [x * 0.238, y - 0.078, z + 0.056, 0.007],
              [x * 0.248, y - 0.182, z + 0.123, 0.001],
            ],
            5,
          );
        }
        g.stroke(
          brass,
          [
            [0, y + 0.053, z - 0.026, 0.034],
            [0, y - 0.028, z - 0.081, 0.032],
            [0, y - 0.131, z - 0.112, 0.001],
          ],
          6,
          [1, 0, 0],
          glint,
        );
      }
    },
    metal,
  );
  surface(
    saddle,
    'saddle-inlay',
    (g) => {
      for (const x of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const y = 0.245 + i * 0.121,
            z = -0.188 - i * i * 0.009;
          g.stroke(
            0xffffff,
            [
              [x * 0.016, y - 0.113, z - 0.061, 0.001],
              [x * 0.067, y - 0.058, z - 0.064, 0.01],
              [x * 0.093, y + 0.011, z - 0.036, 0.001],
            ],
            5,
          );
        }
    },
    glow,
  );
  for (const { s, fore, hock } of limbs) {
    surface(
      fore,
      'greave',
      (g) => {
        g.stroke(
          iron,
          [
            [0, -0.146, 0.012, 0.081],
            [0, -0.164, 0.013, 0.093],
            [0, -0.284, 0.005, 0.071],
            [0, -0.362, 0, 0.074],
            [0, -0.381, 0, 0.06],
          ],
          10,
          [1, 0, 0],
          0x514348,
        );
        for (const [y, r, z] of [
          [-0.16, 0.095, 0.013],
          [-0.188, 0.09, 0.012],
          [-0.334, 0.076, 0.002],
          [-0.365, 0.077, 0],
        ]) {
          g.stroke(
            brass,
            [
              [0, y + 0.01, z, r - 0.007],
              [0, y, z, r],
              [0, y - 0.009, z, r - 0.003],
            ],
            10,
            [1, 0, 0],
            gold,
          );
        }
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4,
            x = sin(a),
            z = cos(a);
          g.stroke(
            gold,
            [
              [x * 0.09, -0.19, z * 0.09 + 0.012, 0.004],
              [x * 0.086, -0.238, z * 0.086 + 0.009, 0.009],
              [x * 0.074, -0.33, z * 0.074 + 0.002, 0.002],
            ],
            5,
            [1, 0, 0],
            brass,
          );
        }
      },
      metal,
    );
    surface(
      fore,
      'greave-inlay' + s,
      (g) =>
        g.stroke(
          0xffffff,
          [
            [s * 0.088, -0.184, 0.013, 0.001],
            [s * 0.094, -0.224, 0.011, 0.014],
            [s * 0.077, -0.31, 0.003, 0.001],
          ],
          5,
        ),
      glow,
    );
    surface(
      hock,
      'anklet',
      (g) => {
        for (const y of [-0.061, -0.093]) {
          g.stroke(
            brass,
            [
              [0, y + 0.013, 0, 0.062],
              [0, y, 0, 0.067],
              [0, y - 0.012, 0, 0.061],
            ],
            10,
            [1, 0, 0],
            gold,
          );
        }
      },
      metal,
    );
  }
}
