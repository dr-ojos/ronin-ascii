import * as THREE from 'three';
import { errantMistLevel, holdsMist } from './errant-duel';
import { hordeFog } from './horde-fog';
import { scene } from './renderer';
import { player, state } from './state';
import { surfaceY } from './structures';
import type { Enemy } from './types';

// A single clearing outlives both combatants, including the cleanup of attack
// effects on defeat. Renewing a challenge reverses the fade in the same bank.
let bank: ReturnType<typeof hordeFog> | undefined;
let level = 0;
export const hasErrantMist = () => !!bank;

export function clearErrantMist() {
  if (!bank) return;
  bank.removeFromParent();
  bank.dispose();
  bank.geometry.dispose();
  bank.material.dispose();
  bank = undefined;
  level = 0;
}

export function updateErrantMist(dt: number, foe?: Enemy) {
  const active = foe && holdsMist(foe);
  level = errantMistLevel(level, dt, !!active);
  if (!level) return clearErrantMist();
  const hero = player.pos;
  if (active) {
    const at = foe.g.position;
    // Follow the midpoint smoothly through lunges. Keep the player inside
    // the clearing even when the wanderer is far away.
    const dx = at.x - hero.x, dz = at.z - hero.z;
    const weight = Math.min(.5, 4 / Math.max(1, Math.hypot(dx, dz)));
    const x = hero.x + dx * weight, z = hero.z + dz * weight;
    const ground = surfaceY(x, z);
    if (!bank) {
      bank = hordeFog(7, (u, v) => surfaceY(x + u, z + v) - ground, Math.random, 0xe6f5ff,
        { value: state.time }, { value: hero.clone() }, { value: at.clone() });
      bank.name = 'errant-mist';
      bank.position.set(x, ground, z);
      scene.add(bank);
    }
    const center = bank.position;
    center.x = THREE.MathUtils.damp(center.x, x, 7, dt);
    center.y = THREE.MathUtils.damp(center.y, ground, 7, dt);
    center.z = THREE.MathUtils.damp(center.z, z, 7, dt);
    const target = bank.material.uniforms.target.value;
    target.copy(at); target.y += 1;
  }
  if (!bank) return;
  const { density, clock, focus } = bank.material.uniforms;
  density.value = THREE.MathUtils.smoothstep(level, 0, 1);
  clock.value = state.time;
  focus.value.copy(hero); focus.value.y += 1;
}
