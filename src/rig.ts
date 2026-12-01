// Realistic characters: a motion-captured human skeleton (Idle / Walk / Run) wearing
// procedural samurai armour bolted onto its bones, with two-handed katana IK on top of the mocap.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  softBlobTex, MAT, laceMat, curvedPanel, openCyl, bladeGeometry, hornGeometry, mesh, grp,
  DASH, ATTACKS, SHOW_WEAPON, sampleScalar, smooth, clamp
} from './samurai';
import { key, leftGripOffset, offhandGrip, previewGripOffsets, previewPalmAxis, sampleGrip, sampleKeys, weaponGrips } from './weapon-poses';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Avatar, AvatarInput, EnemyModel } from './types';
import { oniCostume, oniEye, oniMask, oniYumi, type OniLook } from './oni-costume';
import { paintBody, mangaFinish, monTex, tabardTex, waveTex } from './manga-art';
import { realHead, realMenpoGeometry, SCAN } from './real-head';
import { buildVagabundoHead } from './hero-models';
import { buildJinHead } from './jin-head';
import { jinClothes } from './jin-outfit';
import { headAsset } from './assets';
import { fittedBody } from './fitted-body';
import { HangingCloth, type Capsule } from './cloth';
import { CLS, tagMat } from './materials';
import { KatanaAnimation } from './katana-animation';
import { JinAnimation, jinFreeHand, jinMove, sampleDaggerArms } from './jin-animation';

export type { OniLook } from './oni-costume';

const V = THREE.Vector3, Q = THREE.Quaternion, TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const UP = new V(0, 1, 0);

// ------------------------------------------------------------ bone helpers
const _q1 = new Q(), _q2 = new Q(), _qd = new Q(), _parentFromSpace = new THREE.Matrix4();
function rotateBoneTo(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, space?: THREE.Object3D) {
  if (space) {
    _parentFromSpace.copy(bone.parent!.matrixWorld).invert().multiply(space.matrixWorld);
    _qd.setFromUnitVectors(from.transformDirection(_parentFromSpace), to.transformDirection(_parentFromSpace));
    bone.quaternion.premultiply(_qd);
  } else {
    _qd.setFromUnitVectors(from.normalize(), to.normalize());
    bone.getWorldQuaternion(_q1).premultiply(_qd);
    bone.parent!.getWorldQuaternion(_q2).invert();
    bone.quaternion.copy(_q2.multiply(_q1));
  }
  bone.updateMatrixWorld(true);
}
function rotateBoneWorld(bone: THREE.Object3D, axis: THREE.Vector3, ang: number) {
  if (!ang) return;
  _qd.setFromAxisAngle(axis, ang);
  bone.getWorldQuaternion(_q1).premultiply(_qd);
  bone.parent!.getWorldQuaternion(_q2).invert();
  bone.quaternion.copy(_q2.multiply(_q1));
  bone.updateMatrixWorld(true);
}
// Analytic two-bone IK. The shop solves in rig space, where rotating a bone preserves its length.
function ik2(up: THREE.Object3D, lo: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3, weight = 1, space?: THREE.Object3D) {
  const spaceFromWorld = space && new THREE.Matrix4().copy(space.matrixWorld).invert();
  const point = (bone: THREE.Object3D) => {
    const p = bone.getWorldPosition(new V());
    return spaceFromWorld ? p.applyMatrix4(spaceFromWorld) : p;
  };
  const a = point(up), b = point(lo), c = point(end);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const toT = target.clone().sub(a);
  const d = clamp(toT.length(), 0.05, l1 + l2 - 0.002), dir = toT.normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const axis = new V().crossVectors(dir, pole).normalize();
  const u = dir.clone().applyAxisAngle(axis, Math.acos(cosA));
  const cur = b.clone().sub(a).normalize();
  rotateBoneTo(up, cur.clone(), cur.clone().lerp(u, weight), space);
  const b2 = point(lo), c2 = point(end);
  const reach = a.clone().addScaledVector(dir, d);
  const curF = c2.clone().sub(b2).normalize();
  rotateBoneTo(lo, curF.clone(), curF.clone().lerp(reach.sub(b2).normalize(), weight), space);
}
function boneMap(model: THREE.Object3D) {
  const b: Record<string, THREE.Object3D> = {};
  model.traverse(o => { if (/^mixamorig/.test(o.name)) b[o.name.replace(/^mixamorig:?/, '')] = o; });
  return b;
}

// Clone the rigged model, face it to +z, put it in bind pose and return helpers.
function prepareRig(gltf: GLTF, tint: THREE.ColorRepresentation, scale?: THREE.Vector3) {
  const root = new THREE.Group();
  const body = grp(root);
  const holder = grp(body);
  const model = SkeletonUtils.clone(gltf.scene);
  holder.add(model);
  if (scale) holder.scale.copy(scale);
  const B = boneMap(model);
  type SkinnedLit = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  let skinned = null as SkinnedLit | null;
  model.traverse(obj => {
    const o = obj as SkinnedLit;
    if (o.isSkinnedMesh) {
      if (/visor/i.test(o.name)) o.visible = false;
      else skinned = o;
      o.frustumCulled = false;
    }
  });
  if (!skinned) throw new Error('el modelo no tiene malla con esqueleto');
  skinned.material = skinned.material.clone();
  skinned.material.color.set(tint);
  skinned.material.roughness = 0.85; skinned.material.metalness = 0.05;
  skinned.skeleton.pose();
  root.updateMatrixWorld(true);
  const P = (n: string) => B[n].getWorldPosition(new V());
  // make sure the character looks down +z (toes ahead of the feet) with its left side on +x
  if (P('LeftToe_End').z < P('LeftFoot').z) { holder.rotation.y = Math.PI; root.updateMatrixWorld(true); }
  const side = Math.sign(P('LeftArm').x) || 1;
  const mixer = new THREE.AnimationMixer(model);
  const clip = (n: string) => gltf.animations.find(a => a.name === n);
  const act: Partial<Record<'Idle' | 'Walk' | 'Run', THREE.AnimationAction>> = {};
  for (const n of ['Idle', 'Walk', 'Run'] as const) { const c = clip(n); if (c) { const a = act[n] = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); } }
  act.Idle?.setEffectiveWeight(1);
  // world-space attach in bind pose: build the prop in root space, then reparent onto the bone
  const attach = <T extends THREE.Object3D>(boneName: string, obj: T): T => { root.add(obj); obj.updateMatrixWorld(true); B[boneName].attach(obj); return obj; };
  return { root, body, holder, model, B, P, side, mixer, act, attach, skinned };
}
function finish(rig: ReturnType<typeof prepareRig>) {
  rig.root.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  rig.skinned.skeleton.pose();
}

// ------------------------------------------------------------ samurai armour pieces (in root space)
export function buildHelmet() {
  const head = new THREE.Group();
  const menpo = mesh(new THREE.SphereGeometry(0.106, 24, 12, Math.PI / 2 - 1.15, 2.3, 1.62, 1.0), MAT.redLac, head);
  menpo.scale.set(0.95, 1.08, 1.05);
  const nose = mesh(new THREE.ConeGeometry(0.016, 0.04, 6), MAT.redLac, head, 0, -0.005, 0.11); nose.rotation.x = Math.PI / 2 + 0.5;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const h = mesh(new THREE.BoxGeometry(0.032, 0.004, 0.004), MAT.white, head, 0.022 * s, -0.03 - i * 0.004, 0.106 - i * 0.002);
    h.rotation.z = (0.35 + i * 0.12) * -s; h.rotation.y = 0.3 * s;
  }
  for (let i = 0; i < 3; i++) mesh(openCyl(0.1 + i * 0.012, 0.115 + i * 0.012, 0.035, -1.3, 2.6, 20), laceMat(0.6, 0.25), head, 0, -0.095 - i * 0.03, 0.0);
  const kab = grp(head, 0, 0.035, -0.005);
  const hachi = mesh(new THREE.SphereGeometry(0.135, 32, 16, 0, TAU, 0, Math.PI / 2), MAT.lacquer, kab); hachi.scale.y = 0.95;
  for (let i = 0; i < 16; i++) { const r = mesh(new THREE.TorusGeometry(0.1355, 0.0032, 4, 28, Math.PI), MAT.iron, kab); r.rotation.y = (i / 16) * Math.PI; r.scale.y = 0.95; }
  mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 14), MAT.gold, kab, 0, 0.127, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(0.137, 0.006, 6, 40), MAT.gold, kab, 0, 0.004, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.14, 0.185, 0.05, 28, 1, true, -1.05, 2.1), MAT.lacquer, kab, 0, -0.012, 0);
  for (let i = 0; i < 4; i++) {
    mesh(openCyl(0.148 + i * 0.03, 0.172 + i * 0.03, 0.055, 1.2, TAU - 2.4), laceMat(2.4, 0.25), kab, 0, -0.025 - i * 0.048, 0);
  }
  for (const s of [-1, 1]) {
    const fg = grp(kab, Math.sin(1.2) * 0.16 * s, -0.04, Math.cos(1.2) * 0.16); fg.rotation.y = 0.75 * s;
    mesh(new THREE.BoxGeometry(0.075, 0.075, 0.012), MAT.lacquer, fg);
    mesh(new THREE.BoxGeometry(0.08, 0.08, 0.008), MAT.gold, fg, 0, 0, -0.003);
    mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 14), MAT.gold, fg, 0, 0, 0.008).rotation.x = Math.PI / 2;
  }
  const hg = hornGeometry();
  const kwd = mesh(new THREE.BoxGeometry(0.06, 0.05, 0.012), MAT.gold, kab, 0, 0.035, 0.128); kwd.rotation.x = -0.25;
  for (const s of [-1, 1]) { const h = mesh(hg, MAT.gold, kab, 0.012 * s, 0.045, 0.13); h.scale.x = s; h.rotation.x = -0.18; }
  mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 20), MAT.gold, kab, 0, 0.09, 0.145).rotation.x = Math.PI / 2 - 0.2;
  return head;
}

// ------------------------------------------------------------ the ronin (stylised: straw kasa, black armour, vermilion stripes, teal cloth)
// stripes are drawn in grey and tinted by the lacquer material's colour (look.ts can change it)
const RONIN = { red: 0xe4573d, black: '#0d0c0f', teal: 0x2b7f8c, tan: 0xd9a35a };
function stripeTex(vertical: boolean, cols = 6) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = RONIN.black; x.fillRect(0, 0, 128, 128);
  const n = cols, w = 128 / n;
  for (let i = 0; i < n; i++) {
    const g = vertical ? x.createLinearGradient(i * w, 0, i * w + w, 0) : x.createLinearGradient(0, i * w, 0, i * w + w);
    g.addColorStop(0, '#9c9c9c'); g.addColorStop(0.25, '#ffffff'); g.addColorStop(0.7, '#ffffff'); g.addColorStop(1, '#9c9c9c');
    x.fillStyle = g;
    if (vertical) x.fillRect(i * w + w * 0.18, 4, w * 0.62, 120); else x.fillRect(0, i * w + w * 0.2, 128, w * 0.55);
    // brush-like notches, like the ink illustration
    x.fillStyle = RONIN.black;
    for (let k = 0; k < 5; k++) {
      if (vertical) x.fillRect(i * w + w * (0.25 + Math.random() * 0.5), 100 + Math.random() * 20, 1.5, 28);
      else x.fillRect(Math.random() * 128, i * w + w * 0.55, 2, w * 0.25);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function hatTex() {
  // woven straw: radial strands round the cone (x), rings of binding down the slope (y), sun-bleached at the crown
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#e2c88e'); g.addColorStop(0.55, '#c49a5a'); g.addColorStop(1, '#8a6434');
  x.fillStyle = g; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 256; i += 4) {
    x.fillStyle = i % 8 ? 'rgba(255,240,200,0.22)' : 'rgba(60,36,14,0.32)';
    x.fillRect(i, 0, 1.6, 64);
  }
  for (let y = 6; y < 64; y += 9) { x.fillStyle = 'rgba(70,42,16,0.55)'; x.fillRect(0, y, 256, 1.6); }
  x.fillStyle = 'rgba(40,24,10,0.7)'; x.fillRect(0, 60, 256, 4);   // bound edge
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const lacq = (map: THREE.Texture, rx: number, ry: number) => { const m = map.clone(); m.repeat.set(rx, ry); m.needsUpdate = true; const mat = new THREE.MeshPhysicalMaterial({ map: m, color: RONIN.red, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.25, side: THREE.DoubleSide }); mat.userData.role = 'lacquer'; return mat; };

export function createRealSamurai(gltf: GLTF): Avatar {
  const rig = prepareRig(gltf, RONIN.teal, new V(0.95, 1.03, 0.95));
  const { root, body, B, P, side, attach, act, mixer } = rig;
  const travelBody = rig.skinned.geometry, outfitBody = fittedBody(travelBody);
  // Keep the captured fingers and their grip animation with Jin's tailored body.
  const jinHands = outfitBody.clone(), handIndex = outfitBody.getIndex()!;
  const vertices = outfitBody.getAttribute('position'), handTriangles: number[] = [];
  const handPositions = jinHands.getAttribute('position');
  for (let i = 0; i < handIndex.count; i += 3) {
    const tri = [handIndex.getX(i), handIndex.getX(i + 1), handIndex.getX(i + 2)];
    if (tri.every(v => Math.abs(vertices.getX(v)) > 66)) handTriangles.push(...tri);
  }
  jinHands.setIndex(handTriangles);
  // The soldier's gauntlets add a bulky ring to the wrist. Pull the cuff in before the fingers begin.
  for (const sign of [-1, 1]) {
    const wristX = Math.abs(P(sign === side ? 'LeftHand' : 'RightHand').x) * 100 / 0.95;
    for (const index of new Set(handTriangles)) {
      const x = handPositions.getX(index);
      if (Math.sign(x) !== sign) continue;
      const width = THREE.MathUtils.lerp(0.51, 0.86, THREE.MathUtils.smoothstep(Math.abs(x), wristX - 1, wristX + 4));
      handPositions.setY(index, -5.7 + (handPositions.getY(index) + 5.7) * width);
      handPositions.setZ(index, 147.9 + (handPositions.getZ(index) - 147.9) * width);
    }
  }
  jinHands.computeVertexNormals();
  const hips = P('Hips'), neck = P('Neck'), head = P('Head'), top = P('HeadTop_End');
  const lArm = P('LeftArm'), rArm = P('RightArm'), lFore = P('LeftForeArm'), rFore = P('RightForeArm'), lHand = P('LeftHand'), rHand = P('RightHand');
  const sw = Math.abs(lArm.x - rArm.x) / 2, torsoH = neck.y - hips.y, hh = top.y - head.y;
  const H = stripeTex(false, 5), Vt = stripeTex(true, 6);
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0f0e12, roughness: 0.4, clearcoat: 0.7, side: THREE.DoubleSide });
  const waves = waveTex.clone(); waves.repeat.set(4, 1); waves.needsUpdate = true;
  const teal = new THREE.MeshStandardMaterial({ color: RONIN.teal, map: waves, roughness: 0.85, side: THREE.DoubleSide });
  const tan = new THREE.MeshStandardMaterial({ color: RONIN.tan, roughness: 0.9 });
  const red = new THREE.MeshStandardMaterial({ color: 0xe4573d, roughness: 0.55 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc8955a, roughness: 0.6 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 0.6, side: THREE.DoubleSide });
  // roles: which materials / parts the player can restyle (look.ts)
  teal.userData.role = 'cloth'; skin.userData.role = 'mask'; scarfMat.userData.role = 'scarf';
  skin.userData.asciiSkin = true;
  root.traverse(o => { const sk = o as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; if (sk.isSkinnedMesh) sk.material.userData.role = 'cloth'; });
  // the soldier underneath becomes a kimono with an embroidered collar and cuffs over pleated hakama
  paintBody(rig.skinned.material, { kind: 'ronin', skin: 0xc8955a, hakama: 0x17161d, trim: 0xd9a640, under: 0xe8dfcc, wrap: 0x3a2a1e });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xd9a640, metalness: 0.85, roughness: 0.32, clearcoat: 0.4 });

  root.add(jinClothes(B));

  // ---- straw kasa + long hair + half mask
  const hg = new THREE.Group();
  const hatMat = new THREE.MeshStandardMaterial({ map: hatTex(), roughness: 0.9, side: THREE.DoubleSide }); hatMat.userData.role = 'hat';
  // a kasa a little wider than the shoulders' half-span, not a parasol. It is worn, not perched: the crown of
  // the head sits inside the cone on the atama-wa (the inner head ring), the brim comes down to the brow and
  // tilts a little forward, and a red cord runs from the ring down under the chin
  const kasa = mesh(new THREE.ConeGeometry(0.235, 0.13, 40, 1, true), hatMat, hg, 0, 0.104, -0.012);
  kasa.rotation.x = 0.04;
  // rim, cord, knob and head ring ride on the cone itself
  const rim = mesh(new THREE.TorusGeometry(0.235, 0.007, 4, 48), black, kasa, 0, -0.065, 0); rim.rotation.x = Math.PI / 2;
  const knob = mesh(new THREE.ConeGeometry(0.032, 0.034, 8), new THREE.MeshStandardMaterial({ color: 0xd8d8de, roughness: 0.6 }), kasa, 0, 0.074, 0);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xb3241c, roughness: 0.55 });
  const cord = mesh(new THREE.TorusGeometry(0.165, 0.007, 5, 40), cordMat, kasa, 0, -0.027, 0); cord.rotation.x = Math.PI / 2;
  const ring = mesh(new THREE.TorusGeometry(0.068, 0.008, 6, 32), black, kasa, 0, -0.046, 0.006); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 1.14, 1);
  const chin: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const a = new V(0.064 * s, 0.05, 0.0), b = new V(0.014 * s, -0.112, 0.034), d = b.clone().sub(a);
    const c = mesh(new THREE.CylinderGeometry(0.004, 0.004, d.length(), 5), cordMat, hg);
    c.position.copy(a).lerp(b, 0.5); c.quaternion.setFromUnitVectors(UP, d.normalize()); chin.push(c);
  }
  for (const o of [kasa, rim, knob, cord, ring, ...chin]) o.userData.part = 'hat';
  // a real face (real-head.ts: a 3D head scan) in place of the soldier's, with black hair combed back to a
  // topknot; human proportions: crown to chin ~0.19 here, the soldier's own head height
  if (headAsset) {
    const face = realHead({ hair: 0x141318, topknot: true });
    const k = 0.189 / (SCAN.crown - SCAN.chin);
    face.group.scale.setScalar(k); face.group.position.set(0, 0.083 - SCAN.crown * k, 0.004);
    face.group.userData.part = 'head-default';
    hg.add(face.group);
    // the menpo (lower face guard) only when a mask is chosen (look.ts)
    const mask = mesh(realMenpoGeometry(), skin, face.group);
    mask.userData.part = 'mask';

    const vagabundoHead = buildVagabundoHead();
    vagabundoHead.scale.setScalar(k); vagabundoHead.position.set(0, 0.083 - SCAN.crown * k, 0.004);
    vagabundoHead.visible = false;
    hg.add(vagabundoHead);
  } else mesh(new THREE.SphereGeometry(0.09, 20, 14), skin, hg, 0, -0.01, 0).userData.part = 'head-default';
  const jinHead = buildJinHead(), headScale = 0.0365;
  jinHead.scale.set(headScale * 0.96, headScale, headScale);
  jinHead.position.set(0, -0.081, 0.008);
  jinHead.visible = false;
  hg.add(jinHead);
  // the sōhei's katō: a white cloth wound round the whole head, a slit left open for the eyes, a cowl over
  // the neck and a long tail of simulated cloth (cloth.ts) falling down the back. Hidden unless you play the
  // monk (outfit.ts); its colour is the "scarf" of the look (look.ts calls it the hood). Its neon brow ring
  // is lit with the accents below.
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.96, side: THREE.DoubleSide });
  hoodMat.userData.role = 'scarf';
  // fitted on the scanned head (in this group's space it spans x -0.076..0.069, y -0.138 (neck)..0.083 (crown),
  // z -0.076..0.108 (nose tip)): the cloth sits a few millimetres off it, so the head keeps its size
  const hood = grp(hg, -0.0035, -0.005, 0.016);
  hood.userData.part = 'hood';
  hood.visible = false;
  const HOOD = new V(0.08, 0.093, 0.1), slitHalf = 0.9;
  // the eye slit, between these heights of the hood (the eyes of the scan are at about 0.01 in the head's space)
  const slitTop = 0.033, slitBottom = -0.001;
  const hoodTh = (y: number) => Math.acos(clamp(y / HOOD.y, -1, 1));
  let hoodTail: HangingCloth;
  {
    const shell = (phi0: number, phiLen: number, th0: number, thLen: number) => {
      const s = mesh(new THREE.SphereGeometry(1, 40, 12, phi0, phiLen, th0, thLen), hoodMat, hood);
      s.scale.copy(HOOD);
      return s;
    };
    const t1 = hoodTh(slitTop), t2 = hoodTh(slitBottom);
    shell(0, TAU, 0, t1);                                                   // crown and brow
    shell(Math.PI / 2 + slitHalf, TAU - 2 * slitHalf, t1, t2 - t1);         // the band behind the eyes
    {
      // mouth, chin and nape: the veil over nose and mouth stands a little off the face (the nose would
      // poke through a snug cloth), the back stays close to the head
      const g = new THREE.SphereGeometry(1, 40, 12, 0, TAU, t2, 2.55 - t2), v = g.attributes.position;
      for (let i = 0; i < v.count; i++) {
        const z = v.getZ(i);
        if (z > 0) { v.setZ(i, z * (1 + 0.16 * z)); v.setX(i, v.getX(i) * (1 + 0.06 * z)); }
      }
      g.computeVertexNormals();
      mesh(g, hoodMat, hood).scale.copy(HOOD);
    }
    // a ring of cloth round the head, hugging it at height y (tilted a little)
    const wrap = (y: number, r: number, tube: number, tilt = 0) => {
      const k = Math.sin(hoodTh(y)) * r, t = mesh(new THREE.TorusGeometry(1, tube, 5, 40), hoodMat, hood, 0, y, 0);
      t.rotation.set(Math.PI / 2 + tilt, 0, 0); t.scale.set(HOOD.x * k, HOOD.z * k, 0.08);
      return t;
    };
    // the folded edges above and below the slit, and the turns of the cloth wound round the crown
    wrap(slitTop + 0.002, 1.02, 0.05);
    {                                                                       // the veil's upper hem, forward with the veil
      const hem = wrap(slitBottom - 0.002, 1.025, 0.05);
      hem.scale.y *= 1.08; hem.position.z = HOOD.z * 0.08;
    }
    wrap(0.047, 1.018, 0.04, 0.07); wrap(0.064, 1.015, 0.04, -0.06); wrap(0.079, 1.012, 0.035, 0.05);
    // the knot at the back of the head
    const knot = mesh(new THREE.SphereGeometry(0.022, 14, 10), hoodMat, hood, 0, 0.03, -0.098);
    knot.scale.set(1.3, 0.85, 0.7);
    // the cowl: the cloth gathered under the chin and round the neck, opening a little over the shoulders
    const cowl = mesh(new THREE.LatheGeometry([[0.05, -0.07], [0.058, -0.105], [0.078, -0.145], [0.11, -0.183], [0.132, -0.205], [0.128, -0.215]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 32), hoodMat, hood, 0, 0, -0.014);
    cowl.scale.z = 1.08;
    // the tail hangs from the knot and swings behind as he runs
    const tailMat = hoodMat.clone(); tailMat.userData.glyphRest = true;
    hoodTail = new HangingCloth({
      cols: 5, rows: 6, closed: false, material: tailMat, drape: 10, drapeMoving: 4,
      rest: (i, j, out) => out.set((i / 4 - 0.5) * (0.06 + 0.01 * j), 0.02 - 0.055 * j, -0.104 - 0.01 * j)
    });
    hoodTail.mesh.name = 'hood-tail';
    hood.add(hoodTail.mesh);
  }

  // ---- the xiákè's douli: a broad, shallow bamboo hat with a gauze veil all round it (simulated cloth that
  // lifts and trails as he runs), parted at the front so the face shows. The veil is the look's "scarf".
  const DOULI_R = 0.27, DOULI_BRIM = 0.046;
  const douli = grp(hg, 0, 0, -0.008);
  douli.userData.part = 'douli';
  douli.visible = false;
  let douliVeil: HangingCloth;
  {
    const bamboo = new THREE.MeshStandardMaterial({ map: hatTex(), color: 0xe6cf98, roughness: 0.9, side: THREE.DoubleSide });
    const cone = mesh(new THREE.ConeGeometry(DOULI_R, 0.1, 44, 1, true), bamboo, douli, 0, DOULI_BRIM + 0.05, 0);
    cone.rotation.x = 0.05;
    mesh(new THREE.ConeGeometry(0.03, 0.035, 10), bamboo, douli, 0, DOULI_BRIM + 0.112, 0.005);
    const rim = mesh(new THREE.TorusGeometry(DOULI_R, 0.006, 5, 56), black, douli, 0, DOULI_BRIM, 0.002);
    rim.rotation.x = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(0.068, 0.008, 6, 32), black, douli, 0, DOULI_BRIM + 0.012, 0.004);
    ring.rotation.x = Math.PI / 2; ring.scale.y = 1.14;
    const veilMat = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    veilMat.userData.role = 'scarf'; veilMat.userData.glyphRest = true;
    const COLS = 20, GAP = 0.68;   // the veil parts at the front: a slit wide enough to show the face
    douliVeil = new HangingCloth({
      cols: COLS, rows: 5, closed: false, material: veilMat, drape: 9, drapeMoving: 3,
      rest: (i, j, out) => {
        const a = GAP + (i / (COLS - 1)) * (TAU - 2 * GAP), r = DOULI_R * (0.97 + 0.03 * j);
        return out.set(Math.sin(a) * r, DOULI_BRIM - 0.003 - 0.062 * j, Math.cos(a) * r + 0.002);
      }
    });
    douliVeil.mesh.name = 'douli-veil';
    douli.add(douliVeil.mesh);
  }

  // ---- the hwarang's gat: a black horsehair hat, a tall crown over the topknot and a wide flat brim, tied
  // under the chin with a long string of beads (the look's "scarf")
  const GAT_BRIM = 0.06, GAT_R = 0.235;
  const gat = grp(hg, 0, 0, -0.004);
  gat.userData.part = 'gat';
  gat.visible = false;
  {
    const hair = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.45, transparent: true, opacity: 0.84, side: THREE.DoubleSide });
    const brim = mesh(new THREE.RingGeometry(0.066, GAT_R, 56, 2), hair, gat, 0, GAT_BRIM, 0);
    brim.rotation.x = -Math.PI / 2;
    // the brim droops very slightly at its edge
    const lip = mesh(new THREE.CylinderGeometry(GAT_R, GAT_R + 0.004, 0.008, 56, 1, true), hair, gat, 0, GAT_BRIM - 0.004, 0);
    void lip;
    mesh(new THREE.CylinderGeometry(0.058, 0.067, 0.118, 36, 1, true), hair, gat, 0, GAT_BRIM + 0.059, 0);
    const top = mesh(new THREE.CircleGeometry(0.058, 36), hair, gat, 0, GAT_BRIM + 0.118, 0);
    top.rotation.x = -Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.018, 36, 1, true), black, gat, 0, GAT_BRIM + 0.01, 0);   // the hat band
    const beadMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.35, metalness: 0.2 });
    beadMat.userData.role = 'scarf';
    const strand = new THREE.CatmullRomCurve3([
      new V(-0.1, GAT_BRIM, 0.01), new V(-0.088, -0.03, 0.05), new V(-0.05, -0.12, 0.1), new V(-0.02, -0.2, 0.13), new V(0, -0.24, 0.14),
      new V(0.02, -0.2, 0.13), new V(0.05, -0.12, 0.1), new V(0.088, -0.03, 0.05), new V(0.1, GAT_BRIM, 0.01)
    ]);
    const bead = new THREE.SphereGeometry(0.0085, 8, 6);
    for (let i = 0; i <= 30; i++) mesh(bead, beadMat, gat).position.copy(strand.getPointAt(i / 30));
    const tassel = mesh(new THREE.ConeGeometry(0.012, 0.05, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xb3241c, roughness: 0.7, side: THREE.DoubleSide }), gat, 0, -0.27, 0.14);
    void tassel;
  }
  hg.scale.setScalar(hh / 0.215);
  hg.position.set(head.x, head.y + hh * 0.45, head.z + 0.01);
  attach('Head', hg);

  // ---- cuirass with bold horizontal vermilion bands
  const doPts = [[0.2, -0.27], [0.215, -0.18], [0.235, -0.05], [0.245, 0.06], [0.235, 0.15], [0.205, 0.22], [0.15, 0.25]].map(([r, y]) => new THREE.Vector2(r, y));
  const chest = new THREE.Group();
  chest.userData.equipmentLayer = 'chest';
  mesh(new THREE.LatheGeometry(doPts, 40), lacq(H, 3, 1.1), chest).scale.z = 0.74;
  // gold-lacquered rims at the top and bottom edge of the cuirass, and the house crest on the breast
  for (const [r, y] of [[0.203, -0.268], [0.238, 0.14], [0.153, 0.248]]) {
    const ring = mesh(new THREE.TorusGeometry(r, 0.008, 6, 48), gold, chest, 0, y, 0);
    ring.rotation.x = Math.PI / 2; ring.scale.y = 0.74;
  }
  const mon = mesh(new THREE.CircleGeometry(0.052, 32), new THREE.MeshStandardMaterial({ map: monTex, roughness: 0.4, metalness: 0.3 }), chest, 0, 0.035, 0.183);
  mon.rotation.x = -0.12;
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.075, 0.012, 0.26), black, chest, 0.13 * s, 0.248, -0.01);   // flat shoulder straps
  const cs = (sw / 0.2) * 0.94;
  chest.scale.set(cs, (torsoH * 0.82) / 0.52, cs * 0.99);
  chest.position.set(hips.x, hips.y + torsoH * 0.52, hips.z - 0.005);
  attach('Spine1', chest);

  // ---- long black scarf streaming behind
  const scarf = new THREE.Group();
  scarf.userData.equipmentLayer = 'scarf';
  // each ribbon is a little rope of particles simulated in world space (gravity, air drag, flutter),
  // so it trails behind, lags in turns and bounces with the stride instead of moving with the torso
  const SEG = 18;
  type Ribbon = { geo: THREE.PlaneGeometry; mesh: THREE.Mesh; w: number; len: number; ph: number; p: THREE.Vector3[]; q: THREE.Vector3[] };
  const ribbons: Ribbon[] = [];
  for (let i = 0; i < 4; i++) {
    const len = rnd(1.2, 1.9), w = rnd(0.07, 0.15), geo = new THREE.PlaneGeometry(w, len, 1, SEG);
    geo.rotateX(Math.PI / 2); geo.translate(0, 0, -len / 2);              // lies along -z (behind the neck)
    const m = new THREE.Mesh(geo, scarfMat); m.position.set((i - 1.5) * 0.05, 0, 0); scarf.add(m);
    m.frustumCulled = false;
    const p = Array.from({ length: SEG + 1 }, () => new V()), q = p.map(() => new V());
    ribbons.push({ geo, mesh: m, w, len, ph: Math.random() * 6, p, q });
  }
  let scarfInit = false;
  mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 20), scarfMat, scarf, 0, -0.02, 0.06).rotation.x = Math.PI / 2;
  scarf.position.set(neck.x, neck.y - 0.02, neck.z - 0.06);
  attach('Spine2', scarf);

  // ---- teal obi, kusazuri with vertical stripes, red tassels
  const waist = new THREE.Group();
  waist.userData.equipmentLayer = 'waist';
  const obi = mesh(new THREE.TorusGeometry(0.205, 0.03, 8, 32), teal, waist, 0, 0.035, 0); obi.rotation.x = Math.PI / 2; obi.scale.y = 0.78;
  mesh(new THREE.TorusKnotGeometry(0.025, 0.01, 24, 5), teal, waist, 0.12, 0.03, 0.15);
  const kusa: THREE.Group[] = [];
  for (const th of [-2.6, -1.95, -1.3, -0.65, 0, 0.65, 1.3, 1.95, 2.6]) {
    const g = grp(waist, Math.sin(th) * 0.209, 0.02, Math.cos(th) * 0.162); g.rotation.y = th; g.rotation.x = -0.13;
    const p = curvedPanel(0.134, 0.34, 0.9, lacq(Vt, 0.5, 1)); p.position.y = -0.17; g.add(p);
    mesh(new THREE.BoxGeometry(0.136, 0.020, 0.012), black, g, 0, 0, -0.005);
    for (const sx of [-0.049, 0.049]) { const t = mesh(new THREE.ConeGeometry(0.011, 0.051, 6), red, g, sx, -0.352, 0.005); t.rotation.z = Math.PI; }
    mesh(new THREE.BoxGeometry(0.135, 0.009, 0.014), gold, g, 0, -0.337, 0.009);
    mesh(new THREE.BoxGeometry(0.135, 0.007, 0.014), gold, g, 0, -0.012, 0.004);
    kusa.push(g);
  }
  // embroidered front tabard hanging from the obi, swinging with the stride
  const tabard = grp(waist, 0, 0.03, 0.222);
  tabard.scale.set(0.85, 0.88, 1);
  {
    const geo = new THREE.PlaneGeometry(0.22, 0.5, 1, 6); geo.translate(0, -0.25, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -0.04 * Math.pow(Math.abs(pos.getX(i)) / 0.11, 2));
    geo.computeVertexNormals();
    mesh(geo, new THREE.MeshStandardMaterial({ map: tabardTex, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide }), tabard);
    mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.23, 8), gold, tabard, 0, 0, 0.004).rotation.z = Math.PI / 2;
  }
  {
    const s = grp(waist, 0.2, 0.02, 0.04); s.rotation.set(-0.35, 0.18, 0.1);
    mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.78, 10), black, s, 0, 0, -0.3).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.24, 8), tan, s, 0, 0, 0.2).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.04, 10), gold, s, 0, 0, -0.69).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 16), gold, s, 0, 0, 0.075).rotation.x = Math.PI / 2;
    const sageo = mesh(new THREE.TorusGeometry(0.05, 0.005, 5, 16, Math.PI * 1.3), red, s, 0.02, -0.04, 0.0); sageo.rotation.y = Math.PI / 2;
  }
  waist.scale.set(cs, 1, cs);
  waist.position.set(hips.x, hips.y + 0.04, hips.z);
  attach('Hips', waist);

  // ---- long kimono robe under the kusazuri, down to the ankles: simulated cloth (cloth.ts) that
  // swings with the stride, trails in turns and is kicked forward by each leg
  const robeMat = teal.clone(); robeMat.userData.glyphRest = true;
  const robeG = new THREE.Group(); robeG.userData.equipmentLayer = 'robe';
  const ROBE_COLS = 22, ROBE_ROWS = 7, robeLen = hips.y + 0.03 - 0.11;
  const robe = new HangingCloth({
    cols: ROBE_COLS, rows: ROBE_ROWS, closed: true, material: robeMat,
    rest: (i, j, out) => {
      // Generous clearance over the thighs and shin guards so running/combat strides never poke through the robe
      const a = (i / ROBE_COLS) * TAU, k = j / ROBE_ROWS, flare = 1 + 1.18 * THREE.MathUtils.smoothstep(k, 0.15, 1);
      return out.set(Math.sin(a) * 0.178 * cs * flare, -robeLen * k, Math.cos(a) * 0.162 * cs * flare);
    }
  });
  robeG.add(robe.mesh); robe.mesh.name = 'robe';
  robeG.position.set(hips.x, hips.y + 0.03, hips.z);
  attach('Hips', robeG);

  // ---- wide kimono sleeves hanging under the forearms
  const sleeves: { cloth: HangingCloth; g: THREE.Group }[] = [];
  for (const pre of ['Left', 'Right'] as const) {
    const f = P(pre + 'ForeArm'), h = P(pre + 'Hand'), g = new THREE.Group();
    g.userData.equipmentLayer = 'sleeves';
    const mat = teal.clone(); mat.userData.glyphRest = true;
    const cloth = new HangingCloth({
      cols: 5, rows: 4, closed: false, material: mat, drape: 14, drapeMoving: 8,
      rest: (i, j, out) => out.copy(f).lerp(h, 0.1 + 0.62 * (i / 4)).sub(f).add(new V(0, -0.03 - 0.075 * j, -0.015 * j))
    });
    cloth.mesh.name = `sleeve-${pre}`;
    g.add(cloth.mesh); g.position.copy(f);
    attach(pre + 'ForeArm', g);
    sleeves.push({ cloth, g });
  }

  // ---- neon accents: a ring round the kasa's brim, a band round the obi and the ronin's mark on the back.
  // A solid white core (drawn as light, no letters) and an additive halo the ASCII glow pass picks up.
  const neon = new THREE.MeshBasicMaterial({ color: 0xeef7ff });
  const halo = tagMat(new THREE.MeshBasicMaterial({ color: 0xa9dcff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx);
  const halos: THREE.Mesh[] = [];
  // the sōhei's accents burn warm, like the bronze of his staff and his bell
  const neonWarm = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
  const haloWarm = tagMat(new THREE.MeshBasicMaterial({ color: 0xffb54a, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx);
  // the xiákè's burn jade green, the hwarang's the pink of plum blossom
  const neonTint = (core: number, soft: number) => [new THREE.MeshBasicMaterial({ color: core }),
    tagMat(new THREE.MeshBasicMaterial({ color: soft, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx)] as const;
  const JADE = neonTint(0xe6fff2, 0x4dffa6), BLOSSOM = neonTint(0xffeef5, 0xff6aa8);
  const glowRing = (parent: THREE.Object3D, r: number, y: number, sy = 1, tint?: readonly [THREE.Material, THREE.Material]) => {
    const core = mesh(new THREE.TorusGeometry(r, 0.0055, 6, 64), tint ? tint[0] : neon, parent, 0, y, 0);
    const soft = mesh(new THREE.TorusGeometry(r, 0.022, 6, 64), tint ? tint[1] : halo, parent, 0, y, 0);
    for (const o of [core, soft]) { o.rotation.x = Math.PI / 2; o.scale.y = sy; }
    halos.push(soft);
    return [core, soft];
  };
  for (const o of glowRing(kasa, 0.238, -0.066)) o.userData.part = 'hat';
  glowRing(waist, 0.214, 0.005, 0.78);
  // a ring of light round the hood's brow, just above the eye slit
  glowRing(hood, HOOD.x * Math.sin(hoodTh(slitTop + 0.011)) * 1.04, slitTop + 0.011, HOOD.z / HOOD.x, [neonWarm, haloWarm]);
  // round the brims of the douli and the gat
  glowRing(douli, DOULI_R + 0.003, DOULI_BRIM + 0.002, 1, JADE);
  glowRing(gat, GAT_R, GAT_BRIM + 0.002, 1, BLOSSOM);
  {
    const draw = (blur: number) => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d')!;
      x.filter = blur ? `blur(${blur}px)` : 'none';
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold 92px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
      x.fillText('浪', 64, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const markCore = new THREE.MeshBasicMaterial({ map: draw(0), color: 0xeef7ff, alphaTest: 0.45, side: THREE.DoubleSide });
    const markHalo = tagMat(new THREE.MeshBasicMaterial({ map: draw(7), color: 0xa9dcff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), CLS.fx);
    const mark = mesh(new THREE.PlaneGeometry(0.15, 0.15), markCore, chest, 0, 0.05, -0.192);
    const markSoft = mesh(new THREE.PlaneGeometry(0.2, 0.2), markHalo, chest, 0, 0.05, -0.196);
    mark.rotation.y = markSoft.rotation.y = Math.PI;
    halos.push(markSoft);
  }

  // ---- big striped sode, striped forearm guards, red gloves
  for (const [nm, a, f, s, isLeft] of [['LeftArm', lArm, lFore, side, true], ['RightArm', rArm, rFore, -side, false]] as [string, THREE.Vector3, THREE.Vector3, number, boolean][]) {
    const g = new THREE.Group(), len = a.distanceTo(f);
    g.userData.equipmentLayer = 'shoulder';
    const panel = curvedPanel(0.202, Math.min(0.26, len * 0.88), 1.9, lacq(H, 1, 1.3)); panel.rotation.set(-Math.PI / 2, 0, Math.PI / 2); g.add(panel);
    mesh(new THREE.BoxGeometry(0.023, 0.027, 0.204), black, g, -s * len * 0.4, 0.01, 0);
    g.position.set(a.x + s * len * 0.36, a.y + 0.061, a.z);
    attach(nm, g);
    const h = isLeft ? lHand : rHand, fl = f.distanceTo(h);
    const k = new THREE.Group();
    k.userData.equipmentLayer = 'wrapping';
    const sleeve = mesh(new THREE.CylinderGeometry(0.052, 0.046, fl * 0.85, 12, 1, true), lacq(Vt, 1.5, 1), k); sleeve.rotation.z = Math.PI / 2;
    k.position.set((f.x + h.x) / 2, f.y, f.z);
    attach(isLeft ? 'LeftForeArm' : 'RightForeArm', k);
    const glove = new THREE.Group(); glove.userData.equipmentLayer = 'wrapping';
    mesh(new THREE.BoxGeometry(0.09, 0.03, 0.085), red, glove, s * 0.045, 0.03, 0);
    glove.position.copy(h); attach(isLeft ? 'LeftHand' : 'RightHand', glove);
  }

  // ---- tan foot wraps (the long robe above covers the legs: no hakama pieces under it)
  for (const pre of ['Left', 'Right']) {
    const ft = P(pre + 'Foot'), toe = P(pre + 'ToeBase');
    const fw = new THREE.Group();
    fw.userData.equipmentLayer = 'footwrap';
    mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), tan, fw, 0, 0.02, 0);
    const foot = mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), tan, fw, 0, -0.04, 0.08); void foot;
    fw.position.copy(ft); attach(pre + 'Foot', fw);
    void toe;
  }

  // ---- katana (tan-wrapped hilt): one hand at rest, both hands when cutting
  const katana = grp(body), offhand = grp(body);
  mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.26, 10), tan, katana).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.008, 28), black, katana, 0, 0, 0.137).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.012, 0.034, 0.028), MAT.gold, katana, 0, -0.001, 0.155);
  mesh(bladeGeometry(), MAT.steel, katana);

  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0, alphaMap: softBlobTex(), transparent: true, opacity: 0.6, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; root.add(blob);
  finish(rig);
  blob.castShadow = false;
  for (const o of halos) o.castShadow = o.receiveShadow = false;   // halos stay out of the figure's mask: they glow around it

  const ky = ((lArm.y + rArm.y) / 2) / 1.39;
  // relaxed one-handed samurai carry: arm natural at the right hip, blade angled cleanly forward and down
  const LOW = key([-0.25, 0.89, 0.18], [-0.10, -0.44, 0.89], [0, -1, 0]);
  const LOW_RUN = key([-0.26, 0.92, 0.12], [-0.15, -0.38, 0.91], [0, -1, 0]);
  const tPos = new V(), tQ = new Q(), hand = new V(), pole = new V(), bq = new Q();
  const POLE_R = new V(-0.48 * side, -0.76, -0.44).normalize(), POLE_L = new V(0.48 * side, -0.76, -0.44).normalize();
  const jinElbowR = new V(-0.24 * side, -0.82, -0.55).normalize();
  const jinElbowL = new V(0.24 * side, -0.82, -0.55).normalize();
  const jinCarryElbow = new V();
  const rightGrip = new V(), leftGrip = new V(), wristPoint = new V(), palmAxis = new V(), crossAxis = new V(), fistNormal = new V();
  const gripMatrix = new THREE.Matrix4(), gripWorld = new Q(), gripParent = new Q();
  function palmBasis(prefix: 'Left' | 'Right') {
    const wrist = B[`${prefix}Hand`];
    const span = P(`${prefix}HandIndex1`).sub(P(`${prefix}HandPinky1`));
    const length = P(`${prefix}HandMiddle1`).sub(P(`${prefix}Hand`));
    const inverse = wrist.getWorldQuaternion(new Q()).invert();
    crossAxis.copy(span).normalize().applyQuaternion(inverse);
    palmAxis.copy(length).addScaledVector(span, -length.dot(span) / span.lengthSq()).normalize().applyQuaternion(inverse);
    fistNormal.crossVectors(palmAxis, crossAxis);
    return new Q().setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).invert();
  }
  const rightPalm = palmBasis('Right'), leftPalm = palmBasis('Left');
  const wristTarget = new V(), gripScale = new V();
  const rigFromWorld = new THREE.Matrix4(), rigFromBone = new THREE.Matrix4();
  function handGripData(prefix: 'Left' | 'Right') {
    const wrist = B[prefix + 'Hand'];
    // Mirror-safe anatomical palm grip point: slightly ahead of HandMiddle1/Ring1 shifted inward toward the thumb pad
    const knuckle = P(prefix + 'HandMiddle1').lerp(P(prefix + 'HandRing1'), 0.35);
    const thumbPad = P(prefix + 'HandThumb2');
    const palmWorld = knuckle.clone().lerp(thumbPad, 0.28);
    const palmCenter = wrist.worldToLocal(palmWorld);
    const flex = new V(0, 0, 1), oppose = new V(0, prefix === 'Left' ? 1 : -1, 0);
    const fingers = ['Index', 'Middle', 'Ring', 'Pinky'].flatMap((digit, digitIndex) =>
      [1.05, 1.15, 0.72].map((angle, i) => {
        const joint = B[prefix + 'Hand' + digit + (i + 1)];
        const rest = joint.quaternion.clone();
        return {
          joint, rest,
          closed: rest.clone().multiply(new Q().setFromAxisAngle(flex, angle)),
          jinClosed: rest.clone().multiply(new Q().setFromAxisAngle(flex, angle * [0.77, 0.93, 1, 1.07][digitIndex]))
        };
      })
    );
    for (const [i, angle] of [0.72, 0.38].entries()) {
      const joint = B[prefix + 'HandThumb' + (i + 1)];
      const rest = joint.quaternion.clone();
      fingers.push({
        joint, rest,
        closed: rest.clone().multiply(new Q().setFromAxisAngle(oppose, angle)),
        jinClosed: rest.clone().multiply(new Q().setFromAxisAngle(oppose, i === 0 ? 0.54 : 0.49))
      });
    }
    return { palmCenter, fingers, roll: 0 };
  }
  const rightHandData = handGripData('Right'), leftHandData = handGripData('Left');

  function previewHand(prefix: 'Left' | 'Right', neutral: THREE.Quaternion, elbow: THREE.Vector3, data: ReturnType<typeof handGripData>) {
    const upper = B[prefix + 'Arm'], forearm = B[prefix + 'ForeArm'], wrist = B[prefix + 'Hand'];
    const { palmCenter, fingers } = data;
    return (weapon: THREE.Object3D, offset: number) => {
      weapon.localToWorld(wristTarget.set(0, 0, offset));
      wristTarget.applyMatrix4(rigFromWorld);
      crossAxis.set(0, 0, 1).transformDirection(weapon.matrixWorld).transformDirection(rigFromWorld);
      previewPalmAxis(palmAxis.set(0, 0, 1).transformDirection(body.matrixWorld).transformDirection(rigFromWorld), crossAxis);
      fistNormal.crossVectors(palmAxis, crossAxis);
      gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(neutral);

      gripScale.setFromMatrixScale(rigFromBone.multiplyMatrices(rigFromWorld, wrist.matrixWorld));
      wristTarget.sub(hand.copy(palmCenter).multiply(gripScale).applyQuaternion(gripWorld));
      pole.copy(elbow).transformDirection(body.matrixWorld).transformDirection(rigFromWorld);
      ik2(upper, forearm, wrist, wristTarget, pole, 1, rig.holder);
      rigFromBone.multiplyMatrices(rigFromWorld, forearm.matrixWorld);
      gripParent.setFromRotationMatrix(gripMatrix.extractRotation(rigFromBone)).invert();
      wrist.quaternion.copy(gripParent.multiply(gripWorld));
      for (const { joint, closed } of fingers) joint.quaternion.copy(closed);
    };
  }
  const showRightHand = previewHand('Right', rightPalm, POLE_R, rightHandData);
  const showLeftHand = previewHand('Left', leftPalm, POLE_L, leftHandData);

  const _curQ = new Q();
  const forearmDirection = new V(), wristRoll = new Q();
  const carryUpper = new V(), carryForearm = new V(), carryCurrent = new V(), carryAxis = new V();
  const carryBasis = new Q();
  let daggerCarryWeight = 0;

  function carryDagger(
    upper: THREE.Object3D, forearm: THREE.Object3D, wrist: THREE.Object3D, weapon: THREE.Object3D,
    neutral: THREE.Quaternion, data: ReturnType<typeof handGripData>, phase: number, run: number, left: boolean
  ) {
    const weight = daggerCarryWeight;
    sampleDaggerArms(phase, run, left, carryUpper, carryForearm);
    // Retarget the direction of each segment so Jin keeps his own bone lengths.
    const upperDirection = forearm.getWorldPosition(carryCurrent).sub(upper.getWorldPosition(hand)).normalize();
    carryUpper.applyQuaternion(bq);
    rotateBoneTo(upper, upperDirection, carryAxis.copy(upperDirection).lerp(carryUpper, weight));
    const lowerDirection = wrist.getWorldPosition(carryCurrent).sub(forearm.getWorldPosition(hand)).normalize();
    carryForearm.applyQuaternion(bq);
    rotateBoneTo(forearm, lowerDirection, carryAxis.copy(lowerDirection).lerp(carryForearm, weight));

    // Start with the actual forearm and align the palm to it. Attach the prop after the wrist settles.
    forearmDirection.copy(wrist.getWorldPosition(carryCurrent)).sub(forearm.getWorldPosition(hand)).normalize();
    carryAxis.copy(forearmDirection).applyQuaternion(carryBasis.copy(bq).invert());
    const pitch = clamp(Math.atan2(carryAxis.z, -carryAxis.y) - 0.20, 0.06, 1.46);
    crossAxis.set(0, Math.sin(pitch), Math.cos(pitch)).applyQuaternion(bq);
    palmAxis.copy(forearmDirection).addScaledVector(crossAxis, -forearmDirection.dot(crossAxis)).normalize();
    fistNormal.crossVectors(palmAxis, crossAxis);
    gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(neutral);
    wrist.parent!.getWorldQuaternion(gripParent).invert();
    wrist.quaternion.slerp(gripParent.multiply(gripWorld), weight);
    wrist.updateMatrixWorld(true);

    // Palm basis X follows the fingers and Y runs across the knuckles along the hilt.
    wrist.getWorldQuaternion(gripWorld).multiply(carryBasis.copy(neutral).invert());
    palmAxis.set(-1, 0, 0).applyQuaternion(gripWorld);
    crossAxis.set(0, 1, 0).applyQuaternion(gripWorld);
    fistNormal.crossVectors(palmAxis, crossAxis);
    _curQ.setFromRotationMatrix(gripMatrix.makeBasis(fistNormal, palmAxis, crossAxis));
    weapon.quaternion.copy(gripParent.copy(bq).invert().multiply(_curQ));
    weapon.position.copy(body.worldToLocal(wrist.localToWorld(wristPoint.copy(data.palmCenter))));
    weapon.updateMatrixWorld(true);
  }

  function gripWeaponHand(
    upper: THREE.Object3D,
    forearm: THREE.Object3D,
    wrist: THREE.Object3D,
    sword: THREE.Object3D,
    gripZ: number,
    neutral: THREE.Quaternion,
    elbowPole: THREE.Vector3,
    data: ReturnType<typeof handGripData>,
    weight = 1,
    pinSword = false,
    squeeze?: number,
    rollStep = 0
  ) {
    // Align hand cleanly to the weapon's own orthonormal frame:
    //   crossAxis = weapon +Z (pinky -> index -> blade tip)
    //   palmAxis  = weapon -Y (wrist -> knuckles -> cutting edge)
    // Guarantees natural ergonomic wrist angles on BOTH left & right hands across every weapon form!
    sword.getWorldQuaternion(gripWorld);
    crossAxis.set(0, 0, 1).applyQuaternion(gripWorld).normalize();
    palmAxis.set(0, -1, 0).applyQuaternion(gripWorld).normalize();
    fistNormal.crossVectors(palmAxis, crossAxis).normalize();
    gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(neutral);

    // Solve 2-bone arm IK targeting the wrist position that places the curled palm dead-center on the hilt at gripZ
    sword.localToWorld(wristTarget.set(0, 0, gripZ));
    wrist.getWorldScale(gripScale);
    wristTarget.sub(hand.copy(data.palmCenter).multiply(gripScale).applyQuaternion(gripWorld));
    ik2(upper, forearm, wrist, wristTarget, pole.copy(elbowPole).applyQuaternion(bq), weight);

    if (squeeze !== undefined) {
      // Keep the direction of the blade, but give the wrist some roll around the handle
      // so the palm follows the forearm before the hilt is seated back in the grip.
      wrist.getWorldPosition(forearmDirection).sub(forearm.getWorldPosition(hand));
      forearmDirection.addScaledVector(crossAxis, -forearmDirection.dot(crossAxis));
      const roll = 0.48 * fistNormal.dot(forearmDirection.normalize());
      data.roll += clamp(roll - data.roll, -rollStep, rollStep);
      wristRoll.setFromAxisAngle(crossAxis, data.roll);
      gripWorld.premultiply(wristRoll);
      sword.getWorldQuaternion(_curQ);
      body.getWorldQuaternion(gripParent).invert();
      sword.quaternion.copy(gripParent.multiply(wristRoll.multiply(_curQ)));
    }
    wrist.parent!.getWorldQuaternion(gripParent).invert();
    _curQ.copy(gripParent).multiply(gripWorld);
    if (squeeze !== undefined) {
      wrist.quaternion.copy(_curQ);
      for (const { joint, rest, jinClosed } of data.fingers) joint.quaternion.slerpQuaternions(rest, jinClosed, squeeze);
    } else if (weight >= 0.99) {
      wrist.quaternion.copy(_curQ);
      for (const { joint, closed } of data.fingers) joint.quaternion.copy(closed);
    } else {
      wrist.quaternion.slerp(_curQ, weight);
      for (const { joint, closed } of data.fingers) joint.quaternion.slerp(closed, weight);
    }
    wrist.updateMatrixWorld(true);
    if (pinSword) {
      // Pin the hilt's gripZ point exactly inside the curled palm center so weapons never float outside the fists
      wrist.localToWorld(wristPoint.copy(data.palmCenter));
      hand.set(0, 0, gripZ).applyQuaternion(sword.getWorldQuaternion(_curQ));
      wristPoint.sub(hand);
      sword.position.copy(body.worldToLocal(wristPoint));
      sword.updateMatrixWorld(true);
    }
  }
  let previousForm: AvatarInput['weaponForm'] = 'katana';
  let wasJin = false;
  const jinRightRotation = new Q(), jinLeftRotation = new Q();
  let wasShowingWeapon = false;
  let look = 0, leftW = 0;
  katana.position.copy(LOW.pos).multiply(new V(1, ky, 1)); katana.quaternion.copy(LOW.q);

  // ---- locomotion: Idle / Walk / Run blended by the real ground speed, legs driven by distance
  // (not by the clock) so the feet don't skate. Measured from the clips: one gait cycle covers
  // ~1.45 m walking and ~2.75 m running; these offsets put both clips at the same foot (phase 0 =
  // right foot forward, right hand back), so walk and run cross-fade without the legs scissoring.
  const WALK_STRIDE = 1.45, RUN_STRIDE = 2.75, WALK_OFF = 0.783, RUN_OFF = 0.75;
  for (const n of ['Walk', 'Run'] as const) if (act[n]) act[n].timeScale = 0;
  const loco = { init: false, px: 0, pz: 0, yaw: 0, lag: 0, spd: 0, acc: 0, turn: 0, phase: 0, lean: 0, bank: 0, step: 0 };
  const angWrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
  const AX_X = new V(1, 0, 0), axis = new V(), swQ = new Q(), stepAxis = new V();
  const shoulderLine = new V(), shoulderTarget = new V(), neckFacing = new Q(), parentFacing = new Q();
  const katanaAnimation = new KatanaAnimation();
  const jinAnimation = new JinAnimation();
  const footwork = (['Right', 'Left'] as const).map(name => ({
    upper: B[`${name}UpLeg`], lower: B[`${name}Leg`], foot: B[`${name}Foot`],
    rest: P(`${name}Foot`), rotation: B[`${name}Foot`].getWorldQuaternion(new Q()),
    anchor: new V(), entry: new V(), target: new V(), engaged: false, landed: false
  }));
  const footTarget = new V(), kneePole = new V(), footRotation = new Q(), footParent = new Q();
  const footSpace = new THREE.Matrix4(), footRoot = new V();

  function plantKatanaFeet(s: AvatarInput) {
    // Release the planted stance for the spinning cut, jumps and dodges. The
    // mocap keeps supplying the gait underneath, ready for the cross-fade out.
    const p = s.attack?.p ?? 0;
    const weight = katanaAnimation.brace * (1 - s.moving * 0.65);
    if (s.weaponForm !== 'katana' || weight < 0.001 || footRoot.distanceToSquared(root.position) > 4) {
      for (const foot of footwork) foot.engaged = false;
      footRoot.copy(root.position);
      return;
    }
    footRoot.copy(root.position);
    footSpace.copy(rig.holder.matrixWorld).invert();
    kneePole.set(0, 0, 1).transformDirection(root.matrixWorld).transformDirection(footSpace);
    for (const [i, foot] of footwork.entries()) {
      if (katanaAnimation.started || !foot.engaged) {
        foot.foot.getWorldPosition(foot.anchor);
        foot.anchor.y = root.position.y + foot.rest.y;
        foot.entry.copy(foot.anchor);
        root.worldToLocal(foot.entry);
        foot.engaged = true;
        foot.landed = false;
      }
      const stepping = s.attack?.combo === 1 ? i === 1 : i === 0;
      const stepFrom = stepping ? 0.08 : 0.38;
      const stepTo = stepping ? (s.attack?.combo === 3 ? 0.45 : 0.38) : 0.72;
      const step = THREE.MathUtils.smoothstep(p, stepFrom, stepTo);
      foot.target.copy(foot.anchor);
      if (!foot.landed && s.attack) {
        footTarget.copy(foot.entry);
        footTarget.x += i === 0 ? -0.035 : 0.035;
        footTarget.z += stepping ? 0.16 : 0.04;
        root.localToWorld(footTarget);
        foot.target.lerp(footTarget, step);
        foot.target.y += Math.sin(step * Math.PI) * (stepping ? 0.055 : 0.035);
        if (step >= 1) { foot.anchor.copy(footTarget); foot.landed = true; }
      }
      footTarget.copy(foot.target).applyMatrix4(footSpace);
      ik2(foot.upper, foot.lower, foot.foot, footTarget, kneePole, weight, rig.holder);
      root.getWorldQuaternion(footRotation).multiply(foot.rotation);
      foot.foot.parent!.getWorldQuaternion(footParent).invert();
      foot.foot.quaternion.slerp(footParent.multiply(footRotation), weight);
      foot.foot.updateMatrixWorld(true);
    }
  }

  function locomotion(dt: number, atk: AvatarInput['attack'], spinning: boolean) {
    const dts = Math.max(dt, 1e-4);
    if (!loco.init) { loco.init = true; loco.px = root.position.x; loco.pz = root.position.z; loco.yaw = root.rotation.y; }
    // speed, acceleration and turn rate, measured from how the root really moved this frame
    let raw = Math.hypot(root.position.x - loco.px, root.position.z - loco.pz) / dts;
    if (raw > 40) raw = loco.spd;                                   // respawn / teleport
    loco.px = root.position.x; loco.pz = root.position.z;
    const prev = loco.spd;
    loco.spd += (raw - loco.spd) * ease(10, dt);
    loco.acc += ((loco.spd - prev) / dts - loco.acc) * ease(6, dt);
    const dyaw = angWrap(root.rotation.y - loco.yaw); loco.yaw = root.rotation.y;
    loco.turn += (dyaw / dts - loco.turn) * ease(10, dt);
    // the body eases into a new heading instead of snapping (also softens the auto-aim snap)
    loco.lag = angWrap(loco.lag + dyaw) * Math.exp(-dt * (atk ? 26 : 15));

    const v = loco.spd;
    let idleW = 1 - smooth(clamp((v - 0.12) / 0.9, 0, 1));
    const runW = smooth(clamp((v - 2.2) / 2.2, 0, 1));
    // turning on the spot: small steps instead of pivoting on frozen feet
    const stepT = spinning ? 0 : clamp((Math.abs(loco.turn) - 1.0) / 3, 0, 1) * (1 - clamp(v / 1.2, 0, 1));
    loco.step += (stepT - loco.step) * ease(10, dt);
    idleW *= 1 - loco.step * 0.75;
    act.Idle?.setEffectiveWeight(idleW);
    act.Walk?.setEffectiveWeight((1 - idleW) * (1 - runW));
    act.Run?.setEffectiveWeight((1 - idleW) * runW);
    const stride = WALK_STRIDE + (RUN_STRIDE - WALK_STRIDE) * runW;
    const cps = Math.max(Math.min(v / stride, 2.6), loco.step * 1.5);     // cycles per second (dash capped)
    loco.phase = (loco.phase + cps * dt) % 1;
    if (act.Walk) act.Walk.time = ((loco.phase + WALK_OFF) % 1) * act.Walk.getClip().duration;
    if (act.Run) act.Run.time = ((loco.phase + RUN_OFF) % 1) * act.Run.getClip().duration;

    // lean forward when speeding up, back when braking; bank into curves (more the faster you go)
    const leanT = clamp(loco.acc * 0.02, -0.14, 0.18) + runW * 0.05;
    loco.lean += (leanT - loco.lean) * ease(7, dt);
    const bankT = clamp(-loco.turn * Math.max(v, 1.2) * 0.02, -0.26, 0.26) * (spinning ? 0 : 1);
    loco.bank += (bankT - loco.bank) * ease(8, dt);
    return { idleW, runW, move: 1 - idleW };
  }

  // ---- scarf cloth: verlet ropes, the first two particles of each pinned to the knot at the neck
  const sInv = new THREE.Matrix4(), sX = new V(), sY = new V(), sZ = new V(), sV = new V(), sA = new V(), sD = new V(), sL = new V(), sR = new V();
  const scarfRest = (r: Ribbon, j: number, out: THREE.Vector3) => {   // loose resting shape, scarf-group space
    const s = j / SEG;
    return out.set(r.mesh.position.x + s * s * 0.25, -s * s * 0.85, -s * r.len * 0.8);
  };
  function simulateScarf(dt: number, t: number) {
    scarf.updateWorldMatrix(true, false);
    const mw = scarf.matrixWorld;
    mw.extractBasis(sX, sY, sZ);
    const k = sX.length();                                   // world units per scarf-space unit
    sX.normalize(); sY.normalize();
    sInv.copy(mw).invert();
    const spd = loco.spd, gust = Math.min(1, spd / 5);
    // after a teleport (respawn, shop preview) start again from the resting shape
    if (scarfInit && ribbons[0].p[0].distanceToSquared(scarfRest(ribbons[0], 0, sR).applyMatrix4(mw)) > 25) scarfInit = false;
    if (!scarfInit) {
      scarfInit = true;
      for (const r of ribbons) for (let j = 0; j <= SEG; j++) { scarfRest(r, j, r.p[j]).applyMatrix4(mw); r.q[j].copy(r.p[j]); }
    }
    const h = Math.min(dt, 1 / 30), n = Math.max(1, Math.ceil(h * 120)), sub = h / n;
    if (!(h > 1e-5)) return;                                 // paused / first frame: nothing to integrate
    for (const r of ribbons) {
      const { p, q } = r, l = (r.len / SEG) * k;
      for (let it = 0; it < n; it++) {
        const tt = t - h + sub * (it + 1);
        for (let j = 0; j <= SEG; j++) {
          if (j < 2) { scarfRest(r, j, p[j]).applyMatrix4(mw); q[j].copy(p[j]); continue; }
          const s = j / SEG;
          sV.subVectors(p[j], q[j]);                          // displacement this substep
          q[j].copy(p[j]);
          // gravity + air drag (still air: a moving body leaves the cloth trailing behind it)
          sA.set(0, -7 * k, 0).addScaledVector(sV, -3.2 / sub);
          // flutter: a wave travelling down the ribbon, stronger at the tip and with speed
          const fl = (0.8 + 4.5 * gust) * k * (0.3 + s);
          sA.addScaledVector(sY, Math.sin(tt * (7 + 6 * gust) - j * 0.75 + r.ph) * fl);
          sA.addScaledVector(sX, Math.cos(tt * (5 + 4 * gust) - j * 0.6 + r.ph * 1.7) * fl * 0.55);
          // a little memory of its loose shape so it drapes nicely when standing still
          const pull = 2.4 * (1 - gust);
          if (pull > 0.01) sA.addScaledVector(sD.subVectors(scarfRest(r, j, sR).applyMatrix4(mw), p[j]), pull * pull);
          p[j].addScaledVector(sV, 0.996).addScaledVector(sA, sub * sub);
        }
        for (let pass = 0; pass < 5; pass++) {
          for (let j = 0; j < SEG; j++) {                     // keep every segment its length
            const a = p[j], b = p[j + 1], wa = j < 2 ? 0 : 1, wb = j + 1 < 2 ? 0 : 1;
            if (wa + wb === 0) continue;
            sD.subVectors(b, a); const d = sD.length() || 1e-6, c = (d - l) / (d * (wa + wb));
            a.addScaledVector(sD, c * wa); b.addScaledVector(sD, -c * wb);
          }
          for (let j = 0; j + 2 <= SEG; j++) {                // a bit of bending stiffness: no crumpling
            const a = p[j], b = p[j + 2], wa = j < 2 ? 0 : 1, rest = 2 * l * 0.92;
            sD.subVectors(b, a); const d = sD.length() || 1e-6;
            if (d >= rest) continue;
            const c = ((d - rest) / (d * (wa + 1))) * 0.5;
            a.addScaledVector(sD, c * wa); b.addScaledVector(sD, -c);
          }
        }
        // stay out of the back: the cloth slides over it
        for (let j = 2; j <= SEG; j++) {
          sL.copy(p[j]).applyMatrix4(sInv);
          const zMax = -0.03 - 0.1 * clamp(-sL.y / 0.35, 0, 1);
          if (sL.y < 0.6 && sL.y > -1.4 && sL.z > zMax) {
            sL.z = zMax; p[j].copy(sL).applyMatrix4(mw);
            q[j].lerp(p[j], 0.3);                              // friction against the body
          }
          if (p[j].y < root.position.y + 0.03) { p[j].y = root.position.y + 0.03; q[j].lerp(p[j], 0.5); }   // drags on the ground
        }
      }
      // write the rope into the ribbon: two vertices per particle, the ribbon twisting as it flaps
      const pa = r.geo.attributes.position, ox = r.mesh.position.x, ww = r.w / 2;
      for (let j = 0; j <= SEG; j++) {
        const s = j / SEG;
        sL.copy(p[j]).applyMatrix4(sInv);
        const a = Math.sin(t * 7 - j * 0.5 + r.ph) * 0.45 * s * (0.3 + gust);
        const cx = Math.cos(a) * ww, cy = Math.sin(a) * ww;
        pa.setXYZ(j * 2, sL.x - ox - cx, sL.y - cy, sL.z);
        pa.setXYZ(j * 2 + 1, sL.x - ox + cx, sL.y + cy, sL.z);
      }
      pa.needsUpdate = true;
      r.geo.computeVertexNormals();
    }
  }

  // ---- robe and sleeves: the legs and the torso as capsules the cloth slides around
  const caps = {
    lThigh: { a: new V(), b: new V(), r: 0.132 }, rThigh: { a: new V(), b: new V(), r: 0.132 },
    lShin: { a: new V(), b: new V(), r: 0.114 }, rShin: { a: new V(), b: new V(), r: 0.114 },
    pelvis: { a: new V(), b: new V(), r: 0.138 }, torso: { a: new V(), b: new V(), r: 0.175 }
  } satisfies Record<string, Capsule>;
  const legCaps = [caps.lThigh, caps.rThigh, caps.lShin, caps.rShin, caps.pelvis], armCaps = [caps.torso, caps.lThigh, caps.rThigh];
  const hoodCaps = [caps.torso];
  function simulateRobe(dt: number) {
    const wp = (n: string, out: THREE.Vector3) => B[n].getWorldPosition(out);
    wp('LeftUpLeg', caps.lThigh.a); wp('LeftLeg', caps.lThigh.b); wp('RightUpLeg', caps.rThigh.a); wp('RightLeg', caps.rThigh.b);
    wp('LeftLeg', caps.lShin.a); wp('LeftFoot', caps.lShin.b); wp('RightLeg', caps.rShin.a); wp('RightFoot', caps.rShin.b);
    caps.pelvis.a.copy(caps.lThigh.a); caps.pelvis.b.copy(caps.rThigh.a);
    wp('Hips', caps.torso.a); wp('Neck', caps.torso.b);
    const moving = clamp(loco.spd / 4, 0, 1), ground = root.position.y + 0.03;
    if (robeG.visible) robe.update(dt, moving, legCaps, ground);
    for (const { cloth, g } of sleeves) if (g.visible) cloth.update(dt, moving, armCaps, ground);
    if (hood.visible) hoodTail.update(dt, moving, hoodCaps, ground);
    if (douli.visible) douliVeil.update(dt, moving, hoodCaps, ground);
  }

  function update(dt: number, s: AvatarInput) {
    const atk = s.attack, p = atk ? clamp(atk.p, 0, 1) : 0, m = s.moving, t = s.time;
    const form = s.weaponForm;
    const showingWeapon = s.showWeapon === true;
    const jin = s.jinBlade && !showingWeapon;
    const grip = form === 'katana' ? undefined : weaponGrips[form];
    if (showingWeapon !== wasShowingWeapon) {
      // Entering or leaving the shop moves the avatar directly between two positions.
      Object.assign(loco, { init: false, lag: 0, spd: 0, acc: 0, turn: 0, lean: 0, bank: 0, step: 0 });
      wasShowingWeapon = showingWeapon;
    }
    // the move's body choreography: spins, leaps and leaning into the blow
    const move = jinMove(s) ?? (atk ? (grip?.attacks ?? ATTACKS)[atk.combo] : undefined);
    katanaAnimation.update(dt, s, move, katana);
    jinAnimation.update(s, katana, offhand);
    const spinning = !!move?.spin;
    const L = locomotion(dt, atk, spinning);
    mixer.update(dt);
    const carryTarget = jin && form === 'dual' && !atk && !s.dash ? L.move : 0;
    daggerCarryWeight = jin && form === 'dual'
      ? THREE.MathUtils.lerp(daggerCarryWeight, carryTarget, ease(atk ? 32 : 14, dt))
      : 0;
    const stance = jin && !s.dash ? L.idleW * (1 - Math.sin(p * Math.PI)) : 0;
    const spin = form === 'katana' ? katanaAnimation.spin : move?.spin ? sampleScalar(move.spin, p) : 0;
    const rise = move?.rise ? sampleScalar(move.rise, p) : 0;
    const lean = form === 'katana' ? katanaAnimation.lean : move?.lean ? sampleScalar(move.lean, p) : 0;
    const jumpY = s.jumpY ?? 0, vy = s.vy ?? 0, land = s.land ?? 0;
    const air = clamp(jumpY / 0.45, 0, 1);
    const climb = clamp(vy / 8, -0.5, 1);
    const squash = land > 0 ? Math.sin(land * Math.PI) : 0;
    body.rotation.set(0, spin - loco.lag, loco.bank);
    body.position.x = (form === 'katana' ? katanaAnimation.shift : 0) + 0.018 * stance;
    body.position.y = rise - 0.08 * squash;
    // keep contact shadow pinned to the ground beneath the jumper
    blob.position.y = 0.03 - jumpY;
    const bs = Math.max(0.45, 1 - (jumpY + rise) * 0.16);
    blob.scale.setScalar(bs);
    (blob.material as THREE.MeshBasicMaterial).opacity = 0.6 * bs;
    root.updateMatrixWorld(true);
    body.getWorldQuaternion(bq);
    if (L.runW > 0) {
      // Square the running shoulders in body space, before adding turns, attacks and weapon IK.
      shoulderLine.setFromMatrixPosition(B.LeftArm.matrixWorld)
        .sub(shoulderTarget.setFromMatrixPosition(B.RightArm.matrixWorld))
        .applyQuaternion(parentFacing.copy(bq).invert()).normalize();
      shoulderTarget.set(side, 0, 0).lerp(shoulderLine, 1 - 0.72 * L.runW);
      B.Neck.getWorldQuaternion(neckFacing);
      rotateBoneTo(B.Spine, shoulderLine, shoulderTarget, body);
      // The mocap already stabilizes the gaze. Preserve it as the chest turns underneath.
      B.Neck.parent!.getWorldQuaternion(parentFacing);
      B.Neck.quaternion.copy(parentFacing.invert().multiply(neckFacing));
    }
    const leftAxis = axis.copy(AX_X).applyQuaternion(bq);             // +x is the samurai's left; +angle leans forward
    const riseTuck = rise > 0 ? clamp(rise / 0.5, 0, 1) : 0;
    const jumpTuck = air * (0.55 + 0.35 * Math.max(0, climb));
    const tuck = Math.max(riseTuck, jumpTuck);
    if (tuck > 0) {   // knees tucked in the air
      rotateBoneWorld(B.RightUpLeg, leftAxis, -0.95 * tuck); rotateBoneWorld(B.RightLeg, leftAxis, 1.45 * tuck);
      rotateBoneWorld(B.LeftUpLeg, leftAxis, -(0.6 + 0.15 * Math.max(0, climb)) * tuck); rotateBoneWorld(B.LeftLeg, leftAxis, 1.2 * tuck);
    } else if (squash > 0) {   // brief knee bend on landing
      rotateBoneWorld(B.RightUpLeg, leftAxis, -0.32 * squash); rotateBoneWorld(B.RightLeg, leftAxis, 0.64 * squash);
      rotateBoneWorld(B.LeftUpLeg, leftAxis, -0.28 * squash); rotateBoneWorld(B.LeftLeg, leftAxis, 0.56 * squash);
    }

    const cutTwist = form === 'katana' ? katanaAnimation.twist : move ? sampleScalar(move.twist, p) : 0;
    const hipsYaw = form === 'katana' ? katanaAnimation.hipsYaw : jin ? cutTwist * 0.23 : 0;
    rotateBoneWorld(B.Hips, UP, hipsYaw);
    const twist = cutTwist - hipsYaw;
    // upper body: attack twist + chest and head leading into the turn
    const lead = clamp(loco.lag * 0.5 + loco.turn * 0.03, -0.35, 0.35);
    rotateBoneWorld(B.Spine, UP, twist * 0.6 + lead * 0.35 - 0.095 * stance);
    rotateBoneWorld(B.Spine1, UP, twist * 0.4 + lead * 0.25);
    const daggerLean = 0.22 * daggerCarryWeight * L.runW;
    rotateBoneWorld(B.Spine, leftAxis, loco.lean + daggerLean + (form === 'katana' ? katanaAnimation.dash * 0.35 : s.dash ? 0.35 : 0) + lean * 0.6 + air * (0.14 + 0.1 * Math.max(0, -climb)) + squash * 0.12);
    rotateBoneWorld(B.Spine1, leftAxis, lean * 0.4);
    look += ((clamp((s.look ?? 0) + lead * 0.8, -0.9, 0.9) - twist * 0.5) - look) * (1 - Math.exp(-dt * 6));
    rotateBoneWorld(B.Neck, UP, look);
    // keep the head steadier than the torso when leaning (eyes stay level)
    rotateBoneWorld(B.Neck, leftAxis, -loco.lean * 0.5 - daggerLean * 0.65);
    // weight in the stride, on top of the mocap: the hips roll over onto the planted leg, the shoulders
    // counter-twist against them, the body settles a little at each footfall and the head stays level
    {
      const w = L.move * (1 - 0.55 * L.runW) * (atk ? 0.3 : 1) * (1 - air), ph = TAU * loco.phase;
      const roll = Math.sin(ph) * 0.035 * w;   // small: the whole leg swings with the hips, the feet must not slide
      const fwd = stepAxis.set(0, 0, 1).applyQuaternion(bq);
      rotateBoneWorld(B.Hips, fwd, roll);
      rotateBoneWorld(B.Spine1, UP, -Math.sin(ph) * 0.08 * w);
      rotateBoneWorld(B.Spine2, fwd, -roll * 0.6);
      rotateBoneWorld(B.Neck, fwd, -roll * 0.5);
      const dualSettle = jin && form === 'dual' && !spinning ? 0.032 * Math.sin(p * Math.PI) : 0;
      body.position.y = rise - 0.08 * squash - 0.022 * w * Math.pow(0.5 + 0.5 * Math.cos(2 * ph), 4) - dualSettle
        + (form === 'katana' ? katanaAnimation.settle : 0);
    }
    root.updateMatrixWorld(true);
    plantKatanaFeet(s);

    const phase = TAU * loco.phase - Math.PI / 2;
    const gait = Math.sin(phase);
    if (jin && (!wasJin || previousForm !== form)) jinRightRotation.copy(katana.quaternion);
    if (jin) jinAnimation.sample(s, phase, L.move, L.runW, false, tPos, tQ, ky);
    else if (grip) sampleGrip(grip, s, gait, tPos, tQ);
    else if (atk) sampleKeys(ATTACKS[atk.combo].keys, p, tPos, tQ);
    else if (showingWeapon) { tPos.copy(SHOW_WEAPON.pos); tQ.copy(SHOW_WEAPON.q); }
    else if (s.dash) { tPos.copy(DASH.pos); tQ.copy(DASH.q); }
    else {
      tPos.lerpVectors(LOW.pos, LOW_RUN.pos, m); tQ.slerpQuaternions(LOW.q, LOW_RUN.q, m);
      tPos.y += Math.sin(t * 1.9) * 0.008 * (1 - L.move);             // breathing at rest
      // sword arm swings with the stride: forward with the left foot, back with the right
      const g = gait, amp = L.move * (0.07 + 0.06 * L.runW);
      tPos.z += g * amp;
      tPos.y += (Math.abs(Math.sin(TAU * loco.phase)) - 0.5) * 0.025 * L.move + g * amp * 0.25;
      swQ.setFromAxisAngle(AX_X, -g * (0.16 + 0.1 * L.runW) * L.move);
      tQ.premultiply(swQ);
    }
    if (!jin) {
      tPos.y *= ky;
      katanaAnimation.blendWeapon(tPos, tQ, s, LOW, ky);
    }
    const k = showingWeapon || ((form === 'katana' || jin) && atk) ? 1 : 1 - Math.exp(-dt * (jin ? 24 : atk ? 32 : 18));
    if (form === 'dual') {
      if (previousForm !== 'dual') rightGrip.copy(jin ? katana.position : tPos);
      katana.position.copy(rightGrip.lerp(tPos, k));
    } else katana.position.lerp(tPos, k);
    if (jin) {
      if (atk) jinRightRotation.rotateTowards(tQ, dt * 32);
      else jinRightRotation.slerp(tQ, k);
      katana.quaternion.copy(jinRightRotation);
    } else katana.quaternion.slerp(tQ, k);
    katana.updateMatrixWorld(true);
    if (form === 'dual') {
      if (jin) jinAnimation.sample(s, phase, L.move, L.runW, true, tPos, tQ, ky);
      else {
        sampleGrip(offhandGrip, s, -gait, tPos, tQ);
        tPos.y *= ky;
      }
      if (previousForm !== 'dual') { leftGrip.copy(tPos); offhand.quaternion.copy(tQ); }
      offhand.position.copy(leftGrip.lerp(tPos, k));
      if (jin) {
        if (!wasJin || previousForm !== form) jinLeftRotation.copy(tQ);
        if (atk) jinLeftRotation.rotateTowards(tQ, dt * 32);
        else jinLeftRotation.slerp(tQ, k);
        offhand.quaternion.copy(jinLeftRotation);
      } else offhand.quaternion.slerp(tQ, k);
      offhand.updateMatrixWorld(true);
    }

    body.getWorldQuaternion(bq);
    const leftWeapon = form === 'dual' ? offhand : katana;
    if (showingWeapon) {
      const [rightZ, leftZ] = previewGripOffsets[form];
      rigFromWorld.copy(rig.holder.matrixWorld).invert();
      showRightHand(katana, rightZ);
      showLeftHand(leftWeapon, leftZ);
    } else if (jin) {
      const dual = form === 'dual';
      const cutWeight = Math.sin(p * Math.PI);
      const correction = 0.94 - L.move * (0.24 - cutWeight * 0.20);
      const squeeze = 0.84 + 0.14 * cutWeight;
      const rollStep = dt * 9;
      const elbowWidth = dual ? 1 - 0.55 * (s.dash ? 1 : L.move) * (1 - cutWeight) : 1;
      jinCarryElbow.copy(jinElbowR).x *= elbowWidth;
      gripWeaponHand(B.RightArm, B.RightForeArm, B.RightHand, katana, dual ? 0 : 0.02,
        rightPalm, jinCarryElbow, rightHandData, correction, true, squeeze, rollStep);
      if (dual) {
        jinCarryElbow.copy(jinElbowL).x *= elbowWidth;
        gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, offhand, 0, leftPalm, jinCarryElbow,
          leftHandData, correction, true, squeeze, rollStep);
        if (daggerCarryWeight > 0.001) {
          carryDagger(B.RightArm, B.RightForeArm, B.RightHand, katana, rightPalm, rightHandData, loco.phase, L.runW, false);
          carryDagger(B.LeftArm, B.LeftForeArm, B.LeftHand, offhand, leftPalm, leftHandData, loco.phase, L.runW, true);
        }
      } else {
        const freeHand = jinFreeHand(s, phase, L.move, L.runW, wristTarget);
        freeHand.y *= ky;
        body.localToWorld(freeHand);
        ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, freeHand, pole.copy(jinElbowL).applyQuaternion(bq), 0.76 - L.move * 0.25);
        const curl = 0.31 + L.move * 0.13 - cutWeight * 0.12;
        for (const { joint, rest, jinClosed } of leftHandData.fingers) joint.quaternion.slerpQuaternions(rest, jinClosed, curl);
      }
      leftW = 0;
    } else if (form === 'dual') {
      gripWeaponHand(B.RightArm, B.RightForeArm, B.RightHand, katana, 0, rightPalm, POLE_R, rightHandData, 1, true);
      gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, offhand, 0, leftPalm, POLE_L, leftHandData, 1, true);
    } else {
      const rightGripZ = form === 'katana' ? (atk ? 0.065 : 0.048) : form === 'rapier' ? 0.02 : 0.04;
      const leftGripZ = leftGripOffset(form, katana.position.z);
      const pinRight = form === 'katana' && !atk;
      gripWeaponHand(B.RightArm, B.RightForeArm, B.RightHand, katana, rightGripZ, rightPalm, POLE_R, rightHandData, 1, pinRight);
      leftW += ((atk || grip ? 1 : 0) - leftW) * (1 - Math.exp(-dt * 18));
      if (grip || leftW > 0.01) {
        gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, leftWeapon, leftGripZ, leftPalm, POLE_L, leftHandData, grip ? 1 : leftW, false);
      }
    }
    previousForm = form;
    wasJin = !!jin;

    simulateScarf(dt, t);
    simulateRobe(dt);
    // hair sways in the wind
    for (const g of kusa) g.rotation.x = -0.2 - Math.abs(Math.sin(t * 9)) * 0.08 * m;
    tabard.rotation.x = -0.3 - (0.12 + 0.18 * L.runW) * L.move * Math.abs(Math.sin(TAU * loco.phase)) + 0.02 * Math.sin(t * 1.7);
  }
  return { root, update, katana, offhand, realistic: true, fitOutfit(fitted, jin) { rig.skinned.geometry = jin ? jinHands : fitted ? outfitBody : travelBody; } };
}

// ------------------------------------------------------------ oni warrior
const oniMats = {
  fang: new THREE.MeshStandardMaterial({ color: 0xf2ecdc, roughness: 0.4 }),
  hair: new THREE.MeshStandardMaterial({ color: 0x0c0b0d, roughness: 1 }),
  club: new THREE.MeshStandardMaterial({ color: 0x2a2a2f, metalness: 0.8, roughness: 0.45 }),
  stud: new THREE.MeshStandardMaterial({ color: 0x8a8a92, metalness: 0.9, roughness: 0.3 }),
  rope: new THREE.MeshStandardMaterial({ color: 0x9a8352, roughness: 1 })
};
const bowMats = { wood: new THREE.MeshStandardMaterial({ color: 0x3a2214, roughness: 0.6 }), string: new THREE.MeshBasicMaterial({ color: 0xd8d0b8 }), steel: new THREE.MeshStandardMaterial({ color: 0xb8bcc8, metalness: 0.9, roughness: 0.25 }) };

export function oniScythe() {
  const g = new THREE.Group(), profile = new THREE.Shape();
  mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.78, 8), bowMats.wood, g, 0, 0.42, 0);
  mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.18, 8), MAT.gold, g, 0, 1.27, 0);
  profile.moveTo(-0.035, 0);
  profile.quadraticCurveTo(0.42, 0.13, 0.70, -0.32);
  profile.quadraticCurveTo(0.39, -0.12, -0.035, -0.12);
  profile.closePath();
  mesh(new THREE.ExtrudeGeometry(profile, { depth: 0.022, bevelEnabled: false, curveSegments: 12 }), MAT.steel, g, 0, 1.38, 0);
  return g;
}

export function oniDrum(lacquer: THREE.Material) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.33, 16), lacquer, g).rotation.x = Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.255, 16), oniMats.fang, g, 0, 0, 0.172);
  mesh(new THREE.TorusGeometry(0.259, 0.021, 6, 16), MAT.gold, g, 0, 0, 0.17);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    mesh(new THREE.SphereGeometry(0.025, 6, 5), MAT.iron, g, Math.cos(a) * 0.233, Math.sin(a) * 0.233, 0.175);
  }
  return g;
}

export function createOniWarrior(gltf: GLTF, look: OniLook): EnemyModel {
  const big = look.big, mMask = oniMask(look.mask), mEye = oniEye(look.eye ?? 0xffd040);
  mMask.userData.asciiSkin = true;   // the carved demon face draws with round letters
  const rig = prepareRig(gltf, look.tint);
  const { root, B, P, side, attach, act, mixer } = rig;
  const head = P('Head'), top = P('HeadTop_End'), hips = P('Hips'), neck = P('Neck');
  const rHand = P('RightHand'), rArm = P('RightArm'), lArm = P('LeftArm');
  const sw = Math.abs(lArm.x - rArm.x) / 2;

  // demon skin on the arms and chest, a tiger-skin loincloth, hakama in the oni's own colour
  const skinC = new THREE.Color(look.mask).multiplyScalar(0.92), legC = new THREE.Color(look.tint).multiplyScalar(1.8);
  paintBody(rig.skinned.material, look.neonTrim !== undefined
    ? { kind: 'oni', skin: 0x0a0d14, hakama: 0x05060a, trim: look.neonTrim, under: 0x0e131e, wrap: 0x06080e }
    : { kind: 'oni', skin: skinC.getHex(), hakama: legC.getHex(), trim: 0xc09a50, under: 0xd99a2b, wrap: 0x2c2422 });
  const { head: mask, chest, belt, backDrums, backCape } = oniCostume(look);
  const headSize = top.y - head.y;
  // the costume head (mask and helmet) is sized to the skull, not to the whole head bone span
  mask.scale.setScalar(headSize / 0.215 * 0.86);
  mask.position.set(head.x, head.y + headSize * 0.4, head.z + 0.01);
  attach('Head', mask);

  if (backDrums) chest.add(backDrums);
  if (backCape) chest.add(backCape);
  chest.scale.set(sw / 0.2, 1, Math.max(0.96, sw / 0.2));
  chest.position.set(neck.x, neck.y - 0.04, neck.z);
  attach('Spine2', chest);
  belt.scale.set(sw / 0.2, 1, sw / 0.2);
  belt.position.set(hips.x, hips.y + 0.03, hips.z);
  attach('Hips', belt);

  // glowing weapon slash aura for major & colossal bosses (flares on windup & strike)
  let weaponGlow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  const makeWeaponGlow = (parent: THREE.Object3D, len: number, y: number, z: number, rotX = 0) => {
    if (!look.big && !look.colossal) return;
    const mat = new THREE.MeshBasicMaterial({
      color: look.eye ?? 0xffb84d, transparent: true, opacity: 0,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(look.colossal ? 0.24 : 0.16, len), mat);
    m.position.set(0, y, z); m.rotation.x = rotX;
    parent.add(m);
    weaponGlow = m;
  };

  if (look.weapon === 'club' || look.weapon === 'bigclub') {
    // kanabo (studded iron club) in the right hand
    const club = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.95, 10), oniMats.club, club, 0, 0.42, 0);
    for (let r = 0; r < 6; r++) for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU + r * 0.4, y = 0.25 + r * 0.11, rad = 0.035 + (y / 0.95) * 0.028;
      const st = mesh(new THREE.ConeGeometry(0.011, 0.03, 5), oniMats.stud, club, Math.cos(a) * rad, y, Math.sin(a) * rad);
      st.lookAt(Math.cos(a) * 2, y, Math.sin(a) * 2); st.rotateX(Math.PI / 2);
    }
    if (look.weapon === 'bigclub') club.scale.set(look.colossal ? 2.1 : 1.7, look.colossal ? 1.65 : 1.35, look.colossal ? 2.1 : 1.7);
    if (look.colossal) {
      for (const y of [0.32, 0.58, 0.82]) {
        const glowBand = mesh(new THREE.TorusGeometry(0.055 + y * 0.025, 0.012, 6, 16), mEye, club, 0, y, 0);
        glowBand.rotation.x = Math.PI / 2;
      }
    }
    makeWeaponGlow(club, 0.88, 0.55, 0);
    club.rotation.x = Math.PI / 2; // points forward from the fist
    club.position.set(rHand.x - side * 0.05, rHand.y - 0.02, rHand.z - 0.12);
    attach('RightHand', club);
  } else if (look.weapon === 'spear') {
    // yari: a long shaft with a steel blade, held forward
    const yari = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.1, 6), bowMats.wood, yari, 0, 0.55, 0);
    mesh(new THREE.ConeGeometry(0.03, 0.28, 4), bowMats.steel, yari, 0, 1.74, 0);
    mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), bowMats.steel, yari, 0, 1.6, 0);
    if (look.colossal) {
      yari.scale.set(1.55, 1.38, 1.55);
      mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16), mEye, yari, 0, 1.58, 0).rotation.x = Math.PI / 2;
      mesh(new THREE.ConeGeometry(0.038, 0.34, 4), mEye, yari, 0, 1.78, 0);
      makeWeaponGlow(yari, 1.1, 1.42, 0);
    }
    yari.rotation.x = Math.PI / 2;
    yari.position.set(rHand.x - side * 0.03, rHand.y, rHand.z);
    attach('RightHand', yari);
  } else if (look.weapon === 'sword') {
    const sword = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.29, 8), oniMats.hair, sword).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 8), look.neonTrim !== undefined ? oniMats.hair : MAT.gold, sword, 0, 0, 0.15).rotation.x = Math.PI / 2;
    mesh(bladeGeometry(), look.neonTrim !== undefined ? oniMats.club : MAT.steel, sword);
    if (big) sword.scale.set(look.colossal ? 2.05 : 1.6, look.colossal ? 2.05 : 1.6, look.colossal ? 2.25 : 1.7);
    if (look.colossal) {
      // glowing cursed fuller & halo guard ring on the colossal odachi
      mesh(new THREE.TorusGeometry(0.092, 0.012, 6, 20), mEye, sword, 0, 0, 0.15).rotation.x = Math.PI / 2;
      mesh(new THREE.BoxGeometry(0.012, 0.016, 0.92), mEye, sword, 0, 0.012, 0.65);
      if (look.neonTrim !== undefined) {
        // twin blazing neon-cyan energy edges & second floating cyber ring
        mesh(new THREE.BoxGeometry(0.028, 0.008, 0.98), mEye, sword, 0, 0.024, 0.68);
        mesh(new THREE.TorusGeometry(0.125, 0.008, 6, 24), mEye, sword, 0, 0, 0.17).rotation.x = Math.PI / 2;
      }
    }
    makeWeaponGlow(sword, 1.05, 0.02, 0.68, Math.PI / 2);
    sword.position.copy(rHand);
    attach('RightHand', sword);
  } else if (look.weapon === 'staff') {
    const staff = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.65, 8), bowMats.wood, staff, 0, 0, 0.22).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.095, 0.015, 6, 16), MAT.gold, staff, 0, 0, 1.08).rotation.y = Math.PI / 2;
    mesh(new THREE.OctahedronGeometry(0.075), mEye, staff, 0, 0, 1.08);
    if (look.colossal) {
      staff.scale.set(1.45, 1.45, 1.45);
      mesh(new THREE.TorusGeometry(0.145, 0.012, 6, 20), mEye, staff, 0, 0, 1.08);
      makeWeaponGlow(staff, 0.95, 0, 1.08, Math.PI / 2);
    }
    staff.position.copy(rHand);
    attach('RightHand', staff);
  } else if (look.weapon === 'scythe') {
    const scythe = oniScythe();
    if (look.colossal) {
      scythe.scale.set(1.5, 1.55, 1.5);
      mesh(new THREE.TorusGeometry(0.11, 0.015, 6, 18), mEye, scythe, 0, 1.32, 0);
      mesh(new THREE.OctahedronGeometry(0.085), mEye, scythe, 0, 1.52, 0);
    }
    makeWeaponGlow(scythe, 0.95, 1.32, 0);
    scythe.position.copy(rHand);
    scythe.rotation.x = Math.PI / 2;
    attach('RightHand', scythe);
  } else if (look.weapon === 'drum') {
    const drum = oniDrum(mMask);
    drum.position.set(hips.x, hips.y + 0.12, hips.z + 0.34);
    attach('Spine', drum);
    const stick = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.027, 0.019, 0.63, 9), bowMats.wood, stick, 0, 0, 0.20).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.065, 8, 6), MAT.gold, stick, 0, 0, 0.52);
    stick.position.copy(rHand);
    attach('RightHand', stick);
  } else {
    // yumi: a tall asymmetric bow in the left hand, and a quiver on the back
    const lHand = P('LeftHand'), yumi = oniYumi();
    yumi.rotation.y = 0.32 * side;
    yumi.position.set(lHand.x - side * 0.014, lHand.y + 0.023, lHand.z + 0.039);
    attach('LeftHand', yumi);
    const quiver = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.55, 8), oniMats.rope, quiver);
    for (let i = 0; i < 5; i++) mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 3), bowMats.string, quiver, Math.cos(i) * 0.03, 0.4, Math.sin(i) * 0.03);
    quiver.rotation.z = 0.5 * side; quiver.position.set(neck.x, neck.y - 0.25, neck.z - 0.15);
    attach('Spine2', quiver);
  }
  if (look.shield) {
    const shield = new THREE.Group(), forearm = P('LeftForeArm');
    const plate = mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.075, 8), mMask, shield);
    plate.rotation.x = Math.PI / 2;
    plate.scale.z = 1.1;
    mesh(new THREE.CircleGeometry(0.29, 8), MAT.iron, shield, 0, 0, 0.04).scale.y = 1.1;
    mesh(new THREE.SphereGeometry(0.085, 12, 8), MAT.gold, shield, 0, 0, 0.046).scale.z = 0.6;
    shield.position.set(forearm.x, forearm.y, forearm.z + 0.16);
    attach('LeftForeArm', shield);
  }

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 28), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; root.add(ring);
  finish(rig);
  ring.castShadow = false;

  const flashMats = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  root.traverse(obj => {
    const part = obj as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!part.isMesh || !('emissive' in part.material) || part.material === MAT.iron || part.material === MAT.hakama) return;
    let material = flashMats.get(part.material);
    if (!material) {
      material = part.material.clone();
      flashMats.set(part.material, material);
    }
    part.material = material;
  });
  mangaFinish(root);
  const pole = new V(), bq = new Q(), tgt = new V(), axisX = new V(), axisY = new V(), axisZ = new V();
  let windW = 0, strikeW = 0, dazeW = 0, lookSm = 0, spinAng = 0, animT = Math.random() * 10;
  let hipDropSm = 0, hipTwistSm = 0, spineLagPitch = 0, spineLagTwist = 0, flinchW = 0, flinchDir = 1;
  let lastStyle: NonNullable<Parameters<EnemyModel['update']>[1]['style']> = 'overhead';
  const baseBodyY = rig.body.position.y;
  const hitFootR = new V(), hitFootL = new V(), hitFootQR = new Q(), hitFootQL = new Q(), hitFootParent = new Q();
  act.Walk && (act.Walk.time = Math.random() * 2);
  act.Run && (act.Run.time = Math.random() * 2);
  mixer.update(0);  // show the idle pose from the first visible frame
  const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
  const smooth = (cur: number, dst: number, rate: number, dt: number) => cur + (dst - cur) * (1 - Math.exp(-dt * rate));
  function update(dt: number, s: Parameters<EnemyModel['update']>[1]) {
    animT += dt;
    const phase = s.phase ?? 1, dazed = !!s.dazed;
    const moveAmt = dazed ? 0 : clamp(s.moving, 0, 1) * (1 - Math.min(0.7, (s.hit?.weight ?? 0) * 0.65));
    // 3-way realistic locomotion blend: Idle -> Walk (menacing stride) -> Run (sprint/charge)
    const walkGate = act.Walk ? clamp(s.speed / 3.4, 0, 1) : 1;
    const runW = moveAmt * clamp((s.speed - 2.3) / 2.2, 0, 1);
    const walkW = act.Walk ? moveAmt * (1 - runW) : 0;
    const idleW = clamp(1 - walkW - runW, 0, 1);
    act.Idle?.setEffectiveWeight(idleW);
    act.Walk?.setEffectiveWeight(walkW);
    act.Run?.setEffectiveWeight(act.Walk ? runW : moveAmt);
    const strideScale = look.colossal ? 5.8 : big ? 4.9 : 4.2;
    if (act.Walk) act.Walk.timeScale = Math.max(0.65, s.speed / (strideScale * 0.68)) * (0.7 + 0.3 * walkGate);
    if (act.Run) act.Run.timeScale = s.speed / strideScale;
    mixer.update(dt);
    rig.body.position.x = 0;
    root.updateMatrixWorld(true);

    const want = dazed ? 0 : (s.state === 'windup' ? 1 : (s.state === 'strike' ? 2 : 0));
    if (s.style) lastStyle = s.style;
    const style = lastStyle;
    const prog = clamp(s.progress ?? 0.5, 0, 1);
    windW = smooth(windW, want === 1 ? 1 : 0, want === 1 ? 9.5 : 15, dt);
    strikeW = smooth(strikeW, want === 2 ? 1 : 0, want === 2 ? 24 : 7.5, dt);
    dazeW = smooth(dazeW, dazed ? 1 : 0, 8, dt);
    flinchW = smooth(flinchW, 0, 14, dt);
    lookSm = smooth(lookSm, clamp(s.look ?? 0, -0.75, 0.75), 7.5, dt);

    // full 360° fluid whirlwind spin on spin strikes
    if (want === 2 && style === 'spin') spinAng = smooth(spinAng, TAU, 13.5, dt);
    else if (spinAng > 0.01 || (want === 1 && style === 'spin')) {
      spinAng = want === 1 && style === 'spin' ? smooth(spinAng, -0.58, 8.5, dt) : smooth(spinAng, 0, 10, dt);
    }

    // Center-of-mass biomechanics: hip sink on anticipation/impact + organic idle weight shift
    const wantHipDrop = dazed
      ? -0.14
      : style === 'charge'
        ? -0.14 * windW - 0.16 * strikeW
        : -0.075 * windW - 0.12 * strikeW;
    hipDropSm = smooth(hipDropSm, wantHipDrop, 12, dt);
    const weightShift = (1 - moveAmt) * (1 - Math.max(windW, strikeW)) * Math.sin(animT * 1.15);
    rig.body.position.y = baseBodyY + hipDropSm;

    root.getWorldQuaternion(bq);
    axisX.set(1, 0, 0).applyQuaternion(bq);
    axisY.set(0, 1, 0).applyQuaternion(bq);
    axisZ.set(0, 0, 1).applyQuaternion(bq);
    const sc = root.scale.x;

    // 1. Living breathing, idle weight shift & physical hit-flinch reaction
    const breathFreq = phase === 3 ? 3.8 : phase === 2 ? 2.9 : 2.05;
    const breathAmp = (look.colossal ? 0.055 : big ? 0.04 : 0.025) * (1 + 0.25 * (phase - 1));
    const breath = Math.sin(animT * breathFreq) * breathAmp;
    const legacyFlinch = s.hit ? 0 : flinchW;
    if (B.Hips && !dazed) {
      rotateBoneWorld(B.Hips, axisZ, weightShift * 0.055);
    }
    if (B.Spine) {
      rotateBoneWorld(B.Spine, axisX, breath * (1 - moveAmt * 0.45) - legacyFlinch * 0.22);
      rotateBoneWorld(B.Spine, axisZ, -weightShift * 0.045 + legacyFlinch * 0.12 * flinchDir);
    }
    if (B.Spine2) rotateBoneWorld(B.Spine2, axisX, -breath * 0.45 - legacyFlinch * 0.12);

    // 2. Staggered / dazed hunched posture
    if (dazeW > 0.01) {
      const sway = Math.sin(animT * 3.4) * 0.14 * dazeW;
      if (B.Spine) { rotateBoneWorld(B.Spine, axisX, 0.48 * dazeW); rotateBoneWorld(B.Spine, axisZ, sway); }
      if (B.Head) rotateBoneWorld(B.Head, axisX, 0.35 * dazeW);
      tgt.set(-side * 0.36, 0.72, 0.34).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
      ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, -0.6, -0.2).applyQuaternion(bq), dazeW * 0.85);
    }

    // 3. Shield & bow handling
    if (look.shield) {
      tgt.set(side * 0.16, 1.13, 0.42).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
      ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -0.5, 0).applyQuaternion(bq), want === 0 ? 0.85 : 0.38);
    }
    let appliedTwist = 0;
    if (look.weapon === 'bow') {
      if (windW > 0.02 || strikeW > 0.02) {
        const w = Math.max(windW, strikeW);
        tgt.set(side * 0.21, 1.48, 0.64).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -0.5, 0).applyQuaternion(bq), w);
        tgt.set(-side * 0.17, 1.49, strikeW > 0.3 ? -0.17 : 0.1).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, 0, -0.5).applyQuaternion(bq), w);
      }
    } else if (!dazed) {
      // 4. Choreographed kinetic-chain combat animations (Hips -> Spine -> Shoulders -> Arms)
      const coil = easeOut(prog);
      const actW = Math.max(windW, strikeW);
      let rx = -side * 0.34, ry = 1.18, rz = 0.22;
      let lx = side * 0.34, ly = 1.16, lz = 0.24, leftIK = 0;
      let wantPitch = 0, wantTwist = 0, wantHipTwist = 0, shoulderLift = 0;

      if (style === 'sweep') {
        const wX = -side * (0.66 + 0.14 * coil), wY = 1.38 + 0.16 * coil, wZ = -0.34 - 0.14 * coil;
        const sX = side * 0.52, sY = 1.1, sZ = 0.76;
        rx = THREE.MathUtils.lerp(wX, sX, strikeW);
        ry = THREE.MathUtils.lerp(wY, sY, strikeW);
        rz = THREE.MathUtils.lerp(wZ, sZ, strikeW);
        wantHipTwist = -side * (0.28 * windW * (0.5 + 0.5 * coil) - 0.42 * strikeW);
        wantTwist = -side * (0.52 * windW * (0.5 + 0.5 * coil) - 0.78 * strikeW);
        wantPitch = -0.14 * windW + 0.28 * strikeW;
        shoulderLift = 0.18 * windW;
        lx = side * (0.40 - 0.22 * strikeW); ly = 1.24; lz = 0.44 - 0.36 * strikeW; leftIK = actW * 0.7;
      } else if (style === 'charge') {
        rx = THREE.MathUtils.lerp(-side * 0.48, -side * 0.08, strikeW);
        ry = THREE.MathUtils.lerp(0.92, 1.26, strikeW);
        rz = THREE.MathUtils.lerp(-0.44, 0.98, strikeW);
        wantPitch = 0.34 * windW + 0.48 * strikeW;
        wantHipTwist = -side * (0.22 * windW - 0.24 * strikeW);
        wantTwist = -side * (0.38 * windW - 0.34 * strikeW);
        lx = side * 0.34; ly = 1.12; lz = 0.54 * windW - 0.24 * strikeW; leftIK = actW * 0.75;
      } else if (style === 'spin') {
        rx = THREE.MathUtils.lerp(-side * 0.60, -side * 0.70, strikeW);
        ry = THREE.MathUtils.lerp(1.32, 1.18, strikeW);
        rz = THREE.MathUtils.lerp(-0.28, 0.60, strikeW);
        wantTwist = spinAng;
        wantPitch = -0.1 * windW + 0.24 * strikeW;
        lx = side * 0.54; ly = 1.22; lz = -0.18; leftIK = actW * 0.65;
      } else if (style === 'cast') {
        rx = THREE.MathUtils.lerp(-side * 0.44, -side * 0.22, strikeW);
        ry = THREE.MathUtils.lerp(2.1 + 0.14 * coil, 1.32, strikeW);
        rz = THREE.MathUtils.lerp(0.08, 0.86, strikeW);
        lx = THREE.MathUtils.lerp(side * 0.46, side * 0.26, strikeW);
        ly = THREE.MathUtils.lerp(1.98 + 0.12 * coil, 1.28, strikeW);
        lz = THREE.MathUtils.lerp(0.14, 0.78, strikeW);
        leftIK = actW * 0.94;
        shoulderLift = 0.26 * windW;
        wantPitch = -0.36 * windW * (0.5 + 0.5 * coil) + 0.28 * strikeW;
      } else {
        const wY = 2.1 + 0.18 * coil, wZ = -0.2 - 0.14 * coil;
        rx = THREE.MathUtils.lerp(-side * 0.24, -side * 0.08, strikeW);
        ry = THREE.MathUtils.lerp(wY, 0.62, strikeW);
        rz = THREE.MathUtils.lerp(wZ, 0.94, strikeW);
        wantPitch = -0.34 * windW * (0.5 + 0.5 * coil) + 0.50 * strikeW;
        wantHipTwist = -side * (0.14 * windW - 0.16 * strikeW);
        wantTwist = -side * (0.24 * windW - 0.24 * strikeW);
        shoulderLift = 0.28 * windW;
        lx = side * 0.28; ly = THREE.MathUtils.lerp(1.66, 1.02, strikeW); lz = THREE.MathUtils.lerp(0.30, -0.20, strikeW);
        leftIK = actW * 0.6;
      }

      // Overlapping kinetic lag: hips lead, spine follows with natural momentum
      hipTwistSm = smooth(hipTwistSm, wantHipTwist, 16, dt);
      spineLagPitch = smooth(spineLagPitch, wantPitch, 13, dt);
      spineLagTwist = smooth(spineLagTwist, wantTwist, style === 'spin' ? 24 : 12.5, dt);
      appliedTwist = hipTwistSm + spineLagTwist;

      if (B.Hips && Math.abs(hipTwistSm) > 0.001) rotateBoneWorld(B.Hips, axisY, hipTwistSm);
      if (B.Spine) {
        if (Math.abs(spineLagPitch) > 0.001) rotateBoneWorld(B.Spine, axisX, spineLagPitch * 0.65);
        if (Math.abs(spineLagTwist) > 0.001) rotateBoneWorld(B.Spine, axisY, spineLagTwist * 0.58);
      }
      if (B.Spine2) {
        if (Math.abs(spineLagPitch) > 0.001) rotateBoneWorld(B.Spine2, axisX, spineLagPitch * 0.35);
        if (Math.abs(spineLagTwist) > 0.001) rotateBoneWorld(B.Spine2, axisY, spineLagTwist * 0.42);
      }
      if (B.RightShoulder && shoulderLift > 0.005) rotateBoneWorld(B.RightShoulder, axisZ, side * shoulderLift);

      if (actW > 0.015) {
        tgt.set(rx, ry, rz).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, strikeW > 0.4 ? -0.45 : 0.1, -0.5).applyQuaternion(bq), actW);
        if (!look.shield && leftIK > 0.02) {
          tgt.set(lx, ly, lz).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
          ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -0.35, -0.35).applyQuaternion(bq), leftIK);
        }
      } else if (big || look.colossal) {
        // Living menacing samurai combat guard while idling or stalking (replaces generic idle pose)
        const guardW = 0.72 * (1 - runW * 0.45);
        const bob = Math.sin(animT * breathFreq) * 0.035;
        tgt.set(-side * 0.38, 1.06 + bob, 0.34).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, -0.45, -0.35).applyQuaternion(bq), guardW);
        if (!look.shield) {
          tgt.set(side * 0.32, 1.14 - bob * 0.7, 0.38).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
          ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -0.45, -0.25).applyQuaternion(bq), guardW * 0.62);
        }
      }
    }

    // Head gaze counter-stabilization: demon mask stays locked onto the player even during torso twists
    if (B.Head && !dazed) {
      const counterYaw = style === 'spin' && strikeW > 0.15 ? 0 : -appliedTwist * 0.52;
      const headYaw = clamp(lookSm * 0.72 + counterYaw, -0.95, 0.95);
      if (Math.abs(headYaw) > 0.005) rotateBoneWorld(B.Head, axisY, headYaw);
      if (legacyFlinch > 0.01) rotateBoneWorld(B.Head, axisX, -legacyFlinch * 0.28);
    }

    if (s.hit) {
      const hit = s.hit;
      // Keep the feet from the underlying gait while the hips absorb the hit.
      root.updateMatrixWorld(true);
      B.RightFoot.getWorldPosition(hitFootR); B.LeftFoot.getWorldPosition(hitFootL);
      B.RightFoot.getWorldQuaternion(hitFootQR); B.LeftFoot.getWorldQuaternion(hitFootQL);
      rig.body.position.x = hit.x * hit.weight * 0.035;
      rig.body.position.y -= hit.balance * 0.04;
      rotateBoneWorld(B.Hips, axisZ, -hit.x * hit.balance * 0.06);
      rotateBoneWorld(B.Spine, axisX, hit.z * hit.weight * 0.34);
      rotateBoneWorld(B.Spine, axisZ, -hit.x * hit.weight * 0.30);
      rotateBoneWorld(B.Spine2, axisX, hit.z * hit.weight * 0.16);
      rotateBoneWorld(B.Spine2, axisY, hit.x * hit.weight * 0.14);
      rotateBoneWorld(B.Neck, axisX, -hit.z * hit.weight * 0.12);
      rotateBoneWorld(B.RightArm, axisZ, -hit.weight * 0.10);
      rotateBoneWorld(B.LeftArm, axisZ, hit.weight * 0.10);
      ik2(B.RightUpLeg, B.RightLeg, B.RightFoot, hitFootR, pole.copy(axisZ), 1);
      ik2(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, hitFootL, pole.copy(axisZ), 1);
      B.RightFoot.parent!.getWorldQuaternion(hitFootParent).invert();
      B.RightFoot.quaternion.copy(hitFootParent.multiply(hitFootQR));
      B.LeftFoot.parent!.getWorldQuaternion(hitFootParent).invert();
      B.LeftFoot.quaternion.copy(hitFootParent.multiply(hitFootQL));
    }

    // 5. Living secondary motion on colossal regalia (floating storm-drums & warlord cape)
    if (backDrums) {
      const pulse = 1 + (0.025 + 0.03 * (phase - 1) + 0.05 * windW) * Math.sin(animT * (2.6 + phase));
      backDrums.position.y = Math.sin(animT * 2.2) * 0.03;
      backDrums.rotation.z = Math.sin(animT * 1.4) * 0.045 + (want === 2 ? 0.09 * Math.sin(animT * 18) : 0);
      backDrums.scale.setScalar(pulse);
    }
    if (backCape) {
      const billow = 0.08 + moveAmt * 0.36 + strikeW * 0.32 + Math.sin(animT * (3.2 + moveAmt * 5.5)) * (0.06 + moveAmt * 0.09);
      backCape.rotation.x = billow;
      backCape.rotation.z = Math.sin(animT * 2.3) * 0.055 - appliedTwist * 0.18;
    }

    // 6. Boss glowing weapon trail / charge flare
    if (weaponGlow) {
      const basePhaseGlow = look.colossal && phase >= 2 ? 0.16 * (phase - 1) : 0;
      const targetOp = dazed ? 0 : Math.max(basePhaseGlow, windW * 0.45 + strikeW * 0.92);
      weaponGlow.material.opacity = targetOp;
      weaponGlow.scale.set(1 + strikeW * 2.1, 1 + strikeW * 0.4, 1);
    }
  }
  function setFlash(f: number) {
    if (f > 0.75 && flinchW < 0.25) { flinchW = 1; flinchDir = -flinchDir; }
    for (const m of flashMats.values()) m.emissive.setScalar(f * 0.9);
  }
  return { root, update, setFlash, ring };
}
