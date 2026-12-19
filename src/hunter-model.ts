// Wandering sub-bosses use the player's skeleton, clothing, weapon grips and combat animation.
// Enemy AI chooses the attack style and timing. Each hunter supplies its own costume and colours.
import { errantFinish, errantGarb } from './errant-art';
import { moves } from './combat-moves';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createRealSamurai } from './rig';
import { createWeaponModels } from './weapon-models';
import { mangaFinish, type BodyPaint } from './manga-art';
import { oniCostume, type OniLook } from './oni-costume';
import { fitLordMask } from './lord-fit';
import { LordMotion } from './dungeon-lord-motion';
import { shidenAura } from './shiden-aura';
import { rewear } from './weathering';
import { finishShidenCloth, fitShidenArmor, shidenMantle, shidenEmber, shidenHead, shidenIce, shidenPalette, shidenSword, shidenVapor, type ShidenVariant } from './shiden-costume';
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
  /** Shared helmet and armour, with separate aura and reflection finishes. */
  xia?: boolean;
  shiden?: { ribbon: number; crimson?: boolean; ice?: boolean; ember?: boolean };
}

const WHITE = new THREE.Color(0xffffff);

const HERO_PARTS = new Set(['hat', 'head-default', 'mask', 'hood', 'douli', 'gat']);
const SHIDEN_LAYERS = new Set(['waist', 'shoulder', 'footwrap', 'wrapping', 'robe', 'sleeves', 'scarf']);

export function createHunterModel(gltf: GLTF, look: HumanLook, oni: Omit<OniLook, 'big'>, aura: number, boss = false): EnemyModel {
  const shiden = look.shiden;
  const variant: ShidenVariant = shiden?.crimson ? 'crimson' : shiden?.ice ? 'ice' : shiden?.ember ? 'ember' : 'neon';
  // Keep the boss's phase animation without mounting a second suit.
  const phaseMotion = boss && shiden ? new LordMotion() : undefined;
  const av = createRealSamurai(gltf, shiden ? { palette: shidenPalette, armorFit: true } : undefined);
  const root = av.root, body = root.children[0];
  const mantleCloth = shiden && shidenMantle();
  if (shiden) root.userData.solidHunter = true;
  const costumeGeometries = new Set<THREE.BufferGeometry>();
  if (shiden) {
    const tailored = root.getObjectByName('jin-traje') as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    tailored.visible = true;
    costumeGeometries.add(tailored.geometry);
    finishShidenCloth(tailored.material);
  }

  // ---- not the hero: off with the face, the hats, the scarf and the cuirass
  const B: Record<string, THREE.Object3D> = {};
  let skinned: THREE.SkinnedMesh | undefined;
  root.traverse(o => {
    if (/^mixamorig/.test(o.name)) B[o.name.replace(/^mixamorig:?/, '')] = o;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh && !skinned && o.visible) skinned = o as THREE.SkinnedMesh;
    const layer = o.userData.equipmentLayer;
    if (look.xia) {
      if (layer === 'waist' || layer === 'shoulder' || layer === 'sleeves' || o.userData.part === 'topknot') o.visible = false;
    }
    if (HERO_PARTS.has(o.userData.part) || layer === 'chest' || (shiden && SHIDEN_LAYERS.has(layer))) o.visible = false;
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && !Array.isArray(m) && m.userData.role === 'scarf') o.visible = false;
  });
  // ---- the oni's carved head and spiked armour, on the same bones as a regular oni (rig.ts createOniWarrior)
  skinned?.skeleton.pose();
  if (shiden && skinned) skinned.visible = false;
  root.updateMatrixWorld(true);
  const P = (n: string) => B[n].getWorldPosition(new THREE.Vector3());
  const attach = (bone: string, obj: THREE.Object3D) => {
    root.add(obj);
    obj.updateMatrixWorld(true);
    B[bone].attach(obj);
    if (shiden) obj.traverse(part => {
      const m = part as THREE.Mesh;
      if (m.isMesh) costumeGeometries.add(m.geometry);
    });
  };
  const head = P('Head'), top = P('HeadTop_End'), neck = P('Neck'), hips = P('Hips');
  const sw = Math.abs(P('LeftArm').x - P('RightArm').x) / 2, headSize = top.y - head.y;
  const helmet = shiden && shidenHead(shiden.ribbon, aura, variant);
  const errant = look.xia ? errantGarb(root, B) : undefined;
  const costume = helmet || errant ? undefined : oniCostume({ ...oni, big: true }, true);
  const face = helmet?.group ?? costume?.head;
  if (helmet && face) {
    face.scale.setScalar(headSize / 0.215 * .622);
    face.position.set(head.x, head.y + headSize * .329, head.z + 0.01);
  } else if (face) fitLordMask(face, head, headSize, sw * 2, 'hunter');
  if (face) attach('Head', face);
  if (shiden) {
    fitShidenArmor(P, attach, aura, mantleCloth!.mesh);
  } else if (costume && face) {
    face.name='lord-mask';
    costume.chest.name='lord-chest';
    costume.belt.name='lord-belt';
    if (costume.backCape) costume.chest.add(costume.backCape);
    costume.chest.scale.set(sw / 0.2, 1, Math.max(0.96, sw / 0.2));
    costume.chest.position.set(neck.x, neck.y - 0.04, neck.z);
    attach('Spine2', costume.chest);
    costume.belt.scale.set(sw / 0.2, 1, sw / 0.2);
    costume.belt.position.set(hips.x, hips.y + 0.03, hips.z);
    attach('Hips', costume.belt);
  }

  // the player's own weapon models, with a cursed blade that glows in the hunter's colour
  const blade = new THREE.MeshStandardMaterial({ color: look.steel, metalness: 0.6, roughness: shiden ? 0.43 : 0.2,
    emissive: aura, emissiveIntensity: shiden ? 0.075 : 1.6 });
  if (errant) blade.userData.whiteEdge = true;
  createWeaponModels(av, blade)(look.form, look.len, undefined, look.width ?? 1);
  if (shiden) shidenSword(av.katana, blade, aura).traverse(part => {
    const m = part as THREE.Mesh;
    if (m.isMesh) costumeGeometries.add(m.geometry);
  });

  // dress it: every material is its own copy, recoloured by role, so the player keeps theirs
  const cloth = new THREE.Color(look.cloth), trim = new THREE.Color(look.trim), mask = new THREE.Color(look.mask);
  const armor = new THREE.Color(look.armor), VERMILION = 0xe4573d;
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const flash: { m: THREE.MeshStandardMaterial; e: THREE.Color; i: number }[] = [];
  // a reflection is carved from ice or forged of embers: every surface but its glowing eyes and trims
  const ice = variant === 'ice' ? { solid: shidenIce(), cloth: shidenIce(true) }
    : variant === 'ember' ? { solid: shidenEmber(), cloth: shidenEmber(true) } : undefined;
  if (ice) for (const m of [ice.solid, ice.cloth]) flash.push({ m, e: m.emissive.clone(), i: m.emissiveIntensity });
  root.traverse(obj => {
    const o = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (!o.isMesh || !(o.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    let m = copies.get(o.material);
    if (!m && ice && !o.material.userData.noGlyphs) {
      m = o.material.userData.glyphRest ? ice.cloth : ice.solid;
      copies.set(o.material, m);
    }
    if (!m) {
      m = (o.material as THREE.MeshStandardMaterial).clone();
      const role = m.userData.role;
      const paint = m.userData.bodyPaint as BodyPaint | undefined;
      // the painted body (manga-art.ts): kimono in the hunter's colour, its own hakama and embroidery
      if (paint) m.userData.bodyPaint = { ...paint, skin: look.skin, hakama: look.hakama, trim: look.trim, wrap: look.armor };
      if (role === 'cloth') m.color.copy(cloth);
      else if (role === 'scarf') m.color.copy(trim);
      else if (role === 'lacquer' || m.color.getHex() === VERMILION) m.color.copy(armor);
      else if (role === 'mask') { m.color.copy(mask); m.emissive.set(aura); m.emissiveIntensity = 0.12; }
      // Shader hooks aren't carried over by Material.clone().
      if (shiden) {
        m.userData.noGlyphs = true;
        if (m.userData.wear) rewear(m);
      }
      copies.set(o.material, m);
      flash.push({ m, e: m.emissive.clone(), i: m.emissiveIntensity });
    }
    o.material = m;
  });

  // Scale only the visible rig. Root scale still determines reach and collision.
  if (shiden) body.scale.set(1.105, 1.065, 1.09);
  mangaFinish(root);   // installs the painted body and the rim light (three.js does not clone shader patches)

  if (errant) for (const m of copies.values()) errantFinish(m);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 28), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; root.add(ring);

  const torsoCapsule = { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.18 };
  const colliders = [torsoCapsule];
  const fieldTone = variant === 'crimson' ? 'crimson' : oni.shadowBond ? 'cyan' : undefined;
  const field = helmet && !ice ? shidenAura(root, B, helmet.knot, helmet.tails, 1, fieldTone) : undefined;
  const vapor = shiden ? shidenVapor(root, B.Spine2, B.Hips, variant) : undefined;
  let t = Math.random() * 10, last: 'windup' | 'strike' | 'idle' = 'idle', combo = 0, chain = 0, p = 0, settle = 0;
  type Flair = 'dash' | 'rain' | 'riposte' | 'heavy' | null;
  let flair: Flair = null;
  /** the body's own lean (x), turn (y) and lift on top of the cut, eased so a technique never pops in */
  const lean = { x: 0, y: 0, lift: 0, twist: 0, bow: 0, roll: 0 };
  /**
   * The player's move that fits each enemy attack, and how the body carries it: dashes are the iai
   * draw from a forward lean, the blade rain a rising cut that lifts him off his feet, the riposte a
   * rising cut from a guard turned away, the heaviest cuts a coiled kesa-giri, full circles the full turn.
   */
  const pick = (style: EnemyAnimStyle | undefined, move: Parameters<EnemyModel['update']>[1]['move']) => {
    flair = null;
    if (move?.shape === 'charge') { flair = 'dash'; return 3; }
    if (move?.shape === 'zones') { if (move.effect === 'blades') flair = 'rain'; return 1; }
    if (move?.shape === 'wave') return (move.fan ?? 1) >= 6 ? 2 : chain++ % 2;
    if (move?.shape === 'arc' && move.parry) { flair = 'riposte'; return 1; }
    if (move?.shape === 'arc' && (move.angle ?? 0) < Math.PI * 0.95 && move.power >= 1.3) { flair = 'heavy'; return 0; }
    if (style === 'charge' || style === 'cast') return 3;
    if (style === 'spin') return 2;
    return chain++ % 2;
  };
  const ease = (cur: number, to: number, rate: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
  const weight = {pitch:0,roll:0,twist:0,sink:0,recoil:0,deflect:0};
  const luminous = flash.filter(({m}) => m.userData.shidenLight);
  function update(dt: number, o: Parameters<EnemyModel['update']>[1]) {
    t += dt;
    if (phaseMotion) {
      if (dt > 0) phaseMotion.update(dt, o.phase ?? phaseMotion.phase, o.state, o.progress ?? 0, !!o.dazed);
      o = { ...o, ascension: phaseMotion };
    }
    if (o.state === 'windup' && last !== 'windup') { combo = pick(o.style, o.move); p = 0; }
    const prog = THREE.MathUtils.clamp(o.progress ?? 0, 0, 1);
    // Hunters use the same keyed poses as the player. Land the first
    // contact on the AI damage frame, even for the short dual-blade opener.
    const contact = moves[look.form][combo].strikes[0].at;
    if (o.dazed) p = 0;
    else if (o.state === 'windup') p = contact * (prog < 0.78
      ? 0.57 * THREE.MathUtils.smoothstep(prog, 0, 0.78)
      : 0.57 + 0.43 * ((prog - 0.78) / 0.22) ** 2);
    else if (o.state === 'strike') p = Math.max(p, contact + (1 - contact) * prog);
    else if (last !== 'idle') settle = 0.18;   // let the cut finish before the guard comes back
    if (o.state === 'idle') settle = Math.max(0, settle - dt);
    const attacking = !o.dazed && (o.state !== 'idle' || settle > 0);
    if (o.state === 'idle' && settle > 0) p = Math.min(1, p + dt * 4);
    last = o.state;
    // Gather weight over the rear foot, then open the hips into contact.
    // These offsets reach the skeleton before foot placement and two-hand IK.
    if (shiden) {
      const load = o.state === 'windup' ? Math.sin(Math.PI*prog) : 0;
      const cut = o.state === 'windup' ? THREE.MathUtils.smoothstep(prog,.73,1)
        : o.state === 'strike' ? 1-THREE.MathUtils.smoothstep(prog,.12,.88) : 0;
      const side = combo === 1 ? -1 : 1, rest = attacking || o.dazed ? 0 : 1-o.moving;
      const rate = cut ? 26 : 10;
      const pulse = 1 + .09*Math.sin(t*3) + .8*load + 1.25*cut;
      for (const light of luminous) light.m.emissiveIntensity = light.i * pulse;
      const rise = o.dazed ? 0 : o.ascension?.rise ?? 0;
      const rage = o.dazed ? 0 : o.ascension?.rage ?? 0;
      weight.pitch = ease(weight.pitch,-.24*rise+.048*rage*rest+.075*o.moving+.1*cut-.052*load+.023*rest*Math.sin(t*2.2),rate,dt);
      weight.twist = ease(weight.twist,.068*rage*(load-cut)+side*(.245*load-.22*cut)+.07*rest,rate,dt);
      weight.roll = ease(weight.roll,side*(.06*cut-.07*load)-.08*(o.look??0)*o.moving,rate,dt);
      weight.sink = ease(weight.sink,(flair==='dash'?.105:.062)*load+.04*cut+.009*rest*(1+Math.sin(t*2.2)),rate,dt);
    }
    av.update(dt, {
      impact: shiden ? weight : undefined,
      time: t, moving: o.dazed ? 0 : o.moving, walk: t,
      dash: o.state === 'strike' && o.style === 'charge',
      weaponForm: look.form, style: errant ? 'xia' : undefined,
      jumpY: o.air?.y,
      vy: o.air?.vy,
      look: o.look ?? 0,
      attack: attacking ? { combo, p } : null
    });
    // the technique's own carriage of the body (pick), on top of the cut
    const wind = o.state === 'windup' ? THREE.MathUtils.smoothstep(prog, 0, 1) : 0, strike = o.state === 'strike' ? prog : -1;
    let wx = 0, wy = 0, wl = 0;
    if (!o.dazed && (o.state !== 'idle' || settle > 0)) {
      if (flair === 'dash') wx = strike >= 0 ? 0.3 : 0.24 * wind;
      else if (flair === 'rain') { wx = -0.12 * wind; wl = strike >= 0 ? 0.28 + 0.22 * Math.sin(Math.PI * strike) : 0.28 * Math.max(0, wind - 0.65) / 0.35; }
      else if (flair === 'riposte') { wx = strike >= 0 ? 0.08 : -0.12 * wind; wy = strike >= 0 ? 0.12 : -0.32 * wind; }
      else if (flair === 'heavy') { wx = strike >= 0 ? 0.2 : 0.08 * wind; wy = strike >= 0 ? -0.18 : 0.38 * wind; }
    }
    const rate = o.state === 'strike' ? 30 : 12;
    lean.x = ease(lean.x, wx, rate, dt); lean.y = ease(lean.y, wy, rate, dt); lean.lift = ease(lean.lift, wl, rate, dt);
    body.rotation.x += lean.x; body.rotation.y += lean.y; body.position.y += lean.lift;   // body space: the root already carries his scale
    if (boss && !shiden) {
      // Keep the avatar's paired grip intact by moving both shoulders together.
      const charge = o.state === 'windup' ? Math.sin(Math.PI * prog) : 0;
      const drive = o.state === 'windup' ? THREE.MathUtils.smoothstep(prog, .72, 1)
        : o.state === 'strike' ? 1 - THREE.MathUtils.smoothstep(prog, .21, 1) : 0;
      const rest = attacking || o.dazed ? 0 : 1 - o.moving;
      lean.twist = ease(lean.twist, .29 * charge - .31 * drive + rest * (.14 + .109 * Math.sin(t * 1.56)), rate, dt);
      lean.bow = ease(lean.bow, .09 * charge + .26 * drive + rest * (.11 + .046 * Math.sin(t * 2.37)), rate, dt);
      lean.roll = ease(lean.roll, -.13 * charge + .14 * drive + .085 * rest * Math.sin(t * 1.56 - .6), rate, dt);
      const mantle = o.ascension;
      if (mantle && !o.dazed) {
        B.Spine.rotateX(-.24 * mantle.rise + .048 * mantle.rage * rest);
        B.Spine1.rotateY(.068 * mantle.rage * (charge - drive));
        B.Neck.rotateX(-.035 * mantle.rage * rest);
      }
      B.Spine.rotateX(lean.bow);
      B.Spine1.rotateY(lean.twist);
      B.Spine2.rotateZ(lean.roll);
      B.Neck.rotateY(-lean.twist * .76);
      B.Neck.rotateX(-lean.bow * .62);
    }
    // Body recoil also moves the attachment points of the helmet's cloth plume.
    if (o.dazed) { body.rotation.x += 0.32; body.rotation.z += Math.sin(t * 3.4) * 0.1; }
    if (o.hit) { body.rotation.x += o.hit.z * o.hit.weight * 0.22; body.rotation.z -= o.hit.x * o.hit.weight * 0.2; }
    errant?.update(dt, t, o.moving, o.state === 'strike');
    if (helmet) {
      B.Neck.getWorldPosition(torsoCapsule.a);
      B.Hips.getWorldPosition(torsoCapsule.b);
      torsoCapsule.r = 0.18 * root.scale.x;
      helmet.update(dt, o.dazed ? 0 : o.speed ?? o.moving * 5, colliders, root.position.y + 0.03);
      mantleCloth?.update(dt, o.dazed ? 0 : o.moving, colliders, root.position.y+.04);
      field?.update(dt, o.dazed ? 0 : o.moving, !o.dazed && o.state !== 'idle');
      vapor?.(dt, o.dazed ? 0 : o.moving, !o.dazed && o.state !== 'idle');
    }
  }
  function setFlash(f: number) {
    for (const { m, e, i } of flash) {
      m.emissive.copy(e).lerp(WHITE, Math.min(1, f));
      m.emissiveIntensity = Math.max(i, f * 0.9);
    }
  }
  const dispose = () => {
    errant?.dispose();
    field?.dispose();
    skinned?.skeleton.dispose();
    for (const geo of costumeGeometries) geo.dispose();
    for (const material of new Set(copies.values())) material.dispose();
    ring.geometry.dispose();
    ring.material.dispose();
  };
  return { root, ring, update, setFlash, dispose };
}
