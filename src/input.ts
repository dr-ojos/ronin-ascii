// Keyboard and mouse.
import * as THREE from 'three';
import { canvas } from './renderer';
import { changeDensity } from './ascii';
import { toggleSurfaceGlyphs } from './surface-glyphs';
import { clearAttackQueue, tryAttack, tryDash, tryJump, tryOrbAttack } from './player';
import { challenge } from './errant-duel';
import { resolveErrantDuel, nearEclipseAltar, openEclipseAltar, reset } from './encounters';
import { snapCamera } from './camera';
import { nearRelic, tryOpen } from './loot';
import { tryUseDungeonPortal } from './dungeon';
import { trySpecial } from './special';
import { pressKi, releaseKi } from './ki';
import { tryDrinkPotion } from './potion';
import { cycleRangedElement } from './elemental-orb';
import { cycleCompanion, shadowKey, trySummonCompanion } from './companions';
import { cycleTechnique } from './techniques';
import { tryTrade } from './travelers';
import { tryTalkTemple } from './temples';
import { tryTalk } from './shop';
import { commitStartingElement } from './melee-elements';
import { saveVault } from './vault';
import { menuKey } from './menu';
import { inventoryButton, toggleInventory } from './inventory';
import { resetWeapons } from './weapons';
import { resetArmor } from './armor';
import { dressUp } from './outfit';
import { sfx } from './sfx';
import { showMsg, overlay } from './hud';
import { player, state, keys } from './state';
import { resetMinimap, zoomBigMap } from './minimap';
import { toggleLevelMenu } from './level-menu';
import { startRun } from './progression';
import { toggleInfo } from './info';
import { nearTravelGate, resetTeleport, tryShopTravel } from './teleport';

/** camera heading when photo mode was switched on */
let photoYaw = 0;
type AttackKey = 'KeyK' | 'KeyL';
const COMBINED_ATTACK_WINDOW_MS = 70;
let pendingAttack: { key: AttackKey; timer: number } | undefined;

function clearPendingAttack() {
  if (pendingAttack) window.clearTimeout(pendingAttack.timer);
  pendingAttack = undefined;
}

function canUseAttackKeys() {
  return state.playing && !state.dead && !state.menu && !state.photo;
}

function flushAttackKey() {
  const key = pendingAttack?.key;
  clearPendingAttack();
  if (!key || !canUseAttackKeys()) return;
  tryAttack(key === 'KeyL' ? 'heavy' : 'light');
}

function pressAttackKey(key: AttackKey) {
  if (!canUseAttackKeys()) return;
  if (pendingAttack && pendingAttack.key !== key && keys[pendingAttack.key]) {
    clearPendingAttack();
    tryAttack('combined');
    return;
  }
  flushAttackKey();
  pendingAttack = { key, timer: window.setTimeout(flushAttackKey, COMBINED_ATTACK_WINDOW_MS) };
}

/** let go of every held key: the ronin stops instead of running on by himself */
function releaseKeys() {
  clearAttackQueue();
  clearPendingAttack();
  for (const k in keys) keys[k] = false;
}
const duel = document.querySelector<HTMLDialogElement>('#errant-duel')!;
export function promptErrantDuel() {
  if (!challenge || duel.open) return;
  releaseKeys();
  state.kiCharging = false;
  showMsg('');
  const opening = challenge.errant === 'mist';
  duel.querySelector('h2')!.textContent = opening ? '¿Aceptas el duelo?' : '¿Quieres seguir combatiendo?';
  duel.querySelector('[value=yes] span')!.textContent = opening ? 'Sí, acepto' : 'Sí, seguir';
  duel.querySelector('[value=no] span')!.textContent = opening ? 'No, gracias' : 'No, terminar';
  duel.showModal();
}
function chooseDuel(fight: boolean) {
  if (!duel.open) return;
  duel.close();
  resolveErrantDuel(fight);
}
duel.addEventListener('cancel', event => event.preventDefault());
for (const button of duel.querySelectorAll('button')) {
  button.addEventListener('click', () => chooseDuel(button.value === 'yes'));
}
addEventListener('keydown', event => {
  if (!duel.open) return;
  event.stopImmediatePropagation();
  if (event.repeat) { event.preventDefault(); return; }
  if (event.key === '1' || event.key === '2') {
    event.preventDefault();
    chooseDuel(event.key === '1');
  }
}, true);
const isMeta = (e: KeyboardEvent) => e.key === 'Meta' || e.code === 'MetaLeft' || e.code === 'MetaRight' || e.code === 'OSLeft' || e.code === 'OSRight';
// a key let go while the page has no focus (another window, the address bar, the find bar) never sends its keyup
addEventListener('blur', releaseKeys);
addEventListener('visibilitychange', () => { if (document.hidden) releaseKeys(); });
// ⌘W / ⌘Q (Ctrl+W on Windows) close the tab or the whole browser and the page cannot stop them: the thumb on
// SPACE slides onto ⌘ easily. During a run the browser asks first instead of throwing the game away.
addEventListener('beforeunload', e => {
  if (!state.playing || state.dead) return;
  e.preventDefault();
  e.returnValue = '';
});
addEventListener('keydown', e => {
  if (state.dead) {
    // Leave Tab and activation to the modal. Held jump must not trigger a retry.
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
    return;
  }
  // the title screen's fields and buttons keep their keys (typing an email must not mute the sound)
  if (!state.menu && (e.target as HTMLElement | null)?.closest?.('#overlay')) return;
  // macOS sends no keyup for keys let go while ⌘ is held: W would stay "pressed" and the ronin run forever.
  // ⌘ (or Ctrl) + a key is a browser shortcut, never a game key.
  if (isMeta(e)) { releaseKeys(); return; }
  if (e.metaKey || e.ctrlKey) return;
  if (e.code === 'KeyH' && !e.metaKey && !e.ctrlKey && !e.altKey && (!state.menu || state.menu === 'info')) {
    if (!e.repeat && (state.menu === 'info' || (state.playing && !state.dead))) toggleInfo();
    e.preventDefault();
    return;
  }
  if (e.code === 'KeyI' && !e.metaKey && !e.ctrlKey && !e.altKey && (!state.menu || state.menu === 'inventory')) {
    if (!e.repeat) toggleInventory(document.activeElement === inventoryButton);
    e.preventDefault();
    return;
  }
  if (e.code === 'KeyU' && !e.metaKey && !e.ctrlKey && !e.altKey && (!state.menu || state.menu === 'level')) {
    if (!e.repeat) toggleLevelMenu();
    e.preventDefault();
    return;
  }
  if (menuKey(e)) return;   // an open menu takes the keys
  if ((e.target as HTMLElement | null)?.closest?.('#map-travel') && (e.code === 'Enter' || e.code === 'Space')) return;
  if (e.target === inventoryButton && (e.code === 'Enter' || e.code === 'Space')) return;
  keys[e.code] = true;
  if (state.bigMap && e.code.startsWith('Arrow')) e.preventDefault();   // they slide the zoomed map (minimap.ts)
  // stunned by a calamity's shockwave (calamity-ward.ts): no blows, dodges, techniques or escapes until it passes
  if (player.stunT > 0 && state.playing && !state.dead && ['Space', 'KeyV', 'KeyK', 'KeyL', 'KeyJ', 'KeyZ', 'KeyX', 'KeyO', 'KeyP', 'KeyR', 'KeyC', 'KeyB', 'Semicolon'].includes(e.code)) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) tryJump(e.timeStamp); }
  if (!e.repeat && e.code === 'KeyV') tryDash();
  if (!e.repeat && (e.code === 'KeyK' || e.code === 'KeyL')) pressAttackKey(e.code);
  if (!e.repeat && e.code === 'KeyE' && !state.bigMap) {
    if (nearRelic()) tryOpen();
    else if (!tryTalk() && !tryTalkTemple() && !tryUseDungeonPortal()) {
      if (nearEclipseAltar() && !state.photo) openEclipseAltar();
      else if (nearTravelGate()) state.bigMap = true;
      else if (!tryTrade()) tryOpen();
    }
  }
  if (!e.repeat && e.code === 'KeyB' && state.playing && !state.dead) tryShopTravel();
  if (!e.repeat && e.code === 'KeyX') tryDrinkPotion();
  if (!e.repeat && e.code === 'KeyZ') pressKi();
  if (!e.repeat && e.code === 'KeyJ' && canUseAttackKeys()) tryAttack('sweep');
  if (!e.repeat && e.code === 'KeyC' && canUseAttackKeys() && !state.bigMap) shadowKey();
  if (!e.repeat && e.code === 'KeyR' && state.playing && !state.dead && !state.photo) {
    // Shift is also sprint. Check held directions before the first movement frame,
    // and actual motion while the player is coming to a stop.
    const moving = keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || player.moving > 0.25 || player.dashT > 0;
    if (e.shiftKey && !moving) cycleCompanion();
    else trySummonCompanion();
  }
  // Ñ launches the elemental ranged orb (3 charges); SHIFT+Ñ cycles Fuego / Rayo / Agua / Viento
  if (!e.repeat && (e.code === 'Semicolon' || e.key === 'ñ' || e.key === 'Ñ')) {
    e.preventDefault();
    if (e.shiftKey) { if (state.playing && !state.dead && !state.photo) cycleRangedElement(); }
    else tryOrbAttack(e.timeStamp);
  }
  if (!e.repeat && (e.code === 'KeyO' || e.code === 'KeyP') && canUseAttackKeys()) {
    const slot = e.code === 'KeyO' ? 1 : 2;
    if (!e.shiftKey) trySpecial(slot);
    else if (state.learnedTechniques.length > 2) {
      showMsg(`${e.code === 'KeyO' ? 'O' : 'P'} · ${cycleTechnique(slot).name.toUpperCase()}`, 1.2);
    } else {
      showMsg('Aprende más técnicas en los templos ◆ del mapa (N).\nLos cofres contienen sellos de jade.\nMayús + O o P cambia la técnica de esa tecla.', 3);
    }
  }
  // Toggle once per press. Only density and map zoom support key repeat.
  if (e.repeat) { if (e.code !== 'Equal' && e.code !== 'Minus' && e.code !== 'NumpadAdd' && e.code !== 'NumpadSubtract' && e.key !== '+' && e.key !== '-') return; }
  if (e.code === 'KeyT') {
    state.viewMode = state.viewMode === '3d' ? 'hybrid' : '3d';
    showMsg(state.viewMode === 'hybrid' ? 'MODO MIXTO · personajes, combate y entorno ASCII' : 'MODO 3D', 1.6);
  }
  if (e.code === 'KeyG') toggleSurfaceGlyphs();   // letters on the figures' surface <-> screen-grid characters
  if (e.code === 'KeyM') sfx.setMuted(!sfx.muted);
  if (e.code === 'KeyN') state.bigMap = !state.bigMap;
  if (e.code === 'KeyF') {
    // photo mode orbits the camera; leaving it puts the camera (and the minimap's north) back where it was
    if (state.photo) state.yaw = photoYaw; else photoYaw = state.yaw;
    state.photo = !state.photo; showMsg(state.photo ? 'MODO FOTO · F para volver' : '', state.photo ? 2 : 0.01); }
  const plus = e.key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd', minus = e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract';
  if (state.bigMap && !state.menu) { if (plus) zoomBigMap(1); if (minus) zoomBigMap(-1); }
  else { if (plus) changeDensity(-1); if (minus) changeDensity(1); }
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (pendingAttack?.key === e.code) flushAttackKey();
  if (e.code === 'KeyZ') releaseKi();
  if (isMeta(e)) releaseKeys();
});
// camera is fixed: the mouse no longer rotates the view
addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (!state.playing || state.dead || state.menu || state.bigMap || player.stunT > 0) return;
  if (e.button === 0) tryAttack();
  else if (e.button === 2) tryDash();
});
let mapWheel = 0;
addEventListener('wheel', e => {
  if (state.menu || state.dead || duel.open) return;
  if (state.bigMap) {   // trackpads send many small steps: one zoom level per notch
    mapWheel += e.deltaY;
    if (Math.abs(mapWheel) > 60) { zoomBigMap(mapWheel < 0 ? 1 : -1); mapWheel = 0; }
    return;
  }
  if (state.photo) state.photoDist = THREE.MathUtils.clamp(state.photoDist + e.deltaY * 0.01, 2, 40);
  else state.camDistUser = THREE.MathUtils.clamp(state.camDistUser + e.deltaY * 0.01, 3, 34);
}, { passive: true });
const defeat = document.querySelector<HTMLDialogElement>('#defeat')!;
defeat.addEventListener('cancel', e => e.preventDefault());
function resetRun() {
  if (defeat.open) {
    defeat.close();
    document.body.removeAttribute('data-defeat');
  }
  releaseKeys();
  reset();
  snapCamera();
}
defeat.querySelector('#retry')!.addEventListener('click', startGame);
defeat.querySelector('#main-menu')!.addEventListener('click', () => {
  state.playing = false;
  resetRun();
  dressUp();
  overlay.style.display = 'flex';
  dispatchEvent(new Event('ronin:home'));
});

/** the title screen's start button (title.ts) */
export function startGame() {
  (document.activeElement as HTMLElement | null)?.blur?.();   // the keys go back to the game, not the hidden button
  sfx.init(); overlay.style.display = 'none';
  if (state.dead || !state.playing) {
    resetRun();
    resetMinimap(); resetWeapons(); resetArmor(); dressUp(); startRun(); resetTeleport();
    commitStartingElement();
    saveVault();
  }
  state.playing = true;
}
document.getElementById('go')!.addEventListener('click', startGame);

// Unlock WebAudio on the first user gesture so background music plays softly even before starting a run.
function unlockAudio() {
  sfx.init();
  if (sfx.music.ctx === 'running') {
    removeEventListener('pointerdown', unlockAudio, true);
    removeEventListener('click', unlockAudio, true);
    removeEventListener('keydown', unlockAudio, true);
  }
}
addEventListener('pointerdown', unlockAudio, true);
addEventListener('click', unlockAudio, true);
addEventListener('keydown', unlockAudio, true);

