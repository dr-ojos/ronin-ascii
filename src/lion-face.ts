import * as T from 'three';
import { furLocks, type Sculpt } from './lycaon-art';
import { getFurTextures } from './beast-art';
import { glyphShader } from './surface-glyphs';
import { seeded } from './map';

const { sin, cos, PI } = Math;
const black = 0x090809,
  soot = 0x16131a,
  iron = 0x292732,
  ash = 0x54505a;
const grey = 0x706a68,
  bone = 0xc3ae87,
  smoke = 0x363543,
  gum = 0x3a1920;
type Point = [number, number, number, number];

// Horizontal contours run from the bridge to the temple. Sharing the centre
// vertices gives the snout a single plane between the two whisker beds.
function relief(g: Sculpt, rows: Point[][], steps: number, fuzz = 0) {
  const first = g.xyz.length / 3;
  const width = 2 * steps + 1;
  const random = seeded(first + 2601);
  const v = new T.Vector3(),
    tint = new T.Color(),
    light = new T.Color();
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    const path = new T.CatmullRomCurve3(
      row.map(([x, y, z]) => new T.Vector3(x, y, z)),
      false,
      'catmullrom',
      0.38,
    );
    for (let i = -steps; i <= steps; i++) {
      const u = Math.abs(i) / steps,
        k = u * (row.length - 1),
        a = Math.floor(k);
      path.getPoint(u, v);
      v.x *= Math.sign(i);
      tint.setHex(row[a][3]).lerp(light.setHex(row[Math.ceil(k)][3]), k - a);
      g.xyz.push(v.x, v.y, v.z);
      g.rgb.push(tint.r, tint.g, tint.b);
      g.uv.push(0.5 + i / (2 * steps), 1 - j / (rows.length - 1));
      g.flex.push(0);
      if (i === -steps || j === 0) continue;
      const b = g.xyz.length / 3 - 1;
      g.indices.push(b - width - 1, b - 1, b, b - width - 1, b, b - width);
    }
  }
  if (!fuzz) return;
  // Short guard hairs grow outwards along the cheek and down the bridge.
  // Sample the quads before appending hairs so the roots hug the relief.
  const point = (i: number) => new T.Vector3().fromArray(g.xyz, i * 3);
  const shade = (i: number) => new T.Color().fromArray(g.rgb, i * 3);
  for (let i = 0; i < fuzz; i++) {
    const a = first + Math.floor(random() * (rows.length - 1)) * width + Math.floor(random() * (width - 1));
    const u = random(),
      v = random();
    const root = point(a)
      .lerp(point(a + 1), u)
      .lerp(point(a + width).lerp(point(a + width + 1), u), v);
    const normal = point(a + width)
      .sub(point(a))
      .cross(point(a + 1).sub(point(a)))
      .normalize();
    const side = Math.sign(root.x),
      cheek = T.MathUtils.smoothstep(Math.abs(root.x), 0.047, 0.19);
    const flow = new T.Vector3(side * (0.16 + cheek), -0.8 + 0.4 * cheek, 0.34 - 1.6 * cheek);
    flow
      .addScaledVector(normal, -flow.dot(normal))
      .normalize()
      .multiplyScalar(0.009 + random() * 0.013 + 0.024 * cheek);
    const mid = root.clone().addScaledVector(flow, 0.46).addScaledVector(normal, 0.004);
    const end = root
      .clone()
      .add(flow)
      .addScaledVector(normal, 0.002 + random() * 0.004);
    const color = shade(a)
      .lerp(shade(a + width), v)
      .multiplyScalar(0.55 + random() * 0.68);
    g.hair(
      root,
      mid,
      end,
      normal,
      0.0008 + random() * 0.0019,
      color,
      color.clone().multiplyScalar(0.7 + random() * 1.4),
      0,
    );
  }
}

// Keep the dark eye sockets and mouth free of the spirit rim that outlines the mane.
export function lionFaceMaterial(jaw?: T.Group) {
  const { map, bump } = getFurTextures('wolf');
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    map,
    bumpMap: bump,
    bumpScale: 0.0025,
    specular: 0x100e0c,
    shininess: 18,
  });
  mat.onBeforeCompile = (shader) => {
    glyphShader(shader, 2, { rest: false, in3d: false, yUp: true, fine: true, luminous: false });
    // Flex only the upper lip and the whisker roots. The teeth are rigid.
    if (!jaw) return;
    shader.uniforms.uSnarl = {
      get value() {
        return T.MathUtils.smoothstep(jaw.rotation.x, 0.09, 0.44);
      },
    };
    shader.vertexShader =
      'uniform float uSnarl;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float lip = smoothstep(.16, .32, position.z) * (1. - smoothstep(-.13, -.024, position.y));
      float curl = lip * uSnarl * smoothstep(.0, .081, abs(position.x));
      transformed.y += .026 * curl;
      transformed.z -= .013 * curl;
      transformed.x += .075 * curl * position.x;
    `,
      );
  };
  mat.customProgramCacheKey = () => (jaw ? 'lion-snarl' : 'lion-face');
  return mat;
}

export function sculptLionFace(g: Sculpt) {
  const lock = furLocks(seeded(390));
  g.stroke(
    iron,
    [
      [0, 0.02, -0.193, 0.126, 0.137],
      [0, 0.013, -0.052, 0.21, 0.193],
      [0, 0.005, 0.071, 0.194, 0.153],
      [0, -0.023, 0.172, 0.137, 0.102],
      [0, -0.065, 0.245, 0.107, 0.063],
    ],
    16,
    [1, 0, 0],
    soot,
    [210, 0.044],
  );
  // Supraorbital ridge, recessed sockets, high cheekbones and flared upper lip.
  // prettier-ignore
  relief(g,[
    [[0,.227,-.023,iron],[.063,.216,-.014,ash],[.129,.192,-.038,smoke],[.177,.146,-.077,iron],[.19,.09,-.125,iron]],
    [[0,.152,.174,ash],[.06,.157,.148,smoke],[.127,.159,.104,grey],[.195,.125,.03,ash],[.209,.065,-.07,iron]],
    [[0,.086,.223,smoke],[.058,.089,.232,ash],[.126,.119,.197,ash],[.186,.108,.123,iron],[.216,.046,-.026,iron]],
    [[0,.057,.266,ash],[.059,.054,.241,soot],[.117,.083,.209,black],[.175,.094,.159,soot],[.215,.029,.046,smoke]],
    [[0,.035,.31,grey],[.063,.026,.252,iron],[.108,.046,.206,black],[.168,.061,.176,soot],[.215,.014,.073,ash]],
    [[0,.019,.356,ash],[.064,.002,.289,iron],[.113,.017,.221,soot],[.168,.032,.192,ash],[.217,-.017,.094,grey]],
    [[0,-.014,.394,iron],[.075,-.015,.338,smoke],[.113,-.019,.265,ash],[.167,-.008,.203,grey],[.213,-.057,.097,smoke]],
    [[0,-.062,.4,soot],[.084,-.053,.389,grey],[.126,-.04,.329,grey],[.158,-.043,.227,ash],[.201,-.103,.092,iron]],
    [[0,-.112,.404,grey],[.073,-.085,.402,0x918777],[.131,-.073,.354,0x897f70],[.155,-.068,.234,iron],[.172,-.128,.067,soot]],
    [[0,-.137,.393,ash],[.071,-.119,.394,grey],[.125,-.101,.35,ash],[.146,-.083,.229,soot],[.145,-.118,.073,soot]],
    [[0,-.151,.377,black],[.069,-.141,.376,black],[.114,-.12,.343,black],[.138,-.104,.228,black],[.126,-.086,.059,black]],
    [[0,-.146,.326,gum],[.063,-.133,.318,gum],[.094,-.119,.269,black],[.106,-.113,.179,black],[.104,-.081,.038,black]]
  ],28,1650);

  // The nose pad narrows to a central cleft. Its wings fold around the nostrils.
  // prettier-ignore
  relief(g,[
    [[0,-.031,.385,iron],[.041,-.033,.379,iron],[.077,-.03,.354,iron],[.093,-.036,.337,iron]],
    [[0,-.045,.425,soot],[.042,-.041,.417,iron],[.079,-.036,.394,soot],[.097,-.038,.362,iron]],
    [[0,-.063,.435,iron],[.043,-.062,.424,soot],[.078,-.058,.403,black],[.096,-.052,.365,soot]],
    [[0,-.089,.429,soot],[.039,-.082,.414,black],[.073,-.074,.396,soot],[.091,-.068,.368,iron]],
    [[0,-.113,.41,black],[.036,-.096,.404,soot],[.061,-.087,.384,iron],[.074,-.078,.362,iron]]
  ],16);
  g.stroke(
    black,
    [
      [0, -0.081, 0.432, 0.002],
      [0, -0.109, 0.414, 0.005],
      [0, -0.143, 0.396, 0.003],
    ],
    5,
  );
  // Two healed furrows cross the near brow and interrupt the cheek fur.
  g.stroke(
    0x845447,
    [
      [-0.141, 0.152, 0.131, 0.001],
      [-0.122, 0.124, 0.198, 0.006],
      [-0.113, 0.102, 0.243, 0.004],
      [-0.106, 0.075, 0.248, 0.001],
    ],
    5,
  );
  g.stroke(
    0x704943,
    [
      [-0.106, 0.026, 0.236, 0.002],
      [-0.102, 0.006, 0.251, 0.005],
      [-0.114, -0.011, 0.264, 0.003],
      [-0.114, -0.048, 0.318, 0.001],
    ],
    5,
  );
  g.stroke(
    0x69423b,
    [
      [-0.136, 0.038, 0.221, 0.001],
      [-0.131, 0.021, 0.223, 0.003],
      [-0.128, 0.002, 0.236, 0.001],
    ],
    5,
  );
  for (const x of [-1, 1]) {
    g.stroke(
      black,
      [
        [x * 0.032, -0.091, 0.417, 0.002],
        [x * 0.047, -0.073, 0.423, 0.011],
        [x * 0.067, -0.058, 0.414, 0.013],
        [x * 0.084, -0.054, 0.395, 0.009],
        [x * 0.092, -0.061, 0.377, 0.001],
      ],
      8,
      [0, 1, 0],
    );
    g.stroke(
      0x403639,
      [
        [x * 0.024, -0.085, 0.422, 0.001],
        [x * 0.046, -0.058, 0.424, 0.004],
        [x * 0.072, -0.042, 0.409, 0.005],
        [x * 0.09, -0.042, 0.385, 0.001],
      ],
      6,
      [0, 1, 0],
    );
    // Thick lowered lid and a dark tear line that runs into the muzzle.
    g.stroke(
      black,
      [
        [x * 0.048, 0.022, 0.257, 0.003],
        [x * 0.084, 0.039, 0.239, 0.024, 0.017],
        [x * 0.121, 0.056, 0.213, 0.028, 0.019],
        [x * 0.153, 0.072, 0.19, 0.019],
        [x * 0.181, 0.088, 0.154, 0.001],
      ],
      10,
      [0, 1, 0],
    );
    g.stroke(
      ash,
      [
        [x * 0.02, 0.048, 0.285, 0.004],
        [x * 0.057, 0.066, 0.259, 0.021, 0.014],
        [x * 0.111, 0.096, 0.224, 0.027, 0.024],
        [x * 0.16, 0.127, 0.163, 0.03],
        [x * 0.199, 0.139, 0.052, 0.003],
      ],
      10,
      [0, 1, 0],
      iron,
      [140, 0.029],
    );
    g.stroke(
      soot,
      [
        [x * 0.045, 0.031, 0.264, 0.003],
        [x * 0.094, 0.061, 0.24, 0.009],
        [x * 0.15, 0.092, 0.191, 0.011],
        [x * 0.175, 0.102, 0.149, 0.002],
      ],
      7,
      [0, 1, 0],
    );
    g.stroke(
      black,
      [
        [x * 0.068, 0.04, 0.249, 0.008],
        [x * 0.079, 0.018, 0.251, 0.01],
        [x * 0.096, -0.001, 0.265, 0.007],
        [x * 0.11, -0.023, 0.291, 0.001],
      ],
      7,
    );
    g.stroke(
      0x8d7963,
      [
        [x * 0.081, 0.02, 0.247, 0.001],
        [x * 0.115, 0.028, 0.231, 0.008],
        [x * 0.15, 0.049, 0.205, 0.007],
        [x * 0.183, 0.06, 0.165, 0.001],
      ],
      7,
      [0, 1, 0],
    );
    for (let i = 0; i < 3; i++) {
      const y = 0.02 - i * 0.018,
        z = 0.353 + i * 0.016;
      g.stroke(
        iron,
        [
          [x * 0.003, y, z, 0.001],
          [x * 0.038, y - 0.004, z - 0.014, 0.005],
          [x * 0.067, y - 0.018, z - 0.049, 0.007],
          [x * 0.101, y - 0.027, z - 0.075, 0.001],
        ],
        6,
        [0, 1, 0],
      );
    }
    g.stroke(
      black,
      [
        [0, -0.15, 0.383, 0.005],
        [x * 0.047, -0.143, 0.389, 0.009],
        [x * 0.101, -0.122, 0.364, 0.013],
        [x * 0.136, -0.099, 0.29, 0.012],
        [x * 0.149, -0.092, 0.19, 0.009],
        [x * 0.138, -0.12, 0.128, 0.002],
      ],
      7,
      [0, 1, 0],
    );
    // Coarse, silver guard hairs break up the brow and the cheek silhouette.
    const random = seeded(135 + x);
    const hairRoot = new T.Color(iron),
      hairTip = new T.Color(0x86796a);
    for (let i = 0; i < 155; i++) {
      const u = random(),
        v = random();
      const p = new T.Vector3(
        x * (0.045 + 0.111 * u),
        0.065 + 0.051 * u + 0.025 * v,
        0.269 - 0.038 * u - 0.044 * u * u - 0.007 * v,
      );
      g.hair(
        p,
        p.clone().add(new T.Vector3(x * 0.014, 0.015, 0.002)),
        p.clone().add(new T.Vector3(x * (0.021 + 0.018 * v), 0.023 + 0.021 * random(), -0.01 - 0.037 * u)),
        new T.Vector3(0.4 * x, 0.35, 1),
        0.0011 + random() * 0.0017,
        hairRoot,
        hairTip.clone().multiplyScalar(0.42 + 0.69 * random()),
        0,
      );
    }
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      lock(
        g,
        [x * (0.159 + 0.025 * sin(u * 3)), 0.06 - u * 0.173, 0.147 - 0.04 * u],
        [x * (0.08 + 0.025 * sin(i * 5)), -0.042 - 0.114 * u, -0.135 - 0.057 * cos(i * 2)],
        0.028 + 0.012 * sin(PI * u),
        iron,
        i % 4 ? ash : grey,
      );
    }
    // Whiskers emerge from staggered follicles, shorter near the lips.
    for (let i = 0; i < 12; i++) {
      const t = (i % 4) / 3,
        r = Math.floor(i / 4),
        px = 0.063 + t * 0.063,
        py = -0.086 + 0.017 * t - r * 0.012,
        pz = 0.407 - 0.046 * t * t - 0.003 * r;
      g.stroke(
        soot,
        [
          [x * px, py, pz - 0.005, 0.004],
          [x * px, py, pz + 0.001, 0.003],
        ],
        5,
      );
      if ((i + 1) % 3 === 0) continue;
      g.stroke(
        0x948b79,
        [
          [x * px, py, pz, 0.0016],
          [x * (px + 0.056), py - 0.008, pz + 0.006, 0.0011],
          [x * (0.194 + t * 0.047), py - 0.019 - 0.008 * r, pz - 0.026, 0.0008],
          [x * (0.226 + 0.06 * t - 0.016 * r), py - 0.047 - 0.013 * r, pz - 0.097, 0.0001],
        ],
        4,
        [0, 1, 0],
        ash,
      );
    }
  }
}

// A curved, almond-shaped slit. The iris and pupil share its surface so
// neither can float above the eyelids when seen from the side.
export function lionEyes(g: Sculpt) {
  const cols = 28,
    rows = 10;
  for (const side of [-1, 1]) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          h = 1 - (2 * j) / rows;
        const dx = 0.091 * (u - 0.41),
          dy = 0.0145 * h * Math.pow(sin(PI * u), 0.77);
        const eye = Math.hypot(dx, dy + dx * 0.48);
        const iris = T.MathUtils.smoothstep(eye, 0.005, 0.009) * (1 - T.MathUtils.smoothstep(eye, 0.014, 0.023));
        const light =
          0.36 * sin(PI * u) + 1.69 * iris + 1.85 * Math.exp(-((dx + 0.004) ** 2 + (dy - 0.006) ** 2) / 0.000008);
        const rim = 1 - 0.88 * Math.abs(h) ** 4;
        const color = rim * light * (eye < 0.005 ? 0.09 : 1);
        g.xyz.push(
          side * (0.063 + 0.091 * u),
          0.03 + 0.048 * u + dy,
          0.255 - 0.049 * u + 0.013 * sin(PI * u) - 0.004 * h * h,
        );
        g.rgb.push(color, color * (0.44 + 0.53 * iris), color * (0.32 + 0.5 * iris));
        g.uv.push(u, j / rows);
        g.flex.push(0);
        const b = g.xyz.length / 3 - 1;
        if (i && j) {
          const a = b - cols - 1;
          if (side > 0) g.indices.push(a - 1, b - 1, b, a - 1, b, a);
          else g.indices.push(a - 1, b, b - 1, a - 1, a, b);
        }
      }
    }
  }
}

export function lionJaw(g: Sculpt) {
  const lock = furLocks(seeded(88));
  g.stroke(
    iron,
    [
      [0, -0.007, -0.094, 0.091, 0.081],
      [0, -0.055, 0.025, 0.148, 0.095],
      [0, -0.101, 0.137, 0.135, 0.074],
      [0, -0.139, 0.24, 0.117, 0.058],
      [0, -0.142, 0.293, 0.087, 0.051],
      [0, -0.136, 0.323, 0.052, 0.028],
    ],
    14,
    [1, 0, 0],
    grey,
    [250, 0.033],
  );
  g.stroke(
    0x230e14,
    [
      [0, -0.034, 0.015, 0.107, 0.052],
      [0, -0.066, 0.124, 0.114, 0.046],
      [0, -0.093, 0.206, 0.095, 0.043],
      [0, -0.11, 0.302, 0.077, 0.014],
    ],
    12,
    [1, 0, 0],
    gum,
  );
  // A dark, continuous lip is seated around the roots of the lower teeth.
  g.stroke(
    soot,
    [
      [0, -0.108, 0.317, 0.043, 0.008],
      [0, -0.112, 0.309, 0.083, 0.014],
      [0, -0.103, 0.252, 0.111, 0.026],
      [0, -0.073, 0.139, 0.129, 0.032],
      [0, -0.043, 0.051, 0.115, 0.025],
    ],
    12,
  );
  g.stroke(
    gum,
    [
      [0, -0.103, 0.302, 0.065, 0.016],
      [0, -0.092, 0.265, 0.083, 0.023],
      [0, -0.088, 0.178, 0.071, 0.031],
    ],
    10,
  );
  g.stroke(
    0x51262b,
    [
      [0, -0.067, 0.081, 0.071, 0.049],
      [0, -0.056, 0.162, 0.072, 0.034],
      [0, -0.066, 0.224, 0.062, 0.021],
      [0, -0.071, 0.255, 0.035, 0.01],
    ],
    10,
  );
  for (const x of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const u = i / 9;
      lock(
        g,
        [x * (0.024 + 0.083 * u), -0.17 + 0.032 * u, 0.289 - 0.098 * u],
        [x * 0.012, -0.058 - 0.024 * cos(i * 2), -0.036 - 0.057 * u],
        0.028,
        smoke,
        i % 3 ? grey : 0x958977,
      );
    }
    g.stroke(
      bone,
      [
        [x * 0.068, -0.113, 0.27, 0.016],
        [x * 0.072, -0.075, 0.279, 0.012],
        [x * 0.07, -0.049, 0.271, 0.002],
      ],
      8,
    );
    for (let i = 0; i < 3; i++) {
      const dx = x * (0.009 + 0.017 * i),
        z = 0.297 - 0.004 * i;
      g.stroke(
        0x987252,
        [
          [dx, -0.11, z, 0.011],
          [dx, -0.09, z + 0.004, 0.008],
          [dx + x * 0.003, -0.082 - 0.003 * cos(3 * i + x), z, 0.002],
        ],
        7,
        [1, 0, 0],
        bone,
      );
    }
  }
}

export function lionTeeth(g: Sculpt) {
  g.stroke(
    0x150c13,
    [
      [0, -0.085, -0.026, 0.135, 0.089],
      [0, -0.123, 0.054, 0.142, 0.11],
      [0, -0.135, 0.109, 0.128, 0.08],
      [0, -0.119, 0.155, 0.121, 0.05],
      [0, -0.12, 0.266, 0.101, 0.022],
      [0, -0.142, 0.362, 0.079, 0.015],
    ],
    12,
  );
  for (const x of [-1, 1]) {
    g.stroke(
      0xb38864,
      [
        [x * 0.097, -0.103, 0.336, 0.026],
        [x * 0.105, -0.142, 0.35, 0.025],
        [x * 0.107, -0.176, 0.346, 0.021],
        [x * 0.107, -0.201, 0.338, 0.016],
        [x * 0.102, -0.231, 0.319, 0.009],
        [x * 0.091, -0.25, 0.296, 0.001],
      ],
      10,
      [1, 0, 0],
      0xf9e6c3,
    );
    for (let i = 0; i < 4; i++) {
      const y = -0.134 + 0.003 * i;
      g.stroke(
        0xc5aa83,
        [
          [x * (0.011 + 0.019 * i), y, 0.366 - i * 0.003, 0.012],
          [x * (0.011 + 0.019 * i), y - 0.028, 0.368 - i * 0.003, 0.009],
          [x * (0.013 + 0.019 * i), y - 0.038 - 0.005 * sin(i * 4 + x), 0.36 - i * 0.003, 0.003],
        ],
        7,
      );
    }
    for (let i = 0; i < 4; i++) {
      const z = 0.287 - 0.037 * i;
      g.stroke(
        bone,
        [
          [x * 0.105, -0.106, z, 0.016],
          [x * 0.11, -0.137, z - 0.003, 0.013],
          [x * 0.109, -0.153 - 0.007 * (i % 2), z - 0.013, 0.002],
        ],
        7,
      );
    }
  }
}
