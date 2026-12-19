// Companion / Summon system (Compañeros) inspired by Minecraft Dungeons & Diablo 4:
//   - Press R to summon your equipped companion(s) (Lobo, Guerrero Esqueleto, Águila, León, Gólem).
//   - Press SHIFT+R to cycle between unlocked companions (or manage slots in Inventory / Masa's shop).
//   - At Level 50+, a 2nd companion slot unlocks so you can field 2 companions simultaneously!
//   - Companions autonomously follow you, seek enemies, attack (the Eagle flies & dive-bombs),
//     draw aggro (especially the Golem), take damage from enemies, and can die.
//   - Once a companion dies, its slot's summon charge resets to 0 and must recharge (over time + kills)
//     before it can be summoned again.
//   - A defeated boss can be raised as a shadow (C): it has its own place apart from the R slots, rises
//     ready to fight the moment it is recruited, and C calls it back after it recharges.
import * as THREE from 'three';
import { BATTALION, SOLDIER_PRICES, MAX_SOLDIERS, soldierCount } from './jin-gear';
import { SKELETON_TIERS, nextSkeletonTier, skeletonCount, BASE_SKELETONS } from './skeleton-upgrades';
import { camera, scene } from './renderer';
import { createCompanionModel, type CompanionKind, type CompanionModel } from './companion-models';
import {
  approach, createFollow, followGround, followPatrol, formationPoint, guardPoint, patrolRate,
  patrolPoint, separateFromHero, steerFlight, stepAside, SHADOW_SLOTS, type PackSlot
} from './companion-movement';
import { canTargetHostile, enemies, KINDS } from './enemies';
import { BOSS_RELICS } from './loot';
import {
  isShadowId, leavesShadow, limitShadows, shadowLimit, SHADOW_LEVELS, restoredBosses, shadowDef, shadowId, SHADOW_GUARD, SHADOW_HIT_GRACE, SHADOW_LIVES,
  SHADOW_PRICE_JADE, SHADOW_REGEN_FIGHT, SHADOW_REGEN_REST
} from './shadow-bonds';
import { createShadowModel } from './shadow-model';
import { riseFromSeal, SHADOW_RISE } from './summon-seal';
import { selectedElement } from './melee-elements';
import { bladeFlecks, elementalImpact } from './melee-fx';
import { provoke, staggerEnemy } from './enemy-ai';
import { addStagger, damageTaken } from './boss-mechanics';
import { burst, dashGhost, impactRing } from './fx';
import { spray } from './particles';
import { shidenShadowTone } from './shadow-shiden-palette';
import { shidenSlash } from './shiden-fx';
import { activeBlow, advanceBlow, beginTechnique, prepareBlow, releaseBlow, type CompanionTraining } from './companion-combat';
import { shadowSchools } from './boss-shadow-arts';
import { advanceShadowStrike, shadowGuarding, artCarriage, beginShadowArt, currentArt, endShadowArt, pickShadowArt, releaseShadowArt, shadowCounter, type ArtHit } from './shadow-shiden';
import { hasShadowArts, isShidenShadow } from './shadow-shiden-arts';
import { flare } from './flare';
import { sparkBurst } from './katana-fx';
import { collide, obstacleTop } from './physics';
import { navTarget } from './navigation';
import {
  advanceLeap, createGuide, createLeap, createNav, forgetRoute, settle, swing, type Leap, type Leg, type Nav
} from './companion-path';
import { panOf, sfx } from './sfx';
import { showMsg } from './hud';
import { keys, player, state } from './state';
import { surfaceY, wadeDepth } from './structures';
import { WADE_SINK } from './water';
import { dmgMult, hurtMult, runMult } from './upgrades';
import { weapon } from './weapons';
import { weaponDmg } from './weapon-upgrades';
import { isRankedShadow, level, shadowPower, type ShadowId } from './progression';
import { readVault, saveVault } from './vault';
import { accountEmail } from './account';
import { angDiff } from './utils';
import { shieldRadius } from './calamity-ward';
import { repelFromDome } from './ward-boundary';
import type { Enemy, EnemyKind, XZ } from './types';

export type CompanionId = CompanionKind | `sombra:${string}`;
export type CompanionSlot = 1 | 2;
export const COMPANION_IDS: readonly CompanionKind[] = ['batallon', 'soldado', 'lobo', 'esqueleto', 'aguila', 'leon', 'golem'];
export const DUAL_COMPANION_LEVEL = 50;
const GOLEM_DAMAGE_REDUCTION = 0.4;

export interface CompanionDef {
  id: CompanionId;
  name: string;
  short: string;
  kanji: string;
  role: string;
  desc: string;
  price: number;
  minLevel: number;
  shadow?: EnemyKind;
  ranged?: boolean;
  color: number;
  /** fraction of player.maxHp (strictly < 1 so companions always have less HP than the main character) */
  hpRatio: number;
  dmg: number;
  speed: number;
  reach: number;
  windup: number;
  attackCd: number;
  rechargeTime: number;
  scale: number;
  radius: number;
  flying?: boolean;
  flyHeight?: number;
  aoeRadius?: number;
  tauntRadius?: number;
  stagger?: number;
  /** how many bodies one summon brings (a wolf pack, a squad of skeletons); default 1 */
  packSize?: number;
  /** each member's damage and HP relative to a lone companion (packs share the work) */
  packDmg?: number;
  packHp?: number;
}

export const COMPANIONS: Record<CompanionId, CompanionDef> = {
  lobo: {
    id: 'lobo', name: 'Lobo Guardián', short: 'Lobo', kanji: 'L', role: 'Cazador ágil',
    desc: 'Tres lobos saltan por los flancos, aturden con su aullido y rematan a las presas heridas.',
    price: 2500, minLevel: 3, get color() { return selectedElement.glow; },
    hpRatio: 0.48, dmg: 1.35, speed: 9.8, reach: 2.1, windup: 0.22, attackCd: 0.95, rechargeTime: 20,
    scale: 0.73, radius: 0.40, stagger: 0.35, packSize: 3, packDmg: 0.5, packHp: 0.6,
  },
  batallon: {
    id: 'batallon', name: 'Batallón de sombras', short: 'Guerrero', kanji: 'B', role: 'Vanguardia de Jin',
    desc: `Solo Jin puede reclutar a estos ${BATTALION.size} guerreros sombra. Cargan por turnos y atacan en pinza desde una sola ranura de R. Dejan libres los cupos de sombras de jefes.`,
    price: BATTALION.price, minLevel: BATTALION.minLevel, packSize: BATTALION.size, color: 0x36eaff,
    hpRatio: .35, dmg: .86, speed: 8.1, reach: 2.4, windup: .26, attackCd: 1.08, rechargeTime: 32,
    scale: .95, radius: .49, stagger: .26,
  },
  soldado: {
    id: 'soldado', name: 'Soldado sombra', short: 'Soldado', kanji: 'S', role: 'Guardia de Jin',
    get desc() {
      return state.soldiers ? `La guardia de Jin flanquea, bloquea y remata con una estocada. Has reclutado ${state.soldiers} de ${MAX_SOLDIERS} soldados. La escuadra ocupa una sola ranura.`
        : 'Solo Jin puede llamar a estos espadachines que bloquean y contraatacan. Reclútalos de uno en uno y haz surgir hasta seis juntos con R.';
    },
    price: SOLDIER_PRICES[0], minLevel: 1, color: 0x36eaff,
    hpRatio: .46, dmg: 1.1, speed: 8.1, reach: 2.4, windup: .26, attackCd: 1.08, rechargeTime: 26,
    scale: .95, radius: .49, stagger: .35, get packSize() { return Math.max(1, soldierCount(state.soldiers)); },
  },
  esqueleto: {
    id: 'esqueleto', name: 'Guerrero Esqueleto', short: 'Esqueleto', kanji: 'E', role: 'Espadachín',
    get desc() {
      const next = nextSkeletonTier(state.skeletonCount);
      const hint = next ? `Masa ofrece el siguiente refuerzo desde el nivel ${next.minLevel}.` : 'Escuadrón completo.';
      return `Invocas a ${state.skeletonCount} guerreros con katana de ${selectedElement.label.toLowerCase()}. Bloquean y encadenan barridos circulares. ${hint}`;
    },
    price: SKELETON_TIERS[0].price, minLevel: SKELETON_TIERS[0].minLevel, get color() { return selectedElement.glow; },
    hpRatio: 0.58, dmg: 1.65, speed: 7.5, reach: 2.45, windup: 0.28, attackCd: 1.0, rechargeTime: 24,
    scale: 1.0, radius: 0.55, stagger: 0.45, get packSize() { return state.skeletonCount; }, packDmg: 0.65, packHp: 0.75,
  },
  aguila: {
    id: 'aguila', name: 'Águila Imperial', short: 'Águila', kanji: 'Á', role: 'Ataque aéreo',
    desc: 'Caza en picada, agrupa enemigos con un torbellino y vuelve a atacar en una segunda pasada.',
    price: 7500, minLevel: 14, get color() { return selectedElement.glow; },
    hpRatio: 0.38, dmg: 1.6, speed: 12.6, reach: 2.3, windup: 0.2, attackCd: 1.35, rechargeTime: 24,
    scale: 1.08, radius: 0.6, flying: true, flyHeight: 3.4, stagger: 0.4,
  },
  leon: {
    id: 'leon', name: 'León Dorado', short: 'León', kanji: 'L', role: 'Depredador',
    desc: 'Salta sobre su presa, aturde en área con un rugido y encadena zarpazos y mordida.',
    price: 11000, minLevel: 22, get color() { return selectedElement.glow; },
    hpRatio: 0.68, dmg: 2.2, speed: 8.8, reach: 2.55, windup: 0.30, attackCd: 1.15, rechargeTime: 28,
    scale: 1.35, radius: 0.68, aoeRadius: 2.35, stagger: 0.65,
  },
  golem: {
    id: 'golem', name: 'Gólem de Piedra', short: 'Gólem', kanji: 'G', role: 'Tanque colosal',
    desc: `Su coraza de piedra reduce el daño recibido un ${GOLEM_DAMAGE_REDUCTION * 100} %. Abre grietas, atrae enemigos y los aplasta con ambos puños.`,
    price: 15500, minLevel: 30, get color() { return selectedElement.glow; },
    hpRatio: 1.0, dmg: 3.4, speed: 5.8, reach: 3.1, windup: 0.42, attackCd: 1.55, rechargeTime: 36,
    scale: 1.14, radius: 0.86, aoeRadius: 4.0, tauntRadius: 12.0, stagger: 1.0,
  },
};

const SEEK_RANGE = 22;
const FLY_SEEK_RANGE = 26;
const TELEPORT_DIST = 44;
const KILL_RECHARGE_BONUS = 0.07;

type CompState = 'rise' | 'follow' | 'chase' | 'windup' | 'strike' | 'dive' | 'climb';

// Stable slots keep enemy targets and cooldowns valid when another shadow disappears.
type ShadowSlot = typeof SHADOW_SLOTS[number];
const bonds: Partial<Record<ShadowSlot, { id: CompanionId; charge: number }>> = {};
export const maxShadows = () => shadowLimit(level());
const shadowSlots = () => SHADOW_SLOTS.filter(slot => bonds[slot]).slice(0, maxShadows());
const shadowLocked = `Las sombras de jefes se desbloquean en el nivel ${SHADOW_LEVELS[0]}.`;

interface ActiveCompanion {
  slot: PackSlot;
  /** index inside the slot's pack */
  member: number;
  id: CompanionId;
  def: CompanionDef;
  model: CompanionModel;
  pos: THREE.Vector3;
  face: number;
  hp: number;
  maxHp: number;
  state: CompState;
  t: number;
  phaseDur: number;
  attackCd: number;
  invuln: number;
  flash: number;
  lastHurt: number;
  knock: THREE.Vector3;
  target: Enemy | null;
  follow: ReturnType<typeof createFollow>;
  nav: Nav;
  /** in the air over a fence or a low wall */
  leap?: Leap;
  /** prey with no way to reach it, left alone for a while */
  outOfReach?: { enemy: Enemy; until: number };
  orbitAngle: number;
  flight: XZ;
  altitude: number;
  hitDone: boolean;
  comboStep: number;
  training: CompanionTraining;
  dustT: number;
  /** Forward speed during a shadow sword strike. */
  artLunge?: number;
}

/** every slot holds a pack: up to ten warriors for Jin */
const packs: ActiveCompanion[][] = Array.from({ length: 2 + SHADOW_SLOTS.length }, () => []);
const packSize = (d: CompanionDef) => d.packSize ?? 1;
const memberMaxHp = (d: CompanionDef) => Math.max(5, Math.round(scaledMaxHp(d) * (d.packHp ?? 1)));
/** opaque id handed to enemy-ai with each target, given back to hurtCompanion */
const keyOf = (c: ActiveCompanion) => c.member * packs.length + c.slot;
const allActive = () => packs.flat();
const previousHero = new THREE.Vector3();

// Shared sense of direction. Plateaus and their ramps come from the same map the enemies use.
const viaPoint = { x: 0, z: 0 };
const terrain = {
  top: obstacleTop,
  ground: surfaceY,
  via: (from: XZ, to: XZ) => state.inDungeon ? to : navTarget(from.x, from.z, to.x, to.z, viaPoint),
};
const guide = createGuide(terrain);
const PLAN_MS = .8;       // route planning per frame, for everybody together
const GIVE_UP = 2.5;      // seconds without a way to its prey before choosing another
const LOST_TIME = 5;      // and without a way to you before it rises again at your side
const LOST_DIST = 12;
const heroSpeed = new THREE.Vector3();

const getSlotId = (slot: PackSlot) => (slot === 0 ? state.companion : slot === 1 ? state.companion2 : bonds[slot]?.id ?? null);
const setSlotId = (slot: 0 | 1, id: CompanionId | null) => {
  if (slot === 0) state.companion = id;
  else state.companion2 = id;
};
const getSlotCharge = (slot: PackSlot) =>
  (slot === 0 ? state.companionCharge : slot === 1 ? state.companionCharge2 : bonds[slot]?.charge ?? 1);
const setSlotCharge = (slot: PackSlot, v: number) => {
  if (slot === 0) state.companionCharge = v;
  else if (slot === 1) state.companionCharge2 = v;
  else bonds[slot]!.charge = v;
};
/** the R slots in use (the second from level 50) */
const companionSlots = (): (0 | 1)[] => (maxCompanionSlots() >= 2 ? [0, 1] : [0]);
const liveSlots = (): PackSlot[] => [...companionSlots(), ...shadowSlots()];
const jinGuard = (id: CompanionId) => id === 'soldado' || id === 'batallon';
export const availableCompanion = (id: CompanionId) => !jinGuard(id) || state.cls === 'jinwoo';
const canFieldCompanion = (id: CompanionId) => availableCompanion(id) && (id !== 'batallon' || level() >= BATTALION.minLevel);
export const boughtCompanions = () => state.ownedCompanions.filter(id => !isShadowId(id) && canFieldCompanion(id));

// ------------------------------------------------------------ Ownership & Shop/Inventory API
export const maxCompanionSlots = () => (level() >= DUAL_COMPANION_LEVEL ? 2 : 1);
export const companionDef = (id: CompanionId | null = state.companion) => (id ? COMPANIONS[id] : null);
export const ownsCompanion = (id: CompanionId) => state.ownedCompanions.includes(id);

export function companionSlotOf(id: CompanionId): CompanionSlot | 0 {
  if (state.companion === id) return 1;
  if (maxCompanionSlots() >= 2 && state.companion2 === id) return 2;
  return 0;
}

export function companionStats(d: CompanionDef): string {
  const hp = scaledMaxHp(d);
  const parts = [d.role, `${hp} vida`, `recarga ${d.rechargeTime}s`];
  if (d.flying) parts.push('vuela');
  if (d.tauntRadius) parts.push('atrae enemigos');
  else if (d.aoeRadius) parts.push('daño en área');
  return parts.join(' · ');
}

function scaledMaxHp(d: CompanionDef): number {
  const playerMax = Math.max(10, Math.round(player.maxHp));
  if (d.hpRatio >= 1) return playerMax;
  return Math.max(10, Math.min(playerMax - 1, Math.round(playerMax * d.hpRatio)));
}

export function buyCompanion(d: CompanionDef): 'locked' | 'ok' | 'owned' | 'poor' | 'level' {
  if (d.shadow || !availableCompanion(d.id)) return 'locked';
  if (ownsCompanion(d.id)) return 'owned';
  if (level() < d.minLevel) return 'level';
  if (state.mon < d.price) return 'poor';
  state.mon -= d.price;
  if (d.id === 'soldado') state.soldiers = 1;
  state.ownedCompanions.push(d.id);
  // Auto-equip into an empty slot if available (Slot 1 first, then Slot 2 at level 50+)
  if (!state.companion) equipCompanion(d.id, 1);
  else if (maxCompanionSlots() >= 2 && !state.companion2) equipCompanion(d.id, 2);
  else equipCompanion(d.id, 1);
  saveVault();
  return 'ok';
}

export function recruitSoldier() {
  const member = state.soldiers, price = SOLDIER_PRICES[member];
  if (!availableCompanion('soldado') || !ownsCompanion('soldado') || member < 1 || !price || state.mon < price) return false;
  state.mon -= price;
  state.soldiers++;
  for (const slot of companionSlots()) {
    if (packs[slot][0]?.id === 'soldado') spawnMember(slot, COMPANIONS.soldado, member, state.soldiers);
  }
  saveVault();
  return true;
}

export function upgradeSkeletons() {
  const member = state.skeletonCount;
  const next = nextSkeletonTier(member);
  if (!ownsCompanion('esqueleto') || !next || level() < next.minLevel || state.mon < next.price) return false;
  state.mon -= next.price;
  state.skeletonCount = next.count;
  saveVault();
  // Reinforce a live squad without reviving casualties or bypassing a cooldown.
  for (const slot of [0, 1] as const) {
    if (packs[slot][0]?.id === 'esqueleto') spawnMember(slot, COMPANIONS.esqueleto, member, state.skeletonCount);
  }
  return true;
}

export function equipCompanion(id: CompanionId, targetSlot?: CompanionSlot) {
  // The boss shadow has its own place (C) and never takes an R slot.
  if (!canFieldCompanion(id) || !ownsCompanion(id) || isShadowId(id)) return;
  const dual = maxCompanionSlots() >= 2;
  let slot: 0 | 1;
  if (targetSlot === 2 && dual) slot = 1;
  else if (targetSlot === 1) slot = 0;
  else if (dual) {
    if (!state.companion) slot = 0;
    else if (!state.companion2 && state.companion !== id) slot = 1;
    else if (state.companion === id) slot = 1;
    else slot = 0;
  } else {
    slot = 0;
  }

  const other: 0 | 1 = slot === 0 ? 1 : 0;
  const prev = getSlotId(slot);
  if (prev === id) return;

  // Never duplicate the same companion in both slots: swap cleanly
  if (dual && getSlotId(other) === id) {
    setSlotId(other, prev);
    if (packs[other].length && packs[other][0].id !== prev) {
      dismissSlot(other, false);
      setSlotCharge(other, Math.min(getSlotCharge(other), 0.5));
    }
  }

  setSlotId(slot, id);
  if (packs[slot].length && packs[slot][0].id !== id) {
    dismissSlot(slot, false);
    setSlotCharge(slot, Math.min(getSlotCharge(slot), 0.5));
  }
  saveVault();
}

export function cycleCompanion() {
  const owned = boughtCompanions();
  if (owned.length === 0) {
    showMsg('Recluta compañeros en la tienda de Masa', 2.4);
    return;
  }
  const dual = maxCompanionSlots() >= 2;
  if (owned.length === 1) {
    const only = COMPANIONS[owned[0]];
    showMsg(`Solo tienes a ${only.name} · Recluta más compañeros en la tienda de Masa`, 2.2);
    return;
  }
  if (dual && owned.length === 2) {
    // Ensure both are equipped in Slot 1 & Slot 2
    const [a, b] = owned;
    if (!state.companion2) {
      equipCompanion(state.companion === a ? b : a, 2);
      showMsg(`R · 2 COMPAÑEROS LISTOS: ${COMPANIONS[state.companion!].short} y ${COMPANIONS[state.companion2!].short}`, 1.8);
    } else {
      showMsg(`Llevas a ${COMPANIONS[state.companion!].short} y ${COMPANIONS[state.companion2].short} · Recluta más en Masa para rotar`, 2.0);
    }
    return;
  }
  // Pick next owned companion not already in the other slot
  const idx = state.companion ? owned.indexOf(state.companion) : -1;
  let next = owned[(idx + 1) % owned.length];
  if (dual && next === state.companion2) {
    next = owned[(idx + 2) % owned.length];
  }
  equipCompanion(next, 1);
  const d = COMPANIONS[next];
  sfx.chime(false);
  showMsg(`R · COMPAÑERO${dual ? ' 1' : ''}: ${d.name.toUpperCase()}\n${d.role}`, 1.6);
}

function removeMember(c: ActiveCompanion) {
  scene.remove(c.model.root);
  c.model.dispose();
  const pack = packs[c.slot];
  const i = pack.indexOf(c);
  if (i >= 0) pack.splice(i, 1);
}

function clearSlot(slot: PackSlot) {
  for (const c of [...packs[slot]]) removeMember(c);
}

export function clearCompanion() {
  clearSlot(0);
  clearSlot(1);
  for (const slot of SHADOW_SLOTS) clearSlot(slot);
}

// Shadows are earned, never sold. Build the catalogue after the game's cyclic imports have settled.
let latest: { kind: EnemyKind; pos: THREE.Vector3; dungeon: boolean } | undefined;
let shadowNoticeTime = 0;
// a faded shadow woken by a boss victory announces itself once the victory banner has had its moment
let reviveNoticeTime = 0, revived: CompanionId | null = null;

export function shadowNotice(dt: number, blocked: boolean) {
  if (blocked || shadowNoticeTime <= 0) return;
  shadowNoticeTime -= dt;
  return pendingShadow();
}

function loadShadows(v: ReturnType<typeof readVault>) {
  const eligible: EnemyKind[] = [];
  for (const kind of Object.keys(KINDS) as EnemyKind[]) {
    const d = shadowDef(kind, KINDS[kind]);
    if (!d) continue;
    const school = shadowSchools[kind];
    if (school) d.desc = school.desc;
    COMPANIONS[d.id] = d;
    eligible.push(kind);
  }
  state.defeatedBosses = restoredBosses(v, BOSS_RELICS, eligible);
  latest = undefined;
}

export const ownedShadows = () => state.ownedCompanions.filter(isShadowId);
export function trainableShadows(): ShadowId[] {
  return state.ownedCompanions.filter(isRankedShadow).filter(id =>
    COMPANIONS[id]?.shadow ? maxShadows() > 0 : canFieldCompanion(id));
}
export const shadowFalls = (id: CompanionId) => state.shadowFallsById[id] ?? 0;
/** the only account whose Ronin holds an unbreakable pact with Shiden's shadow */
const UNDYING_PACT_ACCOUNT = 'haskala@gmail.com';
/** That account's Ronin and Shiden's shadow: the bond never wears out, it rises again however often it falls. */
export const undyingShadow = (id: CompanionId) =>
  state.cls === 'ronin' && accountEmail() === UNDYING_PACT_ACCOUNT && isShidenShadow(COMPANIONS[id]?.shadow);
/** "n/5 caídas", or nothing for a shadow that cannot fade */
export const shadowFallText = (id: CompanionId) => undyingShadow(id) ? 'renace siempre' : `${shadowFalls(id)}/${SHADOW_LIVES} caídas`;
function addShadow(slot: ShadowSlot, id: CompanionId) {
  bonds[slot] = { id, charge: 1 };
  state.ownedCompanions.push(id);
  state.fadedShadows = state.fadedShadows.filter(other => other !== id).slice(0, maxShadows() - ownedShadows().length);
}
function removeShadow(slot: ShadowSlot) {
  const id = bonds[slot]!.id;
  delete bonds[slot];
  delete state.shadowFallsById[id];
  state.ownedCompanions = state.ownedCompanions.filter(other => other !== id);
}
const monText = (n: number) => Math.floor(n).toLocaleString('es-ES');
export const shadowPriceText = (d: CompanionDef) => `${monText(d.price)} mon y ${SHADOW_PRICE_JADE} sellos de jade`;

/** A full roster requires a specific replacement chosen in the inventory. */
export function shadowRecruitBlock(kind: EnemyKind, replace?: CompanionId): string | undefined {
  if (!maxShadows()) return shadowLocked;
  const d = COMPANIONS[shadowId(kind)];
  if (!d) return 'Este jefe no deja sombra.';
  if (ownsCompanion(shadowId(kind))) return 'Ya tienes esta sombra.';
  const held = ownedShadows();
  if (held.length >= maxShadows() && (!replace || !isShadowId(replace) || !held.includes(replace))) return 'Sin cupos. Elige qué sombra sustituir en el inventario.';
  const mon = Math.max(0, d.price - state.mon), jade = Math.max(0, SHADOW_PRICE_JADE - state.jade);
  if (!mon && !jade) return;
  const lack = [mon && `${monText(mon)} mon`, jade && `${jade} sellos de jade`].filter(Boolean).join(' y ');
  return `${replace ? 'Cambiar a' : 'Alzar'} la ${COMPANIONS[shadowId(kind)].name} cuesta ${shadowPriceText(d)}. Te faltan ${lack}.`;
}

/** the newest defeated boss whose shadow you do not hold */
export function pendingShadow() {
  for (let i = state.defeatedBosses.length - 1; i >= 0; i--) {
    const kind = state.defeatedBosses[i];
    if (!ownsCompanion(shadowId(kind))) return kind;
  }
}

/** Once recruited, C calls the group. Additional recruitment is explicit in I → Sombras. */
export const nextShadow = () => (shadowSlots().length ? undefined : pendingShadow());

export function recordBossDefeat(en: Enemy) {
  const kind = en.kind;
  if (en.camp.worldEvent || !COMPANIONS[shadowId(kind)] || ownsCompanion(shadowId(kind))) return;
  if (!leavesShadow(kind)) return;
  // A repeat victory brings an unclaimed shadow back to the front of the queue.
  state.defeatedBosses = [...state.defeatedBosses.filter(k => k !== kind), kind];
  latest = { kind, pos: en.g.position.clone(), dungeon: state.inDungeon };
  shadowNoticeTime = 12;
  saveVault();
}

/** C calls all ready shadows, or raises the first one from the newest victory. */
export function shadowKey() {
  if (shadowSlots().length) trySummonShadow();
  else recruitShadow();
}

export function recruitShadow(kind = nextShadow(), replace?: CompanionId) {
  if (!state.playing || state.dead || state.photo || state.menu) return;
  if (!maxShadows()) return showMsg(shadowLocked, 2.6);
  if (!kind) return showMsg('ALZAR SOMBRA · C\nAún no hay sombras disponibles.\nVence a un jefe o vuelve a cazar a un subjefe errante.', 2.6);
  const d = COMPANIONS[shadowId(kind)];
  if (!d || ownsCompanion(d.id) || !state.defeatedBosses.includes(kind)) return;
  const full = ownedShadows().length >= maxShadows();
  const prev = full ? replace : undefined;
  const blocked = shadowRecruitBlock(kind, prev);
  if (blocked) {
    sfx.warn();
    shadowNoticeTime = 0;
    return showMsg(`ALZAR SOMBRA\n${blocked}`, 3);
  }
  const slot = SHADOW_SLOTS.find(s => prev ? bonds[s]?.id === prev : !bonds[s]);
  if (slot === undefined) return;
  state.mon -= d.price;
  state.jade -= SHADOW_PRICE_JADE;
  if (prev) {
    dismissSlot(slot, false);
    removeShadow(slot);
  }
  const p = latest?.kind === kind && latest.dungeon === state.inDungeon && latest.pos.distanceTo(player.pos) < 8
    ? latest.pos.clone() : undefined;
  addShadow(slot, d.id);
  shadowNoticeTime = 0;
  saveVault();
  spawnMember(slot, d, 0, 1, p);
  sfx.taiko(.9);
  sfx.chime(true);
  showMsg(`¡ÁLZATE! · ${d.short.toUpperCase()}\n` + (prev ? `Sustituye a ${COMPANIONS[prev].short}\n` : '') +
    `−${monText(d.price)} mon · −${SHADOW_PRICE_JADE} jade\nSombras ${ownedShadows().length}/${maxShadows()} · C para llamar`, 3.2);
}

export function resetCompanions() {
  clearCompanion();
  const v = readVault();
  loadShadows(v);
  const faded = v.fadedShadows?.length ? v.fadedShadows : v.fadedShadow ? [v.fadedShadow] : [];
  // a Shiden shadow that faded under another class comes back to the Ronin
  const reborn = faded.filter(id => Object.hasOwn(COMPANIONS, id) && undyingShadow(id as CompanionId));
  const saved = [...new Set([...(v.companions ?? []), ...reborn])]
    .filter((id): id is CompanionId => Object.hasOwn(COMPANIONS, id) && availableCompanion(id as CompanionId));
  // Before level gates, even a level 1 save could hold one paid pact or a faded shadow.
  // Keep it and its falls in the vault. shadowSlots only exposes it from level 30.
  const limit = Math.max(1, maxShadows());
  state.ownedCompanions = limitShadows(saved, [v.companion, v.companion2], limit);
  const held = ownedShadows();
  for (const slot of SHADOW_SLOTS) delete bonds[slot];
  state.shadowFallsById = {};
  held.forEach((id, index) => {
    bonds[SHADOW_SLOTS[index]] = { id, charge: 1 };
    const falls = v.shadowFallsById?.[id] ?? (index === 0 ? v.shadowFalls : 0) ?? 0;
    if (falls && !undyingShadow(id)) state.shadowFallsById[id] = Math.min(SHADOW_LIVES - 1, falls);
  });
  state.fadedShadows = [...new Set(faded)].filter((id): id is CompanionId =>
    isShadowId(id) && Object.hasOwn(COMPANIONS, id) && !held.includes(id)
  ).slice(0, limit - held.length);
  reviveNoticeTime = 0;
  revived = null;
  shadowNoticeTime = maxShadows() && nextShadow() ? 9 : 0;
  state.soldiers = ownsCompanion('soldado') ? Math.max(1, soldierCount(v.soldiers)) : 0;
  state.skeletonCount = ownsCompanion('esqueleto') ? skeletonCount(v.skeletonCount) : BASE_SKELETONS;
  // The R slots hold bought companions only: an older save may have put the shadow there.
  const bought = boughtCompanions();
  state.companion = v.companion && bought.includes(v.companion)
    ? v.companion
    : (bought[0] ?? null);

  if (maxCompanionSlots() >= 2) {
    const saved2 = v.companion2 && bought.includes(v.companion2) && v.companion2 !== state.companion
      ? v.companion2
      : (bought.find(id => id !== state.companion) ?? null);
    state.companion2 = saved2;
  } else {
    state.companion2 = null;
  }
  state.companionCharge = 1;
  state.companionCharge2 = 1;
}

// ------------------------------------------------------------ Public status for HUD & Enemy AI
export interface CompanionStatus {
  /** 1 and 2 are the R slots, 3–7 the boss shadows (C) */
  slot: number;
  id: CompanionId;
  def: CompanionDef;
  members: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  charge: number;
}

function statusOf(slot: PackSlot): CompanionStatus | undefined {
  const pack = packs[slot];
  const def = companionDef(pack.length ? pack[0].id : getSlotId(slot));
  if (!def) return;
  // a pack shows its combined health; fallen members count as empty
  const hp = pack.reduce((a, c) => a + Math.max(0, c.hp), 0);
  return {
    slot: slot + 1,
    id: def.id,
    def,
    members: pack.length,
    alive: pack.length > 0,
    hp: Math.ceil(hp),
    maxHp: memberMaxHp(def) * packSize(def),
    charge: getSlotCharge(slot),
  };
}

/** the companions called with R (boss shadows are apart: shadowStatuses) */
export function companionStatuses(): CompanionStatus[] {
  return companionSlots().map(statusOf).filter((c): c is CompanionStatus => !!c);
}

export const shadowStatuses = () => shadowSlots().map(slot => statusOf(slot)!);

export interface CompanionTarget {
  /** opaque handle for hurtCompanion (slot and pack member) */
  slot: number;
  pos: THREE.Vector3;
  radius: number;
  tauntRadius: number;
  flying: boolean;
  altitude: number;
}

// Includes every member of both companion packs and every recruited shadow.
export function repelCompanions(center: THREE.Vector3, radius: number, boss?: Enemy) {
  for (const c of allActive()) {
    const p = c.pos, flying = !!c.def.flying;
    if (boss && (c.target !== boss || (flying && c.altitude >= 2.3))) continue;
    if (c.hp <= 0 || !repelFromDome(p, center, radius, c.def.radius, keyOf(c) * 2.4, collide, flying ? p.y : undefined)) continue;
    const ground = surfaceY(p.x, p.z);
    if (flying) c.altitude = Math.max(0, p.y - ground);
    else p.y = ground - wadeDepth(p.x, p.z) * WADE_SINK;
    endLeap(c);
    const root = c.model.root;
    root.position.set(p.x, c.state === 'rise' ? root.position.y : p.y, p.z);
  }
}

/** Exposes all active companions so enemy-ai.ts can target and damage them. */
export function getActiveCompanionTargets(): CompanionTarget[] {
  const out: CompanionTarget[] = [];
  for (const c of allActive()) {
    if (c.hp <= 0) continue;
    out.push({
      slot: keyOf(c),
      pos: c.pos,
      radius: c.def.radius,
      tauntRadius: c.def.tauntRadius ?? 0,
      flying: !!c.def.flying,
      altitude: c.altitude,
    });
  }
  return out;
}

/** Called by enemy-ai.ts when an enemy attack, projectile, slam, or hazard hits a companion. */
export function hurtCompanion(key: number, dmg: number, fromPos?: THREE.Vector3): boolean {
  const c = allActive().find(m => keyOf(m) === key);
  if (!c || c.hp <= 0 || c.invuln > 0) return false;
  // a boss shadow is armoured like the hero it follows, and harder still
  const guard = c.def.shadow ? hurtMult() * SHADOW_GUARD : c.def.id === 'golem' ? 1 - GOLEM_DAMAGE_REDUCTION : 1;
  const blocking = shadowGuarding(c) || (c.state === 'windup' && !!activeBlow(c)?.block);
  const reduced = Math.max(1, dmg * guard * (blocking ? .35 : 1));
  c.hp -= reduced;
  c.invuln = c.def.shadow ? SHADOW_HIT_GRACE : 0.35;
  c.flash = 1;
  c.lastHurt = state.time;

  const hitAt = new THREE.Vector3(c.pos.x, c.pos.y + (c.def.flying ? 0.2 : 1.0), c.pos.z);
  burst(hitAt, 0xff6250, 14, 4.5, 0.12);
  sfx.hit({ heavy: false, pan: panOf(c.pos.x, c.pos.z) });

  if (fromPos && !c.def.flying && !blocking) {
    const dx = c.pos.x - fromPos.x, dz = c.pos.z - fromPos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const kb = c.def.id === 'golem' ? 1.8 : 4.6;
      c.knock.set(dx / d, 0, dz / d).multiplyScalar(kb);
    }
  }

  // A swordsman struck between attacks can answer with a quick draw.
  if (c.hp > 0 && hasShadowArts(c.def.shadow) && (c.state === 'chase' || c.state === 'follow') && !c.leap && shadowCounter(c, fromPos)) {
    startArt(c, 'contra');
    c.knock.multiplyScalar(0.3);
  }

  if (c.hp <= 0) {
    if (packs[c.slot].length > 1) fallMember(c);
    else dismissSlot(c.slot, true);
  }
  return true;
}

/** one member of a pack falls; the rest fight on */
function fallMember(c: ActiveCompanion) {
  const at = new THREE.Vector3(c.pos.x, c.pos.y + 1.0, c.pos.z);
  burst(at, 0xff4c40, 50, 6, 0.14);
  impactRing(c.pos, 0xff4c40, 2.4);
  sfx.death({ big: false, pan: panOf(c.pos.x, c.pos.z) });
  removeMember(c);
  showMsg(`${c.def.short} caído · quedan ${packs[c.slot].length}`, 1.4);
}

function dismissSlot(slot: PackSlot, killed: boolean) {
  const pack = packs[slot];
  if (!pack.length) return;
  for (const m of pack) {
    const at = new THREE.Vector3(m.pos.x, m.pos.y + (m.def.flying ? 0.2 : 1.1), m.pos.z);
    burst(at, killed ? 0xff4c40 : m.def.color, killed ? 95 : 45, killed ? 7.5 : 5, 0.16);
    burst(at, 0xfff0d0, 26, 4.5, 0.12);
    impactRing(m.pos, killed ? 0xff4c40 : m.def.color, 3.6);
  }
  const c = pack[0];
  if (killed && c.def.shadow && slot !== 0 && slot !== 1) {
    sfx.death({ big: true, pan: panOf(c.pos.x, c.pos.z) });
    setSlotCharge(slot, 0);
    clearSlot(slot);
    shadowFell(slot, c.def);
    return;
  }
  if (killed) {
    sfx.death({ big: c.def.id === 'golem', pan: panOf(c.pos.x, c.pos.z) });
    setSlotCharge(slot, 0);
    const who = packSize(c.def) > 1 ? `TUS ${c.def.short.toUpperCase()}S HAN CAÍDO` : `TU ${c.def.name.toUpperCase()} HA CAÍDO`;
    showMsg(`¡ ${who} !\nRecargando invocación (${c.def.rechargeTime}s)...`, 2.4);
  }
  clearSlot(slot);
}

function shadowFell(slot: ShadowSlot, d: CompanionDef) {
  if (undyingShadow(d.id)) {
    delete state.shadowFallsById[d.id];
    saveVault();
    showMsg(`¡ TU ${d.name.toUpperCase()} HA CAÍDO !\nSu pacto con el ronin no se rompe: volverá a alzarse` +
      `\nRecargando invocación (${d.rechargeTime}s)...`, 3);
    return;
  }
  const falls = shadowFalls(d.id) + 1;
  state.shadowFallsById[d.id] = falls;
  const left = SHADOW_LIVES - falls;
  if (left > 0) {
    saveVault();
    showMsg(`¡ TU ${d.name.toUpperCase()} HA CAÍDO !\nCaída ${falls} de ${SHADOW_LIVES} · ` +
      (left === 1 ? 'una caída más y se desvanecerá' : `se desvanecerá tras ${left} caídas más`) +
      `\nRecargando invocación (${d.rechargeTime}s)...`, 3);
    return;
  }
  removeShadow(slot);
  state.fadedShadows.push(d.id);
  shadowNoticeTime = 9;
  saveVault();
  showMsg(`¡ LA ${d.name.toUpperCase()} SE HA DESVANECIDO !\nCayó ${SHADOW_LIVES} veces · vence a un jefe de mazmorra o de calamidad para despertarla,\no recluta otra en I · Sombras de jefes`, 4.2);
}

/** Each qualifying victory wakes the oldest faded shadow for free. */
export function reviveFadedShadow(en: Enemy) {
  if (!state.fadedShadows.length || !(en.camp.finalBoss || en.camp.worldEvent) || KINDS[en.kind].clone) return;
  const slot = SHADOW_SLOTS.find(s => !bonds[s]);
  const id = state.fadedShadows[0];
  if (slot === undefined || ownedShadows().length >= maxShadows() || ownsCompanion(id)) return;
  addShadow(slot, id);
  shadowNoticeTime = 0;
  saveVault();
  // the victory banner speaks first; the shadow answers a moment later
  revived = id;
  reviveNoticeTime = 3.4;
}

function updateReviveNotice(dt: number) {
  if (!revived || (reviveNoticeTime -= dt) > 0) return;
  const d = COMPANIONS[revived];
  revived = null;
  if (!d || !ownsCompanion(d.id)) return;
  sfx.taiko(.9);
  sfx.chime(true);
  showMsg(`¡ LA ${d.name.toUpperCase()} DESPIERTA !\nLa victoria la ha devuelto a tu lado · C para llamarla\nCaídas 0 de ${SHADOW_LIVES}`, 3.4);
}

/** Boosts recharging companion slots on every enemy kill. */
export function chargeCompanionKill() {
  for (const slot of liveSlots()) {
    const id = getSlotId(slot);
    if (packs[slot].length || !id || getSlotCharge(slot) >= 1) continue;
    setSlotCharge(slot, Math.min(1, getSlotCharge(slot) + KILL_RECHARGE_BONUS));
    if (getSlotCharge(slot) >= 1) notifyReady(id);
  }
}

function notifyReady(id: CompanionId) {
  const d = COMPANIONS[id];
  sfx.chime(false);
  showMsg(d.shadow ? `— ${d.name.toUpperCase()} LISTA —\nPulsa C para llamarla`
    : `— ${d.name.toUpperCase()} LISTO —\nPulsa R para invocar`, 1.7);
}

// ------------------------------------------------------------ Summoning (Key R)
function spawnSlot(slot: PackSlot, d: CompanionDef) {
  const n = packSize(d);
  for (let m = 0; m < n; m++) spawnMember(slot, d, m, n);
  const lead = packs[slot][0];
  if (d.id === 'lobo') sfx.howl(panOf(lead.pos.x, lead.pos.z));
  else if (d.id === 'leon') sfx.growl(panOf(lead.pos.x, lead.pos.z), true);
  else if (d.id === 'golem') sfx.taiko(0.85);
  else sfx.chime(true);
}

function rallyPoint(slot: PackSlot, d: CompanionDef, member: number) {
  return jinGuard(d.id) && !state.companion2
    ? guardPoint(player.pos, state.yaw, member)
    : formationPoint(player.pos, state.yaw, slot, member, d.radius);
}

function placeMember(p: THREE.Vector3, slot: PackSlot, d: CompanionDef, member: number, phase: number) {
  let goal: XZ = d.flying ? patrolPoint(player.pos, state.yaw, slot, phase)
    : rallyPoint(slot, d, member);
  if (!d.flying) {
    const { turn, reach } = settle(terrain, player.pos, goal, d.radius, player.pos.y);
    goal = swing(player.pos, goal, turn, reach);
  }
  p.set(goal.x, 0, goal.z);
  if (!d.flying) collide(p, d.radius);
}

function spawnMember(slot: PackSlot, d: CompanionDef, member: number, n: number, origin?: THREE.Vector3) {
  const phase = -Math.PI / 2;
  const p = origin ?? new THREE.Vector3();
  if (!origin || Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 3.4) placeMember(p, slot, d, member, phase);
  else collide(p, d.radius);
  const gy = surfaceY(p.x, p.z);
  const altitude = d.flying ? (d.flyHeight ?? 3.4) : 0;
  p.y = gy + altitude;

  const model = d.shadow ? createShadowModel(d.shadow) : createCompanionModel(d.id as CompanionKind, member);
  // pack members differ a little in size so the group doesn't look cloned
  model.root.scale.setScalar(d.scale * (n > 1 ? [1, 0.93, 0.97][member % 3] : 1));
  model.root.position.copy(p);
  model.root.rotation.y = player.face;
  scene.add(model.root);

  const maxHp = memberMaxHp(d);
  model.setHpFrac(1);

  packs[slot].push({
    slot,
    member,
    id: d.id,
    def: d,
    model,
    pos: p,
    face: player.face,
    hp: maxHp,
    maxHp,
    state: 'rise',
    t: 0,
    phaseDur: 0.3,
    attackCd: 0.25 + (d.id === 'esqueleto' || jinGuard(d.id) ? member * .07 : 0),
    invuln: SHADOW_RISE,
    flash: 0,
    lastHurt: -99,
    knock: new THREE.Vector3(),
    target: null,
    follow: createFollow(slot, member, player.face),
    nav: createNav((member * .618 + slot * .279) % 1),
    orbitAngle: phase,
    flight: { x: 0, z: 0 },
    altitude,
    hitDone: false,
    comboStep: member,
    training: { used: 0, readyAt: 0, index: 0, dx: 0, dz: 0 },
    dustT: 0,
  });

  riseFromSeal(model, gy, 0, altitude);
  model.hpBarGroup.visible = false;
  model.update(0, { moving: 0, speed: 0, state: 'idle' });
  const fxPos = new THREE.Vector3(p.x, gy + .2, p.z);
  impactRing(fxPos, d.color, n > 1 ? 1.55 : 2.7);
  burst(fxPos, d.color, n > 1 ? 20 : 30, 3.8, .09);
}

export function trySummonCompanion() {
  if (!state.playing || state.dead || state.photo || state.menu) return;
  if (!state.companion) {
    showMsg(shadowSlots().length ? 'Recluta compañeros en la tienda de Masa · llama a tus sombras con C'
      : 'Recluta compañeros en la tienda de Masa', 2.4);
    return;
  }

  const slots = companionSlots();
  const summoned: CompanionDef[] = [];
  for (const slot of slots) {
    const id = getSlotId(slot);
    if (!id || !canFieldCompanion(id) || !ownsCompanion(id) || packs[slot].length || getSlotCharge(slot) < 1) continue;
    if (id === 'soldado' && (!state.soldiers || summoned.includes(COMPANIONS.soldado))) continue;
    const d = COMPANIONS[id];
    spawnSlot(slot, d);
    summoned.push(d);
  }

  if (summoned.length > 0) {
    if (summoned.length === 2) {
      showMsg(`— ${summoned[0].short.toUpperCase()} Y ${summoned[1].short.toUpperCase()} INVOCADOS —`, 1.9);
    } else {
      const d = summoned[0];
      const n = packSize(d);
      showMsg(n > 1
        ? `— ${n} ${d.short.toUpperCase()}S INVOCADOS —\n${d.role} · ${memberMaxHp(d)} vida cada uno`
        : `— ${d.name.toUpperCase()} INVOCADO —\n${d.role} · ${scaledMaxHp(d)} vida`, 1.7);
    }
    return;
  }

  // No slot was ready to summon: either rally active ones or show recharge progress
  const live = [...packs[0], ...packs[1]];
  if (live.length > 0) {
    let rallied = false;
    for (const c of live) {
      if (Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) > 8) {
        c.target = null;
        c.training.sequence = undefined;
        c.state = 'follow';
        rallied = true;
      }
    }
    if (rallied) sfx.chime(false);
    const summary = ([0, 1] as const).filter(s => packs[s].length).map(s => {
      const pk = packs[s], d = pk[0].def;
      const hp = Math.ceil(pk.reduce((a, c) => a + c.hp, 0));
      return `${pk.length > 1 ? pk.length + ' ' : ''}${d.short} ${hp}/${memberMaxHp(d) * packSize(d)} HP`;
    }).join('  ·  ');
    showMsg(rallied ? `Compañeros a tu lado · ${summary}` : summary, 1.4);
    return;
  }

  // All equipped slots are recharging
  const lines: string[] = [];
  for (const slot of slots) {
    const id = getSlotId(slot);
    if (!id) continue;
    lines.push(`${COMPANIONS[id].short} ${Math.floor(getSlotCharge(slot) * 100)} %`);
  }
  showMsg(`Recargando · ${lines.join(' · ')}`, 1.2);
}

/** C calls every ready shadow. It never spends currency when a shadow is already owned. */
export function trySummonShadow() {
  if (!state.playing || state.dead || state.photo || state.menu) return;
  const slots = shadowSlots();
  let summoned = false, rallied = false, active = 0;
  let summary = '';
  for (const slot of slots) {
    const { id, charge } = bonds[slot]!;
    const d = COMPANIONS[id];
    const c = packs[slot][0];
    if (c && Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) > 8) {
      c.target = null;
      if (currentArt(c)) endShadowArt(c);
      c.state = 'follow';
      rallied = true;
    } else if (!c && charge >= 1) {
      spawnMember(slot, d, 0, 1);
      summoned = true;
    }
    const member = packs[slot][0];
    if (member) active++;
    if (slots.length === 1) {
      const status = member ? `${Math.ceil(member.hp)}/${member.maxHp} HP` : `recarga ${Math.floor(charge * 100)} %`;
      summary = `${d.short} · ${status} · ${shadowFallText(id)}`;
    }
  }
  if (summoned) sfx.taiko(.8);
  if (summoned || rallied) sfx.chime(summoned);
  if (slots.length > 1) {
    summary = `Sombras activas · ${active}/${slots.length}` + (active < slots.length ? ` · ${slots.length - active} en recarga` : '');
  }
  if (summary) showMsg(summary, 1.5);
}

// ------------------------------------------------------------ Combat helpers
const isAliveEnemy = (e: Enemy | null): e is Enemy => !!e && canTargetHostile(e) && enemies.includes(e);

function pickEnemy(c: ActiveCompanion): Enemy | null {
  const maxR = c.def.flying ? FLY_SEEK_RANGE : SEEK_RANGE;
  const taken = allActive().filter(m => m !== c).map(m => m.target);
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (!canTargetHostile(e) || e.state === 'return') continue;
    if (c.outOfReach?.enemy === e && state.time < c.outOfReach.until) continue;
    const dComp = Math.hypot(e.g.position.x - c.pos.x, e.g.position.z - c.pos.z);
    const dPlayer = Math.hypot(e.g.position.x - player.pos.x, e.g.position.z - player.pos.z);
    if (dComp > maxR && dPlayer > maxR * 0.85) continue;
    const aggroBonus = e.state !== 'idle' ? -4 : 0;
    // Slightly encourage 2 companions to split targets when multiple enemies are present
    const splitPenalty = taken.filter(t => t === e).length * (c.def.packSize ? 1.4 : 2.5);
    const score = dComp * 0.7 + dPlayer * 0.3 + aggroBonus + splitPenalty;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function shadowSparks(at: THREE.Vector3, kind?: EnemyKind) {
  if (isShidenShadow(kind)) {
    const tone = shidenShadowTone(kind);
    spray('filament', at, tone.mid, 6, 4.5, .06, { color2: tone.core, life: .4, lift: 1.2 });
  } else sparkBurst(at, 6, 4.5);
}

function attackPower(d: CompanionDef) {
  return d.dmg * (d.packDmg ?? 1) * shadowPower(d.id) * dmgMult() * (.65 + .35 * weaponDmg(weapon()));
}

/** Snapshot the move at release, before a projectile lands or a combo changes steps. */
function artHit(c: ActiveCompanion): ArtHit {
  const d = c.def, art = currentArt(c);
  // Unnamed boss sequences and the regular sword chain are basic attacks.
  const special = typeof art === 'string' ? art !== 'corte' && art !== 'kesa'
    : art ? !!art.sequence.title : jinGuard(d.id);
  const base = attackPower(d) * (special ? 1.35 : 1);
  return (e, power, from, o = {}) => {
    if (!isAliveEnemy(e)) return false;
    const dealt = Math.max(0.5, base * power * damageTaken(e));
    e.hp -= dealt;
    if (e.hp <= 0) e.killedByCompanion = true;
    e.flash = 0.85;
    provoke(e);
    addStagger(e, dealt * (d.id === 'golem' ? 1.8 : .9) * (o.stun ?? 1));
    if (e.state !== 'return' && d.stagger) staggerEnemy(e, (e.big ? 0.35 : 1) * d.stagger * (o.stun ?? 1));
    const dx = e.g.position.x - from.x, dz = e.g.position.z - from.z, dist = Math.hypot(dx, dz);
    if (dist > 0.05 && o.knock) e.knock.set(dx / dist, 0, dz / dist).multiplyScalar(o.knock * (e.big ? 0.35 : 1));
    const hitPos = new THREE.Vector3(e.g.position.x, e.g.position.y + 1.1 * e.scale, e.g.position.z);
    burst(hitPos, d.color, 18, 5.2, 0.13);
    if (d.shadow || jinGuard(d.id)) shadowSparks(hitPos, d.shadow);
    else bladeFlecks(hitPos, new THREE.Vector3(Math.sin(c.face), .22, Math.cos(c.face)), selectedElement);
    return true;
  };
}

/** Each linked cut has its own wind-up. */
function startArt(c: ActiveCompanion, art: Parameters<typeof beginShadowArt>[1]) {
  c.state = 'windup';
  c.phaseDur = c.t = beginShadowArt(c, art,
    () => c.state === 'windup' && c.hp > 0 && packs[c.slot].includes(c),
    () => c.phaseDur > 0 ? 1 - c.t / c.phaseDur : 1);
}

function dealCompanionAttack(c: ActiveCompanion) {
  const d = c.def;
  const golemStyle = d.id === 'golem' ? c.comboStep % 4 : 0;
  const isSeismicFinisher = d.id === 'golem' && golemStyle === 3;
  const isChargeRam = d.id === 'golem' && golemStyle === 2;
  const baseDmg = attackPower(d) * (isSeismicFinisher ? 1.48 : isChargeRam ? 1.22 : 1);
  const aoe = d.id === 'golem'
    ? (isSeismicFinisher ? (d.aoeRadius ?? 4.0) * 1.32 : isChargeRam ? 3.4 : 3.0)
    : (d.aoeRadius ?? 0);
  const hitRange = aoe > 0 ? aoe : d.reach + 0.65;
  const fx = Math.sin(c.face), fz = Math.cos(c.face);
  const pan = panOf(c.pos.x, c.pos.z);

  const center = d.ranged && isAliveEnemy(c.target) ? c.target.g.position : c.pos;
  if (d.ranged && (center === c.pos || center.distanceTo(c.pos) > d.reach + 2)) return;
  if (d.shadow || jinGuard(d.id)) {
    if (d.tauntRadius || d.ranged) impactRing(center, d.color, aoe);
    else shidenSlash('neon', c.pos, c.face, hitRange, aoe ? Math.PI : 1.6, d.scale, false,
      { tone: isShidenShadow(d.shadow) ? shidenShadowTone(d.shadow) : undefined });
    if (d.ranged) {
      const at = center.clone();
      at.y += 1;
      flare(at, d.color, { size: .85, life: .3 });
      burst(at, d.color, 30, 5, .1);
    }
    sfx.swing({ power: d.tauntRadius ? 1.3 : .85, pan });
  } else if (d.id === 'golem') {
    const gy = surfaceY(c.pos.x, c.pos.z);
    if (isSeismicFinisher) {
      // Move 3: Leaping Twin-Fist Colossal Earthquake Smash!
      const slamPos = new THREE.Vector3(c.pos.x + fx * 1.3, gy + 0.18, c.pos.z + fz * 1.3);
      impactRing(slamPos, d.color, aoe);
      impactRing(slamPos, selectedElement.edge, aoe * 0.62);
      impactRing(slamPos, d.color, aoe * 0.35);
      burst(slamPos, d.color, 82, 10.5, 0.22);
      burst(slamPos, selectedElement.edge, 48, 8.2, 0.18);
      flare(slamPos.clone().setY(gy + 0.9), selectedElement.edge, { size: 1.2, life: 0.42 });
      sfx.taiko(1.0);
      state.shake = Math.max(state.shake, 0.44);
    } else if (isChargeRam) {
      // Move 2: Brute Double-Fist Charge Ram!
      const ramPos = new THREE.Vector3(c.pos.x + fx * 1.65, gy + 1.2, c.pos.z + fz * 1.65);
      impactRing(new THREE.Vector3(ramPos.x, gy + 0.15, ramPos.z), d.color, 3.2);
      burst(ramPos, d.color, 50, 8.2, 0.18);
      sfx.taiko(0.8);
      state.shake = Math.max(state.shake, 0.28);
    } else {
      // Move 0 (right haymaker) & Move 1 (left uppercut): heavy stone fist smash
      const fistPos = new THREE.Vector3(c.pos.x + fx * 1.6, gy + (golemStyle === 1 ? 1.65 : 1.2), c.pos.z + fz * 1.6);
      impactRing(new THREE.Vector3(fistPos.x, gy + 0.14, fistPos.z), d.color, 2.6);
      burst(fistPos, d.color, 38, 7.2, 0.16);
      burst(fistPos, selectedElement.edge, 22, 5.4, 0.14);
      sfx.swing({ power: 1.3, pan });
      sfx.taiko(0.6);
      state.shake = Math.max(state.shake, 0.22);
    }
  } else if (d.id === 'aguila') {
    flare(c.pos, d.color, {size:.76, life:.21});
    burst(c.pos.clone(), d.color, 28, 6.0, 0.13);
    sfx.swing({ power: 1.0, pan });
  } else if (d.id === 'leon') {
    const pawPos = new THREE.Vector3(c.pos.x + fx * 1.0, c.pos.y + 0.9, c.pos.z + fz * 1.0);
    impactRing(new THREE.Vector3(pawPos.x, c.pos.y + 0.1, pawPos.z), d.color, aoe);
    burst(pawPos, d.color, 34, 6.2, 0.14);
    sfx.growl(pan, false);
  } else if (d.id === 'lobo') {
    const bite = new THREE.Vector3(c.pos.x+fx*.98,c.pos.y+.79,c.pos.z+fz*.98);
    flare(bite, d.color, {size:.44, life:.16});
    sfx.swing({power:.85,pan});
  } else {
    sfx.swing({ power: 0.85, pan });
  }

  let hits = 0;
  for (const e of enemies) {
    if (!canTargetHostile(e)) continue;
    const dx = e.g.position.x - center.x, dz = e.g.position.z - center.z;
    const dist = Math.hypot(dx, dz);
    if (dist > hitRange + (shieldRadius(e) || .45 * e.scale)) continue;
    if (aoe === 0 && dist > 0.5 && (dx * fx + dz * fz) / dist < -0.25) continue;

    const dealt = Math.max(0.5, baseDmg * damageTaken(e));
    e.hp -= dealt;
    if (e.hp <= 0) e.killedByCompanion = true;
    e.flash = 0.85;
    provoke(e);
    addStagger(e, dealt * (d.id === 'golem' ? 1.8 : 0.9));
    if (e.state !== 'return' && d.stagger) staggerEnemy(e, e.big ? d.stagger * 0.35 : d.stagger);
    if (dist > 0.05) {
      const kb = d.id === 'golem' ? 6.2 : d.id === 'leon' ? 5.0 : 3.4;
      e.knock.set(dx / dist, 0, dz / dist).multiplyScalar(e.big ? kb * 0.35 : kb);
    }
    const hitPos = new THREE.Vector3(e.g.position.x, e.g.position.y + 1.1 * e.scale, e.g.position.z);
    burst(hitPos, d.color, 18, 5.2, 0.13);
    if (d.shadow) shadowSparks(hitPos, d.shadow);
    else if (!hits && !d.packSize) elementalImpact(hitPos, isSeismicFinisher, selectedElement);
    else bladeFlecks(hitPos, new THREE.Vector3(fx, .22, fz), selectedElement);
    hits++;
    if (aoe === 0 && hits >= 2) break;
  }
  if (hits > 0) {
    sfx.hit({ heavy: d.id === 'golem' || d.id === 'leon', pan, count: hits });
  }
}

// ------------------------------------------------------------ Per-frame Simulation
function updateFlyingCompanion(c: ActiveCompanion, dt: number) {
  const d = c.def;
  const cruiseH = d.flyHeight ?? 3.4;
  c.attackCd = Math.max(0, c.attackCd - dt);
  const startX = c.pos.x, startZ = c.pos.z;
  const climb = (duration: number) => {
    c.state = 'climb';
    c.t = c.phaseDur = duration;
    c.attackCd = d.attackCd * (c.hitDone ? 1 : .6);
    if (c.hitDone && c.training.sequence?.blows[c.training.index + 1]) {
      c.training.index++;
      c.attackCd = 0;
      c.t = c.phaseDur = .33;
    } else c.training.sequence = undefined;
  };
  if (!isAliveEnemy(c.target) || c.target.state === 'return' || Math.hypot(c.target.g.position.x - player.pos.x, c.target.g.position.z - player.pos.z) > FLY_SEEK_RANGE + 6) {
    c.training.sequence = undefined;
    if (c.state === 'dive' || c.state === 'windup') climb(.45);
    c.target = pickEnemy(c);
  }

  let animState: 'idle' | 'windup' | 'dive' = 'idle';
  const target = c.target?.g.position;
  const dist = target ? Math.hypot(target.x - c.pos.x, target.z - c.pos.z) : Infinity;
  if (c.state !== 'climb' && c.state !== 'dive' && c.state !== 'windup' && c.target && c.attackCd <= 0) {
    if (activeBlow(c) || beginTechnique(c, c.target, dist, true)) {
      c.state = 'windup';
      c.t = c.phaseDur = activeBlow(c)!.wind;
      c.hitDone = false;
    } else if (dist < 7.2) {
      c.state = 'dive';
      c.hitDone = false;
      c.t = c.phaseDur = 1.2;
    }
  }

  if (c.state === 'windup' && target) {
    animState = 'windup';
    const angle = Math.atan2(target.x - c.pos.x, target.z - c.pos.z);
    c.face += angDiff(angle, c.face) * Math.min(1, dt / c.t);
    c.pos.y += dt * 3.6;
    if ((c.t -= dt) <= 0) {
      c.state = 'dive';
      c.t = c.phaseDur = 1.2;
    }
  } else if (c.state === 'dive' && target && c.target) {
    animState = 'dive';
    const dx = target.x - c.pos.x, dz = target.z - c.pos.z;
    const dy = target.y + 1.05 * c.target.scale - c.pos.y;
    const dist3 = Math.hypot(dx, dy, dz);
    const dive = activeBlow(c);
    const step = Math.min(dist3, d.speed * (dive?.motion === 'talon' ? 1.95 : 1.55) * dt);
    if (dist3 > 1e-5) {
      c.pos.x += dx / dist3 * step;
      c.pos.y += dy / dist3 * step;
      c.pos.z += dz / dist3 * step;
    }
    if (dist > .01) c.face += angDiff(Math.atan2(dx, dz), c.face) * (1 - Math.exp(-22 * dt));
    if (dist3 - step < 1.85 + shieldRadius(c.target)) {
      if (dist > .01) c.face = Math.atan2(dx, dz);
      c.hitDone = true;
      if (dive) releaseBlow(c, c.target, artHit(c));
      else dealCompanionAttack(c);
      climb(.55);
    } else if ((c.t -= dt) <= 0) climb(.45);
  } else if (c.state === 'climb') {
    animState = 'windup';
    // Pull out along the strike and bank into the following orbit.
    c.face -= (1 - c.t / c.phaseDur) * 2.8 * dt;
    c.flight.x = Math.sin(c.face) * d.speed * .72;
    c.flight.z = Math.cos(c.face) * d.speed * .72;
    c.pos.x += c.flight.x * dt;
    c.pos.z += c.flight.z * dt;
    c.pos.y = THREE.MathUtils.damp(c.pos.y, surfaceY(c.pos.x, c.pos.z) + cruiseH, 5.2, dt);
    if ((c.t -= dt) <= 0) c.state = target ? 'chase' : 'follow';
  } else {
    if (target) {
      c.state = 'chase';
      // Orbit from the current bearing, including when the enemy moves.
      const nx = dist > .01 ? (c.pos.x - target.x) / dist : Math.sin(c.face);
      const nz = dist > .01 ? (c.pos.z - target.z) / dist : Math.cos(c.face);
      const radial = (4.2 - dist) * 3;
      steerFlight(c.pos, c.flight, nx * radial - nz * 5.7, nz * radial + nx * 5.7, d.speed, dt);
    } else {
      c.state = 'follow';
      const rate = patrolRate(state.time);
      const goal = patrolPoint(player.pos, state.yaw, c.slot, c.orbitAngle, rate);
      c.orbitAngle += dt * rate;
      followPatrol(c.pos, c.flight, goal, heroSpeed, Math.max(d.speed * 1.15, 10.2 * runMult() + 5), dt);
    }
    const heading = Math.atan2(c.flight.x, c.flight.z);
    c.face += angDiff(heading, c.face) * (1 - Math.exp(-11 * dt));
    const height = surfaceY(c.pos.x, c.pos.z) + cruiseH + Math.sin(state.time * 2.1) * .32;
    c.pos.y = THREE.MathUtils.damp(c.pos.y, height, 4, dt);
  }

  const speed = dt > 0 ? Math.hypot(c.pos.x - startX, c.pos.z - startZ) / dt : 0;
  const gy = surfaceY(c.pos.x, c.pos.z);
  c.altitude = Math.max(0, c.pos.y - gy);
  c.model.ring.position.y = (gy - c.pos.y + 0.06) / d.scale;
  const turnRate = dt > 1e-4 ? angDiff(c.face, c.model.root.rotation.y) / dt : 0;
  const attackProg = c.phaseDur > 1e-4 ? THREE.MathUtils.clamp(1 - c.t / c.phaseDur, 0, 1) : 1;
  c.model.root.position.copy(c.pos);
  c.model.root.rotation.y = c.face;
  c.model.update(dt, { moving: 1, speed, state: animState, turnRate, attackStyle: c.comboStep, attackProg });
}

function startBlow(c: ActiveCompanion, target: Enemy) {
  c.state = 'windup';
  c.t = c.phaseDur = prepareBlow(c, target);
}

// ------------------------------------------------------------ Finding the way and vaulting
const isPredator = (id: CompanionId) => id === 'lobo' || id === 'leon';
let vaultSound = 0;
function startLeap(c: ActiveCompanion, leg: Leg, speed: number) {
  c.nav.legs!.shift();
  c.nav.waiting = null;
  c.knock.set(0, 0, 0);
  c.model.root.rotation.order = 'YXZ';
  c.leap = createLeap(c.pos, leg, surfaceY(leg.x, leg.z) - wadeDepth(leg.x, leg.z) * WADE_SINK, speed);
  // A whole pack clears the fence together: one rustle is enough.
  if (state.time - vaultSound > .25 || state.time < vaultSound) { vaultSound = state.time; sfx.jump(); }
}

const SEAL_Y = .06;   // the glowing ring stays on the ground under a jumper (companion-models.ts)
function endLeap(c: ActiveCompanion) {
  if (!c.leap) return;
  c.leap = undefined;
  c.model.root.rotation.x = 0;
  c.model.ring.position.y = SEAL_Y;
}

function updateLeap(c: ActiveCompanion, l: Leap, dt: number) {
  const d = c.def, u = advanceLeap(l, c.pos, dt), root = c.model.root;
  const before = c.face, heading = Math.atan2(l.to.x - l.from.x, l.to.z - l.from.z);
  c.face += angDiff(heading, c.face) * (1 - Math.exp(-20 * dt));
  const ground = surfaceY(c.pos.x, c.pos.z);
  const air = { y: Math.max(.01, c.pos.y - ground), vy: 4 * l.height * (1 - 2 * u) / l.duration };
  root.position.copy(c.pos);
  root.rotation.y = c.face;
  // Lean into the take-off and settle back before touching the ground.
  const predator = isPredator(d.id);
  if (!predator) root.rotation.x = .2 * Math.sin(Math.PI * u) * (1 - u);
  c.model.ring.position.y = (ground - c.pos.y) / root.scale.y + SEAL_Y;
  c.model.update(dt, {
    moving: 1, speed: .25 * l.length / l.duration, state: predator ? 'windup' : 'idle', air,
    turnRate: dt > 1e-4 ? angDiff(c.face, before) / dt : 0,
    predator: predator ? 'leap' : undefined, attackStyle: c.comboStep, attackProg: predator ? .2 + .8 * u : 0,
  });
  if (u < 1) return;
  endLeap(c);
  c.follow.bearing = c.face;
  c.nav.check = 0;
  const heavy = d.id === 'golem';
  burst(new THREE.Vector3(c.pos.x, c.pos.y + .1, c.pos.z), d.color, heavy ? 22 : 7, heavy ? 4 : 2.2, .1);
  if (heavy) {
    impactRing(c.pos, d.color, 2.4);
    state.shake = Math.max(state.shake, .12);
  }
}

/** Take the next stretch of a route: walk it, or jump if that is what comes next. */
function takeLeg(c: ActiveCompanion, leg: Leg, speed: number, dt: number) {
  const dx = leg.x - c.pos.x, dz = leg.z - c.pos.z, gap = Math.hypot(dx, dz);
  if (leg.jump !== undefined) {
    if (gap < 6) startLeap(c, leg, speed);
    else forgetRoute(c.nav);   // swept away from the take-off: think again
    return;
  }
  approach(c.pos, leg, player.pos, state.yaw, passing(c.def), speed * dt);
}
/** On a route a companion may brush past you: keeping its usual distance could leave it stuck behind you. */
const passing = (d: CompanionDef) => .55 + d.radius;

function updateGroundCompanion(c: ActiveCompanion, dt: number) {
  const d = c.def;
  if (c.leap) {
    c.attackCd = Math.max(0, c.attackCd - dt);
    updateLeap(c, c.leap, dt);
    return;
  }
  c.attackCd = Math.max(0, c.attackCd - dt);

  const trained = hasShadowArts(d.shadow) || !!(d.shadow && shadowSchools[d.shadow]);
  if (!isAliveEnemy(c.target) || c.target.state === 'return' ||
      Math.hypot(c.target.g.position.x - player.pos.x, c.target.g.position.z - player.pos.z) > SEEK_RANGE + 8) {
    if (activeBlow(c)) {
      c.training.sequence = undefined;
      c.state = 'follow';
      c.attackCd = Math.max(.25, c.attackCd);
    }
    c.target = pickEnemy(c);
  }

  const startX = c.pos.x, startZ = c.pos.z;
  // Leave room for the silhouette, but still reach an enemy standing on the player.
  const clearance = c.target && !d.ranged ? Math.min(d.reach - .2, 1.15 + 1.55 * d.radius) : 2.35 + 1.5 * d.radius;
  let sprinting = 0, onRoute = false;
  const playerRunning = (keys.ShiftLeft || keys.ShiftRight) && player.moving > 0.25;
  const run = runMult();
  const sprintSpeed = Math.max(d.speed * 1.55, 10.2 * run);
  const follow = c.follow;
  if (c.target || c.state !== 'follow') {
    follow.speed = 0;
    follow.resting = true;
    follow.bearing = c.face;
  }

  if (c.state === 'windup') {
    c.t -= dt;
    const blow = activeBlow(c);
    if (blow) advanceBlow(c, blow, c.t, dt);
    if (trained && !c.target) {
      endShadowArt(c);
      c.state = 'follow';
      c.attackCd = .25;
      return;
    }
    if (isAliveEnemy(c.target)) {
      const heading = Math.atan2(c.target.g.position.x - c.pos.x, c.target.g.position.z - c.pos.z);
      // Finish turning by contact, including the 180° return after Iai.
      const turn = (trained || blow) ? (c.t <= 0 ? 1 : dt / (c.t + dt)) : Math.min(1, dt * 14);
      c.face += angDiff(heading, c.face) * turn;
    }
    if (c.t <= 0 && blow && c.target) {
      releaseBlow(c, c.target, artHit(c));
      c.state = 'strike';
      c.phaseDur = c.t = d.id === 'golem' ? .29 : blow.leap ? .26 : .17;
      c.attackCd = d.attackCd;
    } else if (c.t <= 0 && currentArt(c)) {
      const blow = releaseShadowArt(c, artHit(c), radius => {
        for (const ally of allActive()) {
          if (ally.hp <= 0 || ally.state === 'rise' || ally.pos.distanceTo(c.pos) > radius) continue;
          ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * .08);
          impactRing(ally.pos.clone(), 0x7dffcc, 1.4, 'world');
        }
      });
      c.state = 'strike';
      c.phaseDur = c.t = blow.strike;
      c.attackCd = blow.recovery;
      c.artLunge = blow.lunge;
    } else if (c.t <= 0) {
      dealCompanionAttack(c);
      c.state = 'strike';
      const style = c.comboStep % 4;
      const isGolemFinisher = d.id === 'golem' && style === 3;
      c.phaseDur = d.id === 'golem' ? (isGolemFinisher ? 0.48 : style === 2 ? 0.38 : 0.32) : 0.26;
      c.t = c.phaseDur;
      c.attackCd = d.id === 'golem' ? (isGolemFinisher ? d.attackCd * 1.15 : d.attackCd * 0.68) : d.attackCd;
    }
  } else if (c.state === 'strike') {
    c.t -= dt;
    const style = c.comboStep % 4;
    const art = currentArt(c);
    const lunge = activeBlow(c) ? 0 : art ? c.artLunge ?? 0 : d.ranged ? 0 : d.id === 'golem' ? (style === 2 ? 7.2 : style === 3 ? 2.4 : 3.8) : 2.6;
    if (art) advanceShadowStrike(c, dt);
    if (lunge) {
      c.pos.x += Math.sin(c.face) * lunge * dt;
      c.pos.z += Math.cos(c.face) * lunge * dt;
    }
    if (art && art === 'paso' && Math.random() < 0.7) dashGhost(c.pos, c.face, 0.8, d.color);
    if (c.t <= 0) {
      if (activeBlow(c)) {
        c.training.index++;
        if (activeBlow(c) && c.target) startBlow(c, c.target);
        else {
          c.training.sequence = undefined;
          c.state = c.target ? 'chase' : 'follow';
        }
      } else {
        c.comboStep = (c.comboStep + 1) % 4;
        const next = art && endShadowArt(c);
        if (next) startArt(c, next);
        else c.state = c.target ? 'chase' : 'follow';
      }
    }
  } else if (isAliveEnemy(c.target)) {
    c.state = 'chase';
    const ex = c.target.g.position.x, ez = c.target.g.position.z;
    const dx = ex - c.pos.x, dz = ez - c.pos.z;
    const dist = Math.hypot(dx, dz);
    const reach = d.reach + (shieldRadius(c.target) || .35 * c.target.scale);
    const heading = Math.atan2(dx, dz);
    c.face += angDiff(heading, c.face) * Math.min(1, dt * 12);

    const leg = guide.next(c.nav, c.pos, c.target.g.position, d.radius, reach * .7, dt);
    const art = trained && c.attackCd <= 0 ? pickShadowArt(c, dist, reach) : null;
    if (art) startArt(c, art);
    else if (!d.shadow && c.attackCd <= 0 && beginTechnique(c, c.target, dist, packs[c.slot][0] === c)) {
      startBlow(c, c.target);
      // Separate successive attacks even if the entire formation arrived at once.
      for (const mate of packs[c.slot]) {
        if (mate !== c && !activeBlow(mate)) mate.attackCd = Math.max(mate.attackCd, .13);
      }
    } else if (dist <= reach && c.attackCd <= 0 && !trained) {
      c.state = 'windup';
      const style = c.comboStep % 4;
      c.phaseDur = d.id === 'golem' ? (style === 3 ? d.windup * 1.25 : style === 2 ? d.windup * 0.95 : d.windup * 0.78) : d.windup;
      c.t = c.phaseDur;
    } else if (c.nav.lost > GIVE_UP) {
      c.outOfReach = { enemy: c.target, until: state.time + 8 };
      c.target = null;
      forgetRoute(c.nav);
    } else if (leg || dist > reach * 0.85) {
      const chaseSprint = dist > 7.5 || playerRunning;
      const baseSpd = chaseSprint ? Math.max(d.speed * 1.35, sprintSpeed * 0.92) : d.speed;
      const actualSpeed = baseSpd * (1 - 0.35 * wadeDepth(c.pos.x, c.pos.z));
      sprinting = chaseSprint ? 1 : 0;
      const step = Math.min(dist - reach * 0.7, actualSpeed * dt);
      onRoute = !!leg;
      if (leg) takeLeg(c, leg, actualSpeed, dt);
      else approach(c.pos, c.target.g.position, player.pos, state.yaw, clearance, step);
    } else {
      stepAside(c.pos, player.pos, state.yaw, c.slot, d.radius, Math.min(4 * dt, reach * .85 - dist));
    }
  } else {
    c.state = 'follow';
    const wade = 1 - .35 * wadeDepth(c.pos.x, c.pos.z);
    const walk = Math.max(d.speed, 6.2 * run) * wade, sprint = Math.max(sprintSpeed, 12 * run) * wade;
    const { nav } = c, place = rallyPoint(c.slot, d, c.member);
    // Its place may fall across a fence from you. Look again whenever your feet are on the ground.
    if (nav.check <= dt && player.jumpY < .05) Object.assign(nav, settle(terrain, player.pos, place, d.radius, player.pos.y));
    const anchor = swing(player.pos, place, nav.turn, nav.reach);
    const leg = guide.next(nav, c.pos, anchor, d.radius, 0, dt);
    if (leg) {
      onRoute = true;
      follow.resting = false;
      follow.speed += (Math.min(sprint, walk * 1.25) - follow.speed) * (1 - Math.exp(-9 * dt));
      takeLeg(c, leg, follow.speed, dt);
    } else followGround(follow, c.pos, anchor, player.pos, state.yaw, clearance,
      Math.hypot(heroSpeed.x, heroSpeed.z), walk, sprint, dt);
  }

  if (c.leap) return updateLeap(c, c.leap, dt);

  c.pos.addScaledVector(c.knock, dt);
  c.knock.multiplyScalar(Math.exp(-8 * dt));

  // Soft separation from every other ground companion (pack mates included)
  for (const other of allActive()) {
    if (other === c || other.def.flying || other.leap) continue;
    const ox = c.pos.x - other.pos.x, oz = c.pos.z - other.pos.z;
    const od = Math.hypot(ox, oz);
    const minOther = d.radius + other.def.radius + 0.35;
    if (od < minOther && od > 1e-4) {
      // Two that land side by side part in a few steps, not in a single frame.
      const push = Math.min((minOther - od) * 0.5, 8 * dt);
      c.pos.x += (ox / od) * push;
      c.pos.z += (oz / od) * push;
    }
  }

  separateFromHero(c.pos, player.pos, state.yaw, c.slot, onRoute ? Math.min(clearance, passing(d)) : clearance, 18 * dt);
  collide(c.pos, d.radius);
  const dx = c.pos.x - startX, dz = c.pos.z - startZ;
  const actualSpeed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
  const moving = THREE.MathUtils.smoothstep(actualSpeed, .12, 1.5);
  if (c.state === 'follow') {
    const walking = moving > .12;
    if (walking) follow.bearing = Math.atan2(dx, dz);
    const heading = follow.bearing + (walking ? 0 : follow.glance);
    const turn = walking ? 13 - 5 * follow.patience : 2.5;
    c.face += angDiff(heading, c.face) * (1 - Math.exp(-turn * dt));
    sprinting = THREE.MathUtils.smoothstep(actualSpeed, 6, 9);
  }

  const wd = wadeDepth(c.pos.x, c.pos.z);
  c.pos.y = surfaceY(c.pos.x, c.pos.z) - wd * WADE_SINK;
  c.altitude = 0;

  // Stone dust puffs under the Golem's feet when sprinting
  if (d.id === 'golem' && moving > 0.5 && sprinting > 0.5 && wd < 0.1) {
    if ((c.dustT -= dt) <= 0) {
      c.dustT = 0.18;
      burst(new THREE.Vector3(c.pos.x, c.pos.y + 0.12, c.pos.z), selectedElement.glow, 9, 2.5, 0.12);
    }
  }

  const turnRate = dt > 1e-4 ? angDiff(c.face, c.model.root.rotation.y) / dt : 0;
  const attackProg = c.phaseDur > 1e-4 ? THREE.MathUtils.clamp(1 - c.t / c.phaseDur, 0, 1) : 1;
  // Damage is applied at the phase transition. Show contact on this same frame.
  const animState = c.state === 'strike' || c.state === 'windup' ? c.state : 'idle';
  c.model.root.position.copy(c.pos);
  c.model.root.rotation.y = c.face;
  const blow = activeBlow(c);
  c.model.update(dt, { moving, speed: actualSpeed, state: animState, turnRate, attackStyle: blow?.style ?? c.comboStep,
    guardAction: blow?.block ? 'block' : blow?.motion === 'thrust' ? 'thrust' : undefined,
    attackProg, sprinting, technique: artCarriage(c), predator: blow?.leap ? 'leap' : blow?.motion === 'howl' ? 'howl' : undefined });
}

export function updateCompanions(dt: number) {
  updateReviveNotice(dt);
  // Match actual travel, including strafing and collisions. A warp isn't a sprint.
  heroSpeed.subVectors(player.pos, previousHero).multiplyScalar(dt > 0 ? 1 / dt : 0);
  if (Math.hypot(heroSpeed.x, heroSpeed.z) > 30) heroSpeed.set(0, 0, 0);
  previousHero.copy(player.pos);
  guide.think(PLAN_MS);
  const slots = maxCompanionSlots();
  // Auto-fill Slot 2 when the player reaches Level 50 mid-run and already owns 2+ companions
  const bought = boughtCompanions();
  if (slots >= 2 && !state.companion2 && bought.length >= 2) {
    const spare = bought.find(id => id !== state.companion) ?? null;
    if (spare) {
      state.companion2 = spare;
      state.companionCharge2 = 1;
      saveVault();
      showMsg(`¡ NIVEL ${DUAL_COMPANION_LEVEL} · 2 COMPAÑEROS DESBLOQUEADO !\n${COMPANIONS[spare].name} listo en ranura 2 (R)`, 2.8);
    }
  }

  for (const slot of liveSlots()) {
    if (!packs[slot].length) {
      const id = getSlotId(slot);
      if (id && getSlotCharge(slot) < 1) {
        const def = COMPANIONS[id];
        setSlotCharge(slot, Math.min(1, getSlotCharge(slot) + dt / def.rechargeTime));
        if (getSlotCharge(slot) >= 1) notifyReady(id);
      }
      continue;
    }
    for (const c of [...packs[slot]]) updateMember(c, slot, dt);
  }
}

function updateMember(c: ActiveCompanion, slot: PackSlot, dt: number) {
  {
    // Always keep companion max HP strictly below player's max HP (e.g. if player's maxHp changes)
    const capMax = memberMaxHp(c.def);
    if (c.maxHp !== capMax) {
      const ratio = c.hp / Math.max(1, c.maxHp);
      c.maxHp = capMax;
      c.hp = Math.min(c.maxHp, Math.max(1, ratio * c.maxHp));
    }

    c.invuln = Math.max(0, c.invuln - dt);
    c.flash = Math.max(0, c.flash - dt * 6);
    c.model.setFlash(c.flash);

    if (c.state === 'rise') {
      c.t += dt;
      riseFromSeal(c.model, c.pos.y - c.altitude, c.t, c.altitude);
      c.model.update(dt, { moving: 0, speed: 0, state: 'idle' });
      if (c.t >= SHADOW_RISE) c.state = 'follow';
      return;
    }

    const distPlayer = Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z);
    const stranded = c.nav.lost > LOST_TIME && !c.target && distPlayer > LOST_DIST && player.jumpY < .05;
    if (distPlayer > TELEPORT_DIST || stranded) {
      endLeap(c);
      forgetRoute(c.nav);
      placeMember(c.pos, slot, c.def, c.member, c.orbitAngle);
      c.follow = createFollow(slot, c.member, player.face);
      c.flight.x = c.flight.z = 0;
      c.pos.y = surfaceY(c.pos.x, c.pos.z) + (c.def.flying ? (c.def.flyHeight ?? 3.4) : 0);
      c.target = null;
      c.training.sequence = undefined;
      if (currentArt(c)) endShadowArt(c);
      c.state = 'follow';
    }

    const fighting = !!c.target || enemies.some(e => e.state !== 'idle' && e.state !== 'return');
    if (c.def.shadow && c.hp < c.maxHp) {
      const rest = !fighting && state.time - c.lastHurt > 3;
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * (rest ? SHADOW_REGEN_REST : SHADOW_REGEN_FIGHT) * dt);
    } else if (!fighting && state.time - c.lastHurt > 6 && c.hp < c.maxHp) {
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.03 * dt);
    }

    if (c.def.flying) updateFlyingCompanion(c, dt);
    else updateGroundCompanion(c, dt);

    c.model.ring.rotation.z = state.time * 0.9;
    c.model.setHpFrac(c.hp / c.maxHp);
    c.model.hpBarGroup.visible = c.hp < c.maxHp;
    c.model.hpBarGroup.scale.setScalar(.64);
    c.model.hpBarGroup.quaternion.copy(c.model.root.quaternion).invert().multiply(camera.quaternion);
  }
}
