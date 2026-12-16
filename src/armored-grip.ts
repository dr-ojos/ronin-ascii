import * as THREE from 'three';

/** Bind-pose hand scale and outer radius of Shiden's wrapped handle, in metres. */
export const ARMORED_HAND_SCALE = 0.80;
export const ARMORED_HILT_RADIUS = 0.0194;
export const GLOVE_HAND_SCALE = .91;

const DIGITS = ['Index', 'Middle', 'Ring', 'Pinky'];

export function armoredGrip(bones: Record<string, THREE.Object3D>, side: 'Right' | 'Left', fit: 'plate' | 'glove' = 'plate') {
  const prefix = side + 'Hand', take = (name: string) => bones[prefix + name];
  const at = (name: string) => take(name).getWorldPosition(new THREE.Vector3());
  const shaft = at('Index1').sub(at('Pinky1')).normalize();
  const knuckles = at('Middle1').lerp(at('Ring1'), 0.35);
  const palmAxis = knuckles.clone().sub(at('')).normalize();
  const inwards = palmAxis.clone().cross(shaft).normalize();
  if (inwards.dot(at('Thumb2').sub(knuckles)) < 0) inwards.negate();
  // Leave room under the outer knuckles, which sit closer to the palm crease.
  const glove = fit === 'glove';
  const center = knuckles.addScaledVector(palmAxis, glove ? -.017 : -.012).addScaledVector(inwards, glove ? .029 : .021);
  const clearance = fit === 'glove' ? .018 / GLOVE_HAND_SCALE : ARMORED_HILT_RADIUS / ARMORED_HAND_SCALE;
  const closed = new Map<THREE.Object3D, THREE.Quaternion>();

  const radial = new THREE.Vector3();
  function distanceToHilt(point: THREE.Vector3) {
    radial.subVectors(point, center);
    return radial.addScaledVector(shaft, -radial.dot(shaft)).length();
  }
  function localRotation(joint: THREE.Object3D, worldAxis: THREE.Vector3, angle: number) {
    const axis = worldAxis.clone().applyQuaternion(joint.getWorldQuaternion(new THREE.Quaternion()).invert());
    return joint.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  }

  // Measure the actual rig phalanges. Find a relaxed power grip with the pads against the
  // cylindrical wrap, while accounting for the thickness of the modelled glove.
  for (const [digit, name] of DIGITS.entries()) {
    const joints = [1, 2, 3].map(n => take(name + n));
    const positions = [1, 2, 3, 4].map(n => at(name + n));
    const segments = positions.slice(1).map((end, i) => end.clone().sub(positions[i]));
    const hinges = segments.map(segment => segment.clone().normalize().cross(inwards).normalize());
    const pad = [0.012, 0.013, 0.012, 0.009][digit];
    const from = new THREE.Vector3(), to = new THREE.Vector3(), sample = new THREE.Vector3();
    const turn = new THREE.Quaternion(), bend = new THREE.Quaternion();
    let best = [1.19, 1.44, 0.78], bestScore = Infinity;
    for (const a of [0.72, 0.90, 1.08, 1.26, 1.44, 1.60]) {
      for (const b of [0.72, 0.95, 1.18, 1.41, 1.64, 1.85]) {
        for (const c of [0.36, 0.58, 0.80, 1.02, 1.19]) {
          const angles = [a, b, c];
          turn.identity();
          from.copy(positions[0]);
          let score = 0;
          for (let i = 0; i < 3; i++) {
            turn.multiply(bend.setFromAxisAngle(hinges[i], angles[i]));
            to.copy(segments[i]).applyQuaternion(turn).add(from);
            for (const t of [0.32, 0.66, 0.92]) {
              sample.copy(from).lerp(to, t);
              const desired = clearance + pad * (1 - 0.17 * i) * (i === 2 ? 1 - 0.47 * t : 1);
              const gap = distanceToHilt(sample) - desired;
              score += gap * gap * (gap < 0 ? 11 : i === 0 ? 0.18 : 0.74);
            }
            from.copy(to);
          }
          score += 0.00032 * ((a - 1.12) ** 2 + (b - 1.35) ** 2 + (c - 0.73) ** 2);
          if (score < bestScore) { best = angles; bestScore = score; }
        }
      }
    }
    for (const [i, joint] of joints.entries()) closed.set(joint, localRotation(joint, hinges[i], best[i]));
  }

  // Place the thumb pad against the wrap, just below the index. The two distal
  // phalanges form the bend rather than leaving the thumb extended along the sword.
  const thumb = [1, 2, 3, 4].map(n => at('Thumb' + n));
  const lengths = thumb.slice(1).map((point, i) => point.distanceTo(thumb[i]));
  const [proximal, middle, tip] = lengths;
  const distal = Math.sqrt(middle ** 2 + tip ** 2 + 2 * middle * tip * Math.cos(0.64));
  const pad = clearance + (glove ? .017 : .010);
  const along = at('Index1').sub(center).dot(shaft) - 0.013;
  const target = center.clone().addScaledVector(shaft, along)
    .addScaledVector(inwards, pad * (glove ? .80 : .63)).addScaledVector(palmAxis, -pad * (glove ? .60 : .78));
  const aim = target.sub(thumb[0]);
  const reach = THREE.MathUtils.clamp(aim.length(), Math.abs(proximal - distal) + 0.001, proximal + distal - 0.001);
  aim.normalize();

  function direction(axis: THREE.Vector3, toward: THREE.Vector3, a: number, b: number, span: number) {
    const cos = THREE.MathUtils.clamp((a * a + span * span - b * b) / (2 * a * span), -1, 1);
    const across = toward.clone().addScaledVector(axis, -toward.dot(axis)).normalize();
    return axis.clone().multiplyScalar(cos).addScaledVector(across, Math.sqrt(1 - cos * cos));
  }

  // A close-fitting glove rests the thumb over the fingers instead of flaring sideways.
  const first = direction(aim, glove ? shaft.clone().addScaledVector(inwards, .63) : inwards, proximal, distal, reach);
  const rest = aim.clone().multiplyScalar(reach).addScaledVector(first, -proximal);
  const second = direction(rest.clone().normalize(), glove ? shaft : palmAxis, middle, tip, distal);
  const third = rest.addScaledVector(second, -middle).normalize();
  const parentTurn = new THREE.Quaternion();
  for (const [i, aim] of [first, second, third].entries()) {
    const joint = take('Thumb' + (i + 1));
    const natural = thumb[i + 1].clone().sub(thumb[i]).normalize();
    const bind = joint.getWorldQuaternion(new THREE.Quaternion()).invert();
    const desired = aim.clone().applyQuaternion(parentTurn.clone().invert()).applyQuaternion(bind);
    const delta = new THREE.Quaternion().setFromUnitVectors(natural.clone().applyQuaternion(bind), desired);
    closed.set(joint, joint.quaternion.clone().multiply(delta));
    const swing = new THREE.Quaternion().setFromUnitVectors(natural.applyQuaternion(parentTurn), aim);
    parentTurn.premultiply(swing);
  }
  return { palmCenter: take('').worldToLocal(center), closed };
}
