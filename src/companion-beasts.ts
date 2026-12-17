import * as THREE from 'three';
import { earGeo, getFurTextures, limbGeo, loftMesh, taperTube } from './beast-art';
import { ribbonLock } from './companion-art';
import { batchSculpt, glowAt } from './companion-shadow';
import { M } from './materials';
import { aura } from './companion-aura';
import { packRig, type WolfLook } from './wolf-pack-art';
import { wolfMotion } from './lycaon';
import { wolfMoves } from './wolf-moves';
import type { CompanionAnimInput } from './companion-models';

type V = [number, number, number];
const { sin, cos, PI, acos, atan2, hypot } = Math;
const { damp, clamp, smoothstep, lerp } = THREE.MathUtils;

function pivot(parent: THREE.Group, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
function loft(rows: [number, number, number, number, number][]) {
  return loftMesh(
    rows.map(([z, y, rx, ryTop, ryBot]) => ({ z, y, rx, ryTop, ryBot, square: 0.09 })),
    20
  );
}

const guardianLook: WolfLook = {
  species: 'wolf', guardian: true, coat: 0x263850, trim: 0x506983, saddle: 0x101a30, eye: 0xffffff,
};

export function guardianWolf(member: number) {
  const rig = packRig(guardianLook);
  const { root, update, dispose } = wolfMotion(rig, guardianLook, member);
  root.name = 'Lobo · sombra';
  aura.tint(rig.eyes, 'edge');
  if (rig.markings) aura.tint(rig.markings);
  for (const x of [-1, 1]) glowAt(rig.head, x * .158, .06, .225, .2);
  let move = 0, time = member * 1.7;
  return {
    root, dispose, coat: rig.coat,
    update(dt: number, o: CompanionAnimInput) {
      time += dt;
      const state = o.state === 'dive' ? 'idle' : o.state;
      const u = o.attackProg ?? 0;
      const bite = state === 'windup' ? smoothstep(u, .35, 1) : state === 'strike' ? 1 - smoothstep(u, .1, 1) : 0;
      const side = (o.attackStyle ?? member) % 2 ? 1 : -1;
      move = damp(move, state === 'idle' ? o.moving : 0, 12, dt);
      update(dt, {
        state, moving: move, speed: o.speed, progress: u, move: wolfMoves.bite,
        look: clamp((o.turnRate ?? 0) * .023, -.27, .27) + .12 * side * bite + .11 * sin(time * 1.36) * (1 - move) * (1 - bite),
      });
      rig.ears.forEach((ear, i) => {
        const twitch = .13 * Math.pow(Math.max(0, sin(time * 4.8 + i)), 8);
        ear.rotation.x = twitch - .37 * bite - .13 * move;
        ear.rotation.z = (i ? -1 : 1) * (.14 * bite + .055 * sin(time * 2.9 + i));
      });
    },
  };
}

export function shadowLion(member: number) {
  const root = new THREE.Group();
  root.name = 'León · sombra';
  const body = pivot(root),
    mantle = pivot(body, 0, 1.08, 0.54);
  const head = pivot(mantle, 0, 0.07, 0.305);
  const jaw = pivot(head, 0, -0.055, 0.066);
  const tail = pivot(body, 0, 0.89, -0.655);
  body.userData.flame = mantle.userData.flame = tail.userData.flame = true;

  const fur = getFurTextures('wolf');
  const coat = M(0x263850, { map: fur.map, roughness: 0.88 });
  const mane = M(0x1b2e48, { map: fur.map, bumpMap: fur.bump, bumpScale: 0.009 });
  const silver = M(0x506983, { map: fur.map });
  const obsidian = M(0x060b18, { roughness: 0.42 });
  const neon = aura.tint(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const core = aura.tint(new THREE.MeshBasicMaterial({ toneMapped: false }), 'edge');
  coat.userData.flame = true;
  head.userData.flame = true;
  const geometries = new Set<THREE.BufferGeometry>();
  const sphere = new THREE.SphereGeometry(1, 14, 10);
  function mesh(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, pos: V, scale: V = [1, 1, 1], rot: V = [0, 0, 0]) {
    geometries.add(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    g.add(m);
    return m;
  }
  function streak(g: THREE.Group, path: V[], width: number, mat: THREE.Material = neon, tip = 0.001) {
    mesh(g, taperTube(path, width, tip, 6, 10), mat, [0, 0, 0]);
  }

  mesh(
    body,
    loft([
      [-0.76, 0.84, 0.11, 0.13, 0.12],
      [-0.61, 0.84, 0.21, 0.21, 0.19],
      [-0.42, 0.86, 0.23, 0.22, 0.22],
      [-0.16, 0.85, 0.18, 0.2, 0.14],
      [0.09, 0.83, 0.223, 0.23, 0.21],
      [0.32, 0.83, 0.272, 0.285, 0.29],
      [0.51, 0.86, 0.246, 0.28, 0.29],
      [0.66, 0.92, 0.18, 0.18, 0.26],
    ]),
    coat,
    [0, 0, 0],
    [1.17, 1, 1]
  );
  mesh(mantle, sphere, coat, [0, -0.08, -0.03], [0.36, 0.395, 0.36], [-0.38, 0, 0]);

  // Stagger the roots and lengths of the mantle. The long chest locks hang downward,
  // while the crown sweeps back over the shoulder blades.
  const locks = pivot(mantle);
  locks.userData.flame = true;
  const lock = ribbonLock(
    [
      [0, 0, 0],
      [0, 0.08, -0.075],
      [0.015, 0.128, -0.21],
      [0, 0.152, -0.38],
      [0.033, 0.21, -0.52],
    ],
    0.176,
    0.087,
    [0, 1, 0],
    10,
    7
  );
  const rows = 3;
  for (let j = 0; j < rows; j++) {
    const n = 21 - j * 2;
    for (let i = 0; i < n; i++) {
      const a = ((i + j * 0.43) * 2 * PI) / n;
      const r = 0.31 - j * 0.036;
      const top = Math.max(0, cos(a)),
        chest = Math.max(0, -cos(a));
      const len = 0.94 * (1 + 0.35 * top - 0.2 * j + 0.16 * sin(i * 17));
      const base: V = [sin(a) * r, cos(a) * r - 0.026, 0.015 + j * 0.123];
      const scale: V = [1.32, 1.33 + chest * 0.55 - j * 0.115, len];
      const rot: V = [0, 0.093 * sin(i * 4.5), -a];
      mesh(locks, lock, (i + j) % 3 ? mane : coat, base, scale, rot);
      if ((i + j) % 4 === 1) {
        const wisp = pivot(locks, ...base);
        wisp.rotation.set(...rot);
        wisp.scale.set(...scale);
        streak(
          wisp,
          [
            [0.015, 0.125, -0.15],
            [0.011, 0.162, -0.27],
            [0.008, 0.168, -0.39],
            [0.033, 0.21, -0.52],
          ],
          0.008
        );
      }
    }
  }

  // Long canine bridge versus a broad feline maxilla with split whisker pads.
  mesh(
    head,
    loft([
      [-0.16, 0.035, 0.112, 0.132, 0.132],
      [-0.04, 0.047, 0.187, 0.17, 0.149],
      [0.094, 0.036, 0.17, 0.142, 0.12],
      [0.185, 0.009, 0.118, 0.095, 0.081],
      [0.265, -0.013, 0.089, 0.069, 0.054],
      [0.362, -0.02, 0.066, 0.049, 0.046],
    ]),
    coat,
    [0, 0, 0]
  );
  head.scale.set(1.33, 1.24, 0.85);
  const snout = 0.349;
  mesh(head, sphere, obsidian, [0, -0.002, snout], [0.074, 0.037, 0.042]);
  mesh(
    jaw,
    loft([
      [-0.05, 0, 0.1, 0.06, 0.067],
      [0.105, -0.014, 0.083, 0.034, 0.048],
      [0.26, -0.018, 0.056, 0.017, 0.03],
    ]),
    mane,
    [0, -0.014, 0]
  );
  // The deep cheek flares frame the short feline muzzle.
  const ears: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    mesh(head, sphere, coat, [s * 0.056, -0.043, 0.287], [0.064, 0.051, 0.079]);
    streak(
      head,
      [
        [s * 0.057, 0.058, 0.252],
        [s * 0.096, 0.026, 0.243],
        [s * 0.132, -0.021, 0.19],
      ],
      0.007
    );
    streak(
      head,
      [
        [s * 0.16, 0.014, 0.15],
        [s * 0.225, -0.06, 0.045],
        [s * 0.259, -0.164, -0.053],
      ],
      0.012
    );
    streak(
      mantle,
      [
        [s * 0.17, 0.274, 0.295],
        [s * 0.303, 0.29, 0.144],
        [s * 0.382, 0.325, -0.061],
      ],
      0.009
    );
    streak(
      mantle,
      [
        [s * 0.185, -0.192, 0.285],
        [s * 0.294, -0.314, 0.121],
        [s * 0.361, -0.395, -0.075],
      ],
      0.012
    );
    const ear = pivot(head, s * 0.124, 0.144, 0.046);
    mesh(ear, earGeo(0.134, 0.143, 0.088, true), coat, [0, 0, 0]);
    streak(
      ear,
      [
        [s * 0.044, 0.034, 0.003],
        [s * 0.028, 0.11, -0.013],
        [0, 0.137, -0.03],
      ],
      0.009
    );
    ears.push(ear);
    mesh(head, sphere, obsidian, [s * 0.112, 0.072, 0.163], [0.068, 0.038, 0.05], [0, s * 0.66, s * 0.37]);
    mesh(head, sphere, neon, [s * 0.122, 0.072, 0.199], [0.051, 0.016, 0.024], [0, s * 0.7, s * 0.38]);
    glowAt(head, s * 0.134, 0.078, 0.225, 0.205);
    mesh(head, sphere, core, [s * 0.128, 0.073, 0.213], [0.024, 0.011, 0.011], [0, s * 0.7, s * 0.38]);
    streak(
      head,
      [
        [s * 0.038, 0.096, 0.203],
        [s * 0.113, 0.123, 0.152],
        [s * 0.168, 0.141, 0.066],
        [s * 0.196, 0.127, -0.02],
      ],
      0.031,
      mane,
      0.002
    );
    streak(
      head,
      [
        [s * 0.066, 0.121, 0.188],
        [s * 0.118, 0.157, 0.106],
        [s * 0.146, 0.165, 0.047],
      ],
      0.009
    );
    streak(
      head,
      [
        [s * 0.157, 0.047, 0.153],
        [s * 0.183, 0.014, 0.073],
        [s * 0.192, -0.046, 0.021],
      ],
      0.012
    );
    for (let j = 0; j < 3; j++) {
      mesh(
        head,
        lock,
        j === 1 ? silver : coat,
        [s * 0.136, 0.06 - j * 0.047, 0.099],
        [0.8, 0.7, 0.54 + j * 0.068],
        [-0.4, -s * 0.12, -s * (1.86 + j * 0.22)]
      );
    }
    streak(
      head,
      [
        [s * 0.062, -0.047, 0.285],
        [s * 0.067, -0.096, 0.281],
        [s * 0.06, -0.139, 0.257],
      ],
      0.018,
      silver
    );
  }
  streak(
    head,
    [
      [0, 0.193, 0.028],
      [0, 0.173, 0.112],
      [0, 0.109, 0.188],
    ],
    0.014,
    neon
  );

  // Articulate the tail in two sections, with a tall sickle of hair only on the wolf.
  const tip = pivot(tail, 0, -0.241, -0.446);
  const radius = 0.044;
  streak(
    tail,
    [
      [0, 0, 0],
      [0, -0.086, -0.21],
      [0, -0.241, -0.448],
    ],
    radius,
    coat,
    radius * 0.82
  );
  streak(
    tip,
    [
      [0, 0, 0],
      [0, -0.14, -0.284],
      [0.02, -0.114, -0.48],
      [0.05, 0.041, -0.633],
      [0.08, 0.155, -0.648],
    ],
    0.038,
    mane,
    0.024
  );
  for (let i = 0; i < 5; i++) mesh(tip, lock, i === 2 ? neon : coat, [0.08, 0.102, -0.636], [0.38, 0.31, 0.45], [1.9, 0, i * 1.26]);
  const legs: {
    hip: THREE.Group;
    knee: THREE.Group;
    hock: THREE.Group;
    paw: THREE.Group;
    front: boolean;
    s: number;
    z: number;
    a: number;
    b: number;
    c: number;
  }[] = [];
  for (const s of [-1, 1])
    for (const front of [true, false]) {
      const x = s * 0.213,
        z = front ? 0.405 : -0.513;
      const hip = pivot(body, x, 0.822, z);
      const a = front ? 0.414 : 0.407,
        b = front ? 0.362 : 0.331,
        c = front ? 0.098 : 0.211;
      const knee = pivot(hip, 0, -a),
        hock = pivot(knee, 0, -b),
        paw = pivot(hock, 0, -c);
      const mass = 1.2;
      mesh(hip, limbGeo(a + 0.11, 0.132, 0.115, 0.074, 0.28), coat, [0, -0.136, 0], [mass, 1, mass]);
      mesh(hip, sphere, coat, [0, 0.036, -0.03], [0.12 * mass, 0.173, 0.15 * mass], [-0.28, 0, 0]);
      mesh(knee, limbGeo(b + 0.035, 0.079, 0.062, 0.044), coat, [0, -b * 0.49, 0], [mass, 1, mass]);
      mesh(hock, limbGeo(c + 0.045, 0.054, 0.047, 0.049), coat, [0, -c * 0.42, 0], [mass, 1, mass]);
      mesh(hock, sphere, mane, [0, 0, 0], [0.057, 0.069, 0.063]);
      mesh(paw, sphere, coat, [0, -0.009, 0.031], [0.087 * mass, 0.064, 0.105 * mass]);
      for (let i = -1; i <= 1; i++) {
        const dx = i * 0.051 * mass;
        mesh(paw, sphere, mane, [dx, -0.027, 0.113 * mass], [0.036 * mass, 0.042, 0.057]);
        streak(
          paw,
          [
            [dx, -0.021, 0.134 * mass],
            [dx, -0.025, 0.166 * mass],
            [dx, -0.053, 0.19 * mass],
          ],
          0.01,
          silver
        );
      }
      streak(
        knee,
        [
          [s * 0.063 * mass, -0.04, 0.039],
          [s * 0.06 * mass, -0.145, 0.028],
          [s * 0.046 * mass, -0.29, 0],
        ],
        0.01
      );
      legs.push({ hip, knee, hock, paw, front, s, z, a, b, c });
    }
  const freeBatches = batchSculpt(root);
  let time = member * 1.7,
    phase = member * 2.13,
    move = 0,
    gallop = 0,
    turn = 0;
  return {
    root,
    update(dt: number, o: CompanionAnimInput) {
      time += dt;
      move = damp(move, o.moving, 12, dt);
      gallop = damp(gallop, Math.max(o.sprinting ?? 0, smoothstep(o.speed, 6.2, 10)), 8, dt);
      turn = damp(turn, clamp((o.turnRate ?? 0) * 0.06, -0.4, 0.4), 9, dt);
      phase += dt * move * Math.min(18, (2 * PI * o.speed) / lerp(2.26, 3.65, gallop));
      const p = o.attackProg ?? 0;
      const wind = o.state === 'windup',
        strike = o.state === 'strike';
      const crouch = wind ? sin(PI * smoothstep(p, 0, 1)) : 0;
      const drive = wind ? smoothstep(p, 0.62, 1) : strike ? 1 - smoothstep(p, 0.07, 1) : 0;
      const side = (o.attackStyle ?? member) % 2 ? 1 : -1;
      const breath = 0.011 * sin(2.68 * time);
      const spring = move * lerp(-0.037 * cos(2 * phase), 0.072 * cos(phase - 0.6), gallop);
      body.position.set(0.023 * move * sin(phase), breath + spring - 0.122 * crouch + 0.155 * drive, 0.19 * drive - 0.09 * crouch);
      body.rotation.set(
        0.094 * crouch - 0.132 * drive + gallop * move * 0.095 * sin(phase),
        side * drive * 0.23,
        -turn * 0.3
      );
      mantle.rotation.set(-body.rotation.x * 0.74 + 0.042 * sin(time * 2.2) + 0.145 * crouch, turn * 0.62, -body.rotation.z * 0.5);
      head.rotation.set(
        -0.025 + 0.06 * move * cos(phase) + 0.12 * drive,
        0.155 * sin(time * 1.36) * (1 - move) * (1 - drive) + turn * 0.28,
        -0.14 * side * drive
      );
      jaw.rotation.x = 0.073 + 0.062 * move + breath * 2 + 0.53 * crouch + 0.51 * drive;
      ears.forEach((e, i) =>
        e.rotation.set(
          -0.125 - 0.46 * drive - 0.26 * crouch + 0.11 * Math.pow(Math.max(0, sin(time * 4.8 + i)), 8),
          0,
          (i ? -1 : 1) * 0.32
        )
      );
      locks.rotation.set(0.04 * sin(time * 3) + move * 0.094 * sin(phase - 0.71) - 0.15 * drive, -0.41 * turn, 0.033 * cos(time * 2.1));
      tail.rotation.set(-0.15 + 0.37 * move + 0.1 * sin(time * 2.6), 0.24 * sin(time * 2.1) - turn, 0);
      tip.rotation.set(0.23 * sin(time * 2.6 - 0.95) - 0.14 * drive, 0.43 * sin(time * 2.1 - 1.07) - turn * 0.72, 0);
      // Diagonal trot blends into a leading/trailing pair at speed. Solve the elbow
      // and stifle in opposite directions after subtracting the length of the pastern.
      for (const { hip, knee, hock, paw, front, s, z, a, b, c } of legs) {
        const trot = front === s > 0 ? 0 : PI;
        const run = (front ? 0 : PI) + (s > 0 ? 0.33 : -0.33);
        const ph = phase + trot + gallop * atan2(sin(run - trot), cos(run - trot));
        const swing = move * Math.max(0, -sin(ph)),
          reach = move * cos(ph);
        const lead = front && s === side;
        hip.position.z = z + 0.073 * reach;
        hip.position.y = 0.818 + 0.044 * swing;
        const ankle = (front ? -0.14 : -0.52) + 0.44 * swing - 0.25 * reach;
        const lift = swing * (0.195 + 0.105 * gallop) + drive * (front ? (lead ? 0.57 : 0.33) : 0.084);
        const forward =
          (front ? 0.033 : -0.048) +
          s * 0.046 * (1 - move) +
          reach * (0.292 + 0.114 * gallop) +
          drive * (front ? (lead ? 0.68 : 0.44) : -0.32) +
          0.087 * crouch;
        const y =
          hip.position.y + body.position.y - 0.07 - lift - z * body.rotation.x + hip.position.x * body.rotation.z - c * cos(ankle);
        const dz = forward + c * sin(ankle);
        const dist = clamp(hypot(y, dz), Math.abs(a - b) + 0.001, a + b - 0.001);
        const bend = (front ? 1 : -1) * acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
        hip.rotation.x = -atan2(dz, y) + bend - body.rotation.x;
        hip.rotation.z = s * (0.03 + (lead ? 0.32 * drive : 0));
        knee.rotation.x = (front ? -1 : 1) * acos(clamp((dist * dist - a * a - b * b) / (2 * a * b), -1, 1));
        hock.rotation.x = ankle - hip.rotation.x - knee.rotation.x - body.rotation.x;
        paw.rotation.x = -ankle + 0.46 * swing + 0.25 * drive;
      }
    },
    dispose() {
      freeBatches();
      geometries.forEach((g) => g.dispose());
      for (const m of [coat, mane, silver, obsidian, neon, core]) m.dispose();
    },
  };
}
