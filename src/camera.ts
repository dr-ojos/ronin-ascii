// Third-person camera (zoom, photo mode, shake, pulled in front of buildings) and the on-screen
// moonlight direction used by the ASCII pass for lit / shadowed contours.
import * as THREE from 'three';
import { isNorthernBoss } from './northern-bosses';
import { enemies } from './enemies';
import { veiled } from './lycaon-veil';
import { camera } from './renderer';
import { kuroCourtyardFraming } from './kuro-castle';
import { updateKuroGatehouseView, updatePavilionView } from './structures';
import { updateDungeonView } from './dungeon-architecture';
import { START_POINT } from './market-villages';
import { updateTravelGateView } from './waysides';
import { eclipseView } from './eclipse-art';
import { updateTempleView } from './temple-grounds';
import { bufSize, cellMat } from './ascii';
import { nearBlockers, moonDir, keyLight } from './world';
import { formKey } from './manga-art';
import { groundY } from './terrain';
import { shopCameraPos, shopFocus, shopStageActive } from './shop-stage';
import { dungeonFloorY, player, state } from './state';
import { applyCameraFeel, resetHitFeel } from './hit-feel';
import { bossFocus, cineCam } from './cinematic';

const tmp = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const shopRight = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const camRay = new THREE.Raycaster();
const gameFov = camera.fov;
let forgeWeight = 0, griffinWeight = 0, giantPull = .18;
/** snap the camera target immediately to the player (used after teleports so the camera never whips across the map) */
export function snapCamera() {
  deathShot = undefined;
  camTarget.set(player.pos.x, player.pos.y + 1.5, player.pos.z);
  forgeWeight = griffinWeight = 0;
  resetHitFeel();
}
// Start at the actual gameplay lens, including any boss framing or manual zoom.
export const DEFEAT_CAMERA_DURATION = 1.65;
let deathShot: { distance: number; pitch: number; yaw: number; target: THREE.Vector3 } | undefined;
function orbitFallen() {
  if (!deathShot) {
    const v = tmp.subVectors(camera.position, camTarget);
    deathShot = { distance: v.length(), pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)),
      yaw: Math.atan2(v.x, v.z), target: camTarget.clone() };
  }
  const t = state.deathTime, mix = THREE.MathUtils.smootherstep(t, 0, DEFEAT_CAMERA_DURATION);
  const distance = THREE.MathUtils.lerp(deathShot.distance, 6.1, mix);
  const yaw = deathShot.yaw + .23 * t;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  // Rise smoothly over a nearby attacker as the orbit passes behind them.
  let elevation = .6;
  for (const en of enemies) {
    if (!en.g.visible) continue;
    const dx = en.g.position.x - player.pos.x, dz = en.g.position.z - player.pos.z;
    const along = dx * sx + dz * sz;
    if (along <= 0 || along > 6.1 + en.scale) continue;
    const across = Math.abs(dx * sz - dz * sx);
    const aligned = 1 - THREE.MathUtils.smoothstep(across, .45 * en.scale, 1.65 * en.scale);
    const over = Math.min(1.25, Math.atan2(2.45 * en.scale, along));
    elevation = Math.max(elevation, THREE.MathUtils.lerp(.6, over, aligned * THREE.MathUtils.smoothstep(along, 0, .7)));
  }
  const pitch = THREE.MathUtils.lerp(deathShot.pitch, elevation, mix);
  camTarget.lerpVectors(deathShot.target, tmp.copy(player.pos).addScaledVector(camera.up, .2), mix);
  camera.position.set(sx * Math.cos(pitch), Math.sin(pitch), sz * Math.cos(pitch))
    .multiplyScalar(distance).add(camTarget);
  if (state.inDungeon) updateDungeonView(camera.position, camTarget);
  else camera.position.y = Math.max(camera.position.y, groundY(camera.position.x, camera.position.z) + 1.2);
  camera.lookAt(camTarget);
  updateArchitecture();
}

function updateArchitecture() {
  updateKuroGatehouseView(camera.position, camTarget);
  updateTravelGateView(camera.position, camTarget);
  updatePavilionView(camera.position, camTarget);
  updateTempleView(camera.position, camTarget);
  eclipseView(camera.position, camTarget);
}

export function updateCamera(dt: number, bladeLength: number) {
  if (state.dead) return orbitFallen();
  deathShot = undefined;
  // the look menu (custom.ts) and the title screen frame the samurai close up, like the photo mode
  const portrait = state.showcase && !state.menu && innerWidth > 820;
  const dress = state.menu === 'custom' || (state.showcase && !state.menu);
  // photo mode close up (F + wheel): the camera comes down to eye level and frames the face
  const close = state.photo ? THREE.MathUtils.clamp((5 - state.photoDist) / 3, 0, 1) : 0;
  camTarget.lerp(tmp.set(player.pos.x, player.pos.y + (portrait ? 1.04 : state.photo || dress ? 1.3 + 0.3 * close : 1.5), player.pos.z), Math.min(1, dt * 10));
  const cine = state.photo || dress ? null : cineCam();
  const courtyard = !state.inDungeon && !state.photo && !dress && !state.menu
    ? kuroCourtyardFraming(camTarget.x, camTarget.z)
      * THREE.MathUtils.smoothstep(state.camDistUser, 8, 17)
      * THREE.MathUtils.smoothstep(cine?.dist ?? 1, 0.76, 1)
    : 0;
  // The shop's panels leave the centre clear.
  const trading = state.menu === 'shop' && !state.photo;
  // Leave space above the hat for the tip of a raised ōdachi.
  const longBlade = THREE.MathUtils.smoothstep(bladeLength, 1.05, 1.78);
  const zoom = !trading ? 1 : (1 - .22 * longBlade) * Math.min(0.85, camera.aspect * 0.7);
  const fov = gameFov + courtyard * 6;
  if (camera.zoom !== zoom || camera.fov !== fov) {
    camera.zoom = zoom;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  if (shopStageActive() && !state.photo) {
    camera.position.copy(shopCameraPos);
    const halfHeight = camera.position.distanceTo(shopFocus) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / zoom;
    const halfWidth = halfHeight * camera.aspect;
    shopRight.set(shopCameraPos.z - shopFocus.z, 0, shopFocus.x - shopCameraPos.x).normalize();
    if (trading) {
      camera.lookAt(tmp.copy(shopFocus).addScaledVector(shopRight, -halfWidth * 0.035)
        .addScaledVector(camera.up, -halfHeight * (0.07 - .19 * longBlade)));
      return;
    }
    const occupied = Math.min(440, innerWidth * 0.41) + 24;
    camera.lookAt(tmp.copy(shopFocus).addScaledVector(shopRight, halfWidth * occupied / innerWidth));
    return;
  }
  // a technique's cinematic pushes the camera in, a little lower (cinematic.ts)
  const focus = state.photo || dress ? null : bossFocus();
  const fw = focus ? focus.weight : 0;
  // Keep the crown and floor markers together at normal play distance.
  // Never change the user's zoom, yaw or the framing of a cinematic.
  const forgeView = !dress && !state.photo && !state.indoors && !fw && cine?.dist === 1;
  const giant = forgeView && (enemies.find(e => (e.kind==='mordrath'||e.kind==='grifo'||e.kind==='lycaonSupremo'||isNorthernBoss(e.kind)) && e.hp>0 && e.state!=='return')
    ?? (veiled?.kind === 'lycaonSupremo' ? veiled : undefined));
  let wide = 0, front = 0;
  if (giant) {
    const at=giant.g.position;
    const d=Math.hypot(at.x-player.pos.x,at.z-player.pos.z);
    const ahead=(player.pos.x-at.x)*Math.sin(state.yaw)+(player.pos.z-at.z)*Math.cos(state.yaw);
    if(isNorthernBoss(giant.kind)){
      // Keep the high crests in frame while retaining the floor warnings.
      // Yield completely to a manual tilt or a close zoom.
      wide=(1-THREE.MathUtils.smoothstep(d,12,22))*THREE.MathUtils.smoothstep(state.camDistUser,10,19)
        * (1-THREE.MathUtils.smoothstep(Math.abs(state.pitch-.92),.02,.22))
        * THREE.MathUtils.smoothstep(ahead,-2,4);
      front=.64*wide;
    }else if(giant.kind==='grifo'){
      // Keep the player in view when the dive crosses the camera axis.
      wide=(1-THREE.MathUtils.smoothstep(d,24,35))*THREE.MathUtils.smoothstep(state.camDistUser,8,16);
      front=wide*THREE.MathUtils.smoothstep(ahead,0,8);
    }else if(giant.kind==='lycaonSupremo'){
      // Ten metres tall: step back from any side, and hold the shot while he crosses the veil.
      wide=(1-THREE.MathUtils.smoothstep(d,24,36))*THREE.MathUtils.smoothstep(state.camDistUser,8,16);
    }else{
      wide=(1-THREE.MathUtils.smoothstep(d,12,22))*THREE.MathUtils.smoothstep(state.camDistUser,8,16)
        * THREE.MathUtils.smoothstep(ahead,-4,3);
    }
  }
  if (giant) giantPull = giant.kind === 'lycaonSupremo' ? .5 : .18;
  // Follow the wing line at the default angle and yield to manual orbit.
  griffinWeight=forgeView ? THREE.MathUtils.damp(griffinWeight,front,5,dt) : 0;
  forgeWeight=forgeView ? THREE.MathUtils.damp(forgeWeight,wide,5,dt) : 0;
  if(forgeWeight<.001)forgeWeight=0;
  const smooth = THREE.MathUtils.smoothstep;
  const arc=griffinWeight*(1-smooth(Math.abs(state.pitch-.92),.02,.32));
  // inside Masa's shop the camera comes in closer (its roof is hidden, shop.ts)
  const camDist = (state.photo ? state.photoDist : portrait ? 3.48 : dress ? 4.4 : state.indoors ? Math.min(state.camDistUser, 11) : state.inDungeon ? Math.min(state.camDistUser, 19) : state.camDistUser) * (cine?.dist ?? 1) * (1 + 0.15 * fw + giantPull * forgeWeight - .32 * arc);
  // Let the upper tracery enter the frame as the player approaches the pass.
  // Release the view before going under it and keep free orbit and zoom intact.
  const approach = !state.inDungeon && !dress && !state.menu && !state.photo && cine?.dist === 1 && !forgeWeight
    ? (1-smooth(Math.abs(camTarget.x),6,17)) * smooth(Math.cos(state.yaw),.77,.98)
      * smooth(-camTarget.z,1190,1220) * (1-smooth(-camTarget.z,1237,1249))
      * smooth(state.camDistUser,10,19) * (1-smooth(Math.abs(state.pitch-.92),.04,.31))
    : 0;
  // See both workshops from the starting steps, then ease back to the
  // normal overhead view before crossing the torii or turning onto the road.
  const arrival = forgeView && !state.inDungeon && !state.menu
    ? (1-smooth(Math.hypot(camTarget.x-START_POINT.x,camTarget.z-START_POINT.z),2,14))
      * smooth(Math.cos(state.yaw),.84,.99) * smooth(state.camDistUser,10,19)
      * (1-smooth(Math.abs(state.pitch-.92),.04,.31))
    : 0;
  const outside = THREE.MathUtils.lerp(state.pitch, .44, arrival);
  const pitch = THREE.MathUtils.lerp(THREE.MathUtils.lerp(outside, .32, approach), .40, courtyard)-.63*arc;
  const basePt = state.photo ? (0.3 + Math.min(0.5, (state.photoDist - 3.2) * 0.025)) * (1 - close) - 0.03 * close : portrait ? 0.082 : dress ? 0.32 : pitch + (cine?.pitch ?? 0);
  const pt = THREE.MathUtils.lerp(basePt, 0.22, fw), cp = Math.cos(pt);
  camera.position.set(
    camTarget.x + Math.sin(state.yaw) * cp * camDist,
    camTarget.y + Math.sin(pt) * camDist,
    camTarget.z + Math.cos(state.yaw) * cp * camDist
  );
  // the shake itself is drawn once the shot is framed (hit-feel.ts); it decays on game time so it lasts through hitstop
  const trauma = state.shake;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.5);
  // Only low angles use obstacle hits to pull the camera forward.
  if (pt < 0.55) {
    camRay.camera = camera;
    camRay.set(camTarget, tmp.subVectors(camera.position, camTarget).normalize());
    camRay.far = camDist;
    const hit = camRay.intersectObjects(nearBlockers(player.pos.x, player.pos.z), true)[0];
    if (hit) camera.position.copy(camTarget).addScaledVector(tmp, Math.max(1.5, hit.distance - 0.4));
  }
  if (state.inDungeon) updateDungeonView(camera.position, camTarget);
  // never dig into a hillside
  const gy = (state.inDungeon ? dungeonFloorY(camera.position.x, camera.position.z) : groundY(camera.position.x, camera.position.z)) + 1.2;
  if (camera.position.y < gy) camera.position.y = gy;
  // the title screen keeps its panel on the left: aim a little left of the warrior so he stands on the right
  if (portrait) {
    const halfWidth = camDist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    camera.lookAt(tmp.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw)).multiplyScalar(-halfWidth * 0.42).add(camTarget));
    return;
  }
  if (fw > 0.002 && focus) {
    lookTarget.copy(camTarget).lerp(tmp.set(focus.pos.x, focus.pos.y + 3.1, focus.pos.z), fw * 0.78);
    camera.lookAt(lookTarget);
  } else {
    lookTarget.copy(camTarget);
    lookTarget.y += forgeWeight * 2.92 - griffinWeight * 1.69;
    lookTarget.x -= Math.sin(state.yaw)*griffinWeight*3;
    lookTarget.z -= Math.cos(state.yaw)*griffinWeight*3;
    lookTarget.z -= courtyard * 11.5 + arrival * 3.6;
    lookTarget.y += courtyard * 0.65;
    camera.lookAt(lookTarget);
  }
  if (cine?.roll) camera.rotateZ(cine.roll);   // a slight Dutch angle while a technique or boss reveal plays
  if (!state.photo && !dress) applyCameraFeel(camera, trauma);
  updateArchitecture();
}

const _l0 = new THREE.Vector3(), _l1 = new THREE.Vector3();
export function updateLightDir() {
  _l0.set(player.pos.x, player.pos.y + 1.2, player.pos.z).project(camera);
  _l1.set(player.pos.x, player.pos.y + 1.2, player.pos.z).addScaledVector(moonDir, 1.5).project(camera);
  const dx = (_l1.x - _l0.x) * bufSize.x, dy = (_l1.y - _l0.y) * bufSize.y, len = Math.hypot(dx, dy);
  if (len > 1e-3) cellMat.uniforms.uLight.value.set(dx / len, dy / len);
  // the figures' key light: a 3/4 light from the moon's side of the screen, a little above and in
  // front, so one side of the body is lit and the other turns into shadow (manga-art.ts FORM)
  const L = cellMat.uniforms.uLight.value;
  const k = formKey.value.set(L.x * 0.78, Math.max(L.y, -0.2) * 0.62 + 0.38, 0.62).normalize();
  _l0.copy(k).transformDirection(camera.matrixWorld);
  keyLight.position.set(player.pos.x, player.pos.y + 1.1, player.pos.z).addScaledVector(_l0, 3);
}
