// One round trip per visit to Masa, via B or the on-screen buttons.
import * as THREE from 'three';
import { sam } from './avatar';
import { snapCamera } from './camera';
import { burst, impactRing } from './fx';
import { showMsg } from './hud';
import { sfx } from './sfx';
import { skyFlash } from './special';
import { player, state } from './state';
import { surfaceY } from './structures';
import { abandonShopDungeon, pauseDungeonForShop, resumeDungeonFromShop } from './dungeon';

/** right outside the stone steps of Masa's shop, facing the doorway and signboard */
export const SHOP_EXTERIOR = new THREE.Vector3(0, 0, -15.5);
const TELEPORT_CD = 10;
const SHOP_RADIUS = 30;
const distanceToShop = () => Math.hypot(player.pos.x - SHOP_EXTERIOR.x, player.pos.z - SHOP_EXTERIOR.z);

let cooldown = 0;
let origin: { pos: THREE.Vector3; face: number; yaw: number; dungeon: boolean; warned: boolean } | undefined;

export function canReturnFromShop() {
  return !!origin && !state.inDungeon && distanceToShop() <= SHOP_RADIUS;
}

function clearOrigin() {
  if (origin?.dungeon) abandonShopDungeon();
  origin = undefined;
}

export const teleportButton = document.createElement('button');
teleportButton.type = 'button';
teleportButton.id = 'teleport-btn';
teleportButton.hidden = true;
teleportButton.setAttribute('aria-label', 'Teletransportarse a las afueras de la tienda de Masa');
teleportButton.setAttribute('aria-keyshortcuts', 'B');
teleportButton.innerHTML = '<kbd aria-hidden="true">B</kbd> <span>Tienda</span>';
document.getElementById('combat-tools')!.prepend(teleportButton);

teleportButton.addEventListener('click', e => {
  e.stopPropagation();
  teleportButton.blur();
  tryShopTravel();
});

export function resetTeleport() {
  cooldown = 0;
  clearOrigin();
}

export function tryShopTravel(): boolean {
  if (!state.playing || state.dead || state.menu || state.photo || player.dancing || player.stunT > 0) return false;
  if (origin && canReturnFromShop()) {
    const dest = origin;
    origin = undefined;
    if (dest.dungeon && !resumeDungeonFromShop()) return false;
    travel(dest.pos, dest.face, dest.yaw);
    showMsg('Has vuelto al punto de partida', 1.6);
    return true;
  }
  if (!state.indoors && distanceToShop() < 7) {
    showMsg('Ya estás frente a la tienda de Masa', 1.4);
    return false;
  }
  if (cooldown > 0) {
    sfx.warn();
    showMsg(`Teletransporte recargando · ${Math.ceil(cooldown)} s`, 1.4);
    return false;
  }

  clearOrigin();
  const pos = player.pos.clone();
  pos.y -= player.jumpY; // land on the original floor, including rooftops
  origin = { pos, face: player.face, yaw: state.yaw, dungeon: state.inDungeon, warned: false };
  if (state.inDungeon) pauseDungeonForShop();
  const destination = SHOP_EXTERIOR.clone();
  destination.y = surfaceY(destination.x, destination.z);
  travel(destination, Math.PI, 0);
  showMsg('Tienda de Masa\nB para volver al punto de partida', 1.85);
  return true;
}

function travel(destination: THREE.Vector3, face: number, yaw: number) {
  // Departure talisman burst
  const from = new THREE.Vector3(player.pos.x, player.pos.y + 1.2, player.pos.z);
  impactRing(player.pos, 0x87efbd, 3.2);
  burst(from, 0x87efbd, 36, 5.5, 0.14);

  player.attackT = -1;
  player.orbCast = null;
  player.rushing = false;
  player.dashT = 0;
  player.snareT = 0;
  player.stunT = 0;
  player.jumpY = 0;
  player.jumpBuf = 0;
  player.vy = 0;
  player.airDashUsed = false;
  player.invuln = Math.max(player.invuln, 1.0);

  player.pos.copy(destination);
  player.face = face;
  state.yaw = yaw;
  state.indoors = false;
  sam.root.position.copy(player.pos);
  sam.root.rotation.y = player.face;
  snapCamera();

  // Arrival burst
  const to = new THREE.Vector3(player.pos.x, player.pos.y + 1.2, player.pos.z);
  impactRing(player.pos, 0xffd27a, 4.2);
  burst(to, 0xffd27a, 48, 6.5, 0.14);
  burst(to, 0x87efbd, 30, 5, 0.12);
  skyFlash(0.2);
  sfx.dash();
  sfx.chime(true);

  cooldown = TELEPORT_CD;
  updateTeleport(0);
}

let lastLabel = '';
export function updateTeleport(dt: number) {
  if (origin && (state.dead || !state.playing || !canReturnFromShop())) clearOrigin();
  if (origin && !origin.warned && distanceToShop() > SHOP_RADIUS / 2) {
    origin.warned = true;
    showMsg('Si te alejas más, perderás el regreso\nPulsa B para volver', 1.85);
  }
  if (cooldown > 0 && !state.menu && state.playing && !state.dead) {
    cooldown = Math.max(0, cooldown - dt);
  }
  const hidden = !state.playing || state.dead || state.photo;
  if (teleportButton.hidden !== hidden) teleportButton.hidden = hidden;
  const onCd = !origin && cooldown > 0;
  teleportButton.classList.toggle('cd', onCd);
  const label = origin ? 'Volver' : onCd ? `${Math.ceil(cooldown)} s` : 'Tienda';
  if (label !== lastLabel) {
    lastLabel = label;
    teleportButton.setAttribute('aria-label', origin ? 'Volver al punto de partida' : 'Ir a la tienda de Masa');
    const span = teleportButton.querySelector('span');
    if (span) span.textContent = label;
  }
}
