// Rewards. Chests: one in every camp (sealed with an ofuda until the camp is cleared), a crowned one
// where a giant lives, a violet one watched by a sub-boss (always an upgrade inside), and plain ones hidden near the corners of the wilds. Walk up and press E:
// (or cut it open with the katana): mon (points), healing and often an upgrade (upgrades.ts). Slain oni also drop mon, onigiri and potions.
import * as THREE from 'three';
import { chestModel } from './chest-art';
import { scene, camera } from './renderer';
import { M, CLS, tagMat } from './materials';
import { clearLane } from './companion-path';
import { addCollider, collide, GLOBAL, obstacleTop, removeColliders } from './physics';
import { addLight, removeLights, type LightAnchor } from './lights';
import { shrinePavingLift } from './world';
import { surfaceY } from './structures';
import { burst, impactRing } from './fx';
import { sfx } from './sfx';
import { showMsg } from './hud';
import { fightingDungeonHorde } from './battle';
import { addPoints, monOf } from './score';
import { UPGRADES, grant, lvl, roman, rollUpgrade } from './upgrades';
import { addPotions, potionsFull } from './potion';
import { LEGENDS, legendChance, GUARANTEED_WIN, villageLegend } from './legendary';
import { templePrize } from './temple-trials';
import { fallingWeapon } from './weapon-drop';
import { shidenBlade, shidenPlate, shidenTreasure } from './shiden-relics';
import { grantWeapon, owns, weaponById } from './weapons';
import { armorById, canWear, grantArmor, ownsArmor } from './armor';
import { lycaonPrize } from './lycaon-relics';
import { isLycaon } from './event-balance';
import { duelPrize, eclipseArmor, eclipseDrop, eclipseKatana, thunderArmor } from './wetzermon-relics';
import { wetzermonArmorPickup } from './wezaemon-art';
import { dressUp } from './outfit';
import { saveVault } from './vault';
import { PARTS, addPart, partCount, partsDropped, type MaterialId } from './forge-parts';
import { isRare, rollRare, RARE_IDS } from './rare-elements';
import { player, state } from './state';
import { rnd } from './utils';
import type { Camp, Chest, EnemyKind } from './types';

export const chests: Chest[] = [];
const isCache = (kind: Chest['kind']) => kind === 'eclipse' || kind === 'shiden' || kind === 'legendario';
const chestColor = (c: Chest) => c.kind === 'shiden' ? shidenBlade.glow : c.kind === 'eclipse' ? 0xbd4dff : 0xffc050;
export function makeChest(x: number, z: number, ry: number, kind: Chest['kind'], tier: number, sealed: boolean, owner: unknown = GLOBAL): Chest {
  const c: Chest = { x, z, ry, kind, tier, state: sealed ? 'sealed' : 'closed', openT: 0 };
  addCollider({ x, z, r: kind === 'legendario' ? 1.1 : kind === 'jefe' || isCache(kind) ? 0.9 : kind === 'guardian' ? 0.8 : 0.7 }, isCache(kind) ? c : owner);
  chests.push(c);
  return c;
}
export function removeChest(c: Chest) {
  if (nearest === c) nearest = null;
  if (isCache(c.kind)) removeColliders(c);
  dropChest(c);
  const i = chests.indexOf(c);
  if (i >= 0) chests.splice(i, 1);
}

const pickupBox = new THREE.BoxGeometry();

function buildChest(c: Chest) {
  const { g, lid } = chestModel(c.kind,c.state);
  g.position.set(c.x, surfaceY(c.x, c.z), c.z); g.rotation.y = c.ry;
  scene.add(g); c.g = g; c.lid = lid;
  if (c.state === 'closed') addLight({ x: c.x, y: g.position.y + 1, z: c.z, color: chestColor(c), intensity: 3, distance: 7, decay: 1.5, owner: c });
}
function dropChest(c: Chest) {
  if (c.g) {
    const glow = c.g.getObjectByName('glow') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    glow.material.dispose();
    scene.remove(c.g);
  }
  c.g = c.lid = undefined; removeLights(c);
}

/** the camp was cleared: its seal burns away */
export function unseal(c: Chest) {
  if (c.state !== 'sealed') return;
  c.state = 'closed';
  if (c.g) {
    const seal = c.g.getObjectByName('seal'); if (seal) seal.removeFromParent();
    burst(new THREE.Vector3(c.x, c.g.position.y + 0.6, c.z), 0xffd060, 40, 4, 0.12);
    addLight({ x: c.x, y: c.g.position.y + 1, z: c.z, color: 0xffc050, intensity: 3, distance: 7, decay: 1.5, owner: c });
  }
}
export function resetChests() {
  nearest = null;
  for (let i = chests.length - 1; i >= 0; i--) {
    const c = chests[i];
    if (isCache(c.kind)) { removeChest(c); continue; }
    if (c.dungeon) { dropChest(c); chests.splice(i, 1); continue; }
    dropChest(c); c.openT = 0; c.state = c.kind === 'oculto' ? 'closed' : 'sealed';
  }
  while (pickups.length) removePickup(pickups.length - 1);
}

/** Place the prize off the fast-travel landing, with an open path from the plaza.
 * Unclaimed chests keep their own collider even after the raid camp is gone. */
export function dropVillageChest(x: number, z: number) {
  const terrain = { top: obstacleTop, ground: surfaceY };
  const origin = { x, z };
  const height = surfaceY(x, z);
  const findSpot = () => {
    for (const radius of [4.6, 6.5, 8.5, 11]) {
      for (let i = 0; i < 24; i++) {
        const a = state.yaw + Math.PI + (i + 2) * Math.PI / 12;
        const p = { x: x + radius * Math.sin(a), z: z + radius * Math.cos(a) };
        if (Math.hypot(player.pos.x-p.x, player.pos.z-p.z) < 2.6) continue;
        if (obstacleTop(p.x,p.z,1.55) > -Infinity || Math.abs(surfaceY(p.x,p.z)-height) > .5) continue;
        if (clearLane(terrain, origin, p, .6)) return p;
      }
    }
    return beside(x,z);
  };
  const spot = findSpot();
  const c = makeChest(spot.x, spot.z, Math.atan2(x-spot.x,z-spot.z), 'legendario', 1, false);
  const at = new THREE.Vector3(c.x, surfaceY(c.x,c.z), c.z);
  impactRing(at, 0xffcb54, 3, 'world');
  burst(at.setY(at.y+1.2), 0xffda72, 90, 5, .12);
  return c;
}

function openVillageChest(c: Chest) {
  const rare = RARE_IDS[Math.floor(Math.random() * RARE_IDS.length)];
  const coins = addPoints(2000, 'cofre legendario', false, 1);
  state.jade += 5;
  addPart('alma', 2);
  addPart(rare);
  player.hp = player.maxHp;
  const bonus = villageLegend(state.owned, Math.random());
  if (bonus) grantWeapon(bonus.id, false); // Saves all loot and queues the weapon card.
  else saveVault();
  const at = new THREE.Vector3(c.x, surfaceY(c.x, c.z) + 1.2, c.z);
  burst(at, 0xffcf52, 110, 6, .15);
  burst(at, PARTS[rare].color, 55, 4, .12);
  sfx.chime(true);
  showMsg(`✦ COFRE LEGENDARIO ✦\n${PARTS[rare].name} · 2 almas de jefe\n+${coins} mon · +5 jade · Vida al máximo`, 2.35, 'upgrade');
}

function openChest(c: Chest) {
  if (c.state !== 'closed') return;
  const eclipse = c.kind === 'eclipse', boss = isCache(c.kind) || c.kind === 'jefe';
  c.state = 'open'; c.openT = 0.0001; removeLights(c);
  state.chests++;
  if (c.kind === 'legendario') return openVillageChest(c);
  const treasure = c.treasure;
  c.treasure = undefined;
  if (treasure?.blade && !owns(shidenBlade.id)) {
    const spot = beside(c.x, c.z);
    addRelicPickup({ kind: 'weapon', id: shidenBlade.id, color: shidenBlade.glow },
      shidenBlade.name, shidenBlade.desc, spot.x, spot.z);
  }
  const suit = treasure?.armor ? grantArmor(shidenPlate.id, true) : eclipse && eclipseDrop('armor', ownsArmor(eclipseArmor.id), Math.random())
    ? grantArmor(eclipseArmor.id, true) : null;
  if (suit) dressUp();
  const mon = Math.round((boss ? 300 : c.kind === 'guardian' ? 210 : c.kind === 'oculto' ? 130 : 70) * (1 + c.tier * 1.5) / 10) * 10;
  const coins = addPoints(mon, 'puntos del cofre', false, 1);
  const jade = boss ? 3 : c.kind === 'guardian' ? 2 : 1;
  state.jade += jade;
  addPart('hierro', 1 + jade);
  addPart('resina', 1);
  const rare = rollRare(boss || c.kind === 'guardian' ? 'treasure' : 'chest');
  if (rare) addPart(rare);
  saveVault();
  const heal = c.kind === 'oculto' ? 0 : boss ? 50 : c.kind === 'guardian' ? 40 : 30;
  const hpBefore = player.hp;
  if (heal) player.hp = Math.min(player.maxHp, player.hp + heal);
  const restored = Math.round(player.hp - hpBefore);
  const potions = boss ? 2 : c.kind === 'guardian' || c.kind === 'oculto' ? 1 : Math.random() < 0.5 ? 1 : 0;
  const gotPotions = potions ? addPotions(potions) : 0;
  const chance = boss || c.kind === 'guardian' ? 1 : c.kind === 'oculto' ? 0.75 : 0.4;
  const up = Math.random() < chance ? rollUpgrade() : null;
  if (up) grant(up);
  const y = c.g ? c.g.position.y : surfaceY(c.x, c.z);
  burst(new THREE.Vector3(c.x, y + 0.9, c.z), chestColor(c), up ? 120 : 60, up ? 6 : 4, 0.14);
  sfx.chime(!!up || !!suit);
  const title = treasure ? 'Cofre de Shiden' : c.kind === 'oculto' ? 'Cofre escondido' : eclipse ? 'Cofre negro' : boss ? 'Tesoro del jefe' : c.kind === 'guardian' ? 'Tesoro del guardián' : 'Cofre de la guarida';
  const items = [`+${coins} mon`, `+${jade} jade`];
  if (treasure?.blade) items.unshift('Filo de Neón · E para recoger');
  if (restored) items.push(`+${restored} vida`);
  if (gotPotions) items.push(`+${gotPotions} ${gotPotions === 1 ? 'poción' : 'pociones'}`);
  const upgrade = up ? `\n${UPGRADES[up].name} ${roman(lvl(up))} · ${UPGRADES[up].desc}` : '';
  showMsg(`${title}${suit ? " · " + suit.name + " equipada" : ""}${upgrade}\n${items.join(' · ')}\n+${1 + jade} hierro lunar · +1 resina ámbar${rare ? `\n✦ Elemento raro: ${PARTS[rare].name} · fúndelo con un arma en la forja` : ''}`,
    suit || rare ? 4.5 : up ? 2.35 : 2, up ? 'upgrade' : undefined);
}

// ------------------------------------------------------------ drops: mon, onigiri and boss relics
const PM = {
  potion: tagMat(M(0xc9082a, { emissive: 0xf50b22, emissiveIntensity: 1.15, roughness: 0.14 }), CLS.light),
  cork: tagMat(M(0x874324, { roughness: 0.85 }), CLS.wood),
  coin: tagMat(M(0xffd060, { emissive: 0xc08a10, emissiveIntensity: 1.4, metalness: 0.8, roughness: 0.25 }), CLS.light),
  rice: tagMat(M(0xf4f0e6, { roughness: 0.9, emissive: 0x302c28 }), CLS.wood),
  nori: tagMat(M(0x101418, { roughness: 0.8 }), CLS.wood)
};
const COIN = new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), RICE = new THREE.ConeGeometry(0.28, 0.42, 3);
const FLASK = new THREE.LatheGeometry([
  [0, -.24], [.13, -.24], [.2, -.18], [.24, -.07], [.23, .03], [.19, .11],
  [.09, .19], [.09, .29], [0, .29]
].map(([x, y]) => new THREE.Vector2(x, y)), 16);
const COLLAR = new THREE.CylinderGeometry(.13, .12, .08, 16);
const STOPPER = new THREE.CylinderGeometry(.083, .073, .09, 10);
const RELIC_BEAM = new THREE.CylinderGeometry(0.14, 0.34, 3.6, 12, 1, true);
const RELIC_RING = new THREE.TorusGeometry(0.42, 0.028, 8, 28);
const RELIC_SHIELD = new THREE.CylinderGeometry(0.26, 0.21, 0.44, 6);

export interface BossRelic { kind: 'weapon' | 'armor'; id: string; color: number }
/** signature special weapon or armor dropped by each major boss */
export const BOSS_RELICS: Partial<Record<EnemyKind, BossRelic>> = {
  kuro:         { kind: 'weapon', id: 'kuro-odachi',      color: 0xff3838 },
  raijinMayor:  { kind: 'weapon', id: 'martillo-raijin',  color: 0x7ea6ff },
  guardianRayo: { kind: 'weapon', id: 'filo-ikazuchi',    color: 0x7ad8ff },
  enma:         { kind: 'weapon', id: 'hoja-enma',        color: 0xff6a1a },
  senorBosque:  { kind: 'weapon', id: 'lanza-bosque',     color: 0x8cff52 },
  jefe:         { kind: 'armor',  id: 'coraza-sepulcral', color: 0xffb353 },
  tenguMayor:   { kind: 'armor',  id: 'manto-tengu',      color: 0x62d4b4 },
  shuten:       { kind: 'armor',  id: 'yoroi-shuten',     color: 0xff3b24 },
  yukiOnna:     { kind: 'armor',  id: 'coraza-escarcha',  color: 0x7fe6ff },
  daimyoHueso:  { kind: 'weapon', id: 'lanza-hueso',      color: 0x8ff5c8 },
  kagutsuchi:   { kind: 'weapon', id: 'hoz-ceniza',       color: 0xff5522 },
  taikoDemonio: { kind: 'armor',  id: 'coraza-tambor',    color: 0xffb840 }
};

for (const w of LEGENDS) if (w.boss) BOSS_RELICS[w.boss] = { kind: 'weapon', id: w.id, color: w.glow };

interface Pickup {
  m: THREE.Object3D;
  kind: 'mon' | 'onigiri' | 'potion' | 'weapon' | 'armor' | 'part';
  value: number;
  itemId?: string;
  part?: MaterialId;
  color?: number;
  light?: LightAnchor;
  fall?: ReturnType<typeof fallingWeapon>;
  landed?: boolean;
  dungeon?: boolean;
  life: number;
  vy: number;
  y: number;
  tag: HTMLDivElement;
}
// a floating label over every drop still on the ground, so you know what it is before you walk over it
const tagLayer = document.getElementById('tags')!;
const TAG_TEXT = {
  potion: () => '<b style="color:#ff7777">POCIÓN DE VIDA</b> <span class="y">+1</span><i>Reserva llena</i>',
  mon: (v: number) => `<b>MON</b> <span class="y">+${monOf(v, 1)}</span><i>monedas · puntos y compras con Masa</i>`,
  onigiri: (v: number) => `<b>ONIGIRI</b> <span class="g">+${v} vida</span><i>bola de arroz · cura al comerla</i>`
};
function removePickup(i: number) {
  const p = pickups[i];
  p.fall?.dispose();
  scene.remove(p.m);
  if (p.light) removeLights(p.m);
  p.tag.remove();
  pickups.splice(i, 1);
}
const pickups: Pickup[] = [];
function addPickup(kind: keyof typeof TAG_TEXT, value: number, x: number, z: number) {
  const m = new THREE.Group();
  if (kind === 'potion') {
    const collar = new THREE.Mesh(COLLAR, PM.coin), cork = new THREE.Mesh(STOPPER, PM.cork);
    collar.position.y = .26; cork.position.y = .34;
    m.add(new THREE.Mesh(FLASK, PM.potion), collar, cork);
  }
  else if (kind === 'mon') for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(COIN, PM.coin); c.position.set(rnd(-0.12, 0.12), i * 0.07, rnd(-0.12, 0.12)); m.add(c); }
  else { const r = new THREE.Mesh(RICE, PM.rice); r.rotation.x = Math.PI / 2; r.rotation.z = Math.PI / 6; m.add(r); const n = new THREE.Mesh(pickupBox, PM.nori); n.scale.set(0.2, 0.18, 0.12); n.position.y = -0.1; m.add(n); }
  const y = surfaceY(x, z);
  m.position.set(x, y + 0.6, z); scene.add(m);
  const tag = document.createElement('div'); tag.className = `tag ${kind}`; tag.innerHTML = TAG_TEXT[kind](value); tagLayer.appendChild(tag);
  pickups.push({ m, kind, value, life: 45, vy: 4, y, tag, dungeon: kind === 'potion' && state.inDungeon });
}

// ------------------------------------------------------------ forge parts (forge-parts.ts)
// Each part has its own little shape in its own glowing colour: a crystal sting, a curved fang, a spool of
// silk, a beetle's shell, a horn, a shard of obsidian, a boss's soul.
const PART_GEO: Record<MaterialId, THREE.BufferGeometry> = {
  hierro: new THREE.DodecahedronGeometry(.12), resina: new THREE.IcosahedronGeometry(.11),
  aguijon: new THREE.ConeGeometry(0.09, 0.5, 5).rotateZ(0.5),
  colmillo: new THREE.ConeGeometry(0.08, 0.4, 6).rotateZ(-0.35),
  seda: new THREE.TorusGeometry(0.13, 0.07, 8, 16),
  caparazon: new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1.3),
  cuerno: new THREE.ConeGeometry(0.1, 0.46, 7).rotateZ(0.25),
  obsidiana: new THREE.OctahedronGeometry(0.2).scale(0.8, 1.3, 0.8),
  alma: new THREE.IcosahedronGeometry(0.18, 1),
  meteorito: new THREE.DodecahedronGeometry(0.24),
  pluma: new THREE.ConeGeometry(0.12, 0.72, 4).scale(1, 1, 0.22).rotateZ(-0.5),
  escama: new THREE.SphereGeometry(0.27, 6, 4).scale(0.8, 1.15, 0.35)
};
const PART_RING = new THREE.TorusGeometry(0.3, 0.018, 6, 24);
const partMats = new Map<MaterialId, { body: THREE.Material; ring: THREE.Material }>();
function partMat(id: MaterialId) {
  let m = partMats.get(id);
  if (!m) {
    const c = PARTS[id].color;
    m = {
      body: tagMat(M(c, { emissive: c, emissiveIntensity: id === 'alma' || isRare(id) ? 1.6 : 0.9, metalness: 0.4, roughness: 0.25 }), CLS.light),
      ring: tagMat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx)
    };
    partMats.set(id, m);
  }
  return m;
}
function addPartPickup(id: MaterialId, n: number, x: number, z: number) {
  const m = new THREE.Group(), mat = partMat(id), rare = isRare(id);
  for (let i = 0; i < Math.min(n, 3); i++) {
    const piece = new THREE.Mesh(PART_GEO[id], mat.body);
    piece.position.set((i - (Math.min(n, 3) - 1) / 2) * 0.22, 0.05 * i, 0);
    m.add(piece);
  }
  const ring = new THREE.Mesh(PART_RING, mat.ring); ring.rotation.x = Math.PI / 2; ring.position.y = -0.2; m.add(ring);
  // a rare element can be seen from afar, like a boss relic, and waits as long
  if (rare) { const beam = new THREE.Mesh(RELIC_BEAM, mat.ring); beam.position.y = 1.6; m.add(beam); }
  const y = surfaceY(x, z);
  m.position.set(x, y + 0.7, z); scene.add(m);
  const P = PARTS[id], col = '#' + P.color.toString(16).padStart(6, '0');
  const tag = document.createElement('div'); tag.className = rare ? 'tag relic' : 'tag part';
  tag.innerHTML = `<b style="color:${col}">${rare ? '✦ ELEMENTO RARO' : 'PIEZA'}</b> <span class="y">${n > 1 ? `${n} ${P.plural}` : P.name}</span><i>${rare ? 'fúndelo con un arma en la forja: un atributo al máximo' : 'material de forja · crear y mejorar con Masa'}</i>`;
  tagLayer.appendChild(tag);
  burst(new THREE.Vector3(x, y + 0.9, z), P.color, rare ? 90 : 26, rare ? 6 : 3.5, 0.1);
  pickups.push({ m, kind: 'part', part: id, value: n, color: P.color, life: rare ? 180 : 90, vy: 4.5, y, tag });
}
/** a slain foe may leave forge parts: its own (a scorpion its sting...), a horn from a sub-boss, a soul from a boss */
export function dropParts(kind: EnemyKind, elite: boolean, boss: boolean, points: number, x: number, z: number) {
  for (const [id, n] of partsDropped(kind, elite, boss, points)) addPartPickup(id, n, x + rnd(-0.9, 0.9), z + rnd(-0.9, 0.9));
}

function addRelicPickup(relic: BossRelic, name: string, desc: string, x: number, z: number) {
  const weapon = relic.kind === 'weapon' ? weaponById(relic.id) : undefined;
  const fall = weapon && fallingWeapon(weapon, relic.color, Math.atan2(camera.position.x - x, camera.position.z - z));
  const m = fall?.root ?? new THREE.Group();
  if (!fall) {
    const beamMat = tagMat(new THREE.MeshBasicMaterial({ color: relic.color, transparent: true, opacity: .24, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), CLS.fx);
    const beam = new THREE.Mesh(RELIC_BEAM, beamMat); beam.position.y = 1.65; m.add(beam);
    m.addEventListener('removed', () => beamMat.dispose());
    const metalMat = tagMat(M(relic.color, { emissive: relic.color, emissiveIntensity: 1.15, metalness: .78, roughness: .22 }), CLS.light);
    const trimMat = tagMat(M(0xfff2c6, { emissive: 0xffd27a, emissiveIntensity: .9, metalness: .85, roughness: .2 }), CLS.light);
    const halo = new THREE.Mesh(RELIC_RING, trimMat); halo.position.y = .42; halo.rotation.x = Math.PI / 3; m.add(halo);
    if (relic.id === thunderArmor.id) {
      const suit = wetzermonArmorPickup();
      suit.scale.setScalar(.5);
      m.add(suit);
    } else {
      const crest = new THREE.Group();
      const plate = new THREE.Mesh(RELIC_SHIELD, metalMat); plate.scale.z = .55; crest.add(plate);
      const rim = new THREE.Mesh(RELIC_RING, trimMat); rim.scale.setScalar(.55); crest.add(rim);
      crest.position.y = .52;
      m.add(crest);
    }
  }
  const y = surfaceY(x, z) + (fall ? shrinePavingLift(new THREE.Vector3(x, 0, z)) : 0);
  m.position.set(x, fall ? y : y + .85, z); scene.add(m);
  const light = addLight({ x, y: y + 1.4, z, color: relic.color, intensity: 4.5, distance: 10, decay: 1.4, owner: m });
  const tag = document.createElement('div');
  tag.className = `tag relic ${relic.kind}`;
  tag.innerHTML = `<b>✦ ${weapon?.legend || weapon?.temple ? 'ARMA LEGENDARIA' : relic.kind === 'weapon' ? 'ARMA ESPECIAL' : 'ARMADURA ESPECIAL'}</b> <span class="y">${name}</span><i>${desc}</i>`;
  tagLayer.appendChild(tag);
  if (!fall) burst(new THREE.Vector3(x, y + 1.0, z), relic.color, 90, 6, 0.16);
  pickups.push({ m, kind: relic.kind, value: 0, itemId: relic.id, color: relic.color, light, fall, dungeon: state.inDungeon, life: fall ? Infinity : 180, vy: 5.5, y, tag });
}

// Keep the chest beside the fallen guardian, clear of the blade and the player.
function beside(x: number, z: number) {
  let fallback = { x, z };
  const face = Math.atan2(player.pos.x - x, player.pos.z - z), y = surfaceY(x, z);
  for (let i = 0; i < 8; i++) {
    const a = face + Math.PI / 2 + i * Math.PI / 4;
    const p = { x: x + 1.8 * Math.sin(a), z: z + 1.8 * Math.cos(a) };
    collide(p, 1);
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < 1.35 || d > 2.5 || Math.abs(surfaceY(p.x, p.z) - y) > 0.8) continue;
    fallback = p;
    if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) >= 1.6) return p;
  }
  return fallback;
}
function dropCache(kind: 'eclipse' | 'shiden', x: number, z: number) {
  const spot = beside(x, z);
  const c = makeChest(spot.x, spot.z, Math.atan2(player.pos.x - spot.x, player.pos.z - spot.z), kind, 1, false);
  c.dungeon = state.inDungeon;
  return c;
}
export function clearDungeonLoot() {
  for (const c of [...chests]) if (c.dungeon && isCache(c.kind)) removeChest(c);
  for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].dungeon) removePickup(i);
}

/** a major boss fell: drop its signature special weapon or armor if not yet owned */
export function dropBossRelic(kind: EnemyKind, x: number, z: number, trial?: Camp['trial']): string | null {
  const ordinary = dropSignatureRelic(kind, x, z);
  const prize = templePrize(trial, kind, id => owns(id) || pickups.some(p => p.itemId === id));
  if (!prize) return ordinary;
  const weapon = weaponById(prize.id)!;
  const spot = ordinary ? beside(x, z) : {x, z};
  addRelicPickup({kind:'weapon', id:weapon.id, color:prize.neon}, weapon.name, weapon.desc, spot.x, spot.z);
  return ordinary ? weapon.name + ' · ' + ordinary : weapon.name;
}

function dropSignatureRelic(kind: EnemyKind, x: number, z: number): string | null {
  const unavailable = (r: BossRelic) => (r.kind === 'weapon' ? owns(r.id) : ownsArmor(r.id))
    || pickups.some(p => p.itemId === r.id);
  if (kind === 'shidenNeon' || kind === 'shidenCarmesi') {
    const treasure = shidenTreasure(kind,
      ownsArmor(shidenPlate.id) || chests.some(c => c.treasure?.armor),
      owns(shidenBlade.id) || chests.some(c => c.treasure?.blade) || pickups.some(p => p.itemId === shidenBlade.id));
    if (!treasure) return null;
    dropCache('shiden', x, z).treasure = treasure;
    return 'Cofre de Shiden';
  }
  if (kind === 'wezaemonOscuro') {
    dropCache('eclipse', x, z);
    const blade: BossRelic = { kind: 'weapon', id: eclipseKatana.id, color: eclipseKatana.glow };
    if (!eclipseDrop('weapon', unavailable(blade), Math.random())) return 'Cofre negro';
    addRelicPickup(blade, eclipseKatana.name, eclipseKatana.desc, x, z);
    return 'Cofre negro · ' + eclipseKatana.name;
  }
  const draw = isLycaon(kind) ? lycaonPrize : kind === 'wezaemon' ? duelPrize : undefined;
  const relic = draw ? draw(unavailable, Math.random()) : BOSS_RELICS[kind];
  if (!draw && !relic) return null;
  if (relic?.kind === 'armor') {
    const armor = armorById(relic.id);
    if (!armor || !canWear(armor)) {
      addPickup('mon', 450, x + rnd(-.7, .7), z + rnd(-.7, .7));
      return null;
    }
  }
  if (!relic || (!draw && unavailable(relic))) {
    addPickup('mon', 250, x + rnd(-0.7, 0.7), z + rnd(-0.7, 0.7));
    return null;
  }
  if (relic.kind === 'weapon' && weaponById(relic.id)?.legend) {
    const wins = state.legendWins[relic.id] ?? 0;
    // Keep the guarantee if the player leaves the drop on the ground.
    state.legendWins[relic.id] = Math.min(wins + 1, GUARANTEED_WIN - 1);
    saveVault();
    if (Math.random() >= legendChance(wins)) return null;
  }
  const item = relic.kind === 'weapon' ? weaponById(relic.id) : armorById(relic.id);
  if (!item) return null;
  addRelicPickup(relic, item.name, item.desc, x, z);
  return item.name;
}

/** healing rice balls tossed out around (x, z): what a boss drops when it changes phase */
export function dropHealing(x: number, z: number, value: number, n: number) {
  for (let i = 0; i < n; i++) addPickup('onigiri', value, x + rnd(-1.4, 1.4), z + rnd(-1.4, 1.4));
}

/** One roll per kill, independent of the extra loot showers from world events. */
export function dropPotion(x: number, z: number, big: boolean) {
  if (Math.random() < (big ? .25 : .08)) addPickup('potion', 1, x + rnd(-1, 1), z + rnd(-1, 1));
}

/** what a slain oni leaves behind */
export function dropLoot(x: number, z: number, tier: number, big: boolean) {
  const mon = Math.round((big ? 70 : rnd(10, 30)) * (1 + tier) / 5) * 5;
  if (big || Math.random() < 0.4) addPickup('mon', mon, x + rnd(-0.6, 0.6), z + rnd(-0.6, 0.6));
  if (big || Math.random() < (player.hp < player.maxHp * 0.5 ? 0.45 : 0.22)) addPickup('onigiri', big ? 30 : 14, x + rnd(-0.8, 0.8), z + rnd(-0.8, 0.8));
}

// ------------------------------------------------------------ every frame
const OPEN_R = 2.3;
export function updateLoot(dt: number) {
  state.prompt = '';
  let near: Chest | null = null, nd = OPEN_R;
  for (let i = chests.length - 1; i >= 0; i--) {
    const c = chests[i];
    const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z);
    if (c.kind === 'legendario' && c.state === 'open' && d > 16) {
      removeChest(c);
      continue;
    }
    if (!c.g && d < 120) buildChest(c); else if (c.g && d > 170) dropChest(c);
    if (!c.g) continue;
    if (c.openT > 0 && c.openT < 1) {
      // the lid swings back on its hinge, overshoots a little and settles
      c.openT = Math.min(1, c.openT + dt * 1.9);
      const k = c.openT - 1, back = 1 + 2.4 * k * k * k + 1.4 * k * k;
      c.lid!.rotation.x = -1.9 * back;
      const loot = c.g.getObjectByName('loot');           // the mon flies out with the burst
      if (loot) { loot.scale.setScalar(Math.max(0.01, 1 - c.openT * 1.6)); loot.visible = c.openT < 0.62; }
    }
    const glow = c.g.getObjectByName('glow') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    glow.material.opacity = c.state === 'closed' ? 0.16 + 0.08 * Math.sin(state.time * 2.4 + c.x)
      : c.state === 'open' && c.openT < 1 ? 0.75 * (1 - c.openT) : 0;
    if (c.state !== 'open' && d < nd) { nd = d; near = c; }
  }
  if (near && !state.dead) state.prompt = near.state === 'sealed' ? (near.kind === 'guardian' ? 'sellado con un ofuda · vence a su guardián para abrirlo' : 'sellado con un ofuda · limpia la guarida para abrirlo')
    : near.kind === 'legendario' ? '[ E ] o un tajo para abrir el cofre legendario'
    : near.kind === 'shiden' ? '[ E ] o un tajo para abrir el cofre de Shiden'
    : near.kind === 'eclipse' ? '[ E ] o un tajo para abrir el cofre negro' : '[ E ] o un tajo para abrir el cofre';
  nearest = near;
  // drops: pop up, settle, bob; drawn to you when close
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i], m = p.m;
    p.life -= dt;
    const dx = player.pos.x - m.position.x, dz = player.pos.z - m.position.z, d = Math.hypot(dx, dz);
    if (p.fall) {
      p.landed = p.fall.update(dt);
      m.visible = d < 120;
      if (p.light) p.light.intensity = 3.2 + .6 * Math.sin(state.time * 3);
      continue;
    }
    // Let the flask rise into view, and leave it on the ground until there is room.
    const canTake = !state.dead && (p.kind !== 'potion' || (p.vy <= 0 && !potionsFull()));
    if (d < 4.5 && d > 1e-3 && canTake) { const k = Math.min(d, 9 * dt); m.position.x += dx / d * k; m.position.z += dz / d * k; p.y = surfaceY(m.position.x, m.position.z); }
    p.vy -= 14 * dt; m.position.y = Math.max(p.y + 0.45 + Math.sin(state.time * 4 + i) * 0.08, m.position.y + p.vy * dt);
    m.rotation.y += dt * (p.itemId ? 1.8 : 2.5);
    if (p.light) { p.light.x = m.position.x; p.light.y = m.position.y + 0.8; p.light.z = m.position.z; }
    m.visible = p.life > 5 || Math.floor(p.life * 6) % 2 === 0;
    if (d < (p.itemId ? 1.3 : 1.1) && canTake) {
      if (p.kind === 'mon') { addPoints(p.value, 'mon', false, 1); sfx.coin(); }
      else if (p.kind === 'potion') {
        addPotions(1);
        state.gain = `+1 poción de vida · llevas ${state.potions}`; state.gainT = 2.2;
        burst(m.position, 0xff334f, 18, 2.5, .09);
        sfx.coin(true);
      }
      else if (p.kind === 'part' && p.part) {
        addPart(p.part, p.value); saveVault();
        const P = PARTS[p.part];
        state.gain = `+${p.value} ${p.value === 1 ? P.name : P.plural} (${partCount(p.part)})`; state.gainT = 2.2;
        burst(new THREE.Vector3(player.pos.x, player.pos.y + 1, player.pos.z), P.color, 30, 4, 0.1);
        if (isRare(p.part)) { sfx.chime(true); showMsg(`${P.name.toUpperCase()}\nfúndelo con un arma en la forja`, 2.6); }
        else sfx.coin(true);
      }
      else if (p.kind === 'onigiri') { player.hp = Math.min(player.maxHp, player.hp + p.value); state.gain = `+${p.value} vida`; state.gainT = 1.6; sfx.coin(true); }
      else if (p.kind === 'armor' && p.itemId) {
        const a = grantArmor(p.itemId, true);
        if (a) {
          dressUp();
          burst(new THREE.Vector3(player.pos.x, player.pos.y + 1.1, player.pos.z), p.color ?? 0xffd060, 120, 6.5, 0.16);
          sfx.chime(true); sfx.taiko(1.1);
          showMsg(`✦ ARMADURA ESPECIAL OBTENIDA ✦\n${a.name}\n${a.desc}\nequipada · I para cambiar en el inventario`, 4.2);
        }
      }
      removePickup(i);
    } else if (p.life <= 0) removePickup(i);
  }
  const target = weaponInReach();
  if (target && !state.dead) state.prompt = target.landed
    ? '[ E ] Recoger ' + weaponById(target.itemId!)?.name : 'El arma está cayendo…';
}

function weaponInReach() {
  let best: Pickup | undefined, range = OPEN_R;
  for (const p of pickups) if (p.fall) {
    const distance = Math.hypot(player.pos.x - p.m.position.x, player.pos.z - p.m.position.z);
    if (distance < range && Math.abs(player.pos.y - p.y) < 1.6) { best = p; range = distance; }
  }
  return best;
}
export function nearRelic() {
  return !!weaponInReach() || (nearest?.state === 'closed' && (nearest.kind === 'shiden' || nearest.kind === 'legendario'));
}

/** place the drops' labels on screen (after the camera has moved this frame) */
const TAG_R = 14, TAG_R_RELIC = 26, _t = new THREE.Vector3();
const placed: { x: number; y: number; w: number; h: number }[] = [];
export function updatePickupTags() {
  const show = state.playing && !state.dead && !state.photo && !state.menu;
  // Keep rare rewards visible, but leave room to see incoming attacks.
  const fighting = fightingDungeonHorde();
  if (pickups.length) camera.updateMatrixWorld();
  const shown: { p: Pickup; x: number; y: number; d: number; maxR: number }[] = [];
  for (const p of pickups) {
    const d = Math.hypot(player.pos.x - p.m.position.x, player.pos.z - p.m.position.z);
    const maxR = p.itemId ? TAG_R_RELIC : fighting ? 6 : TAG_R;
    _t.copy(p.m.position).y += p.fall ? 1.9 : p.itemId ? 1.25 : .75;
    _t.project(camera);
    if ((p.fall && !p.landed) || !show || d > maxR || _t.z > 1 || Math.abs(_t.x) > 1.1 || Math.abs(_t.y) > 1.1) { p.tag.style.display = 'none'; continue; }
    shown.push({ p, x: (_t.x + 1) / 2 * innerWidth, y: (1 - _t.y) / 2 * innerHeight, d, maxR });
  }
  // drops of one oni land side by side: the closest keeps its place, the others climb above it instead of overlapping
  shown.sort((a, b) => a.d - b.d);
  placed.length = 0;
  let ordinary = 0;
  for (const s of shown) {
    if (fighting && !s.p.itemId && ++ordinary > 2) { s.p.tag.style.display = 'none'; continue; }
    s.p.tag.style.display = 'block';
    if (s.p.kind === 'potion') (s.p.tag.lastElementChild as HTMLElement).style.display = potionsFull() ? 'block' : 'none';
    const w = s.p.tag.offsetWidth + 4, h = s.p.tag.offsetHeight + 3;
    let y = s.y;
    s.x = Math.min(innerWidth - w / 2, Math.max(w / 2, s.x));   // never cut off by the screen edge
    for (let k = 0; k < 8; k++) {
      const hit = placed.find(r => Math.abs(r.x - s.x) < (r.w + w) / 2 && y > r.y - r.h && y - h < r.y);
      if (!hit) break;
      y = hit.y - hit.h;
    }
    placed.push({ x: s.x, y, w, h });
    s.p.tag.style.transform = `translate(${s.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    // fade in as you come closer, and blink with the drop when it is about to vanish
    s.p.tag.style.opacity = (Math.min(1, (s.maxR - s.d) / 4) * (s.p.m.visible ? 1 : 0.25)).toFixed(2);
    s.p.tag.classList.toggle('near', s.d < 4.5);
  }
}
let nearest: Chest | null = null;
/** the katana hit whatever is in front (or all around, for a spin): closed chests burst open,
 *  sealed ones just ring. Returns how many chests were struck. */
export function hitChests(px: number, pz: number, face: number, reach: number, spin: boolean, arc = 1.35) {
  let n = 0;
  for (const c of chests) {
    if (!c.g || c.state === 'open') continue;
    const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz);
    const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - face), Math.cos(Math.atan2(dx, dz) - face)));
    if (d > reach + (c.kind === 'jefe' || isCache(c.kind) ? 0.9 : 0.6) || (!spin && ang > arc)) continue;
    n++;
    if (c.state === 'closed') openChest(c);
    else {
      burst(new THREE.Vector3(c.x, c.g.position.y + 0.7, c.z), 0xfff0c0, 14, 4, 0.1);
      sealedMsg(c);
    }
  }
  return n;
}
/** the closest unopened chest within reach (the katana aims at it when no oni is around) */
export function chestInReach(px: number, pz: number, r: number) {
  let best: Chest | null = null, bd = r;
  for (const c of chests) { if (!c.g || c.state === 'open') continue; const d = Math.hypot(c.x - px, c.z - pz); if (d < bd) { bd = d; best = c; } }
  return best;
}
/** E pressed */
export function tryOpen() {
  if (!state.playing || state.dead || state.menu) return;
  const p = weaponInReach();
  if (p) {
    if (p.landed && p.itemId && grantWeapon(p.itemId, true)) {
      burst(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), p.color!, 120, 6.5, .16);
      sfx.chime(true);
      removePickup(pickups.indexOf(p));
      state.prompt = '';
    }
    return;
  }
  if (!nearest) return;
  if (nearest.state === 'closed') openChest(nearest);
  else if (nearest.state === 'sealed') sealedMsg(nearest);
}
const sealedMsg = (c: Chest) => showMsg(c.kind === 'guardian' ? 'el ofuda no se rompe mientras su guardián siga en pie' : 'el ofuda no se rompe mientras quede un enemigo en la guarida', 1.6);
