import * as THREE from 'three';
import { provoke, staggerEnemy } from './enemy-ai';
import { canTargetEnemy, enemies } from './enemies';
import { fragments } from './technique-art';
import { impactRing } from './fx';
import { spray } from './particles';
import { scene } from './renderer';
import { panOf, sfx } from './sfx';
import { player, state } from './state';
import { surfaceY } from './structures';
import { TECHNIQUES } from './techniques';
import type { Enemy } from './types';
import { dmgMult } from './upgrades';
import { ribbons } from './special-ribbons';
import { specialDamage } from './special-damage';
import { flare } from './flare';
import { makeFireBladeMat } from './vfx-art';
import { preserveInk } from './technique-finish';
import { markCombatFx } from './materials';

const RANGE = 14;
const WINDUP = 0.32, FADE = 0.55;
const BURN_TICKS = 6, TICK_TIME = 0.6;
const HIT_DAMAGE = 2.5, BURN_DAMAGE = 1.6;
const FIRE = TECHNIQUES.cuatroLlamas.color, GOLD = 0xffd089;

const blade = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.3, -0.9, 0.15, -2.7, 0.82, -4.2);
  shape.bezierCurveTo(0.76, -2.8, 1.3, -1, 0, 0);
  return new THREE.ShapeGeometry(shape, 24).rotateX(Math.PI / 2);
})();

interface Flame { target?: Enemy; point: THREE.Vector3; angle: number; visual: THREE.Group }
interface Cast {
  group: THREE.Group;
  flames: Flame[];
  outer: THREE.ShaderMaterial;
  core: THREE.ShaderMaterial;
  time: number;
  force: number;
}
const casts: Cast[] = [];
const burning = new Map<Enemy, { ticks: number; remaining: number; damage: number }>();

function drawFlames(cast: Cast) {
  const travel = (Math.min(1, cast.time / WINDUP))**1.65, fade = 1 - Math.max(0, cast.time - WINDUP) / FADE;
  cast.outer.uniforms.uOpacity.value = .92 * fade;
  cast.core.uniforms.uOpacity.value = 0.96 * fade;
  for (const { point, angle, visual } of cast.flames) {
    const offset = 5.6 * (1 - travel);
    const arc = Math.sin(Math.PI*travel);
    const theta = angle + .68*(1-travel);
    visual.position.set(point.x - Math.sin(theta)*offset, point.y + 1.65*(1-travel) + arc*.9, point.z - Math.cos(theta)*offset);
    visual.rotation.set(.28 + .27*arc - (1-fade)*.67, theta + arc*.38, .54 + arc*.71, 'YXZ');
    const scale = .85 + travel * .4;
    visual.scale.set(scale * fade, scale, scale * (.38 + .62 * fade));
  }
}

export function startFourFlames() {
  const nearest = enemies.flatMap(enemy => {
    const p = enemy.g.position, distance = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    return distance <= RANGE && canTargetEnemy(enemy) ? [{ enemy, distance }] : [];
  }).sort((a, b) => a.distance - b.distance).slice(0, 4);
  const forwardX = Math.sin(player.face), forwardZ = Math.cos(player.face);
  const x = player.pos.x + forwardX * 5, z = player.pos.z + forwardZ * 5;
  const group = new THREE.Group(); group.name = TECHNIQUES.cuatroLlamas.name;
  const outer = preserveInk(makeFireBladeMat(0xffb339, 0xff3908, 0x8f0618, .92));
  outer.blendDst = THREE.OneMinusSrcAlphaFactor;
  const core = makeFireBladeMat(0xffffff, GOLD, FIRE, 0.96);
  const cast: Cast = { group, flames: [], outer, core, time: 0, force: dmgMult() };
  for (let i = 0; i < 4; i++) {
    const target = nearest[nearest.length >= 3 ? i % nearest.length : 0]?.enemy;
    const point = target ? target.g.position.clone().add(new THREE.Vector3(0, target.scale * 0.95, 0))
      : new THREE.Vector3(x, surfaceY(x, z) + 0.8, z);
    const visual = new THREE.Group(); group.add(visual);
    const trail = new THREE.Mesh(blade, outer); trail.scale.set(.93, 1, 1.08); visual.add(trail);
    const feather = new THREE.Mesh(blade, outer);
    feather.scale.set(.49, 1, .76);
    feather.rotation.set(.12, .24, .42);
    visual.add(feather);
    const edge = new THREE.Mesh(blade, core); edge.scale.set(.16, 1, .91); edge.position.y = 0.025; visual.add(edge);
    cast.flames.push({ target, point, angle: player.face + (i + 0.5) * Math.PI / 2, visual });
  }
  // one star per point struck (several flames can share an oni): aviso while the flames fly in, then the burst.
  // `point` follows its oni during the windup (updateFourFlames), and the flare reads it live.
  const starred = new Set<Enemy | undefined>();
  for (const { target, point } of cast.flames) {
    if (starred.has(target)) continue;
    starred.add(target);
    flare(point, FIRE, { pre: WINDUP, life: 0.55, size: 0.95, follow: true });
  }
  if (nearest.length) {
    const aim = nearest[0].enemy.g.position;
    player.face = Math.atan2(aim.x - player.pos.x, aim.z - player.pos.z);
  }
  drawFlames(cast); casts.push(cast); scene.add(markCombatFx(group));
  sfx.technique('cuatroLlamas', 'cast');
}

function ignite(cast: Cast) {
  const strikes = new Map<Enemy, number>();
  const impacts = new Set<Enemy | undefined>();
  for (const flame of cast.flames) {
    const { target, point } = flame;
    if (target && enemies.includes(target) && canTargetEnemy(target)) strikes.set(target, (strikes.get(target) ?? 0) + 1);
    const drift = new THREE.Vector3(Math.sin(flame.angle) * 6, .6, Math.cos(flame.angle) * 6);
    fragments('cuatroLlamas', point, GOLD, 32, 5, .16, drift);
    if (impacts.has(target)) continue;
    impacts.add(target);
    // A blade without a living lock can still land on an enemy at its impact point.
    if (!target || !enemies.includes(target) || !canTargetEnemy(target)) {
      for (const e of enemies) {
        const p = e.g.position;
        if (canTargetEnemy(e) && Math.hypot(p.x-point.x,p.z-point.z) < 1.6+.4*e.scale && !strikes.has(e)) strikes.set(e,1);
      }
    }
    ribbons('cuatroLlamas', point, BURN_TICKS*TICK_TIME, (mesh, t, age) => {
      if (target && canTargetEnemy(target)) mesh.position.copy(target.g.position);
      else mesh.position.y = surfaceY(mesh.position.x, mesh.position.z);
      const pulse = Math.max(0, Math.cos(age*2*Math.PI/TICK_TIME)) ** 6;
      const r = Math.min(1,age*6)*(.64+.36*(1-t)**4+.22*pulse);
      mesh.scale.set(r, .46+.54*(1-t)**4+.28*pulse, r);
      mesh.rotation.y = flame.angle + 13*t;
    });
    impactRing(point, FIRE, 3.2);
    // the blade of fire bursts into a fountain of embers, sparks and a lick of smoke
    spray('ember', point, 0xffe08a, 60, 8, 0.09, { gravity: 2, life: 1.5, drag: 0.95, lift: 0.6, flutter: 0.8, color2: 0xff3c00 });
    spray('glow', point, 0xffb050, 16, 3, 0.2, { gravity: -1, life: 0.7, drag: 0.92, color2: 0xff5a10 });
    spray('smoke', point, 0x2b211c, 4, 1.2, 0.9, { gravity: -1.3, life: 2, drag: 0.94, grow: 1, jitter: 0.3, color2: 0x4d3a2e });
  }
  for (const [enemy, hits] of strikes) {
    specialDamage(enemy, hits * HIT_DAMAGE * cast.force, 'cuatroLlamas');
    enemy.flash = 1;
    provoke(enemy);
    if (enemy.state !== 'return') staggerEnemy(enemy, 0.85);
    if (canTargetEnemy(enemy)) burning.set(enemy, { ticks: BURN_TICKS, remaining: TICK_TIME, damage: BURN_DAMAGE * cast.force });
  }
  const at = cast.flames[0].point;
  sfx.technique('cuatroLlamas', 'finish', panOf(at.x, at.z));
  if (strikes.size) state.shake = Math.max(state.shake, 0.55);
}

function removeCast(cast: Cast) {
  scene.remove(cast.group); cast.outer.dispose(); cast.core.dispose();
}

export function updateFourFlames(dt: number) {
  for (const [enemy, burn] of burning) {
    if (!enemies.includes(enemy) || !canTargetEnemy(enemy)) { burning.delete(enemy); continue; }
    burn.remaining -= dt;
    while (burn.remaining <= 0 && burn.ticks > 0 && canTargetEnemy(enemy)) {
      burn.remaining += TICK_TIME; burn.ticks--; specialDamage(enemy, burn.damage, 'cuatroLlamas');
      enemy.flash = Math.max(0.45, enemy.flash);
      const p = enemy.g.position.clone().add(new THREE.Vector3(0, enemy.scale * 0.7, 0));
      fragments('cuatroLlamas', p, FIRE, 10, 3, 0.13);
      // the burn: flames lick up off the oni, embers and a wisp of smoke rise from it
      spray('ember', p, 0xffd27a, 14, 1.5, 0.08, { gravity: -3, life: 1.2, drag: 0.95, flutter: 0.8, jitter: 0.35 * enemy.scale, color2: 0xff3c00 });
      spray('smoke', p.setY(p.y + 0.6 * enemy.scale), 0x2b211c, 1, 0.4, 0.8, { gravity: -1.2, life: 1.6, drag: 0.94, grow: 1, color2: 0x4d3a2e });
    }
    if (burn.ticks === 0 || !canTargetEnemy(enemy)) burning.delete(enemy);
  }
  for (let i = casts.length - 1; i >= 0; i--) {
    const cast = casts[i], before = cast.time;
    cast.time += dt;
    if (before < WINDUP) {
      for (const { target, point } of cast.flames) {
        if (target && enemies.includes(target) && canTargetEnemy(target)) {
          point.copy(target.g.position); point.y += target.scale * 0.95;
        }
      }
      if (cast.time >= WINDUP) ignite(cast);
    }
    if (cast.time >= WINDUP + FADE) { removeCast(cast); casts.splice(i, 1); continue; }
    drawFlames(cast);
    // while they fly in, the four blades drip fire behind them
    const motes = Math.floor(cast.time * 120) - Math.floor(before * 120);
    if (cast.time < WINDUP && motes) for (const { visual } of cast.flames)
      spray('ember', visual.position, 0xffd27a, motes, 1, 0.08, { gravity: 1, life: 0.6, jitter: 0.3, color2: 0xff3c00 });
  }
}

export function clearFourFlames() {
  burning.clear();
  for (const cast of casts) removeCast(cast);
  casts.length = 0;
}
