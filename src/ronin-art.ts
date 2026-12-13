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
  legBones = opts.bones;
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

/** every frame: the sash tails */
export function updateRoninArt(dt: number) {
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

