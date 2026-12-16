import * as THREE from 'three';
import { ACTOR_LAYER } from './ascii';
import { predator } from './companion-beasts';
import { batchSculpt, glowAt, spiritFinish } from './companion-shadow';
import { SHADOW_RISE, summonSeal } from './summon-seal';
import { aura, createAuraPalette } from './companion-aura';
import { selectedElement } from './melee-elements';
import { getFurTextures, limbGeo, loftMesh, taperTube } from './beast-art';
import { heightToNormalTex } from './class-armor';
import { skeletonRig } from './skeleton-art';
import { animateSkeleton } from './skeleton-motion';
import { CLS, M, markCombatFx, shadowTree, tagMat, tagTree } from './materials';
import { mandalaTex } from './vfx-art';
import { chainGeo, featherGeo, getFeatherTex, stonePlate, tatteredCloth } from './companion-art';

export type CompanionKind = 'soldado' | 'lobo' | 'esqueleto' | 'aguila' | 'leon' | 'golem';

export interface CompanionAnimInput {
  moving: number;
  speed: number;
  state: 'idle' | 'windup' | 'strike' | 'dive';
  turnRate?: number;
  attackStyle?: number;
  attackProg?: number;
  /** 0 = walking, 1 = full sprint (matched to player sprint / catch-up speed) */
  sprinting?: number;
  /** a boss shadow's art: how its body carries the technique (shadow-shiden.ts artCarriage) */
  technique?: { style: import('./types').EnemyAnimStyle; move?: { shape: string; power: number; angle?: number; fan?: number; parry?: boolean; effect?: string } };
}

export interface CompanionModel {
  root: THREE.Group;
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  hpBarGroup: THREE.Group;
  hpFill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  hpBarY: number;
  update(dt: number, o: CompanionAnimInput): void;
  setFlash(v: number): void;
  setHpFrac(frac: number): void;
  dispose(): void;
}

const damp = THREE.MathUtils.damp;
const h2 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function withWhiteColors(g: THREE.BufferGeometry) {
  const c = new Float32Array(g.attributes.position.count * 3).fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

interface PbrSet { map: THREE.CanvasTexture; normal: THREE.CanvasTexture }
const pbrCache = new Map<string, PbrSet>();

function makePbrSet(
  key: string,
  size: number,
  normalStrength: number,
  draw: (ac: CanvasRenderingContext2D, hc: CanvasRenderingContext2D, s: number) => void
): PbrSet {
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const aCan = document.createElement('canvas'); aCan.width = aCan.height = size;
  const hCan = document.createElement('canvas'); hCan.width = hCan.height = size;
  draw(aCan.getContext('2d')!, hCan.getContext('2d')!, size);

  const map = new THREE.CanvasTexture(aCan);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const normal = heightToNormalTex(hCan, normalStrength, true);
  const set = { map, normal };
  pbrCache.set(key, set);
  return set;
}

/** 512px Clean uniform weathered natural grey stone with subtle stone fissures (no black patches). */
function getCleanStoneGolemPBR(): PbrSet {
  return makePbrSet('golem-clean-stone-v1', 512, 2.4, (ac, hc, s) => {
    // Clean natural granite-stone grey base
    ac.fillStyle = '#9ca2a8'; ac.fillRect(0, 0, s, s);
    hc.fillStyle = '#848484'; hc.fillRect(0, 0, s, s);

    // Subtle natural stone tonal variation & mineral grain
    for (let i = 0; i < 3800; i++) {
      const x = h2(i * 3.1) * s, y = h2(i * 7.3) * s;
      const rx = 1.6 + h2(i * 11.7) * 9.5, ry = 1.2 + h2(i * 13.9) * 5.5;
      const t = h2(i * 5.9);
      const v = Math.floor(132 + t * 56);
      ac.fillStyle = `rgba(${v},${v + 2},${v + 4},0.22)`;
      ac.beginPath(); ac.ellipse(x, y, rx, ry, h2(i) * Math.PI, 0, Math.PI * 2); ac.fill();
      const bv = Math.floor(86 + t * 92);
      hc.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
      hc.beginPath(); hc.ellipse(x, y, rx, ry, h2(i) * Math.PI, 0, Math.PI * 2); hc.fill();
    }

    // Fine rocky pitting
    for (let i = 0; i < 600; i++) {
      const x = h2(i * 29.3) * s, y = h2(i * 37.1) * s, r = 0.8 + h2(i * 13.1) * 2.2;
      ac.fillStyle = 'rgba(104,108,114,0.26)';
      ac.beginPath(); ac.arc(x, y, r, 0, Math.PI * 2); ac.fill();
      hc.fillStyle = 'rgba(64,64,64,0.45)';
      hc.beginPath(); hc.arc(x, y, r, 0, Math.PI * 2); hc.fill();
    }

    // Fine, natural medium-grey stone cracks (never dark black blotches)
    for (let c = 0; c < 24; c++) {
      let x = h2(c * 19.1) * s, y = h2(c * 23.7) * s;
      const w = 1.0 + h2(c * 4.3) * 1.3;
      const pts: [number, number][] = [[x, y]];
      for (let k = 0; k < 6; k++) {
        x += (h2(c * 31 + k * 7) - 0.5) * 56;
        y += (h2(c * 41 + k * 13) - 0.5) * 56;
        pts.push([x, y]);
      }
      ac.strokeStyle = 'rgba(206,212,218,0.28)'; ac.lineWidth = w + 1.4;
      ac.beginPath(); ac.moveTo(pts[0][0] + 1, pts[0][1] + 1);
      for (let k = 1; k < pts.length; k++) ac.lineTo(pts[k][0] + 1, pts[k][1] + 1);
      ac.stroke();

      ac.strokeStyle = 'rgba(84,88,94,0.52)'; ac.lineWidth = w;
      hc.strokeStyle = '#424242'; hc.lineWidth = w + 0.8;
      ac.beginPath(); hc.beginPath();
      ac.moveTo(pts[0][0], pts[0][1]); hc.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) {
        ac.lineTo(pts[k][0], pts[k][1]);
        hc.lineTo(pts[k][0], pts[k][1]);
      }
      ac.stroke(); hc.stroke();
    }
  });
}

const SPHERE = withWhiteColors(new THREE.SphereGeometry(1, 16, 12));
const SEAL_GEO = new THREE.PlaneGeometry(2, 2);
const HP_BG_GEO = new THREE.PlaneGeometry(1.22, 0.13);
const HP_FILL_GEO = new THREE.PlaneGeometry(1.14, 0.08);
HP_FILL_GEO.translate(0.57, 0, 0);

function addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

export function finalizeCompanionRoot(root: THREE.Group, color: number, hpBarY: number, ringScale = 0.95) {
  shadowTree(root);
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.layers.enable(ACTOR_LAYER);
  });
  tagTree(root, CLS.actor);

  const ringMat = tagMat(new THREE.MeshBasicMaterial({
    map: mandalaTex, color, transparent: true, opacity: 0.44,
    depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
  const ring = new THREE.Mesh(SEAL_GEO, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.scale.setScalar(ringScale);
  markCombatFx(ring);
  root.add(ring);

  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = hpBarY;
  const bgMat = tagMat(new THREE.MeshBasicMaterial({
    color: 0x090c14, transparent: true, opacity: 0.82, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  }), CLS.fx);
  const bg = new THREE.Mesh(HP_BG_GEO, bgMat);
  bg.renderOrder = 20;
  const fillMat = tagMat(new THREE.MeshBasicMaterial({
    color: 0x62f2a8, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }), CLS.fx);
  const hpFill = new THREE.Mesh(HP_FILL_GEO, fillMat);
  hpFill.position.set(-0.57, 0, 0.004);
  hpFill.renderOrder = 21;
  hpBarGroup.add(bg, hpFill);
  markCombatFx(hpBarGroup);
  root.add(hpBarGroup);

  const setHpFrac = (frac: number) => {
    const f = THREE.MathUtils.clamp(frac, 0, 1);
    hpFill.scale.x = Math.max(0.001, f);
    if (f > 0.55) fillMat.color.setHex(0x62f2a8);
    else if (f > 0.25) fillMat.color.setHex(0xffc957);
    else fillMat.color.setHex(0xff4c4c);
  };

  return { ring, hpBarGroup, hpFill, setHpFrac, disposeUi: () => { ringMat.dispose(); bgMat.dispose(); fillMat.dispose(); } };
}

// All five species share the seal, rim, flame, flash response and material lifecycle.
function finishSpirit(root: THREE.Group, hpBarY: number, radius: number, flying = false) {
  const spirit = spiritFinish(root, radius, flying ? .83 : hpBarY, flying);
  const ui = finalizeCompanionRoot(root, selectedElement.glow, hpBarY, radius);
  aura.tint(ui.ring.material);
  spirit.mount();
  let age = 0;
  const seal = summonSeal(root, ui.ring, flying ? .36 : hpBarY * .72, radius, flying);
  return {
    root, ...ui, hpBarY, setFlash: spirit.setFlash,
    animate(dt: number, o: CompanionAnimInput) {
      aura.sync(selectedElement);
      age += dt;
      const surge = seal.update(age, o.state === 'windup');
      spirit.update(dt, o, age, surge);
    },
    disposeUi() { seal.dispose(); spirit.dispose(); ui.disposeUi(); }
  };
}

function buildPredator(lion: boolean, member: number): CompanionModel {
  const beast = predator(lion, member);
  const ui = finishSpirit(beast.root, lion ? 1.96 : 1.72, lion ? 1.15 : .96);
  return {
    ...ui,
    update(dt, o) { beast.update(dt, o); ui.animate(dt, o); },
    dispose() { beast.dispose(); ui.disposeUi(); }
  };
}

// Imperial eagle
const eagleGeo = {
  body: loftMesh([
    { z: -0.54, y: -0.01, rx: 0.07, ryTop: 0.055, ryBot: 0.055 },
    { z: -0.26, y: 0.02, rx: 0.18, ryTop: 0.14, ryBot: 0.15 },
    { z:  0.10, y: 0.06, rx: 0.23, ryTop: 0.18, ryBot: 0.21, botPinch: 0.34 },
    { z:  0.38, y: 0.12, rx: 0.15, ryTop: 0.14, ryBot: 0.14 },
    { z:  0.54, y: 0.16, rx: 0.105, ryTop: 0.105, ryBot: 0.095 },
  ], 16),
  head: loftMesh([
    { z: -0.14, y: -0.02, rx: 0.095, ryTop: 0.095, ryBot: 0.095 },
    { z:  0.00, y: 0.022, rx: 0.115, ryTop: 0.115, ryBot: 0.095 },
    { z:  0.11, y: 0.032, rx: 0.095, ryTop: 0.092, ryBot: 0.075, topPinch: -0.34 },
    { z:  0.19, y: 0.020, rx: 0.058, ryTop: 0.052, ryBot: 0.045 },
  ], 14),
  brow: loftMesh([
    { z: 0.0, y: 0, rx: 0.032, ryTop: 0.016, ryBot: 0.01 },
    { z: 0.08, y: 0.006, rx: 0.036, ryTop: 0.018, ryBot: 0.01 },
    { z: 0.14, y: -0.012, rx: 0.022, ryTop: 0.011, ryBot: 0.008 },
  ], 8),
  beak: taperTube([[0, 0, 0], [0, 0.012, 0.08], [0, -0.012, 0.145], [0, -0.085, 0.175]], 0.052, 0.005, 8, 12),
  // leading edge of the wing (sleek sculpted camber under the coverts)
  arm: loftMesh([
    { z: -.98, y: 0, rx: .08, ryTop: .043, ryBot: .037 },
    { z: -.55, y: 0, rx: .095, ryTop: .053, ryBot: .028 },
    { z: -.01, y: 0, rx: .068, ryTop: .038, ryBot: .026 },
  ], 10),
  crest: featherGeo(0.24, 0.068, 0.10),
  alula: featherGeo(0.22, 0.082, 0.04),
  covert: featherGeo(0.32, 0.175, 0.06),
  secondary: featherGeo(0.60, 0.21, 0.085),
  primary: featherGeo(0.74, 0.175, 0.13, 0.52),
  tailFeather: featherGeo(0.56, 0.165, 0.045),
  breast: featherGeo(0.17, 0.095, 0.20),
  toe: taperTube([[0, 0, 0], [0, -0.01, 0.052], [0, -0.032, 0.085]], 0.014, 0.011, 6, 6),
  claw: taperTube([[0, 0, 0], [0, -0.022, 0.022], [0, -0.056, 0.015]], 0.010, 0.002, 5, 6),
};

interface NeonRibbonTrail {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  nodes: { pos: THREE.Vector3; axis: THREE.Vector3 }[];
  initialized: boolean;
  sampleAcc: number;
  width: number;
}

function createNeonRibbonTrail(segments: number, width: number, opacity: number): NeonRibbonTrail {
  const posArr = new Float32Array(segments * 2 * 3);
  const uvArr = new Float32Array(segments * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i < segments; i++) {
    const u = i / (segments - 1);
    uvArr[i * 4 + 0] = u; uvArr[i * 4 + 1] = 0;
    uvArr[i * 4 + 2] = u; uvArr[i * 4 + 3] = 1;
    if (i < segments - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(idx);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 1 },
      uOpacity: { value: opacity },
      uCore: { value: aura.edge },
      uEdge: { value: aura.glow },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uBoost;
      uniform float uOpacity;
      uniform vec3 uCore;
      uniform vec3 uEdge;
      varying vec2 vUv;
      void main() {
        float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float softEdge = pow(clamp(across, 0.0, 1.0), 1.65);
        float tailFade = pow(1.0 - vUv.x, 1.45) * smoothstep(0.0, 0.055, vUv.x);
        float flow = 0.80 + 0.20 * sin(vUv.x * 22.0 - uTime * 11.5 + vUv.y * 4.5);
        float alpha = softEdge * tailFade * flow * uOpacity * uBoost;
        vec3 col = mix(uEdge, uCore, pow(softEdge, 2.2) * (1.0 - vUv.x * 0.65));
        gl_FragColor = vec4(col * (1.15 + 0.35 * uBoost), clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  tagMat(mat, CLS.fx);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 3;
  mesh.userData.noOutline = true;
  mesh.layers.enable(ACTOR_LAYER);

  const nodes = Array.from({ length: segments }, () => ({
    pos: new THREE.Vector3(),
    axis: new THREE.Vector3(1, 0, 0),
  }));
  return { mesh, geo, mat, nodes, initialized: false, sampleAcc: 0, width };
}

function buildEagle(): CompanionModel {
  const root = new THREE.Group();
  root.name = 'Águila · sombra';
  const body = new THREE.Group();
  root.add(body);

  const fTex = getFeatherTex();
  const fur = getFurTextures('wolf');
  // Dark obsidian / midnight-slate raptor plumage for high contrast against the ember wake
  const bodyMat = M(0x161922, { roughness: 0.88, metalness: 0.08, vertexColors: true, map: fur.map });
  const covertMat = M(0x212734, { roughness: 0.84, metalness: 0.12, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const flightMat = M(0x121620, { roughness: 0.86, metalness: 0.10, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const tipMat = M(0x090c12, { roughness: 0.78, metalness: 0.18, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const headMat = M(0x28303e, { roughness: 0.88, metalness: 0.08, vertexColors: true, map: fur.map, side: THREE.DoubleSide });
  const tailMat = M(0x1a202c, { roughness: 0.85, metalness: 0.12, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const beakMat = M(0x4e8097, { roughness: 0.34, metalness: 0.48 });
  const clawMat = M(0x0d0f14, { roughness: 0.28, metalness: 0.25 });
  const eyeMat = aura.tint(new THREE.MeshBasicMaterial({ toneMapped: false }), 'edge');
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050910 });

  body.userData.flame = bodyMat.userData.flame = true;
  addMesh(body, eagleGeo.body, bodyMat);
  // Light traces the edge of the cambered feathers even in overhead views.
  const vaneLight = taperTube([[0,.004,-.012],[0,.002,-.125],[0,-.015,-.346],[0,-.047,-.59]],.006,.001,5,8);
  const plume = taperTube([[0,0,0],[0,-.01,-.27],[0,-.046,-.51],[0,-.091,-.73]],.008,.001,5,9);
  const blaze = taperTube([[0,0,0],[.022,.032,-.082],[.02,.05,-.2]],.011,.001,6,9);
  // Layered dark breast plumage & sculpted mantle/shoulder feathers bridging body to wings
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.082;
    const f = addMesh(body, eagleGeo.breast, covertMat, x * (1 - r * 0.1), -0.115 - r * 0.036, 0.38 - r * 0.16, 0.44, 0, 0);
    f.scale.setScalar(1.12);
  }
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const m = addMesh(body, eagleGeo.covert, covertMat, sd * (0.10 + i * 0.045), 0.155 - i * 0.015, 0.18 - i * 0.11, 0.14, -sd * (0.14 + i * 0.06), -sd * 0.18);
      m.scale.setScalar(0.88 - i * 0.08);
    }
  }

  // ---- Sculpted dark head with swept imperial crest, heavy brow, hooked beak and fiery eyes
  const head = new THREE.Group();
  head.position.set(0, 0.18, 0.52);
  head.scale.set(1.27, 1.22, 1.18);
  body.add(head);
  addMesh(head, eagleGeo.head, headMat);
  // Dark ruffled neck hackles
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    addMesh(head, eagleGeo.breast, headMat, Math.sin(a) * 0.09, Math.cos(a) * 0.082 - 0.02, -0.11, -Math.PI + 0.24, 0, -a).scale.setScalar(1.22);
  }
  // Swept-back imperial crest plumes
  for (let i = -2; i <= 2; i++) {
    const cr = addMesh(head, eagleGeo.crest, i === 0 ? tipMat : headMat, i * 0.026, 0.105 - Math.abs(i) * 0.012, -0.02 - Math.abs(i) * 0.015, 0.26 - Math.abs(i) * 0.04, i * 0.14, 0);
    cr.scale.setScalar(1.0 - Math.abs(i) * 0.12);
  }
  addMesh(head, eagleGeo.beak, beakMat, 0, 0.008, 0.165);
  for (const sd of [-1, 1]) {
    addMesh(head, eagleGeo.brow, headMat, sd * 0.062, 0.086, 0.025, 0.12, sd * 0.26, -sd * 0.22);
    part(head, SPHERE, eyeMat, sd * .092, .059, .102, .024, .015, .026);
    glowAt(head, sd*.106,.064,.119,.163);
    const streak = addMesh(head, blaze, eyeMat, sd*.091,.063,.105);
    streak.scale.x = sd;
    part(head, SPHERE, pupilMat, sd * .108, .06, .114, 0.009, 0.011, 0.008).userData.noOutline = true;
  }

  // ---- Broad scimitar wings: leading edge, alula, three ranks of coverts, flexing slotted primaries
  const buildWing = (side: number) => {
    const inner = new THREE.Group();
    inner.position.set(side * 0.14, 0.13, 0.13);
    body.add(inner);
    inner.userData.flame = true;
    const arm = addMesh(inner, eagleGeo.arm, covertMat, side * .72, 0, .02, 0, side * Math.PI / 2, 0);
    arm.scale.set(1, 1, .75);
    for (let i = 0; i < 9; i++) {            // deep overlapping secondaries
      const x = side * (0.04 + i * 0.084);
      if (i%2===1) addMesh(inner, vaneLight, eyeMat, x, -.006, 0, 0, -side*.07, 0);
      addMesh(inner, eagleGeo.secondary, flightMat, x, -0.012, 0.0, 0, -side * 0.07, 0);
    }
    for (let i = 0; i < 9; i++) {            // greater coverts
      const x = side * (0.02 + i * 0.082);
      addMesh(inner, eagleGeo.covert, covertMat, x, 0.012, 0.032, 0.05, -side * 0.09, 0).scale.set(1, 1, 1.28);
    }
    for (let i = 0; i < 9; i++) {            // lesser coverts on the leading arm
      const x = side * (0.02 + i * 0.082);
      addMesh(inner, eagleGeo.covert, tipMat, x, 0.025, 0.052, 0.1, -side * 0.11, 0).scale.setScalar(0.76);
    }

    const outer = new THREE.Group();
    outer.position.set(side * 0.75, 0, 0.02);
    inner.add(outer);
    part(outer,SPHERE,bodyMat,0,.002,0,.108,.057,.081);
    const hand = addMesh(outer, eagleGeo.arm, covertMat, side * .4, 0, 0, 0, side * Math.PI / 2, 0);
    hand.scale.set(0.82, 0.82, .42);
    // Sleek alula winglet at the wrist leading edge
    addMesh(outer, eagleGeo.alula, tipMat, side * 0.06, 0.028, 0.075, 0.08, -side * 0.38, side * 0.08);
    const primaries: { m: THREE.Mesh; t: number; baseY: number }[] = [];
    for (let i = 0; i < 8; i++) {            // long fingered scimitar primaries
      const t = i / 7;
      const baseY = -side * (0.10 + t * 1.26);
      const f = addMesh(outer, eagleGeo.primary, i > 3 ? tipMat : flightMat, side * (0.02 + t * 0.36), -0.01 + t * 0.01, 0.02 - t * 0.025, 0, baseY, 0);
      f.scale.set(1.14,1,.86 + .34*Math.sin(t*2.1));
      f.userData.mobile = true;
      if (i % 2 || i === 6) addMesh(f, plume, eyeMat, 0,.005,0);
      primaries.push({ m: f, t, baseY });
    }
    for (let i = 0; i < 5; i++) {
      addMesh(outer, eagleGeo.covert, covertMat, side * (0.02 + i * 0.075), 0.015, 0.032, 0.05, -side * (0.16 + i * 0.13), 0).scale.setScalar(0.92);
    }
    const tipAnchor = new THREE.Object3D();
    tipAnchor.userData.flame = true;
    tipAnchor.position.set(0, -.09, -.73);
    primaries[7].m.add(tipAnchor);
    return { inner, outer, primaries, tipAnchor };
  };
  const wingL = buildWing(-1);
  const wingR = buildWing(1);

  // ---- Fanned tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.02, -0.50);
  body.add(tail);
  const tailFeathers: { m: THREE.Mesh; idx: number }[] = [];
  for (let i = -4; i <= 4; i++) {
    const tf = addMesh(tail, eagleGeo.tailFeather, Math.abs(i) >= 3 ? tipMat : tailMat, i * 0.026, Math.abs(i) * -0.004, 0, 0, -i * 0.16, 0);
    tf.scale.setScalar(1.04 - Math.abs(i) * 0.03);
    tf.userData.mobile = true;
    if (i % 2 === 0) addMesh(tf, plume, eyeMat, 0,.006,0).scale.set(1,.3,.74);
    tailFeathers.push({ m: tf, idx: i });
  }
  for (let i = -2; i <= 2; i++) {
    addMesh(tail, eagleGeo.covert, covertMat, i * 0.032, 0.025, 0.02, 0.06, i * 0.12, 0).scale.setScalar(0.75);
  }

  // ---- Feathered dark thighs, gunmetal shanks and razor obsidian talons
  const talons = new THREE.Group();
  talons.position.set(0, -0.14, 0.06);
  body.add(talons);
  for (const sd of [-1, 1]) {
    part(talons, SPHERE, bodyMat, sd * 0.088, 0.0, 0, 0.076, 0.098, 0.076);
    part(talons, SPHERE, beakMat, sd * 0.088, -0.105, 0.0, 0.026, 0.064, 0.026);
    for (let c = -1; c <= 1; c++) {
      const toe = addMesh(talons, eagleGeo.toe, beakMat, sd * 0.088 + c * 0.02, -0.155, 0.0, 0, c * 0.42, 0);
      addMesh(toe, eagleGeo.claw, clawMat, 0, -0.032, 0.085);
    }
    const back = addMesh(talons, eagleGeo.toe, beakMat, sd * 0.088, -0.155, 0.0, 0, Math.PI, 0);
    addMesh(back, eagleGeo.claw, clawMat, 0, -0.032, 0.085);
  }

  const freeBatches = batchSculpt(root);
  const ui = finishSpirit(root, .96, .92, true);
  const wake = createNeonRibbonTrail(21, .32, .36);
  const tipWakeL = createNeonRibbonTrail(22, 0.15, 0.48);
  const tipWakeR = createNeonRibbonTrail(22, 0.15, 0.48);
  const trails = [wake, tipWakeL, tipWakeR];
  for (const tr of trails) root.add(tr.mesh);

  const invRoot = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpBack = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpLoc = new THREE.Vector3();
  const tmpLocOff = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  const updateTrail = (tr: NeonRibbonTrail, headWorld: THREE.Vector3, axisWorld: THREE.Vector3, backWorld: THREE.Vector3, dt: number, driftSpeed: number, boost: number, time: number) => {
    const n = tr.nodes.length;
    if (!tr.initialized || headWorld.distanceTo(tr.nodes[0].pos) > 5.0) {
      for (let i = 0; i < n; i++) {
        tr.nodes[i].pos.copy(headWorld).addScaledVector(backWorld, i * 0.075);
        tr.nodes[i].axis.copy(axisWorld);
      }
      tr.initialized = true;
      tr.sampleAcc = 0;
    } else {
      tr.sampleAcc += dt;
      const stepSec = 0.022;
      while (tr.sampleAcc >= stepSec) {
        tr.sampleAcc -= stepSec;
        for (let i = n - 1; i > 0; i--) {
          tr.nodes[i].pos.copy(tr.nodes[i - 1].pos);
          tr.nodes[i].axis.copy(tr.nodes[i - 1].axis);
        }
      }
      tr.nodes[0].pos.copy(headWorld);
      tr.nodes[0].axis.copy(axisWorld);
      // Let the wake drift while hovering.
      const drift = driftSpeed * dt;
      for (let i = 1; i < n; i++) {
        tr.nodes[i].pos.addScaledVector(backWorld, drift * (0.45 + 0.55 * (i / (n - 1))));
      }
    }

    const posAttr = tr.geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const frac = i / (n - 1);
      const halfW = tr.width * 0.5 * (1.0 - frac * 0.82);
      const nd = tr.nodes[i];
      tmpLoc.copy(nd.pos).addScaledVector(nd.axis, -halfW).applyMatrix4(invRoot);
      tmpLocOff.copy(nd.pos).addScaledVector(nd.axis, halfW).applyMatrix4(invRoot);
      posAttr.setXYZ(i * 2, tmpLoc.x, tmpLoc.y, tmpLoc.z);
      posAttr.setXYZ(i * 2 + 1, tmpLocOff.x, tmpLocOff.y, tmpLocOff.z);
    }
    posAttr.needsUpdate = true;
    tr.mat.uniforms.uTime.value = time;
    tr.mat.uniforms.uBoost.value = boost;
  };

  let flapT = 0;
  let glideT = 0;
  let elapsed = 0;

  return {
    root,
    ring: ui.ring,
    hpBarGroup: ui.hpBarGroup,
    hpFill: ui.hpFill,
    hpBarY: 0.96,
    update(dt, o) {
      elapsed += dt;
      ui.animate(dt, o);
      const diving = o.state === 'dive' || o.state === 'strike';
      // Launch from the seal with folded wrists, then open into a lifting downstroke.
      const fold = 1 - THREE.MathUtils.smoothstep(elapsed / SHADOW_RISE, .2, .8);
      const climbing = o.state === 'windup' || elapsed < SHADOW_RISE;
      const effort = THREE.MathUtils.smoothstep(o.speed, 3, 12);
      const rate = climbing ? 11.8 : diving ? 9.5 : 7.2 + effort * 2.4;
      flapT += dt * rate;
      glideT += dt * 1.65;

      // Natural raptor flight rhythm: powerful deep strokes with brief soaring glide modulation
      const glideWave = 0.5 + 0.5 * Math.sin(glideT);
      const lift = THREE.MathUtils.smoothstep(glideWave, .04, .52);
      const flapAmp = climbing ? 1.12 : diving ? .18 : THREE.MathUtils.lerp(.32 + effort * .38, 1, lift);
      const stroke = (Math.sin(flapT) + 0.16 * Math.sin(2 * flapT - 0.35)) * flapAmp;
      const down = Math.max(0, -Math.cos(flapT - 0.22));
      const up = Math.max(0, Math.cos(flapT - 0.12));

      // Shoulder (inner wing): dihedral stroke + figure-8 forward/back sweep + aerodynamic pronation
      const targetInnerZ = diving ? -0.34 + Math.sin(flapT) * 0.05 : climbing ? 0.10 + stroke * 0.78 : 0.14 + stroke * 0.64;
      const targetInnerY = diving ? 0.72 : climbing ? fold * .87 - Math.cos(flapT) * 0.24 : 0.08 - Math.cos(flapT) * 0.18 * flapAmp;
      const targetInnerX = diving ? 0.10 : -Math.cos(flapT) * (climbing ? 0.30 : 0.22 * flapAmp);

      // Wrist/hand (outer wing): phase-lagged snap extension on downstroke, crisp fold on recovery upstroke
      const targetOuterZ = diving ? -0.44 : -.63 * fold + (Math.sin(flapT - 0.82) * (climbing ? 0.58 : 0.46 * flapAmp) - up * (climbing ? 0.26 : 0.20 * flapAmp));
      const targetOuterY = diving ? 0.34 : fold * .56 + (up * 0.22 - down * 0.10) * (climbing ? 1.12 : flapAmp);
      const targetOuterX = diving ? 0.08 : -Math.cos(flapT - 0.55) * 0.14 * flapAmp;

      const kWing = diving ? 16 : climbing ? 15 : 13;
      wingL.inner.rotation.z = damp(wingL.inner.rotation.z, -targetInnerZ, kWing, dt);
      wingR.inner.rotation.z = damp(wingR.inner.rotation.z, targetInnerZ, kWing, dt);
      wingL.inner.rotation.y = damp(wingL.inner.rotation.y, -targetInnerY, 12, dt);
      wingR.inner.rotation.y = damp(wingR.inner.rotation.y, targetInnerY, 12, dt);
      wingL.inner.rotation.x = damp(wingL.inner.rotation.x, targetInnerX, 12, dt);
      wingR.inner.rotation.x = damp(wingR.inner.rotation.x, targetInnerX, 12, dt);

      wingL.outer.rotation.z = damp(wingL.outer.rotation.z, -targetOuterZ, kWing, dt);
      wingR.outer.rotation.z = damp(wingR.outer.rotation.z, targetOuterZ, kWing, dt);
      wingL.outer.rotation.y = damp(wingL.outer.rotation.y, -targetOuterY, 12, dt);
      wingR.outer.rotation.y = damp(wingR.outer.rotation.y, targetOuterY, 12, dt);
      wingL.outer.rotation.x = damp(wingL.outer.rotation.x, targetOuterX, 12, dt);
      wingR.outer.rotation.x = damp(wingR.outer.rotation.x, targetOuterX, 12, dt);

      // Slotted primary feathers flex upward under downstroke air load and fan dynamically
      const tipLoad = diving ? 0.04 : down * 0.22 * flapAmp;
      for (const p of wingL.primaries) {
        p.m.rotation.z = damp(p.m.rotation.z, -tipLoad * (0.4 + p.t * 0.9), 14, dt);
        p.m.rotation.y = damp(p.m.rotation.y, p.baseY + (diving ? -0.18 * p.t : down * 0.08 * p.t), 12, dt);
      }
      for (const p of wingR.primaries) {
        p.m.rotation.z = damp(p.m.rotation.z, tipLoad * (0.4 + p.t * 0.9), 14, dt);
        p.m.rotation.y = damp(p.m.rotation.y, p.baseY - (diving ? -0.18 * p.t : down * 0.08 * p.t), 12, dt);
      }

      // Aerodynamic lift bob, banking roll, and avian head horizon-stabilization
      const turnRate = o.turnRate ?? 0;
      const targetRoll = THREE.MathUtils.clamp(-turnRate * 0.28, -0.72, 0.72);
      const strokePitch = diving ? 0.58 : climbing ? -0.36 : 0.03 + Math.sin(flapT - 0.5) * 0.065 * flapAmp;
      body.rotation.x = damp(body.rotation.x, strokePitch, 11, dt);
      body.rotation.z = damp(body.rotation.z, targetRoll, 9, dt);
      body.position.y = damp(body.position.y, -Math.sin(flapT - 0.42) * (diving ? 0.025 : 0.11 * flapAmp), 11, dt);

      head.rotation.x = damp(head.rotation.x, -body.rotation.x * 0.68, 12, dt);
      head.rotation.z = damp(head.rotation.z, -body.rotation.z * 0.55, 12, dt);
      head.rotation.y = damp(head.rotation.y, THREE.MathUtils.clamp(turnRate * 0.16, -0.38, 0.38), 11, dt);

      talons.rotation.x = damp(talons.rotation.x, diving ? -1.46 : climbing ? -.32 : .97, 16, dt);
      talons.scale.setScalar(damp(talons.scale.x, diving ? 1.32 : 1, 16, dt));
      tail.rotation.x = damp(tail.rotation.x, diving ? -0.26 : 0.04 + Math.sin(flapT - 0.7) * 0.08 * flapAmp, 10, dt);
      tail.rotation.z = damp(tail.rotation.z, -targetRoll * 0.35, 9, dt);
      const spread = diving ? 0.11 : climbing ? 0.24 : 0.17 + down * 0.045 * flapAmp;
      for (const tf of tailFeathers) tf.m.rotation.y = damp(tf.m.rotation.y, -tf.idx * spread, 10, dt);

      root.updateMatrixWorld(true);
      invRoot.copy(root.matrixWorld).invert();
      body.getWorldQuaternion(tmpQuat);
      tmpBack.set(0, 0, -1).applyQuaternion(tmpQuat).normalize();
      tmpRight.set(1, 0, 0).applyQuaternion(tmpQuat).normalize();
      tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat).normalize();

      const boost = diving ? 1.48 : climbing ? 1.18 : 0.96 + down * 0.16;
      const driftSpd = diving ? 4.2 : 2.1;
      tail.getWorldPosition(tmpPos);
      updateTrail(wake, tmpPos, tmpRight, tmpBack, dt, driftSpd, boost, elapsed);
      wingL.tipAnchor.getWorldPosition(tmpPos);
      updateTrail(tipWakeL, tmpPos, tmpUp, tmpBack, dt, driftSpd * 0.85, boost * 0.92, elapsed);
      wingR.tipAnchor.getWorldPosition(tmpPos);
      updateTrail(tipWakeR, tmpPos, tmpUp, tmpBack, dt, driftSpd * 0.85, boost * 0.92, elapsed);
    },
    setFlash: ui.setFlash,
    setHpFrac: ui.setHpFrac,
    dispose() {
      freeBatches();
      vaneLight.dispose();
      plume.dispose();
      blaze.dispose();
      for (const m of [bodyMat, covertMat, flightMat, tipMat, headMat, tailMat, beakMat, clawMat, eyeMat, pupilMat]) m.dispose();
      for (const tr of trails) { tr.geo.dispose(); tr.mat.dispose(); }
      ui.disposeUi();
    },
  };
}

const guardPalette = createAuraPalette();
guardPalette.glow.setHex(0x13cfff);
guardPalette.edge.setHex(0x82ffff);

function guardSpirit(root: THREE.Group, material: THREE.MeshStandardMaterial) {
  const ui = finalizeCompanionRoot(root, 0x36eaff, 2.18, .75);
  const seal = summonSeal(root, ui.ring, 1.57, .75);
  let age = 0;
  return {
    root, ...ui, hpBarY: 2.18,
    animate(dt: number, o: CompanionAnimInput) { seal.update(age += dt, o.state === 'windup'); },
    setFlash(v: number) { material.emissive.setRGB(.06*v, .5*v, v); },
    disposeUi() { seal.dispose(); ui.disposeUi(); }
  };
}
function buildSkeleton(member: number, guard: boolean): CompanionModel {
  const root = new THREE.Group();
  root.name = guard ? 'Soldado sombra' : 'Guerrero Esqueleto';
  const rig = skeletonRig(root, member % 2 === 1, guard);
  rig.material.userData.flame = rig.torso.userData.flame = rig.head.userData.flame = true;
  const ui = guard ? guardSpirit(root, rig.material) : finishSpirit(root, 2.18, .75);
  const motion = animateSkeleton(root, rig, member, guard ? guardPalette : aura);
  return {
    ...ui,
    update(dt,o) { ui.animate(dt,o); motion.update(dt,o); },
    setFlash(v) { ui.setFlash(v); motion.setFlash(v); },
    dispose() {
      root.remove(ui.ring, ui.hpBarGroup);
      ui.disposeUi();
      const materials = new Set<THREE.Material>();
      const geometry = new Set<THREE.BufferGeometry>();
      root.traverse(o => {
        if (o.parent instanceof THREE.Mesh) return;
        if (o instanceof THREE.Mesh && o.material !== rig.material) geometry.add(o.geometry);
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) materials.add(o.material);
      });
      geometry.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
    }
  };
}

// Stone guardian
const golemGeo = {
  bicep: limbGeo(0.56, 0.27, 0.24, 0.21, 0.16),
  forearm: limbGeo(0.58, 0.24, 0.29, 0.23, 0.14),
  thigh: limbGeo(0.54, 0.30, 0.26, 0.21, 0.18),
  calf: limbGeo(0.46, 0.22, 0.26, 0.21, 0.14),
};

function buildGolem(): CompanionModel {
  const root = new THREE.Group();
  root.name = 'Gólem · sombra';
  const hips = new THREE.Group();
  const waist = new THREE.Group();
  const chest = new THREE.Group();
  // longer legs than the old brute: lift the whole body and let the legs fill the gap
  const lift = new THREE.Group();
  lift.position.y = .35;
  root.add(lift);
  lift.add(hips);
  hips.add(waist);
  waist.add(chest);

  const rock = getCleanStoneGolemPBR();
  // Basalt, cold iron and fissures lit from within
  const stoneMat = M(0x486283, { roughness: 0.9, metalness: 0.02, vertexColors: true, flatShading: true, map: rock.map, normalMap: rock.normal });
  const darkRockMat = M(0x121d34, { roughness: 0.95, metalness: 0.0, map: rock.map });
  const rivetMat = M(0x638a9e, { roughness: 0.6, metalness: 0.3 });
  const chainMat = M(0x47647c, { roughness: 0.38, metalness: 0.85 });
  const clothMat = M(0x101929, { roughness: 1, side: THREE.DoubleSide });
  const eyeMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const geos: THREE.BufferGeometry[] = [];
  let seed = 1;
  const plate = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, o: Parameters<typeof stonePlate>[3] = {}) => {
    const g = stonePlate(w, h, d, { seed: seed++, ...o });
    geos.push(g);
    return addMesh(parent, g, stoneMat, x, y, z, rx, ry, rz);
  };
  const vein = (parent: THREE.Group, pts: [number, number, number][], width = .018) => {
    const g = taperTube(pts, width, .002, 5, 10);
    geos.push(g);
    return addMesh(parent, g, eyeMat);
  };
  const chain = (parent: THREE.Object3D, pts: [number, number, number][], link = 0.11, thick = 0.017, closed = false) => {
    const g = chainGeo(pts, link, thick, closed);
    geos.push(g);
    const m = addMesh(parent, g, chainMat);
    m.userData.noOutline = true;
    return m;
  };
  const rivets = (parent: THREE.Object3D, pts: [number, number, number][]) => {
    for (const [x, y, z] of pts) part(parent, SPHERE, rivetMat, x, y, z, 0.026, 0.026, 0.018).userData.noOutline = true;
  };

  // ---- Pelvis: dark core, hip plates, iron chain belt with a draped loop, torn loincloth
  hips.position.set(0, 0.98, 0);
  part(hips, SPHERE, darkRockMat, 0, -0.04, 0, 0.46, 0.26, 0.32);
  for (const s of [-1, 1]) plate(hips, 0.34, 0.3, 0.42, s * 0.36, -0.08, 0, 0, 0, s * 0.18, { taperTop: 1.1 });
  plate(hips, 0.5, 0.22, 0.3, 0, -0.02, -0.18);
  chain(hips, [[0.52, 0.1, 0], [0.36, 0.1, 0.33], [0, 0.1, 0.4], [-0.36, 0.1, 0.33], [-0.52, 0.1, 0], [-0.36, 0.1, -0.33], [0, 0.1, -0.4], [0.36, 0.1, -0.33]], 0.12, 0.02, true);
  chain(hips, [[-0.42, 0.06, 0.3], [-0.2, -0.16, 0.44], [0.05, -0.22, 0.45], [0.3, -0.1, 0.4], [0.46, 0.06, 0.28]], 0.12, 0.02);
  chain(hips, [[-0.1, 0.08, 0.42], [-0.12, -0.15, 0.44], [-0.12, -0.42, 0.44]], 0.11, 0.018);
  chain(hips, [[0.14, 0.06, 0.42], [0.15, -0.2, 0.45], [0.14, -0.34, 0.45]], 0.11, 0.018);
  const loinGeo = tatteredCloth(0.46, 0.9, 0, 5, 0.32);
  const loinBackGeo = tatteredCloth(0.56, 0.7, 0, 9, 0.3);
  geos.push(loinGeo, loinBackGeo);
  const loin = addMesh(hips, loinGeo, clothMat, 0, 0.06, 0.4);
  const loinBack = addMesh(hips, loinBackGeo, clothMat, 0, 0.06, -0.36, 0, Math.PI, 0);

  // ---- Waist: stacked abdominal slabs over the dark core
  waist.position.set(0, 0.16, 0);
  part(waist, SPHERE, darkRockMat, 0, 0.08, 0, 0.44, 0.24, 0.3);
  for (const s of [-1, 1]) {
    plate(waist, 0.3, 0.2, 0.18, s * 0.17, 0.02, 0.26, 0.1, -s * 0.1, 0);
    plate(waist, 0.32, 0.2, 0.18, s * 0.17, 0.2, 0.28, 0.06, -s * 0.1, 0);
    plate(waist, 0.22, 0.34, 0.4, s * 0.42, 0.1, 0.0, 0, 0, s * 0.08);
  }

  // Oblique ribs interlock around a suspended crystalline heart.
  chest.position.set(0, .26, 0);
  part(chest, SPHERE, darkRockMat, 0, .48, 0, .76, .59, .438);
  const crystal = new THREE.OctahedronGeometry();
  geos.push(crystal);
  const core = part(chest, crystal, eyeMat, 0,.544,.521,.12,.212,.11);
  core.userData.mobile = true;
  glowAt(chest,0,.548,.657,.91);
  for (const s of [-1,1]) {
    plate(chest,.52,.45,.37,s*.396,.63,.286,-.13,s*.28,s*.42,{taperTop:1.18,bulge:.24,bevel:.35});
    plate(chest,.55,.21,.31,s*.292,.322,.266,0,s*.24,s*.45,{taperTop:1.22,chip:.18});
    plate(chest,.47,.169,.263,s*.241,.169,.218,0,s*.21,s*.39,{taperTop:1.24});
    plate(chest,.32,.65,.62,s*.58,.476,-.04,0,0,-s*.4,{taperTop:1.4});
    plate(chest,.3,.59,.42,s*.418,.912,-.16,-.47,0,s*.4,{taperTop:.34,chip:.2});
    vein(chest,[[0,.304,.508],[s*.16,.548,.554],[s*.084,.711,.51],[0,.803,.421]],.019);
    vein(chest,[[s*.121,.523,.551],[s*.261,.62,.539],[s*.39,.59,.511],[s*.536,.709,.458],[s*.65,.71,.367]],.023);
    vein(chest,[[s*.031,.21,.434],[s*.212,.269,.467],[s*.389,.359,.426],[s*.558,.451,.367]]);
    vein(chest,[[s*.03,.674,-.5],[s*.273,.756,-.479],[s*.356,.91,-.35]]);
  }
  plate(chest,.93,.78,.304,0,.53,-.314,.12,0,0,{taperTop:1.42,bevel:.36});
  part(chest,SPHERE,darkRockMat,0,.93,.23,.34,.2,.2);

  // Low, split mask tucked between the shoulder ridges.
  const neck = new THREE.Group();
  neck.position.set(0, 0.86, 0.26);
  chest.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.06, 0.06);
  head.scale.setScalar(1.18);
  neck.add(head);
  part(head, SPHERE, darkRockMat,0,.168,.017,.188,.21,.178);
  plate(head,.238,.332,.32,0,.261,-.029,-.2,0,.018,{taperTop:1.44,bevel:.44});
  for (const s of [-1,1]) {
    plate(head,.19,.112,.236,s*.096,.276,.106,-.17,s*.24,s*.36,{bevel:.33,taperTop:1.27});
    plate(head,.108,.222,.178,s*.112,.12,.12,.24,s*.37,-s*.37,{bevel:.29});
    part(head,SPHERE,eyeMat,s*.079,.206,.203,.071,.017,.024).rotation.z = s*.33;
    glowAt(head,s*.085,.205,.236,.24);
    vein(head,[[s*.084,.191,.218],[s*.119,.133,.211],[s*.064,.043,.22]],.011);
  }
  part(head,crystal,eyeMat,0,.32,.208,.019,.064,.028);
  const jaw = new THREE.Group();
  jaw.position.set(0, 0.04, 0.02);
  head.add(jaw);
  plate(jaw,.165,.155,.237,0,.006,.076,.12,0,0,{bevel:.3,taperTop:1.53});

  // ---- Arms: two-tier pauldrons, plated upper arm, flared gauntlet, blocky fist
  const makeArm = (sx: number) => {
    const clavicle = new THREE.Group();
    clavicle.position.set(sx * 0.88, 0.74, 0.02);
    chest.add(clavicle);
    plate(clavicle, 0.66, 0.46, 0.66, sx * 0.12, 0.16, 0, 0, 0, -sx * 0.32, { bevel: 0.35, taperTop: 0.8, bulge: 0.15 });
    plate(clavicle, 0.56, 0.3, 0.6, sx * 0.24, -0.1, 0.02, 0, 0, -sx * 0.5, { bevel: 0.3 });
    // Basalt columns point outwards, with asymmetrical broken tips.
    for (let i=0;i<3;i++) {
      const h = [.52,.66,.42][i] * (sx>0 ? .83 : 1);
      plate(clavicle,.236,h,.276,sx*(.018+i*.14),.282,-.218+i*.144,-.37,0,-sx*(.24+i*.33),
        {bevel:.18,chip:.25,taperTop:.18,taperDepth:.32});
    }
    vein(clavicle,[[-sx*.147,.099,.344],[sx*.039,.127,.365],[sx*.111,.243,.345],[sx*.292,.265,.333],[sx*.425,.385,.166]],.021);
    vein(clavicle,[[sx*.119,.24,.345],[sx*.187,.094,.371],[sx*.34,.018,.325]]);
    const upper = new THREE.Group();
    upper.position.set(sx * 0.2, -0.12, 0);
    clavicle.add(upper);
    addMesh(upper, golemGeo.bicep, darkRockMat).scale.setScalar(0.8);
    plate(upper, 0.42, 0.36, 0.42, 0, -0.18, 0.02, 0, 0, 0, { bevel: 0.3 });
    plate(upper, 0.46, 0.22, 0.46, 0, -0.42, 0.02, 0, 0, 0, { bevel: 0.3 });

    const fore = new THREE.Group();
    fore.position.set(0, -0.54, 0);
    upper.add(fore);
    addMesh(fore, golemGeo.forearm, darkRockMat).scale.setScalar(0.8);
    plate(fore, 0.5, 0.26, 0.5, 0, -0.06, 0.02, 0, 0, 0, { bevel: 0.3 });
    plate(fore, 0.56, 0.36, 0.56, 0, -0.34, 0.03, 0, 0, 0, { bevel: 0.25, taperTop: 0.88 });
    rivets(fore, [[0, -0.28, 0.32], [sx * 0.24, -0.3, 0.2]]);

    plate(fore,.28,.67,.48,sx*.228,-.217,.023,-.18,0,-sx*.23,{bevel:.35,taperTop:1.49,chip:.17});
    vein(fore,[[-sx*.21,-.23,.303],[-sx*.044,-.354,.342],[sx*.119,-.289,.324],[sx*.27,-.368,.291]],.022);
    vein(fore,[[sx*.111,-.283,.323],[sx*.104,-.163,.316],[sx*.245,-.066,.279]]);
    const wrist = new THREE.Group();
    wrist.scale.setScalar(1.19);
    wrist.position.set(0, -0.58, 0.04);
    fore.add(wrist);
    plate(wrist, 0.44, 0.3, 0.42, 0, -0.14, 0.04, 0, 0, 0, { bevel: 0.3 });
    const fingers = new THREE.Group();
    fingers.position.set(0, -0.26, 0.12);
    wrist.add(fingers);
    for (let k = 0; k < 4; k++) {
      plate(fingers, 0.1, 0.2, 0.13, (k - 1.5) * 0.105, -0.06, 0, 0, 0, 0, { bevel: 0.35, chip: 0.05 });
      plate(fingers, 0.095, 0.12, 0.12, (k - 1.5) * 0.105, -0.2, 0.03, 0.4, 0, 0, { bevel: 0.35, chip: 0.05 });
    }
    plate(wrist, 0.12, 0.2, 0.14, -sx * 0.22, -0.2, 0.14, 0.2, 0, sx * 0.5, { bevel: 0.35 });
    if (sx < 0) chain(wrist, [[0.05, -0.2, 0.2], [0.08, -0.45, 0.24], [0.06, -0.72, 0.22], [0.02, -0.9, 0.2]], 0.1, 0.017);
    return { clavicle, upper, fore, wrist, fingers };
  };
  const armL = makeArm(1);
  const armR = makeArm(-1);

  // ---- Legs: thigh plates, knee cop, heavy greaves, clawed stone feet
  const makeLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.4, -0.06, 0);
    hips.add(hip);
    addMesh(hip, golemGeo.thigh, darkRockMat).scale.setScalar(0.85);
    addMesh(hip, golemGeo.thigh, darkRockMat, 0, -0.14, 0).scale.setScalar(0.8);
    plate(hip, 0.5, 0.56, 0.48, 0, -0.27, 0.02, 0, 0, 0, { bevel: 0.3, taperTop: 1.1 });
    plate(hip, 0.32, 0.26, 0.22, 0, -0.6, 0.2, -0.2, 0, 0, { bevel: 0.35 });

    const shin = new THREE.Group();
    shin.position.set(0, -0.63, 0);
    hip.add(shin);
    addMesh(shin, golemGeo.calf, darkRockMat).scale.setScalar(0.85);
    addMesh(shin, golemGeo.calf, darkRockMat, 0, -0.14, 0).scale.setScalar(0.8);
    plate(shin, 0.5, 0.6, 0.5, 0, -0.25, 0.02, 0, 0, 0, { bevel: 0.28, taperTop: 1.12 });
    rivets(shin, [[sx * 0.12, -0.08, 0.3], [-sx * 0.12, -0.08, 0.3]]);

    vein(shin,[[sx*.02,-.047,.286],[sx*.111,-.175,.282],[sx*.047,-.238,.281],[sx*.111,-.406,.275]]);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.55, 0.04);
    shin.add(ankle);
    plate(ankle, 0.5, 0.18, 0.5, 0, 0.02, 0.08, 0, 0, 0, { bevel: 0.3, taperTop: 0.85 });
    for (let t = 0; t < 3; t++) {
      plate(ankle, 0.14, 0.12, 0.26, (t - 1) * 0.16, -0.01, 0.38, 0.12, (t - 1) * 0.25, 0, { taperTop: 0.6, taperDepth: 0.7, bevel: 0.3 });
    }
    plate(ankle, 0.16, 0.12, 0.18, 0, -0.01, -0.22, 0, 0, 0, { taperTop: 0.6 });
    return { hip, shin, ankle };
  };
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  stoneMat.userData.flame = true;
  for (const joint of [chest, head, armL.clavicle, armR.clavicle, armL.fore, armR.fore]) joint.userData.flame = true;
  loin.userData.mobile = loinBack.userData.mobile = true;
  const freeBatches = batchSculpt(root);
  const ui = finishSpirit(root, 3.58, 1.52);
  let stompT = 0;
  let idleT = 0;
  let moveBlend = 0;
  let sprintBlend = 0;

  const easeOutCubic = (x: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(x, 0, 1), 3);
  const easeInOutSine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * THREE.MathUtils.clamp(x, 0, 1));

  return {
    root,
    ring: ui.ring,
    hpBarGroup: ui.hpBarGroup,
    hpFill: ui.hpFill,
    hpBarY: 3.58,
    update(dt, o) {
      ui.animate(dt, o);
      moveBlend = damp(moveBlend, o.moving, 9.5, dt);
      sprintBlend = damp(sprintBlend, (o.sprinting ?? 0) * o.moving, 8.5, dt);
      const speedNorm = THREE.MathUtils.clamp(o.speed / 8.5, 0, 1.45);
      const runBlend = THREE.MathUtils.clamp(sprintBlend + Math.max(0, speedNorm - 0.55) * 0.65 * moveBlend, 0, 1);

      // Fast, athletic bipedal leg turnover when running; independent calm breath clock when idle
      const cadence = (5.6 + speedNorm * 4.2 + runBlend * 3.4) * moveBlend;
      stompT += dt * cadence;
      idleT += dt * 1.9;
      const breath = Math.sin(idleT);

      const windup = o.state === 'windup';
      const strike = o.state === 'strike';
      const style = (o.attackStyle ?? 0) % 4;
      const p = THREE.MathUtils.clamp(o.attackProg ?? 0.5, 0, 1);

      const power = windup ? easeOutCubic(p) : strike ? 1 - easeInOutSine(p) : 0;
      const heat = 1 + .08 * Math.sin(idleT * 2.2) + power * .38;
      core.rotation.y += dt * (1.34 + power * 5);
      core.scale.set(.104 * heat, .19 * heat, .094 * heat);
      eyeMat.color.copy(aura.glow).lerp(aura.edge, .08 + power * .54).multiplyScalar(heat);
      // ---- Bipedal run/walk leg kinematics (contact -> recoil -> push-off -> high-knee swing)
      const phL = stompT, phR = stompT + Math.PI;
      const strideAmp = (0.56 + runBlend * 0.36) * moveBlend;
      const evalLeg = (ph: number, sx: number) => {
        const s = Math.sin(ph), s2 = Math.sin(2 * ph);
        // Asymmetric stride: snappy forward whip + grounded powerful push-off
        const hipX = (s - 0.16 * s2) * strideAmp - 0.08 * runBlend * moveBlend;
        // High-knee recovery tuck during swing + muscular knee cushion on impact
        const swingTuck = Math.pow(Math.max(0, -Math.cos(ph - 0.22)), 1.35) * (0.72 + runBlend * 0.56);
        const stanceRecoil = Math.pow(Math.max(0, Math.cos(ph + 0.35)), 2.0) * (0.20 + runBlend * 0.18);
        const kneeX = 0.14 * (1 - moveBlend) + (0.08 + swingTuck + stanceRecoil) * moveBlend;
        // Ankle plantarflexes on toe-off and dorsiflexes to clear the ground during forward swing
        const toeOff = Math.pow(Math.max(0, s), 1.6) * (0.26 + runBlend * 0.18);
        const dorsiflex = Math.max(0, -s) * 0.16;
        const ankleX = (-hipX * 0.42 - kneeX * 0.32 + toeOff - dorsiflex) * moveBlend;
        // Subtle natural hip abduction so armoured thighs clear the pelvis cleanly
        const hipZ = sx * (0.045 + Math.max(0, -s) * (0.045 + runBlend * 0.035) * moveBlend);
        return { hipX, hipZ, kneeX, ankleX };
      };
      const lLeg = evalLeg(phL, 1);
      const rLeg = evalLeg(phR, -1);

      // ---- Core weight, double-frequency stride bounce, contrapposto spine torsion & turn banking
      const bounce = -Math.cos(2 * stompT - 0.28);
      const bank = THREE.MathUtils.clamp(-(o.turnRate ?? 0) * 0.055, -0.18, 0.18);
      let hipsY = 0.96 + (bounce * (0.068 + runBlend * 0.055) - 0.035 * runBlend) * moveBlend + breath * 0.022 * (1 - moveBlend);
      const landing = strike && style === 3 ? Math.sin(Math.PI * p * 2) * (1 - p) : 0;
      let hipsX = -Math.sin(stompT) * (.079 + runBlend * .018) * moveBlend;
      let hipsYaw = -Math.sin(stompT) * (0.11 + runBlend * 0.07) * moveBlend;
      let hipsRoll = Math.sin(stompT) * (0.042 + runBlend * 0.028) * moveBlend + bank * 0.65;
      let hipsPitch = 0.06 + (0.08 + 0.14 * runBlend) * moveBlend;

      let waistYaw = Math.sin(stompT - 0.14) * (0.14 + runBlend * 0.10) * moveBlend;
      let waistPitch = 0.04 + (0.06 + 0.09 * runBlend) * moveBlend;
      let chestYaw = Math.sin(stompT - 0.24) * (0.18 + runBlend * 0.14) * moveBlend;
      let chestPitch = 0.05 + (0.07 + 0.11 * runBlend) * moveBlend + bounce * 0.028 * moveBlend + breath * 0.026 * (1 - moveBlend);
      let chestRoll = -Math.sin(stompT - 0.16) * (0.035 + runBlend * 0.022) * moveBlend + bank * 0.45;

      // ---- Athletic arm drive with shoulder-girdle follow-through, cross-body arc & elbow lag
      const armDriveL = -Math.sin(phL - 0.12) - 0.14 * Math.sin(2 * (phL - 0.12));
      const armDriveR = -Math.sin(phR - 0.12) - 0.14 * Math.sin(2 * (phR - 0.12));
      const fwdL = Math.max(0, -armDriveL), backL = Math.max(0, armDriveL);
      const fwdR = Math.max(0, -armDriveR), backR = Math.max(0, armDriveR);
      const armAmp = (0.68 + runBlend * 0.44) * moveBlend;

      let clavLY = fwdL * (0.045 + runBlend * 0.035) * moveBlend + breath * 0.022 * (1 - moveBlend);
      let clavRY = fwdR * (0.045 + runBlend * 0.035) * moveBlend + breath * 0.022 * (1 - moveBlend);
      let clavLZ = (0.035 + fwdL * 0.075 - backL * 0.045) * moveBlend + breath * 0.02 * (1 - moveBlend);
      let clavRZ = -(0.035 + fwdR * 0.075 - backR * 0.045) * moveBlend - breath * 0.02 * (1 - moveBlend);
      let clavLYaw = -armDriveL * (0.10 + runBlend * 0.07) * moveBlend;
      let clavRYaw = armDriveR * (0.10 + runBlend * 0.07) * moveBlend;

      let armLX = armDriveL * armAmp - (0.10 + runBlend * 0.22) * moveBlend - 0.06 * (1 - moveBlend);
      let armRX = armDriveR * armAmp - (0.10 + runBlend * 0.22) * moveBlend - 0.06 * (1 - moveBlend);
      let armLY = -(0.12 + fwdL * (0.22 + runBlend * 0.10)) * moveBlend - 0.06 * (1 - moveBlend);
      let armRY = (0.12 + fwdR * (0.22 + runBlend * 0.10)) * moveBlend + 0.06 * (1 - moveBlend);
      let armLZ = (0.09 + backL * 0.055 - fwdL * 0.03) * moveBlend + 0.08 * (1 - moveBlend);
      let armRZ = -(0.09 + backR * 0.055 - fwdR * 0.03) * moveBlend - 0.08 * (1 - moveBlend);

      // Forearm bends tightly on forward drive and opens with delayed momentum on backswing
      const foreLagL = Math.sin(phL - 0.36);
      const foreLagR = Math.sin(phR - 0.36);
      let foreLX = -0.32 * (1 - moveBlend) + (-0.52 - runBlend * 0.62 - Math.max(0, foreLagL) * (0.36 + runBlend * 0.22) + Math.max(0, -foreLagL) * 0.16) * moveBlend;
      let foreRX = -0.32 * (1 - moveBlend) + (-0.52 - runBlend * 0.62 - Math.max(0, foreLagR) * (0.36 + runBlend * 0.22) + Math.max(0, -foreLagR) * 0.16) * moveBlend;
      let wristLX = Math.sin(phL - 0.55) * (0.12 + runBlend * 0.08) * moveBlend;
      let wristRX = Math.sin(phR - 0.55) * (0.12 + runBlend * 0.08) * moveBlend;
      let fingerCurlL = 0.45 + runBlend * 0.55, fingerCurlR = 0.45 + runBlend * 0.55;

      let legHipL = lLeg.hipX - 0.06 * (1 - moveBlend), legHipR = rLeg.hipX - 0.06 * (1 - moveBlend);
      let legHipZL = lLeg.hipZ, legHipZR = rLeg.hipZ;
      let legKneeL = lLeg.kneeX, legKneeR = rLeg.kneeX;
      let legAnkleL = lLeg.ankleX, legAnkleR = rLeg.ankleX;
      let jawOpen = 0.02 + Math.max(0, breath) * 0.015 * (1 - moveBlend);

      if (windup) {
        const e = easeOutCubic(p);
        hipsYaw = 0; chestRoll = 0; clavLYaw = 0; clavRYaw = 0; armLY = 0; armRY = 0; legHipZL = 0.05; legHipZR = -0.05;
        fingerCurlL = 1.25; fingerCurlR = 1.25; jawOpen = 0.24 * e;
        if (style === 0) {
          // Move 0: Right Heavy Haymaker coil
          hipsY = 0.96 - 0.16 * e; hipsPitch = 0.18 * e; hipsRoll = -0.16 * e;
          waistYaw = -0.42 * e; chestYaw = -0.62 * e; chestPitch = 0.16 * e;
          clavRZ = -0.24 * e; clavLZ = 0.16 * e;
          armRX = 0.72 * e; armRZ = -0.98 * e; foreRX = -1.12 * e; wristRX = 0.25 * e;
          armLX = -1.10 * e; armLZ = 0.42 * e; foreLX = -0.72 * e;
          legHipL = -0.36 * e; legKneeL = 0.48 * e; legHipR = 0.34 * e; legKneeR = 0.32 * e;
        } else if (style === 1) {
          // Move 1: Left Crushing Uppercut coil
          hipsY = 0.96 - 0.22 * e; hipsPitch = 0.26 * e; hipsRoll = 0.18 * e;
          waistYaw = 0.40 * e; chestYaw = 0.56 * e; chestPitch = 0.26 * e;
          clavLZ = 0.26 * e; clavRZ = -0.16 * e;
          armLX = 0.82 * e; armLZ = 0.74 * e; foreLX = -1.24 * e; wristLX = 0.30 * e;
          armRX = -1.18 * e; armRZ = -0.40 * e; foreRX = -0.58 * e;
          legHipL = 0.36 * e; legKneeL = 0.40 * e; legHipR = -0.38 * e; legKneeR = 0.48 * e;
        } else if (style === 2) {
          // Move 2: Brute Double-Arm Charge Lunge coil (hunch low like a battering ram!)
          hipsY = 0.96 - 0.22 * e; hipsPitch = 0.36 * e;
          waistPitch = 0.18 * e; chestPitch = 0.26 * e;
          clavLZ = 0.20 * e; clavRZ = -0.20 * e;
          armLX = 0.95 * e; armLZ = 0.52 * e; foreLX = -1.05 * e;
          armRX = 0.95 * e; armRZ = -0.52 * e; foreRX = -1.05 * e;
          legHipL = -0.42 * e; legKneeL = 0.56 * e; legHipR = 0.36 * e; legKneeR = 0.42 * e;
          jawOpen = 0.34 * e;
        } else {
          // Move 3: Leaping Colossal Ground Smash (leaps up into the air raising both boulders!)
          const leap = Math.sin(p * Math.PI * 0.65) * 0.58;
          hipsY = 0.96 + leap; hipsPitch = -0.14 * e;
          waistPitch = -0.18 * e; chestPitch = -0.30 * e;
          clavLY = 0.16 * e; clavRY = 0.16 * e; clavLZ = 0.28 * e; clavRZ = -0.28 * e;
          armLX = -2.90 * e; armLZ = -0.22 * e; foreLX = -0.45 * e;
          armRX = -2.90 * e; armRZ = 0.22 * e; foreRX = -0.45 * e;
          legHipL = -0.36 * e; legKneeL = 0.62 * e; legHipR = -0.36 * e; legKneeR = 0.62 * e;
          jawOpen = 0.42 * e;
        }
      } else if (strike) {
        const snap = 1 - .78 * easeInOutSine((p - .28) / .72);
        hipsYaw = 0; chestRoll = 0; clavLYaw = 0; clavRYaw = 0; armLY = 0; armRY = 0; legHipZL = 0.05; legHipZR = -0.05;
        fingerCurlL = 1.32; fingerCurlR = 1.32; jawOpen = 0.32 * (1 - p * 0.6);
        if (style === 0) {
          hipsY = 0.96 - 0.08 * snap; hipsRoll = 0.20 * snap; hipsPitch = 0.18 * snap;
          waistYaw = 0.46 * snap; chestYaw = 0.68 * snap; chestPitch = 0.24 * snap;
          clavRY = 0.08 * snap; clavRZ = 0.24 * snap;
          armRX = -1.58 * snap; armRZ = 0.92 * snap; foreRX = -0.18 * snap; wristRX = -0.22 * snap;
          armLX = 0.62 * snap; armLZ = 0.30 * snap; foreLX = -0.66 * snap;
          legHipL = 0.38 * snap; legKneeL = 0.24 * snap; legHipR = -0.34 * snap; legKneeR = 0.46 * snap;
        } else if (style === 1) {
          hipsY = 0.96 + 0.12 * snap; hipsRoll = -0.20 * snap; hipsPitch = -0.08 * snap;
          waistYaw = -0.46 * snap; chestYaw = -0.60 * snap; chestPitch = -0.16 * snap;
          clavLY = 0.16 * snap; clavLZ = -0.20 * snap;
          armLX = -2.42 * snap; armLZ = -0.36 * snap; foreLX = -0.14 * snap; wristLX = -0.25 * snap;
          armRX = 0.60 * snap; armRZ = -0.28 * snap; foreRX = -0.64 * snap;
          legHipL = -0.32 * snap; legKneeL = 0.40 * snap; legHipR = 0.36 * snap; legKneeR = 0.22 * snap;
        } else if (style === 2) {
          // Double-arm crushing clap/ram smash forward!
          hipsY = 0.96 - 0.12 * snap; hipsPitch = 0.30 * snap;
          waistPitch = 0.16 * snap; chestPitch = 0.28 * snap;
          armLX = -1.65 * snap; armLZ = -0.52 * snap; foreLX = -0.25 * snap;
          armRX = -1.65 * snap; armRZ = 0.52 * snap; foreRX = -0.25 * snap;
          legHipL = 0.42 * snap; legKneeL = 0.26 * snap; legHipR = -0.38 * snap; legKneeR = 0.52 * snap;
        } else {
          // Crashing earth-shattering ground smash!
          hipsY = 0.96 - 0.28 * snap; hipsPitch = 0.28 * snap;
          waistPitch = 0.28 * snap; chestPitch = 0.40 * snap;
          clavLY = -0.12 * snap; clavRY = -0.12 * snap; clavLZ = -0.18 * snap; clavRZ = 0.18 * snap;
          armLX = -1.35 * snap; armLZ = -0.18 * snap; foreLX = -0.10 * snap;
          armRX = -1.35 * snap; armRZ = 0.18 * snap; foreRX = -0.10 * snap;
          legHipL = -0.42 * snap; legKneeL = 0.68 * snap; legHipR = -0.42 * snap; legKneeR = 0.68 * snap;
          jawOpen = 0.46 * (1 - p * 0.5);
        }
      }

      hipsY -= .096 * landing;
      chestPitch += .13 * landing;
      const kBody = strike ? 24 : windup ? 16 : (12 + moveBlend * (6 + runBlend * 5));
      const kArm = strike ? 28 : windup ? 17 : (13 + moveBlend * (7 + runBlend * 6));
      const kLeg = strike ? 24 : windup ? 16 : (13 + moveBlend * (8 + runBlend * 7));

      hips.position.y = damp(hips.position.y, hipsY, kBody, dt);
      hips.position.x = damp(hips.position.x, hipsX, kBody, dt);
      hips.rotation.y = damp(hips.rotation.y, hipsYaw, kBody, dt);
      hips.rotation.z = damp(hips.rotation.z, hipsRoll, kBody, dt);
      hips.rotation.x = damp(hips.rotation.x, hipsPitch, kBody, dt);

      waist.rotation.y = damp(waist.rotation.y, waistYaw, kBody, dt);
      waist.rotation.x = damp(waist.rotation.x, waistPitch, kBody, dt);
      chest.rotation.y = damp(chest.rotation.y, chestYaw, kBody, dt);
      chest.rotation.x = damp(chest.rotation.x, chestPitch, kBody, dt);
      chest.rotation.z = damp(chest.rotation.z, chestRoll, kBody, dt);

      armL.clavicle.position.y = damp(armL.clavicle.position.y, 0.74 + clavLY, kArm, dt);
      armR.clavicle.position.y = damp(armR.clavicle.position.y, 0.74 + clavRY, kArm, dt);
      armL.clavicle.rotation.z = damp(armL.clavicle.rotation.z, clavLZ, kArm, dt);
      armR.clavicle.rotation.z = damp(armR.clavicle.rotation.z, clavRZ, kArm, dt);
      armL.clavicle.rotation.y = damp(armL.clavicle.rotation.y, clavLYaw, kArm, dt);
      armR.clavicle.rotation.y = damp(armR.clavicle.rotation.y, clavRYaw, kArm, dt);

      armL.upper.rotation.x = damp(armL.upper.rotation.x, armLX, kArm, dt);
      armL.upper.rotation.y = damp(armL.upper.rotation.y, armLY, kArm, dt);
      armL.upper.rotation.z = damp(armL.upper.rotation.z, armLZ, kArm, dt);
      armL.fore.rotation.x = damp(armL.fore.rotation.x, foreLX, kArm, dt);
      armL.wrist.rotation.x = damp(armL.wrist.rotation.x, wristLX, kArm, dt);
      armL.fingers.rotation.x = damp(armL.fingers.rotation.x, -fingerCurlL, 15, dt);

      armR.upper.rotation.x = damp(armR.upper.rotation.x, armRX, kArm, dt);
      armR.upper.rotation.y = damp(armR.upper.rotation.y, armRY, kArm, dt);
      armR.upper.rotation.z = damp(armR.upper.rotation.z, armRZ, kArm, dt);
      armR.fore.rotation.x = damp(armR.fore.rotation.x, foreRX, kArm, dt);
      armR.wrist.rotation.x = damp(armR.wrist.rotation.x, wristRX, kArm, dt);
      armR.fingers.rotation.x = damp(armR.fingers.rotation.x, -fingerCurlR, 15, dt);

      legL.hip.rotation.x = damp(legL.hip.rotation.x, legHipL, kLeg, dt);
      legL.hip.rotation.z = damp(legL.hip.rotation.z, legHipZL, kLeg, dt);
      legL.shin.rotation.x = damp(legL.shin.rotation.x, legKneeL, kLeg, dt);
      legL.ankle.rotation.x = damp(legL.ankle.rotation.x, legAnkleL, kLeg, dt);

      legR.hip.rotation.x = damp(legR.hip.rotation.x, legHipR, kLeg, dt);
      legR.hip.rotation.z = damp(legR.hip.rotation.z, legHipZR, kLeg, dt);
      legR.shin.rotation.x = damp(legR.shin.rotation.x, legKneeR, kLeg, dt);
      legR.ankle.rotation.x = damp(legR.ankle.rotation.x, legAnkleR, kLeg, dt);

      // Head counters hunched torso pitch & swing twist and looks into turns!
      const totalTwist = hips.rotation.y + waist.rotation.y + chest.rotation.y;
      const totalPitch = hips.rotation.x + waist.rotation.x + chest.rotation.x;
      const turnLook = THREE.MathUtils.clamp((o.turnRate ?? 0) * 0.08, -0.28, 0.28);
      neck.rotation.y = damp(neck.rotation.y, -totalTwist * 0.48 + turnLook * 0.45, 14, dt);
      head.rotation.y = damp(head.rotation.y, -totalTwist * 0.40 + turnLook * 0.55 + Math.sin(idleT * 0.45) * 0.09 * (1 - moveBlend), 14, dt);
      head.rotation.x = damp(head.rotation.x, -totalPitch * 0.76 + bounce * 0.025 * moveBlend, 13, dt);
      jaw.rotation.x = damp(jaw.rotation.x, jawOpen * 0.4, 14, dt);
      // Loincloth trails the stride with dynamic kick and lateral sway
      loin.rotation.x = damp(loin.rotation.x, -Math.max(legHipL, legHipR) * 0.65 - moveBlend * (0.18 + runBlend * 0.16), 11, dt);
      loin.rotation.z = damp(loin.rotation.z, -hips.rotation.y * 0.55, 10, dt);
      loinBack.rotation.x = damp(loinBack.rotation.x, Math.min(legHipL, legHipR) * 0.55 + moveBlend * (0.22 + runBlend * 0.20), 11, dt);
      loinBack.rotation.z = damp(loinBack.rotation.z, hips.rotation.y * 0.55, 10, dt);
    },
    setFlash: ui.setFlash,
    setHpFrac: ui.setHpFrac,
    dispose() {
      freeBatches();
      for (const m of [stoneMat, darkRockMat, rivetMat, chainMat, clothMat, eyeMat]) m.dispose();
      for (const g of geos) g.dispose();
      ui.disposeUi();
    },
  };
}

export function createCompanionModel(kind: CompanionKind, member = 0): CompanionModel {
  aura.sync(selectedElement);
  if (kind === 'lobo' || kind === 'leon') return buildPredator(kind === 'leon', member);
  if (kind === 'aguila') return buildEagle();
  if (kind === 'esqueleto' || kind === 'soldado') return buildSkeleton(member, kind === 'soldado');
  return buildGolem();
}
