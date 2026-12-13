// Character art direction, pilot on the travelling ronin (docs/PLAN-ARTE-PERSONAJES-CLAUDE.md, delivery B).
// Applied on top of the rig's base outfit (rig.ts) without rebuilding it:
//   · form: a straw kasa whose brim has real thickness and a slightly hand-made, uneven edge; a vermilion
//     knot tied off-centre on the left hip with two tails of unequal length that part when he runs;
//   · colour: the dyed cloth (kimono, sleeves, robe, scarf) wears the "ink" finish of manga-art.ts —
//     indigo shadows, mineral-blue light, a thin contour instead of the broad rim — whatever dye the
//     player picked. Only the ronin wears it: the sōhei, xiákè and hwarang share the same robe and body.
import * as THREE from 'three';
import { ACTOR_LAYER } from './ascii';
import { CLS, tagTree } from './materials';
import { HangingCloth, type Capsule } from './cloth';
import { inkClothFX, mangaFinish } from './manga-art';
import { player, state } from './state';

const V = THREE.Vector3;

/** the kasa's uneven, hand-woven brim: a little wider in three soft lobes, and drooping on one side */
const BRIM_R = 0.235;
const brimScale = (th: number) => 1 + 0.016 * Math.sin(3 * th + 0.7) + 0.008 * Math.sin(7 * th + 2.1);
const brimDroop = (th: number) => 0.007 * (0.5 + 0.5 * Math.sin(2 * th + 1.1));

/** warp a geometry built in the kasa's frame (y up, θ = atan2(x, z)); the effect grows towards the brim */
function warpKasaSpace(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), th = Math.atan2(x, z);
    const w = Math.min(1, (r / BRIM_R) ** 2), k = 1 + (brimScale(th) - 1) * w;
    p.setXYZ(i, x * k, p.getY(i) - brimDroop(th) * w, z * k);
  }
  geo.computeVertexNormals();
}
/** the same warp for a torus lying round the brim (built in xy, turned flat by rotation.x = π/2) */
function warpBrimTorus(geo: THREE.BufferGeometry) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), th = Math.atan2(x, y), k = brimScale(th);
    p.setXYZ(i, x * k, y * k, p.getZ(i) + brimDroop(th));   // local +z is the kasa's −y once turned flat
  }
  geo.computeVertexNormals();
}

function finish(o: THREE.Object3D) {
  o.traverse(m => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.layers.enable(ACTOR_LAYER);
  });
  mangaFinish(o);
  tagTree(o, CLS.actor);
  return o;
}

function thickBrim(kasa: THREE.Mesh) {
  const top = kasa.geometry as THREE.ConeGeometry, h = top.parameters.height;
  warpKasaSpace(top);
  // the underside: a shallower cone under the top one, closing the brim into a wedge of straw ~1.2 cm thick at the
  // edge; darker, as the inside of a hat is, so the brim's shadow reads on the face beneath it
  const hatMat = kasa.material as THREE.MeshStandardMaterial;
  const underMat = hatMat.clone();
  underMat.color.set(0x7a6040);
  underMat.userData = { ...hatMat.userData, role: undefined, noGlyphs: false };
  const underGeo = new THREE.ConeGeometry(BRIM_R - 0.002, h * 0.62, 40, 1, true);
  underGeo.translate(0, -h / 2 + h * 0.31 - 0.012, 0);
  warpKasaSpace(underGeo);
  const under = new THREE.Mesh(underGeo, underMat);
  under.userData.part = 'hat';
  kasa.add(under);
  finish(under);
  // a rolled, bound edge thick enough to show from the game camera, following the uneven brim
  for (const child of [...kasa.children]) {
    const m = child as THREE.Mesh, g = m.geometry as THREE.TorusGeometry | undefined;
    if (!m.isMesh || g?.type !== 'TorusGeometry' || g.parameters.radius < 0.2) continue;
    if (Math.abs(g.parameters.radius - BRIM_R) < 1e-4) {
      // the lacquered binding: thicker, and down to cover the seam between the two cones
      m.geometry = new THREE.TorusGeometry(BRIM_R + 0.001, 0.0105, 6, 72);
      g.dispose();
      m.position.y -= 0.005;
    } else {
      // the neon ring (rig.ts) sits just outside the thicker binding so it is not swallowed by it
      m.geometry = g.clone().scale(1.04, 1.04, 1);
      g.dispose();
    }
    warpBrimTorus(m.geometry);
  }
}

/** the vermilion knot on the left hip and its two tails */
interface Tail { cloth: HangingCloth }
function sashKnot(waist: THREE.Object3D) {
  // hide the small front knot of the rig: the knot moves to the side
  waist.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.type === 'TorusKnotGeometry') m.visible = false; });
  const th = 1.12;                                           // round the obi from the front towards his left
  const at = new V(Math.sin(th) * 0.205, 0.036, Math.cos(th) * 0.16);
  const out = new V(Math.sin(th) / 0.205, 0, Math.cos(th) / 0.16).normalize();
  const red = new THREE.MeshStandardMaterial({ color: 0xe4573d, roughness: 0.62, side: THREE.DoubleSide });
  red.userData.role = 'lacquer';                             // follows the player's lacquer colour (vermilion by default)
  red.userData.glyphRest = true;
  const knot = new THREE.Group();
  knot.position.copy(at).addScaledVector(out, 0.034);       // outside the kusazuri panels hanging from the obi
  knot.lookAt(knot.position.clone().add(out));
  // a flat bow: the wrapped centre and two loops splayed up and back
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), red); core.scale.set(1, 0.8, 0.55); knot.add(core);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 6, 14), red);
    loop.position.set(s * 0.038, 0.012, -0.004); loop.rotation.set(0.15, 0, s * 0.5); loop.scale.set(1, 0.62, 0.7);
    knot.add(loop);
  }
  waist.add(knot);
  finish(knot);
  // two tails of unequal length, light silk: they lag, flick out and part as the legs stride through them
  const tails: Tail[] = [];
  const side = new V().crossVectors(new V(0, 1, 0), out).normalize();
  for (const [k, len, spread] of [[-1, 0.46, 0.05], [1, 0.36, 0.035]] as const) {
    const ROWS = 6, w = 0.052;
    const cloth = new HangingCloth({
      cols: 2, rows: ROWS, closed: false, material: red, gravity: 7, drape: 6, drapeMoving: 1.4, drag: k < 0 ? 1.5 : 2.2,
      rest: (i, j, o) => {
        const t = j / ROWS;
        return o.copy(knot.position)
          .addScaledVector(side, k * (0.012 + spread * t) + (i - 0.5) * w * (1 - 0.25 * t))
          .addScaledVector(out, 0.012 + 0.075 * t)               // clear of the skirt panels' flare
          .add(new V(0, -0.025 - len * t, 0));
      }
    });
    cloth.mesh.name = 'sash-tail';
    waist.add(cloth.mesh);
    finish(cloth.mesh);
    tails.push({ cloth });
  }
  return tails;
}

let tails: Tail[] = [];
let legBones: Record<string, THREE.Object3D> = {};
let rootRef: THREE.Object3D | null = null;
const caps: Capsule[] = [0, 1, 2, 3].map(() => ({ a: new V(), b: new V(), r: 0.085 }));

export function setupRoninArt(opts: {
  root: THREE.Object3D; bones: Record<string, THREE.Object3D>;
  kasa?: THREE.Mesh; waist?: THREE.Object3D;
}) {
  rootRef = opts.root;
  // the skinned skeleton's own bones: outfit.ts's dictionary also holds the alternative model's
  // (samurai.ts) joint groups under the same names, and those are not the bones the mesh follows
  legBones = {};
  opts.root.traverse(o => { if ((o as THREE.Bone).isBone && /^mixamorig/.test(o.name)) legBones[o.name.replace(/^mixamorig:?/, '')] = o; });
  if (!legBones.LeftUpLeg) legBones = opts.bones;
  // the dyed cloth of the travelling outfit (the look's "cloth" and "scarf" roles): the painted body
  // (kimono and hakama; its skin is left out per pixel), the simulated robe and sleeves, obi and scarf
  opts.root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const role = mat.userData.role;
      if ((role === 'cloth' || role === 'scarf') && !mat.userData.inkCloth && !(mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        mat.userData.inkCloth = role === 'scarf' ? 1 : 0.9;
        mat.needsUpdate = true;
      }
    }
  });
  if (opts.kasa) thickBrim(opts.kasa);
  if (opts.waist) tails = sashKnot(opts.waist);
}

/** after every change of class or outfit (outfit.ts dressUp) */
export function dressRoninArt() {
  inkClothFX.uInkCloth.value = state.cls === 'ronin' ? 1 : 0;
}

// ── posture: sloped shoulders and air between the elbows and the ribs ────────────────────────────────────
// Applied after the animation (outfit.ts runs after animSamurai) and exact at the hands: each hand keeps its
// world position and orientation, so the blade, its trail, the two-handed grip and every strike read the same.
//   · the clavicle drops a little, and a two-bone solve of the arm puts the hand back where it was;
//   · the arm then swivels about the shoulder→hand line, swinging the elbow away from the body.
export const postureFX = { on: 1, err: [0] as number[], run: (w = 1) => posture(legBones, w) };   // the bench switches it off to compare
const SHOULDER_DROP = 0.13;      // rad
const ELBOW_SWING = 0.24;        // rad
const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _n = new V();
/** the rotations written last frame: a bone the animation did not overwrite since is put back first */
const written = new Map<THREE.Object3D, { mine: THREE.Quaternion; base: THREE.Quaternion }>();
function own(bone: THREE.Object3D) {
  const w = written.get(bone);
  if (w && bone.quaternion.equals(w.mine)) bone.quaternion.copy(w.base);
  return bone;
}
function settle(bones: THREE.Object3D[], base: THREE.Quaternion[]) {
  bones.forEach((b, i) => {
    const w = written.get(b) ?? { mine: new THREE.Quaternion(), base: new THREE.Quaternion() };
    w.base.copy(base[i]); w.mine.copy(b.quaternion); written.set(b, w);
  });
}
// The solve runs in the space of the clavicle's parent (the upper spine), measured on the bones' real matrices.
// The animation mixer leaves the joint quaternions a fraction off unit length (|q| 0.997–1.006), which shears
// the composed matrices; the arm's are normalised first, and the hand is then brought back by measurement to
// within a tenth of a millimetre and a tenth of a degree of where the animation put it.
let space: THREE.Object3D;
const _mr = new THREE.Matrix4(), _p = new V(), _s = new V();
/** a bone's rotation relative to `space`, from its real matrix */
function relQ(bone: THREE.Object3D, out: THREE.Quaternion) {
  if (bone === space) return out.identity();
  _mr.multiplyMatrices(_m, bone.matrixWorld).decompose(_p, out, _s);
  return out.normalize();
}
// While solving, only the four bones of the arm are kept up to date, by hand (fingers, blade and sleeves follow
// once at the end), and positions are read straight off those matrices.
const relP = (bone: THREE.Object3D, out: THREE.Vector3) => out.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(_m);
let chainNow: THREE.Object3D[] = [];
function refresh(from: number) {
  for (let i = from; i < chainNow.length; i++) {
    const o = chainNow[i];
    o.updateMatrix();
    o.matrixWorld.multiplyMatrices(o.parent!.matrixWorld, o.matrix);
  }
}
/** turn a bone of the arm by `q`, expressed in `space` */
function turn(bone: THREE.Object3D, q: THREE.Quaternion) {
  relQ(bone, _qa).premultiply(q);
  relQ(bone.parent!, _qb);
  bone.quaternion.copy(_qb.invert().multiply(_qa)).normalize();
  refresh(chainNow.indexOf(bone));
}
function posture(b: Record<string, THREE.Object3D>, weight: number) {
  for (const [side, sign] of [['Left', 1], ['Right', -1]] as const) {
    const sh = b[side + 'Shoulder'], arm = b[side + 'Arm'], fore = b[side + 'ForeArm'], hand = b[side + 'Hand'];
    if (!sh?.parent || !arm || !fore || !hand) continue;
    const chain = [sh, arm, fore, hand].map(own), base = chain.map(o => o.quaternion.clone());
    if (weight <= 0) { for (const o of chain) written.delete(o); continue; }
    space = sh.parent;
    chainNow = chain;
    sh.updateWorldMatrix(true, false);
    refresh(1);
    _m.copy(space.matrixWorld).invert();
    const H = relP(hand, new V()), Qh = relQ(hand, new THREE.Quaternion());
    // unit quaternions from here on: the arm becomes rigid and the solve exact (the hand is aimed at where the
    // animation put it, so all that changes there is the mixer's sub-percent shear)
    for (const o of chain) o.quaternion.normalize();
    refresh(0);
    const down = new V(0, -1, 0).transformDirection(_m);
    const outward = new V(sign, 0, 0).transformDirection(rootRef!.matrixWorld).transformDirection(_m);
    // 1. the clavicle tips down about the body's forward line; the upper arm keeps its orientation. A nearly
    //    straight arm could no longer reach the hand from the lowered shoulder: the drop shrinks until it can.
    const S0 = relP(sh, _a), tip = relP(arm, _b);
    const L1 = tip.distanceTo(relP(fore, _c)), L2 = _c.distanceTo(relP(hand, _d)), reach = (L1 + L2) * 0.995;
    _n.subVectors(tip, S0).cross(down);
    let drop = SHOULDER_DROP * weight;
    if (_n.lengthSq() > 1e-12) {
      _n.normalize();
      _e.subVectors(tip, S0);
      for (let i = 0; i < 6 && drop > 0.005; i++, drop *= 0.6) {
        if (_d.copy(_e).applyAxisAngle(_n, drop).add(S0).distanceTo(H) <= reach) break;
      }
      if (drop > 0.005) {
        turn(sh, _q.setFromAxisAngle(_n, drop));
        turn(arm, _q.invert());
      }
    }
    const S = relP(arm, _a).clone();
    // 2. swivel the elbow out, about the shoulder→hand line
    _e.subVectors(H, S).normalize();
    const off = relP(fore, _b).sub(S);
    off.addScaledVector(_e, -off.dot(_e));
    if (off.lengthSq() > 1e-10) {
      const dir = Math.sign(_n.crossVectors(_e, off).dot(outward)) || 1;
      turn(arm, _q.setFromAxisAngle(_e, dir * ELBOW_SWING * weight));
    }
    // 3. bring the hand back: bend the elbow to the shoulder→hand distance, aim the arm, measure, repeat
    const unit = _s.setFromMatrixScale(space.matrixWorld).x || 1;
    const tol = 0.0001 / unit;                                          // 0.1 mm in this space's units
    for (let pass = 0; pass < 6 && relP(hand, _c).distanceTo(H) > tol; pass++) {
      const E = relP(fore, _b), Hn = relP(hand, _c);
      const l1 = S.distanceTo(E), l2 = E.distanceTo(Hn);
      const d = THREE.MathUtils.clamp(S.distanceTo(H), Math.abs(l1 - l2) + 1e-6, l1 + l2 - 1e-6);
      _d.subVectors(S, E); _e.subVectors(Hn, E);
      _n.crossVectors(_d, _e);
      if (_n.lengthSq() > 1e-14) {
        _n.normalize();
        const want = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
        turn(fore, _q.setFromAxisAngle(_n, want - _d.angleTo(_e)));
      }
      relP(hand, _c);
      _d.subVectors(_c, S).normalize(); _e.subVectors(H, S).normalize();
      turn(arm, _q.setFromUnitVectors(_d, _e));
    }
    // 4. the hand gets its orientation back (measured, a pass or two)
    for (let pass = 0; pass < 4; pass++) {
      relQ(hand, _qa);
      if (_qa.angleTo(Qh) < 0.0017) break;
      turn(hand, _q.copy(Qh).multiply(_qa.invert()));
    }
    if (import.meta.env.DEV) postureFX.err = [relP(hand, _c).distanceTo(H) * unit * 1000, relQ(hand, _qa).angleTo(Qh) * 57.3, drop];
    sh.updateMatrixWorld(true);                                         // the rest of the arm follows, once
    settle(chain, base);
  }
}

/** every frame: posture of the arms, then the sash tails */
export function updateRoninArt(dt: number) {
  if (rootRef?.visible) posture(legBones, state.cls === 'ronin' ? postureFX.on : 0);
  if (!tails.length || !rootRef || !tails[0].cloth.mesh.parent?.visible || !rootRef.visible) return;
  const b = legBones, wp = (n: string, out: THREE.Vector3) => b[n]?.getWorldPosition(out);
  if (!b.LeftUpLeg || !b.LeftLeg || !b.LeftFoot || !b.RightUpLeg || !b.RightLeg || !b.RightFoot) return;
  wp('LeftUpLeg', caps[0].a); wp('LeftLeg', caps[0].b); wp('LeftLeg', caps[1].a); wp('LeftFoot', caps[1].b);
  wp('RightUpLeg', caps[2].a); wp('RightLeg', caps[2].b); wp('RightLeg', caps[3].a); wp('RightFoot', caps[3].b);
  const sc = rootRef.scale.x || 1;
  for (const c of caps) c.r = 0.085 * sc;
  const moving = Math.max(player.moving, player.dashT > 0 ? 1 : 0);
  for (const t of tails) t.cloth.update(dt, moving, caps, rootRef.position.y + 0.02);
}

