// Encounters in the open world:
//  - camps: the strong ones at the named places, and many small ones in the wilds (landmarks.ts),
//  - patrols: small groups walking the roads back and forth,
//  - ambushes: now and then, out in the wilds, a group waiting a little ahead of you.
//  - hordes: flanking packs, siege beasts and finally their three-phase boss.
//  - hunters: a wandering sub-boss (Rōnin Maldito, Hannya, Yama-uba, Shiden, Gōriki...)
//    appears on its own close to you, with a column of light and a roar, and comes straight for you.
//  - elemental temples: two waves at the gate, then the guardian in the courtyard.
//  - guardians: a sub-boss (kensei, tengu, oni del trueno) standing by many of the hidden chests,
//    and by the fire of some camps of the wilds: their chest stays sealed while the guardian lives.
// A group's oni only exist while you are near it; walk away and they vanish (keeping who is left),
// clear a camp and it stays empty for a while. Also: starting a new run, and slow healing out of combat.
import { northernSites, northernWaves } from './northern-bosses';
import { provinceAt, inNorth } from './frontier';
import { scene } from './renderer';
import { clearLordSites, updateLordSites } from './lord-sites';
import { realms, retinue, isRegional,lookOf } from './realms';
import { patrolPath } from './path-queries';
import { sanctums, TRAILS, ROADS as innerRoads } from './map';
import { altarDistance, inValley, GATE_Z, GATE_RADIUS, gatePost, northWidth } from './eclipse-valley';
import { isLegion, legion } from './legion';
import { shadowGuard } from './dungeon-waves';
import { HORDE_LORDS, valleyLord, bossCall, nextWave, pickHordeBoss, planHorde, planVillageHorde, type HordeBoss, type HordeMember } from './hordes';
import { lairPack, spreadSpawn } from './lair-packs';
import { enemies, spawnEnemy, despawn, ELITES, HUNTERS, KINDS, WILD_BOSSES, isBoss, isElite } from './enemies';
import { addVfxProp } from './vfx-art';
import { clearEnemyAttack } from './enemy-moves';
import { answerChallenge, inviteToDuel } from './errant-duel';
import { clearErrantMist, updateErrantMist } from './errant-mist';
import { burst, impactRing } from './fx';
import { skyFlash } from './special';
import { resetTravelers } from './travelers';
import { resetKi } from './ki';
import { resetPotions } from './potion';
import { clearCrescents, clearEnemyHazards, syncEventBoss } from './enemy-ai';
import { isLycaon } from './event-balance';
import { LYCAON_OUTSKIRTS, lycaonKind, lycaonSite } from './lycaon-roaming';
import { veiled } from './lycaon-veil';
import { advanceVisit, duelKind, planVisit } from './wezaemon-visit';
import { announceWezaemon, vanishWezaemon, warnDeparture } from './wezaemon-departure';
import { setSeal } from './temple-seal';
import { prepareTempleKnight } from './temple-knight';
import { templeArms, templeRoster, templeWaves } from './temple-trials';
import { collide, isFree, removeColliders } from './physics';
import { WORLD_R, inland, PLACES, TEMPLES, TEMPLE_PATHS, TORII_PATH, RIVER, place, inLake, lineDist, type P2 } from './map';
import * as THREE from 'three';
import { surfaceY, toWorld } from './structures';
import { CAMP_SPOTS, HIDDEN_CHESTS, POIS, WILDLIFE_SPOTS } from './landmarks';
import { chests, makeChest, removeChest, resetChests, updateLoot } from './loot';
import { resetScore, updateScore } from './score';
import { resetUpgrades } from './upgrades';
import { baseHp, foeRank } from './progression';
import { closeMenu, openMenu } from './menu';
import { resetBattle } from './battle';
import { showMsg } from './hud';
import { sfx, panOf } from './sfx';
import { resetSpecial } from './special';
import { resetCompanions } from './companions';
import { isTownLiberated, registerTownCamp, resetLiberation, type TownId } from './liberation';
import { activeWorldEvent, compassDir, resetWorldEvents } from './world-events';
import { pickRaidTarget, raidApproaches, RAID_JOIN, RAID_RESPONSE, RAID_WARNING } from './village-raids';
import { resetDungeon } from './dungeon';
import { encounterTier, marketDistance, REFUGE, SOUTH, START_POINT } from './market-villages';
import { player, state } from './state';
import { rnd } from './utils';
import type { Camp, Enemy, EnemyKind } from './types';

const SPAWN_R = 85;       // oni appear when you come this close to their group...
const DESPAWN_R = 130;    // ...and vanish beyond this (if they are not fighting you)
const RESPAWN = 240;      // seconds a cleared camp stays empty (and only while you are far away)
const SAFE_R = 75;
const BOSS_CAMPS = 0.28;  // extra chance that a camp of the wilds (past tier 0.3) is led by a boss
const BOSS_PATROLS = 0.65; // chance that a patrol away from the shrine (past tier 0.3) is led by a boss
const BOSS_AMBUSH = 0.35;  // chance that an ambush away from the shrine (past tier 0.35) is led by a boss
const MASS_ATTACK_LEASH = 65;
const SCAN_INTERVAL = 0.25;

export const camps: Camp[] = [];

/** a boss for a group of the wilds: the further out, the more of them can appear */
function pickBoss(tier: number): EnemyKind {
  const l = WILD_BOSSES.filter(([, t]) => tier >= t).map(([k]) => k);
  return l[Math.floor(Math.random() * l.length)];
}
/** who lives in a camp: specialists become more frequent further from the shrine */
function roster(size: number, tier: number, boss: boolean): EnemyKind[] {
  const pool: [EnemyKind, number][] = [
    ['oni', 3], ['ashigaru', 1.5 + tier * 2], ['arquero', tier > 0.25 ? 1 + tier * 2 : 0],
    ['bruto', tier > 0.45 ? tier * 2.2 : 0], ['escudero', tier > 0.2 ? 0.9 + tier : 0],
    ['acechador', tier > 0.27 ? 1.7 * tier + 0.4 : 0], ['hechicero', tier > 0.42 ? 1.5 * tier + 0.3 : 0],
    ['guadanero', tier > 0.19 ? 1 + tier : 0], ['piromante', tier > 0.36 ? 0.65 + tier : 0],
    ['verdugo', tier > 0.46 ? tier * 0.8 : 0],
    ['canPira', tier > .6 ? 1 : 0], ['polillaSepulcral', tier > .6 ? 1 : 0],
    ['golemBrasa', tier > .18 ? 1.19 : 0], ['golemAnima', tier > .26 ? .96 : 0],
    ['desollado', 1.5], ['arieteBasalto', tier > .22 ? 1.1 : 0], ['acolitoVelo', tier > .18 ? .85 : 0],
    ['espectro', tier > 0.51 ? tier * 1.5 : 0]
  ];
  const tot = pool.reduce((s, [, w]) => s + w, 0), out: EnemyKind[] = boss ? [pickBoss(tier)] : [];
  while (out.length < size) {
    let w = Math.random() * tot;
    for (const [k, kw] of pool) if ((w -= kw) < 0) { out.push(k); break; }
  }
  return out;
}

const REINFORCEMENTS: { kind: EnemyKind; rank: number; tier: number }[] = [
  { kind: 'duelista', rank: 1, tier: 0 },
  { kind: 'tambor', rank: 2, tier: 0.24 },
  { kind: 'sombra', rank: 2, tier: 0.2 },
  { kind: 'coloso', rank: 3, tier: 0.46 }
];

function prepareRoster(c: Camp) {
  // as in Diablo 4, only the level decides who joins the camp: buying a blade never calls in a coloso
  const threat = { rank: foeRank() };
  const previous = c.threat;
  // A squad that has taken casualties keeps its survivors and stats until it is cleared.
  if (previous && c.roster.length !== c.size) return;
  c.threat = threat;
  if (c.trial || c.northernWave || c.massAttack || previous?.rank === threat.rank || threat.rank === 0) return;

  c.roster = c.kinds.slice();
  if (c.wildlife) {
    if (c.wildlife === 'lobos' && threat.rank >= 2 && !c.roster.includes('loboAlfa') && !c.roster.includes('raiju')) c.roster[0] = 'loboAlfa';
    return;
  }
  const slots = c.roster.flatMap((kind, i) => kind === c.boss || kind === c.elite || KINDS[kind].creature ? [] : [i]);
  const pool = REINFORCEMENTS.filter(foe => foe.rank <= threat.rank && foe.tier <= c.tier && (foe.kind !== 'tambor' || c.size > 1));
  const count = threat.rank >= 2 && slots.length >= 3 ? 2 : 1;
  for (let n = 0; n < count && slots.length && pool.length; n++) {
    const chance = n === 0 ? 0.32 + threat.rank * 0.19 : 0.28 + (threat.rank - 2) * 0.22;
    if (Math.random() >= chance) break;
    const topRank = pool[pool.length - 1].rank;
    const choices = Math.random() < 0.55 ? pool.filter(foe => foe.rank === topRank) : pool;
    const foe = choices[Math.floor(Math.random() * choices.length)];
    const [slot] = slots.splice(Math.floor(Math.random() * slots.length), 1);
    c.roster[slot] = foe.kind;
    pool.splice(pool.indexOf(foe), 1);
  }
}
function makeCamp(x: number, z: number, kinds: EnemyKind[], r: number, extra: Partial<Camp> = {}): Camp {
  const tier = encounterTier(x, z, WORLD_R);
  return { x, z, r, leash: r + 18, size: kinds.length, boss: kinds.find(isBoss), elite: kinds.find(isElite), tier, kinds, roster: kinds.slice(), active: false, clearedAt: -1, ...extra };
}
/** which sub-boss guards a chest (the thunder oni only far from the shrine) */
const pickElite = (tier: number): EnemyKind => { const l = ELITES.filter(k => k !== 'raijin' || tier > 0.45); return l[Math.floor(Math.random() * l.length)]; };
const GUARD_MIN = SAFE_R + 45;   // no guardians this close to the shrine
/** a patrol is a squad, not a crowd: a captain (a guardian, or a boss far out) and one of each role,
 *  so every patrol has a shield in front, a long reach, someone shooting from afar and someone flanking */
function patrolRoster(n: number, tier: number, boss: boolean): EnemyKind[] {
  const roles: EnemyKind[][] = [
    ['escudero'],
    ['ashigaru', 'guadanero'],
    tier > 0.5 ? ['arquero', 'hechicero', 'piromante'] : tier > 0.35 ? ['arquero', 'hechicero'] : ['arquero'],
    tier > 0.4 ? ['acechador', 'sombra'] : ['acechador'],
    tier > 0.45 ? ['oni', 'bruto', 'duelista'] : ['oni', 'duelista']
  ];
  const out: EnemyKind[] = [boss ? pickBoss(tier) : pickElite(Math.max(0.3, tier))];
  for (let i = 0; out.length < n; i++) { const r = roles[i % roles.length]; out.push(r[Math.floor(Math.random() * r.length)]); }
  return out;
}
/** a free spot for a chest near a place's centre */
function chestSpot(x: number, z: number, r0: number, r1: number): [number, number, number] {
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * Math.PI * 2, d = rnd(r0, r1), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    if (isFree(cx, cz, 1.2) && !inLake(cx, cz, 2)) return [cx, cz, Math.atan2(x - cx, z - cz)];
  }
  return [x + r0, z, 0];
}

const patrolsByCamp = new WeakMap<Camp, ReturnType<typeof patrolPath>>();

// Replay the original encounter, including its scaling and summoned guards. Only the
// vault flag controls the portcullis. A rematch never survives leaving the arena.
export function nearEclipseAltar() {
  return state.playing && state.eclipseOpen && !state.dead && !state.inDungeon && !state.indoors
    && altarDistance(player.pos) < 3.5 && !enemies.some(e => e.kind === 'wezaemonOscuro');
}

export function openEclipseAltar() {
  openMenu({
    id: 'altar', title: 'Altar del Eclipse',
    sub: () => 'Wetzermon Oscuro · Señor del Eclipse · Nivel 130',
    rows: () => [
      { label: 'Volver a enfrentar a Wetzermon Oscuro', note: 'El paso seguirá abierto. Si te alejas, el duelo terminará.',
        act() {
          closeMenu();
          const camp = camps.find(c => c.eclipseGuard);
          if (!camp || !nearEclipseAltar()) return;
          camp.roster = camp.kinds.slice();
          camp.clearedAt = -1;
          activate(camp);
          const boss = enemies[enemies.length - 1];
          boss.g.rotation.y = Math.atan2(player.pos.x - camp.x, player.pos.z - camp.z);
          boss.state = 'chase';
          boss.t = 2.6;
          announceWezaemon(boss.g.position, true);
          showMsg('WETZERMON OSCURO · Revancha', 2);
        } },
      { label: 'Retirarse', act: closeMenu }
    ],
    foot: '↑ ↓ Elegir · E Confirmar · Esc Salir'
  });
}

function buildCamps() {
  // Offset bosses into their courtyards so they have room to move and telegraph their attacks.
  const TEMPLE_SITES = new Set(['pagoda', 'inari', 'torii']);
  const guarded: [string, EnemyKind[], P2?][] = [
    ['castillo', ['kuroCapitan', 'escudero', 'escudero', 'duelista', 'ashigaru', 'arquero', 'tambor'], [0, 24]],
    ['cementerio', ['jefe', 'hechicero', 'espectro', 'oni', 'acechador']],
    ['pagoda', ['tenguMayor', 'sombra', 'duelista', 'arquero', 'hechicero', 'escudero'], [0, 13]],
    ['inari', ['raijinMayor', 'coloso', 'tambor', 'bruto', 'hechicero', 'escudero'], [-2, -10]],
    ['campamento', ['shuten', 'ashigaru', 'acechador', 'escudero', 'arquero', 'bruto']],
    ['torii', ['yukiOnna', 'espectro', 'sombra', 'piromante', 'duelista', 'hechicero']]
  ];
  for (const [id, kinds, [dx, dz] = [0, 0]] of guarded) {
    const p = place(id), r = Math.min(24, p.r * 0.5);
    if (!TEMPLE_SITES.has(id)) kinds.push(...lairPack(kinds, Math.random()));
    const c = makeCamp(p.x + dx, p.z + dz, kinds, r, { name: p.name, templeGuard: TEMPLE_SITES.has(id) });
    const [cx, cz, ry] = chestSpot(c.x, c.z, 4, r * 0.8);
    c.chest = makeChest(cx, cz, ry, c.boss ? 'jefe' : 'guarida', c.tier, true);
    camps.push(c);
  }
  // Additional Castle Kuro outer siege squads defending the South Gate, West Barracks & East Forge Yard
  // (Señor Kuro and 3 more fortress bosses await inside the Keep!)
  const castlePl = place('castillo');
  const castleSquads: [string, EnemyKind[], P2, number][] = [
    ['Puerta Sur del Castillo Kuro', ['escudero', 'ashigaru', 'ashigaru', 'arquero', 'arquero', 'oni'], [0, 44], 12],
    ['Cuartel Oeste · Castillo Kuro', ['kensei', 'verdugo', 'sombra', 'escudero', 'arquero', 'oni'], [-28, 30], 12],
    ['Patio Este · Castillo Kuro', ['raijin', 'bruto', 'piromante', 'escudero', 'guadanero', 'tambor'], [28, 30], 12]
  ];
  for (const [name, kinds, [dx, dz], r] of castleSquads) {
    kinds.push(...lairPack(kinds, Math.random()));
    const c = makeCamp(castlePl.x + dx, castlePl.z + dz, kinds, r, { name });
    const [cx, cz, ry] = chestSpot(c.x, c.z, 3.5, Math.min(8, r * 0.65));
    c.chest = makeChest(cx, cz, ry, c.elite ? 'guardian' : 'guarida', c.tier, true);
    camps.push(c);
  }
  // Occupied towns: multiple squads + new bosses for the town liberation mini-missions (liberation.ts).
  const townSquads: [TownId, EnemyKind[], P2, number][] = [
    // Aldea de Kiri: 3 squads, led by the new Daimyō de los Huesos in the central square
    ['aldea', ['daimyoHueso', 'escudero', 'ashigaru', 'arquero', 'guadanero', 'duelista'], [0, 5], 15],
    ['aldea', ['escudero', 'oni', 'ashigaru', 'arquero', 'acechador'], [-24, 15], 12],
    ['aldea', ['kensei', 'oni', 'guadanero', 'hechicero', 'ashigaru'], [26, -14], 12],
    // Pueblo de Asagiri: 5 squads across the market square, gates and shrine, led by 2 new bosses
    ['pueblo', ['kagutsuchi', 'piromante', 'escudero', 'guadanero', 'duelista', 'arquero', 'oni'], [0, 6], 16],
    ['pueblo', ['escudero', 'ashigaru', 'arquero', 'acechador', 'oni', 'bruto'], [-76, 0], 12],
    ['pueblo', ['taikoDemonio', 'tambor', 'bruto', 'escudero', 'ashigaru', 'arquero'], [76, 0], 12],
    ['pueblo', ['tengu', 'acechador', 'sombra', 'arquero', 'oni', 'hechicero'], [0, 74], 12],
    ['pueblo', ['raijin', 'coloso', 'piromante', 'escudero', 'espectro', 'duelista'], [0, -74], 12]
  ];
  for (const [townId, kinds, [dx, dz], r] of townSquads) {
    const p = place(townId);
    if (!kinds.some(isBoss)) kinds.push(...lairPack(kinds, Math.random()));
    const c = makeCamp(p.x + dx, p.z + dz, kinds, r, { name: p.name, town: townId });
    const [cx, cz, ry] = chestSpot(c.x, c.z, 3.5, Math.min(9, r * 0.65));
    c.chest = makeChest(cx, cz, ry, c.boss ? 'jefe' : c.elite ? 'guardian' : 'guarida', c.tier, true);
    camps.push(c);
    registerTownCamp(c);
  }
  // the camps of the wilds, with their chest by the fire
  // (a third of the ones further out also have a guardian by the chest)
  for (const s of CAMP_SPOTS) {
    const boss = s.boss || (s.tier > 0.3 && Math.random() < BOSS_CAMPS);
    const kinds = roster(s.size + 2, s.tier, boss);
    kinds.push(...lairPack(kinds, Math.random(), s.tier));
    if (!boss && s.tier > 0.3 && Math.hypot(s.x, s.z) > GUARD_MIN && Math.random() < 0.33) kinds.push(pickElite(s.tier));
    const index=provinceAt(s.x,s.z);
    const c = makeCamp(s.x, s.z, index<0?kinds:retinue(index,s.size+3), s.r);
    c.chest = makeChest(s.chest[0], s.chest[1], s.chest[2], c.boss ? 'jefe' : c.elite ? 'guardian' : 'guarida', s.tier, true);
    camps.push(c);
  }
  // Start each patrol in a separate stretch so the extra squads don't all arrive together.
  for (const road of innerRoads.concat(TRAILS)) {
    if (road === TORII_PATH || TEMPLE_PATHS.includes(road)) continue;
    // Turn the southern patrols around before they reach the starting village.
    const route = road === TRAILS[6] ? road.pts.filter(([x,z])=>marketDistance(x,z)>SAFE_R+20) : road.pts;
    const path = patrolPath(route), len = path.length;
    const patrols = Math.min(4, Math.ceil(len / 210));
    for (let k = 0; k < patrols; k++) {
      const distance = (k + rnd(.25, .75)) * len / patrols;
      const t0 = Math.random() < .5 ? distance : 2 * len - distance;
      const start = { x: 0, z: 0 };
      path.sample(t0, start);
      const { x, z } = start;
      const tier = encounterTier(x, z, WORLD_R);
      const boss = tier > 0.3 && Math.random() < BOSS_PATROLS;
      const index=provinceAt(x,z);
      const c = makeCamp(x, z, index<0?patrolRoster(5 + Math.floor(Math.random() * 2), Math.max(0.3, tier), boss):retinue(index,5), 9, { route, routeT: t0 });
      patrolsByCamp.set(c, path); camps.push(c);
    }
  }
  // hidden chests: half of those out in the wilds have a guardian (with an escort, far out)
  for (const [x, z, ry] of HIDDEN_CHESTS) {
    const tier = encounterTier(x, z, WORLD_R);
    if (marketDistance(x, z) < GUARD_MIN || Math.random() > 0.5) { makeChest(x, z, ry, 'oculto', tier, false); continue; }
    const escort = tier > 0.7 ? 3 : tier > 0.45 ? 2 : 1;
    const index=provinceAt(x,z);
    const c = makeCamp(x, z, index<0?[pickElite(tier), ...roster(escort, tier, false)]:retinue(index,4), 8);
    c.chest = makeChest(x, z, ry, 'guardian', tier, true);
    camps.push(c);
  }
  for (const place of TEMPLES) {
    const [x,z] = toWorld(place.x,place.z,place.facing,0,17);
    const waves = templeWaves(place), kinds = waves.flat();
    camps.push(makeCamp(x,z,kinds,10,{
      name: place.name, technique: place.technique, templeGuard: true, leash: 38,
      trial: { place, wave: 0, reserves: kinds.length - waves[0].length }
    }));
  }
  for (const { x, z, r, wildlife } of WILDLIFE_SPOTS) {
    let kinds: EnemyKind[];
    if (wildlife === 'lobos') {
      const far = Math.hypot(x, z) > WORLD_R * 0.42;
      kinds = Array.from({ length: far ? 5 : 3 + Math.floor(Math.random() * 2) }, (_, i) => far && i === 0 ? (Math.hypot(x,z) > WORLD_R * 0.63 ? 'raiju' : 'loboAlfa') : 'lobo');
    } else if (wildlife === 'oso') kinds = ['oso'];
    else if (wildlife === 'jabalies') kinds = Math.random() < 0.65 ? ['jabali', 'jabali'] : ['jabali', 'jabali', 'jabali'];
    else if (wildlife === 'escorpiones') kinds = Math.random() < 0.55 ? ['escorpion', 'escorpion'] : ['escorpion', 'escorpion', 'escorpion'];
    else kinds = ['arana', 'arana'];
    camps.push(makeCamp(x, z, kinds, r, { wildlife }));
  }
  for(const {x,z,i,ry} of sanctums){
    const r=realms[i];
    const c=makeCamp(x,z,[...r.ids],12,{name:r.temple,leash:42});
    c.chest=makeChest(x-9*Math.sin(ry),z-9*Math.cos(ry),ry,'jefe',1,true);
    camps.push(c);
  }
  camps.push(makeCamp(gatePost.x, gatePost.z, ['wezaemonOscuro'], 2, {
    eclipseGuard: true, leash: 18, name: 'Guardián del Paso del Eclipse',
    // Enma and Yuki inherit this camp only when summoned at the gate.
    combatScale: { hp: .8, damage: 1 }
  }));
  const nest = place('aerie');
  camps.push(makeCamp(nest.x, nest.z, ['grifo'], 9, { name: nest.name, leash: 33 }));
  const wardens: [number, number, EnemyKind[]][] = [
    [-85, -1333, ['velaria', 'polillaSepulcral', 'polillaSepulcral', 'polillaSepulcral']],
    [85, -1333, ['ormun', 'canPira', 'canPira', 'canPira']],
    [0, -1350, ['saurel', 'penitente', 'penitente', 'polillaSepulcral', 'canPira']]
  ];
  for (const [x, z, kinds] of wardens) {
    const c = makeCamp(x, z, kinds, 12);
    c.chest = makeChest(x || 2.83, z - 8, 0, c.boss ? 'jefe' : 'guardian', 1, true);
    camps.push(c);
  }
  // Append after existing chests to preserve saved chest indices.
  for (const {kind, name, x, z, facing} of northernSites) {
    const c = makeCamp(x, z, [kind, ...northernWaves[kind][0]], 12, {name, leash:38, northernWave:1});
    c.chest = makeChest(x-11*Math.sin(facing), z-11*Math.cos(facing), facing, 'jefe', 1, true);
    camps.push(c);
  }
}

function activate(c: Camp) {
  prepareRoster(c);
  c.active = true;
  if (c.eclipseGuard) {
    spawnEnemy(c, 'wezaemonOscuro', c.x, c.z);
    const guard = enemies[enemies.length - 1];
    guard.g.rotation.y = 0;
    syncEventBoss(guard);
    return;
  }
  const placed: { x: number; z: number }[] = [];
  const orientation = c.wildlife ? Math.random() * Math.PI * 2 : 0;
  if (c.trial) prepareTempleKnight(templeArms[c.trial.place.technique]);
  for (const [index, kind] of templeRoster(c).entries()) {
    if (c.trial) {
      const {place, wave} = c.trial;
      // Three staggered ranks between the lamps, clear of the master's seal.
      const row = Math.floor(index/3), side = index%3-1;
      const [x,z] = toWorld(place.x,place.z,place.facing,
        kind === c.boss ? 0 : 2.45*side + (row%2 ? .48 : 0), kind === c.boss ? 14 : 20-row*2.55);
      spawnEnemy(c,kind,x,z);
      const guard = enemies[enemies.length-1];
      guard.g.rotation.y = place.facing;
      guard.t = 2;
      if (wave && Math.hypot(player.pos.x-c.x,player.pos.z-c.z) < c.leash) {
        guard.state = 'chase';
        guard.t = .85 + index*.09;
        burst(guard.g.position, KINDS[c.boss!].boss!.aura, kind === c.boss ? 64 : 12, 3, .13);
      }
      continue;
    }
    // a free spot around the camp's centre (a guardian: right beside its chest)
    const guard = isElite(kind) && c.chest, ox = guard ? c.chest!.x : c.x, oz = guard ? c.chest!.z : c.z;
    const p = spreadSpawn(placed, k => {
      const a = c.wildlife ? orientation + index / c.roster.length * Math.PI * 2 + rnd(-0.32, 0.32) * k : Math.random() * Math.PI * 2;
      const r = guard ? rnd(1.6, 2.6) : kind === c.boss ? rnd(0, 3) : rnd(2.5, c.r * 0.7);
      const point = { x: ox + Math.cos(a) * r, z: oz + Math.sin(a) * r };
      collide(point, 0.6);
      return point;
    }, (x, z) => isFree(x, z, 1) && !inLake(x, z, 2));
    spawnEnemy(c, kind, p.x, p.z);
    if (kind === 'xiakeMaldito' || (c.northernWave && kind === c.boss)) syncEventBoss(enemies[enemies.length-1]);
    if (kind === 'grifo') {
      const guard=enemies[enemies.length-1];
      guard.g.rotation.y=.32;
      guard.t=8;
    }
  }
}
function deactivate(c: Camp) {
  c.active = false;
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].camp === c) { despawn(enemies[i]); enemies.splice(i, 1); }
  if (c.temp) camps.splice(camps.indexOf(c), 1);
}

function restoreOccupation(c: Camp) {
  c.roster = c.kinds.slice();
  c.threat = undefined;
  if (c.trial) {
    setSeal(c.trial.place,true);
    c.trial.wave = 0;
    c.trial.reserves = c.size - templeWaves(c.trial.place)[0].length;
  }
  c.clearedAt = -1;
  if (c.northernWave) c.northernWave = 1;
}

/** places and corners already visited this run (discovering one gives points: see minimap.ts) */
export const discovered = new Set<string>();
export const placeCount = () => PLACES.length + POIS.length;

export function reset() {
  resetTravelers();
  clearLordSites();
  clearErrantMist();
  for (const e of enemies) despawn(e);
  enemies.length = 0; clearEnemyHazards();
  clearLunarChest();
  lycaonT = rnd(12, 30);
  lycaonReadyAt = 0;
  if (!camps.length) buildCamps();
  for (let i = camps.length - 1; i >= 0; i--) if (camps[i].temp) camps.splice(i, 1);
  for (const c of camps) { c.active = false; restoreOccupation(c); }
  resetChests(); resetUpgrades();
  Object.assign(player, { hp: baseHp(), maxHp: baseHp(), attackT: -1, combo: 0, dashT: 0, dashCd: 0, invuln: 1, snareT: 0, stunT: 0, jumpY: 0, vy: 0, jumpBuf: 0, landT: 0, airDashUsed: false });
  Object.assign(player, { face: Math.PI, moving: 0, rushing: false, melee: false, orbCast: null, lastAttackEnd: -9 });
  Object.assign(state, { deathTime: 0, photo: false, bigMap: false, indoors: false, prompt: '', shake: 0, hitStop: 0 });
  player.pos.set(START_POINT.x, START_POINT.y, START_POINT.z); state.yaw = 0; state.dead = false; state.lastHurt = -99; state.chests = 0;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('grifo')) {
    const {x,z}=place('aerie');
    player.pos.set(x,surfaceY(x,z+24),z+24);
    player.face=Math.PI;
  }
  resetSpecial();
  resetKi(); resetPotions();
  resetCompanions();
  resetBattle();
  resetScore();
  resetLiberation();
  resetWorldEvents();
  raid = undefined;
  lastVillage = undefined;
  raidTimer = rnd(45, 75);
  resetDungeon();
  discovered.clear(); discovered.add(SOUTH.id);
  if (state.eclipseOpen && state.refugeFound) discovered.add(REFUGE.id);
  wezaemonT = rnd(36, 78);
  ambushT = rnd(20, 35);
  massAttackT = rnd(...HORDE_FIRST); lastHorde = undefined;
  hunterT = rnd(HUNTER_FIRST[0], HUNTER_FIRST[1]); lastHunter = undefined;
}

// ------------------------------------------------------------ ambushes
let ambushT = 40;
function tryAmbush() {
  const px = player.pos.x, pz = player.pos.z, d0 = marketDistance(px, pz);
  if (d0 < SAFE_R + 40 || player.moving < 0.5) return false;
  if (camps.some(c => c.roster.length && Math.hypot(c.x - px, c.z - pz) < 45)) return false;   // there is a camp around already
  if (PLACES.some(p => p.flat > 0 && Math.hypot(p.x - px, p.z - pz) < p.r + 20)) return false;
  // a little ahead of where you are heading, off to one side
  const a = player.face + rnd(-0.7, 0.7), dist = rnd(26, 34), x = px + Math.sin(a) * dist, z = pz + Math.cos(a) * dist;
  if (inland(x, z) < 20 || inLake(x, z, 4) || lineDist(x, z, RIVER) < 8) return false;
  const tier = encounterTier(x, z, WORLD_R);
  const boss = tier > 0.35 && Math.random() < BOSS_AMBUSH;
  const index=provinceAt(x,z);
  const c = makeCamp(x,z,index<0?roster(4+Math.floor(Math.random()*(1+tier*2)),tier,boss):retinue(index,6),9,{temp:true});
  camps.push(c); activate(c);
  if (Math.random() < 0.5) {   // half of them have already seen you
    for (const e of enemies) if (e.camp === c) e.state = 'chase';
    sfx.foe(c.boss ?? c.roster[0], 'alert', panOf(x, z), !!c.boss); showMsg('¡ EMBOSCADA !', 1.4);
  }
  return true;
}

// ------------------------------------------------------------ mass attacks
// Seconds of movement in the wilds, outside combat.
const HORDE_FIRST = [10, 15] as const;
const HORDE_EVERY = [25, 38] as const;
const HORDE_RETRY = [1.5, 3] as const;
let massAttackT: number = HORDE_FIRST[1], lastHorde: HordeBoss | undefined;
function releaseWave(c: Camp, dt: number) {
  const h = c.massAttack!;
  const wave = nextWave(h, c.roster.length, dt);
  if (!wave) return;
  // Every wave fights a little better than the last: shorter wind-ups and rests.
  spawnPack(c, localWave(c,wave), h.released * 5, 1 - .06 * (h.released - 1));
  const final = h.released === h.waves.length;
  if (c.villageRaid) {
    sfx.waveStart(final);
    const line = final ? raidBossNames(c) : ['¡La horda ha llegado!', '¡Atacan los flancos!', '¡Llegan los arietes!', '¡Avanza la guardia de los jefes!'][h.released - 1];
    showMsg(`DEFENSA · ${c.name}\n${line} · Oleada ${h.released}/${h.waves.length}`, 2.2);
    return;
  }
  const i=provinceAt(c.x,c.z);
  const name = i<0?HORDE_LORDS[h.boss].host:realms[i].temple;
  const own = HORDE_LORDS[h.boss].own;
  const lines = i>=0?['¡Avanza la guardia!', '¡Llega la segunda línea!', '¡Se acerca el guardián!']:h.boss === 'kharven' ? ['¡Los segadores abren la marcha!', '¡Avanzan las lanzas de la fosa!', '¡Se acerca el Carnicero de Bronce!']
    : h.boss === 'naevira' ? ['¡Las arpías caen del cielo!', '¡Llegan los segadores!', '¡Las lamias anuncian a su reina!']
    : h.boss === 'iron' ? ['¡Marcha la guardia de Iron!', '¡Las lanzas cierran el paso!', '¡Se acerca el Baluarte del Abismo!']
    : h.boss === 'mordrath' ? ['¡Despiertan los gólems de escoria!', '¡Las ánimas se unen a la marcha!', '¡La fragua se abre bajo tus pies!']
    : own === 'arana' ? ['¡Te rodean las arañas!', '¡Otra camada desciende del nido!', '¡Las arañas cierran el cerco!']
    : own === 'escorpion' ? ['¡Te rodean los escorpiones!', '¡Más escorpiones salen de la tierra!', '¡Los aguijones cierran el cerco!']
    : ['¡Te rodean los desollados!', '¡Llegan los arietes y los acólitos!', '¡La vanguardia de élite cierra el cerco!'];
  sfx.waveStart(final);
  const line = final ? KINDS[c.boss!].name : h.released === 3 ? '¡Llegan refuerzos por los flancos!' : lines[Math.min(h.released - 1, 2)];
  showMsg(`${name} · ${h.released}/${h.waves.length}\n${line}`, 2.35);
}

/** The boss howls for another pack while it lives (hordes.ts bossCall). */
function callPack(c: Camp, dt: number) {
  const h = c.massAttack!;
  const lord = enemies.find(e => e.camp === c && e.kind === c.boss && e.hp > 0);
  if (!lord || lord.state === 'idle' || lord.state === 'return') return;
  const escorts = enemies.filter(e => e.camp === c && e !== lord && e.hp > 0).length;
  const pack = bossCall(h, escorts, lord.phase ?? 1, dt);
  if (!pack) return;
  const local=localWave(c,pack);
  c.roster.push(...local);
  spawnPack(c, local, h.called * 3, .88);
  sfx.foe(lord.kind, 'alert', panOf(lord.g.position.x, lord.g.position.z), true);
  showMsg(`${KINDS[c.boss!].name.split(',')[0].toUpperCase()} LLAMA A LA HORDA\n+${pack.length} enemigos`, 1.6);
}

function localWave(c:Camp,wave:HordeMember[]):EnemyKind[]{
  if (c.villageRaid) return wave;
  const i=provinceAt(c.x,c.z);
  if(i<0)return wave;
  const squad=retinue(i,wave.length);
  return wave.map((k,j)=>isBoss(k)?realms[i].ids[0]:squad[j]);
}
function spawnPack(c: Camp, kinds: EnemyKind[], rotate: number, tempo: number) {
  const h = c.massAttack!;
  const px = player.pos.x, pz = player.pos.z;
  // The ring was vetted before committing the encounter. Rotate the flanks
  // and prefer clear approaches if the player has since moved to one side.
  const offset = rotate % h.spots.length;
  const spots = h.spots.slice(offset).concat(h.spots.slice(0, offset));
  const previous = enemies.filter(e => e.camp === c);
  const clearance = ([x,z]: P2) => Math.min(Math.hypot(px-x,pz-z)/12,
    ...previous.map(e => Math.hypot(e.g.position.x-x,e.g.position.z-z)/3));
  const available = spots.map(at => ({ at, score: Math.min(1,clearance(at)) })).sort((a,b) => b.score-a.score);
  if (kinds[0] === 'iron') {
    // Form the escort on the same flank, using only the cleared spawn points.
    const [bx, bz] = available[0].at;
    const distance = ([x,z]: P2) => Math.hypot(x-bx,z-bz);
    available.sort((a,b) => b.score-a.score || distance(a.at)-distance(b.at));
  }
  for (const [i, kind] of kinds.entries()) {
    const [x,z] = available[i % available.length].at;
    spawnEnemy(c, kind, x, z);
    const enemy = enemies[enemies.length - 1];
    enemy.g.rotation.y = Math.atan2(px-x, pz-z);
    enemy.state = 'chase';
    enemy.t = rnd(.65,1.35) + i*.1;
    const boss = KINDS[kind].boss;
    if (boss) syncEventBoss(enemy);
    else enemy.tempo = (enemy.tempo ?? 1) * tempo;
    const tint = kind === 'guardiaSombra' || kind === 'lanceroSombra' ? 0xc177ff : isRegional(kind)?lookOf(kind).realm.aura:isLegion(kind) ? legion[kind].aura : boss?.aura ?? (kind === 'arana' || kind === 'escorpion' ? HORDE_LORDS[h.boss].aura : kind === 'golemAnima' || kind === 'acolitoVelo' ? 0x58ffea : 0xff722a);
    burst(enemy.g.position, tint, boss ? 75 : 12, boss ? 6 : 3, .12);
    if (boss) {
      impactRing(enemy.g.position, tint, 5);
      sfx.foe(kind, 'alert', panOf(x, z), true);
    }
  }
}

function tryMassAttack(px: number, pz: number) {
  if (raid || activeWorldEvent()?.fighting) return false;
  if (camps.some(c => c.roster.length && (c.massAttack || Math.hypot(c.x - px, c.z - pz) < (c.worldEvent ? 95 : 50)))) return false;
  const nearbyPlaces = PLACES.filter(p => p.flat > 0 && Math.hypot(p.x - px, p.z - pz) < p.r + 30);
  if (nearbyPlaces.some(p => Math.hypot(p.x - px, p.z - pz) < p.r + 15)) return false;

  const tier = encounterTier(px, pz, WORLD_R);
  const valley=state.eclipseOpen && inValley(px,pz);
  if(valley && northWidth(GATE_Z-pz)-Math.abs(px)<28)return false;
  const boss = valley ? valleyLord(lastHorde, Math.random()) : pickHordeBoss(tier, lastHorde, Math.random());
  const horde = planHorde(tier, foeRank(), boss);
  const count = Math.max(...horde.waves.map(w => w.length)) + 5;
  const spots: P2[] = [];
  const angle = rnd(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const flank = angle + (i % 3) * Math.PI * 2 / 3;
    for (let attempt = 0; attempt < 18; attempt++) {
      const a = flank + rnd(-.98, .98) + (attempt > 8 ? rnd(-Math.PI, Math.PI) : 0), distance = rnd(16, 29);
      const x = px + Math.sin(a) * distance, z = pz + Math.cos(a) * distance;
      const outside = valley ? !inValley(x,z) || Math.abs(x)>northWidth(GATE_Z-z)-3 : inland(x,z)<6;
      if (outside || inLake(x, z, 3) || lineDist(x, z, RIVER) < RIVER.width / 2 + 3) continue;
      if (nearbyPlaces.some(p => Math.hypot(p.x - x, p.z - z) < p.r) || !isFree(x, z, 1.3)) continue;
      if (Math.abs(surfaceY(x,z)-surfaceY(px,pz)) > 4) continue;
      if (spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 3.2)) continue;
      const point = { x, z };
      collide(point, 0.7);
      if (point.x !== x || point.z !== z) continue;
      spots.push([x, z]);
      break;
    }
    if (spots.length <= i) return false;
  }

  horde.spots = spots;
  lastHorde = boss;
  const camp = makeCamp(px, pz, horde.waves.flat(), 10, {
    temp: true, massAttack: horde, active: true, leash: MASS_ATTACK_LEASH
  });
  const index=provinceAt(px,pz);
  if(index>=0){
    camp.kinds=horde.waves.flatMap(w=>localWave(camp,w));
    camp.roster=camp.kinds.slice();camp.boss=realms[index].ids[0];
  }
  prepareRoster(camp);
  camps.push(camp);
  releaseWave(camp, 0);
  return true;
}

// ------------------------------------------------------------ village defenses
// A distant raid starts on the deadline. Like occupation camps, it only
// needs enemy models and combat AI once the player reaches the village.
let raid: { camp: Camp; warning: number; response: number } | undefined;
let lastVillage: string | undefined;
let raidTimer = 0;
export const villageRaidPending = () => !!raid;

function raidBossNames(c: Camp) {
  return [c.boss!, c.villageRaid!.second].filter(k => c.roster.includes(k))
    .map(k => KINDS[k].name.split(',')[0]).join(' y ');
}

export function villageRaidStatus() {
  if (!raid || state.inDungeon || state.dead || !state.playing) return;
  const { camp: c, warning, response } = raid;
  const dx = c.x - player.pos.x, dz = c.z - player.pos.z;
  const dist = Math.hypot(dx, dz);
  return {
    name: c.name!, x: c.x, z: c.z, kanji: '⚔', colorHex: warning > 0 ? '#ffbf64' : '#ff7864',
    warning: Math.ceil(warning), response: Math.ceil(response), fighting: c.active,
    compass: compassDir(dx, dz), dist: Math.round(dist), nearby: dist <= RAID_JOIN,
    bosses: raidBossNames(c), bossesLeft: Number(c.roster.includes(c.boss!)) + Number(c.roster.includes(c.villageRaid!.second)),
    remaining: c.roster.length
  };
}

function announceRaid() {
  const target = pickRaidTarget(lastVillage);
  if (!target) return false;
  const { horde, second } = planVillageHorde(foeRank(), Math.random());
  const count = Math.max(...horde.waves.map(w => w.length));
  horde.spots = raidApproaches(target, count + 5);
  if (horde.spots.length < count) return false;
  const camp = makeCamp(target.x, target.z, horde.waves.flat(), 10, {
    name: target.name, temp: true, massAttack: horde, leash: MASS_ATTACK_LEASH,
    villageRaid: { id: target.id, second }
  });
  prepareRoster(camp);
  raid = { camp, warning: RAID_WARNING, response: RAID_RESPONSE };
  lastVillage = target.id;
  sfx.warn();
  showMsg(`⚠ ${target.name} ⚠\nLa horda atacará en ${RAID_WARNING} segundos con dos jefes\nN · Abre el mapa para ir en ayuda`, 3);
  return true;
}

function endRaid(message?: string) {
  const c = raid!.camp;
  if (camps.includes(c)) deactivate(c);
  raid = undefined;
  raidTimer = rnd(120, 200);
  if (message) showMsg(`${c.name}\n${message}`, 2.4);
}

function updateVillageRaid(dt: number, elapsed: number) {
  if (!raid) {
    if ((raidTimer -= elapsed) > 0 || state.indoors || state.bigMap || veiled) return;
    // Once due, retry at most once per second during other battles.
    raidTimer = 1;
    if (activeWorldEvent()) return;
    if (enemies.some(e => e.errant || (e.state !== 'idle' && e.state !== 'return'))
      || camps.some(c => c.active && (c.massAttack || c.hunter || c.wezaemonVisit))) return;
    if (!announceRaid()) raidTimer = 5;
    return;
  }
  const c = raid.camp;
  if (!c.roster.length) return endRaid(); // campCleared already awarded the victory
  const distance = Math.hypot(player.pos.x - c.x, player.pos.z - c.z);
  if (c.active) {
    if (distance > c.leash + 4) return endRaid('Te retiraste de la defensa');
    if (c.massAttack!.reserves) releaseWave(c, dt);
    return;
  }
  if (raid.warning > 0) {
    const before = raid.warning;
    raid.warning = Math.max(0, before - elapsed);
    if (raid.warning > 0) {
      if (before > 5 && raid.warning <= 5) sfx.warn();
      return;
    }
    camps.push(c);
    if (distance > RAID_JOIN) {
      sfx.waveStart(true);
      showMsg(`⚠ ${c.name} BAJO ATAQUE ⚠\nN · Aún puedes ir en ayuda`, 2.5);
    }
  } else if ((raid.response -= elapsed) <= 0) {
    return endRaid('La horda saqueó la aldea y se retiró');
  }
  if (distance <= RAID_JOIN) {
    c.active = true;
    releaseWave(c, 0);
  }
}

// ------------------------------------------------------------ Lycaon, roaming the outskirts
let lycaonT = rnd(12, 30), lycaonReadyAt = 0;
let lunarChest: Camp['chest'];
const lunarOwner = Symbol('lycaon-chest');

function clearLunarChest() {
  if (!lunarChest) return;
  removeChest(lunarChest);
  removeColliders(lunarOwner);
  lunarChest = undefined;
}

function tryLycaon(px: number, pz: number, kind: EnemyKind = lycaonKind(Math.random(), state.defeatedBosses.includes('lycaon'))) {
  const supreme = kind === 'lycaonSupremo';
  const event = activeWorldEvent();
  if (event && (event.fighting || event.dist < 120)) return false;
  if (camps.some(c => c.active && (c.wezaemonVisit || c.hunter))) return false;
  const spot = lycaonSite(px, pz, player.face, WORLD_R, (x,z) => {
    if (!isFree(x,z,supreme ? 6.5 : 4.5) || inLake(x,z,14) || lineDist(x,z,RIVER) < RIVER.width/2+14) return false;
    if (PLACES.some(p => p.flat > 0 && Math.hypot(x-p.x,z-p.z) < p.r+32)) return false;
    if (camps.some(c => c.roster.length && Math.hypot(x-c.x,z-c.z) < c.r+34)) return false;
    const y = surfaceY(x,z);
    if (Math.abs(y-surfaceY(px,pz)) > 6) return false;
    for (const dir of [-1,1]) {
      if (Math.abs(surfaceY(x+dir*7,z)-y) > 2 || Math.abs(surfaceY(x,z+dir*7)-y) > 2) return false;
    }
    return !!lunarChest || isFree(x,z-9,1.5);
  }, Math.random, inland);
  if (!spot) return false;
  const { x, z } = spot;
  const den = makeCamp(x,z,[kind],supreme ? 22 : 18,{ name:supreme ? 'Cacería Suprema' : 'Cacería del Eclipse', active:true, temp:true });
  // A chest already earned stays where the fight ended, one per run.
  if (!lunarChest) den.chest = lunarChest = makeChest(x,z-9,0,'jefe',den.tier,true,lunarOwner);
  camps.push(den);
  spawnEnemy(den,kind,x,z);
  const wolf = enemies[enemies.length-1];
  syncEventBoss(wolf);
  wolf.g.rotation.y = Math.atan2(px-x,pz-z);
  sfx.howl(panOf(x,z));
  showMsg(`${supreme ? 'LYCAON SUPREMO' : 'LYCAON'}  ·  RANGO ${supreme ? 'S++' : 'S'}\nUn aullido en la periferia · ${compassDir(x-px,z-pz)} · ${Math.round(Math.hypot(x-px,z-pz))} m`, 4);
  return true;
}

// ------------------------------------------------------------ Wezaemon's wandering duel
let wezaemonT = 60;
function tryWezaemon(px: number, pz: number) {
  const event = activeWorldEvent();
  if (event && (event.fighting || event.dist < 95)) return false;
  if (camps.some(c => c.roster.length && (c.wezaemonVisit || (c.hunter && c.active)
    || Math.hypot(c.x - px, c.z - pz) < 38))) return false;
  if (PLACES.some(p => p.flat > 0 && Math.hypot(p.x - px, p.z - pz) < p.r + 22)) return false;
  for (let i = 0; i < 14; i++) {
    const a = player.face + rnd(-1.15, 1.15), dist = rnd(16, 21);
    const x = px + Math.sin(a) * dist, z = pz + Math.cos(a) * dist;
    if (inland(x, z) < 15 || inLake(x, z, 5) || lineDist(x, z, RIVER) < RIVER.width / 2 + 5) continue;
    if (!isFree(x, z, 2) || Math.abs(surfaceY(x, z) - surfaceY(px, pz)) > 3) continue;
    if (inNorth(x, z) !== inNorth(px, pz) || Math.hypot(x, z - GATE_Z) <= GATE_RADIUS) continue;
    const kind = duelKind(Math.random(), state.eclipseOpen), dark = kind === 'wezaemonOscuro';
    const c = makeCamp(x, z, [kind], 12, {
      active: true, temp: true, leash: 58, name: dark ? 'Duelo de Wetzermon Oscuro' : 'Duelo de Wetzermon',
      wezaemonVisit: planVisit(Math.random(), Math.random(), dark)
    });
    prepareRoster(c);
    camps.push(c);
    spawnEnemy(c, kind, x, z);
    const boss = enemies[enemies.length - 1];
    boss.g.rotation.y = Math.atan2(px - x, pz - z);
    syncEventBoss(boss);
    boss.state = 'chase';
    boss.t = 2.6;
    announceWezaemon(boss.g.position, dark);
    showMsg(dark ? '☾ WETZERMON OSCURO  ·  RANGO S++\nEl Señor del Eclipse te desafía'
      : '⚡ WETZERMON  ·  RANGO S\nEl Guardián del Trueno te desafía', 2.6);
    return true;
  }
  return false;
}

/** A retreat transfers the body to VFX without invoking kill(), loot or a camp victory. */
function updateDuel(camp: Camp, dt: number) {
  const index = enemies.findIndex(e => e.camp === camp && !e.eclipseMaster);
  if (index < 0) return true; // interrupted by a dungeon transition
  const boss = enemies[index];
  if (boss.hp <= 0 || state.dead) return false;
  const fled = boss.state === 'return' || (boss.kind === 'wezaemonOscuro' && boss.state === 'idle'
    && Math.hypot(player.pos.x - camp.x, player.pos.z - camp.z) > camp.leash + 4);
  const busy = !!boss.attack || boss.strikeT > 0 || (boss.dazedT ?? 0) > 0;
  const action = advanceVisit(camp.wezaemonVisit!, dt, boss.hp, busy);
  if (!fled && action !== 'depart') {
    if (action === 'warn') {
      warnDeparture(boss.g.position);
      showMsg('⚡ Wetzermon prepara su retirada', 3);
    }
    return false;
  }
  clearCrescents(boss);
  despawn(boss, true);
  enemies.splice(index, 1);
  vanishWezaemon(boss);
  showMsg(boss.kind === 'wezaemonOscuro' ? 'Wetzermon Oscuro se ha desvanecido entre las sombras' : 'Wetzermon se ha desvanecido en la tormenta', 2.4);
  return true;
}

// ------------------------------------------------------------ wandering sub-bosses
const HUNTER_FIRST: [number, number] = [35, 55];
const HUNTER_EVERY: [number, number] = [65, 105];
let hunterT = HUNTER_FIRST[1], lastHunter: EnemyKind | undefined;
/** a sub-boss appears on its own near you (out of sight, never too close) and comes straight for you */
function tryHunter() {
  const px = player.pos.x, pz = player.pos.z;
  if (marketDistance(px, pz) < SAFE_R + 30) return false;
  if (camps.some(c => c.hunter && c.active && enemies.some(e => e.camp === c))) return false;   // one at a time
  if (PLACES.some(p => p.flat > 0 && Math.hypot(p.x - px, p.z - pz) < p.r + 10)) return false;
  for (let k = 0; k < 10; k++) {
    // to one side or behind you: you hear it before you see it
    const a = player.face + Math.PI * rnd(0.45, 1.55), dist = rnd(17, 23), x = px + Math.sin(a) * dist, z = pz + Math.cos(a) * dist;
    if (inland(x, z) < 20 || inLake(x, z, 3) || lineDist(x, z, RIVER) < 6 || !isFree(x, z, 1.4)) continue;
    const tier = encounterTier(x, z, WORLD_R);
    const pool = HUNTERS.filter(([kind, t]) => tier >= t && kind !== lastHunter).map(([kind]) => kind);
    // Only in the open world. The shared HUNTERS list also fills dungeon rooms.
    if (lastHunter !== 'xiakeMaldito') pool.push('xiakeMaldito');
    const kind = pool[Math.floor(Math.random() * pool.length)] ?? HUNTERS[0][0];
    lastHunter = kind;
    // alone near the shrine; further out, with one or two of its followers
    const escort = kind === 'xiakeMaldito' ? 0 : tier > 0.6 ? 2 : tier > 0.35 ? 1 : 0;
    const followers = kind === 'shidenNeon' ? shadowGuard(tier > .6 ? 6 : 4) : roster(escort, tier, false);
    if (escort && (kind === 'dargoth' || kind === 'ossyra')) followers[0] = kind === 'dargoth' ? 'golemBrasa' : 'golemAnima';
    const c = makeCamp(x, z, [kind, ...followers], 6, { temp: true, hunter: true });
    c.leash = 70;   // it hunts: it follows you much further than a camp would
    camps.push(c); activate(c);
    if (kind === 'xiakeMaldito') return true;
    for (const e of enemies) if (e.camp === c) { e.state = 'chase'; e.t = rnd(0.6, 1.0); }
    const aura = KINDS[kind].elite?.aura ?? 0xff3020, at = new THREE.Vector3(x, surfaceY(x, z) + 1.2, z);
    burst(at, aura, 140, 9, 0.18); burst(at, 0x111111, 60, 5, 0.22);
    impactRing(at.setY(at.y - 1.1), aura, 7);
    skyFlash(0.3); state.shake = Math.max(state.shake, 0.45);
    sfx.foe(kind, 'alert', panOf(x, z), true); sfx.waveStart(true);
    const warning = kind === 'shidenNeon' ? '¡Su guardia de neón te rodea!' : 'un subjefe errante te ha encontrado';
    showMsg(`¡ ${KINDS[kind].name.toUpperCase()} !\n${warning}`, 2.6);
    return true;
  }
  return false;
}

function updateErrant(foe: Enemy) {
  const at = foe.g.position;
  const d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
  if (foe.errant === 'passing') {
    if (d > 32) { deactivate(foe.camp); return; }
    if (foe.t <= 0 || Math.hypot(foe.wander.x - at.x, foe.wander.z - at.z) < .5) {
      const path = exitPath(at);
      foe.wander.x = at.x + Math.sin(path.yaw) * path.distance;
      foe.wander.z = at.z + Math.cos(path.yaw) * path.distance;
      foe.t = 3.2;
    }
  } else if (foe.errant === 'approach' && d <= 5.5) {
    foe.errant = 'mist';
    foe.t = 1.6;
  } else if (foe.errant === 'mist') {
    if (d > 8) foe.errant = 'approach';
    else if (foe.t <= 0 && !state.menu && !state.bigMap) inviteToDuel(foe);
  }
}

export function resolveErrantDuel(continueFight: boolean) {
  const foe = answerChallenge(continueFight);
  if (!foe || !enemies.includes(foe)) return;
  if (foe.errant === 'passing') {
    foe.t = 0;
    updateErrant(foe);
    showMsg('El Errante sigue su camino. Si lo atacas, luchará a muerte.', 3.5, 'dialogue');
    return;
  }
  // Give the player a beat to take control again, including mid-combo.
  player.invuln = Math.max(player.invuln, .95);
  if (continueFight) {
    clearEnemyAttack(foe);
    foe.state = 'recover';
    foe.t = .85;
    foe.strikeT = 0;
    return;
  }
  // Only the animated body remains. The retreat grants no kill, loot or victory.
  despawn(foe, true);
  enemies.splice(enemies.indexOf(foe), 1);
  foe.camp.active = false;
  const index = camps.indexOf(foe.camp);
  if (index >= 0) camps.splice(index, 1);
  showMsg('Para la otra vez, te perdono por hoy.', 2.5, 'dialogue');
  const root = foe.g, origin = root.position.clone();
  const { distance, yaw } = exitPath(origin);
  root.rotation.y = yaw;
  foe.ring.visible = false;
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  sfx.dash();
  const trace = addVfxProp(root, [], .48, (fx, dt) => {
    const u = Math.min(1, fx.t / .43);
    const x = origin.x + dx * distance * u, z = origin.z + dz * distance * u;
    root.position.set(x, surfaceY(x, z), z);
    foe.model?.update(dt, { state: 'idle', moving: 1, speed: 10 });
    foe.model?.setFlash(THREE.MathUtils.smoothstep(u, .52, 1));
    const at = root.position.clone();
    at.y += 1.1;
    if (u === 1 && root.visible) {
      burst(at, 0xffffff, 36, 6, .055);
      root.visible = false;
    }
  });
  trace.cleanup = () => foe.model?.dispose?.();
}

// Fan out when a tree or a wall blocks the direct escape.
function exitPath(origin: THREE.Vector3) {
  const away = Math.atan2(origin.x - player.pos.x, origin.z - player.pos.z);
  let distance = 0, yaw = away;
  for (const angle of [away, away + .7, away - .7, away + 1.4, away - 1.4, away + 2, away - 2, away + Math.PI]) {
    let clear = 0;
    for (let d = .5; d <= 9; d += .5) {
      const x = origin.x + Math.sin(angle) * d, z = origin.z + Math.cos(angle) * d;
      if (!isFree(x, z, .45) || Math.abs(surfaceY(x, z) - origin.y) > 2) break;
      clear = d;
    }
    if (clear > distance) { distance = clear; yaw = angle; }
    if (distance >= 7) break;
  }
  return { distance, yaw };
}

/** out-of-combat healing: after REST_DELAY seconds unhurt and with nobody fighting you, heal REST_FRAC of your max
 *  life per second (never less than REST_MIN), so a full bar comes back in about 12 seconds */
const REST_DELAY = 3, REST_FRAC = 0.08, REST_MIN = 10;
function restRegen(fighting: boolean, dt: number) {
  if (fighting || state.dead || state.time - state.lastHurt <= REST_DELAY) return;
  player.hp = Math.min(player.maxHp, player.hp + Math.max(REST_MIN, player.maxHp * REST_FRAC) * dt);
}
let scan = SCAN_INTERVAL;
/** dev console: start a horde around you now (`(await import('/src/encounters.ts')).forceHorde()`) */
/** the same for the hunt of Supreme Lycaon, out in the periphery: `forceSupreme()` */
export function forceSupreme() {
  for (let i = 0; i < 40; i++) if (tryLycaon(player.pos.x, player.pos.z, 'lycaonSupremo')) return true;
  return false;
}
export const forceHorde = () => tryMassAttack(player.pos.x, player.pos.z);

export function updateEncounters(dt: number, elapsedPlay = dt) {
  updateLordSites(scene,camps,enemies,player.pos,state.inDungeon,state.time,surfaceY,dt);
  updateScore(dt);
  updateLoot(dt);
  if (state.inDungeon) {
    if (raid?.camp.massAttack?.released) endRaid();
    clearErrantMist();
    const fighting = !!veiled || enemies.some(e => e.state !== 'idle' && e.state !== 'return');
    restRegen(fighting, dt);
    return;
  }
  updateVillageRaid(dt, elapsedPlay);
  const errant = enemies.find(e => e.errant && e.hp > 0);
  if (errant && !state.dead) updateErrant(errant);
  updateErrantMist(dt, errant);
  // patrols walk their road while calm (their oni follow their moving home)
  for (const c of camps) if (c.route) {
    const calm = !c.active || enemies.every(e => e.camp !== c || e.state === 'idle');
    if (!calm) continue;
    c.routeT! += dt * 1.3;
    patrolsByCamp.get(c)!.sample(c.routeT!, c);
    const { x, z } = c;
    if (c.active) for (const e of enemies) if (e.camp === c) { e.wander.x = x + Math.sin(e.seed) * 2.5; e.wander.z = z + Math.cos(e.seed) * 2.5; e.t = Math.min(e.t, 0); }
  }
  // which groups should have their oni out (checked a few times a second)
  if ((scan -= dt) <= 0) {
    const elapsed = SCAN_INTERVAL - scan;
    scan = SCAN_INTERVAL;
    for (let i = camps.length - 1; i >= 0; i--) {
      const c = camps[i], d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z);
      if (c.villageRaid) continue; // its own arrival, wave and withdrawal rules
      if (c.eclipseGuard) {
        // A loaded save starts with an inactive camp. Only the altar can activate it
        // after unlocking. Abandoning a rematch clears the roster without closing the pass.
        if (state.eclipseOpen) {
          if (c.active && c.roster.length && d <= c.leash + 4 && !inNorth(player.pos.x,player.pos.z)) continue;
          if (c.active) deactivate(c);
          c.roster.length = 0;
          continue;
        }
        // If displaced beyond the pass before dying, guard it again on the next approach.
        if (!c.roster.length) {
          c.active = false;
          if (d <= GATE_RADIUS) continue;
          c.roster = c.kinds.slice();
        }
      }
      if (!state.inDungeon && (inNorth(c.x,c.z)!==inNorth(player.pos.x,player.pos.z)||!state.eclipseOpen && inNorth(c.x,c.z))) {
        if(c.active) deactivate(c);
        continue;
      }
      if (c.boss && isLycaon(c.boss)) {
        if (!c.roster.length) lycaonReadyAt = state.time + RESPAWN;
        else if (!c.active || (d > DESPAWN_R && veiled?.camp !== c)) {
          if (c.chest?.state === 'sealed') clearLunarChest();
          deactivate(c);
          continue;
        }
      }
      if (c.wezaemonVisit && c.roster.length) {
        if (updateDuel(c, elapsed)) { c.active = false; camps.splice(i, 1); }
        continue;
      }
      if (c.massAttack && (!c.active || d > c.leash + 4)) { deactivate(c); continue; }
      if (c.massAttack?.reserves && !state.dead) releaseWave(c, elapsed);
      else if (c.massAttack && c.roster.length && !state.dead) callPack(c, elapsed);
      const busy = veiled?.camp === c || enemies.some(e => e.camp === c && e.state !== 'idle' && e.state !== 'return');
      if (!c.roster.length) {
        if (c.active) c.active = false;
        if (c.temp) { camps.splice(i, 1); continue; }
        const won = (c.technique && state.learnedTechniques.includes(c.technique)) || (c.town && isTownLiberated(c.town));
        if (c.clearedAt >= 0 && state.time - c.clearedAt > RESPAWN && d > DESPAWN_R && !won) {
          restoreOccupation(c);
        }
      } else if (!c.active && d < SPAWN_R && marketDistance(c.x, c.z) > SAFE_R) activate(c);
      else if (c.active && d > DESPAWN_R && !busy && !c.worldEvent) deactivate(c);
    }
    const fighting = !!veiled || enemies.some(e => e.state !== 'idle' && e.state !== 'return');
    if (!raid && !fighting && !errant && !state.dead && !camps.some(c => (c.massAttack || c.boss === 'grifo' || (c.boss && isLycaon(c.boss))) && c.active)) {
      const { x, z } = player.pos;
      if (!state.indoors && player.moving >= .5 && state.time >= lycaonReadyAt
        && marketDistance(x,z) > SAFE_R + 72 && encounterTier(x,z,WORLD_R) >= LYCAON_OUTSKIRTS && (lycaonT -= elapsed) <= 0) {
        lycaonT = rnd(12, 30);
        if (tryLycaon(x,z)) return;
      }
      if (!state.indoors && player.moving >= .5 && marketDistance(x, z) > SAFE_R + 65 && (wezaemonT -= elapsed) <= 0) {
        const started = tryWezaemon(x, z);
        wezaemonT = started ? rnd(150, 250) : rnd(4, 9);
        if (started) return;
      }
      if (!state.indoors && player.moving >= 0.5 && marketDistance(x, z) > SAFE_R + MASS_ATTACK_LEASH + 4
        && (massAttackT -= elapsed) <= 0) {
        const started = tryMassAttack(x, z);
        massAttackT = started ? rnd(...HORDE_EVERY) : rnd(...HORDE_RETRY);
        if (started) return;
      }
      if (!state.indoors && !activeWorldEvent()) {
        if ((hunterT -= elapsed) <= 0) {
          const started = tryHunter();
          hunterT = started ? rnd(...HUNTER_EVERY) : rnd(5, 10);
          if (started) return;
        }
        if ((ambushT -= SCAN_INTERVAL) <= 0) ambushT = tryAmbush() ? rnd(28, 50) : rnd(4, 8);
      }
    }
  }
  // heal slowly when nobody is fighting you and you have not been hit for a while
  const fighting = !!veiled || enemies.some(e => e.state !== 'idle' && e.state !== 'return');
  restRegen(fighting, dt);
}

/** chests nobody has opened yet (for the HUD) */
export const chestsLeft = () => chests.filter(c => !c.dungeon && c.state !== 'open').length;
