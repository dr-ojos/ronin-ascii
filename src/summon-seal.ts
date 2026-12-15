import * as THREE from 'three';
import type { CompanionModel } from './companion-models';

export const COMPANION_FIRE = 0xff610a;
export const FIRE_CORE = 0xffdb77;
export const SHADOW_RISE = 0.78;

// Ground and altitude are in world units, the seal and the buried height in actor units.
export function riseFromSeal(model: CompanionModel, ground: number, age: number, altitude = 0) {
  const { root, ring, hpBarY } = model;
  const rise = THREE.MathUtils.smoothstep(age, 0, SHADOW_RISE);
  root.position.y = ground + altitude * rise - hpBarY * root.scale.y * (1 - rise);
  ring.position.y = 0.06 + (ground - root.position.y) / root.scale.y;
}

const shardGeo = new THREE.OctahedronGeometry();
const poolGeo = new THREE.CircleGeometry(0.86, 48);

// The pool stays on the ground. Shards spiral out of it, then drift around the moving actor.
export function summonSeal(root: THREE.Group, ring: CompanionModel['ring'], height: number, radius: number, flying = false) {
  const pool = new THREE.Mesh(
    poolGeo,
    new THREE.MeshBasicMaterial({
      color: 0x01020a,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  pool.rotation.x = -Math.PI / 2;
  const shards = new THREE.InstancedMesh(
    shardGeo,
    new THREE.MeshBasicMaterial({
      color: ring.material.color,
      toneMapped: false,
    }),
    24
  );
  shards.frustumCulled = false;
  const shard = new THREE.Object3D();
  root.add(pool, shards);
  return {
    update(age: number, wind: boolean) {
      const rise = THREE.MathUtils.smoothstep(age, 0, SHADOW_RISE);
      const surge = 1 - rise;
      const offset = ring.position.y - 0.06;
      ring.material.opacity = 0.36 + surge * 0.58 + (wind ? 0.35 : 0);
      pool.position.y = 0.04 + offset;
      pool.scale.setScalar(radius * (0.64 + 0.85 * surge));
      pool.material.opacity = (0.44 + 0.52 * surge) * (flying ? surge : 1);
      pool.visible = !flying || rise < 1;
      shards.position.y = Math.max(0, offset);
      shards.count = rise < 1 ? 24 : 9;
      for (let i = 0; i < shards.count; i++) {
        const t = (age * 0.64 + i * 0.38197) % 1;
        const angle = i * 2.4 + age * 1.8 + t;
        const r = radius * (0.53 + 0.18 * Math.sin(i * 7) + 0.47 * surge);
        const size = Math.sin(t * Math.PI) * (0.016 + 0.025 * surge);
        shard.position.set(Math.sin(angle) * r, 0.04 + t * (height + surge), Math.cos(angle) * r - (flying ? t * 1.36 * rise : 0));
        shard.scale.set(size, size * (2.5 + surge * 5), size);
        shard.rotation.set(flying ? -1.24 * rise : 0, 0, 0.28 * Math.cos(angle));
        shard.updateMatrix();
        shards.setMatrixAt(i, shard.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
      return surge;
    },
    dispose() {
      root.remove(pool, shards);
      pool.material.dispose();
      shards.material.dispose();
      shards.dispose();
    },
  };
}
