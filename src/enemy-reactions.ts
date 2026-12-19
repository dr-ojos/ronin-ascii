import * as THREE from 'three';
import { surfaceY, wadeDepth } from './structures';
import { WADE_SINK } from './water';
import type { Enemy, EnemyHitPose, XZ } from './types';

interface HitReaction {
  hp: number;
  age: number;
  strength: number;
  direction: THREE.Vector3;
  pose: EnemyHitPose;
}
const reactions = new WeakMap<Enemy, HitReaction>();

/** Register at the actual damage frame, keeping the direction in world space. */
export function reactToOniHit(enemy: Enemy, direction: XZ, strength: number, guard?: EnemyHitPose['guard']) {
  if (!enemy.model) return;
  let reaction = reactions.get(enemy);
  if (!reaction) {
    reaction = {
      hp: enemy.maxHp, age: 1, strength: 0, direction: new THREE.Vector3(),
      pose: { x: 0, z: 0, weight: 0, balance: 0 }
    };
    reactions.set(enemy, reaction);
  }
  const carry = reaction.strength * Math.exp(-reaction.age * 12) * 0.2;
  reaction.strength = THREE.MathUtils.clamp(strength + carry, 0.35, 1.4) * (enemy.big ? 0.52 : 1);
  reaction.age = 0;
  reaction.pose.guard = guard;
  reaction.hp = enemy.hp;
  reaction.direction.set(direction.x, 0, direction.z);
  if (reaction.direction.lengthSq() < 1e-8) reaction.direction.set(Math.sin(enemy.g.rotation.y), 0, Math.cos(enemy.g.rotation.y));
  reaction.direction.normalize();
}

/** Observe other damage sources too, using their knockback when one is available. */
export function oniHitPose(enemy: Enemy, dt: number, attacker: XZ): EnemyHitPose | undefined {
  if (!enemy.model) return;
  let reaction = reactions.get(enemy);
  if (enemy.hp < (reaction?.hp ?? enemy.maxHp)) {
    const lost = (reaction?.hp ?? enemy.maxHp) - enemy.hp;
    const direction = enemy.knock.lengthSq() > 1e-6 ? enemy.knock
      : { x: enemy.g.position.x - attacker.x, z: enemy.g.position.z - attacker.z };
    reactToOniHit(enemy, direction, 0.65 + Math.min(0.5, lost / enemy.maxHp));
    reaction = reactions.get(enemy);
  }
  if (!reaction) return;
  reaction.hp = enemy.hp;
  reaction.age += Math.max(0, dt);
  if (reaction.age >= 0.7) return;
  const { age, strength, direction, pose } = reaction;
  const yaw = enemy.g.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
  pose.x = direction.x * c - direction.z * s;
  pose.z = direction.x * s + direction.z * c;
  pose.weight = strength * 1.55 * (1 - Math.exp(-age * 65)) * Math.exp(-age * 9);
  pose.balance = strength * Math.sin(Math.PI * Math.min(1, age / 0.55)) * Math.exp(-age * 3);
  // The planted leg takes the load slightly after the shoulders. A broken
  // shield leaves the defender open for longer than an ordinary impact.
  const duration = pose.guard === 'break' ? .68 : pose.guard === 'block' ? .26 : .44;
  pose.recovery = strength * THREE.MathUtils.smoothstep(age, .025, .13)
    * (1 - THREE.MathUtils.smoothstep(age, .13, duration));
  return pose;
}

interface FallingOni {
  enemy: Enemy;
  age: number;
  origin: THREE.Vector3;
  facing: THREE.Quaternion;
  axis: THREE.Vector3;
  direction: THREE.Vector3;
}
const falling: FallingOni[] = [];
const fallRotation = new THREE.Quaternion();

/** The combatant leaves the live list immediately while its visual finishes falling. */
export function beginOniFall(enemy: Enemy, ground: number, attacker: XZ) {
  if ((enemy.kind !== 'oni' && !enemy.model?.dissolve) || enemy.hp > 0) return false;
  if (falling.some(fall => fall.enemy === enemy)) return true;
  const direction = reactions.get(enemy)?.direction.clone() ?? enemy.knock.clone();
  direction.setY(0);
  if (direction.lengthSq() < 1e-6) direction.set(enemy.g.position.x - attacker.x, 0, enemy.g.position.z - attacker.z);
  if (direction.lengthSq() < 1e-6) direction.set(0, 0, 1);
  direction.setY(0).normalize();
  enemy.ring.material.opacity = 0;
  if (enemy.model) enemy.model.setFlash(0);
  else { enemy.robeMat.emissive.setScalar(0); enemy.maskMat.emissive.setScalar(0); }
  falling.push({
    enemy, age: 0, origin: enemy.g.position.clone().setY(ground), facing: enemy.g.quaternion.clone(),
    axis: new THREE.Vector3(direction.z, 0, -direction.x), direction
  });
  return true;
}

function removeFall(fall: FallingOni) {
  fall.enemy.g.removeFromParent();
  fall.enemy.model?.dispose?.();
}

export function updateOniFalls(dt: number) {
  for (let i = falling.length - 1; i >= 0; i--) {
    const fall = falling[i], { enemy, origin, direction } = fall;
    fall.age += Math.max(0, dt);
    const p = Math.min(1, fall.age / 0.9);
    const collapse = THREE.MathUtils.smoothstep(p, 0.08, 0.65);
    enemy.g.position.copy(origin).addScaledVector(direction, collapse * 0.28 * enemy.scale);
    const ground = surfaceY(enemy.g.position.x, enemy.g.position.z) - wadeDepth(enemy.g.position.x, enemy.g.position.z) * WADE_SINK;
    enemy.g.position.y = ground + collapse * 0.15 * enemy.scale - THREE.MathUtils.smoothstep(p, 0.78, 1) * 0.5 * enemy.scale;
    const angle = enemy.model?.dissolve ? .52 : 1.47;
    enemy.g.quaternion.copy(fallRotation.setFromAxisAngle(fall.axis, collapse * angle).multiply(fall.facing));
    enemy.model?.dissolve?.(p);
    enemy.model?.update(dt, { moving: 0, speed: 0, state: 'idle', dazed: true });
    if (p >= 1) { removeFall(fall); falling.splice(i, 1); }
  }
}

export function clearOniFalls() {
  for (const fall of falling) removeFall(fall);
  falling.length = 0;
}
