// Townsfolk share costumes. Each outfit is one vertex-coloured mesh with the folds,
// footwear and carried goods bound to the moving joints. Only nearby faces use the scan.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ACTOR_LAYER } from './ascii';
import { headAsset } from './assets';
import { CLS, M, shadowTree, tagTree } from './materials';
import { realHead, SCAN } from './real-head';

const dyes = [
  [0x294e64, 0xd7a84f, 0x20263a], [0xa73c35, 0xefe0b4, 0x522736],
  [0x36796c, 0xdc804a, 0x243e48], [0xb77a38, 0x393656, 0x443534],
  [0x694466, 0xecad79, 0x302841], [0x869568, 0x803332, 0x343c30],
  [0x41427a, 0xd9836e, 0x282740], [0xddc59e, 0x22655b, 0x373847]
];
const fabric = M(0xffffff, {vertexColors: true, roughness: 0.91, metalness: 0});
const costumes = new Map<number, THREE.BufferGeometry>();
const faces = new Map<number, THREE.Group>();
const ivory = 0xf4dfb4, straw = 0xc39354, ink = 0x221d29;

// A cloth-wrapped purchase sits on the bent forearm. All shoppers share
// one mesh geometry, including the crossed ribbons and the knot.
let bundle: THREE.BufferGeometry | undefined;
export function marketParcel(elbow: THREE.Bone) {
  if (!bundle) {
    const parts: THREE.BufferGeometry[] = [];
    const piece = (geo: THREE.BufferGeometry, color: number) => {
      const count = geo.attributes.position.count, rgb = new Float32Array(3 * count);
      const tint = new THREE.Color(color);
      for (let i = 0; i < count; i++) tint.toArray(rgb, 3 * i);
      parts.push(geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3)));
    };
    piece(new THREE.SphereGeometry(1, 12, 8).scale(.19,.155,.135), 0xe89742);
    piece(new THREE.BoxGeometry(.036,.309,.245), ivory);
    piece(new THREE.BoxGeometry(.378,.035,.245), ivory);
    for (const s of [-1, 1]) {
      piece(new THREE.SphereGeometry(1, 8, 5).scale(.078,.045,.039)
        .rotateY(-s * .6).translate(s * .045, 0, .153), 0xbc3826);
    }
    bundle = mergeGeometries(parts);
  }
  const parcel = shadowTree(tagTree(new THREE.Mesh(bundle, fabric), CLS.actor));
  parcel.name = 'market-parcel';
  parcel.layers.enable(ACTOR_LAYER);
  parcel.position.set(0, -.27, .15);
  elbow.add(parcel);
  return parcel;
}

export function villagerArt(style: number) {
  const [robe, sash, skirt] = dyes[style], hair = style === 5 ? 0x76716d : ink;
  const skin = style % 3 ? 0xcf906c : 0xb07351;
  const bones: THREE.Bone[] = [];
  const joint = (parent: THREE.Bone | null, x: number, y: number, z = 0) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    parent?.add(b); bones.push(b);
    return b;
  };
  const hips = joint(null, 0, 0.86), body = joint(hips, 0, 0.12), head = joint(body, 0, 0.58);
  const limbs = [-1, 1].map(side => {
    const arm = joint(body, side * 0.213, 0.395), leg = joint(hips, side * 0.108, 0);
    return {side, arm, elbow: joint(arm, 0, -0.30), leg, knee: joint(leg, 0, -0.389)};
  });
  let geometry = costumes.get(style);
  if (!geometry) {
    const parts: THREE.BufferGeometry[] = [];
    hips.updateMatrixWorld();
    const piece = (b: THREE.Bone, color: number, geo: THREE.BufferGeometry, x: number, y: number, z = 0, tilt = 0) => {
      geo.rotateZ(tilt).translate(x, y, z).applyMatrix4(b.matrixWorld);
      const n = geo.attributes.position.count, c = new THREE.Color(color);
      const rgb = new Float32Array(n * 3), ix = new Uint16Array(n * 4), weights = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        c.toArray(rgb, i * 3); ix[i * 4] = bones.indexOf(b); weights[i * 4] = 1;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(ix, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
      parts.push(geo);
    };
    const oval = (w: number, h: number, d: number) => new THREE.SphereGeometry(1, 10, 7).scale(w, h, d);
    const wrap = (top: number, bottom: number, h: number, depth = 0.72) =>
      new THREE.CylinderGeometry(top, bottom, h, 16).scale(1, 1, depth);
    const strip = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    piece(body, robe, wrap(0.218, 0.168, 0.41), 0, 0.20);
    piece(body, robe, oval(0.246, 0.086, 0.151), 0, 0.386);
    piece(body, skin, wrap(0.069, 0.083, 0.16, 0.93), 0, 0.485);
    for (const {side: s, arm, elbow, leg, knee} of limbs) {
      const lapel = s > 0 ? 0.337 : 0.19;
      piece(body, ivory, strip(0.039, lapel, 0.024), s > 0 ? -0.012 : -0.05, s > 0 ? 0.304 : 0.367, 0.151 + s * 0.007, -s * 0.63);
      piece(body, sash, strip(0.019, lapel, 0.019), s > 0 ? 0.015 : -0.077, s > 0 ? 0.294 : 0.36, 0.15, -s * 0.63);
      piece(arm, robe, oval(0.098, 0.096, 0.11), 0, -0.035);
      piece(arm, robe, wrap(0.094, 0.125, 0.33, 1.04), 0, -0.17);
      piece(arm, sash, wrap(0.124, 0.128, 0.025, 1.05), 0, -0.306);
      piece(elbow, skin, wrap(0.055, 0.037, 0.242, 1), 0, -0.125);
      piece(elbow, skirt, wrap(0.064, 0.049, 0.094, 1), 0, -0.183);
      piece(elbow, skin, oval(0.042, 0.081, 0.056), 0, -0.292);
      piece(leg, skirt, wrap(0.12, 0.134, 0.44, 1.22), 0, -0.185);
      piece(leg, robe, wrap(0.123, 0.141, 0.32, 1.27), 0, -0.141);
      piece(leg, sash, wrap(0.141, 0.143, 0.019, 1.29), 0, -0.28);
      piece(knee, skirt, wrap(0.105, 0.064, 0.385, 0.96), 0, -0.164);
      for (const y of [-0.32, -0.24]) piece(knee, straw, wrap(0.079, 0.078, 0.026, 1), 0, y);
      piece(knee, ink, oval(0.076, 0.069, 0.146), 0, -0.386, 0.047);
      piece(knee, straw, oval(0.081, 0.024, 0.154), 0, -0.443, 0.05);
    }
    piece(hips, robe, wrap(0.177, 0.25, 0.26), 0, 0.025);
    piece(hips, robe, wrap(0.234, 0.264, 0.182), 0, -0.162);
    piece(hips, sash, wrap(0.264, 0.265, 0.016), 0, -0.24);
    piece(hips, sash, wrap(0.19, 0.202, 0.139, 0.78), 0, 0.118);
    piece(hips, skirt, wrap(0.201, 0.204, 0.024, 0.80), 0, 0.115);
    piece(hips, sash, oval(0.116, 0.077, 0.072), 0, 0.113, -0.15);
    if (style === 0 || style === 3 || style === 7) {
      // Woven kasa and a basket of tied reeds.
      piece(head, straw, wrap(0.04, 0.332, 0.161, 1), 0, 0.176);
      piece(head, 0x754522, wrap(0.331, 0.336, 0.016, 1), 0, 0.094);
      piece(head, skirt, wrap(0.088, 0.125, 0.022, 1), 0, 0.22);
      piece(body, straw, wrap(0.198, 0.143, 0.4), 0, 0.204, -0.268);
      for (let i = 0; i < 5; i++) {
        piece(body, 0x78442b, wrap(0.151 + i * 0.013, 0.15 + i * 0.013, 0.023), 0, 0.035 + i * 0.089, -0.268);
        piece(body, i % 2 ? ivory : 0xa98045, wrap(0.03, 0.034, 0.17 + (i % 3) * 0.08, 1), (i - 2) * 0.06, 0.44, -0.27, (2 - i) * 0.16);
      }
    } else if (style === 2 || style === 5) {
      piece(head, ivory, wrap(0.113, 0.11, 0.055, 1.17), 0, 0.066);
      piece(head, ivory, strip(0.048, 0.20, 0.038), 0.05, 0, -0.132, 0.48);
    } else {
      piece(head, hair, oval(0.13, 0.108, 0.114), 0, 0.053, -0.066);
      piece(head, hair, oval(0.082, 0.085, 0.083), 0, 0.15, -0.082);
      piece(head, sash, wrap(0.079, 0.083, 0.027, 1), 0, 0.13, -0.082);
      piece(head, straw, strip(0.266, 0.01, 0.01), 0, 0.136, -0.09, 0.22);
    }
    geometry = mergeGeometries(parts);
    costumes.set(style, geometry);
  }
  const root = new THREE.SkinnedMesh(geometry, fabric);
  root.name = 'villager';
  root.add(hips); root.bind(new THREE.Skeleton(bones));
  root.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.98, 0), 1.27);
  let face = faces.get(style);
  if (!face) {
    face = new THREE.Group();
    if (headAsset) {
      const scan = realHead({hair, beard: style === 5 || style === 0 ? hair : undefined, tint: style % 3 ? 0xffe4ce : 0xe7b899}).group;
      scan.scale.setScalar(0.051); scan.position.y = 0.13 - SCAN.crown * 0.051;
      face.add(scan);
    }
    const simple = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), M(skin));
    simple.scale.set(0.102, 0.134, 0.108);
    const cap = new THREE.Mesh(simple.geometry, M(hair));
    cap.scale.set(0.109, 0.104, 0.11); cap.position.set(0, 0.048, -0.027);
    simple.name = cap.name = 'distant';
    face.add(simple, cap);
    faces.set(style, face);
  }
  const portrait = face.clone();
  const setFaceDetail = (near: boolean) => {
    for (const o of portrait.children) o.visible = (o.name === 'distant') !== (near && !!headAsset);
  };
  head.add(portrait);
  shadowTree(tagTree(root, CLS.actor));
  root.traverse(o => o.layers.enable(ACTOR_LAYER));
  return {root, hips, body, head, limbs, setFaceDetail};
}
