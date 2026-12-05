// The wandering sub-bosses (enemies.ts HUNTERS) move with the player's own engine: the same mocap
// skeleton, fitted body, simulated cloth, painted shading and the same weapon grips and attack
// choreography (rig.ts createRealSamurai, weapon-poses.ts). But they are demons, not the hero: the human
// face, kasa, scarf and cuirass go, and they wear the oni's carved mask (horns, glowing eyes), its
// spiked armour and demon skin on the hands, in their own colours. The enemy AI
// moves and turns the root like any oni; this adapter turns its windup / strike into the player's
// attack chain (combo 0..2, heavy 3) so they cut, lunge and spin exactly like you do.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createRealSamurai } from './rig';
import { createWeaponModels } from './weapon-models';
import { mangaFinish, type BodyPaint } from './manga-art';
import { oniCostume, type OniLook } from './oni-costume';
import type { EnemyAnimStyle, EnemyModel, WeaponForm } from './types';

export interface HumanLook {
  /** which of the player's weapons it fights with (its grip and attack chain come with it) */
  form: WeaponForm;
  len: number;
  width?: number;
  /** kimono and its trims */
  cloth: number;
  trim: number;
  /** lacquered plates left on the arms and skirt (the player's are vermilion) */
  armor: number;
  /** hakama painted on the body, and the demon skin of the hands */
  hakama: number;
  skin: number;
  /** the menpo colour (hidden under the oni mask) and the blade's steel */
  mask: number;
  steel: number;
  /** a topknot of this colour on the crown (the head goes bare of helmet and crest so it shows) */
  topknot?: number;
  /** jet black: everything that does not glow turns to deep glossy black (the neon stays lit) */
  jet?: boolean;
  /** a slender build: the body is this much narrower (and a touch taller) */
  slim?: number;
}

const WHITE = new THREE.Color(0xffffff);
/** share of the windup spent in the player's anticipation keys; the strike plays the rest */
const COCK = 0.4;

const HERO_PARTS = new Set(['hat', 'head-default', 'mask', 'hood', 'douli', 'gat']);

export function createHunterModel(gltf: GLTF, look: HumanLook, oni: Omit<OniLook, 'big'>, aura: number): EnemyModel {
  const av = createRealSamurai(gltf);
  const root = av.root, body = root.children[0];

  // ---- not the hero: off with the face, the hats, the scarf and the cuirass
  const B: Record<string, THREE.Object3D> = {};
  let skinned: THREE.SkinnedMesh | undefined;
  root.traverse(o => {
    if (/^mixamorig/.test(o.name)) B[o.name.replace(/^mixamorig:?/, '')] = o;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh && !skinned && o.visible) skinned = o as THREE.SkinnedMesh;
    if (HERO_PARTS.has(o.userData.part) || o.userData.equipmentLayer === 'chest') o.visible = false;
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && !Array.isArray(m) && m.userData.role === 'scarf') o.visible = false;
  });
  // ---- the oni's carved head and spiked armour, on the same bones as a regular oni (rig.ts createOniWarrior)
  skinned?.skeleton.pose();
  root.updateMatrixWorld(true);
  const P = (n: string) => B[n].getWorldPosition(new THREE.Vector3());
  const attach = (bone: string, obj: THREE.Object3D) => { root.add(obj); obj.updateMatrixWorld(true); B[bone].attach(obj); };
  const head = P('Head'), top = P('HeadTop_End'), neck = P('Neck'), hips = P('Hips');
  const sw = Math.abs(P('LeftArm').x - P('RightArm').x) / 2, headSize = top.y - head.y;
  const costume = oniCostume({ ...oni, big: true });
  // with a topknot the carved face is worn bare: no helmet, no crest over the crown
  if (look.topknot !== undefined) costume.head = oniCostume({ ...oni, big: true, plated: false, shield: false, crest: undefined }).head;
  costume.head.scale.setScalar(headSize / 0.215 * 0.86);
  costume.head.position.set(head.x, head.y + headSize * 0.4, head.z + 0.01);
  root.add(costume.head); root.updateMatrixWorld(true);
  const crown = new THREE.Box3().setFromObject(costume.head);
  attach('Head', costume.head);
  const knot = look.topknot !== undefined ? topknot(look.topknot) : null;
  if (knot) {
    knot.group.scale.setScalar(headSize / 0.215);
    knot.group.position.set((crown.min.x + crown.max.x) / 2, crown.max.y - headSize * 0.06, crown.min.z + (crown.max.z - crown.min.z) * 0.26);
    attach('Head', knot.group);
  }
  if (costume.backCape) costume.chest.add(costume.backCape);
  costume.chest.scale.set(sw / 0.2, 1, Math.max(0.96, sw / 0.2));
  costume.chest.position.set(neck.x, neck.y - 0.04, neck.z);
  attach('Spine2', costume.chest);
  costume.belt.scale.set(sw / 0.2, 1, sw / 0.2);
  costume.belt.position.set(hips.x, hips.y + 0.03, hips.z);
  attach('Hips', costume.belt);

  // the player's own weapon models, with a cursed blade that glows in the hunter's colour
  const blade = new THREE.MeshStandardMaterial({ color: look.steel, metalness: 0.6, roughness: 0.2, emissive: aura, emissiveIntensity: 1.6 });
  createWeaponModels(av, blade)(look.form, look.len, undefined, look.width ?? 1);

  // dress it: every material is its own copy, recoloured by role, so the player keeps theirs
  const cloth = new THREE.Color(look.cloth), trim = new THREE.Color(look.trim), mask = new THREE.Color(look.mask);
  const armor = new THREE.Color(look.armor), VERMILION = 0xe4573d;
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const flash: { m: THREE.MeshStandardMaterial; e: THREE.Color; i: number }[] = [];
  root.traverse(obj => {
    const o = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (!o.isMesh || !(o.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    let m = copies.get(o.material);
    if (!m) {
      m = (o.material as THREE.MeshStandardMaterial).clone();
      const role = m.userData.role;
      const paint = m.userData.bodyPaint as BodyPaint | undefined;
      // the painted body (manga-art.ts): kimono in the hunter's colour, its own hakama and embroidery
      if (paint) m.userData.bodyPaint = { ...paint, skin: look.skin, hakama: look.hakama, trim: look.trim, wrap: look.armor, ...(look.jet ? { under: 0x050507 } : {}) };
      if (role === 'cloth') m.color.copy(cloth);
      else if (role === 'scarf') m.color.copy(trim);
      else if (role === 'lacquer' || m.color.getHex() === VERMILION) m.color.copy(armor);
      else if (role === 'mask') { m.color.copy(mask); m.emissive.set(aura); m.emissiveIntensity = 0.12; }
      const glow = Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * m.emissiveIntensity;
      if (look.jet && !m.userData.keepColour && glow < 0.3 && m !== blade) {
        m.color.set(paint ? 0x0a0a0d : 0x040406);   // the painted body keeps a hair of tone so its folds read
        m.emissive.set(0x000000);
        m.roughness = Math.min(m.roughness, 0.38);   // lacquered: the black catches thin highlights
      }
      copies.set(o.material, m);
      flash.push({ m, e: m.emissive.clone(), i: m.emissiveIntensity });
    }
    o.material = m;
  });

  // a slender build: narrower shoulders, waist and limbs, a little taller (the whole rig, costume included)
  if (look.slim) { const holder = body.children[0]; holder.scale.x *= look.slim; holder.scale.z *= look.slim; holder.scale.y *= 1.04; }

  mangaFinish(root);   // installs the painted body and the rim light (three.js does not clone shader patches)

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 28), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; root.add(ring);

  const vel = new THREE.Vector3(), prevPos = root.position.clone();
  let prevYaw = root.rotation.y;
  let t = Math.random() * 10, last: 'windup' | 'strike' | 'idle' = 'idle', combo = 0, chain = 0, p = 0, settle = 0;
  /** the player's move that fits each enemy attack: lunges are the heavy (iai) cut, spins the full turn */
  const pick = (style: EnemyAnimStyle | undefined) => {
    if (style === 'charge' || style === 'cast') return 3;
    if (style === 'spin') return 2;
    return chain++ % 2;
  };
  function update(dt: number, o: Parameters<EnemyModel['update']>[1]) {
    t += dt;
    if (o.state === 'windup' && last !== 'windup') { combo = pick(o.style); p = 0; }
    const prog = THREE.MathUtils.clamp(o.progress ?? 0, 0, 1);
    if (o.dazed) p = 0;
    else if (o.state === 'windup') p = COCK * prog * prog;
    else if (o.state === 'strike') p = Math.max(p, COCK + (1 - COCK) * prog);
    else if (last !== 'idle') settle = 0.18;   // let the cut finish before the guard comes back
    if (o.state === 'idle') settle = Math.max(0, settle - dt);
    const attacking = !o.dazed && (o.state !== 'idle' || settle > 0);
    if (o.state === 'idle' && settle > 0) p = Math.min(1, p + dt * 4);
    last = o.state;
    av.update(dt, {
      time: t, moving: o.dazed ? 0 : o.moving, walk: t,
      dash: o.state === 'strike' && o.style === 'charge',
      weaponForm: look.form,
      look: o.look ?? 0,
      attack: attacking ? { combo, p } : null
    });
    if (knot) {
      // the tail lags behind how the body really moves: back when it runs, sideways when it turns or cuts
      root.updateMatrixWorld();
      vel.copy(root.position).sub(prevPos).divideScalar(Math.max(dt, 1e-3)); prevPos.copy(root.position);
      if (vel.lengthSq() > 900) vel.set(0, 0, 0);   // teleported
      const yaw = root.rotation.y, turn = THREE.MathUtils.clamp(angDelta(yaw, prevYaw) / Math.max(dt, 1e-3), -12, 12); prevYaw = yaw;
      const fwd = vel.x * Math.sin(yaw) + vel.z * Math.cos(yaw), side = vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw);
      knot.sway(t, dt, fwd, side - turn * 0.5, o.state === 'strike' || o.state === 'windup');
    }
    // dazed: hunched and swaying; struck: the blow rocks the whole body (on top of the pose)
    if (o.dazed) { body.rotation.x += 0.32; body.rotation.z += Math.sin(t * 3.4) * 0.1; }
    if (o.hit) { body.rotation.x += o.hit.z * o.hit.weight * 0.22; body.rotation.z -= o.hit.x * o.hit.weight * 0.2; }
  }
  function setFlash(f: number) {
    for (const { m, e, i } of flash) {
      m.emissive.copy(e).lerp(WHITE, Math.min(1, f));
      m.emissiveIntensity = Math.max(i, f * 0.9);
    }
  }
  return { root, ring, update, setFlash };
}

const angDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** a samurai topknot (chonmage): a big tied bun on the crown and a long tail of hair that trails behind
 *  and whips with every step, turn and cut */
function topknot(color: number) {
  const hair = new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.55 });
  hair.userData.keepColour = true; hair.userData.noGlyphs = true;
  const tie = new THREE.MeshStandardMaterial({ color: 0xd8b04a, metalness: 0.7, roughness: 0.3, emissive: 0x5a4010, emissiveIntensity: 0.5 });
  tie.userData.keepColour = true;
  const group = new THREE.Group();
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 14), hair);
  bun.scale.set(0.85, 0.8, 1.25); bun.position.y = 0.055; group.add(bun);
  for (const z of [-0.02, 0.012]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 22), tie);
    band.rotation.x = Math.PI / 2; band.position.set(0, 0.05, z - 0.03); group.add(band);
  }
  // the tail: a chain of tapering links, each hanging from the one before
  const links: THREE.Object3D[] = [];
  let parent: THREE.Object3D = group, y = 0.06, z = -0.085, r = 0.04;
  const N = 8;
  for (let i = 0; i < N; i++) {
    const pivot = new THREE.Group(); pivot.position.set(0, y, z); parent.add(pivot);
    const len = 0.12 - i * 0.007;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r, len, 10), hair);
    seg.position.y = -len / 2; pivot.add(seg);
    links.push(pivot); parent = pivot; y = -len * 0.96; z = 0; r *= 0.87;
  }
  // out of the bun backwards and a little up, then each link falls further down the back
  const rest = links.map((_, i) => i === 0 ? 1.75 : -0.24);
  const bend = links.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
  /** fwd / side: the body's speed along and across its facing (m/s) */
  function sway(t: number, dt: number, fwd: number, side: number, striking: boolean) {
    const h = Math.min(dt, 1 / 30);
    links.forEach((l, i) => {
      const b = bend[i], k = 1 + i * 0.35;
      // where the wind of the motion pushes this link: streaming back with speed, out to the side on turns
      // running lifts the whole tail towards the horizontal (mostly at the root), it does not curl it
      const wind = THREE.MathUtils.clamp(fwd, -2, 7) * (i === 0 ? 0.07 : 0.028);
      const wantX = wind + Math.sin(t * 7.5 - i * 0.8) * (0.05 + Math.abs(fwd) * 0.015 + (striking ? 0.1 : 0)) * k * 0.7;
      const wantZ = THREE.MathUtils.clamp(side, -6, 6) * 0.06 * k + Math.sin(t * 3.1 - i * 0.6) * (0.04 + (striking ? 0.1 : 0)) * k;
      // a damped spring per link: it overshoots and settles, so the hair whips instead of following rigidly
      b.vx += ((wantX - b.x) * 60 - b.vx * 7) * h; b.x += b.vx * h;
      b.vz += ((wantZ - b.z) * 60 - b.vz * 7) * h; b.z += b.vz * h;
      l.rotation.x = rest[i] + b.x * (i === 0 ? 0.5 : 1);
      l.rotation.z = b.z;
    });
  }
  return { group, sway };
}
