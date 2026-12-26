// The player's moves: walking, dashing and the katana combo, hit detection included.
import { onPlayerHit, spirit } from './battle';
import { bossHit, damageTaken } from './boss-mechanics';
import * as THREE from 'three';
import { sam } from './avatar';
import { sigilBonus } from './hero-blades';
import { impactStroke, signatureImpact } from './combat-strokes';
import { bossInk, weaponStrike } from './boss-attack-fx';
import { TEMPLES } from './map';
import { beginElementalCut, cutElement } from './melee-elements';
import { elementalImpact, markEnemy, plungeImpact } from './melee-fx';
import { classSweepFx } from './class-sweep-fx';
import { rushTrail } from './weapon-flourish';
import { sparkBurst } from './katana-fx';
import { canTargetEnemy, enemies, KINDS } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { shidenReads } from './shiden-boss';
import { roninReads } from './ronin-maldito';
import { showMsg } from './hud';
import { dmgMult, dashCdMult, runMult } from './upgrades';
import { applyWeapon, weapon, type Weapon } from './weapons';
import { resonance } from './dawn-effects';
import { RUNES } from './dawn-catalogue';
import { gainWeaponXp, weaponCharge, weaponDaze, weaponDmg, weaponHeal, weaponReach, weaponSpeed } from './weapon-upgrades';
import { charge } from './special';
import { orbAirRelease, orbAscent } from './orb-motion';
import { chargeRanged, tryElementalOrb } from './elemental-orb';
import { critMult, rollCrit } from './progression';
import { kiFromHit } from './ki';
import { hitChests, chestInReach } from './loot';
import { burst, dashGhost, dashRing, impactRing } from './fx';
import { sfx, panOf } from './sfx';
import { collide, meetsEave, roofBelow } from './physics';
import { groundY } from './terrain';
import { roadPuddleAt, surfaceY, wadeDepth } from './structures';
import { ripple, wadeSplash, playerWake, WADE_SINK } from './water';
import { rimLight } from './world';
import { player, state, keys } from './state';
import { angDiff } from './utils';
import { reactToOniHit } from './enemy-reactions';
import { GroundStride, heroMotion } from './body-motion';
import { cameraKick, cameraPunch, hitShake } from './hit-feel';
import { spawnJinCircularTrail } from './vfx-art';
import { spawnElementalCut } from './elemental-cut';
import { jinRift } from './jin-rift';
import { moonSever, roninMoon } from './ronin-moon';
import { spiritImpact } from './eteru-combat';
import { spray } from './particles';
import { flare } from './flare';
import { kuroOpeningCombat } from './kuro-castle';
import { stepTravel } from './attack-timing';
import type { AttackKind, Enemy } from './types';
import { shieldRadius } from './calamity-ward';
import { repelFromDome } from './ward-boundary';
import { DASH_SPEED, DASH_TIME, followDistance, rushStep, stopBeforeTarget, attackForm, attackMove, sweepSchools, plungeDistance, plungeMotion, type Move, type Strike } from './combat-moves';

const JUMP_VEL = 9.8;
const GRAVITY = 26;

const DOUBLE_TAP_MS = 320;
let secondUntil = -Infinity, doublePeak = 0, boosted = false;

function doJump(groundBase: number, now = performance.now()) {
  player.vy = JUMP_VEL * (1 - 0.15 * depth);
  boosted = false;
  secondUntil = now + DOUBLE_TAP_MS;
  doublePeak = groundBase + player.vy ** 2 / GRAVITY;
  player.jumpY = 0.01;
  player.jumpBuf = 0;
  player.landT = 0;
  player.airDashUsed = false;
  sfx.jump();
  if (depth > 0.1) {
    wadeSplash(player.pos.x, groundBase + depth * WADE_SINK, player.pos.z, 0.75);
    ripple(player.pos.x, player.pos.z, 1.0);
  } else {
    burst(new THREE.Vector3(player.pos.x, groundBase + 0.08, player.pos.z), 0xc9b38a, 10, 2.4, 0.1);
  }
}

function secondJump(speed: number) {
  boosted = true;
  secondUntil = -Infinity;
  player.vy = speed;
  player.jumpBuf = 0;
  sfx.jump();
  burst(player.pos.clone(), 0x96e7ff, 16, 3.2, 0.12);
}

export function tryOrbAttack(now = performance.now()) {
  if (player.stunT > 0 || player.orbCast?.drop || (plunging() && !player.hitDone)) return;
  const ascent = orbAscent(now, secondUntil, player.vy, player.pos.y, doublePeak, GRAVITY);
  const airRelease = orbAirRelease(player.jumpY, player.vy, ascent, GRAVITY);
  // Validate the element and spend one charge before consuming the double jump.
  if (!tryElementalOrb(airRelease)) return;
  clearAttackQueue();
  if (airRelease !== null) player.dashT = 0;
  if (ascent > 0) secondJump(ascent * GRAVITY);
}

export function tryJump(now = performance.now()) {
  if (!state.playing || state.dead || player.stunT > 0 || player.dancing || player.orbCast?.drop || (plunging() && !player.hitDone)) return;
  if (player.jumpY === 0 && player.vy <= 0) {
    doJump(player.pos.y, now);
  } else if (now <= secondUntil && player.vy > 0) {
    // Aim for twice the original apex, independent of how fast the second tap was.
    secondJump(Math.sqrt(2 * GRAVITY * Math.max(0, doublePeak - player.pos.y)));
  } else {
    player.jumpBuf = 0.14;
  }
}

// K / click chain the current weapon's three cuts; L is the weapon's own heavy attack.
let queued: AttackKind | undefined;
let launchHeight = 0, advance = 0, followStep = 0;
let rushDuration = 0, rushGap = 0;
let wake: ReturnType<typeof rushTrail> | undefined;
const rushOrigin = new THREE.Vector3();
const plunging = () => player.attackT >= 0 && player.attackKind === 'combined' && player.melee;
const currentMove = (w: Weapon) =>
  attackMove(player.melee ? attackForm(w.id, w.form) : w.form ?? 'katana', player.attackKind, player.combo, state.cls);
export function clearAttackQueue() { queued = undefined; }

// Only the last deliberate input is stored. Never cut off the final strike
// of a flurry or the landing of a leap to begin the next move.
function chainTime(kind: AttackKind, move: Move) {
  const cancel = kind === 'heavy' || kind === 'combined' ? 0.85 : 0.6;
  return player.attackDur * Math.max(cancel, move.strikes[move.strikes.length - 1].at + 0.06);
}

export function tryAttack(kind: AttackKind = 'light') {
  const combined = kind === 'combined';
  const heavy = combined || kind === 'heavy';
  const sweep = kind === 'sweep';
  if (player.dancing || player.stunT > 0 || player.orbCast?.drop) return;
  const w = weapon();
  if (player.attackT >= 0) {
    const current = currentMove(w);
    const remaining = chainTime(kind, current) - player.attackT;
    if (remaining > 0) {
      if (remaining <= 0.145) queued = kind;
      return;
    }
  }
  clearAttackQueue();
  const chained = player.attackT >= 0 || state.time - player.lastAttackEnd < 0.55;
  if (heavy) player.combo = 3;
  else if (sweep) player.combo = 2;
  else player.combo = chained && player.combo < 2 ? player.combo + 1 : 0;
  beginElementalCut(w.temple);
  player.orbCast = null;
  player.melee = true;
  player.attackKind = kind;
  followStep = 0;
  player.rushing = false;
  player.attackT = 0; player.hitDone = false;
  const move = currentMove(w);
  player.attackDur = move.duration * (combined ? THREE.MathUtils.clamp(weaponSpeed(w), .9, 1.12) : weaponSpeed(w));
  if (combined) {
    launchHeight = player.jumpY;
    secondUntil = -Infinity;
    player.dashT = 0;
    player.jumpBuf = 0;
    player.vy = 0;
  }
  if (move.air) player.invuln = Math.max(player.invuln, player.attackDur * 0.6);
  // brief air hang when striking mid-jump
  if (!combined && player.jumpY > 0.05) player.vy = Math.max(player.vy, 2.2);
  // Directional input takes priority, just like V. From rest allow a small
  // correction toward a target ahead, never a turn toward an enemy behind us.
  if (kind === 'heavy') {
    const dir = moveInput();
    if (dir.lengthSq() > .01) player.face = Math.atan2(dir.x,dir.z);
    else {
      let best = DASH_TIME*DASH_SPEED + move.reach + weaponReach(w);
      const facing = player.face;
      for (const en of enemies) {
        const dx = en.g.position.x-player.pos.x, dz = en.g.position.z-player.pos.z;
        const d = Math.hypot(dx,dz);
        if (!canTargetEnemy(en) || d >= best || d < .01) continue;
        const angle = Math.atan2(dx,dz);
        if (Math.abs(angDiff(angle,facing)) > .5) continue;
        best = d;
        player.face = angle;
      }
    }
    player.dashT = 0;
    player.rushing = true;
    rushDuration = Math.min(DASH_TIME, player.attackDur * move.strikes[0].at);
    rushGap = 0;
    wake = undefined;
    sfx.dash();
    return;
  }
  // auto-aim: turn towards the closest oni in reach, otherwise keep the current heading
  const rch = weaponReach(w);
  let best = 4.5 + rch, aim = null;
  for (const en of enemies) {
    if (!canTargetEnemy(en)) continue;
    const d = Math.hypot(en.g.position.x - player.pos.x, en.g.position.z - player.pos.z) - shieldRadius(en);
    if (d < best) { best = d; aim = en; }
  }
  if (sweep) showMsg(sweepSchools[state.cls].name.toUpperCase(), .85);
  else if (aim) player.face = Math.atan2(aim.g.position.x - player.pos.x, aim.g.position.z - player.pos.z);
  else { const c = chestInReach(player.pos.x, player.pos.z, 3.2 + rch); if (c) player.face = Math.atan2(c.x - player.pos.x, c.z - player.pos.z); }
  // Close part of the gap left by knockback, without dragging the player past a nearby target.
  if (aim && kind === 'light') followStep = followDistance(best,move.reach + rch);
  if (combined) {
    // Stop short of the target even when it is already within striking range.
    advance = plungeDistance(aim ? best : undefined);
    showMsg('¡ GOLPE COMBINADO !', 0.9);
  }
}
function dashColor() {
  return state.cls === 'igris' ? 0xff4b24 : state.cls === 'lumen' ? 0x54ffd4 : state.cls === 'jinwoo' ? 0x9458ff : undefined;
}

export function tryDash() {
  if (!state.playing || state.dead || player.stunT > 0 || player.dashCd > 0 || player.dancing || player.orbCast?.drop || (plunging() && !player.hitDone)) return;
  const airborne = player.jumpY > 0.05;
  if (airborne && player.airDashUsed) return;
  const mv = moveInput();
  if (mv.lengthSq() < 0.01) mv.set(Math.sin(player.face), 0, Math.cos(player.face));
  player.rushing = false;
  resonance.dodge(state.time);
  player.dashDir.copy(mv.normalize()); player.dashT = DASH_TIME; player.dashCd = 0.75 * dashCdMult(); player.invuln = 0.3;
  clearAttackQueue();
  player.snareT = 0;
  if (airborne) { player.airDashUsed = true; player.vy = Math.max(0, player.vy * 0.25); }
  player.face = Math.atan2(mv.x, mv.z);
  dashRing(player.pos, dashColor());
  sfx.dash();
  if (!airborne && depth > 0.1) wadeSplash(player.pos.x, player.pos.y + depth * WADE_SINK, player.pos.z, 0.9);
}
export function moveInput() {
  const ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), iz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw), rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw);
  const v = new THREE.Vector3(fx * iz + rx * ix, 0, fz * iz + rz * ix);
  return v.lengthSq() > 0 ? v.normalize() : v;
}

const tmp = new THREE.Vector3();
let ghostGap = 0, depth = 0;
const stride = new GroundStride();
export function repelPlayer(center: THREE.Vector3, radius: number) {
  const p = player.pos, x = p.x, z = p.z, feet = p.y;
  if (!repelFromDome(p, center, radius, .45, -Math.PI / 2 - player.face, collide, feet)) return;
  const floor = collide(p, .45, feet);
  p.y = Math.max(surfaceY(p.x, p.z) - wadeDepth(p.x, p.z) * WADE_SINK, floor, roofBelow(p, feet, x, z)) + player.jumpY;
  sam.root.position.copy(p);
}

export function updatePlayer(dt: number) {
  player.invuln = Math.max(0, player.invuln - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.snareT = Math.max(0, player.snareT - dt);
  if (player.stunT > 0) clearAttackQueue();
  player.stunT = Math.max(0, player.stunT - dt);
  player.jumpBuf = Math.max(0, player.jumpBuf - dt);
  player.landT = Math.max(0, player.landT - dt);
  if (player.attackT < 0 || player.dancing) player.orbCast = null;
  // Techniques borrow the attack timer with hitDone already set.
  if (player.attackT < 0 || (player.attackT === 0 && player.hitDone) || player.dancing) {
    player.melee = false;
    player.attackKind = 'light';
  }
  const { x: fromX, z: fromZ, y: feet } = player.pos;
  const leap = plunging() && !player.hitDone;
  if (!player.melee || player.attackKind !== 'heavy' || player.attackT >= rushDuration || player.stunT > 0) {
    player.rushing = false;
    wake = undefined;
  }
  const dropping = player.orbCast?.drop;
  const mv = state.kiCharging || dropping || leap || player.rushing || player.stunT > 0 ? new THREE.Vector3() : moveInput();   // a calamity's shockwave stuns you (calamity-ward.ts)   // focusing Ki (ki.ts) roots you
  const airborne = player.jumpY > 0.02 || player.vy > 0;
  // Shift: run (to cross the open world); attacking slows you down
  let speed = (keys.ShiftLeft || keys.ShiftRight ? 10 : 5.6) * runMult();
  if (player.attackT >= 0) speed = 5.6 * (airborne ? 0.55 : 0.35);
  if (player.snareT > 0) speed *= 0.53;
  if (!airborne) speed *= 1 - 0.4 * depth;      // wading through the river is slow
  const freeStride = !airborne && !player.dancing && !leap && !player.rushing
    && player.dashT <= 0 && player.attackT < 0 && mv.lengthSq() > 0;
  if (!freeStride || !player.moving) stride.reset();
  if (player.dancing) {
    // the sword dance moves you (blade-dance.ts)
    player.jumpY = 0; player.vy = 0; player.airDashUsed = false;
  } else if (leap) {
    const now = plungeMotion(player.attackT / player.attackDur, launchHeight);
    const next = plungeMotion((player.attackT+dt) / player.attackDur, launchHeight);
    const travel = (next.travel-now.travel)*advance;
    player.pos.x += Math.sin(player.face)*travel;
    player.pos.z += Math.cos(player.face)*travel;
    player.jumpY = next.height;
    player.vy = dt > 0 ? (next.height-now.height)/dt : 0;
    if (next.travel === 1) {
      player.vy = 0;
      player.airDashUsed = false;
      player.landT = .17;
    }
  } else if (player.rushing) {
    rushOrigin.copy(player.pos);
    const x = Math.sin(player.face), z = Math.cos(player.face);
    let travel = rushStep(player.attackT,dt,rushDuration) * (airborne ? 1 : 1 - .3*depth);
    for (const en of enemies) {
      if (en.hp <= 0) continue;
      const dx = en.g.position.x-fromX, dz = en.g.position.z-fromZ;
      travel = stopBeforeTarget(travel,dx*x+dz*z,dx*z-dz*x,en.scale);
    }
    // Substeps keep thin fences solid on a slow frame.
    while (travel > 0) {
      const step = Math.min(.3,travel);
      player.pos.x += x*step;
      player.pos.z += z*step;
      collide(player.pos,.45,feet);
      travel -= step;
    }
  } else if (player.dashT > 0) {
    // Take just the remaining fraction on the last frame. V and L then
    // cover the same distance even when frame time does not divide .2 s.
    const travel = DASH_SPEED * Math.min(dt, player.dashT);
    player.dashT = Math.max(0,player.dashT - dt);
    player.pos.addScaledVector(player.dashDir, travel * (airborne ? 1 : 1 - 0.3 * depth));
    // the halo: an after-image every few centimetres, brighter at the start of the dodge
    if ((ghostGap -= travel) <= 0) { ghostGap = 0.45; dashGhost(player.pos, player.face, 0.4 + player.dashT * 3, dashColor()); }
  } else if (mv.lengthSq() > 0) {
    player.pos.addScaledVector(mv, freeStride ? stride.advance(mv, speed, dt) : speed * dt);
    if (player.attackT < 0) player.face += angDiff(Math.atan2(mv.x, mv.z), player.face) * Math.min(1, dt * 12);
  }
  if (boosted && player.vy > 0 && !leap && meetsEave(player.pos, fromX, fromZ, feet, doublePeak)) {
    player.pos.x = fromX;
    player.pos.z = fromZ;
  }
  const obstacle = collide(player.pos, 0.45, feet);
  const roof = roofBelow(player.pos, feet, fromX, fromZ);
  // in the river the feet sink into the bed, so the water comes up to the knees
  const want = wadeDepth(player.pos.x, player.pos.z);
  depth += (want - depth) * Math.min(1, dt * 8);
  const surface = surfaceY(player.pos.x, player.pos.z);
  const groundBase = Math.max(surface - depth * WADE_SINK, obstacle, roof);
  // Puddles are only a film over the road. They must never slow movement or lower the feet.
  const outside = !state.indoors && !state.inDungeon && groundBase <= surface;
  const puddle = outside && want <= .02 && roadPuddleAt(player.pos.x, player.pos.z)
    && surface <= groundY(player.pos.x, player.pos.z) + .06;
  const waterContact = puddle ? .01 : outside && want > .02 ? want : 0;
  let landed = false;
  // Keep the airborne trajectory in world space. Walking off an edge starts
  // a fall, but walking down a sloped roof or an ordinary step stays grounded.
  const stepDown = roof === groundBase ? Math.max(.4, 1.35 * Math.hypot(player.pos.x - fromX, player.pos.z - fromZ)) : .4;
  const falling = feet - groundBase > stepDown;
  if (dt > 0 && !leap && !player.dancing && (player.jumpY > 0 || player.vy > 0 || falling)) {
    let y = feet;
    // Hold a descending cast just until release, then resume the same fall speed.
    const hold = player.orbCast?.drop && player.vy <= 0 && player.attackT < player.orbCast.release;
    if (player.dashT > 0) {
      player.vy = 0;
    } else if (!hold) {
      const g = player.attackT >= 0 && !dropping ? GRAVITY * 0.55 : player.vy < 0 ? GRAVITY * 1.15 : GRAVITY;
      y += (player.vy - 0.5 * g * dt) * dt;
      player.vy -= g * dt;
    }
    player.jumpY = y - groundBase;
    if (player.jumpY <= 0) {
      boosted = false;
      secondUntil = -Infinity;
      const impact = THREE.MathUtils.clamp(-player.vy / 12, 0, 1);
      player.jumpY = 0; player.vy = 0; player.airDashUsed = false; player.landT = 0.16;
      landed = true;
      sfx.land(impact);
      if (puddle) {
        wadeSplash(player.pos.x, surface, player.pos.z, .38 + impact * .22, waterContact);
      } else if (waterContact) {
        wadeSplash(player.pos.x, groundBase + depth * WADE_SINK, player.pos.z, 0.65 + impact * 0.45);
        ripple(player.pos.x, player.pos.z, 0.9 + impact * 0.4);
      } else {
        burst(new THREE.Vector3(player.pos.x, groundBase + 0.08, player.pos.z), 0xc9b38a, Math.round(10 + impact * 10), 2.5 + impact * 1.5, 0.11);
      }
      if (player.jumpBuf > 0) doJump(groundBase);
    }
  }
  player.pos.y = groundBase + player.jumpY;
  if (player.rushing && dt > 0) {
    const distance = Math.hypot(player.pos.x-fromX,player.pos.z-fromZ);
    if (distance > .001) {
      wake ??= rushTrail(rushOrigin,player.face,kuroOpeningCombat());
      wake(player.pos);
      for (; rushGap < distance; rushGap += .46) {
        tmp.lerpVectors(rushOrigin,player.pos,rushGap/distance);
        dashGhost(tmp,player.face,.78,state.cls === 'jinwoo' ? 0x35eaff : cutElement.glow);
      }
      rushGap -= distance;
    } else player.rushing = false;
  }
  player.moving += ((mv.lengthSq() > 0 ? 1 : 0) - player.moving) * Math.min(1, dt * 10);
  if (player.jumpY <= 0.05) player.walk += dt * 10 * player.moving;
  const contact = player.jumpY === 0 && player.vy <= 0 ? waterContact : 0;
  playerWake(dt, player.pos.x - fromX, player.pos.z - fromZ, surface + (puddle ? .05 : .09), contact, landed);
  sam.root.position.copy(player.pos);
  sam.root.rotation.y = player.face;
  if (player.stunT > 0) sam.root.rotation.z = Math.sin(state.time * 7) * 0.07 * Math.min(1, player.stunT);   // reeling
  rimLight.position.set(player.pos.x - Math.sin(state.yaw) * 8, player.pos.y + 5, player.pos.z - Math.cos(state.yaw) * 8); rimLight.target.position.copy(player.pos);

  if (player.attackT <= 0 || player.dancing) {
    clearAttackQueue();
  }
  if (player.attackT >= 0) {
    const previous = player.attackT / player.attackDur;
    player.attackT += dt;
    const p = Math.min(1, player.attackT / player.attackDur);
    const w = weapon(), move = currentMove(w);
    const combined = player.attackKind === 'combined';
    const sweep = player.attackKind === 'sweep';
    const [from, to] = move.lungeAt ?? [0.2, 0.55];
    const stride = move.lunge * player.attackDur + (player.melee ? followStep / (to-from) : 0);
    const travel = stride * (stepTravel(p, from, to) - stepTravel(previous, from, to));
    if (travel > 0 && !player.orbCast && !combined && !player.dancing && !sweep) {
      player.pos.x += Math.sin(player.face) * travel;
      player.pos.z += Math.cos(player.face) * travel;
      collide(player.pos, 0.45, player.pos.y);
    }
    if (!player.hitDone) {
      for (const [i, strike] of move.strikes.entries()) {
        // Start the whoosh on release. Even on a long wind-up the sound
        // peaks at the strike, and hitstop delays the next sound with it.
        const release = Math.max(i ? move.strikes[i - 1].at : 0, strike.at - 0.13 / player.attackDur);
        if (previous <= release && p > release) {
          const heavy = player.combo === 3;
          sfx.swing({
            power: i ? 0.7 : combined ? 2 : heavy ? 1.6 : player.combo === 2 ? 1.35 : 1,
            pan: strike.offset ?? (heavy ? 0 : player.combo === 1 ? 0.3 : -0.3)
          });
        }
        if (previous >= strike.at || p < strike.at) continue;
        const reach = move.reach + weaponReach(w);
        const compactEffects = kuroOpeningCombat();
        const jinHeavy = player.melee && state.cls === 'jinwoo' && player.attackKind === 'heavy';
        const riftHand = jinHeavy ? (i%2 ? -1 : 1) : 0;
        const last = i === move.strikes.length - 1;
        strikeWith(w, strike, reach, player.combo >= 2, last, riftHand);
        if (riftHand) {
          jinRift(player.pos, player.face + (strike.offset ?? 0), reach, strike, cutElement,
            riftHand, last, compactEffects);
        } else if (player.melee) {
          if (sweep && strike.arc === Math.PI) {
            classSweepFx(state.cls, player.pos, player.face, reach, cutElement, compactEffects, i > 0, last);
            sfx.technique(sweepSchools[state.cls].cue, last ? 'cast' : 'swing', 0, last ? .58 : .34);
          }
          if (w.temple && !combined && !sweep) {
            // Share the guardian's impact renderer, using the player's actual arc and reach.
            const kind = TEMPLES.find(t => t.technique === w.temple)!.guardian;
            const crush = w.temple === 'fuego' || w.temple === 'rayo' || (w.temple === 'agua' && !!strike.quake);
            weaponStrike({kind, scale:1, swings:player.combo+i}, {
              origin:player.pos, yaw:player.face+(strike.offset ?? 0),
              move:{shape:'arc', angle:strike.arc, radius:reach, range:reach, power:strike.power,
                windup:0, recovery:0, color:w.glow}
            }, bossInk(kind)!, true, crush);
          } else {
            spawnElementalCut(player.pos, player.face, reach, strike, cutElement, {
              combo: player.combo, index: i, last, compact: compactEffects, combined, sweep
            });
          }
        }
        if (player.melee && state.cls === 'ronin') {
          roninMoon(player.pos, player.face, reach, strike, cutElement,
            { combo: player.combo, index: i, last, compact: compactEffects, combined, sweep });
        }
        if (combined) {
          const at = player.pos.clone().addScaledVector(tmp.set(Math.sin(player.face), 0, Math.cos(player.face)), 1.65);
          at.y = surfaceY(at.x, at.z);
          plungeImpact(at, player.face, compactEffects);
          state.shake = Math.max(state.shake, .58);
          sfx.taiko(.95);
          sfx.land(.92);
        }
        if (w.jinBlade && player.attackKind === 'light' && player.combo === 2 && i === move.strikes.length-1) {
          cameraKick(Math.sin(player.face), Math.cos(player.face), .8);
        }
        if (sweep && i === 0 && state.cls === 'jinwoo') {
          spawnJinCircularTrail(player.pos.clone(), player.face, reach, cutElement, compactEffects ? 0.68 : 1);
          const pulse = new THREE.Vector3();
          const count = compactEffects ? 10 : 16;
          for (let port = 0; port < count; port++) {
            const a = player.face + port * 2 * Math.PI / count;
            const x = Math.sin(a), z = Math.cos(a);
            pulse.set(player.pos.x + x * reach * .79, player.pos.y + .83, player.pos.z + z * reach * .79);
            spray('jinGlyph', pulse, cutElement.edge, compactEffects ? 1 : 2, .66, .065, {
              color2: cutElement.glow, life: compactEffects ? .42 : .78, gravity: .38, drag: .980, jitter: .15, noFloor: true,
              drift: tmp.set(x * 1.65 + z * .54, .44, z * 1.65 - x * .54),
            });
          }
        }
        if (strike.quake && !combined) {
          if (jinHeavy) sfx.taiko(.8);
          else quake(player.pos.clone().addScaledVector(tmp.set(Math.sin(player.face), 0, Math.cos(player.face)), 0.9), compactEffects);
        }
        if (i === move.strikes.length - 1) player.hitDone = true;
      }
    }
    if (queued && player.attackT >= chainTime(queued, move)) tryAttack(queued);
    else if (p >= 1) { player.orbCast = null; player.attackT = -1; player.melee = false; player.lastAttackEnd = state.time; player.attackKind = 'light'; }
  }
  // Keep the initial recoil readable before the invulnerability blink.
  sam.root.visible = !(player.invuln > 0 && state.time - state.lastHurt > .28 && player.dashT <= 0 && player.attackT < 0 && Math.floor(state.time * 20) % 2 === 0);
}

/** a heavy landing: a ring of dust and light runs along the ground and the camera shakes */
function quake(at: THREE.Vector3, compactEffects: boolean) {
  impactRing(at, cutElement.glow, 4.2);
  elementalImpact(at, true);
  burst(at.clone().setY(at.y + 0.2), 0xc9b38a, compactEffects ? 18 : 46, compactEffects ? 4 : 6, 0.16);
  burst(at.clone().setY(at.y + 0.4), 0xffffff, 18, 4, 0.12);
  state.shake = Math.max(state.shake, 0.65);
  sfx.taiko(0.8);
}

function legendBonus(w: Weapon, en: Enemy, distance: number, strike: Strike) {
  switch (w.legend) {
    case 'eclipse': return player.hp <= player.maxHp / 2 ? 1.35 : 1;
    case 'storm': return distance > 3 ? 1.3 : 1;
    case 'forge': return strike.quake ? 1.25 : 1;
    case 'winter': return en.state === 'recover' ? 1.3 : 1;
    case 'serpent': return en.hp <= en.maxHp / 3 ? 1.4 : 1;
    case 'war': return KINDS[en.kind].boss ? 1.25 : 1;
    case 'lotus': return en.hp >= en.maxHp ? 1.5 : 1;
    case 'crane': return player.hp >= player.maxHp ? 1.2 : 1;
    default: return 1;
  }
}

function strikeWith(w: Weapon, strike: Strike, reach: number, heavy: boolean, last: boolean, riftHand: -1 | 0 | 1) {
  if (depth > 0.1) ripple(player.pos.x + Math.sin(player.face) * 1.2, player.pos.z + Math.cos(player.face) * 1.2, heavy ? 1.3 : 0.9);
  const heading = player.face + (strike.offset ?? 0);
  let hits = 0, hitPan = 0, crits = 0, blocks = 0;
  for (const en of enemies) {
    if (!canTargetEnemy(en)) continue;
    tmp.subVectors(en.g.position, player.pos); tmp.y = 0;
    const d = tmp.length();
    const ang = Math.abs(angDiff(Math.atan2(tmp.x, tmp.z), heading));
    if (d >= reach + (shieldRadius(en) || .45 * en.scale) || ang > strike.arc) continue;
    const incoming = Math.atan2(-tmp.x, -tmp.z);
    const guarding = KINDS[en.kind].look?.shield && (en.state === 'idle' || en.state === 'chase')
      && Math.abs(angDiff(incoming, en.g.rotation.y)) < 1.05;
    const attack = en.attack;
    const parrying = en.state === 'windup' && attack?.move.shape === 'arc' && attack.move.parry
      && Math.abs(angDiff(incoming, attack.yaw)) < attack.move.angle;
    // Shiden and the Rōnin Maldito read the cut (shiden-boss.ts, ronin-maldito.ts): out of it, or a light one turned aside
    const read = guarding || parrying ? null : shidenReads(en, heavy) ?? roninReads(en, heavy);
    if (read === 'dodge') continue;
    const deflected = read === 'deflect';
    const blocked = (guarding || parrying || deflected) && !heavy && w.legend !== 'void';
    const bonus = blocked ? 1 : w.sigil
      ? sigilBonus(w.sigil, {
        finisher: player.attackKind === 'light' && player.combo === 2, heavy,
        hp: en.hp, maxHp: en.maxHp, boss: !!KINDS[en.kind].boss, playerHp: player.hp, playerMaxHp: player.maxHp
      })
      : w.legend ? legendBonus(w, en, d, strike) : 1;
    hits++; hitPan += panOf(en.g.position.x, en.g.position.z);
    // a critical blow (progression.ts): more damage, a golden spray and a harder stop
    const crit = !blocked && rollCrit();
    if (crit) crits++;
    const rune = w.design && !blocked
      ? resonance.trigger(w.design, en, state.time, state.lastHurt, player.attackKind, player.combo, player.maxHp) : undefined;
    if (rune !== undefined) {
      if (rune === 0) player.hp = Math.min(player.maxHp, player.hp + player.maxHp * .02);
      const at = rune === 1 || rune === 3 ? en.g.position : player.pos;
      impactRing(at, w.glow, 1.9);
      burst(at.clone().setY(at.y + 1), w.glow, 17, 2.4, .09);
      state.gain = '✦ ' + RUNES[rune].name.toUpperCase(); state.gainT = 1;
    }
    const magic = rune === 1 ? 1.2 : rune === 3 || blocked ? 1 : resonance.bonus(state.time,en);
    const dealt = strike.power * bonus * magic * (blocked ? 0.2 : 1) * (crit ? critMult() : 1) * dmgMult() * weaponDmg(w) * spirit() * damageTaken(en);
    en.hp -= dealt;
    if (!blocked) { onPlayerHit(en); bossHit(en, dealt, heavy); kiFromHit(crit); }
    en.flash = blocked ? 0.35 : 1;
    provoke(en);
    // Hold targets in range during a flurry. Only the last blow launches them.
    const push = !last ? 3 : heavy ? 12 : strike.power < .9 ? 4 : 8;
    en.knock.copy(tmp.normalize()).multiplyScalar(push / (en.big || blocked ? 3 : 1));
    if (blocked) blocks++;
    reactToOniHit(en, en.knock, blocked ? 0.35 : heavy ? 1.25 : crit ? 1.05 : 0.75,
      blocked ? 'block' : guarding && heavy ? 'break' : undefined);
    // the victim vibrates along the cut through the hitstop (bosses and big ones barely budge)
    hitShake(en, tmp.x, tmp.z, (blocked ? 0.04 : heavy ? 0.15 : crit ? 0.13 : strike.power < 0.9 ? 0.07 : 0.1) / (en.big ? 2 : 1));
    if (guarding && heavy) {
      staggerEnemy(en, 0.9);
      showMsg('¡ GUARDIA ROTA !', 0.9);
    } else if (parrying && blocked) {
      attack.parried = true;
      if (en.t > 0.24) showMsg(`¡ ${en.kind === 'duelista' ? 'EL DUELISTA' : KINDS[en.kind].name.split(',')[0].toUpperCase()} CONTRAATACA !`, 0.7);
      en.t = Math.min(en.t, 0.24);
    } else if ((strike.daze || ((w.sigil === 'kite' || w.sigil === 'seraph') && heavy)) && !blocked && en.state !== 'return') {
      // the staff rings the oni's head: big ones and bosses shake it off sooner
      const daze = (strike.daze ?? .4) * weaponDaze(w) * (en.big ? 0.35 : 1);
      staggerEnemy(en, daze);
      if (daze > 0.9) burst(new THREE.Vector3(en.g.position.x, en.g.position.y + 2 * en.scale, en.g.position.z), 0xffe27a, 10, 1.6, 0.1);
    } else if ((en.state === 'windup' || en.state === 'charge') && !en.big) staggerEnemy(en, 0.5);
    const contact = en.g.position.clone().addScaledVector(tmp, -(shieldRadius(en) || Math.min(.36 * en.scale, d * .4)));
    contact.y += Math.min(1.25 * en.scale, 1.65);
    // The shield rides the forearm, away from the centre of the hit volume.
    if (guarding && (blocked || heavy) && en.model?.shield) {
      en.model.shield.localToWorld(contact.set(0, 0, .08));
    }
    const slope = player.attackKind === 'sweep' ? 0.05 : strike.quake ? 3.8
      : riftHand ? .68*riftHand : player.combo >= 2 ? 0.13 : player.combo === 1 ? 0.91 : -0.78;
    if (!blocked && en.hp > 0) markEnemy(en, player.attackKind === 'combined');
    // Four overlapping flares and ice clusters obscure the alternating hands.
    // Save the full burst for the last beat of Jin's flurry.
    if (riftHand && !last && !blocked) {
      impactStroke(contact, heading, slope, cutElement.glow, .72, false, crit);
      continue;
    }
    if (!blocked && hits <= 2) {
      elementalImpact(contact, heavy);
      spiritImpact(contact,heading,cutElement,crit ? 1.38 : heavy && last ? 1.08 : .74);
      flare(contact, cutElement.edge, { size: heavy && last ? .59 : .36, life: .19 });
      const side = (player.combo === 1 ? -1 : 1) * 4;
      spray('streak', contact, cutElement.glow, heavy && last ? 14 : 8, 10, .044, {
        drift: tmp.set(Math.cos(heading)*side, 1.1, -Math.sin(heading)*side),
        color2: cutElement.edge, gravity: 14, drag: .966, life: .59
      });
    }
    impactStroke(contact, heading, slope, cutElement.glow, (heavy ? 1.24 : 1) * (kuroOpeningCombat() ? 0.78 : 1), !!blocked, crit);
    if (blocked || crit || heavy) {
      spray('streak', contact, blocked ? 0xff7922 : cutElement.glow, blocked ? 24 : 14, blocked ? 10 : 7, .026,
        { color2: blocked ? 0xffdf97 : cutElement.edge, gravity: 17, life: .68, drag: .967 });
    }
    if (bonus > 1 || (w.legend === 'void' && !heavy && (guarding || parrying))) burst(contact, w.glow, 9, 2.8, 0.09);
    if (!blocked && hits <= 3) signatureImpact(contact, heading, state.cls, heavy);
    // the ronin's finishers open once the blade has gone by (ronin-moon.ts)
    if (!blocked && heavy && last && hits <= 4 && state.cls === 'ronin') moonSever(en, contact, heading, slope, cutElement, hits - 1);
    if (crit) impactRing(en.g.position, 0xffc23a, 2.2);
    sparkBurst(contact, crit ? 14 : heavy ? 9 : 5, heavy ? 5.5 : 4.5);
  }
  const struck = hitChests(player.pos.x, player.pos.z, heading, reach, strike.arc === Math.PI, strike.arc);
  if (struck && !hits) { state.hitStop = 0.05; state.shake = Math.max(state.shake, 0.15); sfx.hit({ heavy: false, pan: 0, count: 1 }); }
  if (!hits) return;
  heroMotion.contact(state.time, riftHand || (player.combo === 1 ? -1 : 1), blocks > 0, heavy, crits > 0);
  const heal = weaponHeal(w), chg = weaponCharge(w);
  if (heal) player.hp = Math.min(player.maxHp, player.hp + heal * hits);
  if (chg) charge(chg * hits);
  gainWeaponXp((heavy ? 6 : 4) * hits, w, () => applyWeapon());
  chargeRanged(0.035 * hits);
  // Short accents on the way through a flurry, full stop on the finisher.
  const stop = strike.power < 0.9 ? 0.032 : heavy ? 0.088 : 0.055;
  state.hitStop = Math.max(state.hitStop, stop + (crits ? 0.026 : 0) + Math.min(0.022, (hits - 1) * 0.008));
  if (crits) { state.gain = '¡ CRÍTICO !'; state.gainT = 0.9; }
  state.shake = Math.max(state.shake, heavy ? 0.35 : strike.power < 0.9 ? 0.12 : 0.2);
  // the camera rides the weight of the cut: a jolt along it, and a punch-in on the heavy and critical ones
  cameraKick(Math.sin(heading), Math.cos(heading), heavy ? 2.4 : crits ? 1.8 : strike.power < 0.9 ? 0.8 : 1.2);
  if (heavy || crits) cameraPunch(heavy ? 9 : 6);
  sfx.hit({ heavy, pan: hitPan / hits, count: hits });
  if (w.form === 'staff') sfx.rings(hitPan / hits);
}
