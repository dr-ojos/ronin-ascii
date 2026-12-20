// Shared, mutable game state. Modules import these objects and read / write their fields
// (an imported `let` can't be reassigned from another module, so loose variables live in `state`).
import { START_POINT } from './market-villages';
import * as THREE from 'three';
import type { DungeonStyle } from './dungeon-finishes';
import type { AttackKind, EnemyKind } from './types';
import type { TechniqueId } from './techniques';
import type { ClassId } from './classes';
import type { OrbElement } from './elemental-orb';
import { BASE_SKELETONS } from './skeleton-upgrades';
import type { CompanionId } from './companions';

export type MenuId = 'altar' | 'traveler' | 'shop' | 'custom' | 'temple' | 'inventory' | 'level' | 'info';
export type ViewMode = '3d' | 'hybrid';

export const player = {
  pos: new THREE.Vector3(START_POINT.x, START_POINT.y, START_POINT.z), face: Math.PI, hp: 100, maxHp: 100, attackT: -1, attackDur: 0.3, combo: 0, lastAttackEnd: -9,
  attackKind: 'light' as AttackKind, melee: false, rushing: false, hitDone: false, dashT: 0, dashCd: 0, dashDir: new THREE.Vector3(), invuln: 0, snareT: 0, stunT: 0, walk: 0, moving: 0,
  orbCast: null as { drop: boolean; release: number } | null,
  jumpY: 0, vy: 0, jumpBuf: 0, landT: 0, airDashUsed: false,
  // the Danza de los Mil Tajos carries you from oni to oni (blade-dance.ts): no walking or attacking meanwhile
  dancing: false
};

export const DEFEAT_MENU_DELAY = 1.25;

export const state = {
  // who you play (classes.ts): the ronin or the sōhei, chosen on the title screen
  cls: 'ronin' as ClassId,
  // camera
  yaw: 0, pitch: 0.92, camDistUser: 21, photoDist: 3.2,
  // match
  kills: 0, playing: false, dead: false, deathTime: 0, lastHurt: -99,
  // points: a kill streak raises the multiplier, getting hit resets it
  score: 0, best: 0, mult: 1, streakT: 0, campsCleared: 0, gain: '', gainT: 0,
  // loot: chests opened, upgrades (level by id, see upgrades.ts), the "press E" hint
  chests: 0, upgrades: {} as Record<string, number>, prompt: '',
  // the purse: every point earned is also mon to spend at the smith's (weapons.ts); buying never lowers the score
  mon: 0, weapon: 'katana' as string, owned: ['katana'] as string[], armor: 'kimono' as string, ownedArmor: ['kimono'] as string[],
  // weapon tempering / mastery progression (weapon-upgrades.ts): level (+0..+20) and XP per weapon id
  weaponLevels: {} as Record<string, number>, weaponXp: {} as Record<string, number>,
  // refinements bought from Masa (weapon-mods.ts): rank by "weaponId.modId"
  learnedRunes: [] as string[], activeRunes: {} as Record<string, number>,
  weaponMods: {} as Record<string, number>,
  // forge parts dropped by certain foes (forge-parts.ts): awaken a +15 blade up to +20 together with mon
  parts: {} as Record<string, number>,
  // armour tempering at Masa's forge (armor.ts): level (+0..+10) per armour id
  armorLevels: {} as Record<string, number>,
  maxTravelerGear: [] as string[],
  newWeapons: [] as string[],
  legendWins: {} as Record<string, number>,
  // inside Masa's shop (the shrine at the start): its roof hides and the camera comes closer
  indoors: false,
  // inside the portal dungeon mission (La Fortaleza Abismal, dungeon.ts)
  inDungeon: false,
  inKuroCastle: false,
  // An open menu pauses the fight. Two technique slots, each with its own charge (0..1): O (technique, special)
  // and P (technique2, special2).
  menu: null as MenuId | null,
  /** the title screen is up: the camera frames the chosen warrior on the right (title.ts, camera.ts) */
  showcase: false, showcaseTurn: 0,
  special: 0, jade: 0, technique: 'tajos' as TechniqueId, learnedTechniques: ['tajos', 'iai'] as TechniqueId[],
  special2: 0, technique2: 'iai' as TechniqueId,
  // ranged elemental orb attack (Ñ): bought at elemental temples, 3 charges with slow dedicated recharge
  rangedElement: null as OrbElement | null, learnedOrbs: [] as OrbElement[], rangedCharges: 0, rangedCharge: 0,
  // companion / summon system (R to summon, SHIFT+R to cycle owned companions; 2nd slot unlocks at level 50)
  companion: null as CompanionId | null, companion2: null as CompanionId | null,
  cape: 'negra', ownedCapes: ['negra'],
  soldiers: 0,
  skeletonCount: BASE_SKELETONS,
  eclipseOpen: false,
  refugeFound: false,
  villageGates: [] as string[],
  defeatedBosses: [] as EnemyKind[],
  ownedCompanions: [] as CompanionId[], companionCharge: 1, companionCharge2: 1,
  // Each shadow fades on its own fifth fall. Boss victories wake them in order.
  shadowFallsById: {} as Record<string, number>,
  fadedShadows: [] as CompanionId[],
  // healing potions (X, potion.ts) and Ki (Z, ki.ts): ki 0..1 fills in combat or by focusing; kiT = seconds of boosted damage left
  potions: 3, ki: 0, kiT: 0, kiCharging: false,
  // feel
  shake: 0, hitStop: 0, time: 0,
  // weather: `raining` is where it is heading, rainAmt how hard it rains now (0..1), rainT seconds until it changes
  raining: false, rainAmt: 0, rainT: 120 + Math.random() * 240,
  // T switches between 3D and Mixto (3D world with ASCII characters and combat).
  viewMode: '3d' as ViewMode, colorMode: 0, photo: false, bigMap: false
};

/** keys currently held, by KeyboardEvent.code */
export const keys: Record<string, boolean> = {};

/** Isolated coordinate origin and dynamic walkable floor elevation for the active dungeon (dungeon.ts). */
export const DUNGEON_ORIGIN = { x: 3000, z: 0 };
export const dungeonElev = { style: 'fortaleza' as DungeonStyle, stairZ0: -326, stairZ1: -338, daisZ: -366, bossX: 0 };
export function dungeonFloorY(wx: number, wz: number): number {
  const lz = wz - DUNGEON_ORIGIN.z;
  const lx = wx - DUNGEON_ORIGIN.x - dungeonElev.bossX;
  if (lz >= dungeonElev.stairZ0) return 0;
  if (lz > dungeonElev.stairZ1) return ((lz - dungeonElev.stairZ0) / (dungeonElev.stairZ1 - dungeonElev.stairZ0)) * 1.4;
  if (lz <= dungeonElev.daisZ && Math.abs(lx) < 9.5) return 1.9;
  return 1.4;
}
