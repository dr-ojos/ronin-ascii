// Weapon improvement over time: every weapon grows stronger (+0 to +15) through combat mastery
// (hits, kills, and time wielded) and can also be tempered directly at Masa's forge for mon.
// Past +15 only Masa can go on: he awakens the blade up to +20 with mon and the parts certain foes drop
// (forge-parts.ts). On top of that he sells specific refinements (weapon-mods.ts). Progress persists per
// weapon in the class vault (vault.ts).
import * as THREE from 'three';
import { player, state } from './state';
import { saveVault } from './vault';
import { burst, impactRing } from './fx';
import { sfx } from './sfx';
import { showMastery } from './hud';
import type { Weapon } from './weapons';
import { awakenRecipe, hasRecipe, spendRecipe } from './forge-parts';
import { forgePrice, MASTERY_MAX } from './forge-prices';
import { projectedReach } from './combat-moves';
import { modDmg, modReach, modSpeed } from './weapon-mods';
import { isFused } from './fusion';
import { fusedDmg, fusedReach, fusedSpeed } from './rare-elements';

export const MAX_WEAPON_LEVEL = 20;
/** mastery and plain tempering stop here; the levels above are awakened with forge parts */
export { MASTERY_MAX };
export const isAwakening = (lv: number) => lv >= MASTERY_MAX;

export const weaponLevel = (id: string) => Math.min(MAX_WEAPON_LEVEL, Math.max(0, state.weaponLevels[id] || 0));
export const weaponXp = (id: string) => Math.max(0, state.weaponXp[id] || 0);
export const weaponXpNeed = (lv: number) => lv >= MASTERY_MAX ? 0 : Math.round((80 + 70 * Math.pow(lv + 1, 1.45)) / 10) * 10;
export const weaponXpFrac = (id: string) => {
  const lv = weaponLevel(id);
  if (lv >= MASTERY_MAX) return 1;
  const need = weaponXpNeed(lv);
  return need > 0 ? Math.min(1, weaponXp(id) / need) : 1;
};

/** mon cost to temper a weapon one level immediately at Masa's forge */
export function weaponUpgradeCost(w: Weapon) {
  return forgePrice(w, weaponLevel(w.id));
}

/** damage bonus of a level: +6% per temper up to +15, +8% per awakened level beyond, times the weapon's own `growth` */
export const dmgBonus = (w: Weapon, lv: number) => (w.growth ?? 1) * (0.06 * Math.min(lv, MASTERY_MAX) + 0.08 * Math.max(0, lv - MASTERY_MAX));
/** no weapon hits harder than this, however far it is tempered, awakened or refined, unless it sets its own `maxDmg`
 *  or a rare element has been fused into it (fusion.ts) */
export const MAX_WEAPON_DMG = 16;
const dmgCap = (w: Weapon) => w.maxDmg ?? MAX_WEAPON_DMG;
const dmgAt = (w: Weapon, lv: number) => isFused(w.id, 'filo') ? fusedDmg(dmgCap(w)) : Math.min(dmgCap(w), w.dmg * (1 + dmgBonus(w, lv)) * modDmg(w));
// Effective combat stats including weapon upgrade level
export const weaponDmg = (w: Weapon, lv = weaponLevel(w.id)) => dmgAt(w, lv);
// Aim, contact and equipment share the same elemental extension.
export function weaponReach(w: Weapon) {
  const base = projectedReach(w.reach), now = base + 0.04 * weaponLevel(w.id) + modReach(w);
  return isFused(w.id, 'alcance') ? fusedReach(base, now) : now;
}
export function weaponSpeed(w: Weapon) {
  const now = w.speed * Math.max(0.78, 1 - 0.015 * weaponLevel(w.id)) * modSpeed(w);
  return isFused(w.id, 'ritmo') ? fusedSpeed(w.speed, now) : now;
}
export const weaponHeal = (w: Weapon, lv = weaponLevel(w.id)) => (w.heal ? w.heal + Math.floor(lv / 5) : 0);
export const weaponCharge = (w: Weapon) => (w.charge ? w.charge * (1 + 0.05 * weaponLevel(w.id)) : 0);
export const weaponDaze = (w: Weapon) => (w.daze ?? 1) * (1 + 0.05 * weaponLevel(w.id));

export const weaponDisplayName = (w: Weapon) => {
  const lv = weaponLevel(w.id);
  return lv > 0 ? `${w.name} +${lv}` : w.name;
};

export function weaponMasteryText(id: string) {
  const lv = weaponLevel(id);
  if (lv >= MAX_WEAPON_LEVEL) return `despertar +${MAX_WEAPON_LEVEL} · MÁX`;
  if (isAwakening(lv)) return lv > MASTERY_MAX ? `despertar +${lv} · piezas para +${lv + 1}` : `temple +${lv} · despierta con piezas`;
  const pct = Math.floor(weaponXpFrac(id) * 100);
  return `temple +${lv} · ${pct}% para +${lv + 1}`;
}

export function weaponNextBonusText(w: Weapon) {
  const lv = weaponLevel(w.id);
  if (lv >= MAX_WEAPON_LEVEL) return 'temple máximo alcanzado';
  const nextLv = lv + 1;
  // an attribute fused with a rare element no longer moves with the temper
  const dmg = dmgAt(w, nextLv), parts = [
    isFused(w.id, 'filo') ? `daño ×${dmg} (fusión)` : dmg >= dmgCap(w) ? `daño ×${dmgCap(w)} (tope)` : `daño +${Math.round(dmgBonus(w, nextLv) * 100)}%`,
    isFused(w.id, 'alcance') ? 'alcance al máximo' : `alcance +${(nextLv * 0.04).toFixed(2)} m`,
    isFused(w.id, 'ritmo') ? 'vel. al máximo' : `vel. +${Math.round(Math.min(22, nextLv * 1.5))}%`
  ];
  if (w.heal && nextLv % 5 === 0) parts.push(`cura +1`);
  return `al +${nextLv}: ${parts.join(' · ')}`;
}

/** add mastery XP to the currently equipped weapon (or a specific weapon); levels up automatically */
export function gainWeaponXp(amount: number, w: Weapon, onLevelUp?: () => void): boolean {
  if (amount <= 0) return false;
  let lv = weaponLevel(w.id);
  if (lv >= MASTERY_MAX) return false;
  let xp = weaponXp(w.id) + amount;
  let leveled = false;
  while (lv < MASTERY_MAX) {
    const need = weaponXpNeed(lv);
    if (xp < need) break;
    xp -= need;
    lv++;
    leveled = true;
  }
  if (lv >= MASTERY_MAX) xp = 0;
  state.weaponLevels[w.id] = lv;
  state.weaponXp[w.id] = Math.floor(xp);
  if (leveled) {
    saveVault();
    onLevelUp?.();
    const at = new THREE.Vector3(player.pos.x, player.pos.y + 1.25, player.pos.z);
    burst(at, w.glow, 48, 6.5, 0.14);
    burst(at, 0xffd27a, 24, 4.5, 0.12);
    impactRing(player.pos, w.glow, 3.6);
    sfx.chime(true);
    showMastery(w, lv, Math.round(dmgBonus(w, lv) * 100), lv >= MASTERY_MAX);
  }
  return leveled;
}

/** temper a weapon immediately at Masa's forge for mon (and, past +15, the parts of its awakening recipe) */
export function forgeWeapon(w: Weapon, onUpgraded?: () => void): 'ok' | 'poor' | 'parts' | 'max' {
  const lv = weaponLevel(w.id);
  if (lv >= MAX_WEAPON_LEVEL) return 'max';
  const cost = weaponUpgradeCost(w);
  if (state.mon < cost) return 'poor';
  const recipe = isAwakening(lv) ? awakenRecipe(lv - MASTERY_MAX) : null;
  if (recipe && !hasRecipe(recipe)) return 'parts';
  if (recipe) spendRecipe(recipe);
  state.mon -= cost;
  state.weaponLevels[w.id] = lv + 1;
  state.weaponXp[w.id] = 0;
  saveVault();
  onUpgraded?.();
  return 'ok';
}

// Gentle passive tempering over time while wielding the weapon during an active run
let passiveTimer = 0;
export function updateWeaponMastery(dt: number, currentWeapon: Weapon, onLevelUp?: () => void) {
  if (!state.playing || state.dead || state.menu || state.indoors) return;
  if (weaponLevel(currentWeapon.id) >= MASTERY_MAX) return;
  passiveTimer += dt;
  if (passiveTimer >= 4) {
    passiveTimer -= 4;
    gainWeaponXp(2, currentWeapon, onLevelUp);
  }
}
