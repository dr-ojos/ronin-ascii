// The player's samurai (mocap rig if the model loaded, procedural otherwise) and its per-frame animation.
import * as THREE from 'three';
import { agedTrim, antique } from './vesture';
import { heroSpin } from './hero-spin';
import { rigGltf } from './assets';
import { createSamurai } from './samurai';
import { createRealSamurai } from './rig';
import { wind as natureWind } from './nature';
import { scene } from './renderer';
import { ACTOR_LAYER } from './ascii';
import { CLS, tagTree } from './materials';
import { updateNature, placeMoonShadow } from './world';
import { enemies } from './enemies';
import { player, state } from './state';
import { surfaceY, wadeDepth } from './structures';
import { WADE_SINK } from './water';
import { angDiff } from './utils';
import { shopRoninPos, shopRoninFacing, shopStageActive } from './shop-stage';
import { mangaFinish } from './manga-art';
import { createWeaponModels } from './weapon-models';
import { forgeSteel } from './weapon-forge';
import { attackForm, attackMove } from './combat-moves';
import { castPose } from './orb-motion';
import { attackPose } from './attack-timing';
import { heroMotion } from './body-motion';
import type { WeaponForm } from './types';

export const sam = rigGltf ? createRealSamurai(rigGltf) : createSamurai();
// luminous armour: each material glows softly with its own colour (cloned so the oni keep theirs)
{
  const done = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  sam.root.traverse(obj => {
    const o = obj as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
    let m = done.get(o.material);
    if (!m) {
      m = o.material.clone();
      // only a whisper of self-light so the blacks keep their colour; the scene lights do the rest
      if (m.userData.illustrated) { m.emissiveIntensity = 0; }
      else if (m.map) { m.emissive.set(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.04; }
      else { m.emissive.copy(m.color); m.emissiveIntensity = 0.05; }
      // Enable live elemental cloth/surface shader on the player's robe, sleeves, hood, and body
      if (!m.userData.asciiSkin && m.userData.role !== 'hat') m.userData.playerElemFx = true;
      if (m.userData.role === 'hat') agedTrim(m, 'cloth');
      else if (m.userData.engraved || (m.userData.role === 'lacquer' && !m.userData.illustrated)) antique(m);
      done.set(o.material, m);
    }
    o.material = m;
  });
}
// glowing blade (the extruded mesh inside the katana group)
// forged steel (weapon-forge.ts): the hamon, its nie and the folded grain are painted from the blade's own coordinates
export const bladeMat = forgeSteel(new THREE.MeshStandardMaterial({ color: 0xf4f9ff, metalness: 0.65, roughness: 0.14, emissive: 0xa6dcff, emissiveIntensity: 2.2, envMapIntensity: 1.2 }));
export const showWeaponModel = createWeaponModels(sam, bladeMat);
sam.root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.castShadow) o.layers.enable(ACTOR_LAYER); });
mangaFinish(sam.root);
tagTree(sam.root, CLS.actor);
scene.add(sam.root);

// Fall backwards around the hips, keeping the contact shadow horizontal.
let settled = false;
function collapse(fall: number) {
  const { x, z } = player.pos, dx = Math.sin(player.face), dz = Math.cos(player.face);
  const rise = surfaceY(x - dx, z - dz) - surfaceY(x + dx, z + dz);
  const slope = THREE.MathUtils.clamp(Math.atan2(rise, 2), -.45, .45);
  const angle = (Math.PI / 2 + slope) * fall;
  sam.body.rotation.x = -angle;
  sam.body.position.z = .9 * Math.sin(angle);
  const air = Math.max(0, player.jumpY - 12 * state.deathTime ** 2);
  sam.body.position.y += air + (.19 + .9 * Math.sin(slope)) * fall - .08 * Math.sin(Math.PI * fall);
  sam.body.updateMatrixWorld(true);
  settled = fall === 1 && air === 0;
}

function footSurface(x: number, z: number) {
  return surfaceY(x, z) - wadeDepth(x, z) * WADE_SINK;
}

export function animSamurai(dt: number, weaponForm: WeaponForm, jinBlade = false) {
  updateNature(state.time, player.pos);
  const push = natureWind.uPush.value;
  push[0].set(player.pos.x, player.pos.z, state.dead ? 2.6 : 1.5, 0);
  for (let i = 1; i < push.length; i++) {
    const en = enemies[i - 1];
    if (en) push[i].set(en.g.position.x, en.g.position.z, 1.3 * en.scale, 0); else push[i].set(-999, -999, 0.001, 0);
  }
  if (state.dead && settled) return;
  settled = false;
  sam.body.rotation.x = sam.body.position.z = 0;
  const fall = state.dead ? THREE.MathUtils.smoothstep(state.deathTime, .04, .88) : 0;
  const trading = shopStageActive();
  const showcase = state.showcase && !state.menu;
  const idlePreview = trading || showcase || state.dead;
  if (idlePreview || !state.playing) heroMotion.reset();
  if (state.dead || showcase) {
    sam.root.visible = true;
    sam.root.rotation.z = 0;
  }
  sam.root.position.copy(trading ? shopRoninPos : player.pos);
  if (showcase) sam.root.position.y += 0.087; // surface of the raised stone paving
  let facing = showcase ? state.yaw + (state.cls === 'igris' ? -0.13 : 0.12) + 0.15 * Math.sin(state.time * 0.58) + state.showcaseTurn : player.face + heroSpin.yaw;   // Espadas Voladoras: he turns twice with the whirl
  if (trading) facing = shopRoninFacing + (sam.root.userData.previewCape ? Math.PI + .32 : -.15) + 0.19 * Math.sin(state.time * 0.83);
  sam.root.rotation.y = facing;
  let look = 0, best = 12;
  for (const en of enemies) {
    const dx = en.g.position.x - player.pos.x, dz = en.g.position.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < best) { best = d; look = angDiff(Math.atan2(dx, dz), player.face); }
  }
  if (!idlePreview && player.attackT >= 0 && player.melee) weaponForm = attackForm(state.weapon, weaponForm);
  const sidearm = sam.offhand.userData.xiaSidearm === true;
  const draw = sidearm && state.cls === 'xia' && !idlePreview && player.melee &&
    player.attackT >= 0 && !player.orbCast && (player.attackKind === 'sweep' || player.attackKind === 'heavy');
  sam.update(dt, {
    impact: heroMotion.sample(state.time, facing),
    ground: !idlePreview && state.playing && !player.dancing ? footSurface : undefined,
    fall, time: state.time, moving: idlePreview ? 0 : player.moving, walk: player.walk,
    showWeapon: trading, style: state.cls, weaponForm, jinBlade, portrait: showcase,
    dash: !idlePreview && (player.dashT > 0 || player.rushing),
    jumpY: idlePreview ? 0 : player.jumpY,
    vy: idlePreview ? 0 : player.vy,
    land: idlePreview ? 0 : Math.min(1, player.landT / 0.16),
    look: !idlePreview && Math.abs(look) < 1.6 ? look : 0,
    attack: !idlePreview && player.attackT >= 0 ? {
      combo: player.combo, draw, sweep: player.attackKind === 'sweep', plunge: player.attackKind === 'combined',
      orb: player.orbCast ? (player.orbCast.drop ? 'drop' : 'forward') : undefined,
      p: player.orbCast ? castPose(player.attackT, player.orbCast.release, player.attackDur)
        : player.attackKind === 'combined' ? player.attackT / player.attackDur
        : attackPose(player.attackT / player.attackDur, attackMove(weaponForm, player.attackKind, player.combo, state.cls))
    } : null
  });
  if (state.dead) collapse(fall);
  placeMoonShadow(sam.root.position);
}
