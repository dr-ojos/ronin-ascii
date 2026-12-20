// Camp aggro, enemy attack cycles, projectiles, retreat and rewards.
import { advanceTrial, templeFights } from './temple-trials';
import { setSeal } from './temple-seal';
import { dungeonFights, dungeonFight, dungeonPhase, inArc, phaseNumbers } from './dungeon-bosses';
import { isNorthernBoss, northernHealth } from './northern-bosses';
import { announce } from './announce';
import { warningDisc } from './ground-warning';
import { HORDE_LORDS, hordeSpirit, isHordeBoss } from './hordes';
import * as THREE from 'three';
import { scene } from './renderer';
import { enemies, KINDS, despawn, isCommonFoe, spawnEnemy } from './enemies';
import { bodyRadius, chargeBlocked, clearEnemyAttack, moveDef, prepareEnemyAttack, removeEnemyWarning, setWarning, updateEnemyWarning, type EnemyAttack, type EnemyMove, type Move } from './enemy-moves';
import { conjureReflections, shatterReflection, shatterReflections, shidenElement, shidenFlourish, shidenTrail, shidenWindup } from './shiden-boss';
import { shidenWave, shidenWaveTrail, type ShidenElement } from './shiden-fx';
import { clearVeil, updateVeil, veilLycaon } from './lycaon-veil';
import { stormMoon } from './wezaemon-storm';
import { advancedThunder, thunderReprisal, thunderTurn, wakeFinisher } from './wezaemon-moves';
import { opensEclipseGate } from './eclipse-valley';
import { TITAN_LEAP_HEIGHT } from './mordrath-motion';
import { isLegion, legion } from './legion';
import { eclipseAura, isEclipseFoe } from './eclipse-foes';
import { golems, isGolem } from './golem-moves';
import { golemImpact, golemTrail } from './golem-fx';
import { legionImpact, legionInk, bossInk, bossRushEnd, bossStrike, bossWave, bossWindup, bossZone, bossRushTrail, projectileFlecks } from './boss-attack-fx';
import { selectedElement, type ElementInk } from './melee-elements';
import { deathElement } from './death-elements';
import { shardVolley, silkWeb } from './arachnid-fx';
import { enemyDeathBurst, spray } from './particles';
import { bossDeathBurst } from './boss-death-fx';
import { dashStrokes, lairStrokes } from './combat-strokes';
import { spiritCut, spiritImpact } from './eteru-combat';
import { hurtPlayer } from './damage';
import { breakTruce, peacefulErrant } from './errant-duel';
import { getActiveCompanionTargets, hurtCompanion, recordBossDefeat, reviveFadedShadow } from './companions';
import { burst, dashGhost, impactRing } from './fx';
import { sfx, panOf } from './sfx';
import { showMsg } from './hud';
import { collide } from './physics';
import { surfaceY, wadeDepth } from './structures';
import { navTarget } from './navigation';
import { wader, splash, WADE_SINK } from './water';
import { addPoints, MON_RATE, POINTS } from './score';
import { saveVault } from './vault';
import { dropVillageChest, dropBossRelic, dropLoot, dropParts, dropPotion, unseal } from './loot';
import { lifesteal } from './upgrades';
import { foeRecovery, foeRecoveryAt, foeXp, level } from './progression';
import { chargeKill, bolt, skyFlash } from './special';
import { circle, onEnrage, onKill, takeTurn } from './battle';
import { affixLabel, phaseBreak } from './boss-mechanics';
import { eclipseAction, eclipseBosses, guardSpot } from './eclipse-duel';
import { bindEclipseWard, endEclipseWard, errantPoise, guardWard, shieldRadius } from './calamity-ward';
import { onTownCampCleared, startTownMission } from './liberation';
import { onDungeonCampCleared } from './dungeon';
import { onWorldEventBossDefeat, onWorldEventBossPhase } from './world-events';
import { earnTechnique, TECHNIQUES } from './techniques';
import { applyWeapon, weapon } from './weapons';
import { refreshEventPower, isLycaon, isWezaemon } from './event-balance';
import { gainWeaponXp, weaponDmg } from './weapon-upgrades';
import { CLS, markCombatFx, tagMat } from './materials';
import { player, state } from './state';
import { repelPlayer } from './player';
import { angDiff, rnd } from './utils';
import { beginOniFall, clearOniFalls, oniHitPose, updateOniFalls } from './enemy-reactions';
import { shakeEnemy, unshakeEnemy } from './hit-feel';
import { poiseHolds } from './boss-breaker';
import { roninOpening, roninWindup } from './ronin-maldito';
import type { Camp, Enemy, EnemyAnimStyle, Wildlife } from './types';

const nav = { x: 0, z: 0 };
const WILDLIFE_NAMES: Record<Wildlife, string> = {
  lobos: 'JAURÍA DE LOBOS', oso: 'OSO PARDO', jabalies: 'JABALÍES', aranas: 'ARAÑAS DE SEDA', escorpiones: 'ESCORPIONES DE CRISTAL'
};

/** every idle oni of the camp starts fighting (one roar for the whole camp) */
export function alertCamp(camp: Camp) {
  let alert: Enemy | undefined;
  for (const o of enemies) {
    if (o.camp !== camp || peacefulErrant(o) || (o.state !== 'idle' && o.state !== 'return')) continue;
    o.state = 'chase'; o.t = rnd(0, 0.4);
    if (isLycaon(o.kind)) o.cd = rnd(5, 8);
    alert ??= o;
  }
  if (!alert) return;
  if (camp.town) startTownMission(camp.town, false);
  if (camp.wildlife) {
    const pan = panOf(alert.g.position.x, alert.g.position.z);
    if (camp.wildlife === 'lobos') sfx.howl(pan);
    else if (camp.wildlife === 'aranas') sfx.spiderHiss(pan);
    else if (camp.wildlife === 'escorpiones') sfx.scorpionChitter(pan);
    else sfx.beastCry(camp.wildlife === 'oso' ? 'bear' : 'boar', 'alert', pan);
    showMsg(`¡ ${WILDLIFE_NAMES[camp.wildlife]} !`, 1.5);
    return;
  }
  const leader = enemies.find(e => e.camp === camp && (e.kind === camp.boss || e.kind === camp.elite));
  const caller = leader ?? alert;
  sfx.foe(caller.kind, 'alert', panOf(caller.g.position.x, caller.g.position.z), !!leader);
  const traits = leader ? affixLabel(leader) : '';
  if (camp.trial?.reserves) {
    showMsg(`${camp.name} · Horda ${camp.trial.wave + 1}/2`, 1.8);
  } else if (camp.boss && !camp.dungeonHorde?.reserves && camp.roster.includes(camp.boss)) { sfx.waveStart(true); if (!camp.worldEvent) showMsg(`¡ ${KINDS[camp.boss].name.toUpperCase()} !${traits ? `\n${traits}` : ''}`, 2.2); }
  else if (camp.elite && camp.roster.includes(camp.elite)) {
    const role = camp.dungeonRoom ? 'subjefe de la mazmorra' : camp.hunter ? 'subjefe errante' : camp.route ? 'el capitán de la patrulla' : 'el guardián del cofre';
    sfx.waveStart(true);
    showMsg(`¡ ${KINDS[camp.elite].name.toUpperCase()} !\n${role}${traits ? ` · ${traits}` : ''}`, 2.2);
  }
}
/** the player hit this oni: it fights back unless you are already out of its camp's reach */
export function provoke(en: Enemy) {
  if (breakTruce(en)) {
    en.state = 'chase';
    en.t = .15;
    showMsg('Has roto la tregua. El duelo será a muerte.', 2.5, 'dialogue');
    return;
  }
  if ((en.state === 'idle' || en.state === 'return') && Math.hypot(player.pos.x - en.camp.x, player.pos.z - en.camp.z) < en.camp.leash) alertCamp(en.camp);
}

export function staggerEnemy(en: Enemy, duration: number) {
  if (errantPoise(en)) return;
  if (poiseHolds(en, duration)) return;   // a boss keeps its armour through a swing, and breaks free when held (boss-breaker.ts)
  clearEnemyAttack(en);
  en.state = 'recover';
  en.t = Math.max(duration, en.dazedT ?? 0);   // a light stagger does not cut a stun short
  en.strikeT = 0;
}

function pickWander(en: Enemy) {
  // a guardian never strays from its chest
  const chest = KINDS[en.kind].elite && en.camp.chest, cx = chest ? chest.x : en.camp.x, cz = chest ? chest.z : en.camp.z;
  const a = Math.random() * Math.PI * 2, r = chest ? 1.6 + Math.random() * 1.6 : Math.sqrt(Math.random()) * en.camp.r * 0.75;
  en.wander.x = cx + Math.cos(a) * r; en.wander.z = cz + Math.sin(a) * r;
}

// ------------------------------------------------------------ arrows
const ARROW = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 4).rotateX(Math.PI / 2);
const arrowMat = tagMat(new THREE.MeshBasicMaterial({ color: 0xffe2a0 }), CLS.fx);
const CRESCENT = new THREE.RingGeometry(1.32, 1.58, 32, 1, -2.55, 1.96).rotateX(-Math.PI / 2).translate(0, 0, -0.93);
const crescentMat = tagMat(new THREE.MeshBasicMaterial({ color: 0x9aeaff, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }), CLS.fx);
// A strand is cancelled with its warning until the hit commits. Afterwards
// only a fading web remains, with no collision or extra snare ticks.
const webs = new Map<EnemyAttack, { owner: Enemy; fx: ReturnType<typeof silkWeb>; age: number }>();
function updateWebs(dt: number) {
  for (const [attack, web] of webs) {
    const winding = web.age < 0;
    if (winding && web.owner.attack === attack && web.owner.hp > 0) web.age = -Math.max(.0001, web.owner.t);
    else if (!winding) web.age += dt;
    else web.age = Infinity;
    if (web.age > 1.04) { web.fx.dispose(); webs.delete(attack); }
    else web.fx.update(web.age);
  }
}

const iron: ElementInk = { id:'fuego', glow:0xff742d, edge:0xffedba };
const steel: ElementInk = { id:'hielo', glow:0x73cef8, edge:0xf2ffff };

// Keep missed swings visible, but flash at the victim only on real contact.
function contactFlash(yaw: number, ink: ElementInk, scale = .74) {
  const at = player.pos.clone();
  at.y += 1.08;
  spiritImpact(at,yaw,ink,scale);
}

const projectiles: { owner?: Enemy; m: THREE.Mesh; crystalLane?: THREE.Vector3; v: THREE.Vector3; life: number; dmg: number; waveWidth?: number; shiden?: ShidenElement; ink?: ElementInk }[] = [];
function shoot(en: Enemy, yaw = 0, target?: THREE.Vector3, dmg = en.dmg) {
  const from = new THREE.Vector3(en.g.position.x, en.g.position.y + 1.4 * en.scale, en.g.position.z);
  // aim where you will be (a little), at chest height
  const to = (target ?? player.pos).clone().addScaledVector(UP, 1.1);
  const flight = from.distanceTo(to) / 24;
  if (!target && player.moving > 0.5) to.addScaledVector(lastMove, 5.6 * flight * 0.6);
  const v = to.sub(from).normalize().multiplyScalar(24).applyAxisAngle(UP, yaw);
  const m = new THREE.Mesh(ARROW, arrowMat); m.position.copy(from); m.lookAt(from.clone().add(v)); scene.add(markCombatFx(m));
  projectiles.push({ owner: en, m, v, life: 1.4, dmg, ink: bossInk(en.kind, en.phase) });
  if (yaw === 0) sfx.arrow(panOf(from.x, from.z));
}
const UP = new THREE.Vector3(0, 1, 0);
const lastMove = new THREE.Vector3(), prevPos = new THREE.Vector3();
function castCrescent(owner: Enemy, attack: EnemyAttack, { yaw, length }: EnemyAttack['lanes'][number], width: number, dmg: number, tip?: THREE.Vector3, shiden?: ShidenElement, ink?: ElementInk) {
  if (length <= 0) return;
  const v = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(tip ? 13.5 : 10.5);
  const m = isWezaemon(owner.kind) ? stormMoon(width, (yaw - attack.yaw) * .84, owner.phase === 3, owner.kind === 'wezaemonOscuro')
    : tip ? shardVolley(width) : shiden ? shidenWave(shiden, width) : ink ? bossWave(ink, width) : new THREE.Mesh(CRESCENT, crescentMat);
  m.position.copy(tip ?? attack.origin); if (!tip) m.position.y += 0.55;
  m.rotation.y = yaw;
  if (!tip && !shiden && !ink) m.scale.x = width / 1.32;
  scene.add(shiden ? m : markCombatFx(m));
  projectiles.push({ owner, m, v, life: length / v.length(), dmg, waveWidth: width, crystalLane: tip ? attack.origin.clone() : undefined, shiden, ink });
  const pan = panOf(m.position.x, m.position.z);
  if (tip) {
    spray('streak', tip, 0x61e7ff, 24, 4.4, .117, { life: .31, color2: 0xf3ffff, drift: v.clone().multiplyScalar(.43) });
    sfx.crystalShard(pan);
  }
}

function updateProjectiles(dt: number) {
  if (dt > 0) { lastMove.subVectors(player.pos, prevPos).setY(0); if (lastMove.lengthSq() > 1e-6) lastMove.normalize(); prevPos.copy(player.pos); }
  const comps = getActiveCompanionTargets();
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const a = projectiles[i];
    const p = a.crystalLane ?? a.m.position;
    p.addScaledVector(a.v, dt); a.life -= dt;
    const dx = p.x - player.pos.x, dz = p.z - player.pos.z, dy = p.y - (player.pos.y + 1.1);
    let gone = a.life <= 0 || p.y < surfaceY(p.x, p.z);
    let hits = dx * dx + dz * dz < 0.5 && Math.abs(dy) < 1.1;
    if (a.waveWidth) {
      p.y = surfaceY(p.x, p.z) + 0.55;
      if (a.shiden) shidenWaveTrail(a.shiden, a.m, a.v, dt);
      const speed = a.v.length(), forward = (dx * a.v.x + dz * a.v.z) / speed, side = (dx * a.v.z - dz * a.v.x) / speed;
      gone = a.life <= 0;
      hits = Math.abs(forward) < 0.65 && Math.abs(side) < a.waveWidth;
      if (a.crystalLane) {
        // The visual starts at the raised stinger. The hit test stays on the original lane.
        a.m.position.addScaledVector(a.v, dt).lerp(p, 1 - Math.exp(-21 * dt));
        if (dt > 0) spray('streak', a.m.position, 0x40aaff, Math.ceil(dt * 90), 1.3, .097, { life: .24, jitter: .24, color2: 0xafffff });
        if (gone || hits) spray('glow', p, 0x57eaff, 18, 4, .132, { life: .34, color2: 0xffffff });
      }
      if (!gone) {
        for (const comp of comps) {
          if (comp.flying && comp.altitude >= 2.2) continue;
          const cdx = p.x - comp.pos.x, cdz = p.z - comp.pos.z;
          const cFwd = (cdx * a.v.x + cdz * a.v.z) / speed, cSide = (cdx * a.v.z - cdz * a.v.x) / speed;
          if (Math.abs(cFwd) < 0.65 + comp.radius && Math.abs(cSide) < a.waveWidth + comp.radius * 0.5) {
            hurtCompanion(comp.slot, a.dmg, p);
          }
        }
      }
    } else if (!gone) {
      for (const comp of comps) {
        const cdx = p.x - comp.pos.x, cdz = p.z - comp.pos.z;
        const cdy = p.y - (comp.pos.y + (comp.flying ? 0.1 : 1.0));
        const cr = comp.radius + 0.35;
        if (cdx * cdx + cdz * cdz < cr * cr && Math.abs(cdy) < 1.2) {
          hurtCompanion(comp.slot, a.dmg, p);
          gone = true;
          break;
        }
      }
    }
    if (a.ink && !a.shiden && !gone && Math.random() < dt * 44) projectileFlecks(p, a.v, a.ink, a.waveWidth ?? 0);
    if (!gone && hits) {
      gone = true;
      if (player.invuln > 0) burst(p.clone(), 0xffffff, 10, 3, 0.08);   // dodged through it
      else if (hurtPlayer(a.dmg, { x: p.x - a.v.x, z: p.z - a.v.z }, a.owner)) spiritImpact(p,Math.atan2(a.v.x,a.v.z),a.ink ?? steel,a.waveWidth ? .95 : .6);
    }
    if (gone) { scene.remove(a.m); projectiles.splice(i, 1); }
  }
}
/** Remove just this fighter's airborne cuts when it withdraws from a duel. */
export function clearCrescents(owner: Enemy) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    if (projectiles[i].owner !== owner) continue;
    scene.remove(projectiles[i].m);
    projectiles.splice(i, 1);
  }
}

export function clearEnemyHazards() {
  clearVeil();
  clearOniFalls();
  for (const web of webs.values()) web.fx.dispose();
  webs.clear();
  for (const a of projectiles) scene.remove(a.m); projectiles.length = 0;
  for (const k of marks) { scene.remove(k.m); k.m.material.dispose(); }
  marks.length = 0;
  for (const patch of fires) removeEnemyWarning(patch.warning);
  fires.length = 0;
}

// ------------------------------------------------------------ the thunder oni's lightning
// A blue wash closes in on each spot before the bolt falls.
const marks: { m: ReturnType<typeof warningDisc>; t: number; max: number; dmg: number }[] = [];
function callThunder(en: Enemy) {
  const n = (en.camp.tier > 0.6 ? 5 : 3) + (level() >= 55 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    // the first one right where you are, the others around it
    const a = Math.random() * Math.PI * 2, r = i === 0 ? 0 : rnd(2.2, 4.5);
    const x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
    const m = warningDisc(0x9fc0ff);
    m.position.set(x, surfaceY(x, z) + .06, z); scene.add(m);
    const t = 0.95 + i * 0.18;
    marks.push({ m, t, max: t, dmg: en.dmg });
  }
  voiceAttack(en);
}
function updateMarks(dt: number) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const k = marks[i]; k.t -= dt;
    const p = 1 - Math.max(0, k.t) / k.max;
    k.m.material.opacity = .06 + .11 * THREE.MathUtils.smoothstep(p, 0, 1);
    k.m.scale.setScalar(2.25 - p * .35);
    if (k.t <= 0) {
      const pos = k.m.position;
      bolt(pos.clone()); skyFlash(0.2); state.shake = Math.max(state.shake, 0.35);
      sfx.thunder(panOf(pos.x, pos.z), false);
      if (Math.hypot(player.pos.x - pos.x, player.pos.z - pos.z) < 1.9) hurtPlayer(k.dmg, pos);
      for (const comp of getActiveCompanionTargets()) {
        if (Math.hypot(comp.pos.x - pos.x, comp.pos.z - pos.z) < 1.9 + comp.radius) hurtCompanion(comp.slot, k.dmg, pos);
      }
      scene.remove(k.m); k.m.material.dispose(); marks.splice(i, 1);
    }
  }
}

/** Cut straight back at the player, cancelling the recovery (Shiden's counters, shiden-boss.ts). */
export function counterStrike(en: Enemy, id: EnemyMove) {
  clearEnemyAttack(en);
  beginMove(en, moveDef(id), player.pos);
}

/** Reacquire after the shock front, just like the following strikes in finishMove. */
export function counterChain(en: Enemy, move: Move, skipTurn: boolean) {
  const target = chooseTargetPos(en, false), p = en.g.position;
  if (Math.hypot(target.x - p.x, target.z - p.z) > move.range) return false;
  clearEnemyAttack(en);
  beginMove(en, move, target).skipTurn = skipTurn;
  return true;
}

function voiceAttack(en: Enemy) {
  const def = KINDS[en.kind], pan = panOf(en.g.position.x, en.g.position.z);
  const beast = def.beast;
  if (beast && beast.species !== 'spider' && beast.species !== 'scorpion') {
    sfx.beastCry(beast.species, 'attack', pan, !!beast.alpha);
    return;
  }
  sfx.foe(en.kind, 'attack', pan, !!(def.boss || def.elite));
}

function beginMove(en: Enemy, move: Move, target: THREE.Vector3, fixedYaw?: number) {
  const p = en.g.position;
  en.attack = prepareEnemyAttack(en, move, target, fixedYaw ?? Math.atan2(target.x - p.x, target.z - p.z));
  en.state = 'windup'; en.t = en.attack.windup; en.knock.set(0, 0, 0);
  shidenWindup(en, en.attack);
  roninWindup(en, en.attack);
  const ink = en.kind==='mordrath' && move.color===golems.ossyra.aura ? bossInk('ossyra',en.phase) : bossInk(en.kind, en.phase);
  if (ink) bossWindup(en, en.attack, ink);
  voiceAttack(en);
  return en.attack;
}

/** The tengu withdraws. The shadow instead approaches from one side. */
export function blink(en: Enemy, flank = false) {
  const g = en.g, from = g.position.clone();
  const bearing = Math.atan2(g.position.x - player.pos.x, g.position.z - player.pos.z);
  const color = flank ? 0xbc93ff : 0xe8e8f0;
  for (let k = 0; k < 10; k++) {
    const offset = flank ? (k % 2 ? -1 : 1) * rnd(1.45, 2.15) : rnd(-1.2, 1.2);
    const a = bearing + offset, r = flank ? rnd(3.1, 3.7) : rnd(8, 11);
    const x = player.pos.x + Math.sin(a) * r, z = player.pos.z + Math.cos(a) * r;
    if (Math.hypot(x - en.camp.x, z - en.camp.z) > en.camp.leash - 3) continue;
    const p = new THREE.Vector3(x, 0, z); collide(p, 0.6);
    if (flank && Math.hypot(p.x - x, p.z - z) > 0.05) continue;
    clearEnemyAttack(en);
    g.position.set(p.x, surfaceY(p.x, p.z), p.z);
    burst(from.setY(from.y + 1.2), color, 50, 6, 0.16);
    burst(new THREE.Vector3(p.x, g.position.y + 1.2, p.z), color, 40, 5, 0.14);
    voiceAttack(en);
    en.cd = flank ? rnd(5, 7) : rnd(3.5, 5);
    en.state = 'recover'; en.t = flank ? 0.48 : 0.35;
    return;
  }
  en.cd = 1;   // nowhere to go: try again in a moment
}

/** a ground slam: hurts you anywhere inside the radius */
function slam(en: Enemy, r: number) {
  const g = en.g;
  const at = g.position.clone().setY(g.position.y+.2);
  const ink = bossInk(en.kind,en.phase) ?? iron;
  spiritCut(at,g.rotation.y,ink,{span:Math.PI,radius:r,tilt:0});
  spiritImpact(at,g.rotation.y,ink,1.55);
  burst(at, 0xb8a890, 38, 9, 0.18);
  state.shake = Math.max(state.shake, 0.45); sfx.taiko(0.7);
  if (Math.hypot(player.pos.x - g.position.x, player.pos.z - g.position.z) < r) hurtPlayer(en.dmg, g.position);
  for (const comp of getActiveCompanionTargets()) {
    if ((!comp.flying || comp.altitude < 2.2) && Math.hypot(comp.pos.x - g.position.x, comp.pos.z - g.position.z) < r + comp.radius) hurtCompanion(comp.slot, en.dmg, g.position);
  }
}

const CHARGE_T = 0.36;
const moveDamage = (en: Enemy, attack: EnemyAttack) => Math.round(en.dmg * attack.move.power * ((en.phase ?? 1) >= 3 ? 1.18 : en.enraged ? 1.1 : 1));

interface FirePatch {
  owner: Enemy;
  centers: THREE.Vector3[];
  warning: EnemyAttack['warning'];
  radius: number;
  damage: number;
  life: number;
  pulse: number;
}
const fires: FirePatch[] = [];

function updateFire(dt: number) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const p = fires[i];
    p.life -= dt;
    if (p.life <= 0 || p.owner.hp <= 0 || !p.owner.g.parent || p.owner.state === 'return' || state.dead) {
      removeEnemyWarning(p.warning);
      fires.splice(i, 1);
      continue;
    }
    setWarning(p.warning, Math.min(1, p.life * 4) * (0.79 + 0.11 * Math.sin(state.time * 12)));
    p.pulse -= dt;
    if (p.pulse > 0) continue;
    p.pulse = 0.55;
    for (const center of p.centers) burst(center, 0xff793c, 20, 4, 0.14);
    const source = p.centers.find(center => Math.hypot(player.pos.x - center.x, player.pos.z - center.z) < p.radius);
    if (source) hurtPlayer(p.damage, source, p.owner);
    for (const comp of getActiveCompanionTargets()) {
      if ((!comp.flying || comp.altitude < 1.8) && p.centers.some(center => Math.hypot(comp.pos.x - center.x, comp.pos.z - center.z) < p.radius + comp.radius)) hurtCompanion(comp.slot, p.damage);
    }
  }
}

function rallyTarget(healer: Enemy, ally: Enemy, origin: THREE.Vector3, radius: number) {
  const def = KINDS[ally.kind];
  return ally !== healer && ally.camp === healer.camp && ally.hp > 0 && ally.hp < ally.maxHp
    && ally.state !== 'return' && !def.boss && !def.elite
    && Math.hypot(ally.g.position.x - origin.x, ally.g.position.z - origin.z) < radius;
}

function pullPlayer(dx: number, dz: number, distance: number, strength: number) {
  const shift = Math.min(strength, distance - 0.7);
  if (shift <= 0 || state.dead) return;
  const steps = Math.ceil(shift / 0.25);
  for (let i = 0; i < steps; i++) {
    player.pos.x -= dx / distance * shift / steps;
    player.pos.z -= dz / distance * shift / steps;
    collide(player.pos, 0.45, player.pos.y);
  }
}

function finishMove(en: Enemy, attack: EnemyAttack) {
  clearEnemyAttack(en);
  roninOpening(en, attack);
  let next = attack.parried && advancedThunder(en) ? thunderReprisal : attack.move.next;
  if (next && !state.dead && en.hp > 0 && (en.dazedT ?? 0) <= 0) {
    const trace = next.shape === 'zones' && next.layout === 'wake';
    const target = trace ? attack.origin : chooseTargetPos(en, false);
    const distance = Math.hypot(en.g.position.x - target.x, en.g.position.z - target.z);
    if (attack.move.shape === 'zones' && attack.move.layout === 'wake') next = wakeFinisher(next, distance);
    // Pinning the dash against a wall before it clears the blade cancels the scar.
    if (next.shape === 'arc' || (distance <= next.range && (!trace || distance >= 2))) {
      const yaw = next.shape === 'arc' && next.turn ? attack.yaw + next.turn : undefined;
      beginMove(en, next, target, yaw).followUp = true;
      return;
    }
  }
  en.state = 'recover';
  en.t = attack.move.recovery * ((en.phase ?? 1) >= 3 ? 0.86 : en.enraged ? 0.92 : 1) * (en.tempo ?? 1) * foeRecoveryAt(en.fixedLevel ?? level());
  if (attack.move.exhaustion) {
    en.dazedT = Math.max(en.dazedT ?? 0, attack.move.exhaustion);
    en.t = Math.max(en.t, en.dazedT);
  }
}

const isSpider = (en: Enemy) => en.kind === 'arana' || en.kind === 'morveth' || en.kind === 'nayra';

function executeMove(en: Enemy, attack: EnemyAttack) {
  const { move, origin, yaw, target, zones } = attack, dmg = moveDamage(en, attack);
  if (!attack.skipTurn && !attack.followUp && move !== moveDef('counterCut')) en.swings++;
  const ink = en.kind==='mordrath' && move.color===golems.ossyra.aura ? bossInk('ossyra',en.phase) : bossInk(en.kind, en.phase);
  if (ink) bossStrike(en, attack, ink);
  if (isGolem(en.kind)) golemImpact(en.kind, attack);
  en.strikeT = 0.24;
  shidenFlourish(en, attack);
  const scorpion = en.kind === 'escorpion';
  let tip: THREE.Vector3 | undefined;
  const spider = isSpider(en);
  if (scorpion || (spider && (move.shape === 'arc' || move.shape === 'zones'))) {
    // Sample the exact release pose, even on a frame that skipped the end of the windup.
    en.model?.update(0, { moving: 0, speed: 0, state: 'windup', progress: 1, style: move.shape === 'arc' ? 'overhead' : 'cast' });
    tip = en.g.getObjectByName(scorpion ? 'crystal-sting' : 'silk-fang')?.getWorldPosition(new THREE.Vector3());
    const web = webs.get(attack);
    if (web) web.age = 0;
  }
  if (move.shape === 'charge') {
    en.state = 'charge';
    en.t = move.duration ?? CHARGE_T;
    if (en.kind === 'goblin') dashGhost(origin, yaw, .85, move.color);
    sfx.dash();
    return;
  }
  if (move.shape === 'wave') {
    const waveInk = en.kind === 'lamiaLuto' ? legionInk(en.kind) : en.kind === 'arieteBasalto' ? bossInk('vorag') : en.kind === 'golemAnima' ? bossInk('ossyra') : ink;
    for (const lane of attack.lanes) castCrescent(en, attack, lane, move.width, dmg, tip, shidenElement(en.kind), waveInk);
    if (move.motion === 'crush') {
      impactRing(origin, move.color, 2.2);
      spray('ember', origin, move.color, 28, 4, .16, { life: .48, lift: 1, gravity: 4 });
      sfx.taiko(.58);
    }
    if (en.kind !== 'escorpion') sfx.swing({ power: attack.lanes.length > 1 ? 1.2 : .9, pan: panOf(origin.x, origin.z) });
  } else if (move.shape === 'volley') {
    for (let i = 0; i < move.arrows; i++) {
      shoot(en, move.angle * (2 * i / (move.arrows - 1) - 1), target, dmg);
    }
  } else if (move.shape === 'arc' && move.heal) {
    for (const ally of enemies) {
      if (!rallyTarget(en, ally, origin, move.radius)) continue;
      ally.hp = Math.min(ally.maxHp, ally.hp + Math.min(3, ally.maxHp * move.heal));
      burst(ally.g.position.clone().add(new THREE.Vector3(0, 0.7, 0)), move.color, 26, 3, 0.12);
    }
    burst(origin.clone().add(new THREE.Vector3(0, 0.75, 0)), move.color, 45, 6, 0.16);
    sfx.taiko(0.8);
  } else if (move.shape === 'arc') {
    const dx = player.pos.x - origin.x, dz = player.pos.z - origin.z;
    const distance = Math.hypot(dx, dz);
    const palette: ElementInk = ink ?? {id:spider || scorpion ? 'hielo' : 'fuego',glow:move.color,edge:0xffefcf};
    // Boss attacks already draw their own sectors, including the safe gaps.
    if (!ink && !move.spokes) {
      const full = move.angle === Math.PI;
      const sign = en.swings%2 ? 1 : -1;
      const at = origin.clone();
      at.y += full ? .18 : Math.min(1.4,.94*en.scale);
      spiritCut(at,yaw,palette,{span:sign*move.angle, radius:move.radius, inner:move.innerRadius,
        tilt:sign*Math.min(.72,.48*en.scale), thrust:move.angle<.48, compact:en.scale<1});
    }
    if (inArc(move, yaw, dx, dz)) {
      if (hurtPlayer(dmg, origin, en)) {
        contactFlash(yaw,palette,move.power>1.25 ? 1.1 : .74);
        if (move.pull) pullPlayer(dx, dz, distance, move.pull);
      }
    }
    for (const comp of getActiveCompanionTargets()) {
      if (comp.flying && comp.altitude >= 2.3) continue;
      const cdx = comp.pos.x - origin.x, cdz = comp.pos.z - origin.z;
      if (inArc(move, yaw, cdx, cdz, comp.radius)) {
        hurtCompanion(comp.slot, dmg, origin);
      }
    }
    const edge = origin.clone().add(new THREE.Vector3(Math.sin(yaw), 0.24, Math.cos(yaw)).multiplyScalar(move.angle < Math.PI ? move.radius * 0.55 : 1));
    if (move.motion === 'crush') {
      spray('streak', origin, move.color, 42, 9, .23, { life: .45, lift: .4, color2: 0xffdd88 });
      spray('smoke', origin, 0x834538, 16, 5, .8, { life: .72, gravity: -1, grow: 1.6 });
    } else if (isLegion(en.kind) && !ink) {
      legionImpact(edge,en.kind,.72,yaw);
    } else if (en.kind === 'desollado') {
      spray('ember', edge, move.color, 12, 3.2, .091, { life: .34, color2: 0xffda64 });
    } else if (en.kind === 'arieteBasalto') {
      impactRing(origin, move.color, move.radius);
      spray('streak', origin, move.color, 27, 6.2, .14, { life: .45, lift: .35 });
      spray('smoke', origin, 0x754637, 8, 3, .62, { life: .6, gravity: -1, grow: 1.3 });
    } else if (en.kind === 'kabuto' || en.kind === 'goblin') {
      lairStrokes(edge, yaw, move.color, en.kind);
      burst(edge, move.color, 23, 4, .09);
    } else if (tip) {
      const tint = scorpion ? 0x52eaff : en.kind === 'arana' ? 0xff4724 : move.color;
      spray('streak', tip, tint, 27, 5.4, .13, {life: .34, lift: .8, color2: scorpion ? 0xffffff : 0xffbd62});
      // A fan of short splinters carries the impact out to the edge of the telegraphed sector.
      for (let i = -4; i <= 4; i++) {
        const a = yaw + move.angle * i * .224;
        const v = new THREE.Vector3(Math.sin(a), .11, Math.cos(a)).multiplyScalar(move.radius * 2.85);
        spray('streak', tip, tint, 2, .6, .13, {life: .27, drift: v, gravity: 3, color2: 0xfff4dd});
      }
    } else if (!ink) burst(edge, move.color, 26, 8, 0.16);
    state.shake = Math.max(state.shake, move.angle === Math.PI ? 0.6 : 0.3);
    const p = panOf(origin.x, origin.z);
    if (isLegion(en.kind) && !ink) sfx.swing({power:en.kind==='lanceroFosa'?.94:.67,pan:p});
    else if (en.kind === 'desollado') sfx.hit({heavy:false,pan:p});
    else if (en.kind === 'goblin') sfx.swing({ power: 0.7, pan: p });
    else if (spider) sfx.spiderBite(p);
    else if (en.kind === 'escorpion' || en.kind === 'selyth' || en.kind === 'karvax') sfx.scorpionSting(p);
    else sfx.taiko(0.7);
  } else {
    const centers = zones.map(({ x, z }) => new THREE.Vector3(x, surfaceY(x, z) + 0.12, z));
    const zoneInk: ElementInk = ink ?? {
      id:move.effect==='thunder' ? 'rayo' : move.effect==='wind' ? 'viento' : move.effect==='web' ? 'hielo' : 'fuego',
      glow:move.color,edge:0xfff3dc
    };
    for (const p of centers) {
      spiritImpact(p,yaw,zoneInk,Math.min(centers.length>2 ? .76 : 1.4,move.radius*.56));
      if (hordeSpirit(en.kind)) {
        spray('petal', p, move.color, 18, 3.8, .18, { lift: 1, flutter: 2, gravity: 3, life: .92, color2: isHordeBoss(en.kind) ? HORDE_LORDS[en.kind].accent : 0xbb78ff });
        if (!ink) impactRing(p, move.color, move.radius);
      }
      if (ink) bossZone(p, move, ink, p === centers[0]);
      else if (en.kind==='lamiaLuto') legionImpact(p,en.kind,move.radius);
      else if (en.kind === 'arana' && move.effect === 'web') {
        spray('glow', p, 0xe5c8ff, 23, 4.2, .095, {life: .45, lift: 1.2, color2: 0xffedcf});
      }
      else if (move.effect === 'thunder') bolt(p);
      else burst(p, move.color, 54, 8, 0.18);
    }
    const source = centers.find(p => Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < move.radius);
    if (source) {
      if (hurtPlayer(dmg, source, en) && move.effect === 'web' && !state.dead) player.snareT = Math.max(player.snareT, 1.9);
    }
    for (const comp of getActiveCompanionTargets()) {
      if ((!comp.flying || comp.altitude < 2.4 || move.effect === 'thunder') && centers.some(p => Math.hypot(comp.pos.x - p.x, comp.pos.z - p.z) < move.radius + comp.radius)) {
        hurtCompanion(comp.slot, dmg, origin);
      }
    }
    if (move.effect === 'fire') {
      fires.push({ owner: en, centers, warning: attack.warning, radius: move.radius, damage: Math.max(1, Math.round(dmg * 0.48)), life: 2.55, pulse: 0.6 });
      en.attack = undefined;   // the fire keeps its own ground marker until it expires
    }
    if (move.effect === 'thunder') { skyFlash(0.35); sfx.thunder(panOf(target.x, target.z), en.enraged); }
    else if (en.kind === 'karvax' || en.kind === 'selyth') sfx.scorpionSting(panOf(target.x,target.z));
    else if (hordeSpirit(en.kind)) sfx.orbHit(en.kind === 'hielmora' ? 'agua' : 'viento', panOf(target.x,target.z));
    else if (en.kind === 'chamanGoblin') {
      for (const p of centers) lairStrokes(p, yaw, move.color, en.kind);
      sfx.orbHit('viento', panOf(target.x, target.z));
    }
    else if (move.effect === 'web' || spider) sfx.spiderWeb(panOf(target.x, target.z));
    else sfx.taiko(0.45);
  }
  finishMove(en, attack);
}

function advanceCharge(en: Enemy, attack: EnemyAttack) {
  const { move, origin, yaw, length } = attack, p = en.g.position;
  if (move.shape !== 'charge') return;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const progress = 1 - Math.max(en.t, 0) / (move.duration ?? CHARGE_T);
  // Land behind the talon tips. Keep the warning, damage and companions
  // on the same swept lane even when the target starts under the beak.
  const talons = en.kind === 'grifo' ? Math.min(length, en.scale * 1.32) : 0;
  const distance = (length-talons)*progress;
  const prev = (p.x - origin.x) * fx + (p.z - origin.z) * fz;
  const x = origin.x + distance * fx, z = origin.z + distance * fz;
  const blocked = chargeBlocked(en, x, z);
  if (!blocked) {
    p.x = x; p.z = z;
    const ink = bossInk(en.kind, en.phase);
    if ((en.kind === 'desollado' || en.kind === 'arieteBasalto') && Math.floor(prev) !== Math.floor(distance)) {
      dashStrokes(p, yaw, .64, move.color);
      spray('ember', p, move.color, 5, 2, .094, { life: .44, lift: 1, gravity: 1 });
    }
    if (isLegion(en.kind) && !ink && Math.floor(prev*1.5)!==Math.floor(distance*1.5)) {
      const t=distance/Math.max(length,.01),flying=en.kind==='arpiaHumo';
      const trail=p.clone().setY(surfaceY(x,z)+(flying?.53+2.14*t*(1-t):.27)*en.scale);
      spray(flying?'vapor':'ember',trail,move.color,3,1.18,flying?.23:.083,
        {life:.32,lift:.54,gravity:1,jitter:.18,color2:flying?0xddaaff:0xffbd71});
    } else if (!isLegion(en.kind) && en.kind !== 'lycaonSupremo' && move.motion && Math.floor(prev * 3) !== Math.floor(distance * 3)) {
      const jump = move.motion === 'vault', t = distance / length;
      const lift = jump ? (en.kind==='mordrath' ? TITAN_LEAP_HEIGHT : 1.47) * 4 * t * (1 - t) : .56 * Math.sin(Math.PI * t);
      const trail = p.clone().setY(surfaceY(x, z) + (.86 + lift) * en.scale);
      spray(jump ? 'ember' : 'petal', trail, move.color, 5, 1.8, .16,
        { life: .48, gravity: 2, jitter: .4, flutter: 1.3, color2: jump ? 0xffc562 : 0xc497ff });
    }
    if (shidenElement(en.kind)) shidenTrail(en, yaw);
    else if (ink && Math.floor(prev * 2) !== Math.floor(distance * 2)) bossRushTrail(p, yaw, ink);
    const dx = player.pos.x - origin.x, dz = player.pos.z - origin.z;
    const forward = dx * fx + dz * fz;
    // A ward pushes its victims ahead of the charging body. Count contact
    // at its leading edge, once per target and only inside the marked lane.
    const edge = shieldRadius(en);
    const front = edge ? Math.min(length, distance + edge + .45) : length*progress;
    if (!attack.hit && length > 0 && forward >= prev - 0.2 && forward <= front && Math.abs(dx * fz - dz * fx) < move.width) {
      attack.hit = true;
      if (hurtPlayer(moveDamage(en, attack), origin, en)) contactFlash(yaw,ink ?? iron,1.05);
    }
    if (length > 0) {
      for (const comp of getActiveCompanionTargets()) {
        if (comp.flying && comp.altitude >= 2.2) continue;
        const cdx = comp.pos.x - origin.x, cdz = comp.pos.z - origin.z;
        const cFwd = cdx * fx + cdz * fz;
        const contact = edge ? Math.min(length, distance + edge + comp.radius) : front;
        if (attack.wardHits?.has(comp.slot)) continue;
        if (cFwd >= prev - 0.2 && cFwd <= contact && Math.abs(cdx * fz - cdz * fx) < move.width + comp.radius) {
          if (edge || talons) (attack.wardHits ??= new Set()).add(comp.slot);
          hurtCompanion(comp.slot, moveDamage(en, attack), origin);
        }
      }
    }
  }
  if (blocked || en.t <= 0) {
    if (en.kind === 'grifo') {
      impactRing(p, move.color, 2.8);
      spray('smoke', p, 0xb7a682, 25, 4.6, .43, { life:.76, gravity:1, lift:1.4, grow:1.2 });
      sfx.hit({heavy:true,pan:panOf(p.x,p.z)});
    } else if (isLegion(en.kind) && !KINDS[en.kind].boss) {
      legionImpact(p,en.kind,move.width*1.28,yaw);
      sfx.hit({heavy:false,pan:panOf(p.x,p.z)});
    } else if (en.kind !== 'lycaonSupremo' && (move.motion === 'vault' || move.motion === 'flank')) {
      const heavy = move.motion === 'vault';
      const at = p.clone().setY(surfaceY(p.x, p.z) + .12);
      impactRing(at, move.color, heavy ? 3.8 : 2.5);
      spray(heavy ? 'ember' : 'petal', at, move.color, 32, 5, .17,
        { life: .66, lift: 1.2, gravity: 4, flutter: 1.4, color2: heavy ? 0xffbb47 : 0xb586ff });
      if (heavy) { state.shake = Math.max(state.shake, .36); sfx.taiko(.62); }
      else sfx.orbCharge('viento');
    }
    if (en.kind === 'kabuto' || en.kind === 'goblin') {
      burst(p, move.color, 24, 3.5, 0.1);
      if (en.kind === 'kabuto') sfx.taiko(0.55);
    }
    const ink = bossInk(en.kind, en.phase);
    if (ink && !shidenElement(en.kind)) bossRushEnd(en, attack, ink);
    finishMove(en, attack);
  }
}

// ------------------------------------------------------------ every frame
const tmp = new THREE.Vector3(), step = new THREE.Vector3();
function chooseTargetPos(en: Enemy, ranged: boolean): THREE.Vector3 {
  const comps = getActiveCompanionTargets();
  if (!comps.length) return player.pos;
  const g = en.g.position;
  const dPlayer = Math.hypot(player.pos.x - g.x, player.pos.z - g.z);
  let bestPos: THREE.Vector3 = player.pos;
  let bestScore = dPlayer;
  for (const comp of comps) {
    if (comp.flying && comp.altitude > 2.2 && !ranged) continue;
    const dComp = Math.hypot(comp.pos.x - g.x, comp.pos.z - g.z);
    if (comp.tauntRadius > 0 && dComp < comp.tauntRadius) return comp.pos;
    const score = dComp / 1.12;
    if (score < bestScore) { bestScore = score; bestPos = comp.pos; }
  }
  return bestPos;
}

/** does this chaser have to go the long way round (nav holds where to)? Archers in range just shoot. */
function detour(en: Enemy, d: number, shootRange: number, goal: THREE.Vector3) {
  const g = en.g;
  navTarget(g.position.x, g.position.z, goal.x, goal.z, nav);
  const roundabout = Math.abs(nav.x - goal.x) > 0.01 || Math.abs(nav.z - goal.z) > 0.01;
  if (shootRange > 0 && d < shootRange + 1) return false;
  return roundabout;
}

// Sample the equipped weapon at spawn and again during combat, outside the model loader.
export function syncEventBoss(en: Enemy) {
  refreshEventPower(en, level(), weaponDmg(weapon()));
}

function startEclipse(en: Enemy) {
  clearEnemyAttack(en);
  clearCrescents(en);
  en.hp = en.maxHp * .5;
  en.phase = 2; en.enraged = true;
  en.swings = en.strikeT = en.dazedT = en.stagger = 0;
  en.state = 'recover';
  en.eclipseGuards = [];
  bindEclipseWard(en);
  for (const kind of eclipseBosses) {
    const first = en.eclipseGuards[0];
    const p = guardSpot(en, player.pos, first ? 1 : -1, collide, first?.g.position);
    // Temporary guards share the duel's territory but never its victory roster.
    spawnEnemy(en.camp, kind, p.x, p.z);
    const guard = enemies[enemies.length - 1];
    guard.eclipseMaster = en;
    guard.state = 'chase'; guard.t = first ? 1.25 : .75;
    guard.g.rotation.y = Math.atan2(player.pos.x - p.x, player.pos.z - p.z);
    en.eclipseGuards.push(guard);
    burst(guard.g.position.clone().add(new THREE.Vector3(0, 1, 0)), KINDS[kind].boss!.aura, 55, 6, .15);
  }
  sfx.waveStart(true);
  showMsg('FASE II · WETZERMON OSCURO\nDerrota a Enma y Yuki para romper el escudo', 3);
}

function resetEclipse(en: Enemy) {
  for (const guard of en.eclipseGuards ?? []) {
    const index = enemies.indexOf(guard);
    if (index < 0) continue;
    clearCrescents(guard);
    despawn(guard);
    enemies.splice(index, 1);
  }
  endEclipseWard(en, true);
  en.eclipseGuards = undefined;
  clearEnemyAttack(en);
  clearCrescents(en);
  en.state = 'return'; en.hp = en.maxHp;
  en.phase = 1; en.enraged = false; en.swings = 0;
}

export function updateEnemies(dt: number) {
  const revealed = updateVeil(dt);
  // The ambush always targets the player, without consuming the next move in the phase.
  if (revealed) {
    const ambush = revealed.kind !== 'lycaonSupremo' ? 'lycaonAmbush'
      : revealed.phase === 3 ? 'supremoVeilEclipse' : revealed.enraged ? 'supremoVeilHunt' : 'supremoAmbush';
    beginMove(revealed, moveDef(ambush), player.pos).skipTurn = true;
  }
  updateOniFalls(dt);
  // Cancel even airborne cuts before resolving their collisions this tick.
  for (const en of enemies) {
    if (en.kind !== 'wezaemonOscuro') continue;
    const { x, z, leash } = en.camp;
    const leaving = state.dead || Math.hypot(player.pos.x - x, player.pos.z - z) > leash + 4
      || Math.hypot(en.g.position.x - x, en.g.position.z - z) > leash;
    const action = eclipseAction(en, leaving);
    if (action === 'summon') startEclipse(en);
    else if (action === 'reset') resetEclipse(en);
  }
  updateProjectiles(dt);
  updateWebs(dt);
  updateMarks(dt);
  updateFire(dt);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const en = enemies[i], g = en.g, camp = en.camp, def = KINDS[en.kind];
    unshakeEnemy(en);   // the logic runs on the true position; the hit shake is put back after it
    if (en.eventPower) syncEventBoss(en);
    if (def.boss && isNorthernBoss(en.kind)) en.hp = northernHealth(en.hp, en.maxHp, en.phase ?? 1);
    // A delayed or lethal first strike also breaks the truce before the first veil.
    if (peacefulErrant(en) && en.hp < en.maxHp - .0001) provoke(en);
    guardWard(en);
    if (en.eclipseGuards) {
      en.knock.set(0, 0, 0);
      en.flash = 0; en.model?.setFlash(0);
      en.killedByCompanion = false;
      en.ring.visible = false;
      en.state = 'recover'; en.t = .8;
      en.model?.update(dt, { moving: 0, speed: 0, state: 'idle', phase: 2 });
      if (eclipseAction(en, false) === 'release') {
        endEclipseWard(en, false);
        en.eclipseGuards = undefined;
        en.affixT = state.time + 3;
      }
      continue;
    }
    if (en.hp <= 0) { kill(en, i, surfaceY(g.position.x, g.position.z) - wadeDepth(g.position.x, g.position.z) * WADE_SINK); continue; }
    if (en.killedByCompanion) en.killedByCompanion = false; // the ward absorbed the lethal hit
    const neutral = peacefulErrant(en), vendetta = en.errant === 'vendetta';
    const trial = camp.trial && en.kind === camp.boss ? templeFights[camp.trial.place.technique] : undefined;
    const ranged = !!def.ranged && !trial;
    const goal = neutral || vendetta ? player.pos : chooseTargetPos(en, ranged);
    tmp.subVectors(goal, g.position); tmp.y = 0;
    const d = tmp.length(), reach = ranged ? en.reach : en.reach * en.scale + 0.3;
    const fromHome = Math.hypot(g.position.x - camp.x, g.position.z - camp.z);
    const youFromHome = Math.hypot(player.pos.x - camp.x, player.pos.z - camp.z);
    let walk = 0, heading: number | null = null;   // speed this frame (for the walk cycle) and where it looks
    const leaving = state.dead || (!vendetta && (fromHome > camp.leash || youFromHome > camp.leash + 4));
    const fight = en.kind === 'iron' && camp.massAttack?.boss === 'iron'
      ? dungeonFights.iron : dungeonFight(en.kind, camp.dungeonRoom, camp.boss, state.inKuroCastle);
    const curPhase = en.phase ?? (en.enraged ? 2 : 1);
    if (def.boss && en.state !== 'idle' && en.state !== 'return' && !leaving) {
      if (fight) {
        // A burst of damage may cross several thresholds. Announce one phase
        // and call at most one wave. The last stand is always the boss's own.
        const phase = dungeonPhase(en.hp, en.maxHp);
        if (phase > curPhase) {
          en.phase = phase; en.enraged = true; en.swings = 0;
          if (en.attack) en.attack.skipTurn = true;
          const aura = def.boss.aura;
          burst(g.position.clone().add(new THREE.Vector3(0, 1.25 * en.scale, 0)), aura, 45 * phase, 5 + phase, .17);
          if (en.aura) en.aura.intensity = 3 + phase * 1.6;
          sfx.foe(en.kind, 'alert', panOf(g.position.x, g.position.z), true);
          sfx.taiko(phase === 4 ? 1.2 : .8);
          if (phase === 2 || (phase === 3 && def.boss.phase3)) {
            onEnrage(en);
            phaseBreak(en);
          }
          announce({ kind: 'foe', eyebrow: `Fase ${phaseNumbers[phase - 1]}`,
            title: phase === 4 ? 'Último aliento' : def.name.split(',')[0], color: aura, hold: 1 });
        }
      } else if (en.kind === 'wezaemonOscuro') {
        // The sentries own the 50% transition. Only the unshielded duel can reach totality.
        if (curPhase === 2 && en.hp <= en.maxHp * .25) {
          en.phase = 3;
          en.swings = 0;
          if (en.attack) en.attack.skipTurn = true;
          burst(g.position.clone().add(new THREE.Vector3(0, 2.7, 0)), def.boss.aura, 100, 8, .18);
          sfx.foe(en.kind, 'alert', panOf(g.position.x, g.position.z), true);
          showMsg('FASE III · ECLIPSE TOTAL', 1.6);
        }
      } else if (trial || def.boss.phase3) {
        // 3-phase colossal boss: Phase II at 66% HP, Phase III at 33% HP (each summons a bigger common-enemy wave)
        if (curPhase < 2 && en.hp <= en.maxHp * 0.66) {
          en.phase = 2; en.enraged = true;
          burst(g.position.clone().add(new THREE.Vector3(0, 1.25 * en.scale, 0)), def.boss.aura, 90, 7, 0.16);
          if (en.aura) en.aura.intensity = 7.2;
          sfx.foe(en.kind, 'alert', panOf(g.position.x, g.position.z), true);
          // a calamity titan staggers only once its new ward is broken (world-events.ts)
          if (camp.worldEvent) onWorldEventBossPhase(en, 2);
          else { onEnrage(en); showMsg(`¡ ${def.name.toUpperCase()} · FASE II !`, 2); phaseBreak(en); }
        } else if (curPhase < 3 && en.hp <= en.maxHp * 0.33) {
          en.phase = 3; en.enraged = true;
          burst(g.position.clone().add(new THREE.Vector3(0, 1.35 * en.scale, 0)), def.boss.aura, 130, 9, 0.2);
          if (en.aura) en.aura.intensity = 9.5;
          sfx.foe(en.kind, 'alert', panOf(g.position.x, g.position.z), true);
          if (camp.worldEvent) onWorldEventBossPhase(en, 3);
          else { onEnrage(en); showMsg(`¡ ${def.name.toUpperCase()} · FASE III !`, 2.2); phaseBreak(en); }
        }
      } else if (!en.enraged && en.hp <= en.maxHp * 0.5) {
        en.phase = 2; en.enraged = true;
        burst(g.position.clone().add(new THREE.Vector3(0, 1.25 * en.scale, 0)), def.boss.aura, 90, 7, 0.16);
        if (en.aura) en.aura.intensity = def.look?.colossal ? 7.2 : 4;
        sfx.foe(en.kind, 'alert', panOf(g.position.x, g.position.z), true);
        if (!en.eclipseMaster) onEnrage(en);
        phaseBreak(en);
        if (!en.eclipseMaster) showMsg(`¡ ${def.name.toUpperCase()} ENFURECIDO !` + (en.kind === 'grifo' ? '\nSe desata la tormenta' : isLycaon(en.kind) ? '\nLa luna se tiñe de sangre' : '\nllama a sus refuerzos'), 2);
      }
    } else if (def.elite?.enraged && !en.enraged && en.state !== 'idle' && en.state !== 'return' && !leaving && en.hp <= en.maxHp * 0.5) {
      // a wandering sub-boss loses its temper at half health: deadlier cycle, faster, hits harder
      en.phase = 2; en.enraged = true;
      burst(g.position.clone().add(new THREE.Vector3(0, 1.2 * en.scale, 0)), def.elite.aura, 80, 7, 0.15);
      if (en.aura) en.aura.intensity = 4.2;
      sfx.foe(en.kind, 'alert', panOf(g.position.x, g.position.z), true);
      showMsg(`¡ ${def.name.toUpperCase()} ENFURECIDO !`, 1.8);
      if (isGolem(en.kind) || isEclipseFoe(en.kind)) {
        en.swings = 0;
        if (en.attack) en.attack.skipTurn = true;
      }
      conjureReflections(en, 2);   // only Shiden answers: a fire and an ice reflection (shiden-boss.ts)
    }
    // Open the new phase with its signature attack, even if a previous
    // wind-up still has to land. Counters and follow-ups never consume a turn.
    if (en.phase && en.phase !== curPhase && (trial || isNorthernBoss(en.kind) || en.kind === 'lycaonSupremo' || advancedThunder(en) || en.kind === 'shidenNeon' || en.kind === 'shidenCarmesi')) {
      en.swings = 0;
      if (en.attack) en.attack.skipTurn = true;
    }
    if (isLycaon(en.kind) && !leaving && veilLycaon(en, i)) {
      clearCrescents(en);
      continue;
    }
    const speed = en.speed * ((en.phase ?? 1) >= 3 ? 1.16 : en.enraged ? 1.1 : 1) * (1 - 0.4 * wadeDepth(g.position.x, g.position.z));
    en.t -= dt; en.cd -= dt;
    en.strikeT = Math.max(0, en.strikeT - dt);
    const slamming = en.kind === 'bruto' || (en.kind === 'raijin' && en.swings % 3 === 2);
    const thunder = en.kind === 'raijin' && en.swings % 3 === 1;   // calls lightning from afar
    const combo = en.kind === 'kensei' && en.swings % 3 !== 0;     // the 2nd and 3rd lunge of a combo

    if (neutral) {
      const passing = en.errant === 'passing';
      const dest = passing ? en.wander : player.pos;
      heading = Math.atan2(tmp.x, tmp.z);
      if (passing || d > 4) {
        navTarget(g.position.x, g.position.z, dest.x, dest.z, nav);
        step.set(nav.x - g.position.x, 0, nav.z - g.position.z);
        const left = step.length();
        if (left > .1) {
          walk = passing ? 2.8 : Math.min(speed, 4 + (d - 4) * 4);
          g.position.addScaledVector(step.multiplyScalar(1 / left), Math.min(left, walk * dt));
          heading = Math.atan2(step.x, step.z);
        }
      }
    } else if (en.state === 'idle' || en.state === 'return') {
      const home = en.state === 'return';
      // going home finds its way round the plateaus (and down from them) like a chase does
      if (home) navTarget(g.position.x, g.position.z, camp.x, camp.z, nav);
      const tx = home ? nav.x : en.wander.x, tz = home ? nav.z : en.wander.z;
      step.set(tx - g.position.x, 0, tz - g.position.z);
      const left = step.length();
      if (home) en.hp = Math.min(en.maxHp, en.hp + en.maxHp * 0.4 * dt);
      if (home && fromHome < camp.r * 0.5) {
        en.state = 'idle'; en.hp = en.maxHp; en.enraged = false; en.phase = 1; en.swings = 0;
        if (en.aura) en.aura.intensity = def.look?.colossal ? 3.4 : 2.6;
        pickWander(en); en.t = rnd(1, 3);
      }
      else if (left > 0.6 && (home || en.t <= 0)) {
        walk = speed * (home ? 1.2 : 0.32);
        g.position.addScaledVector(step.multiplyScalar(1 / left), Math.min(left, walk * dt));
        heading = Math.atan2(step.x, step.z);
      } else if (!home && en.t <= 0) { pickWander(en); en.t = rnd(1.5, 5); }   // got there: rest a while, then pick a new spot
      // notice the player (only while idle: a returning oni ignores you until it is home)
      const sight = (def.look?.colossal ? 22 : def.boss || ranged || camp.wildlife === 'lobos' ? 16 : def.heavy || def.elite ? 14 : 11) * (state.dead ? 0 : 1);
      if (!home && d < sight && youFromHome < camp.leash) alertCamp(camp);
    } else if (leaving) {
      clearEnemyAttack(en);
      en.state = 'return';
    } else if (en.state === 'chase' && detour(en, d, ranged ? en.reach : 0, goal)) {
      // a cliff is in the way (or you are up where it can't reach yet): walk the way round, don't strike
      step.set(nav.x - g.position.x, 0, nav.z - g.position.z);
      const left = step.length();
      walk = speed;
      if (left > 0.3) { g.position.addScaledVector(step.multiplyScalar(1 / left), Math.min(left, speed * dt)); heading = Math.atan2(step.x, step.z); }
    } else if (en.state === 'chase') {
      const phase3 = def.boss?.phase3 ?? def.elite?.phase3;
      const cycle = trial ? trial[(en.phase ?? 1)-1] : fight ? fight[(en.phase ?? 1) - 1]
        : en.phase === 3 && phase3 ? phase3 : en.enraged ? def.boss?.enraged ?? def.elite?.enraged : def.moves;
      if (en.kind === 'sombra' && d > 5 && d < 12 && en.cd <= 0) blink(en, true);
      else if (cycle) {
        // In a swarm, most spiderlings rush in to bite. Only two can
        // telegraph silk at once, leaving space to read the queen's warning.
        const brood = en.kind === 'arana' && (camp.massAttack || camp.dungeonHorde || camp.boss === 'morveth' || camp.boss === 'nayra');
        const turnMove = brood ? (en.swings + Math.floor(en.seed)) % 3 ? 'bite' : 'web'
          : advancedThunder(en) ? thunderTurn(en.phase ?? 1, en.swings, d)
          : cycle[en.swings % cycle.length];
        const planned = typeof turnMove === 'string' ? moveDef(turnMove) : turnMove;
        // A short arc must reach beyond the dome, or the titan will keep
        // pushing its target away forever. The ground warning uses the same arc.
        const edge = shieldRadius(en);
        const move = planned.shape === 'arc' && edge && planned.range < edge + 1.3
          ? { ...planned, range: edge + 1.3, radius: Math.max(planned.radius, edge + 2) }
          : planned.shape === 'arc' && planned.heal
          && !enemies.some(ally => rallyTarget(en, ally, g.position, planned.radius)) ? moveDef('staffStrike') : planned;
        const pack = camp.wildlife === 'lobos' && camp.roster.length > 1;
        const waiting = pack && enemies.some(o => o !== en && o.camp === camp && (o.state === 'windup' || o.state === 'charge'));
        const blockedSilk = brood && move.shape === 'zones' && enemies.filter(other =>
          other.camp === camp && other.kind === 'arana' && other.attack?.move.shape === 'zones').length >= 2;
        const turn = !blockedSilk && takeTurn(en);
        if (d <= move.range && en.t <= 0 && !waiting && turn) {
          beginMove(en, move, goal);
        } else if (!turn && d < move.range + 4) {
          walk = circle(en, tmp.x, tmp.z, d, speed, dt);   // not its turn: circle and wait (battle.ts)
        } else if (pack && d < 11 && fromHome < camp.leash - 3) {
          // Move along different arcs. The next wolf closes in as the attacker starts recovering.
          const side = Math.floor(en.seed * 10) % 2 === 0 ? 1 : -1;
          const closing = d > move.range;
          const radial = closing ? 1.75 : d < 2.4 ? -0.65 : 0.12;
          step.set(tmp.x * radial - tmp.z * side, 0, tmp.z * radial + tmp.x * side).normalize();
          walk = closing ? speed : speed * 0.76;
          g.position.addScaledVector(step, walk * dt);
        } else if (d > move.range || (ranged && d < 5 && fromHome < camp.leash - 2)) {
          walk = speed;
          g.position.addScaledVector(step.copy(tmp).normalize(), (d > move.range ? 1 : -0.85) * speed * dt);
        }
      } else if (en.kind === 'tengu' && d < 3.5 && en.cd <= 0) blink(en);
      else if (ranged) {
        // keep a shooting distance: back off when you get close, come closer when you are out of range
        const want = d < 6 ? -1 : d > reach ? 1 : 0;
        if (want) { walk = speed * (want < 0 ? 0.9 : 1); g.position.addScaledVector(step.copy(tmp).normalize(), want * walk * dt); }
        if (d < reach + 1 && en.t <= 0) { en.state = 'windup'; en.t = en.windup; }
      } else if (!takeTurn(en) && d < reach + 4) walk = circle(en, tmp.x, tmp.z, d, speed, dt);   // not its turn (battle.ts)
      else if (d > reach && !(thunder && d < 13)) { walk = speed; g.position.addScaledVector(step.copy(tmp).normalize(), speed * dt); }
      else if (en.t <= 0) { en.state = 'windup'; en.t = en.windup * (slamming ? 1.25 : combo ? 0.55 : 1); voiceAttack(en); }
    } else if (en.state === 'windup') {
      if (en.t <= 0 && en.attack) executeMove(en, en.attack);
      else if (en.t <= 0) {
        en.strikeT = 0.24;
        en.swings++;
        if (en.kind === 'tengu') {
          // a fan of three arrows, and every third time a wide one of five
          const fan = en.swings % 3 === 0 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.16, 0, 0.16];
          for (const y of fan) shoot(en, y, goal === player.pos ? undefined : goal);
          en.state = 'recover'; en.t = rnd(1.0, 1.4) * foeRecovery();
        } else if (ranged) { shoot(en, 0, goal === player.pos ? undefined : goal); en.state = 'recover'; en.t = rnd(1.1, 1.6) * foeRecovery(); }
        else if (thunder) { callThunder(en); en.state = 'recover'; en.t = 1.1 * foeRecovery(); }
        else {
          if (slamming) slam(en, 2.9 * en.scale);
          else {
            const thrust = en.kind==='ashigaru' || en.kind==='kensei';
            const palette = bossInk(en.kind,en.phase) ?? (thrust ? steel : iron);
            const yaw = Math.atan2(tmp.x,tmp.z);
            const at = g.position.clone();
            at.y += .98*en.scale;
            const sign = en.swings%2 ? 1 : -1;
            spiritCut(at,yaw,palette,{radius:reach*1.35,span:sign*(thrust ? .31 : 1.21),
              tilt:sign*.63,thrust,compact:!def.boss});
            if (Math.hypot(player.pos.x - g.position.x, player.pos.z - g.position.z) < reach * 1.35 && hurtPlayer(en.dmg, g.position, en)) {
              contactFlash(yaw,palette);
            }
            for (const comp of getActiveCompanionTargets()) {
              if ((!comp.flying || comp.altitude < 2.3) && Math.hypot(comp.pos.x - g.position.x, comp.pos.z - g.position.z) < reach * 1.35 + comp.radius) {
                hurtCompanion(comp.slot, en.dmg, g.position);
              }
            }
          }
          // the spearman lunges, everyone else steps into the blow
          const lunge = en.kind === 'ashigaru' || en.kind === 'kensei';
          en.knock.copy(tmp).normalize().multiplyScalar(lunge ? (en.kind === 'kensei' ? 13 : 11) : slamming ? 0 : 5);
          // the kensei chains its lunges, then stands still for a long moment after the third
          en.state = 'recover'; en.t = (en.kind === 'kensei' ? (en.swings % 3 !== 0 ? 0.2 : 1.35) : en.kind === 'ashigaru' ? 0.55 : 0.7) * foeRecovery();
        }
      }
    } else if (en.state === 'charge' && en.attack) {
      const move = en.attack.move;
      walk = move.shape === 'charge' ? en.attack.length / (move.duration ?? CHARGE_T) : 0;
      advanceCharge(en, en.attack);
    } else if (en.t <= 0) {
      en.state = 'chase';
      en.t = en.eventPower ? .04 : ranged ? (def.moves ? 0.32 : 0) : combo ? 0 : rnd(0.05, 0.3);
    }

    if (!en.attack) g.position.addScaledVector(en.knock, dt);
    en.knock.multiplyScalar(Math.exp(-7 * dt));
    if (!en.attack) for (const o of enemies) {
      if (o === en) continue;
      const dx = g.position.x - o.g.position.x, dz = g.position.z - o.g.position.z, m = 0.6 * (en.scale + o.scale);
      if (dx * dx + dz * dz >= m * m) continue;
      const dd = Math.hypot(dx, dz);
      if (dd > 1e-4) { g.position.x += dx / dd * (m - dd) * 0.5; g.position.z += dz / dd * (m - dd) * 0.5; }
    }
    collide(g.position, bodyRadius(en));
    if (en.kind === 'grifo' && player.dashT <= 0 && !state.dead) {
      repelPlayer(g.position, .76 * en.scale);
    }
    const wd = wadeDepth(g.position.x, g.position.z), gy = surfaceY(g.position.x, g.position.z) - wd * WADE_SINK;
    g.position.y = gy;
    let w = waders.get(en); if (!w) waders.set(en, w = wader());
    w(dt, g.position.x, gy + wd * WADE_SINK, g.position.z, wd, walk > 0 || en.knock.lengthSq() > 4 ? 1 : 0);
    const fighting = en.state !== 'idle' && en.state !== 'return';
    if (fighting) heading = en.attack ? en.attack.yaw : Math.atan2(tmp.x, tmp.z);
    if (heading !== null) {
      const delta = angDiff(heading, g.rotation.y);
      if (en.kind === 'mordrath') {
        // The torso leads a heavy pivot. Finish lining up before the shortest warning ends.
        const limit = dt * (en.state === 'windup' ? 5.4 : en.state === 'recover' ? 1.52 : 2.47);
        g.rotation.y += THREE.MathUtils.clamp(delta * (1 - Math.exp(-dt * 10)), -limit, limit);
      } else g.rotation.y += delta * Math.min(1, dt * (fighting ? 14 : 5));
    }
    const wind = en.state === 'windup';
    const hit = oniHitPose(en, dt, player.pos);
    if (en.model) {
      en.move += ((walk > 0 ? 1 : 0) - en.move) * Math.min(1, dt * 8);
      const strike = en.strikeT > 0 || en.state === 'charge';
      // derive fluid choreography style from the active attack shape & boss weapon
      let style: EnemyAnimStyle | undefined;
      if (en.attack) {
        const mv = en.attack.move;
        const weapon = def.look?.weapon;
        if (mv.shape === 'charge') style = 'charge';
        else if (mv.shape === 'zones' || mv.shape === 'wave' || (mv.shape === 'arc' && (mv.heal || mv.spokes))) style = 'cast';
        else if (mv.shape === 'arc' && mv.angle >= Math.PI * 0.95 && (weapon === 'sword' || weapon === 'scythe')) style = 'spin';
        else if (mv.shape === 'arc' && mv.angle < Math.PI * 0.95 && (weapon === 'sword' || weapon === 'scythe' || weapon === 'spear')) style = 'sweep';
        else style = 'overhead';
      } else if (!def.moves && def.look) {
        style = def.look.weapon === 'spear' ? 'charge'
          : def.look.weapon === 'sword' || def.look.weapon === 'scythe' ? 'sweep' : 'overhead';
      }
      // Once executeMove clears the warning, keep the style selected on wind-up.
      const windup = en.attack?.windup ?? en.windup * (ranged ? 1 : slamming ? 1.25 : combo ? 0.55 : 1);
      // Finish the previous hit while the next warning begins to fill.
      const winding = wind && !(en.attack?.followUp && en.strikeT > .08);
      const progress = winding
        ? 1 - Math.max(0, en.t) / Math.max(0.01, windup)
        : (def.creature || def.boss || def.beast?.species === 'wolf') && en.state === 'charge' && en.attack?.move.shape === 'charge'
          ? 1 - Math.max(0, en.t) / (en.attack.move.duration ?? CHARGE_T)
          : strike ? 1 - Math.max(0, en.strikeT) / 0.24 : 0;
      const lookYaw = fighting ? angDiff(Math.atan2(tmp.x, tmp.z), g.rotation.y) : 0;
      en.model.update(dt, {
        moving: en.move,
        speed: Math.max(walk, 1),
        state: winding ? 'windup' : strike ? 'strike' : 'idle',
        progress,
        style,
        motion: en.attack?.move.motion,
        move: en.attack?.move,
        phase: en.phase ?? (en.enraged ? 2 : 1),
        dazed: (en.dazedT ?? 0) > 0,
        look: lookYaw,
        fighting,
        hit
      });
    } else {
      g.position.y = gy + 0.08 + Math.sin(state.time * 3 + en.seed) * 0.07;
      g.rotation.x = wind ? -0.25 : (en.state === 'recover' ? 0.15 : 0);
      g.rotation.z = 0;
      if (hit) { g.rotation.x += hit.z * hit.weight * 0.28; g.rotation.z -= hit.x * hit.weight * 0.32; }
    }
    if (wind && en.attack && en.t <= .27 && isSpider(en) && !webs.has(en.attack)) {
      const { move, zones } = en.attack;
      if (move.shape === 'zones' && move.effect === 'web') {
        const start = g.getObjectByName('silk-fang')!.getWorldPosition(new THREE.Vector3());
        const { x, z } = zones[0];
        const fx = silkWeb(start, new THREE.Vector3(x, surfaceY(x, z), z), move.radius, surfaceY);
        fx.update(-en.t); scene.add(fx.root);
        webs.set(en.attack, { owner: en, age: -en.t, fx });
      }
    }
    // the ground mark: shown only for the last second before the blow
    if (isGolem(en.kind) && fighting) golemTrail(en, en.kind, dt, walk);
    if (en.attack && wind) updateEnemyWarning(en.attack, dt);
    else if (en.attack) setWarning(en.attack.warning, 0);
    const simpleWarning = wind && !en.attack;
    en.ring.visible = simpleWarning;
    if (simpleWarning) {
      const duration = en.windup * (slamming ? 1.25 : combo ? .55 : 1);
      const progress = 1 - THREE.MathUtils.smoothstep(en.t, 0, duration);
      en.ring.material.opacity = (ranged || thunder ? .12 : .18) * (.4 + .6 * progress);
      en.ring.scale.setScalar(slamming ? 2.9 : 1.05 + .32 * progress);
    }
    en.flash = Math.max(0, en.flash - dt * 6);
    if (en.model) en.model.setFlash(en.flash); else { en.robeMat.emissive.setScalar(en.flash); en.maskMat.emissive.setScalar(en.flash); }
    if (en.aura) { en.aura.x = g.position.x; en.aura.y = gy + 2.2 * en.scale; en.aura.z = g.position.z; }
    shakeEnemy(en);
  }
}

const waders = new WeakMap<Enemy, ReturnType<typeof wader>>();

function kill(en: Enemy, i: number, gy: number) {
  const g = en.g, camp = en.camp, def = KINDS[en.kind];
  const c = new THREE.Vector3(g.position.x, gy + (def.beast || def.creature ? 0.7 : 1.2) * en.scale, g.position.z);
  // a reflection whose maker fell just breaks apart: it was never really there
  if (en.shattered) { shatterReflection(en, c); despawn(en); enemies.splice(i, 1); return; }
  const element = deathElement(en.kind, bossInk(en.kind, en.phase)?.id, selectedElement.id);
  if (def.boss || def.elite) bossDeathBurst(c, gy, en.scale, def.boss ? 'boss' : 'elite', element);
  else enemyDeathBurst(c, en.scale, en.big, element);
  const wd = wadeDepth(g.position.x, g.position.z);
  if (wd > 0.1) splash(g.position.x, gy + wd * WADE_SINK, g.position.z, en.big ? 1.8 : 1.2);
  if (def.clone) shatterReflection(en, c);
  else if (isLegion(en.kind)) {
    const {aura,cold}=legion[en.kind];
    spray(cold?'petal':'streak',c,aura,def.boss?47:12,4,.14,{life:.73,gravity:cold?-1.5:6,lift:1.25,color2:0xffead6});
  }
  else if (isEclipseFoe(en.kind)) {
    const ghost = en.kind === 'velaria' || en.kind === 'polillaSepulcral';
    spray(ghost ? 'vapor' : 'smoke', c, ghost ? 0x59a9a1 : 0x5c413a, 12, 3, .51, {life:.85, gravity:-1.5, grow:1.36});
    spray('streak', c, eclipseAura[en.kind], en.big ? 57 : 21, 5, .12, {life:.71, gravity:ghost ? -3 : 8, lift:1.7, color2:0xffefcf});
  }
  else if (isGolem(en.kind)) {
    const { aura, wraith, elite } = golems[en.kind];
    spray(wraith ? 'vapor' : 'smoke', c, wraith ? 0x75b5aa : 0x795744, 14, 4, .64, { life: .9, gravity: -1.6, grow: 1.29 });
    spray('streak', c, aura, elite ? 68 : 25, 6, .13, { life: .68, gravity: wraith ? -4 : 9, lift: 1.8, color2: 0xfff4dc });
  }
  else if (en.kind === 'escorpion' || en.kind === 'arana') {
    const crystal = en.kind === 'escorpion';
    spray('streak', c, crystal ? 0x36cdfb : 0xcc362c, 38, 5, .17, {life: .63, color2: crystal ? 0xcbffff : 0xffbd65, lift: 1.7});
    spray('smoke', c, crystal ? 0x4a8bba : 0x7a3550, 9, 1.7, .41, {life: .75, gravity: -1, grow: 1.35});
  } else {
    const lunar = hordeSpirit(en.kind), lord = isHordeBoss(en.kind) && en.kind !== 'vorag' && en.kind !== 'noctiluma' ? HORDE_LORDS[en.kind] : undefined;
    if (lunar || lord) spray('petal', c, lord?.aura ?? 0x66ffee, 26, 4, .18, {life:1.3, color2:lord?.accent ?? 0xbf81ff, flutter:2.3, gravity:4});
  }
  shatterReflections(en);
  const falling = beginOniFall(en, gy, player.pos);
  despawn(en, falling); enemies.splice(i, 1); state.kills++; onKill(en);
  const pan = panOf(g.position.x, g.position.z);
  if (def.clone) { /* shatterReflection has already rung */ } else if (def.beast?.species === 'scorpion') sfx.crystalShatter(pan);
  else if (def.beast?.species === 'spider') { sfx.spiderHiss(pan); sfx.hit({ heavy: false, pan }); }
  else if (def.beast) { sfx.hit({ heavy: en.big, pan }); sfx.beastCry(def.beast.species, 'death', pan, !!def.beast.alpha); }
  else sfx.foe(en.kind, 'fall', pan, !!(def.boss || def.elite));
  // as in Diablo 4, a common oni's experience grows with your level (the points and the mon do not)
  addPoints(Math.round(def.points * (1 + camp.tier * 0.5) * (1 + (camp.threat?.rank ?? 0) * 0.08) / 10) * 10, def.name, true, MON_RATE, isCommonFoe(en) ? foeXp() : 1);
  gainWeaponXp(def.boss ? 120 : def.elite ? 55 : 22, weapon(), () => applyWeapon());
  chargeKill();
  if (lifesteal()) player.hp = Math.min(player.maxHp, player.hp + lifesteal());
  if (en.big) state.shake = 0.6;
  if (!def.clone) {
    const big = !!(def.boss || def.elite);
    dropLoot(g.position.x, g.position.z, camp.tier, big);
    dropParts(en.kind, !!def.elite, !!def.boss, def.points, g.position.x, g.position.z);
    dropPotion(g.position.x, g.position.z, big);
  }
  if (en.eclipseMaster) {
    if (en.eclipseMaster.eclipseGuards?.some(g => g.hp > 0)) showMsg('Queda un guardián para romper el escudo', 1.8);
    return;
  }
  if (def.boss || def.elite) recordBossDefeat(en);
  if (def.boss) reviveFadedShadow(en);
  const openedNorth = !state.eclipseOpen && opensEclipseGate(en.kind, camp, g.position);
  if (openedNorth) {
    state.eclipseOpen = true;
    saveVault();
  }
  const relicName = def.boss || en.kind === 'shidenNeon' ? dropBossRelic(en.kind, g.position.x, g.position.z, camp.trial) : null;
  const eventVictory = !!(camp.worldEvent && def.boss) && onWorldEventBossDefeat(en, relicName);
  const r = camp.roster.indexOf(en.kind); if (r >= 0) camp.roster.splice(r, 1);
  if (advanceTrial(camp)) {
    sfx.waveStart(true);
    showMsg(camp.trial!.reserves ? `${camp.name} · Horda 2/2` : KINDS[camp.boss!].name.toUpperCase(), 2);
    return;
  }
  if (camp.roster.length === 0) campCleared(camp, en.kind, relicName, eventVictory, openedNorth);
  else if (def.boss && !eventVictory) {
    const escort = camp.chest?.state === 'sealed'
      ? '\nel cofre se abrirá cuando caiga su escolta'
      : camp.technique ? '\nla técnica será tuya cuando caiga su guardia' : '';
    const drop = relicName ? `\n✦ Ha soltado: ${relicName}` : '';
    showMsg(`¡ ${def.name.toUpperCase()} ABATIDO !${drop}${escort}`, relicName ? 3.2 : 2.2);
  }
  else if (def.elite && camp.hunter) {   // the hunter fell before its escort: paid now
    addPoints(POINTS.eliteCamp, def.name); sfx.taiko(1);
    player.hp = Math.min(player.maxHp, player.hp + 25);
    showMsg(`¡ ${def.name.toUpperCase()} ABATIDO !\n+${POINTS.eliteCamp}  ·  +25 vida${relicName ? '\n✦ ' + relicName : ''}`, 2.2);
  }
  else if (def.elite && camp.chest && camp.chest.state === 'sealed') {   // the guardian fell: its chest opens even if its escort lives
    unseal(camp.chest); sfx.taiko(1); addPoints(POINTS.eliteCamp, def.name);
    showMsg(`¡ ${def.name.toUpperCase()} ABATIDO !\n+${POINTS.eliteCamp}  ·  el cofre se ha abierto`, 2.2);
  }
}

function campCleared(camp: Camp, last: Enemy['kind'], relicName: string | null = null, eventVictory = false, openedNorth = false) {
  camp.clearedAt = state.time;
  if (eventVictory) { state.campsCleared++; return; }
  if (camp.wildlife) {
    const bonus = 55 * camp.size;
    addPoints(bonus, WILDLIFE_NAMES[camp.wildlife].toLowerCase());
    player.hp = Math.min(player.maxHp, player.hp + 10);
    showMsg(`— ENCUENTRO SUPERADO —\n+${bonus}  ·  +10 vida`, 1.7);
    return;
  }
  state.campsCleared++;
  // (a guardian killed before its escort was already paid for)
  const eliteLast = camp.elite && camp.chest?.state === 'sealed';
  const hunterLast = !!camp.hunter && camp.elite === last;
  if (camp.villageRaid) {
    const bonus = POINTS.camp * camp.size + 2 * POINTS.bossCamp;
    addPoints(bonus, 'aldea defendida');
    player.hp = Math.min(player.maxHp, player.hp + 20);
    dropVillageChest(camp.x, camp.z);
    sfx.chime(true);
    showMsg(`✦ ${camp.name} A SALVO ✦\nCofre legendario en la plaza · E para abrir\n+${bonus} puntos · +20 vida${relicName ? '\n✦ ' + relicName : ''}`, 3);
    return;
  }
  const bonus = camp.massAttack ? POINTS.camp * camp.size + POINTS.bossCamp : camp.boss ? POINTS.bossCamp : eliteLast || hunterLast ? POINTS.eliteCamp + POINTS.camp * (camp.size - 1) : POINTS.camp * camp.size;
  const label = camp.wezaemonVisit ? 'duelo superado' : camp.massAttack ? 'horda derrotada' : camp.temp ? 'emboscada superada' : camp.route ? 'patrulla abatida' : 'guarida limpia';
  addPoints(bonus, camp.hunter ? 'subjefe errante' : label);
  player.hp = Math.min(player.maxHp, player.hp + (hunterLast ? 35 : 20));
  sfx.taiko(1.1);
  if (hunterLast) {
    showMsg(`¡ ${KINDS[last].name.toUpperCase()} ABATIDO !\n+${bonus}  ·  +35 vida${relicName ? `\n✦ Ha soltado: ${relicName}` : ''}`, 2.6);
    return;
  }
  const title = camp.massAttack ? `— HORDA DERROTADA · ${camp.massAttack.waves.length}/${camp.massAttack.waves.length} —` : (camp.boss === last || (eliteLast && camp.elite === last)) ? `¡ ${KINDS[last].name.toUpperCase()} ABATIDO !` : `— ${label.toUpperCase()} —`;
  const chest = camp.chest && camp.chest.state === 'sealed' ? '\nel cofre se ha abierto' : '';
  const drop = relicName ? `\n✦ Ha soltado: ${relicName}` : '';
  if (camp.chest) unseal(camp.chest);
  if (onDungeonCampCleared(camp)) return;
  const townStatus = onTownCampCleared(camp);
  if (camp.trial) setSeal(camp.trial.place,false);
  if (camp.technique && earnTechnique(camp.technique)) {
    saveVault();
    sfx.chime(true); skyFlash(0.6);
    showMsg(`${title}\n— HAS GANADO ${TECHNIQUES[camp.technique].name.toUpperCase()} —${drop}\nPaso abierto · O para usarla`, 3.8);
    return;
  }
  if (camp.trial) {
    showMsg(`${title}\nPaso abierto · habla con ${camp.trial.place.master}${drop}`, 2.6);
    return;
  }
  if (townStatus.liberated) return;
  if (openedNorth) {
    showMsg(`${title}${drop}\n↑ Paso del Eclipse abierto · Altar de revancha a la derecha de la puerta`, 5);
    return;
  }
  showMsg(`${title}\n+${bonus}  ·  +20 vida${drop}${chest}${townStatus.note}`, relicName || townStatus.note ? 3.2 : 2.2);
}
