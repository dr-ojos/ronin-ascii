// Jin's VRoid head with a sculpted fallback, mounted in the hero rig's head units.
import * as THREE from 'three';
import { headAsset, jinHeadAsset } from './assets';
import { realHead } from './real-head';

const TAU = 2 * Math.PI;
const V = THREE.Vector3;
/** Compact roots, swept layers and loose tips following the head's curved surface. */
function sweptHair() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const root = new THREE.Color(0x161923);
  const shade = new THREE.Color(0x1d2431);
  const light = new THREE.Color(0x48586d);
  const tint = new THREE.Color();
  const mix = THREE.MathUtils.lerp;

  function scalp(angle: number, pitch: number, lift: number) {
    const r = Math.sin(pitch);
    const crown = Math.sin(pitch * 2) * (0.057 * Math.sin(3.1 * angle + 0.7) + 0.043 * Math.sin(5.2 * angle));
    return new V(
      0.07 * Math.cos(pitch) + (1.91 + lift + crown) * Math.sin(angle) * r,
      2.04 + (2.08 + lift * 0.7) * Math.cos(pitch) + crown * 0.8,
      -0.075 + (2.13 + lift + crown) * Math.cos(angle) * r,
    );
  }

  function patch(rows: number, cols: number, sample: (t: number, u: number) => void) {
    const start = positions.length / 3;
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        sample(row / rows, col / cols);
        if (row < rows && col < cols) {
          const p = start + row * (cols + 1) + col,
            q = p + cols + 1;
          indices.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    }
  }

  // The short base stops above the visible fringe. Long sections overlap it from the crown down.
  patch(24, 72, (t, u) => {
    const angle = (u - 0.5) * TAU;
    const front = Math.max(0, Math.cos(angle));
    const temple = 0.13 * Math.exp(-((Math.abs(angle) - 1.44) ** 2) / 0.15);
    const edge = 0.039 * Math.sin(angle * 9) + 0.030 * Math.sin(angle * 15 + 0.5);
    const pitch = t * (1.92 - 0.68 * front - temple + edge * (1 - front));
    const point = scalp(angle, pitch, 0.017 + t * 0.035);
    const grain = 0.12 + 0.1 * Math.sin(angle * 28 + t * 4.1);
    tint.copy(root).lerp(shade, grain * Math.sin(Math.PI * 0.8 * t));
    positions.push(point.x, point.y, point.z);
    colors.push(tint.r, tint.g, tint.b);
  });

  // Start angle/pitch, tip angle/pitch, width and bend of each lock. The longer fringe is off-centre.
  const locks: [number, number, number, number, number, number][] = [
    [-0.94, 0.6, -1.43, 1.72, 0.26, -0.04],
    [-0.65, 0.55, -1.09, 1.61, 0.29, -0.08],
    [-0.41, 0.38, -0.83, 1.58, 0.32, -0.11],
    [-0.22, 0.26, -0.58, 1.63, 0.34, -0.1],
    [0.06, 0.2, -0.31, 1.68, 0.32, -0.07],
    [0.19, 0.24, -0.06, 1.82, 0.34, -0.06],
    [0.31, 0.3, 0.22, 1.77, 0.31, 0.06],
    [0.52, 0.39, 0.44, 1.56, 0.32, 0.11],
    [0.68, 0.52, 0.7, 1.6, 0.29, 0.12],
    [0.87, 0.56, 0.95, 1.54, 0.29, 0.09],
    [1.08, 0.62, 1.24, 1.6, 0.26, 0.08],
    [1.34, 0.69, 1.50, 1.69, 0.29, 0.04],
    [1.57, 0.65, 1.72, 1.80, 0.29, 0.10],
    [1.82, 0.61, 2.03, 1.93, 0.27, 0.14],
    [2.02, 0.65, 2.35, 1.94, 0.25, 0.09],
    [-1.26, 0.65, -1.52, 1.73, 0.27, -0.04],
    [-1.52, 0.64, -1.77, 1.82, 0.26, -0.08],
    [-1.78, 0.65, -2.08, 1.91, 0.27, -0.10],
  ];

  for (const [angle0, pitch0, angle1, pitch1, width, bend] of locks) {
    patch(22, 10, (t, u) => {
      const span = Math.sin(Math.PI * t);
      const cross = 2 * u - 1;
      const across = (0.18 + 0.82 * Math.sin(Math.PI * t ** 0.83)) * (1 - t) ** 0.35;
      const angle = mix(angle0, angle1, t) + bend * span + cross * width * across;
      const pitch = mix(pitch0, pitch1, t) - 0.085 * cross * span;
      const roll = (1 - cross * cross) * span;
      const point = scalp(angle, pitch, 0.021 + 0.085 * t + 0.075 * roll);
      const band = Math.exp(-(((t - 0.41 + cross * 0.1) / 0.16) ** 2));
      const strand = Math.max(0, Math.sin(29 * u + t * 2 + angle0));
      tint.copy(root).lerp(shade, 0.3 + roll * 0.45);
      tint.lerp(light, band * (0.12 + 0.47 * strand ** 3) * (0.42 + 0.58 * roll));
      positions.push(point.x, point.y, point.z);
      colors.push(tint.r, tint.g, tint.b);
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  material.userData.illustrated = true;
  return new THREE.Mesh(geo, material);
}

export function buildJinHead() {
  const group = new THREE.Group();
  group.userData.part = 'head-monarca';
  if (jinHeadAsset) {
    const face = jinHeadAsset.clone();
    face.traverse((part) => {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!mesh.isMesh) return;
      const isHair = mesh.name === 'Hair';
      mesh.material.userData.asciiSkin = !isHair;
      mesh.material.userData.illustrated = true;
      mesh.material.userData.illustratedFace = mesh.name === 'AdultFace' || mesh.name === 'NeckAndCranium';
      const facialDetail = !isHair && !mesh.material.userData.illustratedFace;
      if (facialDetail) mesh.material.userData.noGlyphs = true;
    });
    group.add(face);
    return group;
  } else if (headAsset) {
    group.add(realHead({ hair: 0x171821, tint: 0xe7c8ae }).group);
  } else {
    const fallback = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0xad8269 }),
    );
    fallback.scale.set(1.55, 2.32, 1.63);
    fallback.position.y = 1.64;
    group.add(fallback);
  }
  group.add(sweptHair());
  return group;
}
