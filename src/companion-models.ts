// Japanese Manga / Dark-Fantasy Yokai-Samurai 3D sculpted models, 512px procedural PBR
// textures with real tangent-space normal maps, sumi-e ink outlines, and damped fluid
// animations for all 5 player companions:
//   1. Lobo Guardián      (Ōkami spirit wolf with sacred shimenawa rope & swaying shide talismans)
//   2. León Dorado        (Imperial Komainu/Shishi with flame-swept manga mane & brass temple bell)
//   3. Águila Imperial    (Tengu-Washi raptor with cambered scimitar wings & sumi-e plumage)
//   4. Guerrero Esqueleto (Undead Samurai with curved ribcage, soul-fire core, kabuto & ō-yoroi)
//   5. Gólem de Piedra    (Ancient Niō Temple Colossus with sculpted stone anatomy, halo & 3-hit combo)
import * as THREE from 'three';
import { ACTOR_LAYER } from './ascii';
import { createBeast } from './beasts';
import { addFurShells, earGeo, ensureSmoothNormals, getFurTextures, limbGeo, loftMesh, taperTube } from './beast-art';
import {
  buildTassetPanel, forgedMetalPBR, heightToNormalTex
} from './class-armor';
import { mangaFinish } from './manga-art';
import { CLS, M, markCombatFx, shadowTree, tagMat, tagTree } from './materials';
import { mandalaTex, softGlowTex } from './vfx-art';
import { chainGeo, featherGeo, getFeatherTex, getLamellarTex, ribbonLock, soulFire, stonePlate, tatteredCloth } from './companion-art';

export type CompanionKind = 'lobo' | 'esqueleto' | 'aguila' | 'leon' | 'golem';

export interface CompanionAnimInput {
  moving: number;
  speed: number;
  state: 'idle' | 'windup' | 'strike' | 'dive';
  turnRate?: number;
  attackStyle?: number;
  attackProg?: number;
  /** 0 = walking, 1 = full sprint (matched to player sprint / catch-up speed) */
  sprinting?: number;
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

// ============================================================ Shared Manga Ink Outline Material
// The contour is a back-face shell pushed out along the (seam-smoothed) normal by a fixed width
// in view space. (Scaling a copy of the mesh around its pivot instead slid the shell off any part
// built away from its origin, e.g. the wolf's torso and skull, and buried them in black.)
const inkMats = new Map<number, THREE.MeshBasicMaterial>();
function inkOutlineMat(width: number): THREE.MeshBasicMaterial {
  const w = Math.round(width * 2000) / 2000;
  const hit = inkMats.get(w);
  if (hit) return hit;
  const mat = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uInkWidth = { value: w };
    sh.vertexShader = 'attribute vec3 smoothNormal;\nuniform float uInkWidth;\n' + sh.vertexShader.replace('#include <project_vertex>', `
vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
vec3 inkN = normalize(normalMatrix * smoothNormal);
mvPosition.xyz += inkN * uInkWidth * clamp(-mvPosition.z / 7.0, 0.7, 2.2);
gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => 'inkOutline';
  tagMat(mat, CLS.actor);
  inkMats.set(w, mat);
  return mat;
}

/** Adds thin sumi-e ink contour shells to sculpted meshes (skipping FX, eyes and fur shells). */
function addMangaInkOutlines(root: THREE.Object3D, thickness = 1.032) {
  const base = (thickness - 1) * 0.32;
  const targets: THREE.Mesh[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.noOutline) return;
    const mat = m.material as THREE.Material;
    if (!mat || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial || mat.transparent) return;
    targets.push(m);
  });
  const ws = new THREE.Vector3();
  for (const m of targets) {
    ensureSmoothNormals(m.geometry);
    m.geometry.computeBoundingSphere();
    m.getWorldScale(ws);
    // small pieces (claws, nose, rivets) get a finer line so they don't turn into ink blobs
    const size = m.geometry.boundingSphere!.radius * Math.max(ws.x, ws.y, ws.z);
    const shell = new THREE.Mesh(m.geometry, inkOutlineMat(base * THREE.MathUtils.clamp(size / 0.18, 0.3, 1)));
    shell.castShadow = false;
    shell.receiveShadow = false;
    shell.userData.noOutline = true;
    shell.layers.enable(ACTOR_LAYER);
    m.add(shell);
  }
}

// ============================================================ Diffuse Neon Outline Material
// Dual-layer BackSide additive Fresnel-feathered shells pushed along smoothNormal:
// brightest where the contour hugs the silhouette, dissolving softly to 0 at the outer rim.
const neonOutlineMats = new Map<string, THREE.ShaderMaterial>();
function neonOutlineMat(width: number, colorHex: number, opacity: number, falloff: number): THREE.ShaderMaterial {
  const w = Math.round(width * 2000) / 2000;
  const key = `${w}|${colorHex}|${opacity}|${falloff}`;
  const hit = neonOutlineMats.get(key);
  if (hit) return hit;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uWidth: { value: w },
      uColor: { value: new THREE.Color(colorHex) },
      uCoreColor: { value: new THREE.Color(0xc8ffff) },
      uOpacity: { value: opacity },
      uFalloff: { value: falloff },
    },
    vertexShader: /* glsl */`
      attribute vec3 smoothNormal;
      uniform float uWidth;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * smoothNormal);
        mvPosition.xyz += n * uWidth * clamp(-mvPosition.z / 7.0, 0.75, 2.3);
        vViewNormal = n;
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uOpacity;
      uniform float uFalloff;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(dot(-normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float glow = pow(smoothstep(0.0, 0.72, ndv), uFalloff);
        vec3 col = mix(uColor, uCoreColor, pow(glow, 1.8) * 0.55);
        gl_FragColor = vec4(col, glow * uOpacity);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  tagMat(mat, CLS.fx);
  neonOutlineMats.set(key, mat);
  return mat;
}

/** Replaces harsh black ink contours with a two-pass diffused neon aura hugging every sculpted piece. */
function addNeonDiffuseOutlines(root: THREE.Object3D, colorHex = 0x1cf2ff, thickness = 1.045) {
  const base = (thickness - 1) * 0.34;
  const targets: THREE.Mesh[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.noOutline) return;
    const mat = m.material as THREE.Material;
    if (!mat || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial || mat.transparent) return;
    targets.push(m);
  });
  const ws = new THREE.Vector3();
  for (const m of targets) {
    ensureSmoothNormals(m.geometry);
    m.geometry.computeBoundingSphere();
    m.getWorldScale(ws);
    const size = m.geometry.boundingSphere!.radius * Math.max(ws.x, ws.y, ws.z);
    const w = base * THREE.MathUtils.clamp(size / 0.18, 0.35, 1.05);

    const inner = new THREE.Mesh(m.geometry, neonOutlineMat(w * 1.15, colorHex, 0.76, 1.35));
    inner.castShadow = false;
    inner.receiveShadow = false;
    inner.renderOrder = 2;
    inner.userData.noOutline = true;
    inner.layers.enable(ACTOR_LAYER);
    m.add(inner);

    const outer = new THREE.Mesh(m.geometry, neonOutlineMat(w * 2.55, 0x00b4ff, 0.34, 1.85));
    outer.castShadow = false;
    outer.receiveShadow = false;
    outer.renderOrder = 1;
    outer.userData.noOutline = true;
    outer.layers.enable(ACTOR_LAYER);
    m.add(outer);
  }
}

// ============================================================ High-Res Procedural PBR Texture Cache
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

/** 256px Patinated antique temple bronze with verdigris recesses & rivets. */
function getMangaBronzePBR(): PbrSet {
  return makePbrSet('manga-bronze', 256, 2.2, (ac, hc, s) => {
    ac.fillStyle = '#9a773c'; ac.fillRect(0, 0, s, s);
    hc.fillStyle = '#808080'; hc.fillRect(0, 0, s, s);
    for (let i = 0; i < 360; i++) {
      const y = h2(i * 11.3) * s;
      ac.strokeStyle = h2(i * 3.1) > 0.5 ? 'rgba(240,206,126,0.16)' : 'rgba(42,26,12,0.20)';
      ac.lineWidth = 1.2; ac.beginPath(); ac.moveTo(0, y); ac.lineTo(s, y); ac.stroke();
    }
    for (let i = 0; i < 28; i++) {
      const x = h2(i * 29.7) * s, y = h2(i * 41.3) * s, r = 6 + h2(i * 9.1) * 16;
      const g = ac.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(66,154,122,0.36)'); g.addColorStop(1, 'rgba(66,154,122,0)');
      ac.fillStyle = g; ac.beginPath(); ac.arc(x, y, r, 0, Math.PI * 2); ac.fill();
    }
    for (let i = 0; i < 8; i++) {
      const rx = (i + 0.5) * (s / 8);
      for (const ry of [28, 228]) {
        ac.fillStyle = '#d8b264'; ac.beginPath(); ac.arc(rx, ry, 5, 0, Math.PI * 2); ac.fill();
        hc.fillStyle = '#ececec'; hc.beginPath(); hc.arc(rx, ry, 5, 0, Math.PI * 2); hc.fill();
      }
    }
  });
}

/** 512px Aged ivory bone with ink striations & anatomical shading. */
function getMangaBonePBR(): PbrSet {
  return makePbrSet('manga-bone', 512, 2.0, (ac, hc, s) => {
    ac.fillStyle = '#ece3d0'; ac.fillRect(0, 0, s, s);
    hc.fillStyle = '#848484'; hc.fillRect(0, 0, s, s);
    for (let i = 0; i < 650; i++) {
      const x = h2(i * 9.7) * s, y = h2(i * 13.3) * s, len = 24 + h2(i * 21.1) * 80;
      const light = h2(i * 4.7) > 0.48;
      ac.strokeStyle = light ? 'rgba(255,252,244,0.28)' : 'rgba(110,94,74,0.26)';
      ac.lineWidth = 1.4; ac.beginPath(); ac.moveTo(x, y); ac.lineTo(x + (h2(i) - 0.5) * 4, y + len); ac.stroke();
      hc.strokeStyle = light ? 'rgba(176,176,176,0.34)' : 'rgba(84,84,84,0.34)';
      hc.beginPath(); hc.moveTo(x, y); hc.lineTo(x, y + len); hc.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const x = h2(i * 37.3) * s, y = h2(i * 43.1) * s, r = 8 + h2(i * 11.1) * 22;
      const g = ac.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(96,82,64,0.28)'); g.addColorStop(1, 'rgba(96,82,64,0)');
      ac.fillStyle = g; ac.beginPath(); ac.arc(x, y, r, 0, Math.PI * 2); ac.fill();
    }
  });
}

// ============================================================ Shared Primitives & Finalizer
const SPHERE = withWhiteColors(new THREE.SphereGeometry(1, 16, 12));
const CONE = withWhiteColors(new THREE.ConeGeometry(1, 1, 8));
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

function finalizeCompanionRoot(root: THREE.Group, color: number, hpBarY: number, ringScale = 0.95, inkThickness = 1.032) {
  if (inkThickness > 1) addMangaInkOutlines(root, inkThickness);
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

// ============================================================ 1. LOBO GUARDIÁN (ŌKAMI ESPÍRITU)
interface BeastRig {
  body: THREE.Group; head: THREE.Group; tail: THREE.Group; jaw: THREE.Group | null;
  legs: { joint: THREE.Group; lower?: THREE.Group; front: boolean; side: number }[];
}

// Shaggy spirit-wolf locks: pointed chest ruff hanging down, cheek flares, bushy tail plumes
const wolfRuffLock = ribbonLock([[0, 0, 0], [0, -0.1, 0.05], [0, -0.22, 0.04], [0, -0.32, -0.02]], 0.11, 0.05, [0, 0, 1], 10, 7);
const wolfNapeLock = ribbonLock([[0, 0, 0], [0, 0.07, -0.1], [0, 0.09, -0.24]], 0.1, 0.045, [0, 1, 0], 8, 6);
const wolfTailPlume = ribbonLock([[0, 0, 0], [0, -0.06, -0.14], [0, -0.1, -0.3]], 0.13, 0.07, [0, 1, 0], 10, 7);
const wolfBrowMark = taperTube([[0, 0, 0], [0.02, 0.03, -0.06], [0.03, 0.04, -0.15], [0.02, 0.03, -0.22]], 0.011, 0.002, 5, 10);
const wolfCheekMark = taperTube([[0, 0, 0], [0.025, -0.03, -0.05], [0.04, -0.07, -0.1]], 0.009, 0.002, 5, 8);

function buildWolf(color: number): CompanionModel {
  // Midnight-blue spirit wolf: near-black navy pelt, steel-blue chest and legs, glowing cyan eyes & markings
  const beast = createBeast({ species: 'wolf', coat: 0x1b2847, trim: 0x2a426f, saddle: 0x131d36, eye: 0x7ff6ff, alpha: true });
  const root = new THREE.Group();
  root.add(beast.root);
  beast.ring.visible = false;
  const rig = beast.root.userData.rig as BeastRig;

  const furMap = getFurTextures('wolf').map;
  const furMats: THREE.MeshStandardMaterial[] = [];
  beast.root.traverse(o => {
    const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (mm?.isMeshStandardMaterial && mm.map === furMap && !furMats.includes(mm)) furMats.push(mm);
  });
  for (const mm of furMats) { mm.roughness = 1; mm.metalness = 0; }
  const [coatMat, trimMat] = furMats;

  // Shaggy pointed chest ruff (two staggered rows) and swept cheek flares
  for (let i = 0; i < 9; i++) {
    const u = (i / 8) * 2 - 1;
    const l = addMesh(rig.body, wolfRuffLock, i % 2 ? trimMat : coatMat, u * 0.15, 0.86 - Math.abs(u) * 0.04, 0.64 - Math.abs(u) * 0.08, 0.15, u * 0.5, u * 0.3);
    l.scale.setScalar(1.05 - Math.abs(u) * 0.2);
  }
  for (let i = 0; i < 6; i++) {
    const u = (i / 5) * 2 - 1;
    addMesh(rig.body, wolfRuffLock, coatMat, u * 0.13, 0.78, 0.56, 0.35, u * 0.4, u * 0.2).scale.setScalar(0.8);
  }
  // Spiky fur along the back of the neck and the withers
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const l = addMesh(rig.body, wolfNapeLock, i % 2 ? coatMat : trimMat, (i % 2 - 0.5) * 0.06, 1.1 - t * 0.12, 0.6 - t * 0.42, 0, (i % 2 - 0.5) * 0.4, 0);
    l.scale.setScalar(1.1 - t * 0.3);
  }
  // Bushy tail: plumes fanning off the tail
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const a = (i % 3 - 1) * 0.6;
    const pl = addMesh(rig.tail, wolfTailPlume, coatMat, Math.sin(a) * 0.04, -0.06 - t * 0.17, -0.1 - t * 0.5, -0.25 - t * 0.2, a * 0.6, a);
    pl.scale.setScalar(1.05 - t * 0.25);
  }

  const shellMats = addFurShells(beast.root, furMats, { length: 0.065, layers: 10, density: 6, droop: 0.55, minRadius: 0.08 });

  // Glowing cyan spirit markings: brow sweeps and cheek slashes
  const glowMat = tagMat(new THREE.MeshBasicMaterial({ color: 0x5ff0ff, toneMapped: false }), CLS.fx);
  for (const sd of [-1, 1]) {
    const b = addMesh(rig.head, wolfBrowMark, glowMat, sd * 0.07, 0.125, 0.2, 0, 0, 0);
    b.scale.set(sd, 1, 1);
    const c = addMesh(rig.head, wolfCheekMark, glowMat, sd * 0.125, 0.06, 0.15, 0, 0, 0);
    c.scale.set(sd, 1, 1);
  }
  // glowing slit eyes, larger than the beast's own
  for (const sd of [-1, 1]) {
    const e = part(rig.head, SPHERE, glowMat, sd * 0.112, 0.082, 0.185, 0.034, 0.013, 0.02);
    e.rotation.set(0, sd * 0.35, -sd * 0.3);
  }
  root.traverse(o => { if ((o as THREE.Mesh).material === glowMat) o.userData.noOutline = true; });

  mangaFinish(root);
  const ui = finalizeCompanionRoot(root, color, 1.72, 1.0, 1.03);
  root.traverse(o => { if (o.userData.furShell) o.castShadow = false; });
  let t = 0;

  return {
    root,
    ring: ui.ring,
    hpBarGroup: ui.hpBarGroup,
    hpFill: ui.hpFill,
    hpBarY: 1.72,
    update(dt, o) {
      t += dt;
      beast.update(dt, { moving: o.moving, speed: o.speed, state: o.state === 'dive' ? 'strike' : o.state });
      // the markings breathe
      const pulse = 0.78 + Math.sin(t * 2.6) * 0.22 + (o.state === 'strike' ? 0.4 : 0);
      glowMat.color.setRGB(0.37 * pulse, 0.94 * pulse, 1.0 * pulse);
    },
    setFlash(v) {
      beast.setFlash(v);
      for (const m of shellMats) m.emissive.setScalar(v * 0.82);
    },
    setHpFrac: ui.setHpFrac,
    dispose() {
      beast.dispose?.();
      glowMat.dispose();
      for (const m of shellMats) m.dispose();
      ui.disposeUi();
    },
  };
}

// ============================================================ 2. LEÓN DORADO (SHISHI / KOMAINU MANGA)
const lionGeo = {
  torso: loftMesh([
    { z: -0.78, y: 0.85, rx: 0.15, ryTop: 0.15, ryBot: 0.13, shadeTop: 0.84, shadeSide: 0.98, shadeBot: 0.84 },
    { z: -0.48, y: 0.89, rx: 0.24, ryTop: 0.21, ryBot: 0.18, shadeTop: 0.84, shadeSide: 1.00, shadeBot: 0.88 },
    { z: -0.14, y: 0.86, rx: 0.185, ryTop: 0.185, ryBot: 0.135, botPinch: 0.28, shadeTop: 0.86, shadeSide: 1.00, shadeBot: 0.94 },
    { z:  0.22, y: 0.93, rx: 0.295, ryTop: 0.265, ryBot: 0.285, square: 0.25, shadeTop: 0.82, shadeSide: 1.00, shadeBot: 0.96 },
    { z:  0.54, y: 0.99, rx: 0.32, ryTop: 0.30, ryBot: 0.28, square: 0.26, shadeTop: 0.80, shadeSide: 0.98, shadeBot: 0.96 },
    { z:  0.72, y: 1.01, rx: 0.20, ryTop: 0.19, ryBot: 0.18, shadeTop: 0.84, shadeSide: 0.98, shadeBot: 1.00 }
  ], 16),
  skull: loftMesh([
    { z: -0.11, y: 0.05, rx: 0.19, ryTop: 0.18, ryBot: 0.14, square: 0.22, shadeTop: 0.86, shadeSide: 1.00, shadeBot: 0.92 },
    { z:  0.08, y: 0.07, rx: 0.21, ryTop: 0.18, ryBot: 0.13, square: 0.26, shadeTop: 0.84, shadeSide: 1.00, shadeBot: 0.95 },
    { z:  0.25, y: 0.02, rx: 0.145, ryTop: 0.115, ryBot: 0.085, square: 0.18, shadeTop: 0.88, shadeSide: 1.00, shadeBot: 0.96 },
    { z:  0.38, y: 0.01, rx: 0.105, ryTop: 0.084, ryBot: 0.064, square: 0.14, shadeTop: 0.86, shadeSide: 0.98, shadeBot: 0.92 }
  ], 14),
  jaw: loftMesh([
    { z: 0.00, y: 0.00, rx: 0.108, ryTop: 0.034, ryBot: 0.052 },
    { z: 0.18, y: -0.01, rx: 0.084, ryTop: 0.028, ryBot: 0.042 },
    { z: 0.31, y: -0.005, rx: 0.060, ryTop: 0.022, ryBot: 0.028 }
  ], 10),
  ear: earGeo(0.15, 0.135, 0.055, true),
  // Dramatic manga flame-swept curved mane tendrils (Komainu style!)
  // full layered mane: long dark locks behind, shorter tawny ones framing the face
  // long flame-like locks: rise off the face, stream back and fall, tips flicking up
  maneLong: ribbonLock([[0, 0, 0], [0, 0.1, -0.16], [0, 0.12, -0.4], [0, 0.02, -0.64], [0, 0.06, -0.82]], 0.2, 0.07, [0, 1, 0], 16, 8),
  maneMid: ribbonLock([[0, 0, 0], [0, 0.09, -0.12], [0, 0.08, -0.32], [0, 0.0, -0.48]], 0.17, 0.06, [0, 1, 0], 12, 8),
  maneFace: ribbonLock([[0, 0, 0], [0, 0.07, -0.04], [0, 0.13, -0.14], [0, 0.12, -0.24]], 0.13, 0.05, [0, 1, 0], 10, 7),
  tailTuft: ribbonLock([[0, 0, 0], [0, 0.04, -0.08], [0, 0.0, -0.18]], 0.08, 0.04, [0, 1, 0], 8, 6),
  upperFront: limbGeo(0.46, 0.142, 0.112, 0.084, 0.16),
  lowerFront: limbGeo(0.43, 0.080, 0.066, 0.058, 0.06),
  upperBack: limbGeo(0.48, 0.165, 0.118, 0.086, 0.22),
  lowerBack: limbGeo(0.45, 0.080, 0.064, 0.056, 0.08),
  paw: loftMesh([
    { z: -0.06, y: 0.040, rx: 0.070, ryTop: 0.042, ryBot: 0.036 },
    { z:  0.04, y: 0.038, rx: 0.088, ryTop: 0.046, ryBot: 0.038, square: 0.28 },
    { z:  0.16, y: 0.030, rx: 0.074, ryTop: 0.032, ryBot: 0.028 }
  ], 10),
  claw: taperTube([[0, 0, 0], [0, -0.004, 0.036], [0, -0.026, 0.060]], 0.012, 0.002, 5, 5),
  // long tail sweeping low and curling up into a spiral at the end
  tail: taperTube(
    [[0, 0, 0], [0, -0.16, -0.24], [0, -0.38, -0.46], [0, -0.42, -0.72], [0, -0.3, -0.9], [0, -0.14, -0.92], [0, -0.1, -0.8], [0, -0.18, -0.74]],
    0.045, 0.02, 8, 32
  ),
};

function buildLion(color: number): CompanionModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const neck = new THREE.Group();
  const head = new THREE.Group();
  const jaw = new THREE.Group();
  const tail = new THREE.Group();
  root.add(body);
  body.add(neck, tail);
  neck.add(head);

  const fur = getFurTextures('wolf');
  const bronze = getMangaBronzePBR();

  // pale cream-gold body, a blazing golden mane lit from within
  const coatMat = M(0xf4cf88, { roughness: 1, metalness: 0, vertexColors: true, map: fur.map, bumpMap: fur.bump, bumpScale: 0.018, emissive: 0x2e1c02 });
  const maneGoldMat = M(0xf2b44a, { roughness: 0.9, metalness: 0, vertexColors: true, map: fur.map, emissive: 0x3a2200 });
  const maneCrimsonMat = M(0xc27a2a, { roughness: 0.95, metalness: 0, vertexColors: true, map: fur.map, emissive: 0x2a1200 });
  const maneLightMat = M(0xffe39a, { roughness: 0.85, metalness: 0, vertexColors: true, map: fur.map, emissive: 0x4a3410 });
  const goldMat = M(0xffcf54, { roughness: 0.28, metalness: 0.82, normalMap: bronze.normal });
  const noseMat = M(0x20100e, { roughness: 0.48 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb030, toneMapped: false });
  const ivoryMat = M(0xf8f0dc, { roughness: 0.28 });

  addMesh(body, lionGeo.torso, coatMat);
  const bellPivot = new THREE.Group();   // kept for the sway code; the bell is gone
  body.add(bellPivot);
  void goldMat;

  // Sweeping manga flame-mane (2 concentric whorls of curved Komainu locks)
  neck.position.set(0, 1.14, 0.6);
  // Big flowing mane: long amber locks streaming back over the shoulders (longest on top and
  // down the chest), a golden middle layer, pale-gold locks framing the face, flame crest on top
  const maneLocks: THREE.Mesh[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + h2(i) * 0.1;
    const top = Math.max(0, Math.cos(a)), bottom = Math.max(0, -Math.cos(a));
    const lock = addMesh(neck, lionGeo.maneLong, i % 3 === 0 ? maneGoldMat : maneCrimsonMat, Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.06, 0, 0, -a);
    lock.scale.set(1, 1, 0.8 + top * 0.45 + bottom * 0.25 + h2(i * 3.7) * 0.15);
    maneLocks.push(lock);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.17;
    const lock = addMesh(neck, lionGeo.maneMid, i % 2 ? maneGoldMat : maneLightMat, Math.sin(a) * 0.29, Math.cos(a) * 0.29, 0.17, 0, 0, -a);
    lock.scale.setScalar(0.95 + h2(i * 5.1) * 0.2);
    maneLocks.push(lock);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.1;
    maneLocks.push(addMesh(neck, lionGeo.maneFace, maneLightMat, Math.sin(a) * 0.26, Math.cos(a) * 0.26, 0.27, 0, 0, -a));
  }
  // windswept locks over the crown, streaming back
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.08;
    const c = addMesh(neck, lionGeo.maneMid, i % 2 ? maneLightMat : maneGoldMat, x, 0.3, 0.2, 0.25, x, 0);
    c.scale.set(1, 1, 1.3);
    maneLocks.push(c);
  }
  // mane flowing back along the neck and withers
  for (let i = 0; i < 6; i++) {
    const c = addMesh(body, lionGeo.maneLong, i % 2 ? maneGoldMat : maneCrimsonMat, (i % 2 - 0.5) * 0.12, 1.2 - i * 0.02, 0.42 - i * 0.12, 0.1, 0, (i % 2 - 0.5) * 0.6);
    c.scale.setScalar(0.85 - i * 0.06);
    maneLocks.push(c);
  }

  head.position.set(0, 0.08, 0.17);
  head.scale.set(1.08, 1.04, 0.86);
  addMesh(head, lionGeo.skull, coatMat);
  jaw.position.set(0, -0.032, 0.08);
  addMesh(jaw, lionGeo.jaw, coatMat);
  head.add(jaw);
  part(head, SPHERE, noseMat, 0, 0.04, 0.39, 0.056, 0.040, 0.036);
  for (const s of [-1, 1]) {
    addMesh(head, lionGeo.ear, coatMat, s * 0.16, 0.18, -0.02, 0.1, s * 0.25, -s * 0.35);
    // Fierce angled anime slit eyes
    const eye = part(head, SPHERE, eyeMat, s * 0.10, 0.1, 0.2, 0.04, 0.016, 0.022);
    eye.rotation.z = -s * 0.28;
    eye.userData.noOutline = true;
    part(head, CONE, ivoryMat, s * 0.06, -0.024, 0.30, 0.016, 0.068, 0.016).rotation.x = Math.PI;
  }

  // Upward-curling Komainu tail with flame-scroll plume!
  tail.position.set(0, 0.92, -0.72);
  addMesh(tail, lionGeo.tail, coatMat);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addMesh(tail, lionGeo.tailTuft, i % 2 ? maneGoldMat : maneLightMat, Math.sin(a) * 0.02, -0.18 + Math.cos(a) * 0.02, -0.74, 0.6, 0, -a);
  }
  // soft flowing mane: no hard ink contour on every lock
  for (const l of maneLocks) l.userData.noOutline = true;
  // golden light arcs orbiting the lion
  const arcMat = tagMat(new THREE.MeshBasicMaterial({ color: 0xffc85a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), CLS.fx);
  const arcGeo = new THREE.TorusGeometry(1.05, 0.005, 4, 64, Math.PI * 0.9);
  const arcs: THREE.Mesh[] = [];
  for (let k = 0; k < 2; k++) {
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.position.set(0, 0.9 + k * 0.25, 0);
    arc.rotation.set(Math.PI / 2 + (k ? 0.3 : -0.25), 0, k * 2);
    arc.scale.set(1, 0.8 + k * 0.15, 1);
    arc.userData.noOutline = true;
    markCombatFx(arc);
    root.add(arc);
    arcs.push(arc);
  }

  const legs: { joint: THREE.Group; lower: THREE.Group; phase: number; front: boolean; side: number }[] = [];
  const legDefs: [number, number, number, boolean, number, number][] = [
    [-0.23, 0.86,  0.43, true,  0,               -1],
    [ 0.23, 0.86,  0.43, true,  Math.PI,          1],
    [-0.22, 0.86, -0.49, false, Math.PI * 0.85,  -1],
    [ 0.22, 0.86, -0.49, false, -Math.PI * 0.15,  1],
  ];
  for (const [x, y, z, front, phase, side] of legDefs) {
    const joint = new THREE.Group();
    joint.position.set(x, y, z);
    body.add(joint);
    // each segment hangs from its joint so thigh, shin and paw meet (they used to float apart)
    addMesh(joint, front ? lionGeo.upperFront : lionGeo.upperBack, coatMat, 0, -0.2, 0);
    const lower = new THREE.Group();
    lower.position.set(0, front ? -0.43 : -0.45, 0);
    joint.add(lower);
    addMesh(lower, front ? lionGeo.lowerFront : lionGeo.lowerBack, coatMat, 0, -0.2, 0);
    const paw = addMesh(lower, lionGeo.paw, coatMat, 0, front ? -0.41 : -0.43, 0.02);
    for (let c = -1; c <= 1; c++) addMesh(paw, lionGeo.claw, ivoryMat, c * 0.032, 0.024, 0.12);
    legs.push({ joint, lower, phase, front, side });
  }

  const shellMats = addFurShells(root, [coatMat], { length: 0.04, layers: 8, density: 7, droop: 0.4, minRadius: 0.1 });
  mangaFinish(root);
  const ui = finalizeCompanionRoot(root, color, 1.96, 1.15, 1.03);
  root.traverse(o => { if (o.userData.furShell) o.castShadow = false; });
  let phaseT = 0;

  return {
    root,
    ring: ui.ring,
    hpBarGroup: ui.hpBarGroup,
    hpFill: ui.hpFill,
    hpBarY: 1.96,
    update(dt, o) {
      phaseT += dt * (o.moving > 0.1 ? 3.6 + o.speed * 0.95 : 2.1);
      const stride = o.moving * 0.64;
      const windup = o.state === 'windup';
      const strike = o.state === 'strike';

      for (const l of legs) {
        const s = Math.sin(phaseT + l.phase);
        const targetUpper = windup ? (l.front ? 0.26 : -0.36) : strike ? (l.front ? -0.98 + l.side * 0.14 : 0.46) : s * stride;
        const targetLower = windup ? (l.front ? -0.46 : 0.46) : strike ? (l.front ? 0.16 : -0.24) : Math.max(0, -Math.cos(phaseT + l.phase)) * stride * 0.72;
        l.joint.rotation.x = damp(l.joint.rotation.x, targetUpper, 14, dt);
        l.lower.rotation.x = damp(l.lower.rotation.x, targetLower, 14, dt);
      }

      body.position.y = damp(body.position.y, windup ? -0.11 : strike ? 0.22 : o.moving * Math.abs(Math.sin(phaseT)) * 0.10 + Math.sin(phaseT) * 0.014, 13, dt);
      body.rotation.x = damp(body.rotation.x, windup ? 0.24 : strike ? -0.25 : -o.moving * 0.05, 12, dt);
      body.rotation.z = damp(body.rotation.z, THREE.MathUtils.clamp(-(o.turnRate ?? 0) * 0.09, -0.22, 0.22), 9, dt);
      neck.rotation.x = damp(neck.rotation.x, windup ? -0.26 : strike ? 0.20 : Math.sin(phaseT * 0.5) * 0.04, 12, dt);
      neck.rotation.y = damp(neck.rotation.y, THREE.MathUtils.clamp((o.turnRate ?? 0) * 0.14, -0.35, 0.35), 10, dt);
      jaw.rotation.x = damp(jaw.rotation.x, windup || strike ? 0.62 : 0.06 + Math.sin(phaseT * 0.7) * 0.025, 14, dt);
      tail.rotation.y = damp(tail.rotation.y, Math.sin(phaseT * 0.9) * 0.36 - (o.turnRate ?? 0) * 0.16, 8, dt);
      bellPivot.rotation.x = 0;
      arcs.forEach((a, k) => { a.rotation.z += dt * (k ? -0.9 : 0.7); });
      arcMat.opacity = 0.55 + Math.sin(phaseT * 1.7) * 0.2;
      neck.scale.y = 1 + Math.sin(phaseT * 0.9) * 0.012;
    },
    setFlash(v) {
      // flash on top of each material's own golden glow
      for (const m of [coatMat, maneGoldMat, maneCrimsonMat, maneLightMat, ...shellMats]) {
        const base = (m.userData.baseEmissive ??= m.emissive.clone()) as THREE.Color;
        m.emissive.copy(base).addScalar(v);
      }
    },
    setHpFrac: ui.setHpFrac,
    dispose() {
      for (const m of [coatMat, maneGoldMat, maneCrimsonMat, maneLightMat, goldMat, noseMat, eyeMat, ivoryMat, arcMat, ...shellMats]) m.dispose();
      arcGeo.dispose();
      ui.disposeUi();
    },
  };
}

// ============================================================ 3. ÁGUILA IMPERIAL (DARK NIGHT-RAPTOR + NEON CYAN HALO WAKE)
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
    { z: -0.02, y: 0, rx: 0.072, ryTop: 0.042, ryBot: 0.028 },
    { z: 0.0, y: 0, rx: 0.072, ryTop: 0.046, ryBot: 0.028 },
  ], 8),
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

function createNeonRibbonTrail(segments: number, width: number, opacity: number, coreHex = 0xa8ffff, edgeHex = 0x00d4ff): NeonRibbonTrail {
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
      uCore: { value: new THREE.Color(coreHex) },
      uEdge: { value: new THREE.Color(edgeHex) },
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

function buildEagle(_color: number): CompanionModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const fTex = getFeatherTex();
  const fur = getFurTextures('wolf');
  // Dark obsidian / midnight-slate raptor plumage for high contrast against the neon cyan halo & wake
  const bodyMat = M(0x161922, { roughness: 0.88, metalness: 0.08, vertexColors: true, map: fur.map });
  const covertMat = M(0x212734, { roughness: 0.84, metalness: 0.12, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const flightMat = M(0x121620, { roughness: 0.86, metalness: 0.10, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const tipMat = M(0x090c12, { roughness: 0.78, metalness: 0.18, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const headMat = M(0x28303e, { roughness: 0.88, metalness: 0.08, vertexColors: true, map: fur.map, side: THREE.DoubleSide });
  const tailMat = M(0x1a202c, { roughness: 0.85, metalness: 0.12, vertexColors: true, map: fTex, side: THREE.DoubleSide });
  const beakMat = M(0x6e5d3b, { roughness: 0.34, metalness: 0.48 });
  const clawMat = M(0x0d0f14, { roughness: 0.28, metalness: 0.25 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x3ef8ff, toneMapped: false });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050910 });

  addMesh(body, eagleGeo.body, bodyMat);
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

  // ---- Sculpted dark head with swept imperial crest, heavy brow, hooked beak and neon cyan eyes
  const head = new THREE.Group();
  head.position.set(0, 0.18, 0.52);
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
    const eye = part(head, SPHERE, eyeMat, sd * 0.07, 0.06, 0.095, 0.023, 0.018, 0.016);
    eye.userData.noOutline = true;
    part(head, SPHERE, pupilMat, sd * 0.081, 0.06, 0.105, 0.009, 0.011, 0.008).userData.noOutline = true;
  }

  // ---- Broad scimitar wings: leading edge, alula, three ranks of coverts, flexing slotted primaries
  const buildWing = (side: number) => {
    const inner = new THREE.Group();
    inner.position.set(side * 0.14, 0.13, 0.13);
    body.add(inner);
    const arm = addMesh(inner, eagleGeo.arm, covertMat, side * 0.36, 0, 0.02, 0, Math.PI / 2, 0);
    arm.scale.set(1, 1, 0.36 / 0.02);
    for (let i = 0; i < 9; i++) {            // deep overlapping secondaries
      const x = side * (0.04 + i * 0.084);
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
    const hand = addMesh(outer, eagleGeo.arm, covertMat, side * 0.20, 0, 0.0, 0, Math.PI / 2, 0);
    hand.scale.set(0.82, 0.82, 0.22 / 0.02);
    // Sleek alula winglet at the wrist leading edge
    addMesh(outer, eagleGeo.alula, tipMat, side * 0.06, 0.028, 0.075, 0.08, -side * 0.38, side * 0.08);
    const primaries: { m: THREE.Mesh; t: number; baseY: number }[] = [];
    for (let i = 0; i < 8; i++) {            // long fingered scimitar primaries
      const t = i / 7;
      const baseY = -side * (0.14 + t * 1.12);
      const f = addMesh(outer, eagleGeo.primary, i > 3 ? tipMat : flightMat, side * (0.02 + t * 0.36), -0.01 + t * 0.01, 0.02 - t * 0.025, 0, baseY, 0);
      f.scale.setScalar(0.96 + t * 0.24);
      primaries.push({ m: f, t, baseY });
    }
    for (let i = 0; i < 5; i++) {
      addMesh(outer, eagleGeo.covert, covertMat, side * (0.02 + i * 0.075), 0.015, 0.032, 0.05, -side * (0.16 + i * 0.13), 0).scale.setScalar(0.92);
    }
    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(side * 0.86, 0.02, -0.34);
    outer.add(tipAnchor);
    return { inner, outer, primaries, tipAnchor };
  };
  const wingL = buildWing(-1);
  const wingR = buildWing(1);

  // ---- Sculpted dark fanned tail (9 feathers + upper tail coverts)
  const tail = new THREE.Group();
  tail.position.set(0, 0.02, -0.50);
  body.add(tail);
  const tailFeathers: { m: THREE.Mesh; idx: number }[] = [];
  for (let i = -4; i <= 4; i++) {
    const tf = addMesh(tail, eagleGeo.tailFeather, Math.abs(i) >= 3 ? tipMat : tailMat, i * 0.026, Math.abs(i) * -0.004, 0, 0, i * 0.16, 0);
    tf.scale.setScalar(1.04 - Math.abs(i) * 0.03);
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

  // ---- Neon Cyan Imperial Halo (mounted behind shoulders) + World-Space Wake Trails
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.24, -0.22);
  haloGroup.rotation.x = 0.20;
  body.add(haloGroup);

  const haloCoreGeo = new THREE.TorusGeometry(0.46, 0.022, 10, 40);
  const haloBloomGeo = new THREE.TorusGeometry(0.46, 0.078, 10, 40);
  const haloArcGeo = new THREE.TorusGeometry(0.56, 0.015, 8, 24, Math.PI * 0.60);
  const haloDiscGeo = new THREE.PlaneGeometry(1.38, 1.38);

  const haloCoreMat = tagMat(new THREE.MeshBasicMaterial({
    color: 0x86fcff, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }), CLS.fx);
  const haloBloomMat = tagMat(new THREE.MeshBasicMaterial({
    color: 0x00d8ff, transparent: true, opacity: 0.36,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }), CLS.fx);
  const haloArcMat = tagMat(new THREE.MeshBasicMaterial({
    color: 0x3ef4ff, transparent: true, opacity: 0.68,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }), CLS.fx);
  const haloDiscMat = tagMat(new THREE.MeshBasicMaterial({
    map: softGlowTex, color: 0x16e8ff, transparent: true, opacity: 0.30,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }), CLS.fx);

  const haloCore = new THREE.Mesh(haloCoreGeo, haloCoreMat);
  const haloBloom = new THREE.Mesh(haloBloomGeo, haloBloomMat);
  const haloDisc = new THREE.Mesh(haloDiscGeo, haloDiscMat);
  const haloArcs: THREE.Mesh[] = [];
  for (let k = 0; k < 2; k++) {
    const a = new THREE.Mesh(haloArcGeo, haloArcMat);
    a.rotation.z = k * Math.PI;
    a.userData.noOutline = true;
    a.castShadow = false;
    a.receiveShadow = false;
    a.renderOrder = 3;
    a.layers.enable(ACTOR_LAYER);
    haloGroup.add(a);
    haloArcs.push(a);
  }
  for (const m of [haloCore, haloBloom, haloDisc]) {
    m.userData.noOutline = true;
    m.castShadow = false;
    m.receiveShadow = false;
    m.renderOrder = 3;
    m.layers.enable(ACTOR_LAYER);
    haloGroup.add(m);
  }

  const shellMats = addFurShells(body, [bodyMat], { length: 0.028, layers: 6, density: 8, droop: 0.2, minRadius: 0.12 });
  mangaFinish(root);
  const ui = finalizeCompanionRoot(root, 0x22e8ff, 0.96, 0.92, 0);
  addNeonDiffuseOutlines(root, 0x18e8ff, 1.028);
  root.traverse(o => { if (o.userData.furShell) o.castShadow = false; });

  // Attach world-space-sampled neon cyan wake ribbons directly to root
  const haloWakeH = createNeonRibbonTrail(28, 0.86, 0.56, 0xb8ffff, 0x00ccff);
  const haloWakeV = createNeonRibbonTrail(28, 0.64, 0.44, 0x98fbff, 0x00b8ff);
  const tipWakeL = createNeonRibbonTrail(22, 0.15, 0.48, 0x9efdff, 0x00d8ff);
  const tipWakeR = createNeonRibbonTrail(22, 0.15, 0.48, 0x9efdff, 0x00d8ff);
  const trails = [haloWakeH, haloWakeV, tipWakeL, tipWakeR];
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
      // Gentle backward wind drift so the neon halo wake stays alive even while hovering/previewing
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
      const diving = o.state === 'dive' || o.state === 'strike';
      const climbing = o.state === 'windup';
      const rate = climbing ? 11.8 : diving ? 9.5 : 6.4;
      flapT += dt * rate;
      glideT += dt * 1.15;

      // Natural raptor flight rhythm: powerful deep strokes with brief soaring glide modulation
      const glideWave = 0.5 + 0.5 * Math.sin(glideT);
      const flapAmp = climbing ? 1.12 : diving ? 0.18 : 0.56 + 0.44 * THREE.MathUtils.smoothstep(glideWave, 0.14, 0.62);
      const stroke = (Math.sin(flapT) + 0.16 * Math.sin(2 * flapT - 0.35)) * flapAmp;
      const down = Math.max(0, -Math.cos(flapT - 0.22));
      const up = Math.max(0, Math.cos(flapT - 0.12));

      // Shoulder (inner wing): dihedral stroke + figure-8 forward/back sweep + aerodynamic pronation
      const targetInnerZ = diving ? -0.34 + Math.sin(flapT) * 0.05 : climbing ? 0.10 + stroke * 0.78 : 0.14 + stroke * 0.64;
      const targetInnerY = diving ? 0.72 : climbing ? -Math.cos(flapT) * 0.24 : 0.08 - Math.cos(flapT) * 0.18 * flapAmp;
      const targetInnerX = diving ? 0.10 : -Math.cos(flapT) * (climbing ? 0.30 : 0.22 * flapAmp);

      // Wrist/hand (outer wing): phase-lagged snap extension on downstroke, crisp fold on recovery upstroke
      const targetOuterZ = diving ? -0.44 : (Math.sin(flapT - 0.82) * (climbing ? 0.58 : 0.46 * flapAmp) - up * (climbing ? 0.26 : 0.20 * flapAmp));
      const targetOuterY = diving ? 0.34 : (up * 0.22 - down * 0.10) * (climbing ? 1.12 : flapAmp);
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
        p.m.rotation.y = damp(p.m.rotation.y, p.baseY - (diving ? -0.18 * p.t : down * 0.08 * p.t), 12, dt);
      }
      for (const p of wingR.primaries) {
        p.m.rotation.z = damp(p.m.rotation.z, tipLoad * (0.4 + p.t * 0.9), 14, dt);
        p.m.rotation.y = damp(p.m.rotation.y, p.baseY + (diving ? -0.18 * p.t : down * 0.08 * p.t), 12, dt);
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

      talons.rotation.x = damp(talons.rotation.x, diving ? -1.04 : 0.58, 13, dt);
      tail.rotation.x = damp(tail.rotation.x, diving ? -0.26 : 0.04 + Math.sin(flapT - 0.7) * 0.08 * flapAmp, 10, dt);
      tail.rotation.z = damp(tail.rotation.z, -targetRoll * 0.35, 9, dt);
      const spread = diving ? 0.11 : climbing ? 0.24 : 0.17 + down * 0.045 * flapAmp;
      for (const tf of tailFeathers) tf.m.rotation.y = damp(tf.m.rotation.y, tf.idx * spread, 10, dt);

      // Animate neon cyan halo pulse & counter-rotating energy arcs
      const pulse = 0.85 + Math.sin(elapsed * 4.2) * 0.15 + (diving ? 0.35 : down * 0.18);
      haloGroup.scale.setScalar(0.96 + (diving ? 0.12 : down * 0.05));
      haloCoreMat.opacity = Math.min(1, 0.82 * pulse);
      haloBloomMat.opacity = Math.min(0.65, 0.34 * pulse);
      haloDiscMat.opacity = Math.min(0.55, 0.26 * pulse);
      haloArcs[0].rotation.z += dt * (diving ? 3.8 : 1.6);
      haloArcs[1].rotation.z -= dt * (diving ? 3.2 : 1.25);

      // Update world-space neon cyan halo wake & wingtip ribbons
      root.updateMatrixWorld(true);
      invRoot.copy(root.matrixWorld).invert();
      body.getWorldQuaternion(tmpQuat);
      tmpBack.set(0, 0, -1).applyQuaternion(tmpQuat).normalize();
      tmpRight.set(1, 0, 0).applyQuaternion(tmpQuat).normalize();
      tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat).normalize();

      const boost = diving ? 1.48 : climbing ? 1.18 : 0.96 + down * 0.16;
      const driftSpd = diving ? 4.2 : 2.1;
      haloGroup.getWorldPosition(tmpPos);
      updateTrail(haloWakeH, tmpPos, tmpRight, tmpBack, dt, driftSpd, boost, elapsed);
      updateTrail(haloWakeV, tmpPos, tmpUp, tmpBack, dt, driftSpd, boost, elapsed);

      wingL.tipAnchor.getWorldPosition(tmpPos);
      updateTrail(tipWakeL, tmpPos, tmpUp, tmpBack, dt, driftSpd * 0.85, boost * 0.92, elapsed);
      wingR.tipAnchor.getWorldPosition(tmpPos);
      updateTrail(tipWakeR, tmpPos, tmpUp, tmpBack, dt, driftSpd * 0.85, boost * 0.92, elapsed);
    },
    setFlash(v) {
      for (const m of [bodyMat, covertMat, flightMat, tipMat, headMat, tailMat, ...shellMats]) m.emissive.setScalar(v);
    },
    setHpFrac: ui.setHpFrac,
    dispose() {
      for (const m of [bodyMat, covertMat, flightMat, tipMat, headMat, tailMat, beakMat, clawMat, eyeMat, pupilMat, haloCoreMat, haloBloomMat, haloArcMat, haloDiscMat, ...shellMats]) m.dispose();
      for (const g of [haloCoreGeo, haloBloomGeo, haloArcGeo, haloDiscGeo]) g.dispose();
      for (const tr of trails) { tr.geo.dispose(); tr.mat.dispose(); }
      ui.disposeUi();
    },
  };
}

// ============================================================ 4. GUERRERO ESQUELETO (RONIN NO-MUERTO)
// Bare skull, exposed ribcage, dark-blue lamellar sode & kusazuri, a long torn hakama,
// blue soul fire burning in both hands and a katana in the right.
const skelGeo = {
  cranium: loftMesh([
    { z: -0.13, y: 0.10, rx: 0.10, ryTop: 0.10, ryBot: 0.08 },
    { z: -0.06, y: 0.11, rx: 0.13, ryTop: 0.135, ryBot: 0.10 },
    { z:  0.04, y: 0.10, rx: 0.135, ryTop: 0.135, ryBot: 0.10 },
    { z:  0.11, y: 0.07, rx: 0.12, ryTop: 0.11, ryBot: 0.085, square: 0.2 },
    { z:  0.15, y: 0.03, rx: 0.085, ryTop: 0.075, ryBot: 0.06, square: 0.2 },
  ], 16),
  jawBone: loftMesh([
    { z: -0.04, y: 0.0, rx: 0.085, ryTop: 0.025, ryBot: 0.03, square: 0.2 },
    { z:  0.06, y: -0.01, rx: 0.075, ryTop: 0.022, ryBot: 0.032, square: 0.3 },
    { z:  0.12, y: -0.015, rx: 0.05, ryTop: 0.02, ryBot: 0.028, square: 0.3 },
  ], 10),
  ribL: taperTube([[0, 0, -0.06], [0.12, -0.01, -0.04], [0.16, -0.04, 0.05], [0.07, -0.07, 0.13]], 0.016, 0.011, 6, 12),
  ribR: taperTube([[0, 0, -0.06], [-0.12, -0.01, -0.04], [-0.16, -0.04, 0.05], [-0.07, -0.07, 0.13]], 0.016, 0.011, 6, 12),
  vertebra: new THREE.CylinderGeometry(0.03, 0.034, 0.05, 8),
  ilium: loftMesh([
    { z: -0.05, y: 0, rx: 0.02, ryTop: 0.08, ryBot: 0.06 },
    { z:  0.0, y: 0, rx: 0.03, ryTop: 0.1, ryBot: 0.07 },
    { z:  0.06, y: 0, rx: 0.02, ryTop: 0.08, ryBot: 0.05 },
  ], 10),
  // long bone: thin shaft with knobbly joint ends
  humerus: limbGeo(0.36, 0.034, 0.02, 0.03, 0.02),
  forearm: limbGeo(0.32, 0.026, 0.017, 0.026, 0.02),
  femur: limbGeo(0.44, 0.04, 0.025, 0.036, 0.02),
  tibia: limbGeo(0.42, 0.034, 0.02, 0.028, 0.02),
  finger: taperTube([[0, 0, 0], [0, -0.04, 0.015], [0, -0.075, 0.035]], 0.009, 0.006, 5, 6),
  toe: taperTube([[0, 0, 0], [0, -0.01, 0.05], [0, -0.02, 0.09]], 0.012, 0.008, 5, 6),
  katanaBlade: taperTube([[0, 0, 0], [0, 0.34, 0.012], [0, 0.72, 0.045], [0, 1.0, 0.1]], 0.02, 0.003, 5, 12),
  hakamaBack: tatteredCloth(0.7, 0.9, 0.26, 3, 0.24),
  hakamaSide: tatteredCloth(0.32, 0.86, 0.0, 7, 0.3),
};

function buildSkeleton(color: number): CompanionModel {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  const torso = new THREE.Group();
  root.add(hips);
  hips.add(torso);

  const bPbr = getMangaBonePBR();
  const metal = forgedMetalPBR();
  const lam = getLamellarTex();
  const fireCol = 0x3fb8ff;

  const boneMat = M(0xf1ead9, { roughness: 0.6, map: bPbr.map, normalMap: bPbr.normal });
  const darkBoneMat = M(0xc9bea8, { roughness: 0.7, map: bPbr.map, normalMap: bPbr.normal });
  const lamMap = lam.map.clone(); lamMap.repeat.set(0.55, 0.5); lamMap.needsUpdate = true;
  const lamNrm = lam.normal.clone(); lamNrm.repeat.set(0.55, 0.5); lamNrm.needsUpdate = true;
  const lamellarMat = M(0xffffff, { roughness: 0.45, metalness: 0.35, map: lamMap, normalMap: lamNrm, side: THREE.DoubleSide });
  const clothMat = M(0x22386b, { roughness: 0.92, side: THREE.DoubleSide });
  const sashMat = M(0x0f1830, { roughness: 0.85, side: THREE.DoubleSide });
  const steelMat = M(0x3a4458, { roughness: 0.35, metalness: 0.85, normalMap: metal.normal, roughnessMap: metal.rough });
  const bladeMat = M(0xdff4ff, { roughness: 0.1, metalness: 0.95, emissive: fireCol, emissiveIntensity: 0.25 });
  const recessMat = M(0x07080c, { roughness: 1 });
  const soulMat = new THREE.MeshBasicMaterial({ color: fireCol, transparent: true, opacity: 0.85, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
  const lamGeos: THREE.BufferGeometry[] = [];
  const lamPanel = (rTop: number, rBot: number, h: number, th0: number, span: number, drop: number, mat: THREE.Material = lamellarMat) => {
    const m = buildTassetPanel(rTop, rBot, h, th0, span, drop, mat);
    lamGeos.push(m.geometry);
    return m;
  };

  // ---- Pelvis: sacrum + two iliac wings, lamellar belt, kusazuri and the long torn hakama
  hips.position.set(0, 0.92, 0);
  part(hips, SPHERE, darkBoneMat, 0, 0.0, -0.04, 0.07, 0.07, 0.05);
  for (const sd of [-1, 1]) addMesh(hips, skelGeo.ilium, boneMat, sd * 0.1, 0.02, 0, 0, sd * 0.5, sd * 0.25);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.09, 20, 1, true), sashMat);
  belt.position.y = 0.07;
  hips.add(belt);
  const tassets: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const th0 = i * (Math.PI / 2) - Math.PI / 4 + 0.08;
    const panel = lamPanel(0.215, 0.26, 0.2, th0, Math.PI * 0.45, 0.03);
    panel.position.y = -0.05;
    hips.add(panel);
    tassets.push(panel);
  }
  const hakama = new THREE.Group();
  hakama.position.set(0, 0.02, 0);
  hips.add(hakama);
  const hBack = addMesh(hakama, skelGeo.hakamaBack, clothMat, 0, 0, -0.0, 0, Math.PI, 0);
  const sideL = new THREE.Group(); sideL.position.set(0.2, 0, 0.02); sideL.rotation.y = Math.PI / 2 + 0.25; hakama.add(sideL);
  const sideR = new THREE.Group(); sideR.position.set(-0.2, 0, 0.02); sideR.rotation.y = -Math.PI / 2 - 0.25; hakama.add(sideR);
  addMesh(sideL, skelGeo.hakamaSide, clothMat);
  addMesh(sideR, skelGeo.hakamaSide, clothMat);
  for (const sd of [-1, 1]) {
    const fr = addMesh(hakama, skelGeo.hakamaSide, clothMat, sd * 0.13, 0, 0.17, 0, sd * 0.35, 0);
    fr.scale.set(0.7, 0.95, 1);
  }
  void hBack;

  // ---- Spine, sternum, ribcage, collarbones, soul ember inside the ribs
  torso.position.set(0, 0.08, 0);
  for (let v = 0; v < 8; v++) addMesh(torso, skelGeo.vertebra, darkBoneMat, 0, 0.02 + v * 0.065, -0.07);
  for (let r = 0; r < 6; r++) {
    const ry = 0.52 - r * 0.068;
    const sc = [0.74, 0.92, 1.02, 1.06, 1.02, 0.92][r];
    addMesh(torso, skelGeo.ribL, boneMat, 0, ry, -0.03, 0.32, 0, 0).scale.setScalar(sc);
    addMesh(torso, skelGeo.ribR, boneMat, 0, ry, -0.03, 0.32, 0, 0).scale.setScalar(sc);
  }
  part(torso, SPHERE, boneMat, 0, 0.36, 0.1, 0.022, 0.13, 0.014);           // sternum
  for (const sd of [-1, 1]) {
    const cl = addMesh(torso, skelGeo.humerus, boneMat, sd * 0.12, 0.55, 0.02, 0, 0, sd * Math.PI / 2);
    cl.scale.set(0.8, 0.62, 0.8);
  }
  const soulCore = part(torso, SPHERE, soulMat, 0, 0.36, 0.0, 0.07, 0.09, 0.06);
  soulCore.userData.noOutline = true;
  // lamellar collar guard over the shoulders (the ribcage stays exposed in front)
  const collar = lamPanel(0.17, 0.22, 0.12, Math.PI * 0.55, Math.PI * 0.9, 0.0);
  collar.position.set(0, 0.56, -0.02);
  torso.add(collar);

  // ---- Bare skull: cranium, cheekbones, dark sockets & nose, teeth, hinged jaw
  const head = new THREE.Group();
  head.position.set(0, 0.68, 0.0);
  torso.add(head);
  addMesh(torso, skelGeo.vertebra, darkBoneMat, 0, 0.62, -0.03).scale.set(0.8, 1.6, 0.8);
  addMesh(head, skelGeo.cranium, boneMat);
  for (const sd of [-1, 1]) {
    const sock = part(head, SPHERE, recessMat, sd * 0.05, 0.09, 0.148, 0.036, 0.033, 0.022);
    sock.userData.noOutline = true;
    part(head, SPHERE, boneMat, sd * 0.085, 0.045, 0.125, 0.035, 0.022, 0.04);  // cheekbone
    const ember = part(head, SPHERE, soulMat, sd * 0.05, 0.088, 0.162, 0.011, 0.011, 0.006);
    ember.userData.noOutline = true;
  }
  const nose = part(head, CONE, recessMat, 0, 0.042, 0.168, 0.018, 0.04, 0.01);
  nose.rotation.x = Math.PI; nose.userData.noOutline = true;
  const teethGeo = new THREE.BoxGeometry(0.016, 0.022, 0.012);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.2;
    addMesh(head, teethGeo, boneMat, Math.sin(a) * 0.06, -0.005, 0.128 + Math.cos(a) * 0.035, 0, a, 0).userData.noOutline = true;
  }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.025, 0.02);
  head.add(jaw);
  addMesh(jaw, skelGeo.jawBone, boneMat);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.2;
    addMesh(jaw, teethGeo, boneMat, Math.sin(a) * 0.055, 0.012, 0.106 + Math.cos(a) * 0.032, 0, a, 0).userData.noOutline = true;
  }

  // ---- Arms: layered lamellar sode, bones, bony hands wreathed in soul fire
  const fires: ReturnType<typeof soulFire>[] = [];
  const makeArm = (sx: number) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.25, 0.53, -0.01);
    torso.add(arm);
    for (let k = 0; k < 2; k++) {
      const sode = lamPanel(0.11 + k * 0.02, 0.15 + k * 0.02, 0.24 - k * 0.04, sx > 0 ? -Math.PI * 0.1 : Math.PI * 0.8, Math.PI * 0.75, 0.02);
      sode.position.set(sx * (0.03 + k * 0.01), 0.0 - k * 0.07, 0);
      sode.rotation.z = sx * (0.06 + k * 0.06);
      arm.add(sode);
    }
    part(arm, SPHERE, boneMat, 0, 0, 0, 0.042, 0.042, 0.042);
    addMesh(arm, skelGeo.humerus, boneMat, 0, -0.18, 0);
    const fore = new THREE.Group();
    fore.position.set(0, -0.36, 0);
    arm.add(fore);
    part(fore, SPHERE, darkBoneMat, 0, 0, 0, 0.034, 0.034, 0.034);
    addMesh(fore, skelGeo.forearm, boneMat, -0.012, -0.16, 0);
    addMesh(fore, skelGeo.forearm, darkBoneMat, 0.014, -0.16, 0.0).scale.set(0.8, 1, 0.8);
    const hand = new THREE.Group();
    hand.position.set(0, -0.33, 0);
    fore.add(hand);
    part(hand, SPHERE, boneMat, 0, -0.02, 0, 0.034, 0.03, 0.02);
    for (let f = 0; f < 4; f++) addMesh(hand, skelGeo.finger, boneMat, (f - 1.5) * 0.017, -0.04, 0.0, 0, 0, (f - 1.5) * 0.1);
    addMesh(hand, skelGeo.finger, boneMat, sx * -0.03, -0.02, 0.02, 0.5, 0, sx * 0.7).scale.setScalar(0.8);
    const fire = soulFire(fireCol, 0.26);
    fire.group.position.set(0, -0.05, 0.03);
    hand.add(fire.group);
    fires.push(fire);
    return { arm, fore, hand };
  };
  const R = makeArm(-1);
  const L = makeArm(1);
  const armR = R.arm, foreR = R.fore, armL = L.arm, foreL = L.fore;

  // katana gripped in the right hand
  const sword = new THREE.Group();
  sword.position.set(0, -0.06, 0.02);
  sword.rotation.x = Math.PI * 0.7;
  R.hand.add(sword);
  const tsukaGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.24, 8);
  addMesh(sword, tsukaGeo, sashMat, 0, -0.08, 0);
  const tsubaGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.014, 12);
  addMesh(sword, tsubaGeo, steelMat, 0, 0.045, 0);
  const blade = addMesh(sword, skelGeo.katanaBlade, bladeMat, 0, 0.05, 0);
  blade.scale.set(0.42, 1.0, 1.3);

  // ---- Legs: femur, kneecap, shin, bony feet
  const makeLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.1, -0.04, 0);
    hips.add(hip);
    part(hip, SPHERE, boneMat, 0, 0, 0, 0.045, 0.045, 0.045);
    addMesh(hip, skelGeo.femur, boneMat, 0, -0.21, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);
    part(knee, SPHERE, darkBoneMat, 0, 0, 0.03, 0.04, 0.04, 0.03);
    addMesh(knee, skelGeo.tibia, boneMat, 0, -0.2, 0);
    addMesh(knee, skelGeo.tibia, darkBoneMat, 0.03 * sx, -0.2, -0.015).scale.set(0.6, 1, 0.6);
    part(knee, SPHERE, boneMat, 0, -0.42, 0.0, 0.035, 0.03, 0.04);
    for (let t = 0; t < 4; t++) addMesh(knee, skelGeo.toe, boneMat, (t - 1.5) * 0.022, -0.43, 0.02);
    return { hip, knee };
  };
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  // the back cape is the hakama now; keep a handle for its sway
  const cape = hakama;

  mangaFinish(root);
  const ui = finalizeCompanionRoot(root, color, 2.2, 0.95, 1.028);
  let walkT = 0, time = 0;

  return {
    root,
    ring: ui.ring,
    hpBarGroup: ui.hpBarGroup,
    hpFill: ui.hpFill,
    hpBarY: 2.2,
    update(dt, o) {
      time += dt;
      walkT += dt * (o.moving > 0.1 ? 3.9 + o.speed * 1.1 : 2.1);
      const sw = Math.sin(walkT) * o.moving * 0.68;
      const windup = o.state === 'windup';
      const strike = o.state === 'strike';

      legL.hip.rotation.x = damp(legL.hip.rotation.x, sw, 14, dt);
      legR.hip.rotation.x = damp(legR.hip.rotation.x, -sw, 14, dt);
      legL.knee.rotation.x = damp(legL.knee.rotation.x, Math.max(0, -Math.cos(walkT)) * o.moving * 0.75, 14, dt);
      legR.knee.rotation.x = damp(legR.knee.rotation.x, Math.max(0, Math.cos(walkT)) * o.moving * 0.75, 14, dt);

      hips.position.y = damp(hips.position.y, 0.92 + Math.abs(Math.sin(walkT)) * o.moving * 0.08 + Math.sin(walkT) * 0.015, 13, dt);
      torso.rotation.y = damp(torso.rotation.y, windup ? -0.62 : strike ? 0.72 : sw * 0.24, 15, dt);
      torso.rotation.x = damp(torso.rotation.x, windup ? -0.14 : strike ? 0.24 : o.moving * 0.14, 13, dt);

      armR.rotation.x = damp(armR.rotation.x, windup ? -2.35 : strike ? 0.72 : -0.25 - sw * 0.55, 16, dt);
      armR.rotation.z = damp(armR.rotation.z, windup ? -0.44 : strike ? 0.55 : -0.16, 15, dt);
      foreR.rotation.x = damp(foreR.rotation.x, windup ? -0.58 : strike ? 0.26 : -0.3, 15, dt);

      armL.rotation.x = damp(armL.rotation.x, windup ? -0.68 : strike ? -0.98 : -0.1 + sw * 0.35, 13, dt);
      armL.rotation.z = damp(armL.rotation.z, 0.2, 12, dt);
      foreL.rotation.x = damp(foreL.rotation.x, windup ? -0.9 : -0.35, 13, dt);

      head.rotation.y = damp(head.rotation.y, -torso.rotation.y * 0.65 + Math.sin(walkT * 0.4) * 0.08, 12, dt);
      jaw.rotation.x = damp(jaw.rotation.x, windup || strike ? 0.32 : 0.04 + Math.max(0, Math.sin(time * 1.3)) * 0.05, 12, dt);
      cape.rotation.x = damp(cape.rotation.x, -o.moving * 0.25 - (strike ? 0.15 : 0) + Math.sin(walkT * 1.6) * 0.04, 9, dt);
      sideL.rotation.z = damp(sideL.rotation.z, Math.max(0, sw) * 0.5, 9, dt);
      sideR.rotation.z = damp(sideR.rotation.z, Math.max(0, -sw) * -0.5, 9, dt);
      for (const f of fires) f.update(time, windup || strike ? 1.35 : 1);
      soulCore.scale.setScalar(0.07 * (1 + Math.sin(time * 4) * 0.12));
      void tassets;
    },
    setFlash(v) {
      for (const m of [boneMat, darkBoneMat, lamellarMat, clothMat]) m.emissive.setScalar(v);
    },
    setHpFrac: ui.setHpFrac,
    dispose() {
      for (const m of [boneMat, darkBoneMat, lamellarMat, clothMat, sashMat, steelMat, bladeMat, soulMat, recessMat]) m.dispose();
      lamMap.dispose(); lamNrm.dispose();
      for (const f of fires) f.dispose();
      for (const g of lamGeos) g.dispose();
      belt.geometry.dispose(); teethGeo.dispose(); tsukaGeo.dispose(); tsubaGeo.dispose();
      ui.disposeUi();
    },
  };
}

// ============================================================ 5. GÓLEM DE PIEDRA (SANDSTONE BRUTE - REFERENCE FAITHFUL)
const golemGeo = {
  // Massive hunched muscular rock torso with huge trapezius & barrel ribcage
  chest: loftMesh([
    { z: -0.46, y: 0.44, rx: 0.56, ryTop: 0.52, ryBot: 0.28, square: 0.24, shadeTop: 0.94, shadeSide: 0.96, shadeBot: 0.72 },
    { z: -0.16, y: 0.56, rx: 0.88, ryTop: 0.66, ryBot: 0.36, square: 0.30, shadeTop: 1.00, shadeSide: 1.00, shadeBot: 0.74 },
    { z:  0.16, y: 0.54, rx: 0.90, ryTop: 0.62, ryBot: 0.36, square: 0.32, shadeTop: 0.98, shadeSide: 1.00, shadeBot: 0.76 },
    { z:  0.42, y: 0.46, rx: 0.64, ryTop: 0.44, ryBot: 0.30, square: 0.28, shadeTop: 0.94, shadeSide: 0.96, shadeBot: 0.80 },
  ], 16),
  // Thick muscular stone waist & pelvis
  waist: loftMesh([
    { z: -0.30, y: 0.14, rx: 0.42, ryTop: 0.20, ryBot: 0.16, square: 0.22 },
    { z:  0.00, y: 0.14, rx: 0.52, ryTop: 0.24, ryBot: 0.19, square: 0.26 },
    { z:  0.28, y: 0.14, rx: 0.42, ryTop: 0.20, ryBot: 0.16, square: 0.22 },
  ], 14),
  // Massive brute limbs (long heavy gorilla-like arms & thick rocky legs)
  bicep: limbGeo(0.56, 0.27, 0.24, 0.21, 0.16),
  forearm: limbGeo(0.58, 0.24, 0.29, 0.23, 0.14),
  thigh: limbGeo(0.54, 0.30, 0.26, 0.21, 0.18),
  calf: limbGeo(0.46, 0.22, 0.26, 0.21, 0.14),
  // Bald craggy brute head (sits forward & low between huge traps, just like reference!)
  head: loftMesh([
    { z: -0.22, y: 0.16, rx: 0.22, ryTop: 0.23, ryBot: 0.16, square: 0.14, shadeTop: 1.00, shadeSide: 0.96, shadeBot: 0.78 },
    { z:  0.00, y: 0.17, rx: 0.26, ryTop: 0.26, ryBot: 0.19, square: 0.18, shadeTop: 1.00, shadeSide: 0.98, shadeBot: 0.80 },
    { z:  0.18, y: 0.14, rx: 0.24, ryTop: 0.21, ryBot: 0.17, square: 0.26, shadeTop: 0.96, shadeSide: 0.98, shadeBot: 0.82 },
    { z:  0.29, y: 0.10, rx: 0.18, ryTop: 0.13, ryBot: 0.13, square: 0.24, shadeTop: 0.92, shadeSide: 0.95, shadeBot: 0.84 },
  ], 16),
  // Huge bare rocky foot with arched instep
  foot: loftMesh([
    { z: -0.20, y: 0.00, rx: 0.21, ryTop: 0.12, ryBot: 0.06, square: 0.26 },
    { z:  0.06, y: 0.00, rx: 0.27, ryTop: 0.13, ryBot: 0.06, square: 0.30 },
    { z:  0.26, y: -0.02, rx: 0.26, ryTop: 0.09, ryBot: 0.05, square: 0.28 },
  ], 12),
  // Thick curled rocky finger & stone toe
  finger: taperTube([[0, 0, 0], [0, -0.14, 0.05], [0, -0.26, 0.01], [0, -0.34, -0.07]], 0.062, 0.044, 7, 8),
  thumb: taperTube([[0, 0, 0], [0, -0.10, 0.08], [0, -0.22, 0.10]], 0.068, 0.048, 7, 7),
  toe: taperTube([[0, 0, 0], [0, -0.01, 0.09], [0, -0.03, 0.16]], 0.048, 0.034, 6, 6),
};

function buildGolem(color: number): CompanionModel {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  const waist = new THREE.Group();
  const chest = new THREE.Group();
  // longer legs than the old brute: lift the whole body and let the legs fill the gap
  const lift = new THREE.Group();
  lift.position.y = 0.22;
  root.add(lift);
  lift.add(hips);
  hips.add(waist);
  waist.add(chest);

  const rock = getCleanStoneGolemPBR();
  // grey hewn-stone armour plates over a dark body, gold chains and a torn dark loincloth
  const stoneMat = M(0xd9dee3, { roughness: 0.9, metalness: 0.02, vertexColors: true, flatShading: true, map: rock.map, normalMap: rock.normal });
  const darkRockMat = M(0x2e3238, { roughness: 0.95, metalness: 0.0, map: rock.map });
  const rivetMat = M(0x5d666f, { roughness: 0.6, metalness: 0.3 });
  const goldMat = M(0xc9a04a, { roughness: 0.38, metalness: 0.85 });
  const clothMat = M(0x40362e, { roughness: 1, side: THREE.DoubleSide });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false });
  const geos: THREE.BufferGeometry[] = [];
  let seed = 1;
  const plate = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, o: Parameters<typeof stonePlate>[3] = {}) => {
    const g = stonePlate(w, h, d, { seed: seed++, ...o });
    geos.push(g);
    return addMesh(parent, g, stoneMat, x, y, z, rx, ry, rz);
  };
  const chain = (parent: THREE.Object3D, pts: [number, number, number][], link = 0.11, thick = 0.017, closed = false) => {
    const g = chainGeo(pts, link, thick, closed);
    geos.push(g);
    const m = addMesh(parent, g, goldMat);
    m.userData.noOutline = true;
    return m;
  };
  const rivets = (parent: THREE.Object3D, pts: [number, number, number][]) => {
    for (const [x, y, z] of pts) part(parent, SPHERE, rivetMat, x, y, z, 0.026, 0.026, 0.018).userData.noOutline = true;
  };

  // ---- Pelvis: dark core, hip plates, gold chain belt with a draped loop, torn loincloth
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

  // ---- Chest: massive breastplate pair, collar slab, side and back plates, dark scarf at the neck
  chest.position.set(0, 0.26, 0);
  part(chest, SPHERE, darkRockMat, 0, 0.55, 0, 0.66, 0.5, 0.42);
  for (const s of [-1, 1]) {
    plate(chest, 0.58, 0.52, 0.24, s * 0.3, 0.58, 0.34, -0.08, -s * 0.22, -s * 0.04, { taperTop: 1.12, bulge: 0.25 });
    rivets(chest, [[s * 0.18, 0.76, 0.48], [s * 0.42, 0.72, 0.42], [s * 0.3, 0.42, 0.46]]);
    plate(chest, 0.34, 0.6, 0.6, s * 0.62, 0.48, -0.02, 0, 0, s * 0.12, { taperTop: 1.15 });
  }
  plate(chest, 0.9, 0.62, 0.3, 0, 0.62, -0.3, 0.12, 0, 0, { taperTop: 1.2 });
  plate(chest, 0.62, 0.2, 0.34, 0, 0.94, 0.16, -0.2, 0, 0);
  const scarf = part(chest, SPHERE, clothMat, 0, 0.92, 0.26, 0.24, 0.12, 0.16);
  void scarf;

  // ---- Head: tall bucket helm with a visor slit, nose ridge, glowing eyes and a gold chain band
  const neck = new THREE.Group();
  neck.position.set(0, 0.86, 0.26);
  chest.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.06, 0.06);
  head.scale.setScalar(1.18);
  neck.add(head);
  plate(head, 0.36, 0.42, 0.4, 0, 0.24, 0, 0, 0, 0, { bevel: 0.4, taperTop: 0.86, taperDepth: 0.9, chip: 0.06 });
  plate(head, 0.06, 0.3, 0.06, 0, 0.2, 0.2, 0, 0, 0, { bevel: 0.3, chip: 0.02 });
  const slit = part(head, SPHERE, darkRockMat, 0, 0.27, 0.19, 0.15, 0.022, 0.03);
  slit.userData.noOutline = true;
  for (const s of [-1, 1]) {
    const eye = part(head, SPHERE, eyeMat, s * 0.08, 0.27, 0.205, 0.035, 0.011, 0.01);
    eye.userData.noOutline = true;
  }
  chain(head, [[0.2, 0.37, 0], [0.14, 0.37, 0.16], [0, 0.37, 0.2], [-0.14, 0.37, 0.16], [-0.2, 0.37, 0], [-0.14, 0.37, -0.16], [0, 0.37, -0.2], [0.14, 0.37, -0.16]], 0.075, 0.013, true);
  const jaw = new THREE.Group();
  jaw.position.set(0, 0.04, 0.02);
  head.add(jaw);
  plate(jaw, 0.34, 0.12, 0.36, 0, -0.02, 0.02, 0, 0, 0, { bevel: 0.3 });

  // ---- Arms: two-tier pauldrons, plated upper arm, flared gauntlet, blocky fist
  const makeArm = (sx: number) => {
    const clavicle = new THREE.Group();
    clavicle.position.set(sx * 0.88, 0.74, 0.02);
    chest.add(clavicle);
    plate(clavicle, 0.66, 0.46, 0.66, sx * 0.12, 0.16, 0, 0, 0, -sx * 0.32, { bevel: 0.35, taperTop: 0.8, bulge: 0.15 });
    plate(clavicle, 0.56, 0.3, 0.6, sx * 0.24, -0.1, 0.02, 0, 0, -sx * 0.5, { bevel: 0.3 });
    rivets(clavicle, [[sx * 0.05, 0.4, 0.2], [sx * 0.25, 0.3, 0.26], [sx * 0.2, 0.36, -0.2]]);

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

    const wrist = new THREE.Group();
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

  mangaFinish(root);
  const ui = finalizeCompanionRoot(root, color, 3.3, 1.52, 0);
  addNeonDiffuseOutlines(root, 0x1cf2ff, 1.045);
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
    hpBarY: 3.3,
    update(dt, o) {
      moveBlend = damp(moveBlend, o.moving, 9.5, dt);
      sprintBlend = damp(sprintBlend, (o.sprinting ?? 0) * o.moving, 8.5, dt);
      const speedNorm = THREE.MathUtils.clamp(o.speed / 8.5, 0, 1.45);
      const runBlend = THREE.MathUtils.clamp(sprintBlend + Math.max(0, speedNorm - 0.55) * 0.65 * moveBlend, 0, 1);

      // Fast, athletic bipedal leg turnover when running; independent calm breath clock when idle
      const cadence = (6.4 + speedNorm * 4.4 + runBlend * 3.8) * moveBlend;
      stompT += dt * cadence;
      idleT += dt * 1.9;
      const breath = Math.sin(idleT);

      const windup = o.state === 'windup';
      const strike = o.state === 'strike';
      const style = (o.attackStyle ?? 0) % 4;
      const p = THREE.MathUtils.clamp(o.attackProg ?? 0.5, 0, 1);

      // ---- Professional bipedal run/walk leg kinematics (contact -> recoil -> push-off -> high-knee swing)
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
      let hipsX = -Math.sin(stompT) * (0.032 + runBlend * 0.018) * moveBlend;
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
        const snap = p < 0.36 ? easeOutCubic(p / 0.36) : 1 - 0.20 * easeInOutSine((p - 0.36) / 0.64);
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
          armLX = 0.88 * snap; armLZ = -0.18 * snap; foreLX = -0.10 * snap;
          armRX = 0.88 * snap; armRZ = 0.18 * snap; foreRX = -0.10 * snap;
          legHipL = -0.42 * snap; legKneeL = 0.68 * snap; legHipR = -0.42 * snap; legKneeR = 0.68 * snap;
          jawOpen = 0.46 * (1 - p * 0.5);
        }
      }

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
    setFlash(v) {
      for (const m of [stoneMat, darkRockMat, clothMat]) m.emissive.setScalar(v);
    },
    setHpFrac: ui.setHpFrac,
    dispose() {
      for (const m of [stoneMat, darkRockMat, rivetMat, goldMat, clothMat, eyeMat]) m.dispose();
      for (const g of geos) g.dispose();
      ui.disposeUi();
    },
  };
}

export function createCompanionModel(kind: CompanionKind, color: number): CompanionModel {
  if (kind === 'lobo') return buildWolf(color);
  if (kind === 'leon') return buildLion(color);
  if (kind === 'aguila') return buildEagle(color);
  if (kind === 'esqueleto') return buildSkeleton(color);
  return buildGolem(color);
}
