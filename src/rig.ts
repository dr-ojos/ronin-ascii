import { sweepMove } from './class-sweep-motion';
import { actorResources } from './run-resources';
import { registerCostume } from './crowd';
// Realistic characters: a motion-captured human skeleton (Idle / Walk / Run) wearing
// procedural samurai armour bolted onto its bones, with two-handed katana IK on top of the mocap.
import { warningDisc } from './ground-warning';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  softBlobTex, MAT, laceMat, curvedPanel, openCyl, bladeGeometry, hornGeometry, mesh, grp,
  DASH, ATTACKS, SHOW_WEAPON, sampleScalar, smooth, clamp
} from './samurai';
import { xiaMove } from './xia-combat';
import { key, orbMove, plungeMove, leftGripOffset, offhandGrip, previewGripOffsets, previewPalmAxis, fistMount, orientFist, showGauntlets, type FistMount, sampleGrip, sampleKeys, weaponGrips } from './weapon-poses';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Avatar, AvatarInput, EnemyModel, WeaponForm } from './types';
import { bossKit, oniCostume, oniEye, oniMask, oniYumi, titanPlated, type OniLook } from './oni-costume';
import { fitLordMask } from './lord-fit';
import { titanSkin } from './hero-skin';
import { bossPalette } from './boss-art';
import { BladeTrail, wakeHalos } from './boss-fx';
import { paintBody, mangaFinish, monTex, waveTex } from './manga-art';
import { realHead, realMenpoGeometry, SCAN } from './real-head';
import { jinClothes, type TailoredOutfit } from './jin-outfit';
import { handFrame, transferTwist } from './hand-frame';
import { armoredGrip, ARMORED_HAND_SCALE, GLOVE_HAND_SCALE } from './armored-grip';
import { headAsset } from './assets';
import { heraldry } from './heraldry';
import { textile, cuirass, skirtFit } from './vesture';
import { fittedBody } from './fitted-body';
import { HangingCloth, type Capsule } from './cloth';
import { CLS, tagMat } from './materials';
import { KatanaAnimation } from './katana-animation';
import { footHeight, recoilGrip } from './body-motion';
import { JumpAnimation } from './jump-animation';
import { retargetClips } from './ual-retarget';
import { JinAnimation, jinFreeHand, jinMove } from './jin-animation';
import { WeaponFlame } from './weapon-flame';
import { rewear, weather } from './weathering';
import { shapeBossPose } from './boss-motion';
import { copyOniPose, emptyPose, mixOniPose, sampleOniAttack } from './oni-motion';
import { drawEmblem } from './emblem';

export type { OniLook } from './oni-costume';

const V = THREE.Vector3, Q = THREE.Quaternion, TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const UP = new V(0, 1, 0);
/** where Jin's rear hand closes on the hilt for two-handed cuts (blade space, metres) */
const JIN_LEFT_GRIP_Z = -0.10;

// ------------------------------------------------------------ bone helpers
const _q1 = new Q(), _q2 = new Q(), _qd = new Q(), _parentFromSpace = new THREE.Matrix4();
// getWorldQuaternion already updates the complete ancestor chain. Decompose
// the parent directly, preserving Three's handling of non-uniform scale.
const bonePos = new V(), boneScale = new V();
function parentInverse(bone: THREE.Object3D) {
  bone.parent!.matrixWorld.decompose(bonePos, _q2, boneScale);
  _q2.invert();
}
function rotateBoneTo(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, space?: THREE.Object3D, current = false) {
  if (space) {
    _parentFromSpace.copy(bone.parent!.matrixWorld).invert().multiply(space.matrixWorld);
    _qd.setFromUnitVectors(from.transformDirection(_parentFromSpace), to.transformDirection(_parentFromSpace));
    bone.quaternion.premultiply(_qd);
  } else {
    _qd.setFromUnitVectors(from.normalize(), to.normalize());
    if (current) bone.matrixWorld.decompose(bonePos, _q1, boneScale);
    else bone.getWorldQuaternion(_q1);
    _q1.premultiply(_qd);
    parentInverse(bone);
    bone.quaternion.copy(_q2.multiply(_q1));
  }
  if (space) bone.updateMatrixWorld(true);
  else bone.updateWorldMatrix(false, false);
}
function rotateBoneWorld(bone: THREE.Object3D, axis: THREE.Vector3, ang: number) {
  if (!ang) return;
  _qd.setFromAxisAngle(axis, ang);
  bone.getWorldQuaternion(_q1).premultiply(_qd);
  parentInverse(bone);
  bone.quaternion.copy(_q2.multiply(_q1));
  // getWorldQuaternion refreshed the ancestor chain. A torso twist may
  // touch many joints in sequence. The pose pass will propagate to the
  // whole skeleton and attached equipment after these rotations.
  bone.updateWorldMatrix(false, false);
}
// IK is synchronous. Reuse temporaries across arms, legs and actors.
const ikSpace = new THREE.Matrix4(), aIK = new V(), bIK = new V(), cIK = new V();
const directionIK = new V(), bendIK = new V(), priorIK = new V(), currentIK = new V(), goalIK = new V();
function ikPoints(end: THREE.Object3D, lo: THREE.Object3D, space?: THREE.Matrix4) {
  // Refreshing the end effector includes both parent joints.
  end.updateWorldMatrix(true, false);
  bIK.setFromMatrixPosition(lo.matrixWorld);
  cIK.setFromMatrixPosition(end.matrixWorld);
  if (space) { bIK.applyMatrix4(space); cIK.applyMatrix4(space); }
}
// Analytic two-bone IK. The shop solves in rig space, where rotating a bone preserves its length.
function ik2(up: THREE.Object3D, lo: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3, weight = 1, space?: THREE.Object3D) {
  const spaceFromWorld = space && ikSpace.copy(space.matrixWorld).invert();
  ikPoints(end, lo, spaceFromWorld);
  const a = aIK.setFromMatrixPosition(up.matrixWorld), b = bIK, c = cIK;
  if (spaceFromWorld) a.applyMatrix4(spaceFromWorld);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const toT = directionIK.copy(target).sub(a);
  const d = clamp(toT.length(), 0.05, l1 + l2 - 0.002), dir = toT.normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const cur = currentIK.copy(b).sub(a).normalize();
  const axis = bendIK.crossVectors(dir, pole);
  // A folded arm can point straight along the pole, where the bending plane is undefined and the
  // elbow flipped from side to side between frames; there, keep the plane the elbow already bends in.
  const trust = THREE.MathUtils.smoothstep(axis.length(), 0.2, 0.45);
  const keep = priorIK.crossVectors(dir, cur);
  if (trust < 1 && keep.lengthSq() > 1e-8) {
    axis.normalize().multiplyScalar(trust).addScaledVector(keep.normalize(), 1 - trust);
    if (axis.lengthSq() < 1e-8) axis.copy(keep);
  }
  axis.normalize();
  const u = goalIK.copy(dir).applyAxisAngle(axis, Math.acos(cosA));
  rotateBoneTo(up, cur, priorIK.copy(cur).lerp(u, weight), space, true);
  // ikPoints has already updated all ancestors. Moving the upper joint
  // changes only the lower joint and end effector in a direct chain.
  if (!space && lo.parent === up && end.parent === lo) {
    lo.updateWorldMatrix(false, false);
    end.updateWorldMatrix(false, false);
    bIK.setFromMatrixPosition(lo.matrixWorld);
    cIK.setFromMatrixPosition(end.matrixWorld);
  } else ikPoints(end, lo, spaceFromWorld);
  const reach = goalIK.copy(a).addScaledVector(dir, d);
  const curF = currentIK.copy(c).sub(b).normalize();
  rotateBoneTo(lo, curF, priorIK.copy(curF).lerp(reach.sub(b).normalize(), weight), space, true);
}
function boneMap(model: THREE.Object3D) {
  const b: Record<string, THREE.Object3D> = {};
  model.traverse(o => { if (/^mixamorig/.test(o.name)) b[o.name.replace(/^mixamorig:?/, '')] = o; });
  return b;
}

/** The captured guard, per weapon: `mix` is how much of it replaces the upright idle (the rest keeps
 *  the fighter tall), `square` how far the shoulders turn back to face ahead (the capture stands
 *  side-on, left shoulder leading, which suits a spear, staff or foil held at the right hip). */
export const GUARD: Record<WeaponForm, { mix: number; square: number }> = {
  katana: { mix: 0.7, square: 0.85 },
  staff: { mix: 0.65, square: 0.45 },
  spear: { mix: 0.65, square: 0.45 },
  rapier: { mix: 0.6, square: 0.35 },
  broad: { mix: 0.65, square: 0.75 },
  odachi: { mix: 0.55, square: 0.8 },
  cleaver: { mix: 0.5, square: 0.8 },
  dual: { mix: 0.6, square: 0.65 }
};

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
const RONIN = { red: 0xe4573d, black: '#0d0c0f', teal: 0x2b7f8c, tan: 0xd9a35a };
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

export function createRealSamurai(gltf: GLTF, tailoredOutfit?: TailoredOutfit): Avatar {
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
  const scales = heraldry('ronin','scale');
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

  if (tailoredOutfit) root.add(jinClothes(B, tailoredOutfit));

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
  const knob = mesh(new THREE.ConeGeometry(0.032, 0.034, 8), new THREE.MeshStandardMaterial({ color: 0x6c4124, roughness: 0.6 }), kasa, 0, 0.074, 0);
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
  // Keep a complete head on standalone rigs (e.g. spectral clones). The player's
  // class portraits replace it after avatar.ts has cloned the base materials.
  if (headAsset) {
    const { group: mount } = realHead({ hair: 0x141318, topknot: true });
    const k = 0.189 / (SCAN.crown - SCAN.chin);
    mount.scale.setScalar(k);
    mount.position.set(0, 0.083 - SCAN.crown * k, 0.004);
    mount.name = 'portrait-mount';
    mount.userData.part = 'head-default';
    hg.add(mount);
    const mask = mesh(realMenpoGeometry(), skin, mount);
    mask.userData.part = 'mask';

  } else mesh(new THREE.SphereGeometry(0.09, 20, 14), skin, hg, 0, -0.01, 0).userData.part = 'head-default';
  // the sōhei's katō: a white cloth wound round the whole head, a slit left open for the eyes, a cowl over
  // the neck and a long tail of simulated cloth (cloth.ts) falling down the back. Hidden unless you play the
  // monk (outfit.ts); its colour is the "scarf" of the look (look.ts calls it the hood). Its neon brow ring
  // is lit with the accents below.
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.96, side: THREE.DoubleSide });
  hoodMat.userData.role = 'scarf';
  // fitted on the scanned head (in this group's space it spans x -0.076..0.069, y -0.138 (neck)..0.083 (crown),
  // z -0.076..0.108 (nose tip)): the cloth sits a few millimetres off it, so the head keeps its size
  const hood = grp(hg, -0.0035, -0.005, 0.016);
  textile(hoodMat,'sohei');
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

  // ---- the hwarang's gat: a black horsehair hat, a tall crown over the topknot and a wide flat brim, tied
  // under the chin with a long string of beads (the look's "scarf")
  const GAT_BRIM = 0.06, GAT_R = 0.235;
  const gat = grp(hg, 0, 0, -0.004);
  gat.userData.part = 'gat';
  gat.visible = false;
  {
    const hair = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.45, transparent: true, opacity: 0.84, side: THREE.DoubleSide });
    hair.map=heraldry('hwarang','damask');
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
  const breast=cuirass('ronin');
  breast.userData.engraved=true;
  mesh(new THREE.LatheGeometry(doPts,40),breast,chest).scale.z=.74;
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

  textile(scarfMat,'ronin');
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
    const p = curvedPanel(0.134, 0.34, 0.9, lacq(scales, 0.5, 1)); p.position.y = -0.17; g.add(p);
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
    const geo = new THREE.PlaneGeometry(0.22, 0.5, 8, 12); geo.translate(0, -0.25, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -0.04 * Math.pow(Math.abs(pos.getX(i)) / 0.11, 2));
    geo.computeVertexNormals();
    const sash = new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
    textile(sash,'ronin',true);
    mesh(geo,sash,tabard);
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
  const ROBE_COLS = 30, ROBE_ROWS = 11, robeLen = hips.y + 0.03 - 0.11;
  robeMat.userData.illustrated=true;
  const robe = new HangingCloth({
    cols: ROBE_COLS, rows: ROBE_ROWS, closed: true, material: robeMat,
    rest: (i, j, out) => {
      // Generous clearance over the thighs and shin guards so running/combat strides never poke through the robe
      const a = (i / ROBE_COLS) * TAU, k = j / ROBE_ROWS, flare = 1 + 1.18 * THREE.MathUtils.smoothstep(k, 0.15, 1);
      return out.set(Math.sin(a) * 0.186 * cs * flare, -robeLen * k, Math.cos(a) * 0.170 * cs * flare);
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
    textile(mat,'ronin');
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
  // the hwarang wears the pink of plum blossom
  const neonTint = (core: number, soft: number) => [new THREE.MeshBasicMaterial({ color: core }),
    tagMat(new THREE.MeshBasicMaterial({ color: soft, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx)] as const;
  const BLOSSOM = neonTint(0xffeef5, 0xff6aa8);
  const glowRing = (parent: THREE.Object3D, r: number, y: number, sy = 1, tint?: readonly [THREE.Material, THREE.Material]) => {
    const core = mesh(new THREE.TorusGeometry(r, 0.0027, 6, 64), tint ? tint[0] : neon, parent, 0, y, 0);
    const soft = mesh(new THREE.TorusGeometry(r, 0.008, 6, 64), tint ? tint[1] : halo, parent, 0, y, 0);
    for (const o of [core, soft]) { o.rotation.x = Math.PI / 2; o.scale.y = sy; }
    halos.push(soft);
    return [core, soft];
  };
  for (const o of glowRing(kasa, 0.238, -0.066)) o.userData.part = 'hat';
  glowRing(waist, 0.214, 0.005, 0.78);
  // a ring of light round the hood's brow, just above the eye slit
  glowRing(hood, HOOD.x * Math.sin(hoodTh(slitTop + 0.011)) * 1.04, slitTop + 0.011, HOOD.z / HOOD.x, [neonWarm, haloWarm]);
  glowRing(gat, GAT_R, GAT_BRIM + 0.002, 1, BLOSSOM);
  {
    const draw = (blur: number) => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d')!;
      x.filter = blur ? `blur(${blur}px)` : 'none';
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      drawEmblem(x, 64, 64, 44);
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
    const panel = curvedPanel(0.202, Math.min(0.26, len * 0.88), 1.9, lacq(scales, 1, 1.3)); panel.rotation.set(-Math.PI / 2, 0, Math.PI / 2); g.add(panel);
    mesh(new THREE.BoxGeometry(0.023, 0.027, 0.204), black, g, -s * len * 0.4, 0.01, 0);
    g.position.set(a.x + s * len * 0.36, a.y + 0.061, a.z);
    attach(nm, g);
    const h = isLeft ? lHand : rHand, fl = f.distanceTo(h);
    const k = new THREE.Group();
    k.userData.equipmentLayer = 'wrapping';
    const sleeve = mesh(new THREE.CylinderGeometry(0.052, 0.046, fl * 0.85, 12, 1, true), lacq(scales, 1.5, 1), k); sleeve.rotation.z = Math.PI / 2;
    k.position.set((f.x + h.x) / 2, f.y, f.z);
    attach(isLeft ? 'LeftForeArm' : 'RightForeArm', k);
    const glove = new THREE.Group(); glove.userData.equipmentLayer = 'wrapping';
    mesh(new THREE.SphereGeometry(.046,12,8),black,glove,s*.045,.024,0).scale.y=.35;
    glove.position.copy(h); attach(isLeft ? 'LeftHand' : 'RightHand', glove);
  }

  // Rawhide ankle guards above the articulated boots.
  const ankle = new THREE.MeshStandardMaterial({map:heraldry('ronin','scale'),roughness:.74,side:THREE.DoubleSide});
  ankle.userData.illustrated=true;
  for (const pre of ['Left', 'Right']) {
    const ft = P(pre + 'Foot');
    const fw = new THREE.Group();
    fw.userData.equipmentLayer = 'footwrap';
    mesh(new THREE.CylinderGeometry(.074,.068,.128,16,1,true),ankle,fw,0,.038,0);
    for(const y of [-.02,.093]) mesh(new THREE.TorusGeometry(y>0?.074:.068,.004,5,16),gold,fw,0,y,0).rotation.x=Math.PI/2;
    fw.position.copy(ft); attach(pre + 'Foot', fw);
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
  // chūdan-no-kamae: both fists a forearm in front of the navel, the blade rising ~30° towards
  // the opponent's throat, edge down. On the run the guard sinks and flattens (~17°).
  // The armoured torso is deep: the fists sit well clear of it, elbows slightly bent.
  const showShort = key([-.08,1.095,.32], [.78,.62,.09], [.62,-.78,.17]);
  const elfReady = key([-0.32, .96, .21], [-.56, .24, .79], [0,-1,0]);
  // Present the engraved face to the portrait lens without changing the combat guard.
  const roadReady = key([-.04,1.035,.4], [.74,.47,.47], [.5,-.82,.06]);
  const jadeReady = key([-.095,.99,.37], [.85,.32,.41], [.35,-.92,.06]);
  const flowerReady = key([.015,1.035,.4], [.58,.68,.44], [.72,-.62,.08]);
  const pilgrimReady = key([-.245,.96,.24], [.72,.61,.32], [.63,-.72,.08]);
  const knightReady = key([0.03, 1.09, 0.38], [0.65, 0.51, 0.62], [0,-1,0]);
  const hunterReady = key([-.31, .94, .17], [-.65, .09, .75], [0,-1,0]);
  const LOW = tailoredOutfit?.armorFit ? key([.023, .956, .327], [.54, -.84, .14], [-.84, -.54, .02]) : key([-0.05, 1.09, 0.42], [0.05, 0.5, 0.86], [0, -1, 0]);
  const LOW_RUN = tailoredOutfit?.armorFit ? key([-.115, 1.04, .39], [.76, .18, .64], [0,-1,0]) : key([-0.09, 1.05, 0.38], [0.02, 0.3, 0.95], [0, -1, 0]);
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
  function handGripData(prefix: 'Left' | 'Right', hero = false) {
    const wrist = B[prefix + 'Hand'];
    // Mirror-safe anatomical palm grip point: slightly ahead of HandMiddle1/Ring1 shifted inward toward the thumb pad
    const knuckle = P(prefix + 'HandMiddle1').lerp(P(prefix + 'HandRing1'), 0.35);
    const thumbPad = P(prefix + 'HandThumb2');
    const palmWorld = knuckle.clone().lerp(thumbPad, 0.28);
    const armored = hero ? armoredGrip(B, prefix, 'glove') : tailoredOutfit?.armorFit ? armoredGrip(B, prefix) : undefined;
    const palmCenter = armored?.palmCenter ?? wrist.worldToLocal(palmWorld);
    const flex = new V(0, 0, 1), oppose = new V(0, prefix === 'Left' ? 1 : -1, 0);
    const fingers = ['Index', 'Middle', 'Ring', 'Pinky'].flatMap((digit, digitIndex) =>
      [1.05, 1.15, 0.72].map((angle, i) => {
        const name = prefix + 'Hand' + digit;
        const joint = B[name + (i + 1)];
        const rest = joint.quaternion.clone();
        const closed = rest.clone().multiply(new Q().setFromAxisAngle(flex, angle));
        const jinClosed = rest.clone().multiply(new Q().setFromAxisAngle(flex, angle * [0.77, 0.93, 1, 1.07][digitIndex]));
        const fitted = armored?.closed.get(joint);
        if (fitted) { closed.copy(fitted); jinClosed.copy(fitted); }
        return { joint, rest, closed, jinClosed };
      })
    );
    for (const [i, angle] of [0.72, 0.38, 0].entries()) {
      const joint = B[prefix + 'HandThumb' + (i + 1)];
      const rest = joint.quaternion.clone();
      const fitted = armored?.closed.get(joint);
      if (i === 2 && !fitted) continue;
      fingers.push({
        joint, rest,
        closed: fitted ?? rest.clone().multiply(new Q().setFromAxisAngle(oppose, angle)),
        jinClosed: fitted ?? rest.clone().multiply(new Q().setFromAxisAngle(oppose, i === 0 ? 0.54 : 0.49))
      });
    }
    // `onHilt`: the fist relative to the handle it held last frame (gripWeaponHand eases it)
    return { palmCenter, fingers, roll: 0, onHilt: new Q(), heldAt: -9 };
  }
  const standardR = handGripData('Right'), standardL = handGripData('Left');
  const heroR = handGripData('Right', true), heroL = handGripData('Left', true);
  let rightHandData = standardR, leftHandData = standardL;
  const relaxedLeft = B.LeftHand.quaternion.clone();

  function previewHand(prefix: 'Left' | 'Right', neutral: THREE.Quaternion, elbow: THREE.Vector3) {
    const upper = B[prefix + 'Arm'], forearm = B[prefix + 'ForeArm'], wrist = B[prefix + 'Hand'];
    return (weapon: THREE.Object3D, offset: number) => {
      const { palmCenter, fingers } = prefix === 'Left' ? leftHandData : rightHandData;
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
  // In the fitted gloves the forearm drives the fist. Solve in holder space:
  // the character's nonuniform scale would otherwise shear a rotated wrist.
  const solveFrame = handFrame();
  const upperDir = new V(), foreDir = new V(), shoulder = new V(), elbow = new V();
  const gripGoal = new V(), targetAxis = new V(), twist = new Q(), delta = new Q();
  function glovedHand(prefix: 'Right' | 'Left', neutral: THREE.Quaternion, data: ReturnType<typeof handGripData>) {
    const upper = B[prefix+'Arm'], fore = B[prefix+'ForeArm'], wrist = B[prefix+'Hand'];
    const rest = wrist.quaternion.clone(), axis = wrist.position.clone().normalize();
    return (prop: THREE.Object3D, offset: number, guide: THREE.Vector3, mount?: FistMount) => {
      rigFromWorld.copy(rig.holder.matrixWorld).invert();
      gripGoal.set(0,0,offset).applyMatrix4(prop.matrixWorld).applyMatrix4(rigFromWorld);
      targetAxis.set(0,0,1).transformDirection(prop.matrixWorld).transformDirection(rigFromWorld);
      // A wrist-mounted weapon follows the neutral fist, independent of blade roll.
      if (mount) targetAxis.set(0,0,0);
      pole.copy(guide).transformDirection(body.matrixWorld).transformDirection(rigFromWorld);
      pole.multiplyScalar(.76).addScaledVector(targetAxis,-.56).normalize();
      shoulder.setFromMatrixPosition(upper.matrixWorld).applyMatrix4(rigFromWorld);
      gripScale.setFromMatrixScale(rigFromBone.multiplyMatrices(rigFromWorld,wrist.matrixWorld));
      wristTarget.copy(gripGoal).lerp(shoulder,.12);
      for (let i=0;i<3;i++) {
        ik2(upper,fore,wrist,wristTarget,pole,1,rig.holder);
        elbow.setFromMatrixPosition(fore.matrixWorld).applyMatrix4(rigFromWorld);
        upperDir.subVectors(elbow,shoulder).normalize();
        foreDir.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(rigFromWorld).sub(elbow).normalize();
        const frame = solveFrame(upperDir,foreDir,targetAxis,pole);
        gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(frame.palm,frame.across,frame.normal)).multiply(neutral);
        wristTarget.copy(gripGoal).sub(hand.copy(data.palmCenter).multiply(gripScale).applyQuaternion(gripWorld));
        crossAxis.copy(frame.across);
      }
      gripParent.setFromRotationMatrix(gripMatrix.extractRotation(rigFromBone.multiplyMatrices(rigFromWorld,fore.matrixWorld)));
      wrist.quaternion.copy(gripParent.invert().multiply(gripWorld));
      transferTwist(wrist.quaternion,rest,axis,twist);
      fore.quaternion.multiply(twist);
      for (const {joint,closed} of data.fingers) joint.quaternion.copy(closed);
      fore.updateMatrixWorld(true);
      // Move the entire socket so the trails follow the fitted blades.
      rigFromBone.copy(body.matrixWorld).invert().multiply(rig.holder.matrixWorld);
      crossAxis.transformDirection(rigFromBone);
      if (mount) {
        orientFist(prop.quaternion, mount, foreDir.transformDirection(rigFromBone), crossAxis);
      } else {
        targetAxis.transformDirection(rigFromBone);
        prop.quaternion.premultiply(delta.setFromUnitVectors(targetAxis,crossAxis));
      }
      prop.position.copy(body.worldToLocal(wrist.localToWorld(hand.copy(data.palmCenter)))).addScaledVector(crossAxis,-offset);
      prop.updateMatrixWorld(true);
    };
  }
  const fitRight = glovedHand('Right',rightPalm,heroR), fitLeft = glovedHand('Left',leftPalm,heroL);
  // Both palms must reach the same rigid hilt. Solve the translation once in
  // holder space, then pose the arms without moving the sword a second time.
  function xiaHand(prefix: 'Left' | 'Right', neutral: THREE.Quaternion, guide: THREE.Vector3, data: typeof heroR) {
    const upper = B[prefix+'Arm'], fore = B[prefix+'ForeArm'], wrist = B[prefix+'Hand'];
    return { upper, fore, wrist, neutral, guide, data, rest: wrist.quaternion.clone(),
      axis: wrist.position.clone().normalize(), start: new V(), target: new V(), bend: new V(),
      roll: new V(), rotation: new Q(), reach: 0, frame: -1 };
  }
  const xiaRight = xiaHand('Right',rightPalm,POLE_R,heroR), xiaLeft = xiaHand('Left',leftPalm,POLE_L,heroL);
  const bothHands = [xiaRight,xiaLeft], mainHand = [xiaRight], secondHand = [xiaLeft];
  const hiltShift = new V(), residual = new V();
  function fitXiaBlade(prop: THREE.Object3D, hands: typeof bothHands, front = 0, rear = 0) {
    rigFromWorld.copy(rig.holder.matrixWorld).invert();
    crossAxis.set(0,0,1).transformDirection(prop.matrixWorld).transformDirection(rigFromWorld);
    for (const h of hands) {
      h.start.setFromMatrixPosition(h.upper.matrixWorld).applyMatrix4(rigFromWorld);
      elbow.setFromMatrixPosition(h.fore.matrixWorld).applyMatrix4(rigFromWorld);
      hand.setFromMatrixPosition(h.wrist.matrixWorld).applyMatrix4(rigFromWorld);
      h.reach = h.start.distanceTo(elbow) + elbow.distanceTo(hand) - .004;
      h.target.set(0,0,h === xiaRight ? front : rear).applyMatrix4(prop.matrixWorld).applyMatrix4(rigFromWorld);
      h.bend.copy(h.guide).transformDirection(body.matrixWorld).transformDirection(rigFromWorld);
      palmAxis.subVectors(h.target,h.start).addScaledVector(h.bend,-.32).projectOnPlane(crossAxis);
      // Carry the last palm direction through cuts parallel to the forearm.
      h.roll.projectOnPlane(crossAxis);
      if (h.frame === gripFrame-1 && h.roll.lengthSq() > 1e-6) {
        h.roll.normalize();
        const angle = Math.atan2(fistNormal.crossVectors(h.roll,palmAxis).dot(crossAxis),h.roll.dot(palmAxis));
        const step = gripDt * 9 * THREE.MathUtils.smoothstep(palmAxis.length(),.015,.14);
        h.roll.applyAxisAngle(crossAxis,clamp(angle,-step,step));
      } else {
        if (palmAxis.lengthSq() < 1e-6) {
          palmAxis.set(0,1,0);
          if (Math.abs(crossAxis.y) > .9) palmAxis.set(0,0,1);
          palmAxis.projectOnPlane(crossAxis);
        }
        h.roll.copy(palmAxis).normalize();
      }
      h.frame = gripFrame;
      fistNormal.crossVectors(h.roll,crossAxis);
      h.rotation.setFromRotationMatrix(gripMatrix.makeBasis(h.roll,crossAxis,fistNormal)).multiply(h.neutral).normalize();
      gripScale.setFromMatrixScale(rigFromBone.multiplyMatrices(rigFromWorld,h.wrist.matrixWorld));
      h.target.sub(hand.copy(h.data.palmCenter).multiply(gripScale).applyQuaternion(h.rotation));
    }
    hiltShift.set(0,0,0);
    for (let pass=0;pass<4;pass++) {
      let moved = false;
      for (const h of hands) {
        const d = residual.subVectors(h.target,h.start).add(hiltShift).length();
        if (d > h.reach + 1e-6) {
          hiltShift.addScaledVector(residual,h.reach/d-1);
          moved = true;
        }
      }
      if (!moved) break;
    }
    prop.position.add(hand.copy(hiltShift).multiply(rig.holder.scale).applyQuaternion(rig.holder.quaternion));
    prop.updateMatrixWorld(true);
    for (const h of hands) {
      ik2(h.upper,h.fore,h.wrist,h.target.add(hiltShift),h.bend,1,rig.holder);
      rigFromBone.multiplyMatrices(rigFromWorld,h.fore.matrixWorld);
      gripParent.setFromRotationMatrix(gripMatrix.extractRotation(rigFromBone)).invert();
      h.wrist.quaternion.copy(gripParent.multiply(h.rotation));
      transferTwist(h.wrist.quaternion,h.rest,h.axis,twist);
      h.fore.quaternion.multiply(twist);
      for (const {joint,closed} of h.data.fingers) joint.quaternion.copy(closed);
      h.fore.updateMatrixWorld(true);
    }
  }
  const showRightHand = previewHand('Right', rightPalm, POLE_R);
  const showLeftHand = previewHand('Left', leftPalm, POLE_L);

  const _curQ = new Q();
  const forearmDirection = new V(), wristRoll = new Q();
  const swordWorld = new Q(), hiltAxis = new V(), gripPoint = new V(), armDir = new V(), elbowAt = new V();
  const acrossArm = new V(), slantAxis = new V(), relaxedGrip = new Q();
  /** 1: the fist follows the forearm; 0: it keeps the weapon's own frame (knuckles to the edge) */
  let fistTrust = 1;
  /** The zanbatō rides with its handle on the shoulder joint, where the fist could close on either
   *  side of it and flipped between the two; its fists keep the weapon's frame (set in update). */
  let fistFollowsArm = true;
  /** avatar updates so far and this one's step: a fist remembered from the frame before eases on */
  let gripFrame = 0, gripDt = 1 / 60;
  /** how fast a fist may roll and slide on its handle (rad/s): a fast cut carries the fist with the
   *  weapon, but where the handle crosses the forearm line the fist's best side can switch at once */
  const FIST_ROLL_RATE = 10, FIST_FLIP = 0.12;
  const onHiltNow = new Q();
  /** how far the fist may sit askew on the wrap (radians); the wrist takes the rest */
  let fistSlant = .38;
  /** Orient the fist from the forearm instead of the blade: the back of the hand continues the
   *  forearm, the fist rolls around the handle (hiltAxis) and slants on it by up to fistSlant. */
  function alignFistWithForearm(forearm: THREE.Object3D, wrist: THREE.Object3D, neutral: THREE.Quaternion) {
    wrist.getWorldPosition(armDir).sub(forearm.getWorldPosition(elbowAt));
    if (armDir.lengthSq() < 1e-8) return;
    armDir.normalize();
    // the part of the handle that runs across the forearm: a fist around it needs no wrist bend
    acrossArm.copy(hiltAxis).addScaledVector(armDir, -armDir.dot(hiltAxis));
    // How far to trust the forearm over the weapon's own frame was settled by gripWeaponHand.
    const across = acrossArm.length(), trust = fistTrust;
    crossAxis.copy(hiltAxis);
    if (across > 1e-4) {
      acrossArm.divideScalar(across);
      const askew = Math.acos(clamp(acrossArm.dot(hiltAxis), -1, 1));
      slantAxis.crossVectors(hiltAxis, acrossArm);
      if (askew > 1e-4 && slantAxis.lengthSq() > 1e-10) crossAxis.applyAxisAngle(slantAxis.normalize(), Math.min(askew, fistSlant) * trust);
    }
    palmAxis.copy(armDir).addScaledVector(crossAxis, -armDir.dot(crossAxis)).normalize();
    if (trust < 1) {
      // knuckles towards the edge, as the weapon is keyed
      fistNormal.set(0, -1, 0).applyQuaternion(swordWorld);
      fistNormal.addScaledVector(crossAxis, -fistNormal.dot(crossAxis)).normalize();
      palmAxis.lerp(fistNormal, 1 - trust);
      if (palmAxis.lengthSq() < 1e-6) palmAxis.copy(fistNormal); else palmAxis.normalize();
    }
    fistNormal.crossVectors(palmAxis, crossAxis).normalize();
    gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(neutral);
  }
  const carryCurrent = new V(), carryAxis = new V();
  const carryBasis = new Q();
  let jinCarryWeight = 0;

  function guideJinElbow(upper: THREE.Object3D, forearm: THREE.Object3D) {
    if (jinCarryWeight <= 0.001) return;
    forearm.getWorldPosition(carryCurrent).sub(upper.getWorldPosition(hand)).normalize();
    carryAxis.copy(carryCurrent).applyQuaternion(carryBasis.copy(bq).invert());
    carryAxis.x *= 1 - 0.24 * jinCarryWeight;
    rotateBoneTo(upper, carryCurrent, carryAxis.normalize().applyQuaternion(bq));
  }

  function carryJinBlade(
    forearm: THREE.Object3D, wrist: THREE.Object3D, weapon: THREE.Object3D,
    neutral: THREE.Quaternion, data: ReturnType<typeof handGripData>, gripZ: number
  ) {
    // The mocap supplies the shoulder and elbow swing. Only guide the wrist and seat the hilt.
    forearmDirection.copy(wrist.getWorldPosition(carryCurrent)).sub(forearm.getWorldPosition(hand)).normalize();
    carryAxis.copy(forearmDirection).applyQuaternion(carryBasis.copy(bq).invert());
    const pitch = clamp(Math.atan2(carryAxis.z, -carryAxis.y) - 0.17, 0.10, gripZ ? 0.90 : 1.18);
    crossAxis.set(0, Math.sin(pitch), Math.cos(pitch)).applyQuaternion(bq);
    palmAxis.copy(forearmDirection).addScaledVector(crossAxis, -forearmDirection.dot(crossAxis)).normalize();
    fistNormal.crossVectors(palmAxis, crossAxis);
    gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(neutral);
    wrist.parent!.getWorldQuaternion(gripParent).invert();
    wrist.quaternion.slerp(gripParent.multiply(gripWorld), jinCarryWeight);
    wrist.updateMatrixWorld(true);

    // Palm basis X follows the fingers and Y runs across the knuckles along the hilt.
    wrist.getWorldQuaternion(gripWorld).multiply(carryBasis.copy(neutral).invert());
    palmAxis.set(-1, 0, 0).applyQuaternion(gripWorld);
    crossAxis.set(0, 1, 0).applyQuaternion(gripWorld);
    fistNormal.crossVectors(palmAxis, crossAxis);
    _curQ.setFromRotationMatrix(gripMatrix.makeBasis(fistNormal, palmAxis, crossAxis));
    weapon.quaternion.copy(gripParent.copy(bq).invert().multiply(_curQ));
    wrist.localToWorld(wristPoint.copy(data.palmCenter)).addScaledVector(crossAxis, -gripZ);
    weapon.position.copy(body.worldToLocal(wristPoint));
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
    // The fist closes around the handle (crossAxis = weapon +Z, pinky -> index -> blade tip).
    // First pass: knuckles towards the cutting edge (weapon -Y), the weapon's own frame.
    sword.getWorldQuaternion(swordWorld);
    hiltAxis.set(0, 0, 1).applyQuaternion(swordWorld).normalize();
    crossAxis.copy(hiltAxis);
    palmAxis.set(0, -1, 0).applyQuaternion(swordWorld).normalize();
    fistNormal.crossVectors(palmAxis, crossAxis).normalize();
    gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(neutral);

    // Solve 2-bone arm IK targeting the wrist position that places the curled palm dead-center on the hilt at gripZ
    sword.localToWorld(gripPoint.set(0, 0, gripZ));
    wrist.getWorldScale(gripScale);
    const reach = () => {
      wristTarget.copy(gripPoint).sub(hand.copy(data.palmCenter).multiply(gripScale).applyQuaternion(gripWorld));
      ik2(upper, forearm, wrist, wristTarget, pole.copy(elbowPole).applyQuaternion(bq), weight);
    };
    reach();
    if (squeeze === undefined) {
      // With the handle nearly along the forearm (a foil in line with the arm, a blade on the
      // shoulder) "around the handle" has no settled side: the fist and arm have two solutions and
      // the solve hopped between them. There the fist keeps the weapon's own frame. Judged once,
      // from this first reach, so the choice can't feed back on itself.
      wrist.getWorldPosition(armDir).sub(forearm.getWorldPosition(elbowAt)).normalize();
      fistTrust = fistFollowsArm ? 1 - THREE.MathUtils.smoothstep(Math.abs(armDir.dot(hiltAxis)), 0.85, 0.97) : 0;
      // A wrist only bends so far: roll the fist around the handle until the back of the hand
      // continues the forearm, let the fist sit a little askew on the wrap, and leave the
      // remaining angle to the wrist. Fist and arm depend on each other, and a plain fixed-point
      // iteration overshoots (the forearm swung ~20 degrees between passes and the hand flickered
      // between two solutions), so each pass only moves the fist part of the way.
      // The first pass turns all the way: the weapon's own frame can sit half a turn from the fist,
      // and easing across that could go either way round.
      for (let pass = 0; pass < 5; pass++) {
        relaxedGrip.copy(gripWorld);
        alignFistWithForearm(forearm, wrist, neutral);
        if (pass > 0) gripWorld.copy(relaxedGrip.slerp(gripWorld, 0.55));
        reach();
      }
      relaxedGrip.copy(gripWorld);
      alignFistWithForearm(forearm, wrist, neutral);
      gripWorld.copy(relaxedGrip.slerp(gripWorld, 0.55));
      // The best fist can still switch sides of the handle from one frame to the next (the handle
      // swinging through the line of the forearm mid-cut): the hand then leapt ~20 cm in a frame.
      // Ease such a turn of the fist on the handle instead, and seat the hand again. Small turns pass
      // untouched: holding those back fed the lag into the next frame's arm and set it shaking.
      onHiltNow.copy(swordWorld).invert().multiply(gripWorld);
      if (data.heldAt === gripFrame - 1 && data.onHilt.angleTo(onHiltNow) > FIST_FLIP) {
        data.onHilt.rotateTowards(onHiltNow, FIST_ROLL_RATE * gripDt);
        gripWorld.copy(swordWorld).multiply(data.onHilt);
        reach();
      } else data.onHilt.copy(onHiltNow);
      data.heldAt = gripFrame;
    }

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
      hand.setFromMatrixColumn(sword.matrixWorld, 2).multiplyScalar(gripZ);
      wristPoint.sub(hand);
      sword.position.copy(body.worldToLocal(wristPoint));
      sword.updateMatrixWorld(true);
    }
  }
  const hiltPoint = new V(), swingAxis = new V(), bladeAxis = new V(), armAxis = new V();
  const lastShaft = new V(), aimShaft = new V(), hiltGuide = new V();
  const lastWrist = new Q(), wristGuide = new Q(), fistBasis = rightPalm.clone().invert();
  let gripReady = false;
  function seatArmoredSword(dt: number) {
    const gripZ = 0.054;
    const forearm = B.RightForeArm, wrist = B.RightHand;
    if (gripReady) hiltGuide.lerp(katana.position, 1 - Math.exp(-dt * 29));
    else hiltGuide.copy(katana.position);
    hiltPoint.set(0, 0, gripZ).applyQuaternion(katana.quaternion).add(hiltGuide);
    body.localToWorld(hiltPoint);
    katana.updateWorldMatrix(true, false);
    bladeAxis.setFromMatrixColumn(katana.matrixWorld, 2).normalize();

    function alignWithForearm(final: boolean) {
      wrist.getWorldPosition(armAxis).sub(forearm.getWorldPosition(hand)).normalize();
      const shaftAlongArm = bladeAxis.dot(armAxis);
      aimShaft.copy(bladeAxis).addScaledVector(armAxis, -shaftAlongArm);

      // Close to the arm axis the sword has no reliable sideways direction.
      // Continue the last aim in the current body's frame to avoid a half-turn at that point.
      crossAxis.copy(lastShaft).applyQuaternion(bq);
      crossAxis.addScaledVector(armAxis, -crossAxis.dot(armAxis));
      if (crossAxis.lengthSq() < 0.025) {
        crossAxis.set(1, 0, 0).transformDirection(katana.matrixWorld);
        crossAxis.addScaledVector(armAxis, -crossAxis.dot(armAxis));
      }
      crossAxis.normalize();
      // Fade the turn in as the shaft leaves the arm axis: a hard cut-off here made the fist (and
      // the pinned blade) flip between two rolls whenever a guard held the shaft near the forearm.
      const aimLength = aimShaft.length();
      const aimWeight = THREE.MathUtils.smoothstep(aimLength, 0.08, 0.24);
      if (aimWeight > 0) {
        aimShaft.divideScalar(aimLength);
        swingAxis.crossVectors(crossAxis, aimShaft);
        const turn = Math.atan2(swingAxis.dot(armAxis), crossAxis.dot(aimShaft)) * aimWeight;
        const limit = final ? dt * 13 : Math.PI;
        crossAxis.applyAxisAngle(armAxis, clamp(turn, -limit, limit));
      }

      // The angle between handle and forearm can vary without exceeding wrist flexion.
      const tilt = clamp(shaftAlongArm, -0.42, 0.42);
      crossAxis.multiplyScalar(Math.sqrt(1 - tilt * tilt)).addScaledVector(armAxis, tilt);
      palmAxis.copy(armAxis).addScaledVector(crossAxis, -armAxis.dot(crossAxis)).normalize();
      fistNormal.crossVectors(palmAxis, crossAxis).normalize();
      gripWorld.setFromRotationMatrix(gripMatrix.makeBasis(palmAxis, crossAxis, fistNormal)).multiply(rightPalm);
    }

    alignWithForearm(false);
    wrist.getWorldScale(gripScale);
    wristTarget.copy(hiltPoint).sub(hand.copy(rightHandData.palmCenter).multiply(gripScale).applyQuaternion(gripWorld));
    ik2(B.RightArm, forearm, wrist, wristTarget, pole.copy(jinElbowR).applyQuaternion(bq));
    alignWithForearm(true);
    wristGuide.copy(bq).invert().multiply(gripWorld);
    if (gripReady) lastWrist.rotateTowards(wristGuide, dt * 22);
    else lastWrist.copy(wristGuide);
    gripReady = true;
    gripWorld.copy(bq).multiply(lastWrist);

    // Recover the shaft from the actual, eased hand pose, including during the dash transition.
    wristGuide.copy(gripWorld).multiply(fistBasis);
    palmAxis.set(1, 0, 0).applyQuaternion(wristGuide);
    crossAxis.set(0, 1, 0).applyQuaternion(wristGuide);
    fistNormal.set(0, 0, 1).applyQuaternion(wristGuide);
    lastShaft.copy(crossAxis).applyQuaternion(gripParent.copy(bq).invert());
    wrist.parent!.getWorldQuaternion(gripParent).invert();
    wrist.quaternion.copy(gripParent.multiply(gripWorld));
    wrist.updateMatrixWorld(true);

    // Seat the blade on the palm after the arm solve, even at the ends of the reach.
    _curQ.setFromRotationMatrix(gripMatrix.makeBasis(fistNormal.negate(), palmAxis.negate(), crossAxis));
    katana.quaternion.copy(gripParent.copy(bq).invert().multiply(_curQ));
    wrist.localToWorld(wristPoint.copy(rightHandData.palmCenter)).addScaledVector(crossAxis, -gripZ * root.scale.z);
    katana.position.copy(body.worldToLocal(wristPoint));
    katana.updateMatrixWorld(true);
    for (const { joint, closed } of rightHandData.fingers) joint.quaternion.copy(closed);
  }

  let previousForm: AvatarInput['weaponForm'] = 'katana';
  let wasJin = false;
  const rightRotation = new Q(), jinLeftRotation = new Q();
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
  const jump = new JumpAnimation();
  const jinAnimation = new JinAnimation();
  // Sword guard from motion capture (Quaternius Universal Animation Library, CC0) retargeted onto
  // this skeleton: stance, knees, weight and breathing come from the capture; the hands still close
  // on the hilt through the arm IK below. Until the clip has loaded the plain idle stands in.
  let guard: THREE.AnimationAction | null = null, guardW = 0;
  const restHipsY = body.worldToLocal(P('Hips')).y, hipsAt = new V();
  /** the captured guard sinks into the knees: the hands sink with it and come in with the shoulders */
  const sinkWithGuard = (pos: THREE.Vector3) => {
    if (guardW <= 0) return;
    const sink = Math.max(0, restHipsY - body.worldToLocal(B.Hips.getWorldPosition(hipsAt)).y);
    // only hands held out in front come in: a blade resting on the shoulder would fold the arm shut
    pos.y -= sink * 1.1; pos.z -= sink * 0.9 * clamp((pos.z - 0.12) / 0.14, 0, 1);
  };
  /** Lumen's twin blades swing with the stride the way Jin's do: each hand goes forward with the
   *  opposite foot and rises a little as it passes the hip, the blade pitching after the wrist. `side`
   *  is +1 for the left hand. On top of the dual grip's own small sway (sampleGrip). */
  const AX_Z = new V(0, 0, 1), strideQ = new Q(), strideElbowR = new V(), strideElbowL = new V();
  const strideCarry = (pos: THREE.Vector3, q: THREE.Quaternion, side: number, phase: number, m: number, run: number) => {
    const lerp = THREE.MathUtils.lerp;
    const swing = Math.sin(phase) * -side;
    pos.z += swing * m * lerp(0.11, 0.18, run);
    pos.y += (0.02 + Math.max(0, swing) * lerp(0.06, 0.09, run) - Math.max(0, -swing) * 0.03) * m;
    pos.x -= side * m * (0.025 * swing + lerp(0.10, 0.13, run));   // hands in close, the forward one across the body
    const lagged = Math.sin(phase - 0.36) * -side;           // the blade follows the wrist a beat late
    q.premultiply(strideQ.setFromAxisAngle(AX_X, -lagged * lerp(0.24, 0.42, run) * m));
    q.premultiply(strideQ.setFromAxisAngle(AX_Z, side * m * 0.035 * Math.cos(phase)));
    q.premultiply(strideQ.setFromAxisAngle(UP, -side * m * lerp(0.5, 0.6, run)));   // points forward, not flared out
  };
  void retargetClips('./models/anim/ual-sword-1.glb', ['Sword_Idle'], rig.model, B, rig.skinned.skeleton).then(clips => {
    const clip = clips.Sword_Idle;
    if (!clip) return;
    // the capture drops the head like a brawler; a samurai keeps it up and looks ahead (`look` turns it)
    clip.tracks = clip.tracks.filter(tr => !/(Neck|Head)\.quaternion$/.test(tr.name));
    guard = mixer.clipAction(clip);
    guard.play(); guard.setEffectiveWeight(0);
  });
  const footwork = (['Right', 'Left'] as const).map(name => ({
    upper: B[`${name}UpLeg`], lower: B[`${name}Leg`], foot: B[`${name}Foot`],
    rest: P(`${name}Foot`), rotation: B[`${name}Foot`].getWorldQuaternion(new Q()),
    anchor: new V(), entry: new V(), target: new V(), engaged: false, landed: false,
    support: new V(), supporting: false, elevation: 0
  }));
  const footTarget = new V(), kneePole = new V(), footRotation = new Q(), footParent = new Q();
  const footSpace = new THREE.Matrix4(), footRoot = new V();

  // The clip owns swing height. Only pin a supporting ankle, smoothly releasing
  // it at toe-off and when a fast turn would otherwise drag the knee sideways.
  function supportFeet(s: AvatarInput, dt: number) {
    if (!s.ground || s.attack || s.dash || jump.airborne || s.fall || s.showWeapon || s.portrait) {
      for (const f of footwork) { f.supporting = false; f.elevation = 0; }
      return;
    }
    const base = root.position.y;
    kneePole.set(0, 0, 1).transformDirection(body.matrixWorld);
    for (const f of footwork) {
      const pos = f.target.setFromMatrixPosition(f.foot.matrixWorld);
      const restY = base + f.rest.y * root.scale.y;
      const lift = pos.y - restY;
      const support = 1 - THREE.MathUtils.smoothstep(lift, .014, .085);
      // Latch once on landing. Re-latching during a long stride produces a
      // succession of tiny stops, particularly when sprinting on a slope.
      if (!f.supporting && support > .62) { f.support.copy(pos); f.supporting = true; }
      if (support < .08) f.supporting = false;
      const drift = Math.hypot(f.support.x - pos.x, f.support.z - pos.z);
      const grip = f.supporting ? support * (1 - THREE.MathUtils.smoothstep(drift, .055, .22)) : 0;
      pos.x += (f.support.x - pos.x) * grip;
      pos.z += (f.support.z - pos.z) * grip;
      const height = footHeight(s.ground(pos.x, pos.z), base);
      f.elevation += (height - f.elevation) * ease(32, dt);
      // Let the knee take the weight of a landing, a hard stop or a blow.
      const correction = f.elevation * (.45 + .55 * support) - Math.min(0, lift);
      if (Math.abs(correction) < .001 && grip * drift < .001) continue;
      pos.y += correction;
      f.foot.getWorldQuaternion(footRotation);
      ik2(f.upper, f.lower, f.foot, pos, kneePole);
      f.foot.parent!.getWorldQuaternion(footParent).invert();
      f.foot.quaternion.copy(footParent.multiply(footRotation));
      f.foot.updateMatrixWorld(true);
    }
  }

  function plantAttackFeet(s: AvatarInput, dt: number) {
    // Release the planted stance for the spinning cut, jumps and dodges. The
    // mocap keeps supplying the gait underneath, ready for the cross-fade out.
    const p = s.attack?.p ?? 0;
    const weight = katanaAnimation.brace * (1 - s.moving * 0.65);
    if (weight < 0.001 || footRoot.distanceToSquared(root.position) > 4 || jump.airborne || s.dash) {
      for (const foot of footwork) foot.engaged = false;
      footRoot.copy(root.position);
      supportFeet(s, dt);
      return;
    }
    footRoot.copy(root.position);
    footSpace.copy(rig.holder.matrixWorld).invert();
    kneePole.set(0, 0, 1).transformDirection(root.matrixWorld).transformDirection(footSpace);
    for (const [i, foot] of footwork.entries()) {
      foot.supporting = false;
      if (katanaAnimation.started || !foot.engaged) {
        foot.foot.getWorldPosition(foot.anchor);
        foot.anchor.y = root.position.y + foot.rest.y * root.scale.y;
        foot.entry.copy(foot.anchor);
        root.worldToLocal(foot.entry);
        foot.engaged = true;
        foot.landed = false;
      }
      const stepping = s.attack?.combo === 1 ? i === 1 : i === 0;
      const stepFrom = stepping ? 0.08 : 0.38;
      const stepTo = stepping ? 0.39 : 0.72;
      const step = THREE.MathUtils.smoothstep(p, stepFrom, stepTo);
      foot.target.copy(foot.anchor);
      if (!foot.landed && s.attack) {
        footTarget.copy(foot.entry);
        // Aim for a staggered stance in local space. Adding offsets to
        // the gait every combo used to make the feet cross or drift apart.
        footTarget.x = (i === 0 ? -side : side) * 0.155;
        footTarget.z = stepping ? 0.235 : -0.16;
        root.localToWorld(footTarget);
        foot.target.lerp(footTarget, step);
        if (step >= 1) { foot.anchor.copy(footTarget); foot.landed = true; }
      }
      if (s.ground) {
        const y = s.ground(foot.target.x, foot.target.z);
        const base = foot.target.y - foot.rest.y * root.scale.y;
        foot.elevation += (footHeight(y, base) - foot.elevation) * ease(32, dt);
        foot.target.y += foot.elevation;
      }
      if (!foot.landed && s.attack) foot.target.y += Math.sin(step * Math.PI) * (stepping ? .055 : .035);
      footTarget.copy(foot.target).applyMatrix4(footSpace);
      ik2(foot.upper, foot.lower, foot.foot, footTarget, kneePole, weight, rig.holder);
      root.getWorldQuaternion(footRotation).multiply(foot.rotation);
      foot.foot.parent!.getWorldQuaternion(footParent).invert();
      foot.foot.quaternion.slerp(footParent.multiply(footRotation), weight);
      foot.foot.updateMatrixWorld(true);
    }
  }

  function locomotion(dt: number, atk: AvatarInput['attack'], spinning: boolean, guardMix: number) {
    const dts = Math.max(dt, 1e-4);
    if (!loco.init) { loco.init = true; loco.px = root.position.x; loco.pz = root.position.z; loco.yaw = root.rotation.y; }
    // speed, acceleration and turn rate, measured from how the root really moved this frame
    let raw = Math.hypot(root.position.x - loco.px, root.position.z - loco.pz) / dts;
    if (raw > 40) raw = loco.spd;                                   // respawn / teleport
    loco.px = root.position.x; loco.pz = root.position.z;
    const prev = loco.spd;
    loco.spd += (raw - loco.spd) * ease(raw < loco.spd ? 18 : 14, dt);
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
    guardW += ((guard ? guardMix : 0) - guardW) * ease(6, dt);
    // Tuck the knees over the neutral pose, never over a cycling run clip.
    const ground = 1 - jump.weight, move = (1 - idleW) * ground;
    act.Idle?.setEffectiveWeight(idleW * (1 - guardW) * ground + jump.weight);
    guard?.setEffectiveWeight(idleW * guardW * ground);
    act.Walk?.setEffectiveWeight(move * (1 - runW));
    act.Run?.setEffectiveWeight(move * runW);
    const stride = WALK_STRIDE + (RUN_STRIDE - WALK_STRIDE) * runW;
    // Phase follows distance, not the trailing speed filter. At a stop the
    // trailing foot finishes its step through the fade to guard.
    const cps = Math.max(Math.min(raw / stride, 2.85), loco.step * 1.5);
    if (!jump.airborne) loco.phase = (loco.phase + cps * dt) % 1;
    if (act.Walk) act.Walk.time = ((loco.phase + WALK_OFF) % 1) * act.Walk.getClip().duration;
    if (act.Run) act.Run.time = ((loco.phase + RUN_OFF) % 1) * act.Run.getClip().duration;

    // lean forward when speeding up, back when braking; bank into curves (more the faster you go)
    const leanT = clamp(loco.acc * 0.012, -0.18, 0.21) + runW * 0.05;
    loco.lean += (leanT - loco.lean) * ease(7, dt);
    const bankT = clamp(-loco.turn * Math.max(v, 1.2) * 0.02, -0.26, 0.26) * (spinning ? 0 : 1);
    loco.bank += (bankT - loco.bank) * ease(8, dt);
    return { idleW: idleW * ground, runW, move };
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
            // Correct both Verlet samples so a spinning torso can't launch the scarf.
            sL.z = zMax;
            sD.copy(sL).applyMatrix4(mw).sub(p[j]);
            p[j].add(sD); q[j].add(sD);
            q[j].lerp(p[j], 0.3);                              // friction against the body
          }
          const ceiling = p[0].y + .12 * k;
          if (p[j].y > ceiling) p[j].y = q[j].y = ceiling;
          if (p[j].y < root.position.y + 0.03) { p[j].y = root.position.y + 0.03; q[j].lerp(p[j], 0.5); }   // drags on the ground
          // Collisions run after the solver. Limit residual stretch from knot to tip.
          sD.subVectors(p[j], p[j - 1]);
          const span = sD.length();
          if (span > l) {
            sD.multiplyScalar(l / span - 1);
            p[j].add(sD); q[j].add(sD);
          }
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
    lThigh: { a: new V(), b: new V(), r: 0.157 }, rThigh: { a: new V(), b: new V(), r: 0.157 },
    lShin: { a: new V(), b: new V(), r: 0.114 }, rShin: { a: new V(), b: new V(), r: 0.114 },
    pelvis: { a: new V(), b: new V(), r: 0.138 }, torso: { a: new V(), b: new V(), r: 0.175 }
  } satisfies Record<string, Capsule>;
  const legCaps = [caps.lThigh, caps.rThigh, caps.lShin, caps.rShin, caps.pelvis], armCaps = [caps.torso, caps.lThigh, caps.rThigh];
  const hoodCaps = [caps.torso];
  const fitSkirt=skirtFit(ROBE_COLS,ROBE_ROWS,robeLen);
  const joints=[caps.lThigh.a,caps.lThigh.b,caps.lShin.b,caps.rThigh.a,caps.rThigh.b,caps.rShin.b];
  const wrapSkirt=()=>fitSkirt(robe.mesh,joints);
  function simulateRobe(dt: number) {
    const wp = (n: string, out: THREE.Vector3) => B[n].getWorldPosition(out);
    wp('LeftUpLeg', caps.lThigh.a); wp('LeftLeg', caps.lThigh.b); wp('RightUpLeg', caps.rThigh.a); wp('RightLeg', caps.rThigh.b);
    wp('LeftLeg', caps.lShin.a); wp('LeftFoot', caps.lShin.b); wp('RightLeg', caps.rShin.a); wp('RightFoot', caps.rShin.b);
    caps.pelvis.a.copy(caps.lThigh.a); caps.pelvis.b.copy(caps.rThigh.a);
    wp('Hips', caps.torso.a); wp('Neck', caps.torso.b);
    const moving = clamp(loco.spd / 4, 0, 1), ground = root.position.y + 0.03;
    if (robeG.visible) robe.update(dt, moving, legCaps, ground,wrapSkirt);
    for (const { cloth, g } of sleeves) if (g.visible) cloth.update(dt, moving, armCaps, ground);
    if (hood.visible) hoodTail.update(dt, moving, hoodCaps, ground);
  }

  // The mixer skips constant keys. Restore its last sample before applying a new
  // procedural pose so neck turns and wrist corrections cannot accumulate at rest.
  const sampled = Object.values(B).map(bone => ({ bone, rotation: bone.quaternion.clone() }));
  let restoreSample = false;
  function update(dt: number, s: AvatarInput) {
    const atk = s.attack, p = atk ? clamp(atk.p, 0, 1) : 0, m = s.moving, t = s.time;
    const form = atk?.draw ? 'dual' : s.weaponForm;
    const showingWeapon = s.showWeapon === true;
    const jin = s.jinBlade && !showingWeapon;
    const mount = fistMount(katana, s);
    const xiaSword = s.style === 'xia' && (form === 'katana' || form === 'dual' || form === 'odachi' || form === 'broad');
    const fittedHands = xiaSword || s.style === 'jinwoo' || s.style === 'lumen';
    fistSlant = fittedHands ? .11 : .38;
    rightHandData = fittedHands ? heroR : standardR;
    leftHandData = fittedHands ? heroL : standardL;
    fistFollowsArm = form !== 'cleaver';
    // a weapon change starts its fists afresh
    gripFrame += form === previousForm && showingWeapon === wasShowingWeapon ? 1 : 2;
    gripDt = Math.max(dt, 1e-4);
    const grip = form === 'katana' ? undefined : weaponGrips[form];
    const rest = s.weaponForm === 'katana' ? LOW : weaponGrips[s.weaponForm].idle;
    if (showingWeapon !== wasShowingWeapon || (showingWeapon && fittedHands && Math.abs(angWrap(root.rotation.y-loco.yaw)) > 1)) {
      // Entering or leaving the shop moves the avatar directly between two positions.
      Object.assign(loco, { init: false, lag: 0, spd: 0, acc: 0, turn: 0, lean: 0, bank: 0, step: 0 });
      wasShowingWeapon = showingWeapon;
    }
    // the move's body choreography: spins, leaps and leaning into the blow
    const override = orbMove(s) ?? plungeMove(s) ?? xiaMove(s) ?? sweepMove(s);
    const move = override ?? jinMove(s) ?? (atk ? (grip?.attacks ?? ATTACKS)[atk.combo] : undefined);
    katanaAnimation.update(dt, s, move, katana, offhand);
    jinAnimation.update(s, katana, offhand);
    const spinning = !!move?.spin;
    jump.update(dt, s);
    const L = locomotion(dt, atk, spinning, !s.fall && !jin && !showingWeapon && !s.dash ? GUARD[form].mix * (s.portrait ? 0.18 : 1) : 0);
    if (restoreSample) for (const { bone, rotation } of sampled) bone.quaternion.copy(rotation);
    mixer.update(dt);
    if (fittedHands && (!restoreSample || previousForm !== form)) rightRotation.copy(katana.quaternion);
    restoreSample = fittedHands || !!mount || root.userData.wearingGuardian === true;
    if (restoreSample) for (const { bone, rotation } of sampled) rotation.copy(bone.quaternion);
    const handScale = tailoredOutfit?.armorFit ? ARMORED_HAND_SCALE : fittedHands ? GLOVE_HAND_SCALE : 1;
    B.RightHand.scale.setScalar(handScale);
    B.LeftHand.scale.setScalar(handScale);
    const carryTarget = jin && !atk && !s.dash ? L.move : 0;
    jinCarryWeight = jin
      ? THREE.MathUtils.lerp(jinCarryWeight, carryTarget, ease(atk ? 32 : 14, dt))
      : 0;
    const stance = jin && !s.dash ? L.idleW * (1 - Math.sin(p * Math.PI)) : 0;
    const spin = katanaAnimation.spin;
    const rise = move?.rise ? sampleScalar(move.rise, p) : 0;
    const lean = katanaAnimation.lean;
    const jumpY = s.jumpY ?? 0, vy = s.vy ?? 0, land = s.land ?? 0;
    const air = clamp(jumpY / 0.45, 0, 1);
    const climb = clamp(vy / 8, -0.5, 1);
    const squash = land > 0 ? Math.sin(land * Math.PI) : 0;
    body.rotation.set(0, spin - loco.lag, loco.bank);
    body.position.x = katanaAnimation.shift + 0.018 * stance;
    body.position.y = rise - 0.08 * squash;
    // keep contact shadow pinned to the ground beneath the jumper
    blob.position.y = 0.03 - jumpY;
    const bs = Math.max(0.45, 1 - (jumpY + rise) * 0.16);
    blob.scale.setScalar(bs);
    (blob.material as THREE.MeshBasicMaterial).opacity = 0.6 * bs;
    body.getWorldQuaternion(bq);
    // a two-handed guard faces the opponent square; the captured one-handed guard stands side-on
    const square = Math.max((0.72 - 0.42 * jinCarryWeight) * L.runW, GUARD[form].square * guardW * L.idleW);
    if (square > 0) {
      // Square the shoulders in body space, before adding turns, attacks and weapon IK.
      B.LeftArm.updateWorldMatrix(true, false);
      B.RightArm.updateWorldMatrix(true, false);
      shoulderLine.setFromMatrixPosition(B.LeftArm.matrixWorld)
        .sub(shoulderTarget.setFromMatrixPosition(B.RightArm.matrixWorld))
        .applyQuaternion(parentFacing.copy(bq).invert()).normalize();
      shoulderTarget.set(side, 0, 0).lerp(shoulderLine, 1 - square);
      B.Neck.getWorldQuaternion(neckFacing);
      rotateBoneTo(B.Spine, shoulderLine, shoulderTarget, body);
      // The mocap already stabilizes the gaze. Preserve it as the chest turns underneath.
      B.Neck.parent!.getWorldQuaternion(parentFacing);
      B.Neck.quaternion.copy(parentFacing.invert().multiply(neckFacing));
    }
    const leftAxis = axis.copy(AX_X).applyQuaternion(bq);             // +x is the samurai's left; +angle leans forward
    const riseTuck = rise > 0 ? clamp(rise / 0.5, 0, 1) : 0;
    const jumpTuck = Math.min(air, jump.weight) * (0.55 + 0.35 * Math.max(0, climb));
    const tuck = Math.max(riseTuck, jumpTuck);
    if (tuck > 0) {   // knees tucked in the air
      rotateBoneWorld(B.RightUpLeg, leftAxis, -0.95 * tuck); rotateBoneWorld(B.RightLeg, leftAxis, 1.45 * tuck);
      rotateBoneWorld(B.LeftUpLeg, leftAxis, -(0.6 + 0.15 * Math.max(0, climb)) * tuck); rotateBoneWorld(B.LeftLeg, leftAxis, 1.2 * tuck);
    } else if (xiaSword && atk?.sweep && !air) {
      // Pivot on the lead foot and draw the trailing heel up under the hakama.
      const pivot = Math.sin(Math.PI * clamp((p - .15) / .68, 0, 1));
      rotateBoneWorld(B.LeftUpLeg, leftAxis, -.31 * pivot);
      rotateBoneWorld(B.LeftLeg, leftAxis, .94 * pivot);
      rotateBoneWorld(B.RightUpLeg, leftAxis, -.24 * pivot);
      rotateBoneWorld(B.RightLeg, leftAxis, .47 * pivot);
    } else if (squash > 0) {   // brief knee bend on landing
      rotateBoneWorld(B.RightUpLeg, leftAxis, -0.32 * squash); rotateBoneWorld(B.RightLeg, leftAxis, 0.64 * squash);
      rotateBoneWorld(B.LeftUpLeg, leftAxis, -0.28 * squash); rotateBoneWorld(B.LeftLeg, leftAxis, 0.56 * squash);
    }

    if (s.fall) {
      const bend = Math.sin(Math.PI * s.fall);
      rotateBoneWorld(B.RightUpLeg, leftAxis, -.68 * bend - .23 * s.fall);
      rotateBoneWorld(B.RightLeg, leftAxis, 1.35 * bend + .46 * s.fall);
      rotateBoneWorld(B.LeftUpLeg, leftAxis, -.56 * bend);
      rotateBoneWorld(B.LeftLeg, leftAxis, 1.12 * bend);
      rotateBoneWorld(B.Spine, leftAxis, .28 * bend);
      rotateBoneWorld(B.Neck, leftAxis, .24 * bend);
      rotateBoneWorld(B.Neck, UP, -.46 * s.fall);
    }

    const cutTwist = katanaAnimation.twist;
    const hipsYaw = katanaAnimation.hipsYaw;
    rotateBoneWorld(B.Hips, UP, hipsYaw);
    const twist = cutTwist - hipsYaw;
    // upper body: attack twist + chest and head leading into the turn
    const lead = clamp(loco.lag * 0.5 + loco.turn * 0.03, -0.35, 0.35);
    rotateBoneWorld(B.Spine, UP, twist * 0.6 + lead * 0.35 - 0.095 * stance);
    rotateBoneWorld(B.Spine1, UP, twist * 0.4 + lead * 0.25);
    const carryLean = 0.09 * jinCarryWeight * L.runW;
    rotateBoneWorld(B.Spine, leftAxis, loco.lean + carryLean + (form === 'katana' ? katanaAnimation.dash * 0.35 : s.dash ? 0.35 : 0) + lean * 0.6 + air * (0.14 + 0.1 * Math.max(0, -climb)) + squash * 0.12);
    rotateBoneWorld(B.Spine1, leftAxis, lean * 0.4);
    look += ((clamp((s.look ?? 0) + lead * 0.8, -0.9, 0.9) - twist * 0.5) - look) * (1 - Math.exp(-dt * 6));
    rotateBoneWorld(B.Neck, UP, look);
    if (s.portrait) {
      rotateBoneWorld(B.Neck, leftAxis, jin ? -.066 : s.style === 'lumen' ? -.055 : -.168);
      rotateBoneWorld(B.Neck, UP, s.style === 'jinwoo' ? -.135 : s.style === 'lumen' ? -.08 : .16);
    }
    // keep the head steadier than the torso when leaning (eyes stay level)
    rotateBoneWorld(B.Neck, leftAxis, -loco.lean * 0.5 - carryLean * 0.65);
    // weight in the stride, on top of the mocap: the hips roll over onto the planted leg, the shoulders
    // counter-twist against them, the body settles a little at each footfall and the head stays level
    {
      const w = L.move * (1 - 0.55 * L.runW) * (atk ? 0.3 : 1) * (1 - air), ph = TAU * loco.phase;
      const roll = Math.sin(ph) * 0.035 * w;   // small: the whole leg swings with the hips, the feet must not slide
      const fwd = stepAxis.set(0, 0, 1).applyQuaternion(bq);
      rotateBoneWorld(B.Hips, fwd, roll);
      rotateBoneWorld(B.Spine1, UP, -Math.sin(ph) * 0.08 * w);
      rotateBoneWorld(B.Spine2, fwd, -roll * 0.6 + katanaAnimation.bank);
      rotateBoneWorld(B.Neck, fwd, -roll * 0.5);
      const dualSettle = jin && form === 'dual' && !spinning ? 0.032 * Math.sin(p * Math.PI) : 0;
      const brake = !atk && !s.dash && !jump.airborne ? clamp(-loco.acc * .002, 0, .058) : 0;
      body.position.y = rise - 0.08 * squash - brake - 0.022 * w * Math.pow(0.5 + 0.5 * Math.cos(2 * ph), 4) - dualSettle
        + katanaAnimation.settle;
      if (s.impact) {
        const hit = s.impact;
        body.position.y -= hit.sink;
        rotateBoneWorld(B.Spine, leftAxis, hit.pitch * .6);
        rotateBoneWorld(B.Spine1, leftAxis, hit.pitch * .4);
        rotateBoneWorld(B.Spine1, fwd, hit.roll);
        rotateBoneWorld(B.Spine2, UP, hit.twist);
        rotateBoneWorld(B.Neck, leftAxis, -hit.pitch * .42);
        rotateBoneWorld(B.Neck, fwd, -hit.roll * .48);
      }
    }
    // The captured guard blends slightly non-unit rotations. Restore rigid
    // bone lengths before measuring either arm against Xiákè's hilt.
    if (xiaSword) for (const { bone } of sampled) bone.quaternion.normalize();
    root.updateMatrixWorld(true);
    if (s.fall) {
      // Once supine, local Z is height above the floor. Bring both heels
      // down from the staggered guard, leaving one knee slightly bent.
      for (const [i, foot] of footwork.entries()) {
        const sign = i === 0 ? -side : side;
        footTarget.set(sign * .21, i === 0 ? .16 : .08, -.09).applyMatrix4(body.matrixWorld);
        kneePole.set(sign * .42, 0, 1).transformDirection(body.matrixWorld);
        ik2(foot.upper, foot.lower, foot.foot, footTarget, kneePole, s.fall);
        body.getWorldQuaternion(footRotation).multiply(foot.rotation);
        foot.foot.parent!.getWorldQuaternion(footParent).invert();
        foot.foot.quaternion.slerp(footParent.multiply(footRotation), s.fall);
      }
    } else plantAttackFeet(s, dt);

    const phase = TAU * loco.phase - Math.PI / 2;
    const gait = Math.sin(phase);
    const twinStride = s.style === 'lumen' && form === 'dual' && !s.portrait;
    if (override) sampleKeys(override.keys, p, tPos, tQ);
    else if (jin) jinAnimation.sample(s, phase, L.move, L.runW, false, tPos, tQ, ky);
    else if (grip) {
      sampleGrip(grip, s, gait, tPos, tQ);
      if (!atk && !s.dash && !showingWeapon) { sinkWithGuard(tPos); if (twinStride) strideCarry(tPos, tQ, -1, phase, L.move, L.runW); }
    }
    else if (atk) sampleKeys(ATTACKS[atk.combo].keys, p, tPos, tQ);
    else if (showingWeapon) {
      const pose = s.style === 'lumen' || s.style === 'jinwoo' ? showShort : SHOW_WEAPON;
      tPos.copy(pose.pos); tQ.copy(pose.q);
    }
    else if (s.dash) { tPos.copy(DASH.pos); tQ.copy(DASH.q); }
    else {
      tPos.lerpVectors(LOW.pos, LOW_RUN.pos, m); tQ.slerpQuaternions(LOW.q, LOW_RUN.q, m);
      sinkWithGuard(tPos);
      tPos.y += Math.sin(t * 1.9) * 0.008 * (1 - L.move);             // breathing at rest
      // sword arm swings with the stride: forward with the left foot, back with the right
      const g = gait, amp = L.move * (0.07 + 0.06 * L.runW);
      tPos.z += g * amp;
      tPos.y += (Math.abs(Math.sin(TAU * loco.phase)) - 0.5) * 0.025 * L.move + g * amp * 0.25;
      swQ.setFromAxisAngle(AX_X, -g * (0.16 + 0.1 * L.runW) * L.move);
      tQ.premultiply(swQ);
    }
    if (!jin || override) {
      tPos.y *= ky;
      katanaAnimation.blendWeapon(tPos, tQ, s, rest, ky);
    }
    const portrait = s.portrait && (s.style === 'lumen' && form === 'dual' ? elfReady
      : s.style === 'sohei' && form === 'staff' ? pilgrimReady
      : s.style === 'ronin' && form === 'katana' ? roadReady
      : s.style === 'xia' && form === 'katana' ? jadeReady
      : s.style === 'hwarang' && form === 'katana' ? flowerReady
      : s.style === 'igris' && form === 'broad' ? knightReady : s.style === 'jinwoo' && jin ? hunterReady : null);
    if (portrait) {
      tPos.copy(portrait.pos);
      tPos.y = tPos.y * ky + 0.008 * Math.sin(t * 1.9);
      tQ.copy(portrait.q);
    }
    // Let go of the two-handed guard. The weapon comes to rest beside the hand.
    if (s.fall) {
      tPos.lerp(wristTarget.set(-.55, .87, -.07), s.fall);
      tQ.slerp(swQ.setFromAxisAngle(AX_X, Math.PI / 2), s.fall);
    }
    recoilGrip(s.impact, tPos, tQ);
    const k = showingWeapon || atk ? 1 : 1 - Math.exp(-dt * (jin ? 24 : 18));
    // The displayed hilt is pinned to the palm below; keep that correction out of the next IK
    // target, or the fist (which follows the forearm) and the pinned hilt chase each other and shake.
    if (jin !== wasJin || previousForm !== form) rightGrip.copy(jin || form === 'dual' ? katana.position : tPos);
    katana.position.copy(rightGrip.lerp(tPos, k));
    if (fittedHands) {
      rightRotation.slerp(tQ, k);
      katana.quaternion.copy(rightRotation.normalize());
    } else katana.quaternion.slerp(tQ, k);
    katana.updateMatrixWorld(true);
    if (form === 'dual') {
      if (jin && !override) jinAnimation.sample(s, phase, L.move, L.runW, true, tPos, tQ, ky);
      else {
        const leftOverride = orbMove(s, true) ?? plungeMove(s, true) ?? xiaMove(s, true) ?? sweepMove(s, true);
        if (leftOverride) sampleKeys(leftOverride.keys, p, tPos, tQ);
        else sampleGrip(offhandGrip, s, -gait, tPos, tQ);
        if (!atk && !s.dash && !showingWeapon) { sinkWithGuard(tPos); if (twinStride) strideCarry(tPos, tQ, 1, phase, L.move, L.runW); }
        tPos.y *= ky;
        katanaAnimation.blendWeapon(tPos, tQ, s, atk?.draw ? rest : offhandGrip.idle, ky, true);
      }
      if (s.fall) {
        tPos.lerp(wristTarget.set(.53, .86, -.07), s.fall);
        tQ.slerp(swQ.setFromAxisAngle(AX_X, Math.PI / 2), s.fall);
      }
      recoilGrip(s.impact, tPos, tQ);
      if (previousForm !== 'dual') { leftGrip.copy(tPos); offhand.quaternion.copy(tQ); }
      offhand.position.copy(leftGrip.lerp(tPos, k));
      if (jin) {
        if (!wasJin || previousForm !== form) jinLeftRotation.copy(tQ);
        jinLeftRotation.slerp(tQ, k);
        offhand.quaternion.copy(jinLeftRotation.normalize());
      } else offhand.quaternion.slerp(tQ, k);
      offhand.updateMatrixWorld(true);
    }

    body.getWorldQuaternion(bq);
    const leftWeapon = form === 'dual' ? offhand : katana;
    if (mount) {
      if (showingWeapon) showGauntlets(katana, offhand, ky);
      fitRight(katana, 0, POLE_R, mount);
      fitLeft(offhand, 0, POLE_L, mount);
    } else if (s.fall) {
      gripWeaponHand(B.RightArm, B.RightForeArm, B.RightHand, katana, 0, rightPalm, POLE_R, rightHandData, 1);
      if (form === 'dual') gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, offhand, 0, leftPalm, POLE_L, leftHandData, 1);
      else {
        body.localToWorld(wristTarget.set(.61, .99, -.08));
        ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, wristTarget, pole.copy(POLE_L).applyQuaternion(bq), s.fall);
      }
    } else if (xiaSword) {
      if (form === 'dual') {
        fitXiaBlade(katana,mainHand);
        fitXiaBlade(offhand,secondHand);
      } else fitXiaBlade(katana,bothHands,.06,form === 'katana' ? -.065 : -.11);
    } else if (showingWeapon) {
      const [rightZ, leftZ] = previewGripOffsets[form];
      rigFromWorld.copy(rig.holder.matrixWorld).invert();
      if (fittedHands) fitRight(katana,rightZ,POLE_R);
      else showRightHand(katana, rightZ);
      if (fittedHands && form === 'dual') fitLeft(offhand,leftZ,POLE_L);
      else showLeftHand(leftWeapon, leftZ);
    } else if (jin) {
      const dual = form === 'dual';
      const cutWeight = Math.sin(p * Math.PI);
      const correction = s.portrait ? 1 : (0.94 - L.move * (0.24 - cutWeight * 0.20)) * (1 - 0.94 * jinCarryWeight);
      const squeeze = .969 + .031 * cutWeight;
      const rollStep = dt * 4;
      const elbowWidth = dual ? 1 - 0.55 * (s.dash ? 1 : L.move) * (1 - cutWeight) : 1;
      jinCarryElbow.copy(jinElbowR).x *= elbowWidth;
      fitRight(katana,dual ? 0 : .02,jinCarryElbow);
      if (dual) {
        jinCarryElbow.copy(jinElbowL).x *= elbowWidth;
        gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, offhand, 0, leftPalm, jinCarryElbow,
          leftHandData, correction, true, s.portrait ? undefined : squeeze, rollStep);
        guideJinElbow(B.LeftArm, B.LeftForeArm);
        if (jinCarryWeight > 0.001) carryJinBlade(B.LeftForeArm, B.LeftHand, offhand, leftPalm, leftHandData, 0);
      } else {
        // both hands on the hilt for every cut; the free hand only while the blade is carried
        leftW += ((atk ? 1 : 0) - leftW) * (1 - Math.exp(-dt * 18));
        const freeHand = jinFreeHand(s, phase, L.move, L.runW, wristTarget);
        if (s.portrait) freeHand.set(.286,1.012,.118);
        freeHand.y *= ky;
        body.localToWorld(freeHand);
        const leftGuide = (s.portrait ? 1 : 0.89 - L.move * 0.25) * (1 - jinCarryWeight) * (1 - leftW);
        if (leftGuide > 0.001) ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, freeHand, pole.copy(jinElbowL).applyQuaternion(bq), leftGuide);
        guideJinElbow(B.LeftArm, B.LeftForeArm);
        // Relax from index to pinky, with the thumb resting against the first phalanx.
        B.LeftHand.quaternion.slerp(relaxedLeft, .8 - .4 * L.move);
        const curl = .61 + L.move * .08;
        leftHandData.fingers.forEach(({ joint, rest, jinClosed }, i) => {
          const weight = i >= 12 ? .53 : curl + .067 * Math.floor(i / 3);
          joint.quaternion.slerpQuaternions(rest, jinClosed, weight);
        });
        if (leftW > 0.01) gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, katana, JIN_LEFT_GRIP_Z,
          leftPalm, jinElbowL, leftHandData, leftW);
      }
      if (dual) leftW = 0;
    } else if (tailoredOutfit?.armorFit && form === 'katana') {
      seatArmoredSword(dt);
      // The katana is held with both hands: the rear hand closes below the lead one, and only
      // lets go to swing free while dashing.
      leftW += ((s.dash && !atk ? 0 : 1) - leftW) * (1 - Math.exp(-dt * 18));
      if (leftW < 0.99) {
        const freeHand = jinFreeHand(s, phase, L.move, L.runW, wristTarget);
        freeHand.y *= ky;
        body.localToWorld(freeHand);
        ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, freeHand, pole.copy(jinElbowL).applyQuaternion(bq), 0.62 * (1 - leftW));
        for (const { joint, rest, closed } of leftHandData.fingers) joint.quaternion.slerpQuaternions(rest, closed, 0.31);
      }
      if (leftW > 0.01) gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, katana, -0.072, leftPalm, jinElbowL, leftHandData, leftW);
    } else if (form === 'dual') {
      // while Lumen walks the elbows tuck in and travel with the hands, so the whole arm swings from the shoulder
      const swingW = twinStride && !atk && !s.dash && !showingWeapon ? L.move : 0;
      const elbowFor = (pole: THREE.Vector3, base: THREE.Vector3, side: number) => swingW > 0.001
        ? pole.copy(base).setX(base.x * (1 - 0.45 * swingW)).setZ(base.z + Math.sin(phase) * -side * swingW * 0.75).normalize()
        : base;
      if (fittedHands) fitRight(katana,0,elbowFor(strideElbowR,POLE_R,-1));
      else gripWeaponHand(B.RightArm, B.RightForeArm, B.RightHand, katana, 0, rightPalm, elbowFor(strideElbowR, POLE_R, -1), rightHandData, 1, true);
      gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, offhand, 0, leftPalm, elbowFor(strideElbowL, POLE_L, 1), leftHandData, 1, true);
    } else {
      const rightGripZ = form === 'katana' ? (atk ? 0.065 : 0.048) : form === 'rapier' ? 0.02 : 0.04;
      const leftGripZ = leftGripOffset(form, katana.position.z);
      const pinRight = form === 'katana' && !atk;
      if (fittedHands) fitRight(katana,rightGripZ,POLE_R);
      else gripWeaponHand(B.RightArm, B.RightForeArm, B.RightHand, katana, rightGripZ, rightPalm, POLE_R, rightHandData, 1, pinRight);
      leftW += ((atk || grip || (form === 'katana' && !s.dash) ? 1 : 0) - leftW) * (1 - Math.exp(-dt * 18));
      if (grip || leftW > 0.01) {
        gripWeaponHand(B.LeftArm, B.LeftForeArm, B.LeftHand, leftWeapon, leftGripZ, leftPalm, POLE_L, leftHandData, grip ? 1 : leftW, false);
      }
    }
    previousForm = form;
    wasJin = !!jin;

    if(scarf.visible) simulateScarf(dt, t);
    else scarfInit=false;
    simulateRobe(dt);
    // hair sways in the wind
    for (const g of kusa) g.rotation.x = -0.2 - Math.abs(Math.sin(t * 9)) * 0.08 * m;
    tabard.rotation.x = -0.3 - (0.12 + 0.18 * L.runW) * L.move * Math.abs(Math.sin(TAU * loco.phase)) + 0.02 * Math.sin(t * 1.7);
  }
  return { root, body, update, katana, offhand, realistic: true, fitOutfit(fitted, jin) {
    rig.skinned.geometry = jin ? jinHands : fitted ? outfitBody : travelBody;
    scarfInit = false;
    robe.resetDrape();
    hoodTail.resetDrape();
    for(const sleeve of sleeves) sleeve.cloth.resetDrape();
  } };
}

// ------------------------------------------------------------ oni warrior
let clubGeometry: THREE.CylinderGeometry | undefined;
let studGeometry: THREE.ConeGeometry | undefined;
const oniMats = {
  fang: weather(new THREE.MeshStandardMaterial({ color: 0xece2cc, roughness: 0.5 }), 'bone', { scale: 50 }),
  hair: weather(new THREE.MeshStandardMaterial({ color: 0x0c0b0d, roughness: 1 }), 'cloth', { scale: 30, grime: 0.2 }),
  // blackened, pitted iron: half metal so the forge scale and the rust read even without a reflection to show
  club: weather(new THREE.MeshStandardMaterial({ color: 0x3d3935, metalness: 0.5, roughness: 0.72 }), 'metal', { scale: 22, wear: 0.26, grime: 0.6 }),
  stud: weather(new THREE.MeshStandardMaterial({ color: 0x8a8a92, metalness: 0.9, roughness: 0.35 }), 'metal', { scale: 30 }),
  rope: weather(new THREE.MeshStandardMaterial({ color: 0x9a8352, roughness: 1 }), 'cloth', { scale: 18 }),
  /** the oni's own fittings: old tarnished brass, not the hero's polished gold */
  gold: weather(new THREE.MeshStandardMaterial({ color: 0xc29a52, metalness: 0.88, roughness: 0.42 }), 'metal', { scale: 30, under: 0xfff0c0, grime: 0.55 })
};
const bowMats = {
  wood: weather(new THREE.MeshStandardMaterial({ color: 0x3e2516, roughness: 0.7 }), 'wood', { scale: 14 }),
  string: new THREE.MeshBasicMaterial({ color: 0xd8d0b8 }),
  steel: weather(new THREE.MeshStandardMaterial({ color: 0xb4b6bc, metalness: 0.9, roughness: 0.3 }), 'metal', { scale: 22, grime: 0.25, wear: 0.3, under: 0xe8e8e8 })
};

// the colossal bosses' blades: dark forged steel, its edge worn bright
let bossSteelMat: THREE.Material | null = null;
function bossSteel() {
  if (!bossSteelMat) {
    bossSteelMat = weather(new THREE.MeshPhysicalMaterial({ color: 0x303237, metalness: 0.95, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
      'metal', { scale: 26, wear: 0.34, under: 0xb4b8c0, grime: 0.6, mottle: 0.5 });
    bossSteelMat.userData.titanSurface = true;
  }
  return bossSteelMat;
}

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

export function createOniWarrior(gltf: GLTF, look: OniLook, boss = false, elite = false): EnemyModel {
  const big = look.big, mMask = oniMask(look.mask), mEye = oniEye(look.eye ?? 0xffd040);
  mMask.userData.asciiSkin = true;   // the carved demon face draws with round letters
  const rig = prepareRig(gltf, look.tint);
  const { root, B, P, side, attach, act, mixer } = rig;
  const head = P('Head'), top = P('HeadTop_End'), hips = P('Hips'), neck = P('Neck');
  const rHand = P('RightHand'), rArm = P('RightArm'), lArm = P('LeftArm');
  // ---- hands that hold: the palm's centre (between the knuckles and the thumb pad, as the samurai's grip), the
  // fist's tunnel (index → pinky) and the finger curls. The weapons sit in the palm instead of at the wrist bone.
  const palmOf = (pre: 'Left' | 'Right') => P(`${pre}HandMiddle1`).lerp(P(`${pre}HandRing1`), 0.35).lerp(P(`${pre}HandThumb2`), 0.28);
  const rPalmShift = palmOf('Right').sub(rHand);
  /** the point of the weapon (its own space) the left hand takes for two-handed blows, and the weapon's long axis */
  let weaponObj: THREE.Object3D | null = null, leftGrip: THREE.Vector3 | null = null;
  const resources = actorResources();
  // SkeletonUtils.clone gives each fighter its own bone texture.
  resources.add(rig.skinned.skeleton);
  let studs: THREE.InstancedMesh | undefined, clubParts: THREE.Group | undefined;
  const weaponAxis = new V(0, 0, 1);
  const gripRight = (obj: THREE.Object3D, left: THREE.Vector3 | null, axis: THREE.Vector3) => {
    resources.equipment(obj, clubGeometry);
    obj.position.add(rPalmShift);
    attach('RightHand', obj);
    weaponObj = obj; leftGrip = left; weaponAxis.copy(axis);
  };
  const sw = Math.abs(lArm.x - rArm.x) / 2;

  // demon skin on the arms and chest, a tiger-skin loincloth, hakama in the oni's own colour
  const skinC = new THREE.Color(look.mask).multiplyScalar(0.92), legC = new THREE.Color(look.tint).multiplyScalar(1.8);
  // the colossal bosses: charred skin veined with their light, heavy dark cloth, leather bindings (boss-art.ts)
  const pal = bossPalette(look), kit = bossKit(look);
  const lift = (c: number, to: number, k: number) => new THREE.Color(c).lerp(new THREE.Color(to), k).getHex();
  paintBody(rig.skinned.material, pal
    ? { kind: 'oni', skin: pal.skin, hakama: lift(pal.cloth, pal.edge, 0.14), trim: pal.metal, under: lift(pal.leather, pal.edge, 0.25), wrap: pal.leather, glow: look.eye ?? 0xff5020, plate: titanPlated(look) }
    : look.neonTrim !== undefined
    ? { kind: 'oni', skin: 0x0a0d14, hakama: 0x05060a, trim: look.neonTrim, under: 0x0e131e, wrap: 0x06080e }
    : { kind: 'oni', skin: skinC.getHex(), hakama: legC.getHex(), trim: 0xc09a50, under: 0xd99a2b, wrap: 0x2c2422 });
  if (pal) rig.skinned.material.userData.titanSurface = true;
  const { head: mask, chest, belt, backDrums, backCape } = oniCostume(look, boss || elite);
  const headSize = top.y - head.y;
  if (boss || elite) {
    fitLordMask(mask, head, headSize, sw * 2, look.colossal ? 'titan' : 'warrior');
    mask.name = 'lord-mask'; chest.name = 'lord-chest'; belt.name = 'lord-belt';
    if (!look.colossal) for (const limb of ['LeftLeg', 'RightLeg']) {
      const socket = new THREE.Group();
      socket.name = 'lord-' + limb;
      socket.position.copy(P(limb));
      attach(limb, socket);
    }
  } else {
    mask.scale.setScalar(headSize / 0.215 * 0.86 * (titanPlated(look) ? 0.8 : 1));
    mask.position.set(head.x, head.y + headSize * 0.4, head.z + 0.01);
  }
  attach('Head', mask);

  if (backDrums) chest.add(backDrums);
  if (backCape) chest.add(backCape);
  wakeHalos(mask); wakeHalos(chest);   // the floating regalia of the colossal bosses are glyph clouds (boss-fx.ts)
  // the back banners hang as real cloth (cloth.ts, as the ronin's robe): each rigid panel of the costume is
  // swapped for a sheet of the same shape and material, pinned along its top edge, swinging with the body,
  // trailing in turns and pushed aside by the legs and the armoured torso
  const capeCloths: HangingCloth[] = [];
  if (backCape && look.colossal) {
    // the titans: one wide cloak across the shoulders instead of the stiff panels, falling free, flaring towards a
    // torn hem, trailing the turns and stirred by a breeze (the panels' merged sheets swung as two planks)
    const strips = backCape.children.filter(o => (o as THREE.Mesh).isMesh) as THREE.Mesh[];
    const src = (strips.find(s => kit && s.material === kit.cloth) ?? strips[0]).material as THREE.Material;
    const mat = rewear(src.clone());
    mat.side = THREE.DoubleSide; mat.userData.glyphRest = true;
    for (const s of strips) backCape.remove(s);
    const COLS = 11, ROWS = 10, W = 0.5, LEN = 1.12;
    const hem = Array.from({ length: COLS }, (_, i) => {
      const r = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
      return 1 - 0.14 * (r - Math.floor(r)) - (i % 2 ? 0.05 : 0);
    });
    const cloak = new HangingCloth({
      cols: COLS, rows: ROWS, closed: false, material: mat, gravity: 10, drape: 2.2, drapeMoving: 1.6, drag: 1.5, flutter: 1.6, ceiling: true,
      rest: (i, j, out) => {
        const u = i / (COLS - 1) - 0.5, k = j / ROWS;
        const half = W * 0.5 * (1 + 0.42 * k);                          // flares towards the hem
        const y = -0.03 - LEN * k * hem[i];
        // round over the back, falling a touch behind, gathered in deep folds that open towards the hem
        const z = -0.2 - 0.07 * (1 - 4 * u * u) - LEN * k * 0.16 - 0.045 * Math.sin(u * Math.PI * 5 + 0.6) * (0.25 + 0.75 * k);
        return out.set(u * 2 * half, y, z);
      }
    });
    cloak.mesh.name = 'cape-cloth';
    backCape.add(cloak.mesh);
    capeCloths.push(cloak);
  } else if (backCape && !look.shadowBond) {
    const strips = backCape.children.filter(o => (o as THREE.Mesh).isMesh) as THREE.Mesh[];
    for (const strip of strips) {
      const geo = strip.geometry as THREE.BufferGeometry;
      geo.computeBoundingBox();
      const bb = geo.boundingBox!, w = bb.max.x - bb.min.x, len = bb.max.y - bb.min.y;
      strip.updateMatrix();
      const m = strip.matrix.clone(), COLS = 4, ROWS = 6;
      const mat = rewear((strip.material as THREE.Material).clone());
      mat.side = THREE.DoubleSide; mat.userData.glyphRest = true;
      const cloth = new HangingCloth({
        cols: COLS, rows: ROWS, closed: false, material: mat, gravity: 9, drape: 7, drapeMoving: 2.5, drag: 2,
        rest: (i, j, out) => {
          const u = i / (COLS - 1) - 0.5, k = j / ROWS;
          const half = w * 0.5 * (1 + 0.28 * Math.sin(Math.PI * k * 0.8)) * (1 - 0.12 * k);
          // the tip is cut in a shallow V, as the panel's shape
          const y = -len * k + len * 0.14 * Math.pow(k, 4) * (1 - Math.abs(u) * 2);
          return out.set(u * 2 * half, y, 0).applyMatrix4(m);
        }
      });
      cloth.mesh.name = 'cape-cloth';
      backCape.add(cloth.mesh);
      backCape.remove(strip);
      capeCloths.push(cloth);
    }
  }
  const capeCaps = {
    lThigh: { a: new V(), b: new V(), r: 0.14 }, rThigh: { a: new V(), b: new V(), r: 0.14 },
    lShin: { a: new V(), b: new V(), r: 0.12 }, rShin: { a: new V(), b: new V(), r: 0.12 },
    torso: { a: new V(), b: new V(), r: 0.25 }
  } satisfies Record<string, Capsule>;
  const capeCapList = Object.values(capeCaps), capeR = capeCapList.map(c => c.r);
  function simulateCape(dt: number, moving: number) {
    if (!capeCloths.length) return;
    const sc = root.scale.x || 1, wp = (n: string, out: THREE.Vector3) => B[n].getWorldPosition(out);
    wp('LeftUpLeg', capeCaps.lThigh.a); wp('LeftLeg', capeCaps.lThigh.b); wp('RightUpLeg', capeCaps.rThigh.a); wp('RightLeg', capeCaps.rThigh.b);
    wp('LeftLeg', capeCaps.lShin.a); wp('LeftFoot', capeCaps.lShin.b); wp('RightLeg', capeCaps.rShin.a); wp('RightFoot', capeCaps.rShin.b);
    wp('Hips', capeCaps.torso.a); wp('Neck', capeCaps.torso.b);
    capeCapList.forEach((c, i) => { c.r = capeR[i] * sc; });
    for (const c of capeCloths) c.update(dt, moving, capeCapList, root.position.y + 0.03 * sc);
  }
  chest.scale.set(sw / 0.2, 1, Math.max(0.96, sw / 0.2));
  chest.position.set(neck.x, neck.y - 0.04, neck.z);
  attach('Spine2', chest);
  belt.scale.set(sw / 0.2, 1, sw / 0.2);
  belt.position.set(hips.x, hips.y + 0.03, hips.z);
  attach('Hips', belt);

  // a particle flame licking along the weapon of major & colossal bosses (blazes on windup & strike)
  let weaponFlame: WeaponFlame | null = null, bladeTrail: BladeTrail | null = null;
  /** edge: the cutting edge (weapon space) the colossal boss's trail is swept from, when it is not the burning length */
  const makeWeaponGlow = (parent: THREE.Object3D, len: number, y: number, z: number, rotX = 0, radius = 0, edge?: [THREE.Vector3, THREE.Vector3], x = 0) => {
    const dir = new V(0, Math.cos(rotX), Math.sin(rotX)).multiplyScalar(len / 2), mid = new V(x, y, z);
    // the bosses smoulder with fewer, finer tongues: the trail carries the blow, the fire only the threat
    if (look.big || look.colossal) weaponFlame = new WeaponFlame(parent, mid.clone().sub(dir), mid.clone().add(dir), look.eye ?? 0xffb84d,
      420, look.colossal ? 560 : 650, radius);
    if (!look.shadowBond && (look.weapon !== 'staff' || look.colossal)) {
      const [a, b] = edge ?? [mid.clone().sub(dir.clone().multiplyScalar(0.7)), mid.clone().add(dir)];
      bladeTrail = new BladeTrail(parent, root, a, b, big || boss ? look.eye ?? 0xffa139 : 0xff771e);
    }
  };

  if (look.weapon === 'club' || look.weapon === 'bigclub') {
    // kanabo (studded iron club) in the right hand
    const club = clubParts = new THREE.Group();
    clubGeometry ??= new THREE.CylinderGeometry(0.06, 0.03, 0.95, 10);
    mesh(clubGeometry, kit ? kit.armor : oniMats.club, club, 0, 0.42, 0);
    // Same local coordinates for the weathering shader, one draw for all
    // 48 studs in the colour, shadow and silhouette passes.
    studGeometry ??= new THREE.ConeGeometry(0.011, 0.03, 5);
    studs = new THREE.InstancedMesh(studGeometry, kit ? kit.metal : oniMats.stud, 48);
    const st = new THREE.Object3D();
    for (let r = 0; r < 6; r++) for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU + r * 0.4, y = 0.25 + r * 0.11, rad = 0.035 + (y / 0.95) * 0.028;
      st.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      st.lookAt(Math.cos(a) * 2, y, Math.sin(a) * 2); st.rotateX(Math.PI / 2);
      st.updateMatrix();
      studs.setMatrixAt(r * 8 + j, st.matrix);
    }
    club.add(studs);
    if (look.weapon === 'bigclub') club.scale.set(look.colossal ? 1.52 : 1.7, look.colossal ? 1.24 : 1.35, look.colossal ? 1.52 : 1.7);
    if (kit) {
      // forged iron bands, a leather grip, and the furnace showing through cracks between the studs
      for (const y of [0.2, 0.86]) mesh(new THREE.TorusGeometry(0.036 + y * 0.03, 0.009, 6, 16), kit.metal, club, 0, y, 0).rotation.x = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.034, 0.031, 0.2, 8), kit.leather, club, 0, 0.02, 0);
      for (let j = 0; j < 4; j++) {
        const a = j / 4 * TAU + 0.2, rad = 0.052;
        const crack = mesh(new THREE.BoxGeometry(0.006, 0.5, 0.006), mEye, club, Math.cos(a) * rad, 0.58, Math.sin(a) * rad);
        crack.rotation.set(Math.sin(a) * 0.032, 0, -Math.cos(a) * 0.032);
      }
      mesh(new THREE.CylinderGeometry(0.045, 0.062, 0.03, 10), kit.metal, club, 0, 0.9, 0);
    }
    makeWeaponGlow(club, 0.88, 0.55, 0, 0, 0.07);
    club.rotation.x = Math.PI / 2; // points forward from the fist
    club.position.set(rHand.x - side * 0.05, rHand.y - 0.02, rHand.z - 0.12);
    gripRight(club, new V(0, -0.02, 0), new V(0, 1, 0));
  } else if (look.weapon === 'spear') {
    // yari: a long shaft with a steel blade, held forward
    const yari = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.1, 6), kit ? kit.armor : bowMats.wood, yari, 0, 0.55, 0);
    mesh(new THREE.ConeGeometry(0.03, 0.28, 4), kit ? bossSteel() : bowMats.steel, yari, 0, 1.74, 0);
    mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), kit ? kit.metal : bowMats.steel, yari, 0, 1.6, 0);
    if (kit) {
      yari.scale.set(1.22, 1.0, 1.22);
      // a forged socket and collar, a leather grip, and light seeping along the four grooves of the head
      mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.12, 8), kit.metal, yari, 0, 1.54, 0);
      mesh(new THREE.TorusGeometry(0.03, 0.007, 5, 12), kit.metal, yari, 0, 1.6, 0).rotation.x = Math.PI / 2;
      for (const y of [-0.1, 0.42]) mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 6), kit.leather, yari, 0, y, 0);
      mesh(new THREE.ConeGeometry(0.026, 0.25, 4), mEye, yari, 0, 1.725, 0).rotation.y = Math.PI / 4;
      if (look.crown === 'warlord') for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.014, 0.12, 4), kit.metal, yari, s * 0.07, 1.64, 0).rotation.z = -s * 0.5;
    }
    makeWeaponGlow(yari, 1.1, 1.42, 0, 0, 0, [new V(0, 1.33, 0), new V(0, 1.88, 0)]);
    yari.rotation.x = Math.PI / 2;
    yari.position.set(rHand.x - side * 0.03, rHand.y, rHand.z);
    gripRight(yari, new V(0, 0.42, 0), new V(0, 1, 0));
  } else if (look.weapon === 'sword') {
    const sword = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.29, 8), kit ? kit.leather : oniMats.hair, sword).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 8), kit ? kit.metal : look.neonTrim !== undefined ? oniMats.hair : oniMats.gold, sword, 0, 0, 0.15).rotation.x = Math.PI / 2;
    mesh(bladeGeometry(), kit ? bossSteel() : look.neonTrim !== undefined ? oniMats.club : MAT.steel, sword);
    if (big) sword.scale.set(look.colossal ? 1.62 : 1.6, look.colossal ? 1.62 : 1.6, look.colossal ? 1.75 : 1.7);
    if (kit) {
      // the odachi of a titan: a wrapped grip with iron bands and a heavy pommel, a solid forged guard,
      // and a single line of light along the fuller (two on the void sovereign's blade)
      for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.026, 0.0045, 4, 10), kit.metal, sword, 0, 0, -0.1 + i * 0.065);
      mesh(new THREE.SphereGeometry(0.032, 8, 6), kit.metal, sword, 0, 0, -0.155).scale.set(1, 1, 0.7);
      mesh(new THREE.TorusGeometry(0.068, 0.01, 6, 18), kit.metal, sword, 0, 0, 0.15);
      mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), kit.metal, sword, 0, 0, 0.18).rotation.x = Math.PI / 2;
      // the blade runs z 0.16 → 0.88, 8 mm thick: the line sits just proud of both faces, inside the outline
      mesh(new THREE.BoxGeometry(0.0096, 0.005, 0.5), mEye, sword, 0, 0.006, 0.47);
      if (look.neonTrim !== undefined) mesh(new THREE.BoxGeometry(0.0096, 0.003, 0.56), mEye, sword, 0, -0.006, 0.46);
    } else if (look.colossal) {
      // glowing cursed fuller & halo guard ring on the colossal odachi
      mesh(new THREE.TorusGeometry(0.092, 0.012, 6, 20), mEye, sword, 0, 0, 0.15).rotation.x = Math.PI / 2;
      mesh(new THREE.BoxGeometry(0.012, 0.016, 0.92), mEye, sword, 0, 0.012, 0.65);
      if (look.neonTrim !== undefined) {
        // twin blazing neon-cyan energy edges & second floating cyber ring
        mesh(new THREE.BoxGeometry(0.028, 0.008, 0.98), mEye, sword, 0, 0.024, 0.68);
        mesh(new THREE.TorusGeometry(0.125, 0.008, 6, 24), mEye, sword, 0, 0, 0.17).rotation.x = Math.PI / 2;
      }
    }
    if (kit) makeWeaponGlow(sword, 0.66, 0.006, 0.54, Math.PI / 2, 0, [new V(0, 0.0, 0.3), new V(0, 0.02, 0.88)]);
    else makeWeaponGlow(sword, 1.05, 0.02, 0.68, Math.PI / 2, 0, [new V(0, 0, .24), new V(0, .02, .88)]);
    sword.position.copy(rHand);
    gripRight(sword, new V(0, 0, -0.11), new V(0, 0, 1));
  } else if (look.weapon === 'staff') {
    const staff = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.65, 8), kit ? kit.armor : bowMats.wood, staff, 0, 0, 0.22).rotation.x = Math.PI / 2;
    if (kit) {
      // a forged crook: a silver ring cradling a long crystal, held by four claws of ice
      staff.scale.setScalar(1.18);
      mesh(new THREE.TorusGeometry(0.09, 0.016, 8, 20), kit.metal, staff, 0, 0, 1.08).rotation.y = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.1, 8), kit.metal, staff, 0, 0, 0.99).rotation.x = Math.PI / 2;
      mesh(new THREE.OctahedronGeometry(1, 0), mEye, staff, 0, 0, 1.09).scale.set(0.034, 0.034, 0.1);
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU + Math.PI / 4;
        const claw = mesh(new THREE.ConeGeometry(0.014, 0.16, 5), kit.ice ?? kit.metal, staff, Math.cos(a) * 0.05, Math.sin(a) * 0.05, 1.1);
        claw.rotation.set(Math.PI / 2 - Math.sin(a) * 0.35, 0, 0); claw.rotateZ(Math.cos(a) * 0.35);
      }
      for (const z of [0.3, 0.55]) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), kit.leather, staff, 0, 0, z).rotation.x = Math.PI / 2;
      makeWeaponGlow(staff, 0.95, 0, 1.08, Math.PI / 2, 0, [new V(0, 0, 0.95), new V(0, 0, 1.2)]);
    } else {
      mesh(new THREE.TorusGeometry(0.095, 0.015, 6, 16), oniMats.gold, staff, 0, 0, 1.08).rotation.y = Math.PI / 2;
      mesh(new THREE.OctahedronGeometry(0.075), mEye, staff, 0, 0, 1.08);
    }
    staff.position.copy(rHand);
    gripRight(staff, new V(0, 0, 0.4), new V(0, 0, 1));
  } else if (look.weapon === 'scythe' && kit && look.crown === 'monarch') {
    // the monarch's great axe: a long black haft bound in leather and ringed with light, a forged socket with a
    // crown spike, and a huge crescent head of violet fire set in a black iron langet
    const axe = new THREE.Group(), fireLight = oniEye(0xe2a4ff), fireDeep = oniEye(0x9b4dff);
    mesh(new THREE.CylinderGeometry(0.026, 0.032, 2.0, 10), kit.armor, axe, 0, 0.36, 0);
    for (const y of [-0.08, 0.5]) mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.18, 10), kit.leather, axe, 0, y, 0);
    for (const y of [0.18, 0.78, 0.98]) mesh(new THREE.TorusGeometry(0.031, 0.006, 5, 14), mEye, axe, 0, y, 0).rotation.x = Math.PI / 2;
    mesh(new THREE.ConeGeometry(0.034, 0.16, 6), kit.metal, axe, 0, -0.72, 0).rotation.x = Math.PI;
    mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.36, 8), kit.metal, axe, 0, 1.22, 0);
    mesh(new THREE.ConeGeometry(0.032, 0.24, 6), kit.metal, axe, 0, 1.52, 0);
    const head = grp(axe, 0, 1.22, 0);
    const blade = new THREE.Shape();
    blade.moveTo(0.03, 0.1);
    blade.quadraticCurveTo(0.17, 0.15, 0.31, 0.34);
    blade.quadraticCurveTo(0.53, 0.1, 0.48, -0.14);
    blade.quadraticCurveTo(0.45, -0.3, 0.29, -0.4);
    blade.quadraticCurveTo(0.17, -0.18, 0.03, -0.1);
    blade.closePath();
    const ext = (sh: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1, curveSegments: 14 });
    mesh(ext(blade, 0.02), fireLight, head, 0, 0, -0.01);
    // the deep violet heart of the blade and its dark cracks, proud of both faces
    const heart = new THREE.Shape();
    heart.moveTo(0.06, 0.06); heart.quadraticCurveTo(0.17, 0.1, 0.25, 0.2); heart.quadraticCurveTo(0.36, 0.02, 0.33, -0.12);
    heart.quadraticCurveTo(0.3, -0.24, 0.23, -0.27); heart.quadraticCurveTo(0.15, -0.12, 0.06, -0.06); heart.closePath();
    for (const z of [-0.018, 0.016]) mesh(new THREE.ShapeGeometry(heart, 12), fireDeep, head, 0, 0, z).rotation.y = z < 0 ? Math.PI : 0;
    for (const [x, y, a, l] of [[0.2, 0.05, 0.5, 0.12], [0.27, -0.1, -0.4, 0.1], [0.16, -0.08, 0.9, 0.07]]) {
      for (const z of [-0.02, 0.018]) mesh(new THREE.BoxGeometry(l, 0.006, 0.003), kit.armor, head, x, y, z).rotation.z = a;
    }
    const langet = new THREE.Shape();
    langet.moveTo(0.02, 0.13); langet.lineTo(0.13, 0.08); langet.lineTo(0.15, -0.09); langet.lineTo(0.02, -0.14); langet.closePath();
    mesh(ext(langet, 0.034), kit.metal, head, 0, 0, -0.017);
    // the back spike, a hooked fang of black iron
    const fang = new THREE.Shape();
    fang.moveTo(-0.02, 0.06); fang.quadraticCurveTo(-0.14, 0.04, -0.22, -0.08); fang.quadraticCurveTo(-0.12, -0.02, -0.02, -0.06); fang.closePath();
    mesh(ext(fang, 0.024), kit.armor, head, 0, 0, -0.012);
    axe.scale.set(1.14, 1.12, 1.14);
    makeWeaponGlow(axe, 0.62, 1.2, 0, 0, 0.05, [new V(0.3, 0.82, 0), new V(0.3, 1.56, 0)], 0.36);
    axe.position.copy(rHand);
    axe.rotation.x = Math.PI / 2;
    gripRight(axe, new V(0, 0.42, 0), new V(0, 1, 0));
  } else if (look.weapon === 'scythe') {
    const scythe = kit ? new THREE.Group() : oniScythe();
    if (kit) {
      // the storm reaper: a dark shaft with leather grips and iron collars, a forged blade whose cutting edge glows
      mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.78, 8), kit.armor, scythe, 0, 0.42, 0);
      for (const y of [0.0, 0.55]) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), kit.leather, scythe, 0, y, 0);
      mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.16, 8), kit.metal, scythe, 0, 1.3, 0);
      mesh(new THREE.ConeGeometry(0.03, 0.12, 6), kit.metal, scythe, 0, -0.52, 0).rotation.x = Math.PI;
      const blade = new THREE.Shape();
      blade.moveTo(-0.035, 0); blade.quadraticCurveTo(0.42, 0.13, 0.70, -0.32); blade.quadraticCurveTo(0.39, -0.12, -0.035, -0.12); blade.closePath();
      mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.022, bevelEnabled: false, curveSegments: 12 }), bossSteel(), scythe, 0, 1.38, 0);
      const edge = new THREE.Shape();
      edge.moveTo(0.70, -0.32); edge.quadraticCurveTo(0.39, -0.12, 0.0, -0.12); edge.lineTo(0.0, -0.106); edge.quadraticCurveTo(0.385, -0.105, 0.686, -0.305); edge.closePath();
      mesh(new THREE.ExtrudeGeometry(edge, { depth: 0.026, bevelEnabled: false, curveSegments: 12 }), mEye, scythe, 0, 1.38, -0.002);
      mesh(new THREE.BoxGeometry(0.05, 0.13, 0.034), kit.metal, scythe, 0.0, 1.33, 0.011);
      scythe.scale.set(1.12, 1.1, 1.12);
    }
    makeWeaponGlow(scythe, 0.95, 1.32, 0, 0, 0, [new V(0.05, 1.27, 0.011), new V(0.66, 1.08, 0.011)]);
    scythe.position.copy(rHand);
    scythe.rotation.x = Math.PI / 2;
    gripRight(scythe, new V(0, 0.42, 0), new V(0, 1, 0));
  } else if (look.weapon === 'drum') {
    const drum = oniDrum(mMask);
    drum.position.set(hips.x, hips.y + 0.12, hips.z + 0.34);
    resources.equipment(drum);
    attach('Spine', drum);
    const stick = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.027, 0.019, 0.63, 9), bowMats.wood, stick, 0, 0, 0.20).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.065, 8, 6), oniMats.gold, stick, 0, 0, 0.52);
    stick.position.copy(rHand);
    gripRight(stick, null, new V(0, 0, 1));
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
    resources.equipment(quiver);
    attach('Spine2', quiver);
  }
  let shield: THREE.Group | undefined;
  if (look.shield) {
    shield = new THREE.Group();
    const forearm = P('LeftForeArm');
    if (kit) {
      // the war god's shield: a gilded octagon framing a dark lacquered face, a heavy boss and a ring of studs
      const plate = mesh(new THREE.CylinderGeometry(0.33, 0.3, 0.06, 8), kit.metal, shield);
      plate.rotation.x = Math.PI / 2; plate.scale.z = 1.1;
      mesh(new THREE.CircleGeometry(0.27, 8), kit.armor, shield, 0, 0, 0.032).scale.y = 1.1;
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) / 8 * TAU;
        mesh(new THREE.SphereGeometry(0.018, 6, 4), kit.metal, shield, Math.cos(a) * 0.235, Math.sin(a) * 0.235 * 1.1, 0.036);
      }
      mesh(new THREE.SphereGeometry(0.075, 12, 8), kit.metal, shield, 0, 0, 0.036).scale.z = 0.55;
      mesh(new THREE.OctahedronGeometry(0.026), mEye, shield, 0, 0, 0.078).scale.set(0.8, 1.2, 0.5);
    } else {
      const plate = mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.075, 8), mMask, shield);
      plate.rotation.x = Math.PI / 2;
      plate.scale.z = 1.1;
      mesh(new THREE.CircleGeometry(0.29, 8), MAT.iron, shield, 0, 0, 0.04).scale.y = 1.1;
      mesh(new THREE.SphereGeometry(0.085, 12, 8), oniMats.gold, shield, 0, 0, 0.046).scale.z = 0.6;
    }
    shield.position.set(forearm.x, forearm.y, forearm.z + 0.16);
    resources.equipment(shield);
    attach('LeftForeArm', shield);
  }

  const ring = warningDisc(0xff3020);
  finish(rig);
  ring.position.y = 0.05; root.add(ring);
  // the weapons are all built pointing ahead (+z) in bind pose: remember that direction in the hand's own frame
  const bladeLocal = new V(0, 0, 1).applyQuaternion(B.RightHand.getWorldQuaternion(new Q()).invert());
  const bladeCur = new V(), bladeWant = new V(), handQ = new Q();
  root.updateMatrixWorld(true);
  const fingerCurl = (pre: 'Left' | 'Right') => {
    const flex = new V(0, 0, 1), oppose = new V(0, pre === 'Left' ? 1 : -1, 0);
    const out: { joint: THREE.Object3D; closed: THREE.Quaternion }[] = [];
    for (const digit of ['Index', 'Middle', 'Ring', 'Pinky']) [1.05, 1.15, 0.72].forEach((a, i) => {
      const joint = B[`${pre}Hand${digit}${i + 1}`];
      if (joint) out.push({ joint, closed: joint.quaternion.clone().multiply(new Q().setFromAxisAngle(flex, a)) });
    });
    [0.72, 0.38].forEach((a, i) => {
      const joint = B[`${pre}HandThumb${i + 1}`];
      if (joint) out.push({ joint, closed: joint.quaternion.clone().multiply(new Q().setFromAxisAngle(oppose, a)) });
    });
    return out;
  };
  const rightFingers = fingerCurl('Right'), leftFingers = fingerCurl('Left');
  const closeHand = (fingers: ReturnType<typeof fingerCurl>, w: number) => {
    if (w <= 0.001) return;
    for (const { joint, closed } of fingers) joint.quaternion.slerp(closed, Math.min(1, w));
  };
  // the left fist, in the left hand's own frame: where its palm is and which way its tunnel runs
  const lHandQi = B.LeftHand.getWorldQuaternion(new Q()).invert();
  const lPalmLocal = B.LeftHand.worldToLocal(palmOf('Left'));
  const lTunnelLocal = P('LeftHandIndex1').sub(P('LeftHandPinky1')).normalize().applyQuaternion(lHandQi);
  const lTunnel = new V(), axisW = new V(), gripPt = new V(), palmW = new V(), keyL = new V();
  let gripW = 0;
  const twoHanded = ['sword', 'club', 'bigclub', 'spear', 'staff', 'scythe'].includes(look.weapon ?? '') && !look.shield;
  /** the left hand takes the weapon at its grip: reach, turn the fist along the shaft, then correct for the palm */
  function gripLeft(w: number, poleV: THREE.Vector3) {
    const wo = weaponObj;
    if (!wo || !leftGrip) return;
    wo.updateWorldMatrix(true, false);
    gripPt.copy(leftGrip).applyMatrix4(wo.matrixWorld);
    axisW.copy(weaponAxis).transformDirection(wo.matrixWorld);
    tgt.copy(keyL).lerp(gripPt, gripW);
    for (let pass = 0; pass < 2; pass++) {
      ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, poleV, w);
      lTunnel.copy(lTunnelLocal).applyQuaternion(B.LeftHand.getWorldQuaternion(handQ));
      rotateBoneTo(B.LeftHand, lTunnel.clone(), lTunnel.clone().lerp(axisW, gripW * w).normalize());
      // the IK places the wrist: shift the target by how far the palm still is from the grip
      B.LeftHand.updateWorldMatrix(true, false);
      palmW.copy(lPalmLocal).applyMatrix4(B.LeftHand.matrixWorld);
      tgt.addScaledVector(palmW.sub(gripPt), -gripW);
    }
  }

  ring.castShadow = false;
  resources.add(ring.material);
  for (const cloth of capeCloths) resources.add(cloth.mesh.geometry);

  const flashMats = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const originalGlow = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  root.traverse(obj => {
    const part = obj as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!part.isMesh || !('emissive' in part.material) || part.material === MAT.iron || part.material === MAT.hakama) return;
    let material = flashMats.get(part.material);
    if (!material) {
      material = rewear(part.material.clone());
      if(look.plated) material.userData.titanSurface = true;
      originalGlow.set(material,material.emissive.clone());
      flashMats.set(part.material, material);
      resources.add(material);
    }
    part.material = material;
  });
  if (!boss && !elite && !look.shadowBond) registerCostume(root, clubParts ? [mask, chest, belt, clubParts] : [mask, chest, belt], flashMats);
  // the colossal bosses wear the plate the heroes wear (hero-skin.ts): bound to this skeleton, forged in their
  // palette and veined with their light, which burns brighter with each phase and on every blow
  let plate: ReturnType<typeof titanSkin> = null;
  if ((pal && titanPlated(look)) || ((boss || elite) && !pal)) {
    root.updateMatrixWorld(true);
    plate = titanSkin(B, P, pal ? {
      armor: pal.armor, edge: lift(pal.metal, pal.edge, 0.35), dark: pal.leather, glow: look.eye ?? 0xff5020,
      lumen: look.crown === 'monarch', width: look.crown === 'monarch' ? 1.17 : 1.1
    } : {
      armor: lift(look.tint, look.mask, .16), edge: lift(look.mask, 0xd9c9ad, .43),
      dark: lift(look.tint, 0x15121a, .7), glow: look.eye ?? 0xedb474, width: look.plated ? 1.13 : 1.02
    });
    if (plate) {
      rig.skinned.material.userData.bodyPaint.plate = true;
      root.add(plate.group);
      originalGlow.set(plate.material, plate.material.emissive.clone());
    }
  }
  // the monarch: its mane burns (live tongues over the carved fire) and black blades jut from its forearms
  let maneFlame: WeaponFlame | null = null;
  if (kit && look.crown === 'monarch') {
    maneFlame = new WeaponFlame(mask, new V(0, 0.2, -0.09), new V(0.05, 0.78, -0.28), look.eye ?? 0xd9a6ff, 700, 600, 0.13);
    for (const pre of ['Left', 'Right'] as const) {
      const fore = P(`${pre}ForeArm`), hand = P(`${pre}Hand`), s = Math.sign(fore.x) || 1, blades = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const at = fore.clone().lerp(hand, 0.2 + i * 0.25);
        const c = mesh(new THREE.ConeGeometry(0.022 - i * 0.003, 0.17 - i * 0.03, 5), kit.armor, blades, at.x, at.y + 0.05, at.z - 0.03);
        c.rotation.set(-0.5, 0, s * 1.15);   // swept back along the arm, towards the elbow
      }
      root.add(blades); blades.updateMatrixWorld(true);
      attach(`${pre}ForeArm`, blades);
    }
  }
  mangaFinish(root);
  const pole = new V(), bq = new Q(), tgt = new V(), axisX = new V(), axisY = new V(), axisZ = new V();
  let windW = 0, strikeW = 0, dazeW = 0, lookSm = 0, spinAng = 0, animT = Math.random() * 10;
  let hipDropSm = 0, hipTwistSm = 0, spineLagPitch = 0, spineLagTwist = 0, flinchW = 0, flinchDir = 1;
  let lastStyle: NonNullable<Parameters<EnemyModel['update']>[1]['style']> = 'overhead';
  const baseBodyY = rig.body.position.y;
  const hitFootR = new V(), hitFootL = new V(), hitFootQR = new Q(), hitFootQL = new Q(), hitFootParent = new Q();
  const smooth = (cur: number, dst: number, rate: number, dt: number) => cur + (dst - cur) * (1 - Math.exp(-dt * rate));
  const angWrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  // ---- locomotion, as the samurai's: Idle / Walk / Run blended by how fast the oni really moves over the
  // ground, and the legs driven by the distance covered (not by the clock) so the feet don't skate. Walk and
  // run are phase-aligned (same foot forward) so they cross-fade without scissoring. On top: a lean into
  // speeding up / braking, a bank into curves, small steps when turning on the spot and a soft heading lag.
  const WALK_STRIDE = 1.45, RUN_STRIDE = 2.75, WALK_OFF = 0.783, RUN_OFF = 0.75;
  for (const n of ['Walk', 'Run'] as const) if (act[n]) act[n].timeScale = 0;
  const loco = { init: false, px: 0, pz: 0, yaw: 0, lag: 0, spd: 0, acc: 0, turn: 0, phase: Math.random(), lean: 0, bank: 0, step: 0 };
  function locomotion(dt: number, gate: number, attacking: number) {
    const dts = Math.max(dt, 1e-4), sc = root.scale.x || 1;
    if (!loco.init) { loco.init = true; loco.px = root.position.x; loco.pz = root.position.z; loco.yaw = root.rotation.y; }
    // speed (in the oni's own units, so a giant takes giant strides), acceleration and turn rate
    let raw = Math.hypot(root.position.x - loco.px, root.position.z - loco.pz) / dts / sc;
    if (raw > 25) raw = loco.spd;                                   // spawn / teleport / skipped frames
    loco.px = root.position.x; loco.pz = root.position.z;
    raw *= gate;                                                   // a knock-back slide is not a walk
    const prev = loco.spd;
    loco.spd += (raw - loco.spd) * (1 - Math.exp(-dt * 10));
    loco.acc += ((loco.spd - prev) / dts - loco.acc) * (1 - Math.exp(-dt * 6));
    const dyaw = angWrap(root.rotation.y - loco.yaw); loco.yaw = root.rotation.y;
    loco.turn += (Math.abs(dyaw) > 1.5 ? 0 : dyaw / dts - loco.turn) * (1 - Math.exp(-dt * 10));
    loco.lag = angWrap(loco.lag + (Math.abs(dyaw) > 1.5 ? 0 : dyaw)) * Math.exp(-dt * (attacking > 0.3 ? 24 : look.colossal ? 7 : 12));

    const v = loco.spd, ss = (x: number) => x * x * (3 - 2 * x);
    let idleW = 1 - ss(clamp((v - 0.12) / 0.9, 0, 1));
    const runW = ss(clamp((v - 2.2) / 2.2, 0, 1));
    const stepT = clamp((Math.abs(loco.turn) - 1.0) / 3, 0, 1) * (1 - clamp(v / 1.2, 0, 1)) * gate;
    loco.step += (stepT - loco.step) * (1 - Math.exp(-dt * 10));
    idleW *= 1 - loco.step * 0.75;
    act.Idle?.setEffectiveWeight(idleW);
    act.Walk?.setEffectiveWeight(act.Walk ? (1 - idleW) * (1 - runW) : 0);
    act.Run?.setEffectiveWeight(act.Walk ? (1 - idleW) * runW : 1 - idleW);
    const stride = WALK_STRIDE + (RUN_STRIDE - WALK_STRIDE) * runW;
    const cps = Math.max(Math.min(v / stride, 2.6), loco.step * 1.5);
    loco.phase = (loco.phase + cps * dt) % 1;
    if (act.Walk) act.Walk.time = ((loco.phase + WALK_OFF) % 1) * act.Walk.getClip().duration;
    if (act.Run) act.Run.time = ((loco.phase + RUN_OFF) % 1) * act.Run.getClip().duration;
    const leanT = clamp(loco.acc * 0.02, -0.14, 0.18) + runW * 0.05;
    loco.lean += (leanT - loco.lean) * (1 - Math.exp(-dt * 7));
    const bankT = clamp(-loco.turn * Math.max(v, 1.2) * 0.02, -0.22, 0.22) * (1 - attacking);
    loco.bank += (bankT - loco.bank) * (1 - Math.exp(-dt * 8));
    return { idleW, runW, move: 1 - idleW };
  }

  // ---- the attack timeline (oni-motion.ts): u runs 0 → 0.5 over the wind-up, 0.5 → 0.75 over the
  // strike and 0.75 → 1 over a recovery the oni plays on its own after the blow
  let atkU = 1, atkW = 0, atkFrom = 1, wasWant = 0;
  let regalA = 0, regalV = 0;   // the spring of the back regalia (colossal bosses)
  const pose = emptyPose(), keyPose = emptyPose(), fromPose = emptyPose();
  const RECOVER_T = 0.45;

  // ---- combat footwork. In a fight the oni stands in a real stance instead of the idle clip's feet: wide base,
  // the lead (left) foot ahead and the rear foot back and turned out, knees bent, hips low and bladed. The soles
  // stay planted; when the oni drifts or turns, the foot that is furthest from its place takes a short step
  // (one foot at a time, lifting on the way). On a blow the lead foot steps in and back out (pose.step).
  const STANCE = [
    { x: side * (boss ? .23 : .17), z: boss ? .29 : .25, yaw: side * 0.12 },      // lead (left) foot
    { x: -side * (boss ? .25 : .2), z: boss ? -.29 : -.25, yaw: -side * 0.62 },    // rear (right) foot, turned out
  ];
  const feet = (['Left', 'Right'] as const).map((n, i) => ({
    up: B[`${n}UpLeg`], lo: B[`${n}Leg`], foot: B[`${n}Foot`], restY: P(`${n}Foot`).y,
    restQ: B[`${n}Foot`].getWorldQuaternion(new Q()), yawQ: new Q().setFromAxisAngle(UP, STANCE[i].yaw),
    pos: new V(), from: new V(), want: new V(), t: 1, on: false
  }));
  const footQ = new Q(), fwd = new V(), outward = new V(), kneePole = new V();
  const STEP_T = 0.2;
  function plantFeet(dt: number, w: number, step: number, lift: number) {
    const sc = root.scale.x || 1;
    if (w < 0.01) {
      // out of the fight the gait owns the legs: keep tracking where its feet are, to engage from there
      for (const f of feet) { f.foot.getWorldPosition(f.pos); f.t = 1; f.on = false; }
      return;
    }
    root.getWorldQuaternion(footQ);
    fwd.set(0, 0, 1).applyQuaternion(footQ);
    outward.set(side, 0, 0).applyQuaternion(footQ);
    const gy = root.position.y;
    for (const [i, f] of feet.entries()) {
      f.want.set(STANCE[i].x, 0, STANCE[i].z).multiplyScalar(sc).applyQuaternion(footQ).add(root.position);
      f.want.y = gy + f.restY * sc;
      if (!f.on) { f.pos.y = f.want.y; f.on = true; }
    }
    // the foot furthest from its place steps, unless the other one is already in the air
    if (feet.every(f => f.t >= 1)) {
      let worst = -1, err = 0.13 * sc;
      for (const [i, f] of feet.entries()) { const d = Math.hypot(f.pos.x - f.want.x, f.pos.z - f.want.z); if (d > err) { err = d; worst = i; } }
      if (worst >= 0) { const f = feet[worst]; f.from.copy(f.pos); f.t = 0; }
    }
    for (const [i, f] of feet.entries()) {
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / STEP_T);
        const e = f.t * f.t * (3 - 2 * f.t);
        f.pos.lerpVectors(f.from, f.want, e);
        f.pos.y = f.want.y + Math.sin(Math.PI * f.t) * 0.07 * sc;
      } else f.pos.y = f.want.y;
      tgt.copy(f.pos);
      if (i === 0) {
        tgt.addScaledVector(fwd, step * 0.26 * sc).addScaledVector(outward, step * 0.03 * sc);
        tgt.y += lift * sc;
      }
      // knees track over the toes
      kneePole.set(0, 0, 1).applyQuaternion(f.yawQ).applyQuaternion(footQ).addScaledVector(outward, i === 0 ? 0.25 : -0.35);
      ik2(f.up, f.lo, f.foot, tgt, kneePole, w);
      f.foot.parent!.getWorldQuaternion(hitFootParent).invert();
      f.foot.quaternion.slerp(hitFootParent.multiply(footQ.clone().multiply(f.yawQ).multiply(f.restQ)), w);
      f.foot.updateMatrixWorld(true);
    }
  }
  let stanceW = 0;

  mixer.update(0);  // show the idle pose from the first visible frame
  function update(dt: number, s: Parameters<EnemyModel['update']>[1]) {
    animT += dt;
    const phase = s.phase ?? 1, dazed = !!s.dazed;
    const gate = dazed ? 0 : 1 - Math.min(0.85, (s.hit?.weight ?? 0) * 0.9);
    const L = locomotion(dt, gate, atkW);
    const moveAmt = L.move, runW = L.runW;
    mixer.update(dt);
    // fists: the clip leaves the fingers open; close them on what each hand holds
    closeHand(rightFingers, look.weapon === 'bow' ? 0.55 : 1);
    closeHand(leftFingers, look.weapon === 'bow' ? 1 : look.shield ? 0.85 : gripW);
    rig.body.position.x = 0;
    rig.body.rotation.set(0, -loco.lag, loco.bank);
    // The IK getters refresh their own chains. The renderer updates the final skeleton.

    const want = dazed ? 0 : (s.state === 'windup' ? 1 : (s.state === 'strike' ? 2 : 0));
    if (s.style && (!boss || want === 1)) lastStyle = s.style;
    const style = lastStyle;
    const prog = clamp(s.progress ?? 0.5, 0, 1);
    windW = smooth(windW, want === 1 ? 1 : 0, want === 1 ? 9.5 : 15, dt);
    strikeW = smooth(strikeW, want === 2 ? 1 : 0, want === 2 ? 24 : 7.5, dt);

    // Damage resolves when wind-up ends. Spend its last fifth releasing
    // the weapon, so the hand is already at contact on the damage frame.
    const contact = style === 'sweep' ? 0.568 : style === 'overhead' ? 0.61 : 0.60;
    if (want === 1) {
      if (wasWant !== 1) { copyOniPose(pose, fromPose); atkFrom = 0; }
      if (boss) {
        const release = style === 'spin' ? .68 : .74;
        atkU = prog < release ? .5 * THREE.MathUtils.smoothstep(prog, 0, release)
          : .5 + (contact - .5) * ((prog - release) / (1 - release)) ** 1.6;
      } else atkU = prog < 0.8 ? prog * 0.625 : 0.5 + (contact - 0.5) * (prog - 0.8) * 5;
    } else if (want === 2) {
      atkU = contact + (0.75 - contact) * (1 - (1 - prog) ** 2);
    } else if (wasWant === 1) atkU = 1;
    else if (atkU >= 0.5 && atkU < 1) atkU = Math.min(1, Math.max(atkU, 0.75) + dt * 0.25 / RECOVER_T);
    wasWant = want;
    const attacking = want > 0 || (atkU >= 0.5 && atkU < 1);
    atkW = smooth(atkW, attacking && !dazed ? 1 : 0, attacking ? 12 : 5, dt);
    atkFrom = Math.min(1, atkFrom + dt / (look.colossal ? 0.22 : 0.14));
    dazeW = smooth(dazeW, dazed ? 1 : 0, 8, dt);
    flinchW = smooth(flinchW, 0, 14, dt);
    lookSm = smooth(lookSm, clamp(s.look ?? 0, -0.75, 0.75), 7.5, dt);

    // Turn the entire rig and its IK targets together. A spine-only
    // revolution would leave the hands behind and twist the torso in place.
    const pivoting = boss && style === 'spin' && want > 0;
    if (pivoting) {
      const pivot = want === 1 ? (prog - .66) / .68 : .5 + prog * .6;
      spinAng = -.76 * (want === 1 ? THREE.MathUtils.smoothstep(prog, 0, .66) : 1)
        + (TAU + .76) * THREE.MathUtils.smoothstep(pivot, 0, 1);
    } else if (style === 'spin' && want === 1) {
      spinAng = -0.58 * THREE.MathUtils.smoothstep(prog, 0, 0.78);
    } else if (style === 'spin' && want === 2) {
      spinAng = -0.58 + (TAU + 0.58) * THREE.MathUtils.smoothstep(prog, 0, 0.96);
    } else spinAng = Math.atan2(Math.sin(spinAng), Math.cos(spinAng)) * Math.exp(-dt * 18);
    rig.body.rotation.y += spinAng;

    // Center-of-mass biomechanics: hip sink on anticipation/impact + organic idle weight shift
    sampleOniAttack(style, atkU, keyPose);
    if (boss) shapeBossPose(keyPose, look.weapon, style, atkU, animT, phase);
    // Animate the guard before IK, so both hands stay on the grip.
    const crown = s.ascension;
    if (crown && !dazed) {
      const guard = 1 - atkW, lift = crown.rise * .19, weight = crown.rage / 3;
      const cast = style === 'cast' ? crown.load * (1 - crown.release) : 0;
      const highGrip = look.weapon === 'staff' || look.weapon === 'scythe';
      keyPose.ry += lift + guard * (highGrip ? -.11 - .05 * weight : .042 * weight);
      if (highGrip) keyPose.bx += guard * (.16 + .12 * weight);
      keyPose.rx += guard * weight * .11;
      keyPose.by += guard * weight * .22;
      keyPose.ly += lift + cast * .14;
      keyPose.lx += cast * .1;
      keyPose.twist += .13 * cast * weight;
      keyPose.pitch -= .115 * cast;
    }
    // a titan eases out of where it stood into the blow (smootherstep: no jolt at either end)
    const ease = look.colossal ? atkFrom * atkFrom * atkFrom * (atkFrom * (atkFrom * 6 - 15) + 10) : atkFrom * atkFrom * (3 - 2 * atkFrom);
    if (atkFrom < 1) mixOniPose(fromPose, keyPose, ease, pose); else copyOniPose(keyPose, pose);
    const planted = (s.fighting ? 1 : boss ? .74 : 0) * (1 - clamp(loco.spd - .5, 0, 1));
    stanceW = smooth(stanceW, dazed ? 0 : planted, 6, dt);
    const guard = boss ? stanceW * (1 - atkW) : 0;
    const sway = Math.sin(animT * 1.19 + .7);
    const transfer = boss ? stanceW * (pose.hip * atkW + sway * .29 * (1 - atkW)) : 0;
    rig.body.position.x = -side * transfer * .15;
    const lift = crown ? .082 * crown.rise - .017 * crown.rage * guard : 0;
    const wantHipDrop = dazed ? -0.14 : pose.drop * atkW - 0.1 * stanceW - guard * (.035 + .021 * sway) + lift;
    hipDropSm = smooth(hipDropSm, wantHipDrop, 20, dt);
    const weightShift = (1 - moveAmt) * (1 - atkW) * Math.sin(animT * 1.15);
    rig.body.position.y = baseBodyY + hipDropSm;

    rig.body.getWorldQuaternion(bq);
    axisX.set(1, 0, 0).applyQuaternion(bq);
    axisY.set(0, 1, 0).applyQuaternion(bq);
    axisZ.set(0, 0, 1).applyQuaternion(bq);
    const sc = root.scale.x;

    // 1. Living breathing, idle weight shift & physical hit-flinch reaction
    const breathFreq = crown ? 2.05 + crown.rage * .76 : phase === 3 ? 3.8 : phase === 2 ? 2.9 : 2.05;
    const breathAmp = (look.colossal ? 0.055 : big ? 0.04 : 0.025) * (1 + 0.25 * (phase - 1));
    const breath = Math.sin(animT * breathFreq) * breathAmp;
    const legacyFlinch = s.hit ? 0 : flinchW;
    if (B.Hips && !dazed) {
      rotateBoneWorld(B.Hips, axisZ, weightShift * 0.055 + side * transfer * .21);
    }
    if (B.Spine) {
      if (crown) rotateBoneWorld(B.Spine, axisX, -.23 * crown.rise);
      rotateBoneWorld(B.Spine, axisX, breath * (1 - moveAmt * 0.45) - legacyFlinch * 0.22);
      rotateBoneWorld(B.Spine, axisZ, -weightShift * 0.045 + legacyFlinch * 0.12 * flinchDir);
    }
    if (B.Spine2) rotateBoneWorld(B.Spine2, axisX, -breath * 0.45 - legacyFlinch * 0.12);
    // weight in the stride and the lean of speeding up / braking, as the samurai: the hips roll over the planted
    // leg, the chest counter-twists, the head stays level
    {
      const gw = moveAmt * (1 - 0.55 * runW) * (1 - 0.7 * atkW) * (1 - dazeW), ph = TAU * loco.phase;
      const roll = Math.sin(ph) * 0.035 * gw;
      if (Math.abs(roll) > 1e-4) { rotateBoneWorld(B.Hips, axisZ, roll); rotateBoneWorld(B.Spine2, axisZ, -roll * 0.6); }
      if (B.Spine1 && gw > 0.01) rotateBoneWorld(B.Spine1, axisY, -Math.sin(ph) * 0.08 * gw);
      if (Math.abs(loco.lean) > 1e-3) { rotateBoneWorld(B.Spine, axisX, loco.lean * (1 - atkW)); rotateBoneWorld(B.Neck, axisX, -loco.lean * 0.5 * (1 - atkW)); }
    }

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
      const block = s.hit?.guard === 'block' ? s.hit.weight : 0;
      const broken = s.hit?.guard === 'break' ? s.hit.recovery ?? 0 : 0;
      tgt.set(side * (.16 - .28 * block + .34 * broken), 1.13 + .36 * block - .24 * broken, .42 - .25 * block - .13 * broken)
        .multiplyScalar(sc).applyQuaternion(bq).add(root.position);
      ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -0.5, 0).applyQuaternion(bq), want === 0 ? 0.85 : 0.38);
    }
    let appliedTwist = 0;
    if (look.weapon === 'bow') {
      if (boss && !dazed) {
        const draw = THREE.MathUtils.smoothstep(atkU, .04, .46) * (1 - THREE.MathUtils.smoothstep(atkU, .66, 1));
        const release = THREE.MathUtils.smoothstep(atkU, .53, .62) * (1 - THREE.MathUtils.smoothstep(atkU, .68, .95));
        appliedTwist = -side * (.27 * stanceW + .42 * draw - .21 * release);
        rotateBoneWorld(B.Spine, axisY, appliedTwist);
        rotateBoneWorld(B.Spine2, axisX, .14 * stanceW - .2 * draw + .13 * release);
        const w = Math.max(guard, atkW);
        tgt.set(side * .28, 1.03 + .46 * draw + breath, .37 + .31 * draw).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -.5, 0).applyQuaternion(bq), w);
        tgt.set(-side * .2, 1.09 + .4 * draw - breath, .36 - .31 * draw - .29 * release).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, 0, -.5).applyQuaternion(bq), w);
      } else if (!boss && (windW > 0.02 || strikeW > 0.02)) {
        const w = Math.max(windW, strikeW);
        tgt.set(side * 0.21, 1.48, 0.64).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt, pole.set(side, -0.5, 0).applyQuaternion(bq), w);
        tgt.set(-side * 0.17, 1.49, strikeW > 0.3 ? -0.17 : 0.1).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, 0, -0.5).applyQuaternion(bq), w);
      }
    } else if (!dazed) {
      // 4. Keyframed kinetic-chain attacks (oni-motion.ts): hips lead, the chest follows with lag, then the arms
      const P2 = pose, w = atkW;
      // in the stance the hips stand bladed (lead side forward) and the chest turns partly back to the foe
      hipTwistSm = smooth(hipTwistSm, -side * (P2.hip * w + guard * (.15 + .11 * sway) + 0.28 * stanceW * (1 - w)), 22, dt);
      spineLagPitch = smooth(spineLagPitch, P2.pitch * w + guard * (.16 + .047 * sway), boss ? 23 : 15, dt);
      spineLagTwist = smooth(spineLagTwist, -side * (P2.twist * w - guard * (.1 + .14 * sway) - 0.16 * stanceW * (1 - w)), 18, dt);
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
      if (B.RightShoulder && P2.lift * w > 0.005) rotateBoneWorld(B.RightShoulder, axisZ, side * P2.lift * w);

      // the big ones hold a living guard between blows (the keys start and end on it); the others drop their arms
      const guardW = boss ? .93 * (1 - runW * .59) : big || look.colossal ? 0.72 * (1 - runW * 0.45) : 0;
      const armW = Math.max(guardW, w);
      if (armW > 0.015) {
        const bob = Math.sin(animT * breathFreq) * 0.035 * (1 - w);
        // two hands on one hilt live on the body's centre line: the shoulders and hips carry the swing instead
        const centre = twoHanded ? gripW * 0.72 : 0;
        tgt.set(-side * P2.rx * (1 - centre), P2.ry + bob, P2.rz * (1 - 0.2 * centre)).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
        ik2(B.RightArm, B.RightForeArm, B.RightHand, tgt, pole.set(-side, P2.elbow, -0.42).applyQuaternion(bq), armW);
        // the wrist turns the weapon to where the key aims it: back over the head on the coil, down on the cut
        bladeCur.copy(bladeLocal).applyQuaternion(B.RightHand.getWorldQuaternion(handQ));
        bladeWant.set(-side * P2.bx, P2.by, P2.bz).normalize().applyQuaternion(bq);
        rotateBoneTo(B.RightHand, bladeCur.clone(), bladeCur.clone().lerp(bladeWant, armW).normalize());
        // two-handed: in the guard and the cuts the left hand closes on the hilt / shaft below the right;
        // casting and the spin free it (the keys place it then)
        const freeLeft = w > 0.3 && (style === 'cast' || style === 'spin');
        gripW = smooth(gripW, twoHanded && !freeLeft ? 1 : 0, 10, dt);
        const leftW = look.shield ? 0 : Math.max(guardW * (boss ? .88 : .62), P2.lw * w, gripW * Math.min(1, armW * 3));   // a hand on the hilt goes all the way to it
        if (leftW > 0.02) {
          keyL.set(side * P2.lx, P2.ly - bob * 0.7, P2.lz).multiplyScalar(sc).applyQuaternion(bq).add(root.position);
          pole.set(side, -0.4, -0.3).applyQuaternion(bq);
          if (gripW > 0.01 && leftGrip) gripLeft(leftW, pole);
          else ik2(B.LeftArm, B.LeftForeArm, B.LeftHand, keyL, pole, leftW);
        }
      }
    }

    // feet: the combat stance, planted through the blow (the knees take the crouch)
    plantFeet(dt, dazed || (pivoting && want === 1 && prog > .66) || (style === 'spin' && want === 2) ? 0 : Math.max(stanceW, atkW * (1 - clamp(loco.spd / 1.2, 0, 1))), pose.step, Math.max(0, pose.foot));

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
      B.RightFoot.getWorldPosition(hitFootR); B.LeftFoot.getWorldPosition(hitFootL);
      B.RightFoot.getWorldQuaternion(hitFootQR); B.LeftFoot.getWorldQuaternion(hitFootQL);
      const recovery = hit.recovery ?? 0;
      const brace = hit.guard === 'block';
      const broken = hit.guard === 'break';
      rig.body.position.x += hit.x * hit.weight * 0.035;
      rig.body.position.y -= hit.balance * 0.04 + recovery * (broken ? .10 : .048);
      rotateBoneWorld(B.Hips, axisZ, -hit.x * hit.balance * 0.06);
      rotateBoneWorld(B.Spine, axisX, hit.z * (hit.weight * .34 - recovery * (brace ? .31 : .13)));
      rotateBoneWorld(B.Spine, axisZ, -hit.x * (hit.weight * .30 - recovery * .10));
      rotateBoneWorld(B.Spine2, axisX, hit.z * hit.weight * 0.16);
      rotateBoneWorld(B.Spine2, axisY, hit.x * hit.weight * 0.14);
      rotateBoneWorld(B.Neck, axisX, hit.z * (recovery * .15 - hit.weight * .12));
      if (!twoHanded) {
        rotateBoneWorld(B.RightArm, axisZ, -hit.weight * 0.10);
        rotateBoneWorld(B.LeftArm, axisZ, hit.weight * 0.10);
      }
      ik2(B.RightUpLeg, B.RightLeg, B.RightFoot, hitFootR, pole.copy(axisZ), 1);
      ik2(B.LeftUpLeg, B.LeftLeg, B.LeftFoot, hitFootL, pole.copy(axisZ), 1);
      B.RightFoot.parent!.getWorldQuaternion(hitFootParent).invert();
      B.RightFoot.quaternion.copy(hitFootParent.multiply(hitFootQR));
      B.LeftFoot.parent!.getWorldQuaternion(hitFootParent).invert();
      B.LeftFoot.quaternion.copy(hitFootParent.multiply(hitFootQL));
    }

    // 5. Living secondary motion on colossal regalia (floating storm-drums & warlord cape)
    // Shadow pennants rise with their owner. World-space cloth would catch on the ground.
    if (backCape && look.shadowBond) {
      backCape.rotation.x = .12 + .32 * moveAmt + .055 * Math.sin(animT * 3);
      backCape.rotation.z = .08 * Math.sin(animT * 2.2) - loco.lag * .18;
    }
    if (backDrums && look.colossal) {
      // the regalia ride a damped spring: they trail the body's turns and recoil once from each blow,
      // then settle, instead of shaking; a slow breath of scale on the wind-up
      const h = Math.min(dt, 1 / 20), aim = -loco.turn * 0.035 - loco.lag * 0.4 + strikeW * 0.07 * flinchDir;
      regalV += ((aim - regalA) * 55 - regalV * 8.5) * h;
      regalA = clamp(regalA + regalV * h, -0.35, 0.35);
      backDrums.position.y = Math.sin(animT * 1.6) * 0.022 - strikeW * 0.02;
      backDrums.rotation.z = Math.sin(animT * 1.1) * 0.03 + regalA;
      backDrums.rotation.x = -regalV * 0.012;
      backDrums.scale.setScalar(1 + 0.012 * Math.sin(animT * 1.6) + 0.025 * windW);
    } else if (backDrums) {
      const pulse = 1 + (0.025 + 0.03 * (phase - 1) + 0.05 * windW) * Math.sin(animT * (2.6 + phase));
      backDrums.position.y = Math.sin(animT * 2.2) * 0.03;
      backDrums.rotation.z = Math.sin(animT * 1.4) * 0.045 + (want === 2 ? 0.09 * Math.sin(animT * 18) : 0);
      backDrums.scale.setScalar(pulse);
    }
    if (capeCloths.length) root.updateMatrixWorld(true);
    simulateCape(dt, moveAmt);

    // the titan's plate: its veins smoulder at rest, swell with each phase and flare on the wind-up and the blow
    if (plate) plate.pulse.value = (dazed ? 0.45 : 1) * (0.8 + 0.22 * (phase - 1) + 0.5 * windW + 0.7 * strikeW) * (1 + 0.07 * Math.sin(animT * 2.3));
    if (maneFlame) maneFlame.update(dt, dazed ? 0.25 : Math.min(1, 0.5 + 0.12 * phase + 0.4 * windW + 0.3 * strikeW));
    // 6. Boss glowing weapon trail / charge flare
    if (weaponFlame) {
      const basePhaseGlow = look.colossal && phase >= 2 ? 0.22 * (phase - 1) : 0.1;   // a low smoulder between blows
      const burn = dazed ? 0 : Math.min(1, Math.max(basePhaseGlow, windW * 0.55 + strikeW));
      (weaponFlame as WeaponFlame).update(dt, look.colossal ? burn * 0.75 : burn);
    }
    // 7. the cut: a trail swept by the edge from the release of the wind-up through the strike
    if (bladeTrail) {
      // Follow the same release key as the wrists, including the earlier boss wind-up.
      const melee = style !== 'cast' && !dazed;
      const glint = melee && want === 1 ? THREE.MathUtils.smoothstep(atkU, .27, .49) : 0;
      const cut = melee && (want === 1 ? atkU >= .48 : want === 2 && prog < (style === 'spin' ? .94 : .55));
      const thrust = style === 'charge' && look.weapon === 'spear';
      (bladeTrail as BladeTrail).update(dt, glint, cut, !melee, thrust);
    }
  }
  let lastFlash = -1;
  function setFlash(f: number) {
    if (f > 0.75 && flinchW < 0.25) { flinchW = 1; flinchDir = -flinchDir; }
    if (lastFlash === f) return;
    lastFlash = f;
    for (const [material,glow] of originalGlow) {
      material.emissive.setRGB(glow.r+.24*f,glow.g+.097*f,glow.b+.058*f);
    }
  }
  return { root, update, setFlash, ring, shield, dispose() {
    resources.release();
    studs?.dispose(); bladeTrail?.dispose();
    weaponFlame?.dispose(); maneFlame?.dispose();
    plate?.material.dispose();
    plate?.group.traverse(o=>{ if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose(); });
  } };
}
