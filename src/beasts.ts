import * as THREE from 'three';
import { M } from './materials';
import { mangaFinish } from './manga-art';
import { quality } from './quality';
import { addFurShells, createCrystalMaterial, crystalBladeGeo, crystalLoft, crystalShardGeo, crystalTimeUniform, earGeo, furLockGeo, getFurTextures, limbGeo, loftMesh, taperTube } from './beast-art';
import type { EnemyModel } from './types';

type Species = 'wolf' | 'bear' | 'boar' | 'spider' | 'scorpion';
export interface BeastLook {
  species: Species; coat: number; trim: number; eye: number; alpha?: boolean; thunder?: boolean;
  /** wolves: colour of the dark back saddle (mane top, hackles, tail tip); defaults to a darkened coat */
  saddle?: number;
}

function withWhiteColors(g: THREE.BufferGeometry) {
  const c = new Float32Array(g.attributes.position.count * 3).fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// Shared primitives (shadow ring + small eye/nostril/dewclaw accents)
const SPHERE = withWhiteColors(new THREE.SphereGeometry(1, 12, 9));
const CONE = withWhiteColors(new THREE.ConeGeometry(1, 1, 6));
const RING = new THREE.RingGeometry(0.85, 1.05, 28).rotateX(-Math.PI / 2);

// ------------------------------------------------------------ Cached sculpted geometries per species

const wolfGeo = {
  torso: loftMesh([
    { z: -0.68, y: 0.79, rx: 0.13, ryTop: 0.13, ryBot: 0.11, shadeTop: 0.78, shadeSide: 0.94, shadeBot: 0.80 },
    { z: -0.46, y: 0.82, rx: 0.20, ryTop: 0.17, ryBot: 0.15, shadeTop: 0.78, shadeSide: 1.00, shadeBot: 0.84 },
    { z: -0.18, y: 0.81, rx: 0.145, ryTop: 0.155, ryBot: 0.115, botPinch: 0.25, shadeTop: 0.80, shadeSide: 1.00, shadeBot: 0.92 },
    { z:  0.14, y: 0.82, rx: 0.215, ryTop: 0.185, ryBot: 0.245, botPinch: 0.45, shadeTop: 0.76, shadeSide: 1.00, shadeBot: 0.96 },
    { z:  0.40, y: 0.86, rx: 0.23, ryTop: 0.215, ryBot: 0.22, topPinch: 0.35, botPinch: 0.40, shadeTop: 0.74, shadeSide: 0.98, shadeBot: 0.98 },
    { z:  0.57, y: 0.87, rx: 0.155, ryTop: 0.15, ryBot: 0.14, shadeTop: 0.80, shadeSide: 0.98, shadeBot: 1.02 }
  ], 14),
  neck: loftMesh([
    { z: 0.44, y: 0.88, rx: 0.175, ryTop: 0.175, ryBot: 0.16, topPinch: 0.25, shadeTop: 0.76, shadeSide: 0.96, shadeBot: 1.02 },
    { z: 0.60, y: 0.97, rx: 0.15, ryTop: 0.155, ryBot: 0.14, topPinch: 0.25, shadeTop: 0.78, shadeSide: 0.98, shadeBot: 1.04 },
    { z: 0.74, y: 1.05, rx: 0.125, ryTop: 0.125, ryBot: 0.11, shadeTop: 0.82, shadeSide: 1.00, shadeBot: 1.00 }
  ], 12),
  skull: loftMesh([
    { z: -0.10, y:  0.04, rx: 0.14, ryTop: 0.13, ryBot: 0.10, shadeTop: 0.82, shadeSide: 0.98, shadeBot: 0.92 },
    { z:  0.04, y:  0.06, rx: 0.178, ryTop: 0.145, ryBot: 0.105, topPinch: 0.18, square: 0.16, shadeTop: 0.80, shadeSide: 1.00, shadeBot: 0.96 },
    { z:  0.16, y:  0.035, rx: 0.125, ryTop: 0.105, ryBot: 0.068, topPinch: 0.22, shadeTop: 0.82, shadeSide: 0.98, shadeBot: 0.94 },
    { z:  0.29, y:  0.015, rx: 0.082, ryTop: 0.068, ryBot: 0.042, topPinch: 0.15, shadeTop: 0.86, shadeSide: 1.00, shadeBot: 0.92 },
    { z:  0.40, y:  0.008, rx: 0.056, ryTop: 0.046, ryBot: 0.028, shadeTop: 0.84, shadeSide: 0.96, shadeBot: 0.90 }
  ], 12),
  jaw: loftMesh([
    { z: 0.00, y: 0.00, rx: 0.088, ryTop: 0.030, ryBot: 0.042, shadeTop: 0.75, shadeSide: 0.92, shadeBot: 0.96 },
    { z: 0.14, y: -0.008, rx: 0.064, ryTop: 0.024, ryBot: 0.034, shadeTop: 0.78, shadeSide: 0.96, shadeBot: 0.98 },
    { z: 0.28, y: -0.005, rx: 0.042, ryTop: 0.020, ryBot: 0.025, shadeTop: 0.82, shadeSide: 0.98, shadeBot: 0.96 }
  ], 10),
  ear: earGeo(0.24, 0.135, 0.065, false),
  innerEar: earGeo(0.17, 0.075, 0.026, false),
  fang: taperTube([[0, 0, 0], [0, -0.028, 0.004], [0, -0.052, 0.002]], 0.014, 0.002, 6, 6),
  maneLock: furLockGeo(0.32, 0.14, 0.095, 0.24),
  alphaManeLock: furLockGeo(0.44, 0.18, 0.125, 0.30),
  cheekRuff: furLockGeo(0.21, 0.10, 0.068, 0.18),
  hackle: furLockGeo(0.26, 0.11, 0.09, 0.36),
  upperFront: limbGeo(0.42, 0.102, 0.078, 0.058, 0.14),
  lowerFront: limbGeo(0.40, 0.056, 0.046, 0.040, 0.06),
  upperBack: limbGeo(0.44, 0.128, 0.092, 0.062, 0.22),
  lowerBack: limbGeo(0.42, 0.058, 0.046, 0.040, 0.08),
  paw: loftMesh([
    { z: -0.05, y: 0.032, rx: 0.048, ryTop: 0.032, ryBot: 0.028 },
    { z:  0.03, y: 0.030, rx: 0.062, ryTop: 0.034, ryBot: 0.028, square: 0.25 },
    { z:  0.11, y: 0.024, rx: 0.052, ryTop: 0.024, ryBot: 0.022 }
  ], 10),
  claw: taperTube([[0, 0, 0], [0, -0.006, 0.026], [0, -0.020, 0.042]], 0.009, 0.002, 5, 5),
  tail: taperTube(
    [[0, 0, 0], [0, -0.08, -0.18], [0, -0.22, -0.40], [0, -0.26, -0.60], [0, -0.19, -0.76]],
    0.06, 0.015, 9, 14,
    t => 0.048 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.085
  )
};

// Antlers sweep back from the brows. Shared meshes keep repeated packs lightweight.
const stormHorn = taperTube([[.085,.112,.1],[.23,.22,.08],[.31,.4,-.06],[.27,.58,-.19],[.22,.66,-.32]], .068,.001,9,16);
const stormFork = taperTube([[.28,.32,0],[.38,.38,.02],[.44,.54,.054]], .031,.001);
const stormBolt = taperTube([[.1,.115,.156],[.195,.175,.042],[.169,.202,.014],[.25,.224,.039],[.3,.356,-.03]], .014,.004,5,18);
const stormQuill = taperTube([[0,0,0],[0,.19,-.06],[0,.30,-.22]], .077,.002,6,8);

const bearGeo = {
  torso: loftMesh([
    { z: -0.84, y: 0.99, rx: 0.34, ryTop: 0.27, ryBot: 0.25, square: 0.22, shadeTop: 0.80, shadeSide: 0.96, shadeBot: 0.76 },
    { z: -0.54, y: 1.03, rx: 0.44, ryTop: 0.33, ryBot: 0.39, square: 0.25, shadeTop: 0.80, shadeSide: 1.00, shadeBot: 0.74 },
    { z: -0.16, y: 1.04, rx: 0.47, ryTop: 0.36, ryBot: 0.45, square: 0.26, shadeTop: 0.82, shadeSide: 1.00, shadeBot: 0.72 },
    { z:  0.26, y: 1.13, rx: 0.48, ryTop: 0.44, ryBot: 0.41, topPinch: 0.22, square: 0.28, shadeTop: 0.76, shadeSide: 0.98, shadeBot: 0.76 },
    { z:  0.64, y: 1.09, rx: 0.39, ryTop: 0.30, ryBot: 0.34, square: 0.22, shadeTop: 0.78, shadeSide: 0.98, shadeBot: 0.80 },
    { z:  0.88, y: 1.11, rx: 0.28, ryTop: 0.24, ryBot: 0.22, shadeTop: 0.82, shadeSide: 0.96, shadeBot: 0.84 }
  ], 16),
  skull: loftMesh([
    { z: -0.14, y:  0.04, rx: 0.245, ryTop: 0.23, ryBot: 0.19, square: 0.18, shadeTop: 0.82, shadeSide: 0.98, shadeBot: 0.86 },
    { z:  0.04, y:  0.055, rx: 0.29, ryTop: 0.245, ryBot: 0.195, square: 0.24, shadeTop: 0.80, shadeSide: 1.00, shadeBot: 0.88 },
    { z:  0.19, y:  0.015, rx: 0.20, ryTop: 0.16, ryBot: 0.115, shadeTop: 0.84, shadeSide: 0.98, shadeBot: 0.92 },
    { z:  0.34, y: -0.01, rx: 0.14, ryTop: 0.11, ryBot: 0.075, square: 0.15, shadeTop: 0.88, shadeSide: 1.00, shadeBot: 0.92 },
    { z:  0.45, y: -0.015, rx: 0.105, ryTop: 0.082, ryBot: 0.055, shadeTop: 0.86, shadeSide: 0.96, shadeBot: 0.88 }
  ], 14),
  jaw: loftMesh([
    { z: 0.00, y: 0.00, rx: 0.145, ryTop: 0.048, ryBot: 0.072 },
    { z: 0.16, y: -0.01, rx: 0.11, ryTop: 0.040, ryBot: 0.058 },
    { z: 0.30, y: -0.005, rx: 0.082, ryTop: 0.032, ryBot: 0.044 }
  ], 10),
  ear: earGeo(0.165, 0.165, 0.075, true),
  innerEar: earGeo(0.105, 0.10, 0.028, true),
  fang: taperTube([[0, 0, 0], [0, -0.038, 0.005], [0, -0.072, 0.002]], 0.020, 0.004, 6, 6),
  shagLock: furLockGeo(0.36, 0.21, 0.13, 0.22),
  upperFront: limbGeo(0.50, 0.205, 0.175, 0.145, 0.14),
  lowerFront: limbGeo(0.46, 0.152, 0.135, 0.122, 0.10),
  upperBack: limbGeo(0.50, 0.225, 0.185, 0.145, 0.18),
  lowerBack: limbGeo(0.46, 0.148, 0.132, 0.118, 0.08),
  paw: loftMesh([
    { z: -0.10, y: 0.056, rx: 0.118, ryTop: 0.056, ryBot: 0.052, square: 0.25 },
    { z:  0.04, y: 0.054, rx: 0.142, ryTop: 0.060, ryBot: 0.052, square: 0.32 },
    { z:  0.17, y: 0.044, rx: 0.132, ryTop: 0.046, ryBot: 0.042, square: 0.25 }
  ], 12),
  claw: taperTube([[0, 0, 0], [0, 0.005, 0.055], [0, -0.036, 0.105]], 0.017, 0.003, 6, 7),
  tail: furLockGeo(0.24, 0.17, 0.14, -0.22)
};

const boarGeo = {
  torso: loftMesh([
    { z: -0.66, y: 0.62, rx: 0.19, ryTop: 0.16, ryBot: 0.14, shadeTop: 0.78, shadeSide: 0.94, shadeBot: 0.78 },
    { z: -0.38, y: 0.67, rx: 0.26, ryTop: 0.22, ryBot: 0.22, topPinch: 0.15, shadeTop: 0.78, shadeSide: 0.98, shadeBot: 0.80 },
    { z: -0.02, y: 0.71, rx: 0.31, ryTop: 0.27, ryBot: 0.29, topPinch: 0.25, shadeTop: 0.76, shadeSide: 1.00, shadeBot: 0.76 },
    { z:  0.34, y: 0.76, rx: 0.34, ryTop: 0.32, ryBot: 0.31, topPinch: 0.38, square: 0.22, shadeTop: 0.72, shadeSide: 0.98, shadeBot: 0.78 },
    { z:  0.58, y: 0.71, rx: 0.26, ryTop: 0.25, ryBot: 0.24, topPinch: 0.32, shadeTop: 0.76, shadeSide: 0.96, shadeBot: 0.82 }
  ], 14),
  skull: loftMesh([
    { z: -0.08, y:  0.04, rx: 0.23, ryTop: 0.22, ryBot: 0.19, topPinch: 0.30, shadeTop: 0.76, shadeSide: 0.96, shadeBot: 0.84 },
    { z:  0.10, y:  0.02, rx: 0.205, ryTop: 0.18, ryBot: 0.155, topPinch: 0.26, shadeTop: 0.78, shadeSide: 0.98, shadeBot: 0.86 },
    { z:  0.28, y: -0.03, rx: 0.135, ryTop: 0.115, ryBot: 0.088, topPinch: 0.16, shadeTop: 0.84, shadeSide: 1.00, shadeBot: 0.88 },
    { z:  0.44, y: -0.065, rx: 0.095, ryTop: 0.084, ryBot: 0.062, shadeTop: 0.86, shadeSide: 1.00, shadeBot: 0.90 },
    { z:  0.54, y: -0.078, rx: 0.088, ryTop: 0.078, ryBot: 0.060, shadeTop: 0.88, shadeSide: 0.98, shadeBot: 0.90 }
  ], 14),
  snoutDisc: new THREE.CylinderGeometry(0.086, 0.092, 0.045, 14).rotateX(Math.PI / 2),
  jaw: loftMesh([
    { z: 0.02, y: 0.00, rx: 0.135, ryTop: 0.040, ryBot: 0.062 },
    { z: 0.20, y: -0.022, rx: 0.096, ryTop: 0.032, ryBot: 0.048 },
    { z: 0.38, y: -0.036, rx: 0.064, ryTop: 0.024, ryBot: 0.034 }
  ], 10),
  ear: earGeo(0.22, 0.16, 0.06, false),
  innerEar: earGeo(0.15, 0.095, 0.024, false),
  // Dramatic sweeping lower ivory tusks (defenders) and upper curled whetters
  lowerTuskL: taperTube([[0, 0, 0], [0.065, 0.02, 0.045], [0.135, 0.105, 0.072], [0.155, 0.235, 0.055]], 0.032, 0.004, 8, 12),
  lowerTuskR: taperTube([[0, 0, 0], [-0.065, 0.02, 0.045], [-0.135, 0.105, 0.072], [-0.155, 0.235, 0.055]], 0.032, 0.004, 8, 12),
  upperTuskL: taperTube([[0, 0, 0], [0.052, -0.01, 0.025], [0.095, 0.048, 0.028], [0.082, 0.105, 0.010]], 0.024, 0.005, 7, 10),
  upperTuskR: taperTube([[0, 0, 0], [-0.052, -0.01, 0.025], [-0.095, 0.048, 0.028], [-0.082, 0.105, 0.010]], 0.024, 0.005, 7, 10),
  crestLock: furLockGeo(0.26, 0.105, 0.11, 0.44),
  cheekBristle: furLockGeo(0.20, 0.085, 0.06, 0.16),
  upperFront: limbGeo(0.32, 0.118, 0.092, 0.068, 0.14),
  lowerFront: limbGeo(0.30, 0.064, 0.052, 0.045, 0.06),
  upperBack: limbGeo(0.33, 0.128, 0.094, 0.066, 0.18),
  lowerBack: limbGeo(0.30, 0.062, 0.049, 0.043, 0.08),
  hoofToe: loftMesh([
    { z: -0.03, y: 0.036, rx: 0.022, ryTop: 0.038, ryBot: 0.034 },
    { z:  0.03, y: 0.030, rx: 0.024, ryTop: 0.032, ryBot: 0.028 },
    { z:  0.075, y: 0.020, rx: 0.015, ryTop: 0.020, ryBot: 0.018 }
  ], 8),
  tail: taperTube(
    [[0, 0, 0], [0, -0.05, -0.10], [0, -0.15, -0.17], [0, -0.25, -0.19]],
    0.022, 0.012, 6, 9
  ),
  tailTuft: furLockGeo(0.13, 0.055, 0.055, -0.35)
};

const scorpionGeo = {
  // Broad, low, menacing hexagonal prosoma + tapered mesosoma under-carapace
  carapace: crystalLoft([
    { z: -0.74, y: 0.40, rx: 0.14, ryTop: 0.11, ryBot: 0.08, topPinch: 0.25, shadeTop: 0.85, shadeSide: 0.96, shadeBot: 0.72 },
    { z: -0.46, y: 0.42, rx: 0.30, ryTop: 0.17, ryBot: 0.11, topPinch: 0.22, square: 0.20, shadeTop: 0.94, shadeSide: 1.04, shadeBot: 0.76 },
    { z: -0.10, y: 0.44, rx: 0.41, ryTop: 0.21, ryBot: 0.13, topPinch: 0.18, square: 0.28, shadeTop: 1.00, shadeSide: 1.08, shadeBot: 0.78 },
    { z:  0.26, y: 0.43, rx: 0.39, ryTop: 0.19, ryBot: 0.12, topPinch: 0.26, square: 0.26, shadeTop: 1.02, shadeSide: 1.08, shadeBot: 0.80 },
    { z:  0.52, y: 0.39, rx: 0.24, ryTop: 0.12, ryBot: 0.08, topPinch: 0.32, shadeTop: 1.06, shadeSide: 1.10, shadeBot: 0.84 }
  ], 8),
  // Inner bioluminescent crystal energy core peeking between dorsal armor plates
  energyCore: crystalLoft([
    { z: -0.58, y: 0.48, rx: 0.12, ryTop: 0.09, ryBot: 0.04 },
    { z: -0.12, y: 0.54, rx: 0.25, ryTop: 0.14, ryBot: 0.06 },
    { z:  0.34, y: 0.51, rx: 0.20, ryTop: 0.11, ryBot: 0.05 }
  ], 6),
  // Sculpted overlapping beveled dorsal tergite armor plates
  plate: crystalLoft([
    { z: -0.09, y: 0.00, rx: 0.30, ryTop: 0.095, ryBot: 0.02, topPinch: 0.42, square: 0.22 },
    { z:  0.00, y: 0.025, rx: 0.38, ryTop: 0.11, ryBot: 0.02, topPinch: 0.36, square: 0.25 },
    { z:  0.09, y: 0.00, rx: 0.28, ryTop: 0.065, ryBot: 0.015, topPinch: 0.32 }
  ], 8),
  // Front ocular brow shield & articulated chelicerae mandibles
  brow: crystalLoft([
    { z: 0.00, y: 0.00, rx: 0.18, ryTop: 0.075, ryBot: 0.02, topPinch: 0.35 },
    { z: 0.12, y: -0.01, rx: 0.14, ryTop: 0.055, ryBot: 0.015, topPinch: 0.40 }
  ], 6),
  chelicera: crystalBladeGeo([[0, 0, 0], [0.02, -0.02, 0.09], [-0.02, -0.04, 0.16]], 0.036, 0.006, 5, 6),
  dorsalSpike: crystalShardGeo(0.32, 0.056, 6),
  sideSpike: crystalShardGeo(0.22, 0.040, 5),
  // 6-segment armored metasoma (tail) segment with beveled dorsal keel
  tailSeg: crystalLoft([
    { z:  0.03, y: 0, rx: 0.092, ryTop: 0.082, ryBot: 0.070, topPinch: 0.35, square: 0.18 },
    { z: -0.11, y: 0.01, rx: 0.108, ryTop: 0.095, ryBot: 0.078, topPinch: 0.42, square: 0.22 },
    { z: -0.25, y: 0, rx: 0.080, ryTop: 0.070, ryBot: 0.060, topPinch: 0.30 }
  ], 6),
  tailSpike: crystalShardGeo(0.18, 0.032, 5),
  // Faceted teardrop Venom Bulb (telson) & wicked long curved crystal stinger (aculeus)
  telson: crystalLoft([
    { z:  0.02, y: 0, rx: 0.078, ryTop: 0.074, ryBot: 0.066 },
    { z: -0.11, y: 0.015, rx: 0.138, ryTop: 0.126, ryBot: 0.102, topPinch: 0.22 },
    { z: -0.25, y: -0.01, rx: 0.062, ryTop: 0.056, ryBot: 0.048 }
  ], 8),
  stinger: crystalBladeGeo([[0, 0, 0], [0, 0.05, -0.15], [0, 0.20, -0.29], [0, 0.39, -0.31], [0, 0.48, -0.22]], 0.052, 0.004, 6, 12),
  // Massive 3-jointed crusher pedipalps (muscular arm + huge beveled manus + serrated crystal claws)
  armSeg: crystalLoft([
    { z: 0.00, y: 0, rx: 0.082, ryTop: 0.074, ryBot: 0.066, square: 0.18 },
    { z: 0.17, y: 0, rx: 0.106, ryTop: 0.092, ryBot: 0.080, square: 0.24 },
    { z: 0.34, y: 0, rx: 0.082, ryTop: 0.074, ryBot: 0.064 }
  ], 6),
  pincerPalm: crystalLoft([
    { z: 0.00, y: 0, rx: 0.115, ryTop: 0.098, ryBot: 0.085, square: 0.22 },
    { z: 0.16, y: 0.01, rx: 0.205, ryTop: 0.145, ryBot: 0.118, square: 0.32, topPinch: 0.22 },
    { z: 0.34, y: 0, rx: 0.148, ryTop: 0.108, ryBot: 0.090 }
  ], 8),
  clawOuterL: crystalBladeGeo([[0, 0, 0], [0.08, 0.01, 0.16], [0.06, 0.01, 0.34], [-0.07, 0.0, 0.48]], 0.070, 0.007, 6, 10),
  clawOuterR: crystalBladeGeo([[0, 0, 0], [-0.08, 0.01, 0.16], [-0.06, 0.01, 0.34], [0.07, 0.0, 0.48]], 0.070, 0.007, 6, 10),
  clawInnerL: crystalBladeGeo([[0, 0, 0], [-0.04, 0.0, 0.14], [-0.01, 0.0, 0.29], [0.09, 0.0, 0.40]], 0.052, 0.006, 6, 9),
  clawInnerR: crystalBladeGeo([[0, 0, 0], [0.04, 0.0, 0.14], [0.01, 0.0, 0.29], [-0.09, 0.0, 0.40]], 0.052, 0.006, 6, 9),
  clawTooth: crystalShardGeo(0.085, 0.020, 4),
  // Pro 3-segment sculpted arachnid crystal legs (femur -> knee+tibia -> tarsus claw foot)
  legFemurR: crystalBladeGeo([[0, 0, 0], [0.16, 0.14, 0], [0.34, 0.24, 0], [0.46, 0.24, 0]], 0.064, 0.042, 6, 7),
  legFemurL: crystalBladeGeo([[0, 0, 0], [-0.16, 0.14, 0], [-0.34, 0.24, 0], [-0.46, 0.24, 0]], 0.064, 0.042, 6, 7),
  legKnee: withWhiteColors(new THREE.OctahedronGeometry(0.058, 0)),
  legTibiaR: crystalBladeGeo([[0, 0, 0], [0.10, -0.14, 0], [0.18, -0.34, 0], [0.22, -0.46, 0]], 0.046, 0.028, 6, 7),
  legTibiaL: crystalBladeGeo([[0, 0, 0], [-0.10, -0.14, 0], [-0.18, -0.34, 0], [-0.22, -0.46, 0]], 0.046, 0.028, 6, 7),
  legTarsusR: crystalBladeGeo([[0, 0, 0], [0.07, -0.11, 0], [0.14, -0.22, 0]], 0.028, 0.006, 5, 5),
  legTarsusL: crystalBladeGeo([[0, 0, 0], [-0.07, -0.11, 0], [-0.14, -0.22, 0]], 0.028, 0.006, 5, 5)
};

// Sculpted Jorogumo / Tsuchigumo giant silk spider geometry
const spiderGeo = {
  // Swollen, organic, armored opisthosoma (abdomen) with dorsal ridge
  abdomen: loftMesh([
    { z: -1.16, y: 0.56, rx: 0.09, ryTop: 0.08, ryBot: 0.07, topPinch: 0.25, shadeTop: 0.72, shadeSide: 0.86, shadeBot: 0.68 },
    { z: -0.96, y: 0.65, rx: 0.30, ryTop: 0.26, ryBot: 0.22, topPinch: 0.18, shadeTop: 0.82, shadeSide: 0.98, shadeBot: 0.70 },
    { z: -0.66, y: 0.72, rx: 0.48, ryTop: 0.40, ryBot: 0.32, topPinch: 0.15, square: 0.14, shadeTop: 0.90, shadeSide: 1.05, shadeBot: 0.72 },
    { z: -0.34, y: 0.66, rx: 0.42, ryTop: 0.34, ryBot: 0.26, topPinch: 0.20, shadeTop: 0.86, shadeSide: 1.00, shadeBot: 0.74 },
    { z: -0.10, y: 0.56, rx: 0.17, ryTop: 0.14, ryBot: 0.12, shadeTop: 0.76, shadeSide: 0.90, shadeBot: 0.74 }
  ], 16),
  // Sculpted dorsal chitin carapace plates overlapping the abdomen
  abdPlate: loftMesh([
    { z: -0.13, y: 0.00, rx: 0.32, ryTop: 0.09, ryBot: 0.02, topPinch: 0.42, shadeTop: 0.95, shadeSide: 1.05, shadeBot: 0.80 },
    { z:  0.00, y: 0.03, rx: 0.38, ryTop: 0.11, ryBot: 0.02, topPinch: 0.36, shadeTop: 1.02, shadeSide: 1.08, shadeBot: 0.82 },
    { z:  0.12, y: 0.00, rx: 0.28, ryTop: 0.07, ryBot: 0.02, topPinch: 0.30, shadeTop: 0.92, shadeSide: 1.00, shadeBot: 0.78 }
  ], 12),
  // Glowing dorsal venom-silk sac crest
  venomMark: loftMesh([
    { z: -0.24, y: 0.00, rx: 0.05, ryTop: 0.03, ryBot: 0.01 },
    { z: -0.10, y: 0.02, rx: 0.16, ryTop: 0.055, ryBot: 0.01, topPinch: 0.35 },
    { z:  0.00, y: 0.015, rx: 0.07, ryTop: 0.035, ryBot: 0.01 },
    { z:  0.11, y: 0.02, rx: 0.14, ryTop: 0.05, ryBot: 0.01, topPinch: 0.35 },
    { z:  0.22, y: 0.00, rx: 0.04, ryTop: 0.025, ryBot: 0.01 }
  ], 10),
  // Armored prosoma (cephalothorax) with brow shield
  thorax: loftMesh([
    { z: -0.22, y: 0.00, rx: 0.20, ryTop: 0.15, ryBot: 0.11, topPinch: 0.22, shadeTop: 0.84, shadeSide: 0.98, shadeBot: 0.72 },
    { z: -0.02, y: 0.03, rx: 0.33, ryTop: 0.22, ryBot: 0.16, topPinch: 0.24, square: 0.22, shadeTop: 0.92, shadeSide: 1.05, shadeBot: 0.76 },
    { z:  0.20, y: 0.02, rx: 0.28, ryTop: 0.19, ryBot: 0.14, topPinch: 0.28, square: 0.18, shadeTop: 0.96, shadeSide: 1.04, shadeBot: 0.78 },
    { z:  0.34, y: -0.02, rx: 0.18, ryTop: 0.12, ryBot: 0.09, topPinch: 0.18, shadeTop: 0.90, shadeSide: 0.98, shadeBot: 0.78 }
  ], 14),
  // Curved venom fangs (chelicerae) and grasping pedipalps
  chelicera: loftMesh([
    { z: 0.00, y: 0.00, rx: 0.068, ryTop: 0.075, ryBot: 0.068 },
    { z: 0.08, y: -0.04, rx: 0.062, ryTop: 0.072, ryBot: 0.062 },
    { z: 0.13, y: -0.10, rx: 0.042, ryTop: 0.046, ryBot: 0.040 }
  ], 8),
  fangL: taperTube([[0, 0, 0], [0.025, -0.08, 0.045], [-0.015, -0.18, 0.035], [-0.055, -0.24, -0.01]], 0.032, 0.004, 7, 10),
  fangR: taperTube([[0, 0, 0], [-0.025, -0.08, 0.045], [0.015, -0.18, 0.035], [0.055, -0.24, -0.01]], 0.032, 0.004, 7, 10),
  pedipalpL: taperTube([[0, 0, 0], [0.11, 0.04, 0.14], [0.15, -0.03, 0.30], [0.08, -0.13, 0.38]], 0.038, 0.011, 7, 10),
  pedipalpR: taperTube([[0, 0, 0], [-0.11, 0.04, 0.14], [-0.15, -0.03, 0.30], [-0.08, -0.13, 0.38]], 0.038, 0.011, 7, 10),
  spinneret: taperTube([[0, 0, 0], [0, -0.02, -0.10], [0, -0.05, -0.20]], 0.044, 0.012, 7, 8),
  spine: taperTube([[0, 0, 0], [0, 0.07, -0.03], [0, 0.15, -0.09]], 0.026, 0.003, 6, 7),
  // Sculpted multi-jointed arachnid leg segments (femur arches up & out, tibia+tarsus sweeps down to razor tip)
  legFemurR: taperTube([[0, 0, 0], [0.22, 0.22, 0.01], [0.46, 0.36, 0.0], [0.62, 0.38, -0.01]], 0.068, 0.046, 8, 10, t => 0.056 + Math.sin(t * Math.PI) * 0.024),
  legFemurL: taperTube([[0, 0, 0], [-0.22, 0.22, 0.01], [-0.46, 0.36, 0.0], [-0.62, 0.38, -0.01]], 0.068, 0.046, 8, 10, t => 0.056 + Math.sin(t * Math.PI) * 0.024),
  legTibiaR: taperTube([[0, 0, 0], [0.16, -0.18, 0.0], [0.28, -0.52, 0.0], [0.34, -0.92, 0.0]], 0.048, 0.008, 7, 12, t => THREE.MathUtils.lerp(0.048, 0.007, Math.pow(t, 0.78))),
  legTibiaL: taperTube([[0, 0, 0], [-0.16, -0.18, 0.0], [-0.28, -0.52, 0.0], [-0.34, -0.92, 0.0]], 0.048, 0.008, 7, 12, t => THREE.MathUtils.lerp(0.048, 0.007, Math.pow(t, 0.78))),
  legKnee: withWhiteColors(new THREE.DodecahedronGeometry(0.064, 0))
};

// ------------------------------------------------------------ Helper builders

interface LegRig {
  joint: THREE.Group;
  lower?: THREE.Group;
  foot?: THREE.Group;
  side: number;
  front: boolean;
  phase: number;
  baseUpperX: number;
  baseLowerX: number;
  baseY: number;
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0, y = 0, z = 0,
  rx = 0, ry = 0, rz = 0
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function addClovenHoof(parent: THREE.Object3D, mat: THREE.Material, y: number) {
  const hoof = new THREE.Group();
  hoof.position.set(0, y, 0.012);
  addMesh(hoof, boarGeo.hoofToe, mat, -0.022, 0, 0, 0, -0.08, 0);
  addMesh(hoof, boarGeo.hoofToe, mat,  0.022, 0, 0, 0,  0.08, 0);
  // Dewclaws at the back of the fetlock
  part(hoof, CONE, mat, -0.024, 0.055, -0.038, 0.014, 0.040, 0.014).rotation.x = 2.55;
  part(hoof, CONE, mat,  0.024, 0.055, -0.038, 0.014, 0.040, 0.014).rotation.x = 2.55;
  parent.add(hoof);
}

/** Animated directly in the game so quadrupeds and spiders keep sculpted silhouettes in 3D and ASCII. */
export function createBeast(look: BeastLook): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  let jaw: THREE.Group | null = null;
  root.add(body);
  body.add(head, tail);

  const bear = look.species === 'bear';
  const boar = look.species === 'boar';
  const spider = look.species === 'spider';
  const scorpion = look.species === 'scorpion';
  const alpha = !!look.alpha;

  const fur = (spider || scorpion) ? null : getFurTextures(bear ? 'bear' : boar ? 'boar' : 'wolf');
  const bumpScale = bear ? 0.028 : boar ? 0.032 : 0.020;

  const coat = M(look.coat, {
    roughness: bear ? 0.94 : boar ? 0.92 : 0.88,
    vertexColors: !(spider || scorpion),
    ...(fur ? { map: fur.map, bumpMap: fur.bump, bumpScale } : {})
  });
  const trim = M(look.trim, {
    roughness: 0.86,
    vertexColors: !(spider || scorpion),
    ...(fur ? { map: fur.map, bumpMap: fur.bump, bumpScale: bumpScale * 0.85 } : {})
  });
  // Rich dark accent derived from coat for dorsal crest, stockings, muzzle mask, and inner ears
  const darkTint = look.saddle !== undefined ? new THREE.Color(look.saddle) : new THREE.Color(look.coat).multiplyScalar(0.38);
  const dark = M(darkTint, { roughness: 0.86, ...(fur ? { map: fur.map } : {}) });
  const leather = M(0x1b171b, { roughness: 0.56, metalness: 0.08 });
  const mouth = M(0x2a1014, { roughness: 0.72 });
  const ivory = M(0xead9b5, { roughness: 0.34, metalness: 0.06 });
  ivory.userData.noGlyphs = true;
  const eyes = new THREE.MeshBasicMaterial({ color: look.eye });

  // Crystal materials (only used by crystal scorpions; disposed alongside other mats)
  const extraMats: THREE.Material[] = [];
  const flashMats: THREE.MeshStandardMaterial[] = [coat, trim, dark];
  const tailSegs: THREE.Group[] = [];
  const pincers: { arm: THREE.Group; forearm: THREE.Group; finger: THREE.Group; side: number }[] = [];
  const spiderFangs: { g: THREE.Group; side: number }[] = [];
  const spiderPalps: { g: THREE.Group; side: number }[] = [];
  let spiderGlowMat: THREE.MeshStandardMaterial | null = null;
  let crystalGlowMat: THREE.MeshPhysicalMaterial | null = null;
  let stingerHalo: THREE.Mesh | null = null;
  let storm: THREE.MeshStandardMaterial | undefined;
  let crystalBaseEmissive: THREE.Color | null = null;

  const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  ring.position.y = 0.048;
  root.add(ring);

  const legs: LegRig[] = [];
  const addLeg = (x: number, y: number, z: number, side: number, front: boolean, phase: number, baseUpperX = 0, baseLowerX = 0, baseY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.x = baseUpperX;
    g.rotation.y = baseY;
    body.add(g);
    const rig: LegRig = { joint: g, side, front, phase, baseUpperX, baseLowerX, baseY };
    legs.push(rig);
    return rig;
  };

  if (scorpion) {
    // ======================== PRO CRYSTAL SCORPION (Escorpión de Cristal) ========================
    const crystalBase = new THREE.Color(look.coat);
    // 3-tier prismatic crystal palette: deep obsidian-sapphire armor, iridescent quartz facets, radiant venom core
    const crystalCore = createCrystalMaterial({
      color: new THREE.Color(0x0d2038).lerp(crystalBase, 0.35),
      emissive: crystalBase.clone().multiplyScalar(0.24),
      rimColor: 0x72f6ff,
      iridColor: 0xa66eff,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.34,
      fresnelPower: 2.2,
      fresnelGain: 1.05
    });
    const crystalFacet = createCrystalMaterial({
      color: look.trim,
      emissive: crystalBase.clone().multiplyScalar(0.42),
      rimColor: 0xd8ffff,
      iridColor: 0xc280ff,
      emissiveIntensity: 0.65,
      roughness: 0.05,
      metalness: 0.16,
      transparent: true,
      opacity: 0.82,
      fresnelPower: 2.0,
      fresnelGain: 1.35
    });
    crystalFacet.userData.noGlyphs = true;

    crystalGlowMat = createCrystalMaterial({
      color: 0xf0ffff,
      emissive: crystalBase.clone(),
      rimColor: 0xffffff,
      iridColor: 0x62f2ff,
      emissiveIntensity: 1.25,
      roughness: 0.03,
      metalness: 0.12,
      fresnelPower: 1.8,
      fresnelGain: 1.5
    });
    crystalGlowMat.userData.noGlyphs = true;
    crystalBaseEmissive = crystalBase.clone();

    const stingerHaloMat = new THREE.MeshBasicMaterial({
      color: 0x7ef8ff, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending
    });
    stingerHaloMat.userData.noGlyphs = true;
    extraMats.push(crystalCore, crystalFacet, crystalGlowMat, stingerHaloMat);
    flashMats.push(crystalCore, crystalFacet);

    // Armored dark-sapphire obsidian carapace + glowing inner crystal energy core
    addMesh(body, scorpionGeo.carapace, crystalCore);
    addMesh(body, scorpionGeo.energyCore, crystalGlowMat);
    addMesh(body, scorpionGeo.brow, crystalFacet, 0, 0.54, 0.36, 0.18, 0, 0);

    // 6 overlapping beveled prismatic crystal tergite plates + twin-row dorsal crystal ridge
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const z = 0.34 - t * 0.90;
      const s = 1.06 - Math.abs(t - 0.38) * 0.42;
      const plate = addMesh(body, scorpionGeo.plate, i % 2 === 0 ? crystalFacet : crystalCore, 0, 0.56 - t * 0.04, z, -0.09, 0, 0);
      plate.scale.set(s, s, 0.92);
      const spike = addMesh(body, scorpionGeo.dorsalSpike, i % 2 === 0 ? crystalGlowMat : crystalFacet, 0, 0.62 - t * 0.04, z - 0.02, -0.78 - t * 0.20, 0, 0);
      spike.scale.setScalar(1.02 - t * 0.22);
    }

    for (const side of [-1, 1]) {
      // Median ocular tubercle eyes + 3 lateral jewel eyes
      part(body, SPHERE, eyes, side * 0.048, 0.575, 0.40, 0.028, 0.026, 0.026);
      part(body, SPHERE, eyes, side * 0.150, 0.515, 0.46, 0.022, 0.020, 0.020);
      part(body, SPHERE, eyes, side * 0.195, 0.495, 0.42, 0.018, 0.017, 0.017);
      // Articulated front crystal chelicerae mandibles
      addMesh(body, scorpionGeo.chelicera, crystalGlowMat, side * 0.065, 0.43, 0.48, 0.1, side * 0.15, 0);
      // Side crystal ridges along carapace flanks
      addMesh(body, scorpionGeo.sideSpike, crystalFacet, side * 0.37, 0.50,  0.14, -0.42, side * 0.98, 0);
      addMesh(body, scorpionGeo.sideSpike, crystalGlowMat, side * 0.38, 0.49, -0.14, -0.48, side * 1.05, 0);
      addMesh(body, scorpionGeo.sideSpike, crystalFacet, side * 0.31, 0.47, -0.40, -0.54, side * 1.12, 0);

      // Massive 3-jointed articulated crystal crusher pedipalps (pincers)
      const arm = new THREE.Group();
      arm.position.set(side * 0.26, 0.44, 0.44);
      arm.rotation.y = side * 0.42;
      body.add(arm);
      addMesh(arm, scorpionGeo.armSeg, crystalCore, 0, 0, 0, 0, side * 0.20, 0);
      addMesh(arm, scorpionGeo.sideSpike, crystalFacet, side * 0.08, 0.05, 0.16, -0.3, side * 0.9, 0).scale.setScalar(0.75);

      const forearm = new THREE.Group();
      forearm.position.set(side * 0.08, 0.01, 0.32);
      forearm.rotation.y = -side * 0.60;
      arm.add(forearm);
      addMesh(forearm, scorpionGeo.armSeg, crystalCore, 0, 0, 0);
      addMesh(forearm, scorpionGeo.pincerPalm, crystalFacet, 0, 0.01, 0.28);
      addMesh(forearm, scorpionGeo.dorsalSpike, crystalGlowMat, 0, 0.11, 0.40, -0.65, 0, 0).scale.setScalar(0.68);
      // Outer fixed crystal crusher blade + serrated inner teeth
      addMesh(forearm, side > 0 ? scorpionGeo.clawOuterL : scorpionGeo.clawOuterR, crystalFacet, side * 0.08, 0.01, 0.56);
      addMesh(forearm, scorpionGeo.clawTooth, crystalGlowMat, side * 0.04, 0.01, 0.72, 0, -side * 1.3, 0);
      // Articulated inner movable crystal blade
      const finger = new THREE.Group();
      finger.position.set(-side * 0.06, 0.01, 0.56);
      forearm.add(finger);
      addMesh(finger, side > 0 ? scorpionGeo.clawInnerL : scorpionGeo.clawInnerR, crystalGlowMat);
      addMesh(finger, scorpionGeo.clawTooth, crystalFacet, -side * 0.02, 0.01, 0.18, 0, side * 1.3, 0);
      pincers.push({ arm, forearm, finger, side });

      // 4 pairs of pro 3-segment sculpted crystal arachnid legs (femur -> knee/tibia -> tarsus claw)
      const legLayout: [number, number, number][] = [
        [ 0.30,  0.52, 0.94],  // pair 1 (front, angled forward)
        [ 0.10,  0.16, 1.02],  // pair 2 (mid-front)
        [-0.12, -0.20, 1.08],  // pair 3 (mid-rear)
        [-0.36, -0.56, 1.15]   // pair 4 (hind, longest bracing leg)
      ];
      for (let i = 0; i < 4; i++) {
        const [zLeg, yawBase, legScale] = legLayout[i];
        const baseY = side * yawBase;
        const rig = addLeg(side * 0.28, 0.43, zLeg, side, i < 2, i * 1.57 + (side > 0 ? 0 : Math.PI), 0, 0, baseY);
        rig.joint.scale.setScalar(legScale);

        // Segment 1: Beveled arched femur rising up & out to (side*0.46, +0.24, 0)
        addMesh(rig.joint, side > 0 ? scorpionGeo.legFemurR : scorpionGeo.legFemurL, crystalCore);

        // Segment 2: Articulated patella knee jewel + tapered translucent tibia descending to (side*0.22, -0.46, 0)
        const lower = new THREE.Group();
        lower.position.set(side * 0.46, 0.24, 0);
        rig.joint.add(lower);
        rig.lower = lower;
        addMesh(lower, scorpionGeo.legKnee, crystalGlowMat, 0, 0, 0, 0.3, 0.4, 0.2);
        addMesh(lower, side > 0 ? scorpionGeo.legTibiaR : scorpionGeo.legTibiaL, crystalFacet);

        // Segment 3: Articulated tarsus ankle & razor crystal claw foot planting cleanly on ground
        const foot = new THREE.Group();
        foot.position.set(side * 0.22, -0.46, 0);
        lower.add(foot);
        rig.foot = foot;
        addMesh(foot, side > 0 ? scorpionGeo.legTarsusR : scorpionGeo.legTarsusL, crystalGlowMat);
      }
    }

    // 6-segment articulated overhead crystal metasoma (tail) + glowing venom telson & long curved stinger
    tail.position.set(0, 0.46, -0.68);
    let parentSeg: THREE.Object3D = tail;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      if (i > 0) seg.position.set(0, 0, -0.23);
      seg.rotation.x = i === 0 ? 0.58 : 0.42;
      parentSeg.add(seg);
      const s = 1.06 - i * 0.075;
      const m = addMesh(seg, scorpionGeo.tailSeg, i % 2 === 0 ? crystalCore : crystalFacet);
      m.scale.setScalar(s);
      // Glowing dorsal crystal spine on every tail segment
      const sp = addMesh(seg, scorpionGeo.tailSpike, crystalGlowMat, 0, 0.075 * s, -0.10, 0.82, 0, 0);
      sp.scale.setScalar(s);
      tailSegs.push(seg);
      parentSeg = seg;
    }
    const telsonGroup = new THREE.Group();
    telsonGroup.position.set(0, 0, -0.22);
    telsonGroup.rotation.x = 0.22;
    parentSeg.add(telsonGroup);
    addMesh(telsonGroup, scorpionGeo.telson, crystalFacet);
    addMesh(telsonGroup, scorpionGeo.stinger, crystalGlowMat, 0, 0, -0.20);
    // Glowing stinger charge halo (flares dramatically during stinger windup & whip-strike!)
    stingerHalo = new THREE.Mesh(SPHERE, stingerHaloMat);
    stingerHalo.position.set(0, 0.34, -0.44);
    stingerHalo.scale.setScalar(0.16);
    telsonGroup.add(stingerHalo);
    tailSegs.push(telsonGroup);
  } else if (spider) {
    // ======================== GIANT SILK SPIDER (Araña de Seda / Jorōgumo) ========================
    const chitinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(look.coat).multiplyScalar(0.88),
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
      vertexColors: true
    });
    const plateMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(look.coat).multiplyScalar(0.54),
      roughness: 0.34,
      metalness: 0.28,
      clearcoat: 0.8,
      clearcoatRoughness: 0.18,
      vertexColors: true
    });
    const jointMat = new THREE.MeshPhysicalMaterial({
      color: look.trim,
      roughness: 0.42,
      metalness: 0.18,
      clearcoat: 0.55,
      vertexColors: true
    });
    spiderGlowMat = new THREE.MeshStandardMaterial({
      color: 0xff5a36,
      emissive: new THREE.Color(0xd92838),
      emissiveIntensity: 1.05,
      roughness: 0.3,
      metalness: 0.1
    });
    const fangMat = new THREE.MeshPhysicalMaterial({
      color: 0x16121a,
      emissive: new THREE.Color(0x280810),
      roughness: 0.16,
      metalness: 0.45,
      clearcoat: 1.0
    });
    extraMats.push(chitinMat, plateMat, jointMat, spiderGlowMat, fangMat);
    flashMats.push(chitinMat, plateMat, jointMat);

    // Sculpted bulbous abdomen + overlapping chitin plates + pulsing crimson hourglass venom crest
    addMesh(body, spiderGeo.abdomen, chitinMat);
    addMesh(body, spiderGeo.abdPlate, plateMat, 0, 1.01, -0.44, 0.12, 0, 0).scale.set(0.95, 1, 1);
    addMesh(body, spiderGeo.abdPlate, plateMat, 0, 1.06, -0.68, -0.05, 0, 0).scale.set(1.12, 1.08, 1.08);
    addMesh(body, spiderGeo.abdPlate, plateMat, 0, 0.97, -0.90, -0.26, 0, 0).scale.set(0.84, 0.92, 0.92);
    addMesh(body, spiderGeo.venomMark, spiderGlowMat, 0, 1.12, -0.66, -0.06, 0, 0);

    // Dorsal chitin spines along the abdomen flanks
    for (let i = 0; i < 3; i++) {
      const z = -0.42 - i * 0.22;
      const y = 0.98 + (i === 1 ? 0.05 : -0.02);
      for (const side of [-1, 1]) {
        const sp = addMesh(body, spiderGeo.spine, plateMat, side * (0.28 + (i === 1 ? 0.08 : 0)), y, z, -0.25, side * 0.25, -side * 0.55);
        sp.scale.setScalar(i === 1 ? 1.18 : 0.9);
      }
    }

    // Articulated rear silk spinnerets
    tail.position.set(0, 0.56, -1.12);
    for (const side of [-1, 1]) {
      addMesh(tail, spiderGeo.spinneret, jointMat, side * 0.065, -0.01, 0, 0.1, side * 0.24, 0);
    }

    // Armored cephalothorax (prosoma)
    head.position.set(0, 0.56, 0.22);
    addMesh(head, spiderGeo.thorax, plateMat);
    addMesh(head, spiderGeo.spine, chitinMat, 0, 0.21, -0.02, -0.35, 0, 0).scale.setScalar(0.85);

    // 8-eye arachnid cluster (2 huge fierce front eyes, 2 medium outer eyes, 4 smaller upper eyes)
    for (const side of [-1, 1]) {
      part(head, SPHERE, eyes, side * 0.068, 0.058, 0.335, 0.046, 0.044, 0.036);   // primary anterior median
      part(head, SPHERE, eyes, side * 0.148, 0.052, 0.305, 0.031, 0.030, 0.025);   // anterior lateral
      part(head, SPHERE, eyes, side * 0.112, 0.105, 0.295, 0.023, 0.022, 0.020);   // posterior median
      part(head, SPHERE, eyes, side * 0.188, 0.090, 0.255, 0.020, 0.020, 0.018);   // posterior lateral

      // Articulated chelicera + curved venomous fang
      const fangGroup = new THREE.Group();
      fangGroup.position.set(side * 0.082, -0.02, 0.27);
      head.add(fangGroup);
      addMesh(fangGroup, spiderGeo.chelicera, chitinMat);
      addMesh(fangGroup, side > 0 ? spiderGeo.fangR : spiderGeo.fangL, fangMat, 0, -0.08, 0.11);
      spiderFangs.push({ g: fangGroup, side });

      // Articulated sensory pedipalp
      const palpGroup = new THREE.Group();
      palpGroup.position.set(side * 0.18, -0.01, 0.22);
      head.add(palpGroup);
      addMesh(palpGroup, side > 0 ? spiderGeo.pedipalpR : spiderGeo.pedipalpL, jointMat);
      spiderPalps.push({ g: palpGroup, side });

      // 8 sculpted, double-jointed arachnid legs with armored knees & barbed spines
      const legConfigs: [number, number, number][] = [
        [0.34,  0.58, 1.12],  // front reach leg (longest)
        [0.18,  0.18, 1.00],  // mid-front
        [0.01, -0.22, 0.96],  // mid-rear
        [-0.16, -0.62, 1.08]  // hind bracing leg
      ];
      for (let i = 0; i < 4; i++) {
        const [zOff, yawBase, lenScale] = legConfigs[i];
        const baseY = side * yawBase;
        const rig = addLeg(side * 0.23, 0.56, zOff, side, i < 2, i * 1.55 + (side > 0 ? 0 : Math.PI), 0, 0, baseY);
        rig.joint.scale.setScalar(lenScale);

        // Upper femur (arches up & outward)
        addMesh(rig.joint, side > 0 ? spiderGeo.legFemurR : spiderGeo.legFemurL, chitinMat);
        // Femur barb spike
        const barb = addMesh(rig.joint, spiderGeo.spine, jointMat, side * 0.36, 0.30, 0, 0, 0, -side * 0.55);
        barb.scale.setScalar(0.55);

        // Articulated knee (patella + lower tibia/tarsus claw)
        const lower = new THREE.Group();
        lower.position.set(side * 0.62, 0.38, -0.01);
        rig.joint.add(lower);
        rig.lower = lower;

        addMesh(lower, spiderGeo.legKnee, jointMat);
        addMesh(lower, side > 0 ? spiderGeo.legTibiaR : spiderGeo.legTibiaL, plateMat);
      }
    }
  } else if (bear) {
    // ======================== BEAR (Higuma / Japanese Brown Bear) ========================
    addMesh(body, bearGeo.torso, coat);

    // Shaggy shoulder hump & neck ruff tufts
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      addMesh(body, bearGeo.shagLock, i < 2 ? dark : coat, 0, 1.50 - t * 0.16, 0.44 - t * 0.28, -0.12 - t * 0.10, 0, 0);
    }
    for (const side of [-1, 1]) {
      addMesh(body, bearGeo.shagLock, coat, side * 0.32, 1.32, 0.56, -0.12, side * 0.38, -side * 0.45);
      addMesh(body, bearGeo.shagLock, trim, side * 0.26, 0.94, 0.66,  0.18, side * 0.28, -side * 0.32);
      addMesh(body, bearGeo.shagLock, coat, side * 0.38, 1.24, 0.18, -0.05, side * 0.32, -side * 0.55);
    }

    // Broad bear head + articulated roaring jaw
    head.position.set(0, 1.16, 0.92);
    addMesh(head, bearGeo.skull, coat);
    // Lighter blunt muzzle bridge & jowl accents
    part(head, SPHERE, trim, 0, -0.015, 0.31, 0.132, 0.095, 0.155);
    // Broad leathery nose
    part(head, SPHERE, leather, 0, 0.012, 0.455, 0.072, 0.052, 0.044);

    jaw = new THREE.Group();
    jaw.position.set(0, -0.075, 0.08);
    head.add(jaw);
    addMesh(jaw, bearGeo.jaw, trim);
    part(jaw, SPHERE, mouth, 0, 0.018, 0.17, 0.088, 0.032, 0.13);

    for (const side of [-1, 1]) {
      // Heavy brow ridge & recessed dark eye socket
      part(head, SPHERE, dark, side * 0.145, 0.125, 0.22, 0.068, 0.036, 0.072).rotation.set(0.18, side * 0.25, -side * 0.22);
      part(head, SPHERE, leather, side * 0.148, 0.085, 0.235, 0.042, 0.034, 0.032);
      part(head, SPHERE, eyes, side * 0.154, 0.084, 0.256, 0.026, 0.020, 0.018);

      // Thick rounded cupped bear ears
      addMesh(head, bearGeo.ear, dark, side * 0.225, 0.20, -0.02, -0.08, side * 0.22, -side * 0.32);
      addMesh(head, bearGeo.innerEar, leather, side * 0.222, 0.215, 0.015, -0.08, side * 0.22, -side * 0.32);

      // Upper & lower curved fangs
      addMesh(head, bearGeo.fang, ivory, side * 0.074, -0.055, 0.34, 0.12, 0, side * 0.08);
      addMesh(jaw, bearGeo.fang, ivory, side * 0.064, 0.012, 0.23, Math.PI - 0.15, 0, -side * 0.08);

      // Massive front & rear articulated legs with 4 long curved bone claws
      for (const isFront of [true, false]) {
        const yHip = isFront ? 0.96 : 0.94;
        const zHip = isFront ? 0.44 : -0.58;
        const baseU = isFront ? 0.08 : -0.14;
        const baseL = isFront ? -0.10 : 0.18;
        const rig = addLeg(side * (isFront ? 0.35 : 0.34), yHip, zHip, side, isFront, isFront === (side > 0) ? 0 : Math.PI, baseU, baseL);

        addMesh(rig.joint, isFront ? bearGeo.upperFront : bearGeo.upperBack, coat, 0, -0.24, 0);
        if (isFront) addMesh(rig.joint, bearGeo.shagLock, coat, side * 0.04, -0.22, -0.06, -0.35, 0, -side * 0.2);

        const lower = new THREE.Group();
        lower.position.set(0, -0.45, isFront ? 0.02 : -0.04);
        lower.rotation.x = baseL;
        rig.joint.add(lower);
        rig.lower = lower;

        addMesh(lower, isFront ? bearGeo.lowerFront : bearGeo.lowerBack, dark, 0, -0.22, 0);
        addMesh(lower, bearGeo.paw, dark, 0, -0.45, 0.05);
        for (let c = 0; c < 4; c++) {
          const cx = (c - 1.5) * 0.058;
          addMesh(lower, bearGeo.claw, ivory, cx, -0.445, 0.195, 0.12, cx * 0.5, 0);
        }
      }
    }

    tail.position.set(0, 1.02, -0.82);
    addMesh(tail, bearGeo.tail, dark, 0, 0, 0, 0.35, 0, 0);
  } else if (boar) {
    // ======================== BOAR (Inoshishi / Japanese Wild Boar) ========================
    addMesh(body, boarGeo.torso, coat);

    // Dramatic swept-back ridge of coarse dorsal bristles from crown to rump
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const z = 0.54 - t * 1.08;
      const y = 0.94 + Math.sin(t * Math.PI * 0.85) * 0.12 - t * 0.18;
      const s = 1.15 - Math.abs(t - 0.28) * 0.55;
      const lock = addMesh(body, boarGeo.crestLock, dark, 0, y, z, -0.22 - t * 0.15, 0, 0);
      lock.scale.set(s * 0.95, s * 1.12, s * 1.05);
    }

    // Heavy wedge-shaped boar head held low as a battering ram
    head.position.set(0, 0.70, 0.56);
    addMesh(head, boarGeo.skull, coat);
    // Flat cartilaginous snout disc + two recessed dark nostrils
    addMesh(head, boarGeo.snoutDisc, leather, 0, -0.078, 0.555, 0.14, 0, 0);
    part(head, SPHERE, mouth, -0.032, -0.072, 0.576, 0.019, 0.023, 0.012);
    part(head, SPHERE, mouth,  0.032, -0.072, 0.576, 0.019, 0.023, 0.012);

    // Crown bristles continuing onto the forehead
    addMesh(head, boarGeo.crestLock, dark, 0, 0.20, 0.02, -0.35, 0, 0);

    jaw = new THREE.Group();
    jaw.position.set(0, -0.072, 0.06);
    head.add(jaw);
    addMesh(jaw, boarGeo.jaw, trim);
    part(jaw, SPHERE, mouth, 0, 0.005, 0.18, 0.062, 0.024, 0.14);

    for (const side of [-1, 1]) {
      // Heavy brow ridge + recessed fierce eyes
      part(head, SPHERE, dark, side * 0.148, 0.088, 0.17, 0.056, 0.030, 0.072).rotation.set(0.24, side * 0.28, -side * 0.30);
      part(head, SPHERE, leather, side * 0.152, 0.048, 0.185, 0.036, 0.028, 0.028);
      part(head, SPHERE, eyes, side * 0.162, 0.048, 0.204, 0.024, 0.018, 0.016);

      // Broad bristled ears
      addMesh(head, boarGeo.ear, dark, side * 0.175, 0.16, -0.04, -0.18, side * 0.38, -side * 0.42);
      addMesh(head, boarGeo.innerEar, trim, side * 0.172, 0.17, -0.01, -0.18, side * 0.38, -side * 0.42);

      // Coarse cheek bristles framing the tusks
      addMesh(head, boarGeo.cheekBristle, trim, side * 0.18, -0.05, 0.10, 0.12, side * 0.35, -side * 0.38);
      addMesh(head, boarGeo.cheekBristle, dark, side * 0.19, -0.09, 0.04, 0.18, side * 0.42, -side * 0.48);

      // Massive curved lower tusks (defenders) + upper whetters
      addMesh(jaw, side > 0 ? boarGeo.lowerTuskL : boarGeo.lowerTuskR, ivory, side * 0.078, -0.015, 0.25);
      addMesh(head, side > 0 ? boarGeo.upperTuskL : boarGeo.upperTuskR, ivory, side * 0.092, -0.068, 0.27);

      // Sturdy articulated boar legs ending in split cloven hooves
      for (const isFront of [true, false]) {
        const yHip = isFront ? 0.62 : 0.60;
        const zHip = isFront ? 0.32 : -0.42;
        const baseU = isFront ? 0.10 : -0.22;
        const baseL = isFront ? -0.14 : 0.28;
        const rig = addLeg(side * (isFront ? 0.23 : 0.21), yHip, zHip, side, isFront, isFront === (side > 0) ? 0 : Math.PI, baseU, baseL);

        addMesh(rig.joint, isFront ? boarGeo.upperFront : boarGeo.upperBack, coat, 0, -0.16, 0);

        const lower = new THREE.Group();
        lower.position.set(0, -0.30, isFront ? 0.02 : -0.05);
        lower.rotation.x = baseL;
        rig.joint.add(lower);
        rig.lower = lower;

        addMesh(lower, isFront ? boarGeo.lowerFront : boarGeo.lowerBack, trim, 0, -0.14, 0);
        addClovenHoof(lower, leather, -0.295);
      }
    }

    tail.position.set(0, 0.68, -0.65);
    addMesh(tail, boarGeo.tail, dark);
    addMesh(tail, boarGeo.tailTuft, dark, 0, -0.24, -0.19, 0.85, 0, 0);
  } else {
    // ======================== WOLF (Lobo Gris & Lobo Alfa) ========================
    addMesh(body, wolfGeo.torso, coat);
    addMesh(body, wolfGeo.neck, coat);

    // Layered shoulder mane / ruff & dorsal hackles (extra grand on Lobo Alfa)
    const maneGeo = alpha ? wolfGeo.alphaManeLock : wolfGeo.maneLock;
    const maneCount = alpha ? 11 : 8;
    for (let i = 0; i < maneCount; i++) {
      const a = (i / maneCount) * Math.PI * 2;
      const sx = Math.sin(a), cy = Math.cos(a);
      const isTop = cy > 0.25;
      const isChest = cy < -0.35;
      const mat = isTop ? (alpha && look.saddle === undefined ? trim : dark) : isChest ? trim : coat;
      const m = addMesh(
        body, maneGeo, mat,
        sx * (alpha ? 0.20 : 0.175),
        0.93 + cy * (alpha ? 0.16 : 0.14),
        0.52 - Math.abs(sx) * 0.06 + (isChest ? 0.06 : 0),
        cy * -0.32 - 0.12,
        sx * 0.42,
        -sx * 0.48
      );
      if (isChest) m.scale.set(1.05, 1.0, 1.12);
    }
    // Dorsal hackles along the withers
    for (let i = 0; i < (alpha ? 4 : 3); i++) {
      const h = addMesh(body, wolfGeo.hackle, alpha && look.saddle === undefined ? trim : dark, 0, 1.07 - i * 0.035, 0.42 - i * 0.16, -0.18 - i * 0.08, 0, 0);
      if (alpha) h.scale.setScalar(1.24);
    }

    // Predatory wolf head + articulated snarling jaw
    head.position.set(0, 1.06, 0.74);
    addMesh(head, wolfGeo.skull, coat);
    if (look.thunder) {
      storm = M(0x3bc7ff, { emissive: 0x4adfff, emissiveIntensity: 1.2, metalness: .32, roughness: .23 });
      extraMats.push(storm);
      for (const side of [-1,1]) {
        addMesh(head, stormHorn, dark).scale.x = side;
        addMesh(head, stormFork, storm).scale.x = side;
        addMesh(head, stormBolt, storm).scale.x = side;
        for (let k = 0; k < 5; k++) {
          const quill = addMesh(body, stormQuill, k % 2 ? dark : storm, .098*side, 1.055 - k*.045, .47 - k*.18, -.13, side*.4, -side*.67);
          quill.scale.setScalar(1.2-k*.14);
        }
        addMesh(head, wolfGeo.fang, storm, .062*side, -.009, .266).scale.set(1.65,2.6,1.7);
      }
      part(head, SPHERE, storm, 0,.14,.153,.023,.044,.025);
    }
    // Lighter muzzle underside & bridge accent
    part(head, SPHERE, trim, 0, -0.01, 0.26, 0.072, 0.044, 0.135);
    // Sharp black wolf nose pad
    part(head, SPHERE, leather, 0, 0.012, 0.412, 0.044, 0.032, 0.030);

    jaw = new THREE.Group();
    jaw.position.set(0, -0.042, 0.08);
    head.add(jaw);
    addMesh(jaw, wolfGeo.jaw, trim);
    part(jaw, SPHERE, mouth, 0, 0.014, 0.14, 0.048, 0.020, 0.11);

    for (const side of [-1, 1]) {
      // Sculpted fierce brow ridge + recessed eye socket + glowing almond eye
      part(head, SPHERE, dark, side * 0.098, 0.112, 0.15, 0.048, 0.022, 0.064).rotation.set(0.22, side * 0.26, -side * 0.28);
      part(head, SPHERE, leather, side * 0.104, 0.080, 0.165, 0.034, 0.024, 0.026);
      const eye = part(head, SPHERE, eyes, side * 0.110, 0.080, 0.180, 0.024, 0.015, 0.016);
      eye.rotation.set(0, side * 0.35, -side * 0.25);

      // Swept-back cheek ruffs
      addMesh(head, wolfGeo.cheekRuff, trim, side * 0.14, -0.01, 0.04, 0.08, side * 0.44, -side * 0.35);
      if (alpha) addMesh(head, wolfGeo.cheekRuff, coat, side * 0.155, 0.03, -0.01, -0.05, side * 0.48, -side * 0.25);

      // Tall pointed cupped wolf ears with dark inner hollows
      addMesh(head, wolfGeo.ear, coat, side * 0.118, 0.145, -0.02, -0.14, side * 0.18, -side * 0.24);
      addMesh(head, wolfGeo.innerEar, dark, side * 0.116, 0.158, 0.008, -0.14, side * 0.18, -side * 0.24);

      // Sharp upper & lower canines
      addMesh(head, wolfGeo.fang, ivory, side * 0.044, -0.025, 0.31, 0.12, 0, side * 0.06);
      addMesh(jaw, wolfGeo.fang, ivory, side * 0.038, 0.008, 0.21, Math.PI - 0.14, 0, -side * 0.06);

      // Articulated 2-segment digitigrade wolf legs with feathered elbows & clawed paws
      for (const isFront of [true, false]) {
        const yHip = isFront ? 0.80 : 0.79;
        const zHip = isFront ? 0.36 : -0.46;
        const baseU = isFront ? 0.14 : -0.26;
        const baseL = isFront ? -0.18 : 0.36;
        const rig = addLeg(side * 0.172, yHip, zHip, side, isFront, isFront === (side > 0) ? 0 : Math.PI, baseU, baseL);

        addMesh(rig.joint, isFront ? wolfGeo.upperFront : wolfGeo.upperBack, coat, 0, -0.20, 0);
        if (isFront) {
          const tuft = addMesh(rig.joint, wolfGeo.cheekRuff, trim, 0, -0.28, -0.05, -0.42, 0, 0);
          tuft.scale.set(0.7, 0.7, 0.8);
        }

        const lower = new THREE.Group();
        lower.position.set(0, -0.38, isFront ? 0.02 : -0.08);
        lower.rotation.x = baseL;
        rig.joint.add(lower);
        rig.lower = lower;

        // same pelt as the thigh: a colour change at the knee made the legs read as jointed toy parts
        addMesh(lower, isFront ? wolfGeo.lowerFront : wolfGeo.lowerBack, coat, 0, -0.19, 0);
        addMesh(lower, wolfGeo.paw, trim, 0, -0.395, 0.035);
        for (let c = 0; c < 3; c++) {
          addMesh(lower, wolfGeo.claw, leather, (c - 1) * 0.028, -0.39, 0.135);
        }
      }
    }

    // Sweeping bushy wolf tail
    tail.position.set(0, 0.84, -0.65);
    addMesh(tail, wolfGeo.tail, coat);
    const tip = part(tail, SPHERE, alpha && look.saddle === undefined ? trim : dark, 0, -0.20, -0.73, 0.055, 0.055, 0.10);
    tip.rotation.x = 0.45;
  }

  if (look.thunder) {
    // Widen the contact area at the shoulders and hocks, then bridge the seams with guard hairs.
    const pelt=[coat,trim,dark];
    for(const mat of pelt) mat.userData.titanSurface=true;
    root.traverse(obj=>{
      const geo=(obj as THREE.Mesh).geometry;
      if(geo===wolfGeo.upperFront || geo===wolfGeo.upperBack) obj.scale.setScalar(1.16);
      if(geo===wolfGeo.lowerFront || geo===wolfGeo.lowerBack) obj.scale.setScalar(1.13);
      if(geo===wolfGeo.paw) obj.scale.set(1.34,1.49,1.31);
    });
    if(quality!=='baja'){
      const fur=addFurShells(root,pelt,{length:.059,layers:quality==='alta'?8:5,density:3.4,droop:.49,minRadius:.15});
      for(const mat of fur) mat.userData.titanSurface=true;
      extraMats.push(...fur);
      flashMats.push(...fur);
    }
  }

  // companions decorate the beast (markings, tufts): give them the rig
  root.userData.rig = { body, head, tail, jaw, legs: legs.map(l => ({ joint: l.joint, lower: l.lower, front: l.front, side: l.side })) };

  // Apply the same manga rim light, form shading, and ASCII surface glyphs as the samurai & oni
  mangaFinish(root);

  let stride = Math.random() * Math.PI * 2, time = 0, pose = 0, smoothMove = 0;
  const allMats: THREE.Material[] = [coat, trim, dark, leather, mouth, ivory, eyes, ring.material, ...extraMats];

  return {
    root, ring,
    update(dt, { moving, speed, state }) {
      time += dt;
      smoothMove = THREE.MathUtils.damp(smoothMove, moving, 9, dt);
      stride += dt * Math.min(20, (spider || scorpion ? 2.5 : 4) + speed * (spider || scorpion ? 2.15 : bear ? 1.35 : 1.65));
      const wind = state === 'windup', strike = state === 'strike';
      pose = THREE.MathUtils.damp(pose, wind ? 1 : strike ? -1 : 0, 14, dt);

      if (storm) storm.emissiveIntensity = wind ? 2.8 + Math.sin(time * 29) : .68 + .26*Math.sin(time*5.2);
      const breathe = Math.sin(time * 3.1) * 0.014;
      const bounce = Math.abs(Math.sin(stride)) * smoothMove * (bear ? 0.06 : spider || scorpion ? 0.028 : 0.075);

      if (scorpion) {
        crystalTimeUniform.value = time;
        const coil = Math.max(0, pose);    // 0..1 windup coil back
        const whip = Math.max(0, -pose);   // 0..1 forward stinger whip-strike!
        body.position.y = breathe * 0.7 + bounce - coil * 0.06 + whip * 0.05;
        body.rotation.x = -coil * 0.14 + whip * 0.22;
        body.rotation.z = Math.sin(stride) * 0.048 * smoothMove;
        // Dramatic 6-segment overhead stinger whip-strike: coils HIGH & BACK on windup, WHIPS OVER HEAD on strike!
        const sway = Math.sin(time * 2.8) * 0.032;
        tailSegs.forEach((seg, i) => {
          const isTelson = i === tailSegs.length - 1;
          const base = i === 0 ? 0.58 : isTelson ? 0.22 : 0.42;
          const coilBack = coil * (i === 0 ? 0.30 : isTelson ? 0.35 : 0.24);
          const whipFwd = whip * (i === 0 ? 0.42 : isTelson ? 0.58 : 0.38);
          seg.rotation.x = base - coilBack + whipFwd + sway * (1 + i * 0.15);
        });
        tail.rotation.y = Math.sin(time * (2.2 + smoothMove * 2.5)) * (0.14 * (1 - whip));
        // Crusher pincers spread wide & brace on windup, snap aggressively on strike
        for (const p of pincers) {
          p.arm.rotation.y = p.side * (0.42 + coil * 0.36 - whip * 0.22 + Math.sin(time * 2.1 + p.side) * 0.04);
          p.arm.rotation.x = -coil * 0.24 + whip * 0.18;
          p.forearm.rotation.y = -p.side * (0.60 - coil * 0.18 + whip * 0.15);
          p.finger.rotation.y = p.side * (0.14 + coil * 0.44 - whip * 0.22 + Math.sin(time * 5.2) * 0.04);
        }
        // Pulsing crystalline glow in the stinger & venom bulb (flares intensely on stinger charge/strike!)
        if (crystalGlowMat && crystalBaseEmissive) {
          crystalGlowMat.emissiveIntensity = 1.1 + Math.sin(time * 4.2) * 0.22 + coil * 1.15 + whip * 1.4;
        }
        if (stingerHalo) {
          const hScale = 0.14 + coil * 0.26 + whip * 0.34 + Math.sin(time * 8) * 0.03;
          stingerHalo.scale.setScalar(hScale);
          (stingerHalo.material as THREE.MeshBasicMaterial).opacity = 0.25 + coil * 0.45 + whip * 0.55;
        }
      } else if (bear) {
        // Bear rears up powerfully on windup, slams down on strike
        const rear = Math.max(0, pose);
        body.position.y = breathe + bounce + rear * 0.34;
        body.rotation.x = pose * -0.62;
        head.rotation.x = -pose * -0.26 + Math.sin(time * 2.1) * 0.03;
      } else if (boar) {
        // Boar lowers its tusks to the earth on windup, thrusts upward on charge/strike
        body.position.y = breathe + bounce - Math.max(0, pose) * 0.10;
        body.rotation.x = pose * 0.16;
        head.rotation.x = pose * 0.34;
      } else if (!spider) {
        // Wolf crouches predatory on windup, lunges flat on strike
        body.position.y = breathe + bounce - Math.max(0, pose) * 0.14;
        body.rotation.x = pose * 0.14;
        head.rotation.x = -pose * 0.24 + Math.sin(time * 2.4) * 0.035;
      } else {
        // Spider rears its cephalothorax up menacingly on windup, snaps fangs & lunges on strike
        const rear = Math.max(0, pose);
        body.position.y = breathe * 1.1 + bounce * 0.85 + rear * 0.14 - Math.max(0, -pose) * 0.08;
        body.rotation.x = -rear * 0.26 + Math.max(0, -pose) * 0.16;
        body.rotation.z = Math.sin(stride) * 0.055 * smoothMove;
        head.rotation.x = -rear * 0.18 + Math.sin(time * 3.4) * 0.03;
        for (const f of spiderFangs) {
          f.g.rotation.z = f.side * (0.08 + rear * 0.42 - Math.max(0, -pose) * 0.22 + Math.sin(time * 6.5) * 0.04);
          f.g.rotation.x = -rear * 0.24 + Math.max(0, -pose) * 0.32;
        }
        for (const p of spiderPalps) {
          p.g.rotation.x = -rear * 0.55 + Math.sin(time * 7.2 + p.side) * 0.12;
          p.g.rotation.y = p.side * (rear * 0.28 + Math.cos(time * 5.1) * 0.08);
        }
        if (spiderGlowMat) {
          spiderGlowMat.emissiveIntensity = 0.85 + Math.sin(time * 4.5) * 0.28 + rear * 0.65;
        }
      }

      // Snarling / roaring articulated jaw
      if (jaw) {
        const snarl = Math.max(0, pose) * (bear ? 0.58 : boar ? 0.28 : 0.48)
          + Math.max(0, -pose) * (bear ? 0.24 : 0.18)
          + (0.5 + 0.5 * Math.sin(time * 3.1)) * 0.05;
        jaw.rotation.x = snarl;
      }

      if (!scorpion) {
        tail.rotation.y = Math.sin(time * (2.6 + moving * 3.2)) * (boar ? 0.36 : 0.28);
        if (!spider && !bear) tail.rotation.x = -moving * 0.18 + pose * 0.16;
      }

      for (const leg of legs) {
        const phi = stride + leg.phase;
        const s = Math.sin(phi) * smoothMove;
        const lift = Math.max(0, Math.cos(phi)) * smoothMove;
        if (spider) {
          // Fluid metachronal 8-leg arachnid gait: forward/back horizontal sweep + arched lift + knee tuck
          const arcLift = Math.pow(Math.max(0, Math.cos(phi)), 1.35) * smoothMove;
          const idleShift = Math.sin(time * 2.4 + leg.phase) * 0.035 * (1 - smoothMove);
          const rearLift = leg.front ? Math.max(0, pose) * 0.52 : -Math.max(0, pose) * 0.10;
          leg.joint.rotation.y = leg.baseY + leg.side * (-s * 0.30 + idleShift);
          leg.joint.rotation.z = leg.side * (arcLift * 0.36 + rearLift + idleShift * 0.7);
          if (leg.lower) {
            leg.lower.rotation.z = -leg.side * (arcLift * 0.48 - s * 0.12 + rearLift * 0.55);
          }
        } else if (scorpion) {
          // Pro 3-segment arachnid wave-gait: smooth horizontal sweep + parabolic arch lift + knee flex + ankle plant
          const arcLift = Math.pow(Math.max(0, Math.cos(phi)), 1.4) * smoothMove;
          const idleShift = Math.sin(time * 2.4 + leg.phase) * 0.032 * (1 - smoothMove);
          const brace = Math.max(0, pose) * 0.15;
          const lungeLean = Math.max(0, -pose) * (leg.front ? -0.14 : 0.12);
          leg.joint.rotation.y = leg.baseY + leg.side * (-s * 0.32 + idleShift);
          leg.joint.rotation.z = leg.side * (arcLift * 0.36 - brace + lungeLean + idleShift * 0.65);
          if (leg.lower) {
            leg.lower.rotation.z = -leg.side * (arcLift * 0.46 - s * 0.12 - brace * 0.45);
          }
          if (leg.foot) {
            // Ankle counter-rotates so the crystal claw stays gracefully aligned with the ground
            leg.foot.rotation.z = leg.side * (arcLift * 0.28 + s * 0.08);
          }
        } else if (bear) {
          const swipe = leg.front ? (Math.max(0, pose) * 0.85 - Math.max(0, -pose) * 0.55) : -Math.max(0, pose) * 0.42;
          leg.joint.rotation.x = leg.baseUpperX + s * 0.44 - swipe;
          leg.joint.rotation.z = leg.front ? -leg.side * Math.max(0, pose) * 0.28 : 0;
          if (leg.lower) leg.lower.rotation.x = leg.baseLowerX + (leg.front ? -lift * 0.36 - Math.max(0, pose) * 0.32 : lift * 0.34);
        } else {
          const amp = boar ? 0.54 : 0.62;
          const crouch = leg.front ? pose * 0.18 : -pose * 0.14;
          leg.joint.rotation.x = leg.baseUpperX + s * amp + crouch;
          if (leg.lower) {
            const bend = leg.front ? -lift * 0.58 : lift * 0.52;
            leg.lower.rotation.x = leg.baseLowerX + bend - crouch * 0.7;
          }
        }
      }
    },
    setFlash(value) {
      for (const m of flashMats) m.emissive.setRGB(.23*value, .10*value, .064*value);
    },
    dispose() {
      for (const material of allMats) material.dispose();
    }
  };
}
