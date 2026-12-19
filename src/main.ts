// Ronin ASCII: entry point. Wires the modules together and runs the frame loop.
import * as THREE from 'three';
import { devHooks } from './dev-hooks';   // first: a dev `?seed=` must replace Math.random before the world is built
import './assets';
import { renderer, scene, camera } from './renderer';
import { createCrowd } from './crowd';
import { renderWorld, worldSceneDepth } from './world-effects';
import { ACTOR_LAYER, cellMat, renderHybrid, resizeAscii, fitActorGrid, asciiSceneDepth } from './ascii';
import { animSamurai, sam } from './avatar';
import { renderRiverReflection } from './water';
import { renderWarriorStage } from './warrior-stage';
import { renderEclipseAura, renderErrantAura, renderJinOutline } from './jin-outline';
import { jinFlamePalette, updateOutfit } from './outfit';
import { updateSparks, updateWeaponJewels } from './katana-fx';
import { clearInspection, frameDesign } from './dawn-stage';
import { displayedWeapon } from './weapons';
import { updateRain, updateWorld, updateSky, setSunsetLighting } from './world';
import { updateMinimap, saveMinimap, loadMinimap, FOG_CELLS } from './minimap';
import { DEFEAT_CAMERA_DURATION, updateCamera, updateLightDir } from './camera';
import { overlay, updateHud } from './hud';
import { updatePickupTags } from './loot';
import { updateInventoryButton } from './inventory';
import { updateInfoButton, toggleInfo } from './info';
import { updateTeleport } from './teleport';
import { syncQuality } from './apply-quality';
import { update } from './game';
import { advanceFrame, frameTiming } from './frame-steps';
import { cineTimeScale, updateCinematic } from './cinematic';
import { state, player } from './state';
import { setDetailedSurfaces } from './surfaces';
import { fitGlyphs, setActorAscii } from './surface-glyphs';
import { promptErrantDuel } from './input';
import { challenge } from './errant-duel';
import { hasErrantMist } from './errant-mist';
import { connectAvatar, refreshSavedClasses, hasLocalSelection } from './class-select';
import { outfitClass } from './class-outfit';
import './level-menu';
import { connectSaveData } from './account';
import { devSetLevel, gainXp } from './progression';
import { activeWorldEvent, resetWorldEvents, showcaseWorldEvent, triggerWorldEvent } from './world-events';
import { enterDungeon, enterKuroCastle, exitDungeon, spawnOverworldPortal } from './dungeon';
import { enemies } from './enemies';
import { sfx } from './sfx';
import { updateVillagers } from './villagers';
import { prepareTexture, restoreTextures } from './world-textures';
import { prepareCombat } from './combat-programs';

connectAvatar(outfitClass);
connectSaveData({ saveMinimap, loadMinimap, FOG_CELLS, refreshSavedClasses, hasLocalSelection });
export { toggleInfo };

setSunsetLighting(true);
setDetailedSurfaces(true);
const clock = new THREE.Clock();
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const timing = frameTiming();
const defeat = document.querySelector<HTMLDialogElement>('#defeat');
let defeatDrawn = false;
function invalidateFrame() {
  timing.suspend();
  defeatDrawn = false;
}
document.addEventListener('visibilitychange', invalidateFrame);
addEventListener('pageshow', invalidateFrame);
renderer.domElement.addEventListener('webglcontextrestored', invalidateFrame);
renderer.domElement.addEventListener('webglcontextrestored', restoreTextures);

function simulate(dt: number, elapsed: number) {
  if (challenge) return 0;
  // a technique's cinematic slows time (cinematic.ts), on its own clock
  updateCinematic(dt);
  if (!state.menu) dt *= cineTimeScale();
  if (state.hitStop > 0) { state.hitStop -= dt; dt *= 0.1; }
  // photo mode freezes the game: never leave the ronin hidden mid-blink
  if (state.photo) { state.time += dt; state.yaw += dt * 0.35; sam.root.visible = true; } else update(dt, elapsed);
  return dt;
}

const drawCrowd = createCrowd();

function frame() {
  requestAnimationFrame(frame);
  // Keep the final full-quality image under the defeat dialog. Its buttons
  // and CSS animation remain live, without redrawing the entire battle.
  if (document.hidden || (defeatDrawn && state.dead && defeat?.open)) return;
  defeatDrawn = state.dead && !!defeat?.open && state.deathTime >= DEFEAT_CAMERA_DURATION && !hasErrantMist();
  if (challenge) {
    promptErrantDuel();
    timing.suspend();
    return;
  }
  let elapsed = clock.getDelta();
  // The opaque cover and account form have no visible 3D scene.
  if (state.showcase && !state.menu && overlay.dataset.step !== 'pick' && overlay.style.display !== 'none') {
    prepareCombat(state.viewMode === 'hybrid', false);
    prepareTexture(renderer);
    return;
  }
  const active = state.playing && !state.dead && !state.menu && !state.photo;
  elapsed = timing.next(elapsed, active);
  if (import.meta.env.DEV) elapsed = devHooks.dt(elapsed);
  // Only simulate extra steps. The avatar, camera and GPU see the final pose once.
  const dt = advanceFrame(elapsed, active, simulate);
  const weapon = displayedWeapon();
  animSamurai(dt, weapon.form ?? 'katana', weapon.jinBlade);
  updateOutfit(dt);
  if (state.showcase && !state.menu && overlay.dataset.step === 'pick' && innerWidth > 820) {
    updateWeaponJewels(weapon);
    renderWarriorStage(sam, jinFlamePalette());
    if (import.meta.env.DEV) devHooks.after();
    return;
  }
  updateSparks(dt, !state.dead);
  updateWorld();
  updateVillagers(state.menu || state.photo ? 0 : dt);
  updateRain(dt);
  clearInspection(camera);
  updateCamera(dt, weapon.len);
  if (weapon.design) frameDesign(camera, sam, state.menu === 'shop' && !state.photo);
  updateSky(camera.position);
  updateLightDir();
  updateHud(dt, !!challenge);
  updatePickupTags();
  updateInventoryButton(dt);
  updateInfoButton();
  updateTeleport(dt);
  updateMinimap(dt);
  cellMat.uniforms.uMode.value = state.colorMode;
  syncQuality();
  const hybrid = state.viewMode === 'hybrid';
  setActorAscii(hybrid);
  // Size the surface letters by the projected height, including figures with glyphs in 3D.
  const fr = sam.root.position;
  _a.set(fr.x, fr.y, fr.z).project(camera); _b.set(fr.x, fr.y + 1.8, fr.z).project(camera);
  const tall = Math.abs(_b.y - _a.y) * 0.5 * renderer.domElement.height;
  fitGlyphs(tall);
  renderRiverReflection(sam.root, ACTOR_LAYER);
  drawCrowd(scene, enemies, () => {
    if (hybrid) {
      fitActorGrid(tall);
      renderHybrid(scene, camera);
    } else renderWorld();
  });
  if (state.playing && !state.menu && !state.dead) prepareCombat(hybrid);
  const depth = hybrid ? asciiSceneDepth : worldSceneDepth;
  renderEclipseAura(enemies, depth, state.time);
  renderErrantAura(enemies, depth, state.time);
  if (state.cls === 'jinwoo' && !state.dead) renderJinOutline(sam, depth, state.time, jinFlamePalette());
  if (import.meta.env.DEV) devHooks.after();
}

addEventListener('resize', () => {
  invalidateFrame();
  renderer.setSize(innerWidth, innerHeight);
  resizeAscii();   // Mixto must also fit after a resize in 3D.
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// dev only: lets the browser console move the samurai around the world (__ronin.player.pos.set(x, 0, z))
if (import.meta.env.DEV) {
  Object.assign(window, { __ronin: { state, player, scene, renderer, camera, THREE, enemies, sfx, progress: { gainXp, setLevel: devSetLevel }, triggerEvent: triggerWorldEvent, showcaseEvent: showcaseWorldEvent, activeEvent: activeWorldEvent, resetEvents: resetWorldEvents, dungeon: { enter: enterDungeon, exit: exitDungeon, spawnPortal: () => spawnOverworldPortal() }, kuroCastle: { enter: enterKuroCastle, exit: exitDungeon } } });
  // Dev-only hotkeys (4–9, 0 and -) to summon and inspect each colossal world-event boss right in front of you
  addEventListener('keydown', e => {
    if (e.repeat || !state.playing || state.dead || state.menu) return;
    if (e.code === 'Digit4') showcaseWorldEvent('invierno');
    else if (e.code === 'Digit5') showcaseWorldEvent('pantano');
    else if (e.code === 'Digit6') showcaseWorldEvent('guerra');
    else if (e.code === 'Digit7') showcaseWorldEvent('eclipse');
    else if (e.code === 'Digit8') showcaseWorldEvent('tempestad');
    else if (e.code === 'Digit9') showcaseWorldEvent('forja');
    else if (e.code === 'Digit0') showcaseWorldEvent('vacio');
    else if (e.code === 'Minus') showcaseWorldEvent('abismo');
  });
}

// dev only: repeatable scenes, captures and frame statistics for the art direction (dev-capture.ts)
if (import.meta.env.DEV) void import('./dev-capture');
frame();
