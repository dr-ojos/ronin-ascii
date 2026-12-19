import * as T from 'three';
import { createAuraPalette } from './companion-aura';
import { warningDisc } from './ground-warning';
import { finishGuard, guardMantle } from './guard-art';
import { guardMotion } from './guard-motion';
import { skeletonRig } from './skeleton-art';
import { animateSkeleton } from './skeleton-motion';
import { guardFire } from './shadow-fire';
import { shidenShadowTone } from './shadow-shiden-palette';
import type { Camp, EnemyModel } from './types';

function guardPalette(glow: number, edge: number) {
  const palette = createAuraPalette();
  palette.glow.setHex(glow);
  palette.edge.setHex(edge);
  return palette;
}
const red = shidenShadowTone('shidenCarmesi'), blue = shidenShadowTone('shidenNeon');
const pigments = {
  crimson: guardPalette(red.mid, red.core),
  cyan: guardPalette(blue.mid, blue.core),
  violet: guardPalette(0xc177ff, 0xf8dfff)
};

// Share Jin's articulated plates, gait and grips. The enemy owns the material,
// warning, cape and weapon trail, with no ally UI, summons or recruitment state.
export function createBossGuard(kind: 'guardiaSombra' | 'lanceroSombra', camp: Camp): EnemyModel {
  const tone = camp.boss === 'shidenCarmesi' ? 'crimson' : camp.elite === 'shidenNeon' ? 'cyan' : 'violet';
  const palette = pigments[tone];
  const root = new T.Group(), lance = kind === 'lanceroSombra';
  const member = Math.floor(Math.random() * 12);
  root.name = lance ? 'Lancero de sombra' : 'Guardia de sombra';
  const rig = skeletonRig(root, member % 2 === 1, lance ? 'batallon' : 'soldado');
  finishGuard(rig.material, tone);
  const clock = { value: member * 1.73 }, gain = { value: 1 };
  const fire = guardFire(root, rig, clock, gain, tone);
  const mantle = guardMantle(rig.flag, rig.material, member);
  const motion = guardMotion(root, rig, member, palette, lance) ?? animateSkeleton(root, rig, member, palette);
  const ring = warningDisc(palette.glow.getHex());
  ring.position.y = .05;
  root.add(ring);
  let style = member;
  let blocking = false, winding = false;
  return {
    root, ring,
    update(dt, o) {
      if (o.state === 'windup' && !winding) {
        blocking = !!o.move?.parry;
        style++;
      }
      winding = o.state === 'windup';
      motion.update(dt, {
        state: o.state, moving: o.moving, speed: o.moving * o.speed,
        attackProg: o.progress, attackStyle: style,
        guardAction: lance ? 'thrust' : blocking ? 'block' : undefined
      });
      clock.value += dt;
      gain.value = T.MathUtils.damp(gain.value, winding ? 1.5 : o.state === 'strike' ? 1.7 : 1, 12, dt);
      rig.hips.updateWorldMatrix(true, true);
      fire.update();
      mantle.update(dt, o.moving, [], root.position.y + .045);
    },
    setFlash(v) {
      rig.material.emissive.setRGB(v, .35*v, v);
      motion.setFlash(v);
    },
    dispose() {
      fire.dispose();
      root.remove(ring);
      ring.material.dispose();
      mantle.mesh.geometry.dispose();
      const materials = new Set<T.Material>([rig.material]);
      root.traverse(o => {
        if (o instanceof T.Mesh && o.material !== rig.material) o.geometry.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.Mesh || o instanceof T.Sprite) materials.add(o.material);
      });
      materials.forEach(m => m.dispose());
    }
  };
}
