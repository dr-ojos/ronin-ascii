// The smith's shop, shared by all courts (world.ts hollows it out and gives it a door): a counter,
// a rack of blades, armour on stands, a lantern, a sign by the steps. Masa hammers at his anvil and turns
// to you when you come to the counter. Press E there: he sells the blades of weapons.ts and the armour
// of armor.ts for mon, and lets you restyle your ronin (custom.ts). The roof hides while you are inside.
import * as THREE from 'three';
import { scene } from './renderer';
import { ACTOR_LAYER } from './ascii';
import { M, CLS, tagMat, tagTree, shadowTree } from './materials';
import { court, courtCollider, courtLight } from './market-court';
import { nearestMarket, smithName } from './market-villages';
import { shrineRoof } from './world';
import { finish, firelight } from './courtyard-art';
import { bronzeTrim } from './dungeon-finishes';
import { sparkBurst } from './katana-fx';
import { sfx, panOf } from './sfx';
import { showMsg } from './hud';
import { closeMenu, goToRow, openMenu, menuStatus, type MenuRow } from './menu';
import { icon } from './shop-icons';
import { canReturnFromShop, tryShopTravel } from './teleport';
import { openCustom } from './custom';
import { dressUp } from './outfit';
import { createSmith } from './smith';
import { inWorkshop } from './forge-house';
import { eiraPos, setWorkshopStage, SHOP_FLOOR as FY, shopRoninPos, shopStageActive, smithPos } from './shop-stage';
import { FAMILIES, CORES, RUNES, commission } from './dawn-catalogue';
import { type Weapon, craft, orderDetails, WEAPONS, forSale, weapon, owns, buy, equip, applyWeapon, hasCalamityRelic } from './weapons';
import {
  MAX_WEAPON_LEVEL, MASTERY_MAX, forgeWeapon, isAwakening, weaponDisplayName, weaponLevel, weaponMasteryText,
  weaponNextBonusText, weaponUpgradeCost, weaponDmg, weaponSpeed
} from './weapon-upgrades';
import { MODS, MOD_IDS, buyMod, modCost, modRank, withNextRank } from './weapon-mods';
import { fuse, isFused, withFusion } from './fusion';
import { RARES, RARE_IDS } from './rare-elements';
import { PARTS, PART_IDS, awakenRecipe, hasRecipe, missingText, partCount, partLabel, recipeEntries, recipeText } from './forge-parts';
import { cls, hasFixedArmor } from './classes';
import {
  ARMORS, equipCape, armorsForSale, armor, ownsArmor, buyArmor, wearArmor, canWear, armorDisplayName, armorHp, armorGuardOf,
  armorLevel, armorNextBonusText, armorUpgradeCost, temperArmor, MAX_ARMOR_LEVEL
} from './armor';
import { MAX_SKELETONS, SKELETON_TIERS, nextSkeletonTier } from './skeleton-upgrades';
import { CAPES, SOLDIER_PRICES, MAX_SOLDIERS } from './jin-gear';
import { availableCompanion, recruitSoldier, upgradeSkeletons, COMPANION_IDS, COMPANIONS, DUAL_COMPANION_LEVEL, buyCompanion, companionSlotOf, equipCompanion, maxCompanionSlots, ownsCompanion } from './companions';
import { player, state } from './state';
import { saveVault } from './vault';
import { buyPotion, POTION_PRICE, potionsFull } from './potion';
import { fusionBase, fusionIds, learnFusion, mixtures } from './fusion-techniques';
import { TEMPLES } from './map';
import { TECHNIQUES } from './techniques';
import { POTION_IMAGE, techniqueImage } from './skill-icons';
import { rules } from './difficulty';
import { level, levelReq, threatLabel } from './progression';
import {
  armorChips, armorStatBars, cap, companionStatBars, fmt, hex, itemImage, speedLabel, weaponChips, weaponStatBars
} from './equipment-ui';
import { angDiff } from './utils';

export { smithPos } from './shop-stage';

/** the shrine's room (court coordinates) and the height of its boards */
const ROOM = { x0: -3.95, x1: 3.95, z0: -26.6, z1: -21.6 };
const TALK_R = 2.6;
const inRoom = (x: number, z: number) => x > ROOM.x0 && x < ROOM.x1 && z > ROOM.z0 && z < ROOM.z1;

// ------------------------------------------------------------ the room
const W = {
  wood: finish(0x75412a, 'oakPlanks'), dark: finish(0x503325, 'crossbeam'),
  steel: tagMat(M(0xdfe6ee, { metalness: 0.9, roughness: 0.2, emissive: 0x3a4a5a, emissiveIntensity: 0.6 }), CLS.light),
  black: tagMat(M(0x16141a, { roughness: 0.4 }), CLS.wood), gold: tagMat(M(0xffd060, { emissive: 0xb07a10, emissiveIntensity: 1.2, metalness: 0.7 }), CLS.light),
  cord: tagMat(M(0xb3261e, { roughness: 0.7 }), CLS.wood), paper: tagMat(M(0xf2eee0, { roughness: 1, side: THREE.DoubleSide, emissive: 0x2a1a10 }), CLS.wood),
  chochin: firelight('lamp'),
  noren: tagMat(M(0x1c2a4a, { roughness: 1, side: THREE.DoubleSide }), CLS.wood)
};
const room = new THREE.Group();
const B = (p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.rotation.y = ry; p.add(o); return o;
};
const C = (p: THREE.Object3D, r: number, h: number, m: THREE.Material, x: number, y: number, z: number) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), m); o.position.set(x, y + h / 2, z); p.add(o); return o;
};
// counter, with a blade laid out on a cloth
B(room, 3.8, 0.95, 0.6, W.wood, 0, FY, -25.0); B(room, 4.0, 0.07, 0.75, W.dark, 0, FY + 0.95, -25.0);
B(room, 1.6, 0.01, 0.4, W.cord, -0.6, FY + 1.02, -25.0); B(room, 1.2, 0.03, 0.05, W.steel, -0.55, FY + 1.03, -25.0); B(room, 0.28, 0.05, 0.06, W.black, -1.3, FY + 1.03, -25.0);
courtCollider({ seg: [-1.9, -25.0, 1.9, -25.0], r: 0.35, top: FY + 1.02 });
// the rack on the back wall: blades of every length, and two spears
const rackX = 1.29;
const rackSteel = tagMat(M(0x9299a1, { metalness: 0.69, roughness: 0.44, emissive: 0x343137, emissiveIntensity: 0.22 }), CLS.wood);
for (let i = 0; i < 4; i++) {
  const hy = FY + 0.9 + i * 0.42, len = 0.9 + i * 0.3;
  B(room, len, 0.04, 0.03, rackSteel, rackX, hy, -26.38);
  B(room, 0.32, 0.06, 0.05, W.black, rackX - len / 2 - 0.16, hy - 0.01, -26.38);
  B(room, 0.03, 0.12, 0.09, W.cord, rackX - len / 2, hy - 0.04, -26.38);
}
for (const x of [rackX - 0.36, rackX + 0.36]) B(room, 0.07, 1.4, 0.1, W.dark, x, FY + 0.85, -26.48);
for (const x of [-3.0, 3.1]) { C(room, 0.025, 2.4, W.dark, x, FY, -26.3); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 4), W.steel); tip.position.set(x, FY + 2.55, -26.3); room.add(tip); }
// the smith's anvil, to his right
C(room, 0.28, 0.55, W.dark, 1.25, FY, -25.85); B(room, 0.6, 0.18, 0.28, W.black, 1.25, FY + 0.55, -25.85); B(room, 0.3, 0.1, 0.2, W.black, 1.25, FY + 0.48, -25.85);
const hotMat = tagMat(M(0xff8a3a, { emissive: 0xff5a10, emissiveIntensity: 2.2 }), CLS.light);
const hot = B(room, 0.5, 0.02, 0.05, hotMat, 1.25, FY + 0.73, -25.85);
// armour on stands along the side walls, the kind he sells
function stand(x: number, z: number, ry: number, lac: number, trim: number, horns: boolean) {
  const g = new THREE.Group(); g.position.set(x, FY, z); g.rotation.y = ry; room.add(g);
  const lacM = tagMat(M(lac, { roughness: 0.35, metalness: 0.15 }), CLS.wood), trimM = tagMat(M(trim, { roughness: 0.6 }), CLS.wood);
  C(g, 0.04, 1.1, W.dark, 0, 0, 0); B(g, 0.7, 0.06, 0.06, W.dark, 0, 1.2, 0);
  const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.5, 12), lacM); cuirass.position.y = 1.05; cuirass.scale.z = 0.75; g.add(cuirass);
  for (let k = 0; k < 3; k++) B(g, 0.5 - k * 0.02, 0.025, 0.38, trimM, 0, 0.85 + k * 0.14, 0);
  for (const s of [-1, 1]) { const sode = B(g, 0.2, 0.32, 0.26, lacM, s * 0.38, 1.0, 0); sode.rotation.z = s * 0.25; }
  for (let k = 0; k < 5; k++) { const kz = B(g, 0.11, 0.3, 0.03, lacM, (k - 2) * 0.1, 0.5, 0.17); kz.rotation.x = -0.15; }
  const kabuto = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), lacM); kabuto.position.y = 1.4; g.add(kabuto);
  const shikoro = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.25, 0.12, 14, 1, true), lacM); shikoro.position.y = 1.36; g.add(shikoro);
  if (horns) for (const s of [-1, 1]) { const h = B(g, 0.03, 0.3, 0.02, W.gold, s * 0.08, 1.45, 0.16); h.rotation.z = -s * 0.45; }
  else B(g, 0.06, 0.1, 0.02, W.gold, 0, 1.47, 0.17);
  courtCollider({ x, z, r: 0.42, top: FY + 1.7 });
}
stand(-3.25, -22.6, Math.PI / 2, 0x5a3e28, 0x2a1a10, false);      // ashigaru
stand(-3.25, -24.3, Math.PI / 2, 0xe8e4dc, 0xb3261e, false);      // fox
stand(3.25, -22.6, -Math.PI / 2, 0x141216, 0xb3261e, true);       // lacquered
stand(3.25, -24.3, -Math.PI / 2, 0x22336e, 0xffd060, true);       // the general's
// hanging lantern, and the noren over the door
{
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), W.chochin); lan.scale.y = 1.3; lan.position.set(-2.4, FY + 2.15, -25.7); room.add(lan);
  C(room, 0.01, 0.35, W.dark, -2.4, FY + 2.5, -25.7);
  courtLight({ x: -1.5, y: FY + 2.0, z: -24.2, color: 0xffa050, intensity: 7, distance: 9, decay: 1.3 });
  courtLight({ x: 1.25, y: FY + 1.0, z: -25.6, color: 0xff7a2a, intensity: 3, distance: 4, decay: 1.5, flicker: 0.6 });
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55), W.noren);
    n.position.set(s * 0.88, FY + 2.0, -21.5); room.add(n);
    B(room, 1.7, .13, .014, bronzeTrim(), s*.88, FY+1.76, -21.5);
  }
}
// a signboard at the foot of the steps
{
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#291a16'; x.fillRect(0, 0, 128, 256);
  x.strokeStyle = '#ce9c5e'; x.lineWidth = 3; x.strokeRect(4,4,120,248);
  x.lineWidth = 1; x.strokeRect(9,9,110,238);
  for (const y of [40,216]) {
    x.save(); x.translate(64,y); x.rotate(Math.PI/4); x.lineWidth=3;
    x.strokeRect(-11,-11,22,22); x.strokeRect(-5,-5,10,10); x.restore();
  }
  x.fillStyle = '#ffe3ae';
  x.textAlign = 'center';
  x.font = 'bold 34px serif'; x.fillText('ARMAS', 64, 96, 103);
  x.font = 'bold 22px serif'; x.fillText('Y', 64, 140); x.fillText('ARMADURAS', 64, 184, 103);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Group(); sign.position.set(2.3, 0, -18.7); sign.rotation.y = -0.25; room.add(sign);
  for (const s of [-1, 1]) C(sign, 0.04, 1.7, W.dark, s * 0.32, 0, 0);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.1), tagMat(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xe0c4a6, emissiveIntensity: .8, roughness: 1, side: THREE.DoubleSide }), CLS.wood));
  board.position.set(0, 1.0, 0.05); sign.add(board);
  B(sign, 0.8, 0.06, 0.12, W.dark, 0, 1.58, 0);
  courtCollider({ x: 2.3, z: -18.7, r: 0.4, top: 1.7 });
}
shadowTree(room); hot.castShadow = false;
court.add(room);

const eira = createSmith(true);
eira.root.position.copy(eiraPos);
eira.root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.layers.enable(ACTOR_LAYER); });
scene.add(tagTree(shadowTree(eira.root),CLS.actor));
const worktop = eiraPos.clone().add(new THREE.Vector3(.97,1.1,0));
let hammerBeat = 0, inForge = false;
function atForgeDoor() {
  const m = nearestMarket(player.pos.x,player.pos.z);
  return player.pos.y-m.y < 3.42 && inWorkshop(player.pos.x-m.x,player.pos.z-m.z);
}
function updateEira(dt:number) {
  const d = player.pos.distanceTo(eira.root.position);
  eira.root.visible = d < 100;
  if (!eira.root.visible) return;
  const t=state.time, meeting = inForge && shopStageActive(), target=meeting ? shopRoninPos : player.pos;
  const near = meeting || d < 3.6;
  const yaw = near ? Math.atan2(target.x-eira.root.position.x,target.z-eira.root.position.z) : Math.PI/2;
  eira.root.rotation.y = THREE.MathUtils.damp(eira.root.rotation.y,yaw,7,dt);
  const beat = (t*1.15)%1, working = !near && t%8<5.1;
  const lift = working ? Math.sin(Math.PI*Math.pow(beat,1.6)) : 0;
  eira.armR.rotation.x = -.28-1.45*lift;
  eira.elbowR.rotation.x = -.21-.52*lift;
  eira.armL.rotation.x = -.32+.04*Math.sin(t*1.9);
  eira.elbowL.rotation.x = -.36;
  eira.body.position.y = .009*Math.sin(t*2);
  eira.head.rotation.x = near ? .035*Math.sin(t*1.35) : .21;
  if (working && beat < hammerBeat && d < 22) {
    sparkBurst(worktop,9,2.4);
    sfx.anvil(panOf(worktop.x,worktop.z),.36*(1-d/22));
  }
  hammerBeat = beat;
  if (atForgeDoor() && !state.dead && !state.menu && !state.prompt) {
    state.prompt = d < TALK_R ? '[ E ] Eira · crear y mejorar armas' : 'Fragua del Alba · acércate al mostrador';
  }
}

// ------------------------------------------------------------ Masa
const { root: smith, body, head, armR, armL, elbowR, elbowL } = createSmith();
smith.position.copy(smithPos);
shadowTree(smith);
smith.traverse(o => { if ((o as THREE.Mesh).isMesh) o.layers.enable(ACTOR_LAYER); });
tagTree(smith, CLS.actor);
scene.add(smith);

const ANVIL_FACE = Math.atan2(1.25, 0);   // he turns to the anvil (to his right) to hammer
let roomMarket: ReturnType<typeof nearestMarket> | undefined;
let face = 0, beat = 0, greeted = false;
const anvil = new THREE.Vector3(1.25, FY + 0.78, -25.85);
/** every frame while playing: hammer, or turn to you at the counter; the roof; the "press E" hint */
export function updateShop(dt: number) {
  const m = nearestMarket(player.pos.x,player.pos.z);
  if (roomMarket !== m) {
    roomMarket = m;
    smith.name = smithName(m);
    smith.position.set(m.x+smithPos.x,m.y+smithPos.y,m.z+smithPos.z);
    eira.root.position.set(m.x+eiraPos.x,m.y+eiraPos.y,m.z+eiraPos.z);
    worktop.copy(eira.root.position);
    worktop.x += .97; worktop.y += 1.1;
    anvil.set(m.x+1.25,m.y+FY+.78,m.z-25.85);
    greeted = false;
  }
  const inShrine = player.pos.y-m.y < 3.45 && inRoom(player.pos.x-m.x, player.pos.z-m.z);
  state.indoors = inShrine || atForgeDoor();
  shrineRoof.visible = !inShrine;
  updateEira(dt);
  const dx = player.pos.x - smith.position.x, dz = player.pos.z - smith.position.z, d = Math.hypot(dx, dz);
  const vis = d < 160; smith.visible = room.visible = vis;
  if (!vis) return;
  const trading = !inForge && shopStageActive(), near = trading || d < 3.8;
  const target = trading ? shopRoninPos : player.pos;
  const facing = near ? Math.atan2(target.x - smith.position.x, target.z - smith.position.z) : ANVIL_FACE;
  face += angDiff(facing, face) * (1 - Math.exp(-5 * dt));
  smith.rotation.y = face;
  const t = state.time;
  head.rotation.y = THREE.MathUtils.damp(head.rotation.y, THREE.MathUtils.clamp(angDiff(facing, face), -0.55, 0.55), 13, dt);
  // he works in bouts (seven strokes, then a breath), so the clearing isn't one long clang
  const working = !near && t % 9 < 5.6;
  if (!working) {
    armR.rotation.x = THREE.MathUtils.damp(armR.rotation.x, near ? -0.12 : -0.24, 8, dt);
    elbowR.rotation.x = THREE.MathUtils.damp(elbowR.rotation.x, near ? -0.29 : -0.12, 9, dt);
    head.rotation.x = THREE.MathUtils.damp(head.rotation.x, near ? -0.016 + 0.032 * Math.sin(t * 1.3) : 0.12, 7, dt);
    beat = 0;
  } else {
    // a slow lift, a quick fall onto the anvil; sparks and a clang at every strike
    const ph = (t * 1.25) % 1, k = ph < 0.7 ? Math.sin(ph / 0.7 * Math.PI / 2) : 1 - Math.pow((ph - 0.7) / 0.3, 2);
    armR.rotation.x = -0.46 - 1.22 * k;
    elbowR.rotation.x = -0.12 - 0.61 * k;
    head.rotation.x = THREE.MathUtils.damp(head.rotation.x, 0.28 - 0.14 * k, 9, dt);
    if (ph < beat) {
      if (d < 60) sparkBurst(anvil, 10, 3.5);
      sfx.anvil(panOf(anvil.x, anvil.z), 0.7 * Math.max(0, 1 - d / 28));
    }
    beat = ph;
  }
  armL.rotation.x = -0.20 + Math.sin(t * 0.8) * 0.032;
  elbowL.rotation.x = -0.27 + Math.sin(t * 1.2) * 0.042;
  body.position.y = Math.sin(t * 2) * 0.007;
  hotMat.emissiveIntensity = 1.8 + Math.sin(t * 5) * 0.4;
  if (inShrine && d < TALK_R && !state.dead && !state.prompt) state.prompt = `[ E ] ${smith.name} · comprar, crear y mejorar`;
  if (inShrine && !greeted) { greeted = true; showMsg(`${smith.name}, el armero:\n«¿Buscas acero, ${cls().address}?»`, 2.4); }
  if (d > 30) greeted = false;
}

// ------------------------------------------------------------ the shop
const mon = (cost: number) => `${cost.toLocaleString('es-CL')} mon`;
function restoreGear() { applyWeapon(); dressUp(); }

// One source of truth for the list, the action button and the initial selection.
const seals = (n: number) => `${n} ${n === 1 ? 'sello' : 'sellos'} de jade`;
/** `jade`: seals asked on top of the mon · `relic`: Masa wants to see a calamity's relic first (hero-blades.ts) */
function offer(cost: number, action: string, required = 0, jade = 0, relic = false): Partial<MenuRow> {
  const low = required > level(), unproven = !low && relic && !hasCalamityRelic();
  const locked = low || unproven, poor = cost > state.mon, noJade = jade > state.jade;
  return {
    cost, jade: jade || undefined,
    status: locked ? 'locked' : poor || noJade ? 'poor' : 'ready',
    goal: low ? { label: 'Tu nivel', text: `${level()} de ${required}`, value: level() / required }
      : unproven ? undefined
      : poor ? { label: 'Tu bolsa', text: `${state.mon.toLocaleString('es-CL')} de ${mon(cost)}`, value: state.mon / cost }
      : noJade ? { label: 'Tu jade', text: `${state.jade} de ${seals(jade)}`, value: state.jade / jade } : undefined,
    value: low ? `Nv. ${required}` : unproven ? 'Calamidad' : jade ? `${mon(cost)} + ${jade} jade` : mon(cost),
    cls: locked ? 'd' : poor || noJade ? 'r' : 'y',
    disabled: locked || poor || noJade,
    cta: low ? `Requiere nivel ${required}` : unproven ? 'Trae una reliquia de Calamidad'
      : poor ? `Te faltan ${mon(cost - state.mon)}` : noJade ? `Te faltan ${seals(jade - state.jade)}` : action,
    balance: locked || poor || noJade ? undefined : mon(state.mon - cost)
  };
}
function owned(on: boolean, label: string): Partial<MenuRow> {
  return {
    status: 'owned',
    value: on ? 'Equipada' : 'En posesión', cls: on ? 'eq' : 'b',
    equipped: on, disabled: on, cta: on ? label : 'Equipar'
  };
}
/** the stat a tab ranks by is always the first bar: damage for blades, life for armour */
const gainOf = (stats: MenuRow['stats']) => stats?.[0].delta || undefined;
const rarity = (tag: string | undefined): Partial<MenuRow> => ({ tag, rare: Boolean(tag) });
const SHOP = 'Comprar', SMITHY = 'Herrería';
let corePick = 0, runePick = 0;
function workshopRows(): MenuRow[] {
  const eq = weapon();
  const choices = [
    {label:'Núcleo',values:CORES.map(c => c.name),selected:corePick,choose(i:number){corePick=i;}},
    {label:'Runa',values:RUNES.map(r => r.name),selected:runePick,choose(i:number){runePick=i;}}
  ];
  const rows: MenuRow[] = [{label:'Crear armas', short:'Crear', icon:'craft', group:SMITHY, gainLabel:'Más daño', head:true, sub:weaponDisplayName(eq)}];
  for (const f of FAMILIES) {
    const w = commission(f, CORES[corePick], runePick);
    const q = orderDetails(w.design);
    const on = eq.id === w.id && eq.design?.rune === runePick;
    const need = recipeEntries(q.parts).filter(([id,n]) => partCount(id) < n);
    const action = q.known ? 'Activar y equipar' : q.owned ? 'Grabar y equipar' : 'Forjar y equipar';
    const terms = q.known ? owned(on, 'Runa equipada') : offer(q.cost,action,q.level);
    if (q.known && !on) terms.cta = action;
    if (need.length && !terms.disabled) { terms.disabled = true; terms.status = 'poor'; terms.cta = 'Faltan materiales'; terms.balance = undefined; }
    const stats = weaponStatBars(w,eq,on);
    rows.push({
      label:weaponDisplayName(w), sub:f.label + (q.owned ? ' · En colección' : ' · Nv. ' + q.level),
      ...terms, choices, image:itemImage('armas',w.id), accent:hex(w.glow),
      tag:f.label + ' · ' + CORES[corePick].name, desc:w.desc, stats, gain:gainOf(stats),
      chips:recipeEntries(q.parts).map(([id,n]) =>
        PARTS[id].short + ' ' + partCount(id) + '/' + n + (partCount(id) >= n ? ' ✓' : '')),
      note:need.length ? need.map(([id]) => PARTS[id].short + ' en ' + PARTS[id].from).join(' · ')
        : q.owned ? 'Conservas el temple, la experiencia y los refinamientos. Las runas aprendidas se alternan gratis.'
        : 'Mejorable en Forja hasta +20. El núcleo se conserva al cambiar de runa.',
      confirmCta:q.cost ? 'Confirmar · ' + mon(q.cost) : undefined,
      preview() { applyWeapon(w); dressUp(); },
      act() {
        if (!craft(w.design)) return menuStatus('Revisa los materiales y el nivel del encargo.');
        sfx.chime(true);
        if (inForge) sparkBurst(worktop,18,3.5);
        menuStatus(weaponDisplayName(w) + ' · Runa ' + RUNES[runePick].name + ' equipada');
      }
    });
  }
  return rows;
}
function retailRows(): MenuRow[] {
  const eqW = weapon(), eqA = armor();
  const stock = forSale();
  const personal = (w: Weapon) => w.sigil || (state.cls === 'xia' && w.cls === 'xia');
  const commissions = stock.filter(personal);
  const rows: MenuRow[] = [];
  if (commissions.length) rows.push({ label: state.cls === 'xia' ? 'Armas de Xiákè' : cls().name, short: cls().name, icon: 'sword', group: SHOP, gainLabel: 'Más daño', head: true, sub: weaponDisplayName(eqW) });
  const general = stock.filter(w => !personal(w));
  for (const w of [...commissions, ...general]) {
    if (w === general[0]) rows.push({ label: 'Armas', icon: 'sword', group: SHOP, gainLabel: 'Más daño', head: true, sub: weaponDisplayName(eqW) });
    const mine = owns(w.id), on = state.weapon === w.id, stats = weaponStatBars(w, eqW, on);
    rows.push({
      label: weaponDisplayName(w), image: itemImage('armas', w.id), accent: hex(w.glow),
      sub: w.sigil ? `${w.form === 'dual' ? 'Espadas dobles' : 'Espada corta'} · ×${fmt(weaponDmg(w))}`
        : `Daño ×${fmt(weaponDmg(w))} · ${speedLabel(w, weaponSpeed(w))}`,
      sparkColors: w.fx.sparks, ...rarity(w.jade ? 'Suprema' : levelReq(w.id) >= 40 ? 'Legendaria' : undefined),
      desc: cap(w.desc), stats, gain: gainOf(stats), chips: weaponChips(w),
      note: w.jade && !mine ? `Encargo supremo: nivel ${levelReq(w.id)}, ${mon(w.price)} y ${seals(w.jade)}`
        + (w.calamity ? `, y ${smith.name} quiere ver antes una reliquia de Calamidad.` : '.') : undefined,
      ...mine ? owned(on, 'Arma equipada') : offer(w.price, 'Comprar y equipar', levelReq(w.id), w.jade, w.calamity),
      ...mine ? { altCta: 'Mejorar en la forja', altAct: () => goToRow('forja:' + w.id) } : undefined,
      preview() { applyWeapon(w); dressUp(); },
      act() {
        if (mine) { equip(w.id); sfx.swing({ power: 0.8, pan: 0 }); }
        else if (buy(w) !== 'ok') return menuStatus('No se pudo comprar esta arma.');
        else sfx.chime(true);
        menuStatus(`${mine ? 'Equipada' : 'Comprada y equipada'} · ${weaponDisplayName(w)}`);
      }
    });
  }
  {
    const hero = hasFixedArmor();
    rows.push({ label: state.cls === 'xia' ? 'Trajes de Xiákè' : hero ? `Armaduras de ${cls().name}` : 'Armaduras', icon: 'armor', group: SHOP, short: 'Armaduras', gainLabel: 'Más vida', head: true, sub: hero && state.armor === 'kimono' ? cls().garbName : armorDisplayName(eqA) });
    // a hero's own garb is always there to go back to
    if (hero) {
      const on = state.armor === 'kimono';
      rows.push({
        label: cls().garbName ?? 'Atuendo propio', image: itemImage('armaduras', state.cls === 'jinwoo' ? 'jin-umbral' : 'kimono'), sub: 'Atuendo característico',
        desc: 'Su atuendo de siempre, sin piezas encima.', chips: ['Estilo propio'],
        ...owned(on, 'Atuendo puesto'),
        preview() { dressUp(ARMORS[0]); applyWeapon(); },
        act() { wearArmor('kimono'); sfx.dash(); menuStatus(`Puesto · ${cls().garbName}`); }
      });
    }
    for (const a of armorsForSale()) {
      const mine = ownsArmor(a.id), on = state.armor === a.id, stats = armorStatBars(a, eqA, on);
      rows.push({
        label: armorDisplayName(a), image: itemImage('armaduras', a.id), accent: a.hero ? hex(a.hero.glow) : undefined,
        sub: a.hp ? `Vida +${armorHp(a)} · Defensa ${Math.round(armorGuardOf(a) * 100)}%` : 'Vestimenta ligera',
        desc: cap(a.desc), stats, gain: gainOf(stats), chips: armorChips(a),
        ...rarity(a.hero ? (a.tier >= 3 ? 'Legendaria' : undefined) : levelReq(a.id) >= 40 ? 'Legendaria' : undefined),
        ...mine ? owned(on, 'Armadura equipada') : offer(a.price, 'Comprar y equipar', levelReq(a.id)),
        ...mine && a.hp > 0 ? { altCta: 'Mejorar el temple', altAct: () => goToRow('temple:' + a.id) } : undefined,
        preview() { dressUp(a); applyWeapon(); },
        act() {
          if (mine) { wearArmor(a.id); sfx.dash(); }
          else if (buyArmor(a) !== 'ok') return menuStatus('No se pudo comprar esta armadura.');
          else sfx.chime(true);
          menuStatus(`${mine ? 'Equipada' : 'Comprada y equipada'} · ${armorDisplayName(a)}`);
        }
      });
    }
  }
  if (state.cls === 'jinwoo') {
    rows.push({ label: 'Capas', icon: 'cape', group: SHOP, head: true });
    for (const c of CAPES) {
      const mine = state.ownedCapes.includes(c.id);
      rows.push({
        label: c.name, sub: 'Capa de Jin', image: itemImage('capas', c.id), accent: c.thread,
        desc: 'Tejida con el emblema del Umbral. Se equipa por separado y conserva los atributos de tu armadura.',
        ...mine ? owned(state.cape === c.id, 'Capa puesta') : offer(c.price, 'Comprar y equipar'),
        preview() { dressUp(armor(), c.id); applyWeapon(); },
        act() {
          if (!equipCape(c.id, true)) return menuStatus('No se pudo equipar la capa.');
          sfx.chime(!mine); menuStatus(`Capa equipada · ${c.name}`);
        }
      });
    }
  }
  const { capacity, fullHeal } = rules();
  rows.push({ label: 'Pociones', icon: 'potion', group: SHOP, head: true });
  const refill = Math.min(capacity - state.potions, Math.floor(state.mon / POTION_PRICE));
  rows.push({
    label: 'Poción de vida', image: POTION_IMAGE, accent: '#ff6868',
    sub: `Llevas ${state.potions} de ${capacity}`,
    desc: fullHeal ? 'Recupera toda tu vida al instante.' : 'Recupera el 40 % de tu vida máxima en 1,5 segundos. La primera parte se aplica al instante.',
    chips: ['X para beber', '2 s entre usos'],
    note: 'Para esta partida. También puedes encontrarla en cofres y al derrotar enemigos.',
    stats: [{ label: 'Pociones', value: state.potions / capacity, text: `${state.potions}/${capacity}` }],
    ...potionsFull() ? { value: 'Máx.', cls: 'eq', equipped: true, disabled: true, cta: 'Reserva llena' }
      : offer(POTION_PRICE, 'Comprar 1 poción'),
    ...refill > 1 ? {
      altCta: `Comprar ${refill} por ${mon(refill * POTION_PRICE)}`,
      altAct() {
        let got = 0;
        while (got < refill && buyPotion()) got++;
        sfx.chime(true);
        menuStatus(`+${got} pociones de vida · ${state.potions}/${capacity}`);
      }
    } : undefined,
    preview: restoreGear,
    act() {
      if (!buyPotion()) return menuStatus('No se pudo comprar la poción.');
      sfx.chime(false);
      menuStatus(`+1 poción de vida · ${state.potions}/${capacity}`);
    }
  });
  return rows;
}

function companionRows(): MenuRow[] {
  const dual = maxCompanionSlots() >= 2;
  const rows: MenuRow[] = [{ label: 'Compañeros', icon: 'companion', group: SHOP, head: true }];
  for (const id of COMPANION_IDS) {
    if (!availableCompanion(id)) continue;
    const c = COMPANIONS[id];
    const image = itemImage('companeros', id);
    const mine = ownsCompanion(id), slot = companionSlotOf(id);
    const to = dual && (slot === 1 || (!slot && state.companion && !state.companion2)) ? 2 : 1;
    const traits = c.packSize ? [c.role, 'Atributos por integrante'] : [c.role];
    if (id === 'soldado') traits.push(`${state.soldiers}/${MAX_SOLDIERS} soldados`);
    if (id === 'esqueleto' || id === 'batallon') traits.push(`${c.packSize} guerreros`);
    if (c.flying) traits.push('Vuela');
    if (c.tauntRadius) traits.push('Atrae enemigos');
    else if (c.aoeRadius) traits.push('Daño en área');
    rows.push({
      label: c.name, image, kanji: c.kanji, accent: hex(c.color), sub: c.role,
      desc: c.desc, stats: companionStatBars(c), chips: traits,
      note: `Pulsa R en combate para invocar. ${dual ? 'Tienes dos ranuras activas.' : `Segunda ranura en el nivel ${DUAL_COMPANION_LEVEL}.`}`,
      ...mine ? {
        status: 'owned' as const,
        value: slot ? (dual ? `Ranura ${slot}` : 'Equipado') : 'Reclutado',
        cls: slot ? 'eq' : 'b', equipped: Boolean(slot), disabled: Boolean(slot && !dual),
        cta: dual ? `${slot ? 'Mover' : 'Asignar'} a ranura ${to}` : slot ? 'Compañero equipado' : 'Equipar'
      } : offer(c.price, 'Reclutar', c.minLevel),
      preview: restoreGear,
      act() {
        if (mine) { equipCompanion(id, to); sfx.chime(false); }
        else if (buyCompanion(c) !== 'ok') return menuStatus('No se pudo reclutar a este compañero.');
        else sfx.chime(true);
        menuStatus(`${c.name} · Ranura ${companionSlotOf(id)} · R para invocar`);
      }
    });
    if (id === 'soldado' && mine) {
      const n = state.soldiers, price = SOLDIER_PRICES[n];
      rows.push({
        label: price ? `Reclutar soldado ${n + 1}` : 'Guardia completa', sub: `${n} de ${MAX_SOLDIERS} soldados sombra`,
        image, accent: hex(c.color), desc: c.desc, chips: ['Solo Jin', 'Una ranura', 'R · Invocar'],
        stats: [{ label: 'Soldados', value: n / MAX_SOLDIERS, text: `${n}/${MAX_SOLDIERS}` }],
        ...price ? offer(price, 'Reclutar soldado') : { value: 'Máx.', cls: 'eq', disabled: true, cta: 'Guardia completa' },
        preview: restoreGear,
        act() {
          if (!recruitSoldier()) return;
          sfx.chime(true); menuStatus(`Guardia de Jin · ${state.soldiers}/${MAX_SOLDIERS} · R para invocar`);
        }
      });
    }
    if (id === 'esqueleto' && mine) {
      const count = state.skeletonCount, next = nextSkeletonTier(count);
      rows.push({
        label: next ? `Invocar a ${next.count} esqueletos` : 'Escuadrón completo',
        tag: c.name, image, kanji: c.kanji, accent: hex(c.color),
        sub: `Mejora permanente · ${count}/${MAX_SKELETONS}`,
        desc: next ? `Desde el nivel ${next.minLevel} puedes ampliar tu escuadrón de ${count} a ${next.count} guerreros. Si ya están en combate, el nuevo se une de inmediato.`
          : 'Ya puedes invocar a los cinco guerreros juntos con R.',
        chips: ['Una ranura', `Recarga de ${c.rechargeTime} s`],
        stats: [{ label: 'Guerreros', value: count / MAX_SKELETONS, text: `${count} de ${MAX_SKELETONS}` }],
        note: next ? SKELETON_TIERS.slice(1).map(t => `Nv. ${t.minLevel} → ${t.count} guerreros`).join(' · ') : undefined,
        ...next ? offer(next.price, 'Mejorar escuadrón', next.minLevel)
          : { value: 'Máx.', cls: 'eq', disabled: true, cta: 'Mejora máxima' },
        preview: restoreGear,
        act() {
          if (!upgradeSkeletons()) return;
          sfx.chime(true);
          menuStatus(`Escuadrón mejorado · ${state.skeletonCount} esqueletos por invocación`);
        }
      });
    }
  }
  return rows;
}

function shopRows(): MenuRow[] {
  // Eira uses the same transactions as Masa, but her workshop only handles weapons.
  const artisan = inForge ? 'Eira' : smith.name;
  const rows = inForge ? workshopRows() : [...retailRows(), ...companionRows(), ...workshopRows()], eqW = weapon();
  const ownedBlades = [eqW, ...WEAPONS.filter(w => w.id !== eqW.id && owns(w.id))];
  if (ownedBlades.length) {
    rows.push({ label: 'Forja', icon: 'anvil', group: SMITHY, head: true });
    for (const w of ownedBlades) {
      const lv = weaponLevel(w.id), maxed = lv >= MAX_WEAPON_LEVEL, awaken = !maxed && isAwakening(lv);
      const recipe = awaken ? awakenRecipe(lv - MASTERY_MAX) : null;
      const lacking = recipe && !hasRecipe(recipe);
      const buy = maxed ? { value: 'Máx.', cls: 'eq', disabled: true, cta: 'Despertar máximo' }
        : offer(weaponUpgradeCost(w), awaken ? `Despertar a +${lv + 1}` : `Templar a +${lv + 1}`);
      // the parts are checked after the mon: what is still missing goes on the button
      if (lacking && !buy.disabled) Object.assign(buy, { status: 'poor', cls: 'r', disabled: true, cta: 'Faltan piezas', balance: undefined });
      rows.push({
        key: 'forja:' + w.id, label: weaponDisplayName(w), image: itemImage('armas', w.id), accent: hex(w.glow),
        sub: cap(weaponMasteryText(w.id)), sparkColors: w.fx.sparks,
        desc: maxed ? 'Has alcanzado el despertar máximo.' : awaken
          ? `Despertar con piezas · ${weaponNextBonusText(w)}`
          : `Bonos ${weaponNextBonusText(w)}`,
        chips: recipe ? recipeEntries(recipe).map(([id, n]) => `${Math.min(partCount(id), n)}/${n} ${n === 1 ? PARTS[id].name : PARTS[id].plural}${partCount(id) >= n ? ' ✓' : ''}`) : undefined,
        stats: weaponStatBars(w, w, true),
        note: maxed ? undefined : recipe
          ? (lacking ? `Te faltan: ${missingText(recipe)}. ${recipeEntries(recipe).filter(([id, n]) => partCount(id) < n).map(([id]) => `${cap(PARTS[id].plural)}: ${PARTS[id].from}`).join(' · ')}.` : `${artisan} fundirá ${recipeText(recipe)}.`)
          : lv === MASTERY_MAX - 1 ? `Desde +${MASTERY_MAX} ${artisan} despierta el arma con piezas que sueltan ciertos enemigos.`
          : 'Al templar se reinicia la maestría del nivel actual.',
        parts: recipe ? recipeEntries(recipe).map(([id, n]) => partLabel(id, n)).join(', ') : undefined,
        ...buy,
        preview() { applyWeapon(w); dressUp(); },
        act() {
          const res = forgeWeapon(w);
          if (res === 'parts' && recipe) return menuStatus(`Faltan piezas: ${missingText(recipe)}`);
          if (res !== 'ok') return menuStatus('No se pudo templar esta arma.');
          sparkBurst(inForge ? worktop : anvil, awaken ? 36 : 18, awaken ? 6 : 4.5);
          sfx.anvil(0, 0.9);
          sfx.chime(true);
          if (awaken) sfx.taiko(1);
          menuStatus(awaken ? `«El acero despierta.» · ${weaponDisplayName(w)}` : `«Acero más puro.» · ${weaponDisplayName(w)}`);
        }
      });
    }
  }
  {
    // fusion: a rare element takes one attribute of the blade in hand to its maximum (fusion.ts)
    const w = eqW;
    rows.push({ label: 'Fusión', icon: 'fusion', group: SMITHY, head: true });
    for (const id of RARE_IDS) {
      const r = RARES[id], stat = MODS[r.attr].stat, at = ['Daño', 'Velocidad', 'Alcance'].indexOf(stat);
      const have = partCount(id), done = isFused(w.id, r.attr);
      const now = weaponStatBars(w, w, true), after = withFusion(w, r.attr, () => weaponStatBars(w, w, true));
      const top = after[at].text, gains = after[at].text !== now[at].text || after[at].value !== now[at].value;
      rows.push({
        key: 'fusion:' + id, label: cap(r.name), kanji: stat.charAt(0), accent: hex(r.color), rare: true,
        tag: 'Elemento raro',
        sub: `${stat} al máximo · tienes ${have}`,
        desc: done ? `${weaponDisplayName(w)} ya tiene ${stat.toLowerCase()} al máximo.`
          : `${artisan} funde ${partLabel(id, 1)} con ${weaponDisplayName(w)} y lleva su ${stat.toLowerCase()} al máximo${r.attr === 'ritmo' ? '' : ` (${top})`}, sin importar su temple ni sus refinamientos.`,
        chips: [`${Math.min(have, 1)}/1 ${r.name}${have ? ' ✓' : ''}`, 'Permanente', 'Solo esta arma'],
        stats: after.map((b, i) => !done && i === at && gains
          ? { ...b, base: now[i].value, delta: 1, deltaText: i === 1 ? 'al máximo' : `antes ${now[i].text}` } : b),
        note: done ? undefined : have ? 'Se aplica al arma equipada. Puedes cambiarla desde el inventario.' : `Lo sueltan ${r.from}.`,
        ...done ? { value: 'Máx.', cls: 'eq', disabled: true, cta: `${stat} al máximo` }
          : have ? { value: 'Fundir', cls: 'y', status: 'ready' as const, cta: `Fundir con ${w.name}`, confirmCta: `Confirmar: gastar ${partLabel(id, 1)}` }
          : { value: 'Te falta', cls: 'r', status: 'poor' as const, disabled: true, cta: `Te falta ${partLabel(id, 1)}` },
        preview() { applyWeapon(w); dressUp(); },
        act() {
          if (fuse(w, id) !== 'ok') return menuStatus('No se pudo fundir este elemento.');
          sparkBurst(inForge ? worktop : anvil, 48, 7);
          sfx.anvil(0, 1);
          sfx.chime(true);
          sfx.taiko(1);
          menuStatus(`«${stat} al máximo.» · ${weaponDisplayName(w)}`);
        }
      });
    }
  }
  {
    rows.push({ label: 'Técnicas de fusión', short: 'Técnicas', icon: 'fusion', group: SMITHY, head: true });
    for (const id of fusionIds) {
      const move = TECHNIQUES[id], recipe = mixtures[id];
      const base = fusionBase(id), locked = base && !state.learnedTechniques.includes(base);
      const source = base && TECHNIQUES[base];
      const temple = locked && TEMPLES.find(t => t.lessons?.includes(base));
      const known = state.learnedTechniques.includes(id);
      const missing = recipe.filter(key => !partCount(key));
      const cost = recipe.map(key => RARES[key].short).join(' + ');
      rows.push({
        key: 'tecnica:' + id, label: move.name, image: techniqueImage(id), accent: hex(move.color),
        tag: source ? 'Fusión de templo' : recipe.length === 3 ? 'Fusión suprema' : 'Fusión rara', rare: true,
        sub: source ? source.short + ' · ' + cost : cost, desc: move.description,
        chips: [...(source ? [source.name + (locked ? '' : ' ✓')] : []),
          ...recipe.map(key => partCount(key) + '/1 ' + RARES[key].name + (partCount(key) ? ' ✓' : ''))],
        note: known ? 'Equípala en O o P desde Inventario · Técnicas.'
          : temple && source ? temple.name + ' · ' + temple.master + ' te enseña ' + source.name + ' por ' + source.cost + ' sellos de jade.'
          : source ? 'Conservas ' + source.name + '. Solo gastas una unidad de cada material.'
          : 'Gastas una unidad de cada material y aprendes la técnica para siempre con esta clase. Los grandes jefes pueden soltar estos materiales.',
        ...known ? { status: 'owned' as const, value: 'Aprendida', cls: 'eq', disabled: true, cta: 'Técnica aprendida' }
          : locked && source ? { status: 'poor' as const, value: 'Falta técnica', cls: 'r', disabled: true, cta: 'Aprende ' + source.name }
          : missing.length ? { status: 'poor' as const, value: 'Faltan piezas', cls: 'r', disabled: true, cta: 'Falta ' + missing.map(key => RARES[key].short).join(' + ') }
          : { status: 'ready' as const, value: 'Crear', cls: 'y', cta: 'Aprender técnica', confirmCta: 'Gastar ' + cost },
        preview: restoreGear,
        act() {
          if (learnFusion(id, state.parts, state.learnedTechniques) !== 'ok') return;
          saveVault();
          sparkBurst(inForge ? worktop : anvil, 48, 7);
          sfx.anvil(0, 1);
          sfx.chime(true);
          menuStatus(move.name + ' · Equípala en Inventario → Técnicas');
        }
      });
    }
  }
  {
    // refinements for the blade in hand: dear, rank by rank (weapon-mods.ts)
    const w = eqW;
    rows.push({ label: 'Refinamientos', short: 'Refinar', icon: 'refine', group: SMITHY, head: true });
    for (const id of MOD_IDS) {
      const m = MODS[id], rank = modRank(w.id, id), fused = isFused(w.id, id), maxed = fused || rank >= m.max;
      const now = weaponStatBars(w, w, true);
      const stats = maxed ? now : withNextRank(w, id, () => weaponStatBars(w, w, true)).map((b, i) =>
        b.text !== now[i].text ? { ...b, delta: 1, deltaText: `antes ${now[i].text}` } : b);
      rows.push({
        label: m.name, tag: weaponDisplayName(w), kanji: m.kanji, image: itemImage('armas', w.id), accent: hex(w.glow),
        sub: `${m.stat} · rango ${rank} de ${m.max}${rank ? ` (${m.bonus(rank)})` : ''}`,
        desc: `${m.desc} ${fused ? 'La fusión ya lo llevó al máximo.' : maxed ? 'Ya no se puede refinar más.' : `Rango ${rank + 1}: ${m.bonus(rank + 1)} en total.`}`,
        chips: [`${m.stat}`, `Rango ${rank}/${m.max}`, 'Solo esta arma'],
        note: 'Se aplica al arma equipada. Puedes cambiarla desde el inventario.',
        stats,
        ...maxed ? { value: 'Máx.', cls: 'eq', disabled: true, cta: fused ? 'Al máximo por fusión' : 'Refinamiento máximo' }
          : offer(modCost(w, id), `Refinar a rango ${rank + 1}`),
        preview() { applyWeapon(w); dressUp(); },
        act() {
          if (buyMod(w, id) !== 'ok') return menuStatus('No se pudo refinar esta arma.');
          sparkBurst(inForge ? worktop : anvil, 26, 5);
          sfx.anvil(0, 1);
          sfx.chime(true);
          menuStatus(`«${m.stat}: ${m.bonus(rank + 1)}.» · ${weaponDisplayName(w)}`);
        }
      });
    }
  }
  if (inForge) return rows;
  const ownedArmors = ARMORS.filter(a => a.hp > 0 && ownsArmor(a.id) && canWear(a));
  if (ownedArmors.length) {
    rows.push({ label: 'Temple de armaduras', short: 'Temple', icon: 'temper', group: SMITHY, head: true });
    for (const a of ownedArmors) {
      const lv = armorLevel(a.id), maxed = lv >= MAX_ARMOR_LEVEL;
      rows.push({
        key: 'temple:' + a.id, label: armorDisplayName(a), image: itemImage('armaduras', a.id), accent: a.hero ? hex(a.hero.glow) : undefined,
        sub: `Temple +${lv} de +${MAX_ARMOR_LEVEL}`,
        desc: maxed ? 'Has alcanzado el temple máximo.' : `Mejora ${armorNextBonusText(a)}${a.hero && a.hero.shine >= 0.5 ? ' · sus luces arden más' : ''}`,
        stats: armorStatBars(a, a, true),
        ...maxed ? { value: 'Máx.', cls: 'eq', disabled: true, cta: 'Temple máximo' }
          : offer(armorUpgradeCost(a), `Templar a +${lv + 1}`),
        preview() { dressUp(a); applyWeapon(); },
        act() {
          if (temperArmor(a) !== 'ok') return menuStatus('No se pudo templar esta armadura.');
          sparkBurst(inForge ? worktop : anvil, 18, 4.5);
          sfx.anvil(0, 0.9);
          sfx.chime(true);
          dressUp(a);
          menuStatus(`«Placas más firmes.» · ${armorDisplayName(a)}`);
        }
      });
    }
  }
  rows.push({ label: 'Aspecto', icon: 'look', group: 'Guerrero', head: true });
  rows.push({
    label: hasFixedArmor() ? 'Cambiar nombre' : 'Cambiar de aspecto',
    kanji: cls().kanji, sub: cls().name, value: 'Gratis', cta: 'Personalizar',
    desc: hasFixedArmor() ? 'Tu guerrero conserva su atuendo propio. Puedes cambiar su nombre.'
      : 'Personaliza el nombre, los colores y los accesorios de tu guerrero.',
    preview: restoreGear,
    act() { restoreGear(); openCustom(() => openShop(shopRows().length - 1)); }
  });
  return rows;
}
/** the forge parts carried, each in its own colour (forge-parts.ts) */
function partsStock() {
  const ids = PART_IDS.filter(id => partCount(id) > 0);
  if (!ids.length) return '';
  const pieces = ids.map(id => `<span class="shop-part" title="${PARTS[id].plural}" style="color:${hex(PARTS[id].color)}">${PARTS[id].short} ${partCount(id)}</span>`).join('');
  return `<details class="shop-stock"><summary>Materiales</summary><div>${pieces}</div></details>`;
}
/** what you carry; a purchase floats its price off the purse once */
let purseShown = 0;
function purse() {
  const change = state.mon - purseShown; purseShown = state.mon;
  return `<span class="lv">Nivel <b>${level()}</b></span>${partsStock()}` +
    (state.jade ? `<span class="jade" title="Sellos de jade">${icon('jade')}<b>${state.jade}</b><span class="sr"> sellos de jade</span></span>` : '') +
    `<span class="mon">${icon('coin')}<b>${mon(state.mon)}</b>` +
    (change < 0 ? `<em aria-hidden="true">−${mon(-change)}</em>` : '') + '</span>';
}
export function openShop(at = 1, workshop = false) {
  inForge = workshop;
  setWorkshopStage(workshop);
  const design = weapon().design;
  corePick = design ? CORES.indexOf(design.core) : 0;
  runePick = design?.rune ?? 0;
  showMsg('', 0.01);
  purseShown = state.mon;
  openMenu({
    id: 'shop', title: workshop ? 'Fragua del Alba' : `Tienda de ${smith.name}`,
    sub: purse,
    rows: shopRows, get foot() { return threatLabel(); },
    pinnedAction: !workshop && canReturnFromShop() ? {
      label: 'Volver', key: 'B',
      act() { closeMenu(); tryShopTravel(); }
    } : undefined,
    hints: [['← →', 'Categoría'], ['↑ ↓', 'Elegir'], ['E', 'Confirmar']],
    onClose() { inForge = false; setWorkshopStage(false); restoreGear(); }
  }, at);
}
/** E pressed: talk to Masa if you are at his counter (true when you were) */
export function tryTalk() {
  if (!state.playing || state.dead || state.menu) return false;
  if (!state.inDungeon && atForgeDoor() && player.pos.distanceTo(eira.root.position) < TALK_R) {
    openShop(1,true);
    return true;
  }
  if (!state.indoors || Math.hypot(player.pos.x - smith.position.x, player.pos.z - smith.position.z) > TALK_R) return false;
  const rows = shopRows();
  let at = rows.findIndex(r => r.cost !== undefined && !r.disabled);
  if (at < 0) at = rows.findIndex(r => r.cost !== undefined);
  openShop(at < 0 ? 1 : at);
  return true;
}
