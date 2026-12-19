// Shared type definitions.
import type * as THREE from 'three';
import type { EnemyAttack } from './enemy-moves';
import type { LightAnchor } from './lights';
import type { TechniqueId } from './techniques';

export type Vec3 = [number, number, number];
export type AttackKind = 'light' | 'heavy' | 'combined' | 'sweep';
export type WeaponForm = 'katana' | 'spear' | 'broad' | 'dual' | 'staff' | 'odachi' | 'rapier' | 'cleaver';

/** katana pose in body space */
export interface Pose { pos: THREE.Vector3; q: THREE.Quaternion }
/** one attack: weapon keyframes and body motion, all keyed by attack progress 0..1 */
export interface Attack {
  keys: [number, Pose][];
  /** spine twist (radians, + turns the chest to the samurai's left) */
  twist: [number, number][];
  /** whole-body turn (radians): spinning cuts */
  spin?: [number, number][];
  /** the body leaves the ground by this much (metres): leaps */
  rise?: [number, number][];
  /** torso pitch (radians, + leans into the blow, - arches back) */
  lean?: [number, number][];
}

/** what the samurai animation needs each frame */
export interface AvatarInput {
  time: number;
  impact?: import('./body-motion').ImpactPose;
  ground?: (x: number, z: number) => number;
  fall?: number;           // collapse onto the ground, 0..1
  moving: number;          // 0 idle .. 1 walking
  walk: number;            // walk cycle phase
  dash: boolean;
  jumpY?: number;          // height above ground (metres)
  vy?: number;             // vertical velocity (m/s)
  land?: number;           // 0..1 landing recovery settle
  weaponForm: WeaponForm;
  style?: import('./classes').ClassId;
  jinBlade?: boolean;
  portrait?: boolean;
  showWeapon?: boolean;
  look?: number;           // head turn towards the nearest oni (radians)
  /** combo 0..2 = K chain, 3 = L heavy attack */
  attack: { combo: number; p: number; sweep?: boolean; draw?: boolean; plunge?: boolean; orb?: 'drop' | 'forward' } | null;
}
/** the player's samurai, procedural (samurai.ts) or mocap-rigged (rig.ts) */
export interface Avatar {
  body: THREE.Object3D;
  root: THREE.Object3D;
  katana: THREE.Object3D;
  offhand: THREE.Object3D;
  update(dt: number, s: AvatarInput): void;
  fitOutfit?(fitted: boolean, jin?: boolean): void;
  realistic?: boolean;
}

/** static obstacle: a circle (x, z, r), an axis-aligned rectangle [x0, x1, z0, z1],
 *  a capsule around a segment [x0, z0, x1, z1] (walls, rails, the river) or a lake's shore */
export type Collider = {
  /** World Y of a walkable top. Unspecified barriers remain solid at any height. */
  top?: number | ((x: number, z: number) => number);
} & (
  | { x: number; z: number; r: number; rect?: undefined; seg?: undefined; lake?: undefined }
  | { rect: [number, number, number, number]; seg?: undefined; lake?: undefined }
  | { seg: [number, number, number, number]; r: number; rect?: undefined; lake?: undefined }
  | { lake: { x: number; z: number; R: number; ph: number }; rect?: undefined; seg?: undefined });

/** minimal 2D position (THREE.Vector3 fits: only x / z are used) */
export interface XZ { x: number; z: number }

/** the kinds of oni: each looks and fights differently (enemies.ts KINDS) */
export type Wildlife = 'lobos' | 'oso' | 'jabalies' | 'aranas' | 'escorpiones';
export type LairKind = 'goblin' | 'chamanGoblin' | 'kabuto';
export type HordeKind = import('./legion').LegionKind | 'desollado' | 'arieteBasalto' | 'acolitoVelo' | import('./horde-minions').MinionKind
  | 'mordrath' | 'vorag' | 'noctiluma' | 'grathul' | 'hielmora' | 'azhrak' | 'ulkra' | 'karvax' | 'selyth' | 'morveth' | 'nayra';
export type EnemyKind = import('./northern-bosses').NorthernBoss | import('./realms').RealmKind | import('./eclipse-foes').EclipseKind | import('./golem-moves').GolemKind | HordeKind | LairKind | 'oni' | 'ashigaru' | 'arquero' | 'bruto' | 'escudero' | 'acechador' | 'hechicero'
  | 'guadanero' | 'piromante' | 'duelista' | 'tambor' | 'sombra' | 'coloso'
  | 'verdugo' | 'raiju' | 'lobo' | 'loboAlfa' | 'oso' | 'jabali' | 'arana' | 'escorpion' | 'espectro'
  | 'jefe' | 'kuro' | 'tenguMayor' | 'raijinMayor' | 'guardianViento' | 'guardianFuego' | 'guardianAgua' | 'guardianRayo' | 'shuten' | 'enma' | 'senorBosque' | 'yukiOnna'
  | 'kagutsuchi' | 'daimyoHueso' | 'taikoDemonio'
  | 'grifo' | 'lycaon' | 'lycaonSupremo' | 'wezaemon' | 'wezaemonOscuro' | 'gashadokuro' | 'susanooTempestad' | 'amaterasuCeniza'
  | 'tsukuyomiHielo' | 'orochiVeneno' | 'bishamontenOro' | 'kuroganeVacio' | 'monarcaAbismo'
  | 'senorCripta'
  | 'kuroCapitan' | 'kuroOnmyoji' | 'kuroJuggernaut' | 'kuroSombra'
  | 'kensei' | 'tengu' | 'raijin'
  | 'xiakeMaldito' | 'roninMaldito' | 'hannya' | 'yamauba' | 'goriki' | 'shidenNeon'
  | 'guardiaSombra' | 'lanceroSombra' | 'iron' | 'ironMaldito' | 'shidenCarmesi' | 'shidenHielo' | 'shidenFuego';
export type Affix = 'acorazado' | 'regenerador' | 'furioso' | 'gelido' | 'invocador' | 'errante' | 'espinoso';
export type EnemyState = 'idle' | 'chase' | 'windup' | 'charge' | 'recover' | 'return';

export type EnemyAnimStyle = 'overhead' | 'sweep' | 'charge' | 'spin' | 'cast';
export interface EnemyHitPose {
  guard?: 'block' | 'break';
  recovery?: number;
  x: number;
  z: number;
  weight: number;
  balance: number;
}
export interface EnemyModel {
  root: THREE.Object3D;
  shield?: THREE.Object3D;
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  update(dt: number, o: {
    moving: number;
    speed: number;
    state: 'windup' | 'strike' | 'idle';
    progress?: number;
    style?: EnemyAnimStyle;
    motion?: import('./enemy-moves').Move['motion'];
    /** the move being thrown (enemy-moves.ts), for models that dress each technique differently */
    move?: { shape: string; power: number; angle?: number; pull?: number; fan?: number; parry?: boolean; effect?: string; innerRadius?: number; next?: object };
    phase?: number;
    /** Cosmetic pose of a dungeon lord, never used for damage or movement. */
    ascension?: import('./dungeon-lord-motion').LordMotion;
    dazed?: boolean;
    /** off the ground, vaulting an obstacle: height of the arc and vertical speed */
    air?: { y: number; vy: number };
    look?: number;
    /** engaged with the player: stands in a combat stance between moves */
    fighting?: boolean;
    hit?: EnemyHitPose;
  }): void;
  setFlash(v: number): void;
  dissolve?(progress: number): void;
  dispose?(): void;
}

interface EnemyBase {
  errant?: 'approach' | 'mist' | 'passing' | 'duel' | 'vendetta';
  errantWards?: number; // barriers raised this duel, independent of the enrage cycle
  eventPower?: import('./event-balance').EventPower;
  fixedLevel?: number;
  kind: EnemyKind;
  g: THREE.Object3D;
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  big: boolean;
  scale: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  /** strike distance and wind-up time */
  reach: number;
  windup: number;
  /** attacks done in the current fight */
  swings: number;
  enraged: boolean;
  /** boss phase (1 = base, 2 = enraged, 3 = final phase for 3-phase colossal bosses) */
  phase?: number;
  /** Only present while the two summoned bosses sustain the eclipse shield. */
  eclipseGuards?: Enemy[];
  eclipseMaster?: Enemy;
  attack?: EnemyAttack;
  strikeT: number;
  /** cooldown of a blink or flank */
  cd: number;
  /** bosses and guardians (battle.ts): the stagger bar, how much it needs, and the seconds left stunned */
  stagger?: number;
  staggerNeed?: number;
  dazedT?: number;
  /** random modifiers of a boss or guardian (battle.ts AFFIXES) */
  affixes?: Affix[];
  /** state.time of the next thing an affix does */
  affixT?: number;
  /** the coloured glow that follows a boss or guardian */
  aura?: LightAnchor;
  /** wind-up and recovery multiplier of its moves (below 1: it attacks and recovers faster) */
  tempo?: number;
  /** an ice reflection conjured by this boss (shiden-boss.ts) */
  cloneOf?: Enemy;
  /** shattered when its maker fell: it leaves without loot or camp bookkeeping */
  shattered?: boolean;
  /** A companion landed the lethal hit. Only personal streaks exclude these kills. */
  killedByCompanion?: boolean;
  state: EnemyState;
  t: number;
  knock: THREE.Vector3;
  flash: number;
  seed: number;
  /** the camp it belongs to (its home and territory) */
  camp: Camp;
  /** where it is ambling to while idle */
  wander: { x: number; z: number };
}
/** a group of oni guarding a spot of the world (encounters.ts) */
export interface Camp {
  x: number; z: number;
  /** territory radius: they wander inside it and only notice you near it */
  r: number;
  /** leash: how far from home they follow you before giving up */
  leash: number;
  size: number;
  boss?: EnemyKind;
  /** the sub-boss guarding its chest, if any */
  elite?: EnemyKind;
  /** base composition and the current occupation's survivors, including reinforcements */
  kinds: EnemyKind[];
  roster: EnemyKind[];
  /** 0 = near the shrine .. 1 = the edge of the world (tougher oni) */
  tier: number;
  /** the level's threat rank (progression.ts foeRank), locked when the group appears */
  threat?: { rank: number };
  /** encounter multipliers applied after regional and progression scaling */
  combatScale?: { hp: number; damage: number };
  active: boolean;
  /** state.time when cleared (-1 = not cleared) */
  clearedAt: number;
  name?: string;
  wildlife?: Wildlife;
  /** patrols walk a road: their home moves along it */
  route?: [number, number][];
  routeT?: number;
  /** one-off encounters that vanish once cleared or left behind */
  temp?: boolean;
  /** roster includes the reserves until the last wave enters the fight */
  massAttack?: import('./hordes').Horde;
  /** A temporary defense, independent of the town's occupation camps. */
  villageRaid?: { id: string; second: import('./hordes').HordeBoss };
  /** Highest escort wave already fielded by a permanent northern boss. */
  northernWave?: number;
  wezaemonVisit?: import('./wezaemon-visit').WezaemonVisit;
  /** The permanent sentry on the southern approach, never a wandering duel. */
  eclipseGuard?: boolean;
  /** a wandering sub-boss that came hunting you on its own (encounters.ts) */
  hunter?: boolean;
  /** camps with a chest at their centre (opened once cleared) */
  chest?: Chest;
  /** a temple guardian: beating it teaches this technique, and it does not come back this run */
  technique?: TechniqueId;
  trial?: { place: import('./map').TemplePlace; wave: number; reserves: number };
  /** guards a temple or sacred shrine: tougher stats, extra affixes and stronger reinforcements */
  templeGuard?: boolean;
  /** town liberation mission this occupation camp belongs to (liberation.ts) */
  town?: 'aldea' | 'pueblo';
  /** random colossal boss world event id (world-events.ts) */
  worldEvent?: string;
  /** dungeon room id this encounter belongs to (dungeon.ts) */
  dungeonRoom?: string;
  dungeonHorde?: import('./dungeon-waves').DungeonHorde;
  /** the throne room of a dungeon, where its final boss waits (dungeon.ts): only these and the calamity events get fight music */
  finalBoss?: boolean;
}
/** a chest in the world (loot.ts) */
export interface Chest {
  x: number; z: number; ry: number;
  kind: 'guarida' | 'jefe' | 'oculto' | 'guardian' | 'eclipse' | 'shiden' | 'legendario';
  treasure?: { armor: boolean; blade: boolean };
  tier: number;
  state: 'sealed' | 'closed' | 'open';
  g?: THREE.Object3D;
  lid?: THREE.Object3D;
  openT: number;
  dungeon?: boolean;
}
export interface AnimatedEnemy extends EnemyBase { model: EnemyModel; move: number }
/** procedural oni (fallback): flashes through its two materials */
export interface ProceduralEnemy extends EnemyBase {
  model?: undefined;
  robeMat: THREE.MeshStandardMaterial;
  maskMat: THREE.MeshStandardMaterial;
}
export type Enemy = AnimatedEnemy | ProceduralEnemy;
