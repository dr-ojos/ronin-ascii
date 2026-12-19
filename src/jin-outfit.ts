// Cut the clothes on the motion-capture skeleton itself so the same seams meet in every pose.
import * as THREE from 'three';

const V = THREE.Vector3;
const TAU = Math.PI * 2;
const mix = THREE.MathUtils.lerp;
type Weight = [string, string?, number?];
type Vertex = [THREE.Vector3, Weight, number, number?];
type Row = [number, number, number, number?];

const JIN_PALETTE = {
  shirt: 0x181e26, collar: 0x343b46, coat: 0x191e25, lining: 0x282e38, facing: 0x404a56,
  lapel: 0x10151c, hood: 0x11161e, hoodEdge: 0x28303a, cuff: 0x2e3642,
  pants: 0x131820, forearm: 0x211e26, boot: 0x181e25, sole: 0x11151a, welt: 0x282f38, lace: 0x46515e,
};
export type TailoredPalette = typeof JIN_PALETTE;
export interface TailoredOutfit { palette: TailoredPalette; armorFit?: boolean; cut?: 'lumen' | 'igris' | 'jinwoo' | 'shiden' }

export function jinClothes(bones: Record<string, THREE.Object3D>, outfit?: TailoredOutfit, bind?: Record<string, THREE.Matrix4>) {
  const palette = outfit?.palette ?? JIN_PALETTE, armored = outfit?.armorFit === true;
  const ninja = !outfit;
  const cut = outfit?.cut;
  const openCoat = !ninja && (!cut || cut === 'jinwoo');
  const names = Object.keys(bones),
    joints = new Map(names.map((name, i) => [name, i]));
  const skeleton = new THREE.Skeleton(names.map((name) => bones[name] as THREE.Bone), bind && names.map(name => bind[name]));
  const P = (name: string) => bind ? new V().setFromMatrixPosition(bind[name].clone().invert()) : bones[name].getWorldPosition(new V());
  const pos: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    skin: number[] = [],
    weights: number[] = [];
  const color = new THREE.Color();
  // Each patch supplies its own cut and two adjacent bone weights.
  function patch(rows: number, cols: number, sample: (i: number, u: number) => Vertex) {
    const start = pos.length / 3;
    for (let i = 0; i < rows; i++)
      for (let j = 0; j <= cols; j++) {
        const [p, [a, b = a, w = 0], tint, shade = 1] = sample(i, j / cols);
        pos.push(p.x, p.y, p.z);
        uv.push(j / cols, i / (rows - 1));
        color.setHex(tint).multiplyScalar(shade);
        rgb.push(color.r, color.g, color.b);
        skin.push(joints.get(a)!, joints.get(b)!, 0, 0);
        weights.push(1 - w, w, 0, 0);
        if (i < rows - 1 && j < cols) {
          const q = start + i * (cols + 1) + j;
          indices.push(q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2);
        }
      }
  }
  const hips = P('Hips'),
    neck = P('Neck'),
    height = neck.y - hips.y;
  const torso = (t: number) => hips.clone().lerp(neck, t);
  const { shirt, coat: navy, lining, pants, boot, sole, forearm: flesh } = palette;
  function torsoWeight(t: number): Weight {
    if (t < 0.17) return ['Hips', 'Spine', THREE.MathUtils.smoothstep(t, -0.02, 0.17)];
    if (t < 0.48) return ['Spine', 'Spine1', THREE.MathUtils.smoothstep(t, 0.17, 0.48)];
    return ['Spine1', 'Spine2', THREE.MathUtils.smoothstep(t, 0.48, 0.83)];
  }
  function bodyRings(rows: Row[], tint: number, detail?: (i: number, a: number, p: THREE.Vector3) => void) {
    patch(rows.length, 48, (i, u) => {
      const [t, rx, rz, z = 0] = rows[i],
        a = TAU * u;
      const p = torso(t).add(new V(rx * Math.sin(a), 0, z + rz * Math.cos(a)));
      detail?.(i, a, p);
      const fold = tint === shirt ? 0.068 * Math.sin(3.7 * a + i * 1.6) * Math.max(0, Math.cos(a)) : 0;
      return [p, torsoWeight(t), tint, 0.93 + 0.07 * Math.cos(2 * a) + fold];
    });
  }
  const tee: Row[] = ninja ? [
    [-0.36, 0.155, 0.115], [-0.26, 0.152, 0.111], [-0.12, 0.147, 0.105],
    [0.02, 0.144, 0.101], [0.20, 0.143, 0.096], [0.40, 0.157, 0.101],
    [0.61, 0.177, 0.110], [0.78, 0.192, 0.108], [0.88, 0.173, 0.098],
    [0.96, 0.118, 0.083], [1.01, 0.066, 0.067],
  ] : [
    [-0.058, 0.114, 0.076],
    [0.04, 0.133, 0.085],
    [0.12, 0.139, 0.088],
    [0.26, 0.135, 0.085],
    [0.42, 0.146, 0.092],
    [0.6, 0.165, 0.102],
    [0.75, 0.175, 0.104],
    [0.86, 0.156, 0.088],
    [0.97, 0.067, 0.063],
  ];
  const teeFold = (i: number, a: number, p: THREE.Vector3) => {
    const front = Math.max(0, Math.cos(a));
    if (i === tee.length - 1) p.y -= (ninja ? 0.010 : 0.029) * front ** 2;
    if (i < 5) p.y += 0.01 * Math.sin(a * 2 + 0.7 * i) * front;
  };
  bodyRings(tee, shirt, teeFold);
  if (ninja) {
    // Crossed kosode facings and a wide, layered obi draw the silhouette close to the waist.
    for (const s of [-1, 1]) patch(20, 4, (i, u) => {
      const progress = i / 19, t = mix(1.005, 0.13, progress);
      const x = s * (mix(0.043, -0.093, progress) + 0.037 * (u - 0.5));
      const row = tee.findIndex(([height]) => height >= t);
      const [lo, rx, rz] = tee[row - 1], [hi, nextX, nextZ] = tee[row];
      const fraction = (t - lo) / (hi - lo);
      const halfWidth = mix(rx, nextX, fraction);
      const depth = mix(rz, nextZ, fraction) * Math.sqrt(1 - (x / halfWidth) ** 2);
      const p = torso(t).add(new V(x, -0.010 * (1 - progress), depth + (s === 1 ? 0.008 : 0.004)));
      return [p, torsoWeight(t), u === 0 ? palette.facing : s === 1 ? palette.lapel : palette.lining];
    });
    bodyRings([[-0.041, 0.151, 0.111], [0.015, 0.155, 0.111], [0.15, 0.154, 0.107], [0.19, 0.148, 0.104]], 0x211b25);
    for (const t of [-0.018, 0.062, 0.148]) {
      bodyRings([[t, 0.155, 0.112], [t + 0.027, 0.156, 0.113]], 0x382936,
        (_i, a, p) => { p.y += 0.008 * Math.sin(a + t * 6); });
    }
  } else bodyRings(
    [
      [0.953, 0.074, 0.07],
      [0.97, 0.068, 0.064],
    ],
    palette.collar,
    (_i, a, p) => {
      p.y -= 0.029 * Math.max(0, Math.cos(a)) ** 2;
    },
  );
  bodyRings(
    [
      [-0.24, 0.1, 0.083],
      [-0.16, 0.144, 0.099],
      [-0.08, 0.146, 0.104],
      [-0.005, 0.141, 0.105],
      [0.021, 0.138, 0.096],
    ],
    pants,
  );

  // Two continuous panels from shoulder to calf. The front opens as the hem sweeps behind the knees.
  const coat: Row[] = [
    [-1.43, 0.293, 0.215, -0.175],
    [-1.37, 0.295, 0.21, -0.156],
    [-1.0, 0.255, 0.18, -0.105],
    [-0.49, 0.209, 0.165, -0.048],
    [-0.14, 0.165, 0.13, -0.016],
    [0.05, 0.149, 0.111],
    [0.32, 0.151, 0.115],
    [0.57, 0.177, 0.124],
    [0.77, 0.19, 0.121],
    [0.85, 0.188, 0.108],
    [0.925, 0.141, 0.094],
    [0.973, 0.078, 0.079],
  ];
  const opening = [1.39, 1.33, 1.09, 0.88, 0.72, 0.67, 0.6, 0.53, 0.56, 0.62, 0.65, 0.67];
  const coatStart = pos.length / 3;
  const leftSign = Math.sign(P('LeftUpLeg').x);
  if (openCoat) for (const s of [-1, 1]) {
    patch(coat.length, 32, (i, u) => {
      const [t, rx, rz, back = 0] = coat[i],
        trail = Math.max(0, -t / 1.43);
      const vent = 0.18 * trail ** 2.2;
      const a = s * mix(opening[i], Math.PI - vent, u);
      const fold = (0.004 + 0.018 * trail) * Math.sin(3 * Math.PI * u + 0.65 * trail) * Math.sin(Math.PI * u);
      const x = Math.sin(a) * (rx + fold),
        z = Math.cos(a) * (rz + fold) + back;
      const p = torso(Math.max(0, t)).add(new V(x, Math.min(t, 0) * height, z));
      if (t < 0) {
        p.y += trail ** 2 * (0.11 * (1 - u) ** 3 + 0.067 * u ** 5 + 0.026 * s * (1 - u));
        if (armored) p.y += trail ** 4 * (0.050 * Math.sin(8 * u + 1.4 * s) ** 4 + 0.067 * u ** 8);
      }
      const w: Weight =
        t < 0 ? ['Hips', s === leftSign ? 'LeftUpLeg' : 'RightUpLeg', trail * 0.26 * (1 - 0.45 * u)] : torsoWeight(t);
      const seam = cut === 'jinwoo' && (i === 0 || u < 0.032) ? 0x8d91ce
        : u < 0.033 || i === 0 ? lining : navy;
      return [p, w, seam, 0.74 + 0.2 * Math.sin(Math.PI * u) + 0.13 * Math.cos(5 * Math.PI * u + trail)];
    });
    // Folded lapel with a visible facing, tapering to the waist.
    patch(5, 3, (i, u) => {
      const row = [6, 7, 8, 9, 10][i],
        [t, rx, rz] = coat[row],
        a = s * (opening[row] + [0.015, 0.13, 0.25, 0.27, 0.1][i] * u);
      const p = torso(t).add(
        new V(
          (rx + 0.003) * Math.sin(a),
          -0.015 * Math.sin(Math.PI * u),
          (rz + 0.005 + 0.004 * Math.sin(Math.PI * u)) * Math.cos(a),
        ),
      );
      return [p, torsoWeight(t), u === 0 ? palette.facing : palette.lapel];
    });
  }
  const coatEnd = pos.length / 3;
  // Dropped hood. Its outer fold returns to the nape, leaving a dark, visibly open mouth.
  const hood: Row[] = [
    [0.93, 0.071, 0.058],
    [0.94, 0.132, 0.108],
    [0.91, 0.164, 0.148],
    [0.86, 0.169, 0.162],
    [0.83, 0.162, 0.155],
    [0.82, 0.136, 0.127],
    [0.88, 0.085, 0.078],
  ];
  if (!armored && openCoat) patch(hood.length, 38, (i, u) => {
    const [t, rx, rz] = hood[i],
      a = 0.98 + u * (TAU - 1.96),
      back = (1 - Math.cos(a)) / 2;
    const p = torso(t).add(new V(rx * Math.sin(a), -0.128 * back ** 1.8 * (i / 6), rz * Math.cos(a) - 0.032 * back));
    return [p, torsoWeight(t), i < 2 ? palette.hood : i === 3 ? palette.hoodEdge : navy, 0.89 + 0.11 * Math.cos(a * 3)];
  });

  for (const side of ['Left', 'Right']) {
    const thigh = side + 'UpLeg',
      shin = side + 'Leg',
      foot = side + 'Foot',
      arm = side + 'Arm',
      fore = side + 'ForeArm',
      hand = side + 'Hand';
    const hip = P(thigh),
      knee = P(shin),
      ankle = P(foot),
      shoulder = P(arm),
      elbow = P(fore),
      wrist = P(hand);
    const sign = Math.sign(shoulder.x);
    const leg: Row[] = ninja ? [
      [-0.16, 0.063, 0.077],
      [0.03, 0.082, 0.089],
      [0.2, 0.094, 0.100],
      [0.42, 0.089, 0.095],
      [0.72, 0.073, 0.079],
      [0.91, 0.062, 0.067],
      [1, 0.062, 0.068],
      [1.11, 0.060, 0.068],
      [1.28, 0.065, 0.074],
      [1.43, 0.065, 0.073],
      [1.68, 0.054, 0.059],
      [1.86, 0.042, 0.046],
      [1.9, 0.041, 0.044],
      [1.94, 0.037, 0.041],
    ] : [
      [-0.16, 0.063, 0.077],
      [0.03, 0.079, 0.084],
      [0.2, 0.08, 0.084],
      [0.42, 0.072, 0.077],
      [0.72, 0.057, 0.063],
      [0.91, 0.05, 0.054],
      [1, 0.052, 0.057],
      [1.11, 0.049, 0.054],
      [1.28, 0.052, 0.057],
      [1.43, 0.052, 0.057],
      [1.68, 0.042, 0.044],
      [1.86, 0.034, 0.037],
      [1.9, 0.037, 0.039],
      [1.94, 0.033, 0.037],
    ];
    patch(leg.length, 26, (i, u) => {
      const [t, rx, rz] = leg[i],
        a = TAU * u;
      const p = t <= 1 ? hip.clone().lerp(knee, t) : knee.clone().lerp(ankle, t - 1);
      // The player's narrower thigh plates sit on a close-fitting underlayer.
      const padding = armored && cut !== 'shiden' ? (i < 7 ? 1.12 : 1.07) : 1;
      p.x += padding * rx * Math.sin(a);
      p.z += padding * rz * Math.cos(a);
      if (i > 4) p.y += 0.007 * Math.sin(a + 0.67 * i);
      const w: Weight =
        t < 0.19
          ? ['Hips', thigh, THREE.MathUtils.smoothstep(t, -0.18, 0.19)]
          : [thigh, shin, THREE.MathUtils.smoothstep(t, 0.81, 1.18)];
      return [p, w, ninja && t >= 1.28 ? palette.boot : pants, 0.89 + 0.085 * Math.cos(a * 2) + 0.05 * Math.sin(a * 3 + i * 0.6)];
    });
    const wraps: Row[] = [[1.39, 0.068, 0.077], [1.53, 0.065, 0.071], [1.68, 0.059, 0.064], [1.84, 0.048, 0.052]];
    if (ninja) for (const [t, rx, rz] of wraps) {
      patch(3, 24, (i, u) => {
        const a = TAU * u, band = t + (i - 1) * 0.037;
        const p = knee.clone().lerp(ankle, band - 1);
        p.add(new V((rx - i * 0.001) * Math.sin(a), 0.012 * Math.sin(a + t), (rz - i * 0.001) * Math.cos(a)));
        return [p, [shin], i === 1 ? palette.cuff : palette.lining];
      });
    }
    // Sleeves taper to a turned-back cuff below the elbow, with a continuous bare forearm to the hand.
    const sleeve: Row[] = [
      [-0.36, 0.026, 0.032],
      [-0.23, 0.052, 0.059],
      [-0.04, 0.069, 0.074],
      [0.18, 0.07, 0.07],
      [0.6, 0.057, 0.06],
      [0.91, 0.052, 0.054],
      [1.09, 0.05, 0.051],
      [1.24, 0.046, 0.05],
      [1.27, 0.051, 0.053],
      [1.38, 0.048, 0.05],
      [1.4, 0.043, 0.045],
    ];
    function armTube(rows: Row[], tint: number) {
      patch(rows.length, 26, (i, u) => {
        const [t, ry, rz] = rows[i],
          a = TAU * u;
        const p = t <= 1 ? shoulder.clone().lerp(elbow, t) : elbow.clone().lerp(wrist, t - 1);
        p.y += Math.sin(a) * ry;
        p.z += Math.cos(a) * rz;
        const w: Weight =
          t < 0.16
            ? ['Spine2', arm, THREE.MathUtils.smoothstep(t, -0.38, 0.12)]
            : t > 1.8
              ? [fore, hand, THREE.MathUtils.smoothstep(t, 1.8, 2.04)]
              : [arm, fore, THREE.MathUtils.smoothstep(t, 0.83, 1.17)];
        return [
          p,
          w,
          tint === navy && i >= 8 ? palette.cuff : ninja && tint === flesh && i % 3 === 1 ? palette.lining : tint,
          tint === navy ? 0.93 + 0.075 * Math.sin(2 * a + i * 0.8) : 1,
        ];
      });
    }
    armTube(sleeve, cut === 'lumen' ? flesh : navy);
    armTube(
      [
        [1.31, 0.039, 0.042],
        ...(ninja ? [[1.41, 0.041, 0.043], [1.46, 0.04, 0.042]] as Row[] : []),
        [1.48, 0.039, 0.041],
        ...(ninja ? [[1.57, 0.036, 0.039], [1.62, 0.036, 0.039], [1.71, 0.032, 0.036]] as Row[] : []),
        [1.77, 0.031, 0.034],
        [1.94, 0.025, 0.03],
        [2.08, 0.023, 0.027],
        [2.17, 0.023, 0.026],
      ],
      flesh,
    );

    if (armored && bones[hand+'Middle1']) {
      // Round, articulated glove surfaces over the same joints that drive the player's hands.
      const digitNames = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];
      const digit = (name: string, n: number) => side + 'Hand' + name + n;
      const middle = P(digit('Middle', 1)), pinky = P(digit('Pinky', 1)), index = P(digit('Index', 1));
      const center = middle.clone().lerp(pinky, 0.33);
      const across = index.clone().sub(pinky).normalize();
      const handAxis = center.clone().sub(wrist).normalize();
      const back = new V().crossVectors(handAxis, across).normalize();
      if (back.dot(P(digit('Thumb', 2)).sub(middle)) > 0) back.negate();
      const width = index.distanceTo(pinky);
      const palmRows = [
        [-0.13, 0.28, 0.016], [0.07, 0.31, 0.018], [0.29, 0.41, 0.022],
        [0.55, 0.51, 0.022], [0.80, 0.55, 0.021], [0.98, 0.51, 0.016],
        [1.04, 0.45, 0.009], [1.09, 0.38, 0.002],
      ];
      patch(palmRows.length, 23, (i, u) => {
        const [t, spread, depth] = palmRows[i], a = TAU * u;
        const point = wrist.clone().lerp(center, t)
          .addScaledVector(across, Math.cos(a) * width * spread)
          .addScaledVector(back, Math.sin(a) * depth);
        if (i > 3) point.addScaledVector(handAxis, Math.cos(a) * 0.011 * (i - 3) / 4);
        return [point, [hand], palette.forearm, 0.81 + 0.15 * Math.cos(a - 0.9) + 0.038 * Math.sin(3 * a)];
      });
      // Sewn leather reinforcement over the back of the hand, clear of the finger joints.
      const padding = [
        [0.21, 0.17, 0.019], [0.33, 0.28, 0.024], [0.58, 0.40, 0.026],
        [0.80, 0.40, 0.024], [0.90, 0.27, 0.021],
      ];
      patch(padding.length, 12, (i, u) => {
        const [along, spread, rise] = padding[i], edge = 2 * u - 1;
        const point = wrist.clone().lerp(center, along - 0.027 * edge)
          .addScaledVector(across, width * spread * edge)
          .addScaledVector(back, rise - 0.007 * edge * edge);
        return [point, [hand], palette.cuff, 0.79 + 0.22 * Math.sin(Math.PI * u) + 0.07 * Math.sin(i)];
      });
      for (const [d, name] of digitNames.entries()) {
        const b = [1, 2, 3, 4].map(n => digit(name, n));
        const joints = b.map(P), direction = joints[3].clone().sub(joints[0]).normalize();
        const normal = back.clone().addScaledVector(direction, -back.dot(direction)).normalize();
        const cross = new V().crossVectors(direction, normal).normalize();
        const radius = [0.015, 0.016, 0.015, 0.011, 0.016][d];
        const rings = [-0.27, 0, 0.28, 0.67, 0.93, 1.11, 1.43, 1.83, 2.05, 2.46, 2.74, 2.86, 2.90];
        patch(rings.length, 12, (i, u) => {
          const t = rings[i], segment = Math.max(0, Math.floor(t));
          const a = u * TAU;
          const r = radius * (1 - 0.125 * t) * (1 - 0.94 * THREE.MathUtils.smoothstep(t, 2.61, 2.92));
          const point = joints[segment].clone().lerp(joints[segment + 1], t - segment)
            .addScaledVector(normal, Math.cos(a) * r * 0.77)
            .addScaledVector(cross, Math.sin(a) * r);
          const blend = t < 0.35 ? THREE.MathUtils.smoothstep(t, -0.27, 0.26)
            : THREE.MathUtils.smoothstep(t, segment + 0.64, segment + 1.07);
          const w: Weight = t < 0.35 ? [hand, b[0], blend] : [b[segment], b[Math.min(2, segment + 1)], blend];
          return [point, w, palette.forearm, 0.82 + 0.11 * Math.cos(a) + (i % 4 === 0 ? 0.05 : 0)];
        });
      }
    }

    // Low-top trainers. Stacked elliptical sections give the toe and sole one continuous outline.
    const shoe: Row[] = [
      [-0.121, 0.043, 0.095, 0.035],
      [-0.117, 0.052, 0.118, 0.043],
      [-0.105, 0.054, 0.121, 0.045],
      [-0.096, 0.053, 0.121, 0.046],
      [-0.084, 0.052, 0.118, 0.044],
      [-0.065, 0.05, 0.109, 0.038],
      [-0.047, 0.046, 0.082, 0.024],
      [-0.022, 0.04, 0.059, 0.003],
      [0.018, 0.037, 0.043, -0.002],
      [0.037, 0.035, 0.041, -0.003],
    ];
    patch(shoe.length, 30, (i, u) => {
      const [y, rx, rz, dz = 0] = shoe[i],
        a = TAU * u;
      const split = ninja ? Math.max(0, Math.cos(a)) ** 4 * Math.max(0, 1 - 13 * Math.abs(Math.sin(a) + 0.23 * sign)) : 0;
      const p = ankle.clone().add(new V(rx * Math.sin(a) * (1 + 0.05 * Math.cos(a)), y, dz + rz * Math.cos(a) - split * 0.010));
      return [p, [foot], i < 4 ? sole : i === 4 ? palette.welt : boot];
    });
    if (openCoat) for (let i = 0; i < 4; i++) {
      const z = 0.049 + i * 0.014,
        y = -0.032 - i * 0.0075;
      patch(2, 4, (j, u) => [
        ankle
          .clone()
          .add(
            new V(
              (u - 0.5) * 0.052,
              y - 0.006 * (2 * u - 1) ** 2 + j * 0.002,
              z + 0.009 * (u - 0.5) * sign + j * 0.003,
            ),
          ),
        [foot],
        palette.lace,
      ]);
    }
  }
  if (cut === 'jinwoo') {
    // Raised double collar folded back from the jaw, and a narrow sewn hem.
    patch(6, 44, (i, u) => {
      const a = mix(.72,TAU-.72,u);
      const t = .87 + i*.041;
      const r = .131 + .009*Math.cos(1.3*i);
      const p = torso(t).add(new V(r*Math.sin(a), -.04*Math.cos(a), r*Math.cos(a) - .017));
      return [p,torsoWeight(t),i===5 ? palette.facing : i<2 ? palette.hood : navy];
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.94 });
  mat.userData.illustrated = true;
  mat.userData.fineGlyphs = ninja;
  const body = new THREE.SkinnedMesh(g, mat);
  if (cut === 'jinwoo') {
    // The split skirt keeps its thigh weights. Add wind in bind space before skinning.
    const rest = pos.slice(coatStart * 3, coatEnd * 3);
    const attr = g.getAttribute('position');
    body.userData.billow = (time: number, speed: number) => {
      for (let i = 0; i < rest.length; i += 3) {
        const drop = Math.max(0, hips.y - rest[i + 1]);
        if (!drop) continue;
        const wave = Math.sin(4.3 * time - 8 * drop + 5 * rest[i]);
        const sail = drop * drop;
        attr.setXYZ(coatStart + i / 3, rest[i] + sail * (0.17 * wave + Math.sign(rest[i]) * 0.20),
          rest[i + 1] + sail * (0.56 * speed + 0.055 * wave), rest[i + 2] - sail * (0.1 + 0.73 * speed));
      }
      attr.needsUpdate = true;
      g.computeVertexNormals();
    };
  }
  body.name = cut ? cut + '-traje' : 'jin-traje';
  body.userData.part = cut ? 'body-' + cut : 'body-monarca';
  body.bind(skeleton, new THREE.Matrix4());
  body.frustumCulled = false;
  body.visible = false;
  return body;
}
