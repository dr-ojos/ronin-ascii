// Healing potions (X): restock at Masa's shop, in chests or from fallen enemies. One sip heals part of your life at once
// and the rest over a moment; a short pause keeps them from being chugged one after another.
import * as THREE from 'three';
import { burst, impactRing } from './fx';
import { showMsg } from './hud';
import { sfx } from './sfx';
import { player, state } from './state';
import { rules } from './difficulty';
import { saveVault } from './vault';

export const POTION_PRICE = 100;
export const potionsFull = () => state.potions >= rules().capacity;
const HEAL = 0.4;          // share of max life a potion restores
const INSTANT = 0.6;       // ...of which this much right away, the rest over REGEN seconds
const REGEN = 1.5;
const COOLDOWN = 2;

let cd = 0, regenLeft = 0, regenRate = 0, sparkT = 0;
const at = new THREE.Vector3();

export const potionCooldown = () => cd;

export function tryDrinkPotion() {
  if (!state.playing || state.dead || state.menu || state.photo) return;
  if (cd > 0) return;
  if (state.potions <= 0) { showMsg('Sin pociones · visita a Masa, abre cofres o derrota enemigos', 2.2); return; }
  if (player.hp >= player.maxHp) { showMsg('ya tienes la vida llena', 1.2); return; }
  state.potions--; cd = COOLDOWN;
  if (rules().fullHeal) {
    player.hp = player.maxHp;
    regenLeft = 0;
  } else {
    const total = player.maxHp * HEAL;
    player.hp = Math.min(player.maxHp, player.hp + total * INSTANT);
    regenLeft = total * (1 - INSTANT); regenRate = regenLeft / REGEN;
  }
  at.set(player.pos.x, player.pos.y + 1.1, player.pos.z);
  burst(at, 0x5cff9d, 50, 3.5, 0.14); burst(at, 0xffffff, 18, 2, 0.1);
  impactRing(player.pos, 0x5cff9d, 2.6);
  sfx.chime(false);
  showMsg(`+ POCIÓN DE CURACIÓN · quedan ${state.potions}`, 1.4);
}

/** Return how many potions actually fit. */
export function addPotions(n: number) {
  const got = Math.max(0, Math.min(n, rules().capacity - state.potions));
  state.potions += got;
  return got;
}

export function buyPotion() {
  if (state.mon < POTION_PRICE || !addPotions(1)) return false;
  state.mon -= POTION_PRICE;
  saveVault();
  return true;
}

export function updatePotion(dt: number) {
  cd = Math.max(0, cd - dt);
  if (regenLeft <= 0) return;
  const h = Math.min(regenLeft, regenRate * dt);
  regenLeft -= h; player.hp = Math.min(player.maxHp, player.hp + h);
  if ((sparkT -= dt) <= 0) {
    sparkT = 0.12;
    burst(at.set(player.pos.x, player.pos.y + 0.4, player.pos.z), 0x5cff9d, 5, 1.6, 0.09);
  }
}

export function resetPotions() { state.potions = rules().initial; cd = 0; regenLeft = 0; }
