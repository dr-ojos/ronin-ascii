import { Bone, BufferGeometry, Euler, Float32BufferAttribute, Material, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three';

export const TAIL_LENGTH = 1.24;
const joints = 12, segment = TAIL_LENGTH / joints;

// Bind both the undercoat and the individual hairs to the same continuous spine.
// The rest axis points along -Z. The trailing tips follow the last bone.
function bindTail(geometry: BufferGeometry) {
  if (geometry.hasAttribute('skinWeight')) return;
  const vertices = geometry.getAttribute('position');
  const indices = new Uint16Array(vertices.count * 4), weights = new Float32Array(vertices.count * 4);
  for (let i = 0; i < vertices.count; i++) {
    const u = Math.max(0, Math.min(joints - 1, -vertices.getZ(i) / segment));
    const j = Math.floor(u);
    indices[i * 4] = j;
    indices[i * 4 + 1] = Math.min(j + 1, joints - 1);
    weights[i * 4] = 1 - (u - j);
    weights[i * 4 + 1] = u - j;
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
}

// Pack members share the rest mesh, never the bones or wave history.
export function createTail(geometry: BufferGeometry, material: Material, phase = 0, curl = 0) {
  bindTail(geometry);
  const mesh = new SkinnedMesh(geometry, material);
  const bones = Array.from({ length: joints }, () => new Bone());
  bones.forEach((bone, i) => {
    bone.name = 'tail-' + i;
    bone.position.z = i ? -segment : 0;
    (i ? bones[i - 1] : mesh).add(bone);
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  mesh.frustumCulled = false;

  const tilt = new Float32Array(joints), turn = new Float32Array(joints);
  const previous = new Quaternion(), next = new Quaternion(), angles = new Euler(0, 0, 0, 'YXZ');
  let clock = phase, initialized = false;
  function update(dt: number, speed: number, pitch: number, yaw: number, height: number) {
    clock += dt * (3.55 + 4.6 * speed);
    // Carry a turn or landing down the tail over about a quarter second.
    if (!initialized) {
      tilt.fill(pitch);
      turn.fill(yaw);
      initialized = true;
    }
    const steps = Math.ceil(dt * 120);
    if (steps) {
      tilt[0] = pitch;
      turn[0] = yaw;
      const alpha = 1 - Math.exp(-dt * 42 / steps);
      for (let step = 0; step < steps; step++) {
        for (let i = joints - 1; i > 0; i--) {
          tilt[i] += (tilt[i - 1] - tilt[i]) * alpha;
          turn[i] += (turn[i - 1] - turn[i]) * alpha;
        }
      }
    }
    previous.identity();
    for (let i = 0; i < joints; i++) {
      const u = (i + .5) / joints;
      const ripple = clock - 5.7 * u;
      const vertical = -.48 + .62 * u * u + curl * (1.24 * u ** 4 - .29) + tilt[i] + (.28 + .32 * speed) * Math.sin(ripple) * (.36 + u);
      const lateral = turn[i] + (.34 + .24 * speed) * Math.sin(ripple + 1.35) * (.49 + u);
      // Keep the plume above the ground when the pelvis sinks.
      const floor = Math.asin(Math.max(-1, Math.min(1, (.18 - height) / segment)));
      const lift = Math.max(floor, Math.min(1.28, vertical));
      height += segment * Math.sin(lift);
      next.setFromEuler(angles.set(lift, lateral, 0, 'YXZ'));
      bones[i].quaternion.copy(previous).invert().multiply(next);
      previous.copy(next);
    }
  }
  // A guardian's luminous stripe must deform with the same spine and bind pose.
  function overlay(geometry: BufferGeometry, material: Material) {
    bindTail(geometry);
    const layer = new SkinnedMesh(geometry, material);
    layer.bind(mesh.skeleton, mesh.bindMatrix);
    layer.frustumCulled = false;
    return layer;
  }
  return { mesh, update, overlay };
}
