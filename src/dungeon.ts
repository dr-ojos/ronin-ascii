// Dynamic Portal Dungeon System (Minecraft Dungeons-style castle & caverns).
// - Each gateway lasts one minute or until used. Its interior stays active until the player leaves.
// - 3 distinct structural archetypes x 2 mirror orientations (6 shapes) + 6 rotating final bosses.
import * as THREE from 'three';
import { scene } from './renderer';
import { CLS, tagMat, shadowTree } from './materials';
import { addCollider, removeColliders, collide, isFree } from './physics';
import { addLight, removeLights } from './lights';
import { inLake, lineDist, PLACES, RIVER, ALL_ROADS as ROADS, inland } from './map';
import { groundY } from './terrain';
import { sam } from './avatar';
import { snapCamera } from './camera';
import { shadowGuard, advanceDungeonHorde, BREATHER, hordeRooms, planDungeonHorde, reinforcementSpots, releaseDungeonWave } from './dungeon-waves';
import { lairPack, spreadSpawn } from './lair-packs';
import { enemies, spawnEnemy, despawn, ELITES, HUNTERS, KINDS, isElite } from './enemies';
import { clearEnemyHazards } from './enemy-ai';
import { clearDungeonLoot, makeChest, nearRelic, removeChest, unseal } from './loot';
import { burst, impactRing } from './fx';
import { sfx, panOf } from './sfx';
import { showMsg } from './hud';
import { addPoints } from './score';
import { skyFlash } from './special';
import { saveVault } from './vault';
import { buildPortalGateway, PORTAL_PALETTES, type PortalVisual } from './portal-art';
import { REFUGE, SOUTH } from './market-villages';
import { DUNGEON_ORIGIN, dungeonElev, dungeonFloorY, player, state } from './state';
import { bakeStonework, clearDungeonView, dungeonColumn, gate, medallion, registerPassage, registerWall, wallBay } from './dungeon-architecture';
import { excludeLightPlanes, grotto } from './dungeon-vaults';
import { floatingDust, stoneFragments } from './dungeon-details';
import { cavePaving, dungeonFinishes } from './dungeon-finishes';
import { rnd } from './utils';
import { foeRank } from './progression';
import {
  DM, addPropBox, buildBannerStand, buildBrazier,
  buildCobweb, buildCrystalSpire, buildGlowingPool, buildSarcophagus,
  buildWallTorch, buildWeaponRack, resetDungeonFire, updateDungeonFire,
  type ColliderSpec, type LightSpec
} from './dungeon-art';
import {
  KURO_CASTLE_ARCHETYPE, KURO_CASTLE_BOSS, KURO_FIRST_HALL_END, kuroKeepDoorPos,
  type BossPreset, type DungeonArchetype, type GridRoom
} from './kuro-castle';
import type { Camp, Chest, EnemyKind } from './types';

export { DUNGEON_ORIGIN, dungeonFloorY };
const OX = DUNGEON_ORIGIN.x;
const OZ = DUNGEON_ORIGIN.z;
const CELL = 4; // 4m x 4m modular dungeon grid

const DUNGEON_OWNER = Symbol('dungeon');
const OVERWORLD_PORTAL_OWNER = Symbol('overworld-portal');
const RED_PORTAL_COMBAT = { hp: 1.45, damage: 1.32, reinforcements: 2 };

export interface DungeonRect {
  x0: number; x1: number; z0: number; z1: number;
  theme: 'castle' | 'cave' | 'bridge' | 'boss';
  name: string;
}

const DUNGEON_BOSSES: BossPreset[] = [
  { kind: 'senorCripta', escort: ['espectro', 'duelista'], portalColors: PORTAL_PALETTES.senorCripta, colorHex: '#c996ff', lightColor: 0xa45eff },
  { kind: 'yukiOnna', escort: ['espectro', 'sombra'], portalColors: PORTAL_PALETTES.yukiOnna, colorHex: '#f4f0e5', lightColor: 0xf4f0e5 },
  { kind: 'kagutsuchi', escort: ['piromante', 'bruto'], portalColors: PORTAL_PALETTES.kagutsuchi, colorHex: '#ff9e4a', lightColor: 0xff8428 },
  { kind: 'mordrath', escort: ['golemBrasa', 'golemAnima', 'golemBrasa', 'golemBrasa'], portalColors: PORTAL_PALETTES.mordrath, colorHex: '#ff8142', lightColor: 0xff5214 },
  { kind: 'iron', escort: ['escudero', 'espectro'], portalColors: PORTAL_PALETTES.iron, colorHex: '#31edff', lightColor: 0x31edff },
  { kind: 'ironMaldito', escort: ['escudero', 'piromante'], portalColors: PORTAL_PALETTES.ironMaldito, colorHex: '#ff601b', lightColor: 0xff4812 },
  // every red portal ends in Shiden's throne room (shiden-boss.ts)
  { kind: 'shidenCarmesi', escort: shadowGuard(8), portalColors: PORTAL_PALETTES.enma, hardPortal: true, colorHex: '#ff5a1e', lightColor: 0xff4a1e },
  { kind: 'daimyoHueso', escort: ['espectro', 'escudero', 'arquero'], portalColors: PORTAL_PALETTES.daimyoHueso, colorHex: '#74ffc2', lightColor: 0x52ffb4 }
];

interface PortalSpot {
  x: number; z: number; ry: number; label: string;
}

const PORTAL_LIFETIME = 60;

// Pick within walking distance. Roads have permanent clearings even outside streamed chunks.
function findPortalSpot(previous?: PortalSpot): PortalSpot | null {
  const { x: px, z: pz } = player.pos;
  const inRange = (x: number, z: number) => {
    const d = Math.hypot(x - px, z - pz);
    return d >= 85 && d <= 225 && inland(x, z) > 24 && [SOUTH,REFUGE].every(m=>Math.hypot(x-m.x,z-m.z+11)>62)
      && (!previous || Math.hypot(x - previous.x, z - previous.z) >= 65);
  };
  const paths = ROADS.flatMap(r => r.pts.filter(([x, z], i) => i % 4 === 0 && inRange(x, z)));
  for (let i = 0; i < 96; i++) {
    const a = rnd(0, Math.PI * 2), d = rnd(85, 225);
    const [x, z] = paths.length && i < 32
      ? paths.splice(Math.floor(Math.random() * paths.length), 1)[0]
      : [px + Math.sin(a) * d, pz + Math.cos(a) * d];
    if (!inRange(x, z) || inLake(x, z, 6) || lineDist(x, z, RIVER) < 12 || !isFree(x, z, 4.5)) continue;
    if (PLACES.some(p => p.flat && Math.hypot(x - p.x, z - p.z) < p.flat + 6)) continue;
    const y = groundY(x, z);
    if ([[3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dz]) => Math.abs(groundY(x + dx, z + dz) - y) > .65)) continue;
    const nearest = PLACES.reduce((p, q) => Math.hypot(x - p.x, z - p.z) < Math.hypot(x - q.x, z - q.z) ? p : q);
    return { x, z, ry: Math.atan2(px - x, pz - z), label: nearest.name.toLowerCase() };
  }
  return null;
}

// ------------------------------------------------------------ 3 Distinct Dungeon Layout Archetypes

const ARCHETYPE_FORTALEZA: DungeonArchetype = {
  id: 'fortaleza',
  name: 'Fortaleza Abismal',
  stairGzStart: -82,
  bossCenterGz: -89.5,
  victoryPortalGz: -92.4,
  bossGx: 0,
  gridRooms: [
    { gx0: -2, gx1: 2, gz0: -2, gz1: 2, theme: 'castle', name: 'Atrio del Portal' },
    { gx0: -1, gx1: 1, gz0: -4, gz1: -3, theme: 'castle', name: 'Pasillo de Entrada' },
    { gx0: -4, gx1: 4, gz0: -10, gz1: -5, theme: 'castle', name: 'Vestíbulo de las Antorchas' },
    { gx0: -1, gx1: 1, gz0: -13, gz1: -11, theme: 'castle', name: 'Pasaje Real' },
    { gx0: -4, gx1: 4, gz0: -20, gz1: -14, theme: 'castle', name: 'Salón de los Estandartes' },
    { gx0: -1, gx1: 1, gz0: -24, gz1: -21, theme: 'cave', name: 'Grieta Central' },
    { gx0: -10, gx1: -5, gz0: -8, gz1: -7, theme: 'castle', name: 'Corredor Oeste' },
    { gx0: -14, gx1: -9, gz0: -16, gz1: -9, theme: 'castle', name: 'Celdas de los Condenados' },
    { gx0: -13, gx1: -12, gz0: -23, gz1: -17, theme: 'castle', name: 'Galería de Hierro' },
    { gx0: -15, gx1: -9, gz0: -29, gz1: -24, theme: 'castle', name: 'Armería Abandonada' },
    { gx0: -17, gx1: -16, gz0: -27, gz1: -26, theme: 'castle', name: 'Cámara Secreta Oeste' },
    { gx0: -8, gx1: -6, gz0: -28, gz1: -27, theme: 'cave', name: 'Pasaje de la Armería' },
    { gx0: 5, gx1: 10, gz0: -8, gz1: -7, theme: 'cave', name: 'Túnel de Seda' },
    { gx0: 9, gx1: 14, gz0: -17, gz1: -9, theme: 'cave', name: 'Nido de las Arañas' },
    { gx0: 12, gx1: 13, gz0: -24, gz1: -18, theme: 'cave', name: 'Pasadizo de Estalactitas' },
    { gx0: 9, gx1: 15, gz0: -30, gz1: -25, theme: 'cave', name: 'Estanque Luminoso' },
    { gx0: 16, gx1: 17, gz0: -28, gz1: -27, theme: 'cave', name: 'Gruta Secreta Este' },
    { gx0: 6, gx1: 8, gz0: -29, gz1: -28, theme: 'cave', name: 'Brecha de Cristales' },
    { gx0: -5, gx1: 5, gz0: -36, gz1: -25, theme: 'cave', name: 'Gran Caverna de Cristal' },
    { gx0: -1, gx1: 1, gz0: -43, gz1: -37, theme: 'bridge', name: 'Puente del Abismo' },
    { gx0: -5, gx1: -2, gz0: -37, gz1: -37, theme: 'bridge', name: 'Pasarela del Abismo' },
    { gx0: -7, gx1: -6, gz0: -42, gz1: -37, theme: 'bridge', name: 'Pasarela del Abismo' },
    { gx0: -9, gx1: -6, gz0: -44, gz1: -43, theme: 'cave', name: 'Islote del Abismo' },
    { gx0: -5, gx1: 5, gz0: -50, gz1: -44, theme: 'castle', name: 'Cripta de los Caídos' },
    { gx0: -1, gx1: 1, gz0: -54, gz1: -51, theme: 'castle', name: 'Pasillo de las Sombras' },
    { gx0: -4, gx1: 4, gz0: -60, gz1: -55, theme: 'castle', name: 'Encrucijada de Obsidiana' },
    { gx0: -10, gx1: -5, gz0: -58, gz1: -57, theme: 'cave', name: 'Túnel Abisal Oeste' },
    { gx0: -15, gx1: -10, gz0: -68, gz1: -59, theme: 'cave', name: 'Fosa de Cristales' },
    { gx0: -17, gx1: -16, gz0: -65, gz1: -64, theme: 'cave', name: 'Bóveda Oculta' },
    { gx0: -9, gx1: -6, gz0: -67, gz1: -66, theme: 'cave', name: 'Paso de la Fosa' },
    { gx0: 5, gx1: 10, gz0: -58, gz1: -57, theme: 'castle', name: 'Galería Fúnebre' },
    { gx0: 10, gx1: 15, gz0: -68, gz1: -59, theme: 'castle', name: 'Catacumbas Reales' },
    { gx0: 6, gx1: 9, gz0: -67, gz1: -66, theme: 'castle', name: 'Paso de las Catacumbas' },
    { gx0: -1, gx1: 1, gz0: -63, gz1: -61, theme: 'castle', name: 'Corredor del Sello' },
    { gx0: -5, gx1: 5, gz0: -74, gz1: -64, theme: 'castle', name: 'Salón de los Rituales' },
    { gx0: -1, gx1: 1, gz0: -81, gz1: -75, theme: 'bridge', name: 'Puente de los Antiguos' },
    { gx0: -1, gx1: 1, gz0: -84, gz1: -82, theme: 'boss', name: 'Escalinata del Trono' },
    { gx0: -6, gx1: 6, gz0: -94, gz1: -85, theme: 'boss', name: 'Trono Abismal' }
  ],
  roomSpecs: [
    { id: 'vestibulo', name: 'Vestíbulo de las Antorchas', lx: 0, lz: -30, r: 11, kinds: ['ashigaru', 'oni', 'goblin', 'escudero'] },
    { id: 'estandartes', name: 'Salón de los Estandartes', lx: 0, lz: -68, r: 13, kinds: ['escudero', 'ashigaru', 'arquero', 'oni', 'duelista'], chest: { lx: 0, lz: -68, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'celdas', name: 'Celdas de los Condenados', lx: -46, lz: -50, r: 11, kinds: ['espectro', 'guadanero', 'escudero', 'oni', 'arquero'], chest: { lx: -46, lz: -50, ry: Math.PI / 2, kind: 'guarida', sealed: true } },
    { id: 'armeria', name: 'Armería Abandonada', lx: -48, lz: -106, r: 11, kinds: ['kensei', 'duelista', 'escudero', 'ashigaru'], chest: { lx: -48, lz: -106, ry: 0, kind: 'guardian', sealed: true }, eliteKind: 'kensei' },
    { id: 'nido', name: 'Nido de las Arañas', lx: 46, lz: -52, r: 12, kinds: ['arana', 'arana', 'arana', 'acechador', 'sombra'], chest: { lx: 46, lz: -52, ry: -Math.PI / 2, kind: 'guarida', sealed: true } },
    { id: 'estanque', name: 'Estanque Luminoso', lx: 48, lz: -110, r: 12, kinds: ['escorpion', 'escorpion', 'hechicero', 'arana', 'piromante'], chest: { lx: 48, lz: -110, ry: -Math.PI / 2, kind: 'guarida', sealed: true } },
    { id: 'cavernas', name: 'Gran Caverna de Cristal', lx: 0, lz: -124, r: 16, kinds: ['bruto', 'arana', 'escorpion', 'hechicero', 'acechador', 'duelista'], chest: { lx: 0, lz: -124, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'cripta', name: 'Cripta de los Caídos', lx: 0, lz: -188, r: 15, kinds: ['coloso', 'espectro', 'piromante', 'tambor', 'escudero'], chest: { lx: 0, lz: -188, ry: 0, kind: 'guardian', sealed: true } },
    { id: 'fosa', name: 'Fosa de Cristales', lx: -50, lz: -254, r: 13, kinds: ['escorpion', 'escorpion', 'arana', 'arana', 'hechicero', 'sombra'], chest: { lx: -50, lz: -254, ry: Math.PI / 2, kind: 'guardian', sealed: true } },
    { id: 'catacumbas', name: 'Catacumbas Reales', lx: 50, lz: -254, r: 13, kinds: ['tengu', 'espectro', 'espectro', 'piromante', 'guadanero'], chest: { lx: 50, lz: -254, ry: -Math.PI / 2, kind: 'guardian', sealed: true }, eliteKind: 'tengu' },
    { id: 'rituales', name: 'Salón de los Rituales', lx: 0, lz: -276, r: 16, kinds: ['raijin', 'coloso', 'tambor', 'piromante', 'hechicero', 'duelista'], chest: { lx: 0, lz: -276, ry: 0, kind: 'guardian', sealed: true }, eliteKind: 'raijin' },
    { id: 'trono', name: 'Trono Abismal', lx: 0, lz: -358, r: 20, kinds: ['senorCripta'], chest: { lx: 0, lz: -365, ry: 0, kind: 'jefe', sealed: true }, bossRoom: true }
  ],
  secretChests: [
    { lx: -67, lz: -106, ry: Math.PI / 2, tier: 0.55 },
    { lx: 67, lz: -110, ry: -Math.PI / 2, tier: 0.55 },
    { lx: -32, lz: -174, ry: Math.PI / 2, tier: 0.65 },
    { lx: -67, lz: -258, ry: Math.PI / 2, tier: 0.72 }
  ],
  props: [
    { kind: 'carpet', x: 0, z: -2, w: 3.8, d: 16 },
    { kind: 'carpet', x: 0, z: -30, w: 4.2, d: 24 },
    { kind: 'carpet', x: 0, z: -68, w: 4.2, d: 28 },
    { kind: 'carpet', x: 0, z: -188, w: 4.2, d: 26 },
    { kind: 'carpet', x: 0, z: -230, w: 4.2, d: 24 },
    { kind: 'carpet', x: 0, z: -276, w: 4.4, d: 40 },
    { kind: 'arch', x: 0, z: -14, w: 9.6 }, { kind: 'arch', x: 0, z: -48, w: 9.6 },
    { kind: 'arch', x: -20, z: -30, w: 7.6, alongZ: true }, { kind: 'arch', x: 20, z: -30, w: 7.6, alongZ: true },
    { kind: 'arch', x: -48, z: -90, w: 7.6 }, { kind: 'arch', x: 0, z: -174, w: 10.0 },
    { kind: 'arch', x: 0, z: -210, w: 9.6, obsidian: true }, { kind: 'arch', x: 0, z: -254, w: 10.0, obsidian: true },
    { kind: 'column', x: -10, z: -24, h: 4.6, r: 0.85 }, { kind: 'column', x: 10, z: -24, h: 4.6, r: 0.85 },
    { kind: 'column', x: -10, z: -60, h: 4.8, r: 0.85 }, { kind: 'column', x: 10, z: -60, h: 4.8, r: 0.85 },
    { kind: 'column', x: -12, z: -182, h: 5.0, r: 0.9, obsidian: true }, { kind: 'column', x: 12, z: -182, h: 5.0, r: 0.9, obsidian: true },
    { kind: 'column', x: -13, z: -262, h: 5.4, r: 0.95, obsidian: true }, { kind: 'column', x: 13, z: -262, h: 5.4, r: 0.95, obsidian: true },
    { kind: 'brazier', x: -15, z: -30 }, { kind: 'brazier', x: 15, z: -30 },
    { kind: 'brazier', x: -14, z: -68 }, { kind: 'brazier', x: 14, z: -68 },
    { kind: 'brazier', x: -40, z: -50 }, { kind: 'brazier', x: -56, z: -106, violet: true },
    { kind: 'brazier', x: -5.2, z: -160, y: 0.5 }, { kind: 'brazier', x: 5.2, z: -160, y: 0.5 },
    { kind: 'brazier', x: -15, z: -188, violet: true }, { kind: 'brazier', x: 15, z: -188, violet: true },
    { kind: 'brazier', x: -15, z: -230, violet: true }, { kind: 'brazier', x: 15, z: -230, violet: true },
    { kind: 'brazier', x: -11, z: -276, violet: true }, { kind: 'brazier', x: 11, z: -276, violet: true },
    { kind: 'brazier', x: -5.2, z: -312, y: 0.5, violet: true }, { kind: 'brazier', x: 5.2, z: -312, y: 0.5, violet: true },
    { kind: 'sarcophagus', x: -53, z: -46, ry: Math.PI / 2 }, { kind: 'sarcophagus', x: -53, z: -56, ry: Math.PI / 2 },
    { kind: 'sarcophagus', x: -17, z: -189, ry: Math.PI / 2 }, { kind: 'sarcophagus', x: 17, z: -189, ry: -Math.PI / 2 },
    { kind: 'sarcophagus', x: 57, z: -248, ry: -Math.PI / 2 }, { kind: 'sarcophagus', x: 57, z: -260, ry: -Math.PI / 2 },
    { kind: 'rack', x: -57, z: -100, ry: Math.PI / 2 }, { kind: 'rack', x: -57, z: -112, ry: Math.PI / 2 },
    { kind: 'banner', x: -8, z: -68, ry: Math.PI / 2 }, { kind: 'banner', x: 8, z: -68, ry: -Math.PI / 2 },
    { kind: 'web', x: 38, z: -42, ry: 0.4, scale: 2.2 }, { kind: 'web', x: 54, z: -62, ry: -2.1, scale: 2.3 },
    { kind: 'pool', x: 48, z: -110, w: 5.2, d: 4.2 }, { kind: 'pool', x: -11, z: -124, w: 4.8, d: 3.8 }, { kind: 'pool', x: -50, z: -254, w: 5.4, d: 4.4 },
    { kind: 'crystal', x: 39, z: -48, cyan: false, scale: 1.25 }, { kind: 'crystal', x: 58, z: -116, cyan: true, scale: 1.4 },
    { kind: 'crystal', x: -18, z: -110, cyan: true, scale: 1.45 }, { kind: 'crystal', x: 18, z: -136, cyan: false, scale: 1.5 },
    { kind: 'crystal', x: -58, z: -244, cyan: true, scale: 1.5 }, { kind: 'crystal', x: -42, z: -264, cyan: false, scale: 1.5 },
    { kind: 'ritualRing', x: 0, z: -276 },
    { kind: 'chasm', x: -10, z: -160, w: 110, d: 36 }, { kind: 'chasm', x: 0, z: -312, w: 90, d: 34 }
  ]
};

const ARCHETYPE_CATACUMBAS: DungeonArchetype = {
  id: 'catacumbas',
  name: 'Catacumbas del Serpenteo',
  stairGzStart: -78,
  bossCenterGz: -85.5,
  victoryPortalGz: -88.4,
  bossGx: 0,
  gridRooms: [
    // Entry snakes East first!
    { gx0: -2, gx1: 2, gz0: -2, gz1: 2, theme: 'castle', name: 'Atrio del Portal' },
    { gx0: 3, gx1: 8, gz0: -1, gz1: 0, theme: 'castle', name: 'Pasaje del Este' },
    { gx0: 7, gx1: 13, gz0: -10, gz1: -2, theme: 'castle', name: 'Cripta de los Ecos' },
    { gx0: 14, gx1: 15, gz0: -7, gz1: -6, theme: 'castle', name: 'Osario Secreto' },
    { gx0: 9, gx1: 11, gz0: -16, gz1: -11, theme: 'cave', name: 'Túnel de Telarañas' },
    { gx0: 5, gx1: 13, gz0: -24, gz1: -17, theme: 'cave', name: 'Guarida Arácnida' },
    // Swing all the way West across a sunken chasm bridge!
    { gx0: -5, gx1: 4, gz0: -21, gz1: -20, theme: 'bridge', name: 'Puente de la Serpiente' },
    { gx0: -13, gx1: -6, gz0: -26, gz1: -17, theme: 'cave', name: 'Caverna de los Escorpiones' },
    { gx0: -15, gx1: -14, gz0: -22, gz1: -21, theme: 'cave', name: 'Grieta del Tesoro' },
    { gx0: -11, gx1: -9, gz0: -33, gz1: -27, theme: 'cave', name: 'Desfiladero Subterráneo' },
    { gx0: -14, gx1: -6, gz0: -42, gz1: -34, theme: 'castle', name: 'Armería de los Caídos' },
    // Swing back to Center & East loop!
    { gx0: -5, gx1: 4, gz0: -39, gz1: -38, theme: 'castle', name: 'Galería de los Escudos' },
    { gx0: 5, gx1: 13, gz0: -46, gz1: -36, theme: 'castle', name: 'Salón de los Tambores' },
    { gx0: 8, gx1: 10, gz0: -54, gz1: -47, theme: 'cave', name: 'Gruta de Amatista' },
    { gx0: 4, gx1: 12, gz0: -62, gz1: -55, theme: 'cave', name: 'Lago de Cristales' },
    { gx0: 13, gx1: 14, gz0: -59, gz1: -58, theme: 'cave', name: 'Altar Oculto' },
    // Final swing back to Center for Crypt + Obsidian Bridge + Boss Sanctum
    { gx0: -4, gx1: 3, gz0: -60, gz1: -58, theme: 'castle', name: 'Corredor de Obsidiana' },
    { gx0: -5, gx1: 5, gz0: -70, gz1: -61, theme: 'castle', name: 'Sanctasanctórum de los Huesos' },
    { gx0: -1, gx1: 1, gz0: -77, gz1: -71, theme: 'bridge', name: 'Puente del Juicio' },
    { gx0: -1, gx1: 1, gz0: -80, gz1: -78, theme: 'boss', name: 'Escalinata del Trono' },
    { gx0: -6, gx1: 6, gz0: -90, gz1: -81, theme: 'boss', name: 'Trono de las Catacumbas' }
  ],
  roomSpecs: [
    { id: 'ecos', name: 'Cripta de los Ecos', lx: 40, lz: -24, r: 12, kinds: ['escudero', 'ashigaru', 'oni', 'arquero', 'espectro'], chest: { lx: 40, lz: -24, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'aracnida', bossKind: 'morveth', name: 'Guarida Arácnida', lx: 36, lz: -82, r: 13, kinds: ['arana', 'arana', 'arana'] },
    { id: 'escorpiones', bossKind: 'karvax', name: 'Caverna de los Escorpiones', lx: -38, lz: -86, r: 13, kinds: ['escorpion', 'escorpion'] },
    { id: 'armeria_cat', name: 'Armería de los Caídos', lx: -40, lz: -152, r: 13, kinds: ['kensei', 'duelista', 'escudero', 'guadanero'], chest: { lx: -40, lz: -152, ry: 0, kind: 'guardian', sealed: true }, eliteKind: 'kensei' },
    { id: 'tambores', name: 'Salón de los Tambores', lx: 36, lz: -164, r: 14, kinds: ['tambor', 'bruto', 'oni', 'piromante', 'escudero'], chest: { lx: 36, lz: -164, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'lago_cris', name: 'Lago de Cristales', lx: 32, lz: -234, r: 13, kinds: ['escorpion', 'escorpion', 'arana', 'hechicero', 'sombra'], chest: { lx: 32, lz: -234, ry: -Math.PI / 2, kind: 'guardian', sealed: true } },
    { id: 'sanctum', name: 'Sanctasanctórum de los Huesos', lx: 0, lz: -262, r: 15, kinds: ['raijin', 'coloso', 'espectro', 'piromante', 'duelista'], chest: { lx: 0, lz: -262, ry: 0, kind: 'guardian', sealed: true }, eliteKind: 'raijin' },
    { id: 'trono', name: 'Trono de las Catacumbas', lx: 0, lz: -342, r: 20, kinds: ['senorCripta'], chest: { lx: 0, lz: -349, ry: 0, kind: 'jefe', sealed: true }, bossRoom: true }
  ],
  secretChests: [
    { lx: 58, lz: -26, ry: -Math.PI / 2, tier: 0.45 },
    { lx: -58, lz: -86, ry: Math.PI / 2, tier: 0.55 },
    { lx: 54, lz: -234, ry: -Math.PI / 2, tier: 0.68 }
  ],
  props: [
    { kind: 'arch', x: 10, z: -2, w: 7.6, alongZ: true },
    { kind: 'arch', x: 0, z: -242, w: 9.6, obsidian: true },
    { kind: 'sarcophagus', x: 48, z: -18, ry: -Math.PI / 2 }, { kind: 'sarcophagus', x: 48, z: -32, ry: -Math.PI / 2 },
    { kind: 'sarcophagus', x: -16, z: -262, ry: Math.PI / 2 }, { kind: 'sarcophagus', x: 16, z: -262, ry: -Math.PI / 2 },
    { kind: 'brazier', x: 32, z: -24 }, { kind: 'brazier', x: 48, z: -24 },
    { kind: 'brazier', x: -32, z: -152, violet: true }, { kind: 'brazier', x: -48, z: -152, violet: true },
    { kind: 'brazier', x: 26, z: -164 }, { kind: 'brazier', x: 46, z: -164 },
    { kind: 'brazier', x: -12, z: -262, violet: true }, { kind: 'brazier', x: 12, z: -262, violet: true },
    { kind: 'brazier', x: -5.2, z: -296, y: 0.5, violet: true }, { kind: 'brazier', x: 5.2, z: -296, y: 0.5, violet: true },
    { kind: 'rack', x: -50, z: -144, ry: Math.PI / 2 }, { kind: 'rack', x: -50, z: -160, ry: Math.PI / 2 },
    { kind: 'banner', x: 28, z: -154, ry: Math.PI / 2 }, { kind: 'banner', x: 44, z: -174, ry: -Math.PI / 2 },
    { kind: 'web', x: 24, z: -72, ry: 0.5, scale: 2.4 }, { kind: 'web', x: 48, z: -90, ry: -2.0, scale: 2.3 },
    { kind: 'crystal', x: 44, z: -76, cyan: false, scale: 1.3 }, { kind: 'crystal', x: -46, z: -80, cyan: true, scale: 1.4 },
    { kind: 'crystal', x: -30, z: -94, cyan: false, scale: 1.35 }, { kind: 'crystal', x: 42, z: -226, cyan: true, scale: 1.5 },
    { kind: 'pool', x: 32, z: -234, w: 5.5, d: 4.5 }, { kind: 'pool', x: -38, z: -86, w: 4.6, d: 3.6 },
    { kind: 'column', x: -10, z: -254, h: 5.2, r: 0.9, obsidian: true }, { kind: 'column', x: 10, z: -254, h: 5.2, r: 0.9, obsidian: true },
    { kind: 'ritualRing', x: 0, z: -262 },
    { kind: 'chasm', x: 0, z: -82, w: 44, d: 30 }, { kind: 'chasm', x: 0, z: -296, w: 84, d: 34 }
  ]
};

const ARCHETYPE_CAVERNAS: DungeonArchetype = {
  id: 'cavernas',
  name: 'Cavernas de la Grieta Profunda',
  stairGzStart: -76,
  bossCenterGz: -83.5,
  victoryPortalGz: -86.4,
  bossGx: 0,
  gridRooms: [
    // Opens straight into glowing crystal caves!
    { gx0: -2, gx1: 2, gz0: -2, gz1: 2, theme: 'cave', name: 'Boca de la Grieta' },
    { gx0: -1, gx1: 1, gz0: -5, gz1: -3, theme: 'cave', name: 'Túnel de Cuarzo' },
    { gx0: -5, gx1: 5, gz0: -14, gz1: -6, theme: 'cave', name: 'Gruta Luminosa' },
    // Central Chasm Hub with 4 radiating bridges!
    { gx0: -1, gx1: 1, gz0: -21, gz1: -15, theme: 'bridge', name: 'Puente Sur de la Grieta' },
    { gx0: -4, gx1: 4, gz0: -30, gz1: -22, theme: 'cave', name: 'Isla del Abismo Central' },
    // West Island Bridge -> Spider Abyss
    { gx0: -10, gx1: -5, gz0: -27, gz1: -26, theme: 'bridge', name: 'Puente Oeste de la Grieta' },
    { gx0: -17, gx1: -11, gz0: -32, gz1: -22, theme: 'cave', name: 'Abismo de Seda' },
    { gx0: -15, gx1: -13, gz0: -34, gz1: -33, theme: 'cave', name: 'Nicho de Seda' },
    // East Island Bridge -> Crystal Scorpion Hive
    { gx0: 5, gx1: 10, gz0: -27, gz1: -26, theme: 'bridge', name: 'Puente Este de la Grieta' },
    { gx0: 11, gx1: 17, gz0: -32, gz1: -22, theme: 'cave', name: 'Colmena de Escorpiones' },
    { gx0: 13, gx1: 15, gz0: -34, gz1: -33, theme: 'cave', name: 'Nicho de Cristal' },
    // North Bridge from Hub -> Sunken Obsidian Citadel
    { gx0: -1, gx1: 1, gz0: -37, gz1: -31, theme: 'bridge', name: 'Puente Norte de la Grieta' },
    { gx0: -5, gx1: 5, gz0: -46, gz1: -38, theme: 'castle', name: 'Ciudadela Hundida' },
    // Twin Citadel Wings looping into the Inner Sanctum
    { gx0: -12, gx1: -6, gz0: -44, gz1: -43, theme: 'castle', name: 'Alas de Piedra Oeste' },
    { gx0: -14, gx1: -9, gz0: -56, gz1: -45, theme: 'castle', name: 'Cuartel Subterráneo' },
    { gx0: -8, gx1: -5, gz0: -55, gz1: -54, theme: 'castle', name: 'Galería Oeste' },
    { gx0: 6, gx1: 12, gz0: -44, gz1: -43, theme: 'castle', name: 'Alas de Piedra Este' },
    { gx0: 9, gx1: 14, gz0: -56, gz1: -45, theme: 'castle', name: 'Templo Sumergido' },
    { gx0: 5, gx1: 8, gz0: -55, gz1: -54, theme: 'castle', name: 'Galería Este' },
    // Inner Citadel & Boss Approach
    { gx0: -5, gx1: 5, gz0: -64, gz1: -53, theme: 'castle', name: 'Salón de la Obsidiana' },
    { gx0: -1, gx1: 1, gz0: -75, gz1: -65, theme: 'bridge', name: 'Calzada del Soberano' },
    { gx0: -1, gx1: 1, gz0: -78, gz1: -76, theme: 'boss', name: 'Escalinata del Trono' },
    { gx0: -6, gx1: 6, gz0: -88, gz1: -79, theme: 'boss', name: 'Santuario de la Grieta' }
  ],
  roomSpecs: [
    { id: 'gruta_lum', name: 'Gruta Luminosa', lx: 0, lz: -40, r: 15, kinds: ['arana', 'arana', 'escorpion', 'acechador', 'hechicero'], chest: { lx: 0, lz: -40, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'isla_hub', name: 'Isla del Abismo Central', lx: 0, lz: -104, r: 13, kinds: ['bruto', 'escorpion', 'arana', 'sombra', 'duelista'], chest: { lx: 0, lz: -104, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'abismo_seda', bossKind: 'nayra', name: 'Abismo de Seda', lx: -56, lz: -108, r: 13, kinds: ['arana', 'arana', 'arana'] },
    { id: 'colmena', bossKind: 'selyth', name: 'Colmena de Escorpiones', lx: 56, lz: -108, r: 13, kinds: ['escorpion', 'escorpion'] },
    { id: 'ciudadela', name: 'Ciudadela Hundida', lx: 0, lz: -168, r: 15, kinds: ['escudero', 'ashigaru', 'guadanero', 'duelista', 'arquero'], chest: { lx: 0, lz: -168, ry: 0, kind: 'guarida', sealed: true } },
    { id: 'cuartel', name: 'Cuartel Subterráneo', lx: -46, lz: -202, r: 12, kinds: ['kensei', 'escudero', 'oni', 'tambor'], chest: { lx: -46, lz: -202, ry: Math.PI / 2, kind: 'guardian', sealed: true }, eliteKind: 'kensei' },
    { id: 'templo_sum', name: 'Templo Sumergido', lx: 46, lz: -202, r: 12, kinds: ['tengu', 'espectro', 'hechicero', 'piromante'], chest: { lx: 46, lz: -202, ry: -Math.PI / 2, kind: 'guardian', sealed: true }, eliteKind: 'tengu' },
    { id: 'salon_obs', name: 'Salón de la Obsidiana', lx: 0, lz: -234, r: 16, kinds: ['coloso', 'espectro', 'tambor', 'piromante', 'duelista'], chest: { lx: 0, lz: -234, ry: 0, kind: 'guardian', sealed: true } },
    { id: 'trono', name: 'Santuario de la Grieta', lx: 0, lz: -334, r: 20, kinds: ['senorCripta'], chest: { lx: 0, lz: -341, ry: 0, kind: 'jefe', sealed: true }, bossRoom: true }
  ],
  secretChests: [
    { lx: -56, lz: -134, ry: 0, tier: 0.60 },
    { lx: 56, lz: -134, ry: 0, tier: 0.60 }
  ],
  props: [
    { kind: 'pool', x: -10, z: -40, w: 5.0, d: 4.0 }, { kind: 'pool', x: 10, z: -40, w: 5.0, d: 4.0 },
    { kind: 'pool', x: 56, z: -108, w: 5.4, d: 4.4 }, { kind: 'web', x: -64, z: -100, ry: 0.7, scale: 2.5 },
    { kind: 'web', x: -48, z: -116, ry: -1.8, scale: 2.4 },
    { kind: 'crystal', x: -16, z: -32, cyan: true, scale: 1.5 }, { kind: 'crystal', x: 16, z: -48, cyan: false, scale: 1.5 },
    { kind: 'crystal', x: -12, z: -98, cyan: false, scale: 1.4 }, { kind: 'crystal', x: 12, z: -110, cyan: true, scale: 1.4 },
    { kind: 'crystal', x: 64, z: -98, cyan: true, scale: 1.5 }, { kind: 'crystal', x: -64, z: -118, cyan: false, scale: 1.4 },
    { kind: 'arch', x: 0, z: -152, w: 10.0, obsidian: true }, { kind: 'arch', x: 0, z: -214, w: 10.0, obsidian: true },
    { kind: 'column', x: -12, z: -168, h: 5.0, r: 0.9, obsidian: true }, { kind: 'column', x: 12, z: -168, h: 5.0, r: 0.9, obsidian: true },
    { kind: 'column', x: -12, z: -234, h: 5.4, r: 0.95, obsidian: true }, { kind: 'column', x: 12, z: -234, h: 5.4, r: 0.95, obsidian: true },
    { kind: 'brazier', x: -14, z: -168, violet: true }, { kind: 'brazier', x: 14, z: -168, violet: true },
    { kind: 'brazier', x: -46, z: -194 }, { kind: 'brazier', x: 46, z: -194, violet: true },
    { kind: 'brazier', x: -14, z: -234, violet: true }, { kind: 'brazier', x: 14, z: -234, violet: true },
    { kind: 'brazier', x: -5.2, z: -280, y: 0.5, violet: true }, { kind: 'brazier', x: 5.2, z: -280, y: 0.5, violet: true },
    { kind: 'rack', x: -52, z: -202, ry: Math.PI / 2 }, { kind: 'sarcophagus', x: 52, z: -202, ry: -Math.PI / 2 },
    { kind: 'carpet', x: 0, z: -168, w: 4.2, d: 30 }, { kind: 'carpet', x: 0, z: -234, w: 4.4, d: 38 },
    { kind: 'ritualRing', x: 0, z: -234 },
    { kind: 'chasm', x: 0, z: -104, w: 130, d: 84 }, { kind: 'chasm', x: 0, z: -280, w: 90, d: 44 }
  ]
};

const ARCHETYPES: DungeonArchetype[] = [ARCHETYPE_FORTALEZA, ARCHETYPE_CATACUMBAS, ARCHETYPE_CAVERNAS];

// ------------------------------------------------------------ Active Portal & Variant State
interface ActiveVariant {
  archetype: DungeonArchetype;
  boss: BossPreset;
  mirrorX: boolean;
  spot: PortalSpot;
}

const initialSpot = { x: 0, z: 0, ry: 0, label: '' };
let activeVariant: ActiveVariant = {
  archetype: ARCHETYPE_FORTALEZA,
  boss: DUNGEON_BOSSES[0],
  mirrorX: false,
  spot: initialSpot
};
let inKuroCastle = false;
let kuroConquered = false;
let activeRects: DungeonRect[] = [];
let activeBounds = { minX: -70, maxX: 70, minZ: -380, maxZ: 12 };
let portalRemaining = 0;
let portalRespawnT = rnd(8, 16);

/** Returns the active interior configuration (either Castle Kuro or the current random portal dungeon). */
function currentInterior(): { archetype: DungeonArchetype; boss: BossPreset; mirrorX: boolean } {
  if (inKuroCastle) {
    return { archetype: KURO_CASTLE_ARCHETYPE, boss: KURO_CASTLE_BOSS, mirrorX: false };
  }
  return activeVariant;
}

export const isKuroCastleInterior = () => state.inDungeon && inKuroCastle;
export const isKuroCastleConquered = () => kuroConquered;

const ENTRANCE_PORTAL_LOCAL = { x: 0, z: 7.4 };
let victoryPortalLocal = { x: 0, z: -369.5 };

export function dungeonZoneName(wx = player.pos.x, wz = player.pos.z): string {
  const lx = wx - OX, lz = wz - OZ;
  for (const r of activeRects) {
    if (lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1) return r.name;
  }
  return currentInterior().archetype.name;
}

const onRect = (lx: number, lz: number) =>
  activeRects.some(r => lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1);

/** Is the world point on the dungeon floor, `margin` metres clear of the outer walls? (Walls stand on
 * the rect edges and reach 0.15 m inside, so a margin of 1 fits a foe of radius 0.75.) */
export function onDungeonFloor(x: number, z: number, margin = 1) {
  const lx = x - OX, lz = z - OZ;
  return onRect(lx - margin, lz - margin) && onRect(lx + margin, lz - margin)
    && onRect(lx - margin, lz + margin) && onRect(lx + margin, lz + margin);
}

/** Slide `p` back towards `home` (a point on the floor) until it stands inside the dungeon, never
 * past a wall: a spot sampled around a narrow corridor's centre easily lands behind its walls. */
export function pullOntoDungeonFloor(p: { x: number; z: number }, home: { x: number; z: number }, margin = 1) {
  const x = p.x, z = p.z;
  for (let t = 1; t > 0.01; t -= 0.1) {
    p.x = home.x + (x - home.x) * t; p.z = home.z + (z - home.z) * t;
    if (onDungeonFloor(p.x, p.z, margin)) return p;
  }
  p.x = home.x; p.z = home.z;
  return p;
}

function portalName(boss: BossPreset) {
  if (boss.kind === 'ironMaldito') return 'Portal del Baluarte Maldito';
  if (boss.kind === 'iron') return 'Portal del Baluarte';
  if (boss.kind === 'mordrath') return 'Portal de la Fragua Abisal';
  if (boss.hardPortal) return 'Portal rojo';
  return boss.portalColors.stone === 'white' ? 'Portal blanco' : 'Portal';
}

/** Current open overworld portal info (or null while closed / waiting to respawn). */
export function activeDungeonPortal() {
  if (!overworldPortal) return null;
  return {
    x: activeVariant.spot.x,
    z: activeVariant.spot.z,
    name: activeVariant.archetype.name,
    label: portalName(activeVariant.boss),
    hard: !!activeVariant.boss.hardPortal,
    colorHex: activeVariant.boss.colorHex,
    bossName: KINDS[activeVariant.boss.kind].name,
    spotLabel: activeVariant.spot.label,
    seconds: Math.ceil(portalRemaining)
  };
}

// ------------------------------------------------------------ Overworld Portal Lifecycle (spawn / close / respawn)
let overworldPortal: PortalVisual | null = null;

function destroyOverworldPortal() {
  if (overworldPortal) {
    overworldPortal.dispose();
    overworldPortal = null;
  }
  removeColliders(OVERWORLD_PORTAL_OWNER);
  removeLights(OVERWORLD_PORTAL_OWNER);
  portalRemaining = 0;
  if (nearPortal === 'enter') nearPortal = null;
}

function compassDir(dx: number, dz: number): string {
  const deg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
  const dirs = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'];
  return dirs[Math.round(deg / 45) % 8];
}

function pickNextVariant(spot: PortalSpot): ActiveVariant {
  const previous = activeVariant.spot === initialSpot ? null : activeVariant;
  const archetype = pickFrom(ARCHETYPES.filter(a => a !== previous?.archetype));
  const boss = pickFrom(DUNGEON_BOSSES.filter(b => b !== previous?.boss));
  return { archetype, boss, mirrorX: Math.random() < 0.5, spot };
}

export function spawnOverworldPortal(announce = true) {
  if (state.inDungeon || visitingMasa) return;
  const next = findPortalSpot(activeVariant.spot === initialSpot ? undefined : activeVariant.spot);
  if (!next) {
    portalRespawnT = 3;
    return;
  }
  destroyOverworldPortal();
  activeVariant = pickNextVariant(next);
  const { spot, boss, archetype } = activeVariant;
  const y = groundY(spot.x, spot.z);
  overworldPortal = buildPortalGateway(scene, spot.x, y, spot.z, spot.ry, 'overworld', boss.portalColors);
  const c = Math.cos(spot.ry), s = Math.sin(spot.ry);
  for (const sx of [-1.8, 1.8]) {
    addCollider({ x: spot.x + sx * c, z: spot.z - sx * s, r: 0.68 }, OVERWORLD_PORTAL_OWNER);
  }
  addLight({ x: spot.x, y: y + 2.6, z: spot.z, color: boss.lightColor, intensity: 7.8, distance: 19, decay: 1.35, owner: OVERWORLD_PORTAL_OWNER });
  portalRemaining = PORTAL_LIFETIME;
  portalRespawnT = 0;

  if (announce && state.playing && !state.dead) {
    const dx = spot.x - player.pos.x, dz = spot.z - player.pos.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const dir = compassDir(dx, dz);
    sfx.taiko(1.1);
    sfx.chime(true);
    const title = boss.hardPortal ? 'PORTAL ROJO · DIFÍCIL' : `NUEVO ${portalName(boss).toUpperCase()}`;
    showMsg(
      `✦ ${title} ✦\n${archetype.name} · ${dir} a ${dist} m\n${PORTAL_LIFETIME} s para entrar · Mapa [N]`,
      4.8, 'portal'
    );
  }
}

// ------------------------------------------------------------ Dungeon 3D Geometry Builder (rebuilt per variant!)
let dungeonGroup: THREE.Group | null = null;
let entrancePortal: PortalVisual | null = null;
let victoryPortal: PortalVisual | null = null;
const dungeonLightSpecs: LightSpec[] = [];
const dungeonColliderSpecs: ColliderSpec[] = [];

function disposeDungeonGeometry() {
  clearDungeonView();
  resetDungeonFire();
  entrancePortal?.dispose();
  victoryPortal?.dispose();
  entrancePortal = victoryPortal = null;
  if (dungeonGroup) {
    scene.remove(dungeonGroup);
    const localMaterials = new Set<THREE.Material>();
    dungeonGroup.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material instanceof THREE.Material && m.material.userData.dungeonOnly) localMaterials.add(m.material);
    });
    for (const mat of localMaterials) mat.dispose();
    dungeonGroup = null;
  }
  dungeonLightSpecs.length = 0;
  dungeonColliderSpecs.length = 0;
}

function buildDungeonGeometry() {
  disposeDungeonGeometry();
  const { archetype, boss, mirrorX } = currentInterior();
  const mx = (v: number) => (mirrorX ? -v : v);

  const g = new THREE.Group();
  g.position.set(OX, 0, OZ);
  g.visible = false;
  scene.add(g);
  dungeonGroup = g;

  const f = dungeonFinishes(archetype.id);
  dungeonElev.style = f.style;
  function arch(x: number, y: number, z: number, w: number, across: boolean) {
    gate(g, f, x, y, z, w, across, dungeonLightSpecs);
  }
  function column(x: number, y: number, z: number, h: number, r: number, dark: boolean) {
    dungeonColumn(g, f, x, y, z, h, r, dark);
    dungeonColliderSpecs.push({ x: OX + x, z: OZ + z, r: r * 1.2 });
  }
  function carpet(x: number, y: number, z: number, w: number, d: number) {
    const mat = inKuroCastle ? DM.kuroCarpet : f.runner;
    const rug = addPropBox(g, w, .04, d, mat, x, y, z, false);
    if (!inKuroCastle) {
      const uv = rug.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * Math.max(1, Math.round(d / (2 * w))));
    }
  }

  // Update dynamic floor elevation bounds for this archetype
  const stairZ0 = archetype.stairGzStart * CELL + CELL / 2;
  const stairZ1 = stairZ0 - 12;
  const bossCenterZ = archetype.bossCenterGz * CELL;
  const daisZ = (archetype.victoryPortalGz + 0.9) * CELL;
  dungeonElev.stairZ0 = stairZ0;
  dungeonElev.stairZ1 = stairZ1;
  dungeonElev.daisZ = daisZ;
  dungeonElev.bossX = mx(archetype.bossGx * CELL);
  victoryPortalLocal = { x: mx(archetype.bossGx * CELL), z: archetype.victoryPortalGz * CELL };

  // Mirror grid rooms if mirrorX
  const rooms: GridRoom[] = archetype.gridRooms.map(r => mirrorX
    ? { ...r, gx0: -r.gx1, gx1: -r.gx0 }
    : r
  );

  // Update exported rects & bounding box for minimap
  activeRects = rooms.map(r => ({
    x0: r.gx0 * CELL - CELL / 2,
    x1: r.gx1 * CELL + CELL / 2,
    z0: r.gz0 * CELL - CELL / 2,
    z1: r.gz1 * CELL + CELL / 2,
    theme: r.theme,
    name: r.name
  }));
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const r of activeRects) {
    if (r.x0 < minX) minX = r.x0; if (r.x1 > maxX) maxX = r.x1;
    if (r.z0 < minZ) minZ = r.z0; if (r.z1 > maxZ) maxZ = r.z1;
  }
  activeBounds = { minX, maxX, minZ, maxZ };

  // 1) Rasterize rooms into cell lookup
  const cellMap = new Map<string, GridRoom>();
  const cKey = (gx: number, gz: number) => `${gx},${gz}`;
  for (const r of rooms) {
    for (let gz = r.gz0; gz <= r.gz1; gz++) {
      for (let gx = r.gx0; gx <= r.gx1; gx++) cellMap.set(cKey(gx, gz), r);
    }
  }

  // 2) Floors
  for (const r of rooms) {
    if (r.name === 'Escalinata del Trono') continue;
    const x0 = r.gx0 * CELL - CELL / 2, x1 = r.gx1 * CELL + CELL / 2;
    const z0 = r.gz0 * CELL - CELL / 2, z1 = r.gz1 * CELL + CELL / 2;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const y = r.theme === 'boss' ? 1.4 : 0;
    const mat = r.theme === 'cave' ? (inKuroCastle ? DM.caveFloor : cavePaving())
      : r.theme === 'boss' ? DM.bossFloor : inKuroCastle ? DM.kuroFloor : f.floor;
    const floor = addPropBox(g, w, .75, d, mat, cx, y - .75, cz, false);
    if (!inKuroCastle && mat.map) {
      // Anchor the tile pattern in metres across room joins, including mirrored rooms.
      const { uv, position } = floor.geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + position.getX(i)) / 8, -(cz + position.getZ(i)) / 8);
    }
  }

  // Stepped Boss Stairway
  const bx = mx(archetype.bossGx * CELL);
  for (let i = 0; i < 6; i++) {
    const h = ((i + 1) / 6) * 1.4;
    const cz = stairZ0 - 1 - i * 2;
    addPropBox(g, 12.2, h + 0.7, 2.05, DM.obsidian, bx, -0.7, cz, false);
    carpet(bx, h, cz, 4.6, 2.05);
  }

  // 3) Auto-generate perimeter walls & exact colliders
  const fragments = stoneFragments(g);
  const WALL_T = 1.45;
  const DIRS: { dx: number; dz: number; lowForCam: boolean }[] = [
    { dx: 0, dz: -1, lowForCam: false },
    { dx: 0, dz: 1, lowForCam: true },
    { dx: -1, dz: 0, lowForCam: false },
    { dx: 1, dz: 0, lowForCam: false }
  ];
  const bays = new Map<string, THREE.Group>();
  for (const [k, room] of cellMap) {
    const [gx, gz] = k.split(',').map(Number);
    const cx = gx * CELL, cz = gz * CELL;
    const y0 = room.theme === 'boss' && room.name !== 'Escalinata del Trono' ? 1.4 : 0;
    for (const dir of DIRS) {
      if (cellMap.has(cKey(gx + dir.dx, gz + dir.dz))) continue;
      const alongZ = dir.dx !== 0;
      const wx = cx + dir.dx * (CELL / 2 + WALL_T / 2 - 0.15);
      const wz = cz + dir.dz * (CELL / 2 + WALL_T / 2 - 0.15);
      const isBridge = room.theme === 'bridge';
      if (!isBridge && room.name !== 'Escalinata del Trono') {
        fragments.line(wx, y0, wz, dir.dx, dir.dz, room.theme === 'cave');
      }
      const h = isBridge ? 0.95 : dir.lowForCam ? 1.25 : room.theme === 'boss' ? 6.0 : room.theme === 'cave' ? 5.2 : 4.5;
      const slot = Math.abs(alongZ ? gz : gx);
      const cliffSeed = gx * 73 + gz * 137 + dir.dx * 11 + dir.dz * 23;
      const key = cKey(Math.floor(gx / 6), Math.floor(gz / 6));
      if (!bays.has(key)) bays.set(key, new THREE.Group());
      const wall = bays.get(key)!;
      const angle = Math.atan2(-dir.dx, -dir.dz);
      if (room.theme === 'cave') {
        const cliff = new THREE.Group();
        cliff.position.set(wx, y0, wz);
        cliff.rotation.y = angle;
        wall.add(cliff);
        grotto(cliff, f, h, cliffSeed);
        if (!dir.lowForCam && slot % 3 === 1) {
          buildCrystalSpire(g, wx - dir.dx * 1.17, y0, wz - dir.dz * 1.17, OX, OZ, dungeonLightSpecs,
            slot % 4 !== 0, .49 + (slot % 5) * .17, slot % 2 === 0);
        }
      } else wallBay(wall, f, wx, y0, wz, angle, isBridge, h, slot % 2 === 0);
      const halfX = alongZ ? WALL_T / 2 : CELL / 2;
      const halfZ = alongZ ? CELL / 2 : WALL_T / 2;
      if (!isBridge) registerWall(wx, y0, wz, halfX + .26, halfZ + .26, h + (room.theme === 'cave' ? 1 : h > 3 ? 3.4 : .3));
      dungeonColliderSpecs.push({ rect: [OX + wx - halfX, OX + wx + halfX, OZ + wz - halfZ, OZ + wz + halfZ] });

      // Mount path-guiding fire torches along tall walls at regular intervals to light every corridor & room
      const kuroOpening = inKuroCastle && Math.abs(cx) <= 20 && cz >= KURO_FIRST_HALL_END;
      const torchSlot = kuroOpening ? alongZ && (gz === -3 || gz === -5 || gz === -9)
        : (Math.abs(gx * 3 + gz * 5) % 4) === 0;
      if (!isBridge && !dir.lowForCam && torchSlot && room.theme !== 'cave') {
        const twx = OX + wx - dir.dx * 0.65, twz = OZ + wz - dir.dz * 0.65;
        const tooClose = dungeonLightSpecs.some(l => Math.hypot(l.x - twx, l.z - twz) < 9.5);
        if (!tooClose) {
          const isArcane = room.theme === 'boss' || gz <= -55 || f.style === 'catacumbas';
          // Bridge the recess between the curved stone and the iron bracket.
          addPropBox(wall, .32, .57, .32, DM.iron, wx - dir.dx * .53, y0 + 1.71, wz - dir.dz * .53);
          buildWallTorch(g, wx, y0, wz, -dir.dx, -dir.dz, OX, OZ, dungeonLightSpecs, isArcane, true);
        }
      }
    }
  }

  for (const bay of bays.values()) g.add(bakeStonework(bay));

  // 4) Entrance / Retreat Portal
  dungeonLightSpecs.push({ x: OX, y: 2.5, z: OZ + ENTRANCE_PORTAL_LOCAL.z, color: boss.lightColor,
    intensity: inKuroCastle ? 3.6 : 6.5, distance: inKuroCastle ? 8 : 16, decay: 1.4 });
  if (inKuroCastle) {
    // Cool fill between the paired sconces. Keep the center of the combat floor free of fixtures.
    dungeonLightSpecs.push({ x: OX, y: 5.2, z: OZ - 22, color: 0xb5c9ee, intensity: 15, distance: 15, decay: 1.3 });
    dungeonLightSpecs.push({ x: OX, y: 6.5, z: OZ - 35, color: 0xa3bcde, intensity: 17, distance: 18, decay: 1.35 });
  }
  if (!inKuroCastle) {
    medallion(g, f, 0, 0, -1, 4.45);
    if (f.style === 'cavernas') arch(0, 0, -12, 10.4, false);
    dungeonLightSpecs.push({ x: OX, y: 5, z: OZ - 5, color: f.light, intensity: 9, distance: 14, decay: 1.25 });
    for (const room of archetype.roomSpecs) {
      if (room.bossRoom) continue;
      dungeonLightSpecs.push({ x: OX + mx(room.lx), y: 6, z: OZ + room.lz, color: f.light, intensity: 13, distance: 20, decay: 1.25 });
    }
  }
  for (const s of [-1, 1]) {
    if (f.style === 'cavernas') {
      buildCrystalSpire(g, s * 6.75, 0, -6, OX, OZ, dungeonLightSpecs, true, 1.75);
      buildCrystalSpire(g, s * 7.4, 0, 4, OX, OZ, dungeonLightSpecs, false, 1.25);
    } else {
      buildBrazier(g, s * 7.2, 0, 4, OX, OZ, dungeonLightSpecs, f.style === 'catacumbas');
      buildBannerStand(g, s * 7.6, 0, -6, -s * .55, false, f.banner);
    }
  }

  // 5) Archetype Set-Dressing Props (automatically mirrored if mirrorX!)
  for (const p of archetype.props) {
    const px = mx(p.x), py = p.y ?? 0, pz = p.z;
    const ry = mirrorX ? -(p.ry ?? 0) : (p.ry ?? 0);
    if (p.kind === 'carpet') {
      carpet(px, py, pz, p.w ?? 4, p.d ?? 16);
    } else if (p.kind === 'arch') arch(px, py, pz, p.w ?? 9.6, !!p.alongZ);
    else if (p.kind === 'brazier') buildBrazier(g, px, py, pz, OX, OZ, dungeonLightSpecs, !!p.violet);
    else if (p.kind === 'banner') buildBannerStand(g, px, py, pz, ry, !!p.violet, f.banner);
    else if (p.kind === 'column') column(px, py, pz, p.h ?? 4.8, p.r ?? 0.85, !!p.obsidian);
    else if (p.kind === 'sarcophagus') buildSarcophagus(g, px, py, pz, ry, OX, OZ, dungeonColliderSpecs);
    else if (p.kind === 'rack') buildWeaponRack(g, px, py, pz, ry);
    else if (p.kind === 'web') buildCobweb(g, px, py, pz, ry, p.scale ?? 2.2);
    else if (p.kind === 'crystal') buildCrystalSpire(g, px, py, pz, OX, OZ, dungeonLightSpecs, !!p.cyan, p.scale ?? 1.3, p.withLight ?? true);
    else if (p.kind === 'pool') buildGlowingPool(g, px, py, pz, p.w ?? 4.8, p.d ?? 3.8);
    else if (p.kind === 'ritualRing' && !inKuroCastle) medallion(g, f, px, py, pz, 6.15);
    else if (p.kind === 'ritualRing') {
      const m = tagMat(new THREE.MeshBasicMaterial({ color: boss.lightColor, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx);
      m.userData.dungeonOnly = true;
      const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.0, 40), m);
      ring.rotation.x = -Math.PI / 2; ring.position.set(px, 0.05, pz); g.add(ring);
    } else if (p.kind === 'chasm') {
      addPropBox(g, p.w ?? 90, 1, p.d ?? 34, DM.chasm, px, -14, pz, false);
      for (const sx of [-13, 13]) {
        buildCrystalSpire(g, px + sx, -12, pz - 6, OX, OZ, dungeonLightSpecs, sx > 0, 2.8, false);
        buildCrystalSpire(g, px - sx, -12, pz + 6, OX, OZ, dungeonLightSpecs, sx < 0, 2.6, false);
      }
    }
  }

  // 6) Boss Sanctum Architecture (tinted to the current boss!)
  const by = 1.4;
  arch(bx, 0.5, stairZ0 - 4, 11.2, false);
  carpet(bx, by, bossCenterZ + (inKuroCastle ? 5 : 4), 4.8, inKuroCastle ? 34 : 32);
  if (!inKuroCastle) medallion(g, f, bx, by, bossCenterZ, 7.6);
  for (const [dx, dz] of [[-16, 12], [16, 12], [-19, 0], [19, 0], [-16, -12], [16, -12]] as [number, number][]) {
    column(bx + dx, by, bossCenterZ + dz, 6.4, 1.1, true);
    buildBrazier(g, bx + dx + (dx < 0 ? 1.8 : -1.8), by, bossCenterZ + dz, OX, OZ, dungeonLightSpecs, !inKuroCastle);
  }
  if (inKuroCastle) {
    // Imperial war banners and weapon racks flanking Señor Kuro's crimson throne room
    for (const [dx, dz, ry] of [
      [-23, 14, Math.PI / 2], [23, 14, -Math.PI / 2],
      [-23, -14, Math.PI / 2], [23, -14, -Math.PI / 2]
    ] as [number, number, number][]) {
      buildBannerStand(g, bx + dx, by, bossCenterZ + dz, ry, false, f.banner);
      buildBrazier(g, bx + dx + (dx < 0 ? 2.2 : -2.2), by, bossCenterZ + dz, OX, OZ, dungeonLightSpecs, false);
    }
  } else {
    buildCrystalSpire(g, bx - 22, by, bossCenterZ + 16, OX, OZ, dungeonLightSpecs, false, 1.7);
    buildCrystalSpire(g, bx + 22, by, bossCenterZ + 16, OX, OZ, dungeonLightSpecs, false, 1.7);
    buildCrystalSpire(g, bx - 22, by, bossCenterZ - 16, OX, OZ, dungeonLightSpecs, true, 1.9);
    buildCrystalSpire(g, bx + 22, by, bossCenterZ - 16, OX, OZ, dungeonLightSpecs, true, 1.9);
  }

  const sigilMat = tagMat(new THREE.MeshBasicMaterial({
    color: boss.lightColor, transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending
  }), CLS.fx);
  sigilMat.userData.dungeonOnly = true;
  const rings = !inKuroCastle ? [[7.6, 7.79]] : [[7.6, 8.1], [4.6, 4.95], [2.2, 2.45]];
  for (const [r0, r1] of rings) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), sigilMat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(bx, by + 0.05, bossCenterZ); g.add(ring);
  }

  // Stepped Obsidian Throne Dais
  const daisCenterZ = victoryPortalLocal.z - 1.5;
  addPropBox(g, 19, 0.5, 10, DM.obsidian, bx, by, daisCenterZ, false);
  addPropBox(g, 19.4, .08, 10.4, DM.gold, bx, by + .36, daisCenterZ, false);
  {
    addPropBox(g, 19.1, .065, 10.1, f.floor, bx, by + .44, daisCenterZ, false);
    carpet(bx, by + .51, daisCenterZ, 4.8, 10);
    const crest = new THREE.Mesh(new THREE.CircleGeometry(1.7, 48), f.crest);
    crest.position.set(bx, by + 3.06, daisCenterZ - 2.97); g.add(crest);
  }
  addPropBox(g, 4.2, 4.6, 1.2, DM.obsidian, bx, by + 0.5, daisCenterZ - 3.6, true);
  addPropBox(g, 5.0, 0.42, 1.4, DM.gold, bx, by + 5.1, daisCenterZ - 3.6, false);
  buildBannerStand(g, bx - 7.2, by + 0.5, daisCenterZ - 2.5, 0, true, f.banner);
  buildBannerStand(g, bx + 7.2, by + 0.5, daisCenterZ - 2.5, 0, true, f.banner);

  shadowTree(g);
  excludeLightPlanes(g);
  fragments.finish();
  floatingDust(g, dungeonLightSpecs, archetype.id);
  entrancePortal = buildPortalGateway(g, ENTRANCE_PORTAL_LOCAL.x, 0, ENTRANCE_PORTAL_LOCAL.z, Math.PI, 'retreat', boss.portalColors);
  registerPassage(entrancePortal.group, 5, 0, 6.5);
  // The victory portal stays hidden until the boss falls.
  victoryPortal = buildPortalGateway(g, victoryPortalLocal.x, by + 0.5, victoryPortalLocal.z, 0, 'victory', PORTAL_PALETTES.victory);
  victoryPortal.group.visible = false;
}

// ------------------------------------------------------------ Dungeon Run State & Encounters
interface DungeonRun {
  camps: Camp[];
  chests: Chest[];
  bossDefeated: boolean;
  returnPortalOpen: boolean;
  clearedRuns: number;
  returnPos: THREE.Vector3;
}

const run: DungeonRun = {
  camps: [],
  chests: [],
  bossDefeated: false,
  returnPortalOpen: false,
  clearedRuns: 0,
  returnPos: new THREE.Vector3(22 - 3.6, 0, -8 + 2.6)
};

let visitingMasa: typeof enemies | undefined;

function clearDungeonEntities() {
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].camp.dungeonRoom) {
      despawn(enemies[i]);
      enemies.splice(i, 1);
    }
  }
  if (visitingMasa) {
    for (const enemy of visitingMasa) despawn(enemy);
    visitingMasa = undefined;
  } else clearEnemyHazards();
  clearDungeonLoot();
  for (const c of run.chests) removeChest(c);
  run.chests.length = 0;
  run.camps.length = 0;
  removeColliders(DUNGEON_OWNER);
  removeLights(DUNGEON_OWNER);
}

// ------------------------------------------------------------ Dynamic Large Variable Enemy Horde Generator
const SWARM_POOLS: Record<'castle' | 'cave' | 'crypt' | 'chaos', EnemyKind[]> = {
  castle: ['oni', 'ashigaru', 'escudero', 'arquero', 'duelista', 'guadanero', 'bruto', 'tambor'],
  cave: ['golemBrasa', 'arana', 'arana', 'escorpion', 'escorpion', 'acechador', 'sombra', 'hechicero', 'bruto'],
  crypt: ['golemAnima', 'espectro', 'espectro', 'hechicero', 'piromante', 'guadanero', 'sombra', 'coloso', 'tambor'],
  chaos: ['golemBrasa', 'golemAnima', 'oni', 'escudero', 'duelista', 'arana', 'escorpion', 'espectro', 'piromante', 'hechicero', 'bruto', 'sombra', 'acechador', 'coloso', 'tambor']
};
function pickFrom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rollDungeonSubBosses(archetype: DungeonArchetype, boss: BossPreset) {
  const rooms = archetype.roomSpecs.filter(sp => sp.lz < -40 && !sp.bossRoom && !sp.bossKind && !sp.eliteKind);
  // under Shiden's throne his wandering self does not stand guard in a side room
  const kinds = HUNTERS.map(([kind]) => kind).filter(kind => !(boss.kind === 'shidenCarmesi' && kind === 'shidenNeon'));
  const subBosses = new Map<string, EnemyKind>();
  // Draw without replacement so each encounter has its own room and opponent.
  while (subBosses.size < 2 && rooms.length && kinds.length) {
    const [room] = rooms.splice(Math.floor(Math.random() * rooms.length), 1);
    const [kind] = kinds.splice(Math.floor(Math.random() * kinds.length), 1);
    subBosses.set(room.id, kind);
  }
  return subBosses;
}

/** Builds a variable enemy squad tailored to each room's depth and theme. */
function rollDungeonSquad(sp: DungeonArchetype['roomSpecs'][number], boss: BossPreset, subBoss?: EnemyKind, horde = false): { kinds: EnemyKind[]; elite?: EnemyKind } {
  const extraFoes = boss.hardPortal ? RED_PORTAL_COMBAT.reinforcements : 0;
  if (sp.bossRoom) {
    if (boss.kind === 'mordrath' || boss.kind === 'shidenCarmesi') return { kinds: [boss.kind, ...boss.escort] };
    const extraPool: EnemyKind[] = ['espectro', 'duelista', 'piromante', 'hechicero', 'sombra', 'escudero', 'guadanero'];
    const count = 2 + Number(Math.random() < 0.65) + extraFoes;
    const extras = Array.from({ length: count }, () => pickFrom(extraPool));
    return { kinds: [boss.kind, ...boss.escort, ...extras] };
  }

  // Wing bosses keep their own brood, including red portal reinforcements.
  if (sp.bossKind && (sp.kinds[0] === 'escorpion' || sp.kinds[0] === 'arana')) {
    return { kinds: [sp.bossKind, ...sp.kinds, ...Array<EnemyKind>(extraFoes).fill(sp.kinds[0])] };
  }

  const depth = Math.min(1, Math.abs(sp.lz) / 340);
  const targetCount = Math.round(7 + depth * 4 + Math.random() * 2) + extraFoes;
  // Only rooms led by a brood get its exclusive waves. Mixed caves and
  // rooms reserved for a sub-boss keep their normal garrison.
  const lead = sp.kinds[0];
  if (horde && !subBoss && !sp.eliteKind && (lead === 'arana' || lead === 'escorpion')) {
    return { kinds: Array<EnemyKind>(targetCount).fill(lead) };
  }

  const hasBeasts = sp.kinds.some(k => k === 'arana' || k === 'escorpion');
  const hasUndead = sp.kinds.some(k => k === 'espectro' || k === 'coloso' || k === 'piromante');
  const poolKey: keyof typeof SWARM_POOLS =
    Math.random() < 0.28 ? 'chaos'
      : hasBeasts ? (Math.random() < 0.76 ? 'cave' : 'chaos')
      : hasUndead ? (Math.random() < 0.76 ? 'crypt' : 'chaos')
      : (Math.random() < 0.72 ? 'castle' : 'crypt');
  const pool = SWARM_POOLS[poolKey];

  const out: EnemyKind[] = [];
  if (sp.bossKind) out.push(sp.bossKind);

  let elite: EnemyKind | undefined;
  if (!sp.bossKind) {
    if (subBoss) {
      elite = subBoss;
    } else if (sp.eliteKind) {
      elite = Math.random() < 0.55 ? pickFrom(ELITES) : sp.eliteKind;
    } else if (depth > 0.3 && Math.random() < 0.45) {
      elite = pickFrom(ELITES);
    }
    if (elite) out.push(elite);
    if (elite === 'shidenNeon') out.push(...shadowGuard(6));
    if (elite === 'dargoth') out.push('golemBrasa');
    if (elite === 'ossyra') out.push('golemAnima');
  }

  const baseSeeds = sp.kinds.filter(k => k !== sp.bossKind && !isElite(k));
  for (let i = 0; i < Math.min(3, baseSeeds.length); i++) {
    out.push(pickFrom(baseSeeds));
  }
  while (out.length < targetCount) {
    out.push(pickFrom(pool));
  }
  if (sp.chest?.kind === 'guarida') out.push(...lairPack(out, Math.random()));
  return { kinds: out, elite };
}

function populateDungeonRun() {
  clearDungeonEntities();
  for (const col of dungeonColliderSpecs) addCollider(col, DUNGEON_OWNER);
  for (const l of dungeonLightSpecs) addLight({ ...l, owner: DUNGEON_OWNER });

  run.bossDefeated = false;
  run.returnPortalOpen = false;
  if (victoryPortal) victoryPortal.group.visible = false;

  const { archetype, boss, mirrorX } = currentInterior();
  const mx = (v: number) => (mirrorX ? -v : v);
  const threat = { rank: foeRank() };
  const combatScale = boss.hardPortal ? RED_PORTAL_COMBAT : undefined;
  const subBosses = rollDungeonSubBosses(archetype, boss);
  const hordes = inKuroCastle ? undefined : hordeRooms(archetype.roomSpecs, subBosses);

  // Portal runs reward both roaming sub-bosses, one secret and the final boss.
  const secrets = inKuroCastle ? archetype.secretChests : [pickFrom(archetype.secretChests)];
  for (const sc of secrets) {
    const c = makeChest(OX + mx(sc.lx), OZ + sc.lz, mirrorX ? -sc.ry : sc.ry, 'oculto', sc.tier, false, DUNGEON_OWNER);
    c.dungeon = true;
    run.chests.push(c);
  }

  for (const sp of archetype.roomSpecs) {
    const tier = sp.bossRoom ? (inKuroCastle ? 0.85 : 0.76) : sp.bossKind ? 0.68 : 0.44 + Math.min(0.28, Math.abs(sp.lz) / 1000);
    const count = sp.bossRoom && (boss.kind === 'mordrath' || boss.kind === 'shidenCarmesi') ? 3 : hordes?.get(sp.id);
    const rolled = rollDungeonSquad(sp, boss, subBosses.get(sp.id), !!count);
    const dungeonHorde = count ? planDungeonHorde(sp, rolled.kinds, count, !!boss.hardPortal) : undefined;
    // Count reserves immediately so kills and room rewards use one roster.
    const kinds = dungeonHorde ? dungeonHorde.waves.flat() : rolled.kinds;
    let chest: Chest | undefined;
    if (sp.chest && (inKuroCastle || sp.bossRoom || subBosses.has(sp.id))) {
      chest = makeChest(OX + mx(sp.chest.lx), OZ + sp.chest.lz, mirrorX ? -sp.chest.ry : sp.chest.ry, sp.chest.kind, tier, sp.chest.sealed, DUNGEON_OWNER);
      chest.dungeon = true;
      run.chests.push(chest);
    }
    const camp: Camp = {
      x: OX + mx(sp.lx),
      z: OZ + sp.lz,
      r: sp.r,
      leash: sp.r + 16,
      size: kinds.length,
      boss: sp.bossRoom ? boss.kind : sp.bossKind,
      elite: rolled.elite,
      tier,
      threat,
      combatScale,
      kinds,
      roster: kinds.slice(),
      active: false,
      clearedAt: -1,
      name: sp.name,
      chest,
      dungeonRoom: sp.id,
      dungeonHorde,
      finalBoss: !!sp.bossRoom
    };
    run.camps.push(camp);
  }

  // Random corridor & bridge ambush squads so hallways are packed with unpredictable foes!
  const corridors = activeRects.filter(r =>
    r.theme === 'bridge' || r.name.includes('Pasillo') || r.name.includes('Corredor') || r.name.includes('Túnel') || r.name.includes('Galería')
  );
  for (const cor of corridors) {
    if (Math.random() > (inKuroCastle ? .6 : .8)) continue;
    const cx = (cor.x0 + cor.x1) / 2, cz = (cor.z0 + cor.z1) / 2;
    if (Math.abs(cz) < 18) continue;
    if (run.camps.some(c => Math.hypot(c.x - (OX + cx), c.z - (OZ + cz)) < 22)) continue;
    const pool = cor.theme === 'cave' ? SWARM_POOLS.cave : SWARM_POOLS.chaos;
    const n = (inKuroCastle ? 4 : 5) + Math.floor(Math.random() * 4) + (combatScale?.reinforcements ?? 0);
    const kinds: EnemyKind[] = Array.from({ length: n }, () => pickFrom(pool));
    run.camps.push({
      x: OX + cx,
      z: OZ + cz,
      r: 9,
      leash: 20,
      size: kinds.length,
      tier: 0.46 + Math.min(0.25, Math.abs(cz) / 1000),
      threat,
      combatScale,
      kinds,
      roster: kinds.slice(),
      active: false,
      clearedAt: -1,
      name: cor.name,
      dungeonRoom: `ambush_${cor.name}`
    });
  }
}

function spawnDungeonRoom(camp: Camp) {
  camp.active = true;
  const placed: { x: number; z: number }[] = [];
  const first = camp.dungeonHorde?.waves[0] ?? camp.roster;
  for (const [idx, kind] of first.entries()) {
    const p = spreadSpawn(placed, attempt => {
      const angle = (idx / first.length) * Math.PI * 2 + rnd(-0.25, 0.25) + attempt * 2.4;
      const dist = kind === camp.boss ? 0 : rnd(2.8, Math.min(10.5, camp.r * 0.72));
      const point = { x: camp.x + Math.cos(angle) * dist, z: camp.z + Math.sin(angle) * dist };
      pullOntoDungeonFloor(point, camp);
      collide(point, 0.75);
      return point;
    });
    spawnEnemy(camp, kind, p.x, p.z);
  }
}

function updateDungeonHordes(dt: number) {
  for (const camp of run.camps) {
    const h = camp.dungeonHorde;
    if (!camp.active || !h?.reserves) continue;
    const nearby = Math.hypot(player.pos.x-camp.x, player.pos.z-camp.z) <= (camp.finalBoss ? camp.r : camp.leash+4);
    const step = advanceDungeonHorde(h, camp.roster.length, nearby, dt);
    if (!step) continue;
    const next = h.waves[h.released];
    const arrivingBoss = camp.finalBoss && next[0] === camp.boss;
    const title = `OLEADA ${h.released+1}/${h.waves.length}`;
    if (step === 'warning') {
      sfx.taiko(.92);
      if (arrivingBoss) {
        const warning = next[0] === 'shidenCarmesi' ? 'La guardia carmesí\n¡Shiden entra en batalla!' : 'La fragua se abre\n¡Mórdrath y su guardia se acercan!';
        showMsg(`${title} · ${warning}`, BREATHER);
        continue;
      }
      showMsg(`${title} · ¡Llegan ${next.length} refuerzos!\n${camp.roster.length === h.reserves
        ? '¡Oleada despejada!' : 'Acaba con los que quedan para recuperar vida'}`, BREATHER);
      continue;
    }
    const occupied = enemies.filter(e => e.hp > 0 && Math.hypot(e.g.position.x-camp.x,e.g.position.z-camp.z) < camp.r+2)
      .map(e => e.g.position);
    const angle = Math.atan2(player.pos.z-camp.z,player.pos.x-camp.x) + (h.released === 1 ? Math.PI/2 : .35);
    const spots = reinforcementSpots(camp, player.pos, occupied, next.length, angle,
      (x,z,margin) => onDungeonFloor(x,z,margin+.35) && isFree(x,z,margin), !!arrivingBoss);
    if (!spots) { h.countdown = .25; continue; }

    const heal = camp.roster.length === h.reserves ? Math.min(15, player.maxHp-player.hp) : 0;
    player.hp += heal;
    const wave = releaseDungeonWave(h);
    const color = camp.boss === 'shidenCarmesi' ? 0xff0738 : currentInterior().boss.lightColor;
    for (const [i,kind] of wave.entries()) {
      const {x,z} = spots[i];
      spawnEnemy(camp, kind, x, z);
      const e = enemies[enemies.length-1];
      e.g.rotation.y = Math.atan2(player.pos.x-x,player.pos.z-z);
      e.state = 'chase';
      e.t = .7 + .08*i;
      e.cd = Math.max(e.cd, e.t);
      burst(new THREE.Vector3(x,dungeonFloorY(x,z)+.55,z),color,16,2.6,.12);
      if (arrivingBoss && i === 0) {
        sfx.foe(kind, 'alert', panOf(x,z), true);
        impactRing(e.g.position, color, 5);
      }
    }
    const priority = arrivingBoss ? KINDS[next[0]].name : wave.includes('heraldo') ? '¡Derriba al heraldo!' : wave.includes('tambor')
      ? '¡Silencia al tambor!' : '¡Atacan por los flancos!';
    sfx.waveStart(!h.reserves);
    showMsg(`${title}${heal ? ` · +${Math.round(heal)} vida` : ''}\n${priority}`, 1.8);
  }
}

export function onDungeonCampCleared(camp: Camp): boolean {
  if (!camp.dungeonRoom) return false;
  if (camp.chest) unseal(camp.chest);

  if (camp.dungeonRoom === 'trono' && !run.bossDefeated) {
    const { archetype, boss } = currentInterior();
    run.bossDefeated = true;
    run.returnPortalOpen = true;
    run.clearedRuns++;
    if (inKuroCastle) kuroConquered = true;
    if (victoryPortal) {
      victoryPortal.group.visible = true;
      const vx = OX + victoryPortalLocal.x;
      const vy = dungeonFloorY(vx, OZ + victoryPortalLocal.z);
      const vz = OZ + victoryPortalLocal.z;
      addLight({ x: vx, y: vy + 2.8, z: vz, color: 0x52ffb4, intensity: 8.8, distance: 24, decay: 1.3, owner: DUNGEON_OWNER });
      impactRing(new THREE.Vector3(vx, vy + 0.12, vz), 0x52ffb4, 6.5);
      burst(new THREE.Vector3(vx, vy + 1.8, vz), 0x52ffb4, 130, 7.8, 0.16);
      burst(new THREE.Vector3(vx, vy + 2.0, vz), 0xffd27a, 95, 6.8, 0.14);
    }
    const bonus = inKuroCastle ? 5000 : 2800;
    const jadeGain = inKuroCastle ? 5 : 3;
    addPoints(bonus, inKuroCastle ? 'castillo kuro conquistado' : `${archetype.name.toLowerCase()} completada`);
    state.jade += jadeGain;
    saveVault();
    player.hp = player.maxHp;
    sfx.taiko(1.35);
    sfx.chime(true);
    skyFlash(0.65);
    showMsg(
      inKuroCastle
        ? `✦ ¡ ${KINDS[boss.kind].name.toUpperCase()} DERROTADO ! ✦\n+${bonus} puntos · +${jadeGain} sellos de jade · vida al máximo\n¡Has conquistado el Castillo Kuro! Abre el cofre real y cruza el PORTAL DE REGRESO`
        : `✦ ¡ ${KINDS[boss.kind].name.toUpperCase()} ABATIDO ! ✦\n+${bonus} puntos · +${jadeGain} sellos de jade · vida al máximo\nAbre el cofre del jefe y cruza el PORTAL DE REGRESO`,
      5.2, 'portal'
    );
    return true;
  }

  const cleared = run.camps.filter(c => c.roster.length === 0).length;
  if (camp.dungeonHorde) {
    sfx.chime(true);
    showMsg(`— ¡HORDA DERROTADA! —\n${camp.size} enemigos · ${camp.dungeonHorde.waves.length} oleadas · Salas ${cleared}/${run.camps.length}`, 2.4);
    return true;
  }
  const bossCleared = camp.boss ? `\n✦ Jefe de ala derrotado: ${KINDS[camp.boss].name}${camp.chest ? ' · Cofre de jefe abierto' : ''}` : '';
  showMsg(
    `— ${camp.name?.toUpperCase() ?? 'SALA'} DESPEJADA —${bossCleared}\nSalas ${cleared}/${run.camps.length}`,
    camp.boss ? 3.4 : 2.6
  );
  return true;
}

// ------------------------------------------------------------ enter / exit transitions
function leaveOverworld() {
  for (const enemy of enemies) {
    enemy.camp.active = false;
    despawn(enemy);
  }
  enemies.length = 0;
  clearEnemyHazards();
}

// Keep the same rooms, chests and live enemies while the player visits the shop.
// Removing them from the simulation prevents off-screen combat and camp resets.
export function pauseDungeonForShop() {
  if (!state.inDungeon) return;
  visitingMasa = enemies.splice(0);
  for (const enemy of visitingMasa) scene.remove(enemy.g);
  clearEnemyHazards();
  if (dungeonGroup) dungeonGroup.visible = false;
  nearPortal = null;
  state.inDungeon = state.inKuroCastle = false;
}

export function resumeDungeonFromShop() {
  if (!visitingMasa) return false;
  leaveOverworld();
  state.inDungeon = true;
  state.inKuroCastle = inKuroCastle;
  if (dungeonGroup) dungeonGroup.visible = true;
  enemies.push(...visitingMasa);
  for (const enemy of visitingMasa) scene.add(enemy.g);
  visitingMasa = undefined;
  nearPortal = null;
  return true;
}

export function abandonShopDungeon() {
  if (!visitingMasa) return;
  clearDungeonEntities();
  disposeDungeonGeometry();
  if (!inKuroCastle) portalRespawnT = rnd(55, 95);
  inKuroCastle = false;
}

function startInteriorSession(isKuro: boolean) {
  if (state.inDungeon || !state.playing || state.dead || state.menu) return;
  if (!isKuro) {
    if (!overworldPortal) return;
    destroyOverworldPortal();
  }
  abandonShopDungeon();
  nearPortal = null;
  inKuroCastle = isKuro;
  state.inKuroCastle = isKuro;
  buildDungeonGeometry();

  const { archetype, boss } = currentInterior();
  if (isKuro) {
    const gate = kuroKeepDoorPos();
    run.returnPos.set(gate.returnX, groundY(gate.returnX, gate.returnZ), gate.returnZ);
  } else {
    const { spot } = activeVariant;
    const x = spot.x + Math.sin(spot.ry) * 3, z = spot.z + Math.cos(spot.ry) * 3;
    run.returnPos.set(x, groundY(x, z), z);
  }

  leaveOverworld();
  state.inDungeon = true;
  state.indoors = false;
  if (dungeonGroup) dungeonGroup.visible = true;
  populateDungeonRun();

  player.attackT = -1;
  player.dashT = 0;
  player.snareT = 0;
  player.stunT = 0;
  player.jumpY = 0;
  player.vy = 0;
  player.airDashUsed = false;
  player.invuln = Math.max(player.invuln, 1.2);
  player.pos.set(OX, 0, OZ + (isKuro ? 3 : -1));
  // The crypt passage runs sideways, and can open to either side of the atrium.
  state.yaw = archetype.id === 'catacumbas' ? (activeVariant.mirrorX ? 1 : -1) * Math.PI / 2 : 0;
  player.face = state.yaw + Math.PI;
  sam.root.position.copy(player.pos);
  sam.root.rotation.y = player.face;
  snapCamera();

  impactRing(player.pos, boss.lightColor, 4.4);
  burst(new THREE.Vector3(player.pos.x, player.pos.y + 1.3, player.pos.z), boss.lightColor, 70, 6.5, 0.14);
  skyFlash(0.32);
  sfx.dash();
  sfx.taiko(1.15);
  showMsg(
    isKuro
      ? `✦ INTERIOR DEL CASTILLO KURO ✦\nExplora las alas del torreón, vence a sus 4 jefes y desafía al Señor Kuro`
      : `✦ ${archetype.name.toUpperCase()}${boss.hardPortal ? ' · DIFÍCIL' : ''} ✦\nJefe final · ${KINDS[boss.kind].name}`,
    4.5, 'portal'
  );
}

export function enterDungeon() {
  startInteriorSession(false);
}

export function enterKuroCastle() {
  startInteriorSession(true);
}

export function exitDungeon(silent = false, targetPos?: THREE.Vector3) {
  if (!state.inDungeon) return;
  const wasKuro = inKuroCastle;
  const completed = run.bossDefeated;
  const completedName = currentInterior().archetype.name;
  const portalSpot = activeVariant.spot;

  clearDungeonEntities();
  state.inDungeon = false;
  inKuroCastle = false;
  state.inKuroCastle = false;
  state.indoors = false;
  nearPortal = null;
  disposeDungeonGeometry();

  const dest = targetPos ?? run.returnPos;
  const y = groundY(dest.x, dest.z);
  player.attackT = -1;
  player.dashT = 0;
  player.snareT = 0;
  player.stunT = 0;
  player.jumpY = 0;
  player.vy = 0;
  player.airDashUsed = false;
  player.invuln = Math.max(player.invuln, 1.2);
  player.pos.set(dest.x, y, dest.z);
  player.face = wasKuro ? 0 : Math.PI;
  state.yaw = 0;
  sam.root.position.copy(player.pos);
  sam.root.rotation.y = player.face;
  snapCamera();

  // The gateway was consumed on entry. Only start the next wait once back outside.
  if (completed && !wasKuro) {
    const py = groundY(portalSpot.x, portalSpot.z);
    burst(new THREE.Vector3(portalSpot.x, py + 2.0, portalSpot.z), activeVariant.boss.lightColor, 100, 7.2, 0.16);
    impactRing(new THREE.Vector3(portalSpot.x, py + 0.15, portalSpot.z), 0x52ffb4, 5.5);
  }
  if (!wasKuro) portalRespawnT = rnd(55, 95);

  if (!silent) {
    const col = completed ? 0x52ffb4 : wasKuro ? KURO_CASTLE_BOSS.lightColor : activeVariant.boss.lightColor;
    impactRing(player.pos, col, 4.6);
    burst(new THREE.Vector3(player.pos.x, player.pos.y + 1.3, player.pos.z), col, 75, 6.8, 0.15);
    skyFlash(0.28);
    sfx.dash();
    sfx.chime(completed);
    showMsg(
      wasKuro
        ? (completed
          ? `✦ ¡ CASTILLO KURO CONQUISTADO ! ✦\nEl Señor Kuro ha caído y el torreón es tuyo`
          : `✦ PATIO DEL CASTILLO KURO ✦\nHas salido del interior del torreón`)
        : (completed
          ? `✦ PORTAL SELLADO ✦\nHas conquistado ${completedName}\nUn nuevo portal aparecerá en otro lugar del mundo`
          : `✦ HAS SALIDO DE LA MAZMORRA ✦\nEl portal se cerró · Cerca de ${portalSpot.label}`),
      3.8, 'portal'
    );
  }
}

export function resetDungeon() {
  if (state.inDungeon || visitingMasa) {
    clearDungeonEntities();
    state.inDungeon = false;
  }
  inKuroCastle = false;
  state.inKuroCastle = false;
  kuroConquered = false;
  disposeDungeonGeometry();
  run.bossDefeated = false;
  run.returnPortalOpen = false;
  run.clearedRuns = 0;
  nearPortal = null;
  destroyOverworldPortal();
  portalRespawnT = rnd(8, 16);
}

// ------------------------------------------------------------ per-frame update & interaction
let nearPortal: 'enter' | 'enterKuro' | 'retreat' | 'victory' | null = null;
let roomScanT = 0;

export function updateDungeon(dt: number, elapsed = dt) {
  if (overworldPortal) {
    portalRemaining -= elapsed;
    if (portalRemaining <= 1e-8) {
      destroyOverworldPortal();
      portalRespawnT = rnd(30, 60);
    } else overworldPortal.update(state.time);
  } else if (!state.inDungeon && !visitingMasa && (portalRespawnT -= elapsed) <= 0) {
    spawnOverworldPortal();
  }
  if (state.inDungeon) {
    entrancePortal?.update(state.time);
    if (victoryPortal?.group.visible) victoryPortal.update(state.time);
    updateDungeonFire(state.time);
    if (!state.dead && !state.menu && !inKuroCastle) updateDungeonHordes(dt);
  }

  nearPortal = null;
  if (!state.inDungeon) {
    if (nearRelic()) return;
    // Always check Castle Kuro Keep Doors in the overworld
    const gate = kuroKeepDoorPos();
    const dKuro = Math.hypot(player.pos.x - gate.x, player.pos.z - gate.z);
    if (dKuro < 4.6 && !state.dead) {
      nearPortal = 'enterKuro';
      state.prompt = kuroConquered
        ? '[ E ] Volver a entrar al interior del Castillo Kuro'
        : '[ E ] Entrar al interior del Castillo Kuro · 4 jefes';
    }
    if (overworldPortal && !nearPortal) {
      const { spot, archetype, boss } = activeVariant;
      const d = Math.hypot(player.pos.x - spot.x, player.pos.z - spot.z);
      if (d < 3.6 && !state.dead) {
        nearPortal = 'enter';
        state.prompt = `[ E ] ${portalName(boss)} · ${archetype.name}${boss.hardPortal ? ' · Difícil' : ''} · ${Math.ceil(portalRemaining)} s`;
      }
    }
    return;
  }

  if ((roomScanT -= dt) <= 0) {
    roomScanT = 0.2;
    for (const camp of run.camps) {
      if (camp.active || camp.roster.length === 0) continue;
      const d = Math.hypot(player.pos.x - camp.x, player.pos.z - camp.z);
      if (d < camp.r + 18) {
        spawnDungeonRoom(camp);
        if (camp.boss === 'shidenCarmesi') {
          sfx.waveStart(false);
          showMsg('GUARDIA CARMESÍ · OLEADA 1/3\n¡Rompe las filas de Shiden!', 3.6);
        } else if (camp.boss === 'mordrath') {
          sfx.waveStart(false);
          showMsg('FRAGUA ABISAL · OLEADA 1/3\n¡Rompe las filas de gólems de Brasa y Ánima!', 3.6);
        } else if (camp.dungeonRoom === 'trono') {
          sfx.foe(currentInterior().boss.kind, 'alert', panOf(camp.x, camp.z), true);
          sfx.taiko(1.3);
          const bossName = KINDS[currentInterior().boss.kind].name.toUpperCase();
          showMsg(
            inKuroCastle
              ? `— ${bossName} —\n¡El Shōgun del Castillo Kuro desenvaina su Ōdachi!`
              : `— ${bossName} —\n¡El señor de la mazmorra te desafía!`,
            3.6
          );
        } else if (camp.boss) {
          sfx.foe(camp.boss, 'alert', panOf(camp.x, camp.z), true);
          sfx.taiko(1.15);
          showMsg(`— ${KINDS[camp.boss].name.toUpperCase()} —\n¡Guardián de ${camp.name ?? 'esta ala'}!`, 3.0);
        }
      }
    }
  }

  // One press must never abandon a weapon beside the return portal.
  if (nearRelic()) return;
  const dRetreat = Math.hypot(player.pos.x - (OX + ENTRANCE_PORTAL_LOCAL.x), player.pos.z - (OZ + ENTRANCE_PORTAL_LOCAL.z));
  if (dRetreat < 3.4 && !state.dead) {
    nearPortal = 'retreat';
    state.prompt = inKuroCastle
      ? '[ E ] Salir al patio del Castillo Kuro'
      : '[ E ] Salir de la mazmorra · Volver al mundo principal';
  }
  if (run.returnPortalOpen) {
    const dWin = Math.hypot(player.pos.x - (OX + victoryPortalLocal.x), player.pos.z - (OZ + victoryPortalLocal.z));
    if (dWin < 3.8 && !state.dead) {
      nearPortal = 'victory';
      state.prompt = inKuroCastle
        ? '[ E ] Salir victorioso del Castillo Kuro'
        : '[ E ] Cruzar el Portal de Regreso y sellar la mazmorra';
    }
  }
}

export function tryUseDungeonPortal(): boolean {
  if (!state.playing || state.dead || state.menu || !nearPortal) return false;
  if (nearPortal === 'enter') {
    enterDungeon();
    return true;
  }
  if (nearPortal === 'enterKuro') {
    enterKuroCastle();
    return true;
  }
  if (nearPortal === 'retreat' || nearPortal === 'victory') {
    exitDungeon(false);
    return true;
  }
  return false;
}

// ------------------------------------------------------------ HUD & Minimap queries
export function dungeonStatus() {
  if (!state.inDungeon) return null;
  const { archetype, boss } = currentInterior();
  const totalRooms = run.camps.length;
  const clearedRooms = run.camps.filter(c => c.roster.length === 0).length;
  const totalChests = run.chests.length;
  const openedChests = run.chests.filter(c => c.state === 'open').length;
  const remainingFoes = run.camps.reduce((sum, c) => sum + c.roster.length, 0);
  const bossCamps = run.camps.filter(c => !!c.boss);
  const bossesDefeated = bossCamps.filter(c => c.roster.length === 0).length;
  return {
    isKuro: inKuroCastle,
    name: archetype.name,
    hard: !!boss.hardPortal,
    bossName: KINDS[boss.kind].name,
    zone: dungeonZoneName(),
    clearedRooms,
    totalRooms,
    openedChests,
    totalChests,
    remainingFoes,
    bossesDefeated,
    totalBosses: bossCamps.length,
    bossDefeated: run.bossDefeated,
    returnPortalOpen: run.returnPortalOpen
  };
}

export function dungeonHud(): string {
  const s = dungeonStatus();
  if (!s) return '';
  const bar = '#'.repeat(s.clearedRooms) + '-'.repeat(Math.max(0, s.totalRooms - s.clearedRooms));
  const title = s.isKuro ? 'CASTILLO KURO · INTERIOR' : `MAZMORRA · ${s.name.toUpperCase()}${s.hard ? ' · DIFÍCIL' : ''}`;
  const bossInfo = s.totalBosses > 1
    ? `jefes ${s.bossesDefeated}/${s.totalBosses} · final: ${s.bossName}`
    : `jefe final: ${s.bossName}`;
  const goal = s.returnPortalOpen
    ? '\n  <span class="jade">✦ portal de regreso abierto en el trono</span>'
    : `\n  <span class="r">${bossInfo}</span>`;
  return `<span class="jade">${title}</span>\n` +
    `  salas [<span class="jade">${bar}</span>] ${s.clearedRooms}/${s.totalRooms}  <span class="y">cofres ${s.openedChests}/${s.totalChests}</span>${goal}\n`;
}

export function dungeonMapData() {
  const { archetype } = currentInterior();
  return {
    isKuro: inKuroCastle,
    name: archetype.name,
    ox: OX,
    oz: OZ,
    rects: activeRects,
    bounds: activeBounds,
    chests: run.chests,
    entrancePortal: { x: OX + ENTRANCE_PORTAL_LOCAL.x, z: OZ + ENTRANCE_PORTAL_LOCAL.z },
    victoryPortal: run.returnPortalOpen ? { x: OX + victoryPortalLocal.x, z: OZ + victoryPortalLocal.z } : null
  };
}
