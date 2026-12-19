import * as THREE from 'three';
import { glowAt } from './companion-shadow';
import { aura } from './companion-aura';
import { packRig, type PackLook } from './wolf-pack-art';
import { predatorMotion } from './lycaon';
import { lycaonMoves } from './lycaon-moves';
import { wolfMoves } from './wolf-moves';
import type { CompanionAnimInput } from './companion-models';

const { sin } = Math;
const { damp, clamp, smoothstep } = THREE.MathUtils;

const guardianLook: PackLook = {
  species: 'wolf',
  guardian: true,
  coat: 0x263850,
  trim: 0x506983,
  saddle: 0x101a30,
  eye: 0xffffff,
};

const lionLook: PackLook = { ...guardianLook, species: 'lion', coat: 0x304259, trim: 0x415670 };
export function guardianPredator(lion: boolean, member: number) {
  const look = lion ? lionLook : guardianLook;
  const rig = packRig(look);
  const { root, update, dispose } = predatorMotion(rig, look, member);
  root.name = lion ? 'León · sombra' : 'Lobo · sombra';
  aura.tint(rig.eyes, 'edge');
  if (rig.markings) aura.tint(rig.markings);
  for (const x of [-1, 1])
    glowAt(rig.head, x * (lion ? 0.11 : 0.158), lion ? 0.052 : 0.06, lion ? 0.255 : 0.225, lion ? 0.145 : 0.2);
  let move = 0,
    time = member * 1.7;
  return {
    root,
    dispose,
    coat: rig.coat,
    update(dt: number, o: CompanionAnimInput) {
      time += dt;
      const state = o.state === 'dive' ? 'idle' : o.state;
      const u = o.attackProg ?? 0;
      const attack = state === 'windup' ? smoothstep(u, 0.35, 1) : state === 'strike' ? 1 - smoothstep(u, 0.1, 1) : 0;
      const side = (o.attackStyle ?? member) % 2 ? 1 : -1;
      move = damp(move, state === 'idle' ? o.moving : 0, 12, dt);
      update(
        dt,
        {
          // The pounce lands at contact, with the strike phase reserved for recovery.
          state: o.predator === 'leap' && state === 'windup' && u >= .32 ? 'strike' : state,
          moving: move,
          speed: o.speed,
          progress: o.predator !== 'leap' ? u : state === 'strike' ? 1 : u < .32 ? u / .32 : (u - .32) / .68,
          move: o.predator === 'leap' ? wolfMoves.wolfPounce : o.predator === 'howl' ? lycaonMoves.lycaonHowl : wolfMoves.bite,
          look:
            clamp((o.turnRate ?? 0) * 0.023, -0.27, 0.27) +
            0.12 * side * attack +
            0.11 * sin(time * 1.36) * (1 - move) * (1 - attack),
        },
        side,
      );
      // The short ruff stays close to the skull. The two heavier layers trail
      // turns and the strike, then settle in order from front to back.
      for (let i = 0; i < rig.mantle.length; i++) {
        const layer = rig.mantle[i],
          prev = rig.mantle[i - 1];
        const rate = 23 - i * 5;
        const pitch = prev ? prev.rotation.x : -0.18 * attack + 0.05 * sin(time * 2.9);
        const turn = prev ? prev.rotation.y : clamp(-(o.turnRate ?? 0) * 0.026, -0.28, 0.28) - 0.19 * attack * side;
        layer.rotation.x = damp(layer.rotation.x, pitch + 0.78 * rig.hips.position.x, rate, dt);
        layer.rotation.y = damp(layer.rotation.y, turn, rate, dt);
        layer.rotation.z = damp(
          layer.rotation.z,
          -0.25 * rig.spine.rotation.z + 0.036 * sin(time * 2.3 - i * 0.65),
          rate,
          dt,
        );
      }
      rig.ears.forEach((ear, i) => {
        const twitch = 0.13 * Math.pow(Math.max(0, sin(time * 4.8 + i)), 8);
        ear.rotation.x = twitch - 0.37 * attack - 0.13 * move;
        ear.rotation.z = (i ? -1 : 1) * ((lion ? 0.32 : 0) + 0.14 * attack + 0.055 * sin(time * 2.9 + i));
      });
    },
  };
}
