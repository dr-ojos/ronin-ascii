import * as THREE from 'three';
import type { Enemy } from './types';
import { addVfxProp, mandalaTex, spawnCinematicBolt, spawnGroundSeal, spawnMiniArc } from './vfx-art';
import { spray } from './particles';
import { impactRing } from './fx';
import { panOf, sfx } from './sfx';

const cyan = 0x65edff;
const lift = new THREE.Vector3(0, 3.7, 0);

export function announceWezaemon(at: THREE.Vector3, dark = false) {
  const tint = dark ? 0xb339ff : cyan;
  spawnCinematicBolt(at, { glowColor: tint, branches: 3, radius: 0.083, life: 0.48, skyPortal: false });
  spawnGroundSeal(at, mandalaTex, tint, { life: 1.85, size: 6, spin: -0.72 });
  sfx.thunder(panOf(at.x, at.z), false);
}

export function warnDeparture(at: THREE.Vector3) {
  spawnGroundSeal(at, mandalaTex, cyan, { life: 3.1, size: 4.4, spin: 2.2, opacity: 0.6, follow: at });
  sfx.warn(panOf(at.x, at.z));
}

// All the plates, silk and sword use the same world-space cut. Materials are private
// to this model and are released with it, even when a reset interrupts the effect.
function unravel(root: THREE.Object3D, dark: boolean) {
  const height = { value: root.position.y - 1 };
  const used = new Set<THREE.Material>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = false;
    const mat: THREE.Material = o.material;
    if (used.has(mat)) return;
    used.add(mat);
    const previous = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '|wezaemon-ascend' + dark;
    mat.onBeforeCompile = (shader, renderer) => {
      previous.call(mat, shader, renderer);
      shader.uniforms.wzHeight = height;
      shader.vertexShader =
        'varying vec3 wzWorld;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
         wzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader =
        'varying vec3 wzWorld; uniform float wzHeight;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `vec3 cell = fract(floor(wzWorld * 18.0) * vec3(.1031, .11369, .13787));
         cell += dot(cell, cell.yzx + 19.19);
         float grain = fract((cell.x + cell.y) * cell.z);
         float edge = wzWorld.y - wzHeight + (grain - .5) * .56
                    + .18 * sin(6.0 * wzWorld.x + 3.0 * wzWorld.z) + .09 * sin(wzWorld.z * 14.0);
         if (edge < 0.) discard;
         vec3 plasma = mix(vec3(1.6, 2., 2.), ${dark ? 'vec3(.55, .03, 1.7)' : 'vec3(.035, .81, 1.7)'}, smoothstep(.0, .14, edge));
         outgoingLight = mix(plasma, outgoingLight, smoothstep(.13, .48, edge));
         #include <opaque_fragment>`
        );
    };
    mat.needsUpdate = true;
  });
  return height;
}

/** The live fighter has already left the enemy list. Only the visual remains. */
export function vanishWezaemon(en: Enemy) {
  const root = en.g,
    origin = root.position.clone(),
    model = en.model;
  const dark = en.kind === 'wezaemonOscuro';
  const tint = dark ? 0xb339ff : cyan;
  const veil = root.getObjectByName('aura-negra');
  const height = unravel(root, dark);
  en.ring.visible = false;
  root.name = 'wezaemon-departure';
  const front = origin.clone();
  let arc = -1,
    snapped = false;
  spawnGroundSeal(origin, mandalaTex, tint, { life: 1.65, size: 5, spin: -2.7 });
  sfx.dash();
  const remnant = addVfxProp(root, [], 1.38, (fx, dt) => {
    const u = THREE.MathUtils.smoothstep(fx.t, 0, 1.3);
    if (veil instanceof THREE.Sprite) veil.material.opacity = 1 - u;
    root.position.y = origin.y + 0.64 * u * u;
    height.value = root.position.y - 0.6 + 5.75 * u;
    model?.update(dt, { state: 'idle', moving: 0, speed: 0, phase: en.phase, fighting: true });
    model?.setFlash(0.15 * Math.sin(u * Math.PI));
    const band = Math.floor(u * 13);
    if (band !== arc && u < 0.91) {
      arc = band;
      front.set(origin.x, Math.max(origin.y + 0.04, height.value), origin.z);
      const angle = band * 2.4;
      const offset = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(1.45 - 0.95 * u);
      const from = front.clone().add(offset),
        to = front.clone().sub(offset);
      to.y += 0.62;
      spawnMiniArc(from, to, 0xeaffff, tint, { radius: 0.028, life: 0.21, spread: 0.26, fork: true });
      spray('streak', front, tint, 11, 2.2, 0.115, { life: 0.65, jitter: 0.7, gravity: -2, drift: lift, color2: 0xf0ffff });
      spray('ember', front, dark ? 0x7820ba : 0x369bff, 14, 1.7, 0.09, { life: 0.96, jitter: 0.8, gravity: -4, flutter: 1.5, color2: tint });
    }
    if (u > 0.81 && !snapped) {
      snapped = true;
      spawnCinematicBolt(origin, {
        glowColor: tint,
        radius: 0.066,
        branches: 2,
        life: 0.39,
        groundImpact: false,
        skyPortal: false,
      });
      impactRing(origin, tint, 3.8);
      sfx.thunder(panOf(origin.x, origin.z), false);
    }
  });
  remnant.cleanup = () => model?.dispose?.();
}
