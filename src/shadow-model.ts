// A second, independent instance of the fallen boss. Never tint the costume cache or register
// the ally with the hostile AI, warning circles, lights or reward system.
import * as THREE from 'three';
import { rigGltf } from './assets';
import { KINDS, proceduralOni } from './enemies';
import { createOniWarrior } from './rig';
import { createHunterModel } from './hunter-model';
import { finalizeCompanionRoot, type CompanionModel } from './companion-models';
import { glyphShader } from './surface-glyphs';
import { SHADOW_CYAN } from './shadow-bonds';
import type { EnemyKind, EnemyAnimStyle } from './types';

export const SHADOW_RISE = .78;
export function riseFromSeal(root: THREE.Object3D, ground: number, age: number) {
  root.position.y = ground - 2.3 * root.scale.y * (1 - THREE.MathUtils.smoothstep(age, 0, SHADOW_RISE));
}

const shardGeo = new THREE.OctahedronGeometry(1);
const poolGeo = new THREE.CircleGeometry(.86, 48);

export function createShadowModel(kind: EnemyKind): CompanionModel {
  const def = KINDS[kind];
  if (!def.look || !def.boss || def.look.colossal) throw new Error('Jefe sin sombra');
  const look = { ...def.look, big: def.heavy, tint: 0x03060c, mask: 0x081426, eye: SHADOW_CYAN, neonTrim: SHADOW_CYAN, shadowBond: true };
  const actor = !rigGltf ? null : def.human
    ? createHunterModel(rigGltf, { ...def.human, shiden: { ribbon: SHADOW_CYAN } }, look, SHADOW_CYAN)
    : createOniWarrior(rigGltf, look);
  const root = (actor?.root as THREE.Group | undefined) ?? proceduralOni({ ...def, look, maskC: look.mask }).g;
  if (actor) actor.ring.visible = false;
  root.name = 'Sombra · ' + def.name;

  const light = { value: 1 }, flash = { value: 0 };
  const trim = new THREE.MeshBasicMaterial({ color: SHADOW_CYAN, toneMapped: false, side: THREE.DoubleSide });
  const ink = new Map<string, THREE.MeshStandardMaterial>();
  // A view-dependent edge runs over the animated normals, including skin and cloth.
  // Apply the game's glyph pass after shading, preserving Shiden's letters in 3D.
  function surface(m: THREE.Material) {
    if (m instanceof THREE.MeshBasicMaterial ||
      (m instanceof THREE.MeshStandardMaterial && m.emissive.g * m.emissiveIntensity > .38)) return trim;
    const yUp = !!m.userData.glyphYUp;
    const key = m.side + '/' + yUp;
    let mat = ink.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: 0x111d30, roughness: .88, side: m.side });
      mat.customProgramCacheKey = () => 'umbra|' + key + '|' + !!def.human;
      mat.onBeforeCompile = sh => {
        sh.uniforms.uShadowPulse = light;
        sh.uniforms.uShadowFlash = flash;
        sh.fragmentShader = 'uniform float uShadowPulse, uShadowFlash;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
          float facing = abs(dot(normal, normalize(vViewPosition)));
          float edge = 1.0 - smoothstep(.04, .35, facing);
          vec3 midnight = vec3(.001,.002,.005) + min(outgoingLight, vec3(.008,.018,.036)) * .5;
          outgoingLight = midnight + vec3(0.,.82,1.) * uShadowPulse * (edge + .055 * pow(1.0-facing, 2.0));
          outgoingLight += vec3(.12,.46,.64) * uShadowFlash;
          #include <opaque_fragment>`);
        glyphShader(sh, 1, { rest: false, in3d: !!def.human, yUp, fine: false, luminous: false });
      };
      ink.set(key, mat);
    }
    return mat;
  }
  // A back-face shell gives the silhouette a continuous cyan edge even at gameplay distance.
  const outline = new THREE.MeshBasicMaterial({ color: 0x08dcff, side: THREE.BackSide, toneMapped: false });
  outline.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      #ifdef USE_SKINNING
        vec3 rimNormal = -transformedNormal;
      #else
        vec3 rimNormal = normalMatrix * normal;
      #endif
      mvPosition.xyz += normalize(rimNormal) * clamp(-mvPosition.z * .0013, .005, .024);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const shells: THREE.Mesh[] = [];
  root.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh) || o === actor?.ring || o.material instanceof THREE.ShaderMaterial) return;
    if (o.material.transparent && o.material.alphaMap) return;
    o.material = Array.isArray(o.material) ? o.material.map(surface) : surface(o.material);
    if (o.material !== trim && o.material.side !== THREE.DoubleSide && o.geometry.attributes.normal && (o instanceof THREE.SkinnedMesh || o.geometry.attributes.position.count > 350))
      shells.push(o);
  });
  const ui = finalizeCompanionRoot(root, SHADOW_CYAN, 2.43, .98, 1);
  for (const part of shells) {
    const shell = part.clone(false);
    shell.material = outline;
    shell.position.setScalar(0);
    shell.quaternion.identity();
    shell.scale.setScalar(1);
    shell.castShadow = shell.receiveShadow = false;
    part.add(shell);
  }
  const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({
    color: 0x01020a, transparent: true, opacity: .8, depthWrite: false
  }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = .04;
  root.add(pool);
  // Splinters of the seal spiral upward, then settle into a slow drift around the cloak.
  const shards = new THREE.InstancedMesh(shardGeo, trim, 24);
  shards.frustumCulled = false;
  const shard = new THREE.Object3D();
  root.add(shards);
  let age = 0, motion = 0;

  const w = look.weapon;
  const style: EnemyAnimStyle = w === 'staff' || w === 'bow' ? 'cast'
    : w === 'scythe' || w === 'sword' || w === 'spear' ? 'sweep' : 'overhead';
  return {
    root, ...ui, hpBarY: 2.43,
    setFlash(v) { flash.value = v; actor?.setFlash(v); },
    update(dt, o) {
      age += dt;
      const rise = THREE.MathUtils.smoothstep(age, 0, SHADOW_RISE);
      const surge = 1 - rise;
      const wind = o.state === 'windup', strike = o.state === 'strike';
      light.value = 1 + .16 * Math.sin(age * 3) + surge * 2 + (wind || strike ? .9 : 0);
      ui.ring.material.opacity = .36 + surge * .58 + (wind ? .35 : 0);
      pool.scale.setScalar(.64 + .85 * surge);
      pool.material.opacity = .44 + .52 * surge;
      shards.count = rise < 1 ? 24 : 9;
      for (let i = 0; i < shards.count; i++) {
        const t = (age * .64 + i * .38197) % 1;
        const angle = i * 2.4 + age * 1.8 + t;
        const r = .53 + .18 * Math.sin(i * 7) + .47 * surge;
        const size = Math.sin(t * Math.PI) * (.016 + .025 * surge);
        shard.position.set(Math.sin(angle) * r, .04 + t * (1.65 + surge), Math.cos(angle) * r);
        shard.scale.set(size, size * (2.5 + surge * 5), size);
        shard.rotation.z = .28 * Math.cos(angle);
        shard.updateMatrix();
        shards.setMatrixAt(i, shard.matrix);
      }
      motion = THREE.MathUtils.damp(motion, o.moving, 10, dt);
      pool.position.y = .04 + 2.3 * surge;
      ui.ring.position.y = .06 + 2.3 * surge;
      shards.position.y = 2.3 * surge;
      root.updateMatrixWorld(true);
      if (actor) actor.update(dt, {
        moving: motion, speed: motion * o.speed, state: wind ? 'windup' : strike ? 'strike' : 'idle',
        progress: o.attackProg, style, fighting: wind || strike, look: THREE.MathUtils.clamp((o.turnRate ?? 0) * .04, -.4, .4)
      });
      else root.rotation.x = wind ? -.28 : strike ? .35 : 0;
    },
    dispose() {
      actor?.dispose?.();
      ui.disposeUi();
      pool.material.dispose();
      shards.dispose();
      trim.dispose();
      outline.dispose();
      ink.forEach(m => m.dispose());
    }
  };
}
