import * as T from 'three';
import { getFurTextures } from './beast-art';
import { seeded } from './map';
import { markCombatFx } from './materials';
import { anamorphicFlareTex, softGlowTex } from './vfx-art';
import { createTail, TAIL_LENGTH } from './lycaon-tail';
import { glyphShader } from './surface-glyphs';

const { sin, cos, PI } = Math;
const V = T.Vector3;
type XYZ = [number, number, number];
type Ring = [...XYZ, number, number?];
const night = 0x1a1927,
  slate = 0x39394c,
  silver = 0x929db4,
  black = 0x0c0b15;
const wine = 0x822039,
  horn = 0x46192c,
  ivory = 0xffead1,
  brass = 0xc68755;

export function joint(parent: T.Group, name: string, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// One indexed surface per material and moving joint. The major axis of each
// cross-section follows the previous one through bends in horns and knuckles.
export class Sculpt {
  xyz: number[] = [];
  rgb: number[] = [];
  uv: number[] = [];
  indices: number[] = [];
  flex: number[] = [];
  tuft = false;
  constructor(
    readonly parent: T.Group,
    readonly mat: T.Material,
    readonly guardTip?: number,
  ) {}

  stroke(color: number, rings: Ring[], sides = 9, axis: XYZ = [1, 0, 0], tip = color, fur?: [number, number]) {
    const first = this.xyz.length;
    const points = rings.map(([x, y, z]) => new V(x, y, z));
    const width = new V(...axis),
      depth = new V(),
      tangent = new V(),
      p = new V();
    const base = new T.Color(color),
      end = new T.Color(tip),
      tint = new T.Color();
    for (let i = 0; i < rings.length; i++) {
      const t = i / (rings.length - 1),
        w = rings[i][3],
        h = rings[i][4] ?? w;
      tangent.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]).normalize();
      depth.crossVectors(tangent, width);
      if (depth.lengthSq() < 0.0001) depth.crossVectors(tangent, new V(0, 1, 0));
      depth.normalize();
      width.crossVectors(depth, tangent).normalize();
      tint.lerpColors(base, end, t * t);
      const start = this.xyz.length / 3;
      for (let j = 0; j < sides; j++) {
        const angle = (j * 2 * PI) / sides;
        p.copy(points[i])
          .addScaledVector(width, cos(angle) * w)
          .addScaledVector(depth, sin(angle) * h);
        this.xyz.push(p.x, p.y, p.z);
        this.uv.push(j / sides, t);
        this.flex.push(this.tuft ? t * t : 0);
        this.rgb.push(tint.r, tint.g, tint.b);
        const a = start + j,
          b = start + ((j + 1) % sides);
        if (i) this.indices.push(a - sides, b - sides, a, a, b - sides, b);
        if (j > 0 && j < sides - 1) {
          if (!i) this.indices.push(start, b, a);
          if (i === rings.length - 1) this.indices.push(start, a, b);
        }
      }
    }
    if (fur) this.cover(first, points, sides, color, ...fur);
  }

  // A curved, tapered guard hair. Wind only displaces the free end.
  hair(root: T.Vector3, mid: T.Vector3, tip: T.Vector3, normal: T.Vector3, w: number,
    base: T.Color, end: T.Color, flex: number) {
    const i = this.xyz.length / 3;
    const edge = new V().subVectors(tip, root).cross(normal).normalize().multiplyScalar(w);
    this.xyz.push(root.x-edge.x, root.y-edge.y, root.z-edge.z, root.x+edge.x, root.y+edge.y, root.z+edge.z);
    edge.multiplyScalar(.59);
    this.xyz.push(mid.x-edge.x, mid.y-edge.y, mid.z-edge.z, mid.x+edge.x, mid.y+edge.y, mid.z+edge.z, tip.x, tip.y, tip.z);
    this.uv.push(.42, 0, .58, 0, .45, .48, .55, .48, .5, 1);
    this.flex.push(0, 0, flex * .32, flex * .32, flex);
    const tint = base.clone().lerp(end, .38);
    for (const c of [base, base, tint, tint, end]) this.rgb.push(c.r, c.g, c.b);
    this.indices.push(i, i+1, i+2, i+2, i+1, i+3, i+2, i+3, i+4);
  }

  // Sample the actual surface rings so the short coat hugs bent legs and toes.
  private cover(first: number, points: T.Vector3[], sides: number, color: number, count: number, length: number) {
    const rand = seeded(1021 + first + count);
    const base = new T.Color(color), end = new T.Color();
    const ring = (i: number, j: number) => new V().fromArray(this.xyz, first + 3 * (i * sides + j % sides));
    for (let k = 0; k < count; k++) {
      const a = rand() * sides, j = Math.floor(a);
      const t = (.04 + .89 * rand()) * (points.length - 1), i = Math.floor(t);
      const sample = (r: number) => ring(r, j).lerp(ring(r, j + 1), a - j);
      const start = sample(i), finish = sample(i + 1);
      const root = start.clone().lerp(finish, t - i);
      const normal = root.clone().sub(points[i].clone().lerp(points[i+1], t-i)).normalize();
      const size = length * (.56 + .65 * rand());
      const path = finish.sub(start).normalize();
      path.multiplyScalar(path.y > 0 ? -1 : 1);
      path.x += .32 * (rand() - .5);
      path.z -= .24 * (1 - Math.abs(normal.z));
      path.normalize().multiplyScalar(size);
      const mid = root.clone().addScaledVector(path, .48).addScaledVector(normal, .19 * size);
      const tip = root.clone().add(path).addScaledVector(normal, size * (.18 + .2 * rand()));
      end.setHex(this.guardTip ?? (rand() < .09 ? 0x8391ac : 0x51536e)).multiplyScalar(.5 + rand() * .65);
      this.hair(root.addScaledVector(normal, -.002), mid, tip, normal, .004 + .053 * size, base, end, size * 1.6);
    }
  }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTuft', new T.Float32BufferAttribute(this.flex, 1));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }

  finish(build: (g: T.BufferGeometry, m: T.Material) => T.Mesh = (g, m) => new T.Mesh(g, m)) {
    if (this.xyz.length) this.parent.add(build(this.geometry(), this.mat));
  }
}

export function peltMaterial() {
  const { map, bump } = getFurTextures('wolf');
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, map, bumpMap: bump, bumpScale: 0.009 });
  const flow = { value: new T.Vector3() };
  const rim = { value: new T.Color(0x984259) },
    fade = { value: 0 };
  const animateFur = (shader: Parameters<typeof mat.onBeforeCompile>[0]) => {
    shader.uniforms.uFlow = flow;
    // Only the ends of fur locks move. The underlying skin and the roots stay attached.
    shader.vertexShader = 'attribute float aTuft; uniform vec3 uFlow;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float wave = sin(uFlow.x + 8.0 * position.y + 4.0 * position.x - 5.0 * position.z);
      float flutter = (.009 + .03 * uFlow.y) * wave;
      transformed += aTuft * vec3(.47 * flutter, -.052 * uFlow.y, flutter + .055 * uFlow.z);
      `);
  };
  mat.onBeforeCompile = (shader) => {
    animateFur(shader);
    Object.assign(shader.uniforms, { uMoonRim: rim, uAsh: fade });
    shader.fragmentShader =
      'uniform vec3 uMoonRim; uniform float uAsh;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float edge = 1. - max(0., dot(normal, normalize(vViewPosition)));
      outgoingLight += uMoonRim * .55 * pow(edge, 3.8) + diffuseColor.rgb * .18;
      if (uAsh > .0) {
        float ash = texture2D(map, vMapUv).r;
        if (ash < uAsh) discard;
        outgoingLight += (1. - smoothstep(uAsh,uAsh+.13,ash))*uMoonRim*3.;
      }
      #include <opaque_fragment>`,
      );
    glyphShader(shader, 0, { rest: false, in3d: false, yUp: true, fine: true, luminous: false });
  };
  mat.customProgramCacheKey = () => 'lycaon-coat';
  return { mat, rim, fade, flow, animateFur };
}

// Blend only the nape into the head correction. The shoulders and the
// markings below them stay on the chest throughout the stride.
function bindNeck(geometry: T.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const indices = new Uint16Array(4 * position.count);
  const weights = new Float32Array(4 * position.count);
  for (let i = 0; i < position.count; i++) {
    const w = T.MathUtils.smoothstep(position.getY(i), .76, 1.18);
    indices[4 * i + 1] = 1;
    weights[4 * i] = 1 - w;
    weights[4 * i + 1] = w;
  }
  geometry.setAttribute('skinIndex', new T.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
}
export function skinNeck(geometry: T.BufferGeometry, material: T.Material, neck: T.Bone) {
  if (!geometry.hasAttribute('skinWeight')) bindNeck(geometry);
  const mesh = new T.SkinnedMesh(geometry, material);
  const chest = new T.Bone();
  mesh.add(chest);
  chest.add(neck);
  mesh.bind(new T.Skeleton([chest, neck]));
  return mesh;
}

export function furLocks(random: () => number) {
  // Overlapping curved locks with finer split tips follow comb lines, from
  // short facial hair to the long silver-tipped mantle on the shoulders.
  const fringe = seeded(118);
  return function lock(batch: Sculpt, start: XYZ, delta: XYZ, w: number, tone: number, tip: number) {
    const [x, y, z] = start,
      [dx, dy, dz] = delta,
      bend = w * (random() - 0.44);
    batch.tuft = true;
    const axis: XYZ = Math.abs(dx) > Math.abs(dy) + Math.abs(dz) ? [0, 1, 0] : [1, 0, 0];
    batch.stroke(
      tone,
      [
        [x, y, z, w * 0.55, w * 0.48],
        [x + dx * 0.3 + bend * 0.4, y + dy * 0.26 + w * 0.38, z + dz * 0.3, w, w * 0.54],
        [x + dx * 0.65 + bend, y + dy * 0.62 + w * 0.29, z + dz * 0.7, w * 0.64, w * 0.28],
        [x + dx, y + dy, z + dz, 0.001],
      ],
      6,
      axis,
      tip,
    );
    const path = new V(dx, dy, dz);
    const across = new V().crossVectors(path, new V(...axis)).normalize();
    const along = new V().crossVectors(across, path).normalize();
    const base = new T.Color(tone), light = new T.Color(tip);
    const count = w > .045 ? 20 : 12;
    for (let i = 0; i < count; i++) {
      const a = (i + fringe()) * 2 * PI / count;
      const normal = across.clone().multiplyScalar(sin(a) * .65).addScaledVector(along, cos(a));
      const at = (u: number, spread: number) => new V(x, y, z)
        .addScaledVector(path, u).addScaledVector(normal, w * spread)
        .addScaledVector(new V(bend, w * .42, 0), sin(u * PI));
      const root = at(.09, .52), mid = at(.49, 1.05 + fringe() * .38);
      const end = at(.83 + fringe() * .46, .15 + fringe() * .76);
      batch.hair(root, mid, end, normal, w * (.065 + fringe() * .078), base,
        light.clone().multiplyScalar(.66 + fringe() * .87), 1);
    }
    batch.tuft = false;
  };
}

export function lycaonRig() {
  const root = new T.Group(),
    hips = joint(root, 'pelvis'),
    spine = joint(hips, 'chest');
  const head = joint(spine, 'wolf', 0, 1.19, -0.093),
    jaw = joint(head, 'jaw', 0, -0.08, 0.07);
  const tail = joint(hips, 'tail', 0, 0.03, -0.15),
    crest = joint(head, 'eclipse', 0, 0.07, -0.21);
  const coat = peltMaterial(),
    random = seeded(8956);
  const steel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.46 });
  steel.onBeforeCompile = (shader) =>
    glyphShader(shader, 1, { rest: false, in3d: false, yUp: true, fine: true, luminous: false });
  const fire = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const ice = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  // Billboards are depth-tested against the muzzle and the broken crown.
  const eyeGlow = new T.SpriteMaterial({
    map: anamorphicFlareTex,
    color: 0x00faff,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const corona = new T.SpriteMaterial({
    map: softGlowTex,
    color: 0xff1426,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  function glow(node: T.Group, material: T.SpriteMaterial, point: XYZ, w: number, h: number) {
    const sprite = markCombatFx(new T.Sprite(material));
    sprite.position.set(...point);
    sprite.scale.set(w, h, 1);
    node.add(sprite);
  }
  const parts: Sculpt[] = [];
  function surface(node: T.Group, material: T.Material = coat.mat) {
    const batch = new Sculpt(node, material);
    parts.push(batch);
    return batch;
  }
  const lock = furLocks(random);
  const torso = surface(spine),
    veins = surface(spine, fire);
  torso.stroke(
    night,
    [
      [0, -0.13, 0, 0.13, 0.12],
      [0, 0.02, 0, 0.23, 0.2],
      [0, 0.28, -0.02, 0.202, 0.19],
      [0, 0.48, -0.01, 0.29, 0.235],
      [0, 0.65, -0.035, 0.39, 0.29],
      [0, 0.78, -0.05, 0.35, 0.29],
      [0, 0.9, -0.04, 0.225, 0.22],
      [0, 1, -0.086, 0.254, 0.217],
      [0, 1.2, -0.11, 0.151, 0.166],
    ],
    20,
    [1, 0, 0], night, [1600, 0.165],
  );
  for (let row = 0; row < 6; row++) {
    const y = 0.53 + row * 0.096,
      spread = sin((row + 1) * 0.45);
    for (let i = 0; i < 41; i++) {
      const a = ((i + random()) * 2 * PI) / 41,
        x = sin(a),
        z = cos(a);
      const length = 0.18 + random() * 0.23,
        width = 0.034 + random() * 0.058;
      const shine = random();
      lock(
        torso,
        [x * (0.21 + 0.135 * spread), y + random() * 0.07, z * (0.16 + 0.11 * spread) - 0.04],
        [x * length * 0.55, -length * (0.74 + 0.32 * z), z * length * 0.52 - 0.064],
        width,
        shine > 0.72 ? slate : night,
        shine > 0.91 ? 0x9ba7ba : shine > 0.5 ? 0x515974 : 0x2c3042,
      );
    }
  }
  for (let i = 0; i < 56; i++) {
    const a = random() * PI * 2;
    lock(
      torso,
      [sin(a) * 0.179, 0.13 + random() * 0.52, cos(a) * 0.19 - 0.026],
      [sin(a) * 0.082, -0.19 - random() * 0.14, cos(a) * 0.09],
      0.052,
      night,
      slate,
    );
  }
  const skull = surface(head),
    eyes = surface(head, ice),
    blaze = surface(head, fire);
  skull.stroke(
    slate,
    [
      [0, 0.02, -0.22, 0.1, 0.13],
      [0, 0.025, -0.1, 0.22, 0.235],
      [0, 0.02, 0.04, 0.226, 0.205],
      [0, 0.011, 0.15, 0.17, 0.146],
      [0, -0.014, 0.21, 0.119, 0.106],
      [0, -0.043, 0.34, 0.101, 0.076],
      [0, -0.047, 0.424, 0.084, 0.061],
    ],
    18,
  );
  skull.stroke(
    black,
    [
      [0, -0.025, 0.377, 0.088, 0.046],
      [0, -0.031, 0.434, 0.095, 0.063],
      [0, -0.045, 0.465, 0.051, 0.039],
    ],
    10,
  );
  const mouth = surface(jaw),
    teeth = surface(head, steel),
    lower = surface(jaw, steel);
  mouth.stroke(
    slate,
    [
      [0, 0.002, -0.08, 0.126, 0.079],
      [0, -0.033, 0.081, 0.125, 0.069],
      [0, -0.037, 0.276, 0.078, 0.05],
      [0, -0.024, 0.356, 0.057, 0.03],
    ],
    12,
  );
  mouth.stroke(0x932030, [
    [0, 0.016, 0.021, 0.087, 0.032],
    [0, 0.016, 0.237, 0.061, 0.027],
    [0, 0.006, 0.307, 0.038, 0.021],
  ]);
  skull.stroke(0x300f20, [
    [0, -0.086, 0.04, 0.128, 0.085],
    [0, -0.103, 0.224, 0.1, 0.037],
    [0, -0.095, 0.408, 0.068, 0.015],
  ]);
  const crown = surface(crest, steel),
    lava = surface(crest, fire);
  const brush = surface(tail);
  const radius = (u: number) => (.083 + .069 * sin(PI * u)) * (1 - u ** 5);
  const core: Ring[] = Array.from({ length: 21 }, (_, i) => [0, 0, -TAIL_LENGTH * i / 20, radius(i / 20) + .002]);
  brush.stroke(night, core, 14, [1, 0, 0], slate);
  const plumeRand = seeded(553);
  for (let i = 0; i < 168; i++) {
    const a = i * 2.39996 + plumeRand() * .26;
    const u = .83 * (i + plumeRand()) / 168;
    const length = Math.min(1 - u, .13 + .13 * plumeRand());
    const r = radius(u) * .86;
    const spread = radius(u + length) * (1.45 + .38 * plumeRand()) - r;
    lock(brush, [r * sin(a), r * cos(a), -u * TAIL_LENGTH],
      [spread * sin(a), spread * cos(a) - .026, -length * TAIL_LENGTH],
      (.033 + .035 * plumeRand()) * (1 - .59 * u ** 3), night, u > .67 ? 0xb3c3db : u > .52 ? 0x697994 : 0x484960);
  }

  // A skirt of hair growing from the pelvis overlaps the sliding thighs.
  const rump = surface(hips);
  for (let i = 0; i < 48; i++) {
    const a = 2 * PI * (i + plumeRand()) / 48;
    lock(rump, [.16 * cos(a), .093 + .064 * plumeRand(), .14 * sin(a)],
      [.152 * cos(a), -.143 - .124 * plumeRand(), .09 * sin(a) - .111],
      .04 + .02 * plumeRand(), night, i % 6 ? 0x494b64 : 0x70809d);
  }

  const limbs = [-1, 1].map((s) => {
    // Brow ridge, eye slit, bridge, ear lining, cheek tufts and two rows of teeth.
    skull.stroke(
      night,
      [
        [s * 0.066, 0.012, 0.195, 0.019],
        [s * 0.141, 0.046, 0.155, 0.047],
        [s * 0.204, 0.094, 0.09, 0.022],
      ],
      8,
      [0, 1, 0],
    );
    eyes.stroke(
      0x74ffff,
      [
        [s * 0.074, 0.013, 0.218, 0.004],
        [s * 0.132, 0.032, 0.207, 0.026, 0.015],
        [s * 0.163, 0.045, 0.19, 0.025, 0.018],
        [s * 0.19, 0.061, 0.171, 0.014],
        [s * 0.211, 0.079, 0.143, 0.001],
      ],
      7,
      [0, 1, 0],
      0x00eeff,
    );
    glow(head, eyeGlow, [s * 0.15, 0.044, 0.215], 0.54, 0.31);
    glow(crest, corona, [s * 0.52, 0.39, -0.079], 0.63, 0.82);
    glow(crest, corona, [s * 0.37, 0.723, -0.147], 0.28, 0.34);
    skull.stroke(
      0x484e64,
      [
        [s * 0.034, 0.053, 0.209, 0.022],
        [s * 0.137, 0.109, 0.168, 0.045],
        [s * 0.241, 0.15, 0.029, 0.004],
      ],
      8,
      [0, 1, 0],
    );
    skull.stroke(
      night,
      [
        [s * 0.136, 0.089, -0.018, 0.097, 0.09],
        [s * 0.184, 0.222, -0.047, 0.099, 0.066],
        [s * 0.255, 0.395, -0.137, 0.007],
      ],
      9,
    );
    skull.stroke(
      wine,
      [
        [s * 0.153, 0.155, 0.058, 0.038, 0.013],
        [s * 0.193, 0.237, 0.017, 0.055, 0.017],
        [s * 0.245, 0.361, -0.089, 0.002],
      ],
      7,
    );
    for (let i = 0; i < 25; i++) {
      const a = random(),
        f = random();
      lock(
        skull,
        [s * (0.128 + f * 0.066), 0.114 - a * 0.223, 0.13 - f * 0.16],
        [s * (0.087 + random() * 0.097), -0.15 * a + 0.03, -0.13 - random() * 0.16],
        0.029 + random() * 0.041,
        a > 0.61 ? 0x696e80 : slate,
        a > 0.61 ? 0xc5c5cb : 0x62708d,
      );
    }
    skull.stroke(
      black,
      [
        [s * 0.134, -0.07, 0.16, 0.013],
        [s * 0.104, -0.087, 0.231, 0.022],
        [s * 0.088, -0.084, 0.33, 0.024],
        [s * 0.068, -0.078, 0.416, 0.021],
      ],
      8,
    );
    skull.stroke(
      black,
      [
        [s * 0.047, -0.019, 0.441, 0.012],
        [s * 0.065, -0.015, 0.435, 0.015],
        [s * 0.076, -0.009, 0.419, 0.006],
      ],
      7,
    );
    for (let i = 0; i < 7; i++) {
      const z = 0.157 + i * 0.04,
        x = s * (0.099 - 0.0052 * i),
        long = i === 5;
      teeth.stroke(
        ivory,
        [
          [x, -0.081, z, long ? 0.023 : 0.014],
          [x, -0.114, z, long ? 0.019 : 0.012],
          [x, -(long ? 0.19 : 0.13 + 0.012 * sin(i * 2)), z - 0.015, 0.001],
        ],
        7,
      );
      lower.stroke(
        ivory,
        [
          [x * 0.94, -0.01, z - 0.082, 0.015],
          [x * 0.95, i === 6 ? 0.084 : 0.048, z - 0.072, 0.001],
        ],
        6,
      );
    }
    blaze.stroke(0xff2847, [
      [s * 0.016, 0.056, 0.218, 0.002],
      [s * 0.072, 0.16, 0.147, 0.013],
      [s * 0.106, 0.202, 0.036, 0.005],
      [s * 0.092, 0.248, -0.087, 0.001],
    ]);
    for (let i = 0; i < 3; i++) {
      const v = i * 0.086;
      torso.stroke(
        wine,
        [
          [s * 0.003, 0.45 - v, 0.233 - v * 0.34, 0.012],
          [s * 0.13, 0.577 - v, 0.259 - v * 0.32, 0.046],
          [s * (0.35 - v * 0.56), 0.702 - v, 0.158, 0.021],
        ],
        8,
        [0, 1, 0],
      );
      veins.stroke(
        0xda0c33,
        [
          [s * 0.01, 0.47 - v, 0.248 - v * 0.34, 0.004],
          [s * 0.139, 0.585 - v, 0.298 - v * 0.32, 0.012],
          [s * (0.35 - v * 0.56), 0.703 - v, 0.173, 0.005],
        ],
        6,
        [0, 1, 0],
        0xff9291,
      );
    }
    // Broken half moons, with a second edge of incandescent enamel.
    const arc: Ring[] = [
      [s * 0.26, 0.03, -0.04, 0.056],
      [s * 0.46, 0.15, -0.08, 0.088, 0.049],
      [s * 0.545, 0.35, -0.115, 0.074, 0.042],
      [s * 0.514, 0.54, -0.141, 0.056, 0.035],
      [s * 0.422, 0.681, -0.163, 0.017],
    ];
    crown.stroke(horn, arc, 7, [s * 0.8, -0.6, 0], 0xed6c62);
    lava.stroke(
      0xff193c,
      arc.map(([x, y, z, w]) => [x, y, z + w * 0.57, w * 0.19]),
      6,
      [s * 0.8, -0.6, 0],
      0xffb388,
    );
    lava.stroke(
      0xfa2234,
      arc.map(([x, y, z, w]) => [x, y, z - w * 0.57, w * 0.14]),
      6,
      [s * 0.8, -0.6, 0],
      0xffb388,
    );
    for (let i = 0; i < 8; i++) {
      const f = (i + 0.5) / 8,
        a = f * PI * 0.65 - 0.95;
      const x = s * (0.47 * cos(a) + 0.018),
        y = 0.35 + 0.42 * sin(a);
      lava.stroke(
        0xff9d7e,
        [
          [x, y - 0.024, -0.071, 0.001],
          [x, y, -0.071, 0.011],
          [x, y + 0.024, -0.071, 0.001],
        ],
        4,
      );
    }
    crown.stroke(
      brass,
      [
        [s * 0.394, 0.718, -0.17, 0.026],
        [s * 0.322, 0.79, -0.176, 0.035],
        [s * 0.184, 0.85, -0.18, 0.002],
      ],
      5,
    );
    for (let i = 0; i < 4; i++) {
      const v = i * 0.108,
        x = 0.5 + sin(i * 0.91) * 0.045;
      crown.stroke(
        wine,
        [
          [s * x, 0.22 + v, -0.097, 0.031],
          [s * (x + 0.094), 0.28 + v, -0.19, 0.049],
          [s * (x + 0.139 - 0.032 * i), 0.43 + v, -0.32, 0.001],
        ],
        5,
        [1, 0, 0],
        0xfc5963,
      );
      lava.stroke(
        0xff475c,
        [
          [s * (x + 0.078), 0.28 + v, -0.147, 0.01],
          [s * (x + 0.139 - 0.032 * i), 0.43 + v, -0.32, 0.001],
        ],
        5,
      );
    }
    const thigh = joint(root, 'thigh'),
      shin = joint(root, 'shin'),
      hock = joint(root, 'hock');
    thigh.scale.y = .4 / .46;
    shin.scale.y = .35 / .46;
    surface(hock).stroke(night, [
      [0, .055, 0, .025], [0, .005, -.012, .074], [0, -.067, -.009, .069],
      [0, -.17, 0, .058], [0, -.235, 0, .074], [0, -.274, 0, .032],
    ], 11, [1, 0, 0], night, [250, .078]);
    const shoulder = joint(root, 'scapula'),
      fore = joint(root, 'foreleg');
    const haunch = surface(thigh),
      calf = surface(shin),
      upper = surface(shoulder);
    const lowerLeg = surface(fore),
      branding = surface(fore, fire);
    haunch.stroke(
      slate,
      [
        [0, 0.115, 0, 0.116],
        [0, -0.042, 0, 0.169, 0.212],
        [0, -0.22, 0.025, 0.141, 0.153],
        [0, -0.404, 0.016, 0.096, 0.108],
        [0, -0.469, 0, 0.085],
        [0, -0.524, 0, 0.016],
      ],
      13,
      [1, 0, 0], slate, [690, 0.128],
    );
    calf.stroke(
      night,
      [
        [0, 0.071, 0, 0.025],
        [0, 0.031, 0, 0.077],
        [0, -0.099, -0.017, 0.089, 0.098],
        [0, -0.36, -0.082, 0.058, 0.066],
        [0, -0.423, -0.04, 0.072],
        [0, -0.48, -0.006, 0.042],
      ],
      11,
      [1, 0, 0], night, [370, 0.085],
    );
    upper.stroke(
      night,
      [
        [0, 0.147, 0, 0.119],
        [0, -0.052, 0, 0.147, 0.19],
        [0, -0.21, 0, 0.118, 0.135],
        [0, -0.362, 0, 0.109],
        [0, -0.419, 0, 0.088],
        [0, -0.468, 0, 0.019],
      ],
      13,
      [1, 0, 0], night, [620, 0.12],
    );
    lowerLeg.stroke(
      slate,
      [
        [0, 0.087, 0, 0.013],
        [0, 0.029, 0, 0.096],
        [0, -0.094, 0.016, 0.096, 0.114],
        [0, -0.251, 0, 0.071],
        [0, -0.399, 0, 0.069],
        [0, -0.459, 0, 0.028],
      ],
      12,
      [1, 0, 0], slate, [440, 0.093],
    );
    for (let j = 0; j < 32; j++) {
      const a = random() * PI * 2;
      lock(
        upper,
        [0.114 * sin(a), 0.077 - random() * 0.195, 0.138 * cos(a)],
        [0.099 * sin(a), -0.105 - random() * 0.21, 0.083 * cos(a) - 0.1],
        0.059,
        night,
        slate,
      );
      lock(
        haunch,
        [0.118 * sin(a), 0.025 - random() * 0.179, 0.155 * cos(a)],
        [0.059 * sin(a), -0.105 - random() * 0.179, 0.075 * cos(a) - 0.074],
        0.047,
        night,
        slate,
      );
    }
    for (let j = 0; j < 9; j++) {
      const a = (2 * PI * j) / 9;
      lock(
        lowerLeg,
        [0.078 * sin(a), 0.009, 0.077 * cos(a)],
        [0.029 * sin(a), -0.157, 0.031 * cos(a) - 0.064],
        0.035,
        night,
        slate,
      );
      lock(calf, [0.066 * sin(a), -0.05, 0.073 * cos(a)], [0.032 * sin(a), -0.159, 0.05 * cos(a) - 0.081], 0.033, night, slate);
    }
    for (let j = 0; j < 3; j++) {
      const z = (j - 1) * 0.05;
      lock(lowerLeg, [s * 0.056, -0.156, z], [s * 0.075, 0.16, -0.175], 0.046, night, 0x7988a6);
      branding.stroke(
        0xff3655,
        [
          [s * 0.07, -0.312, z * 0.42, 0.002],
          [s * 0.098, -0.127, z * 0.69, 0.008],
          [s * 0.08, -0.018, z, 0.002],
        ],
        6,
      );
    }
    function paw(front: boolean) {
      const node = joint(root, front ? 'front-paw' : 'hind-paw'),
        pad = surface(node),
        toes = joint(node, 'toes', 0, -.175, .09),
        digits = joint(toes, 'digits', 0, .175, -.09),
        pads = surface(digits),
        claws = surface(digits, steel);
      if (front && s > 0) joint(digits, 'raking-paw', 0, -0.2, 0.297);
      pad.stroke(
        slate,
        [
          [0, 0.096, -0.014, 0.024],
          [0, 0.018, -0.013, 0.075],
          [0, -0.059, 0.002, 0.07],
          [0, -0.147, 0.055, 0.083],
          [0, -0.195, 0.114, 0.126, 0.087],
          [0, -0.217, 0.16, 0.099, 0.052],
        ],
        12,
        [1, 0, 0], slate, [235, 0.058],
      );
      for (let j = 0; j < 4; j++) {
        const x = (j - 1.5) * 0.068,
          z = 0.251 - 0.037 * Math.abs(j - 1.5);
        pads.stroke(night, [
          [x * 0.52, -0.194, 0.074, 0.054],
          [x, -0.208, z - 0.059, 0.059, 0.062],
          [x, -0.221, z, 0.047, 0.048],
          [x, -0.232, z + 0.037, 0.023],
        ], 9, [1, 0, 0], night, [45, .037]);
        claws.stroke(
          silver,
          [
            [x, -0.206, z + 0.017, 0.024],
            [x * 1.02, -0.214, z + 0.061, 0.019],
            [x * 1.04, -0.258, z + 0.108, 0.001],
          ],
          7,
        );
      }
      return { node, toes, digits };
    }
    const front = paw(true), hind = paw(false);
    return { s, thigh, shin, hock, hind: hind.node, hindToes: hind.toes, shoulder, fore,
      front: front.node, frontToes: front.toes, claws: front.digits };
  });
  const neck = new T.Bone();
  neck.name = 'neck';
  let plume!: ReturnType<typeof createTail>;
  for (const part of parts) {
    if (part === brush) part.finish((g, m) => (plume = createTail(g, m)).mesh);
    else if (part === torso) part.finish((g, m) => skinNeck(g, m, neck));
    else part.finish();
  }
  return { eyeGlow, corona, root, hips, spine, neck, head, jaw, crest, plume, limbs, coat, steel, fire, ice };
}
