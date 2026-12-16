import { MathUtils, Quaternion, Vector3 } from 'three';

/** Frame of a closed hand in rig space. The elbow fold gives the thumb side of
 * a neutral fist. Keep a continuous reference when the arm is almost straight. */
export function handFrame() {
  const neutral = new Vector3(), lateral = new Vector3(), fallback = new Vector3();
  const palm = new Vector3(), across = new Vector3(), normal = new Vector3();
  const frame = { palm, across, normal };
  return (upper: Vector3, fore: Vector3, desired: Vector3, pole: Vector3) => {
    neutral.copy(upper).negate().projectOnPlane(fore);
    fallback.copy(pole).negate().projectOnPlane(fore);
    if (fallback.lengthSq() < 1e-6) {
      fallback.set(0, Math.abs(fore.y) > .9 ? 0 : 1, Math.abs(fore.y) > .9 ? 1 : 0).projectOnPlane(fore);
    }
    const flex = MathUtils.smoothstep(neutral.length(), .02, .24);
    neutral.normalize().lerp(fallback.normalize(), 1 - flex);
    if (neutral.lengthSq() < 1e-6) neutral.copy(fallback);
    neutral.normalize();
    lateral.crossVectors(fore, neutral);
    // A keyed orientation behind the elbow plane must never invert the hand.
    const roll = Math.atan2(desired.dot(lateral), Math.max(.27, desired.dot(neutral)));
    across.copy(neutral).applyAxisAngle(fore, roll);
    normal.crossVectors(fore, across).normalize();
    const bend = Math.asin(MathUtils.clamp(fore.dot(desired), -.27, .55));
    across.applyAxisAngle(normal, -bend);
    palm.crossVectors(across, normal).normalize();
    return frame;
  };
}

/** Factor the longitudinal component of a wrist pose into the forearm bone.
 * The wrist's world orientation and position stay fixed. */
export function transferTwist(local: Quaternion, rest: Quaternion, axis: Vector3, twist: Quaternion) {
  twist.copy(rest).invert().premultiply(local);
  const t = axis.x * twist.x + axis.y * twist.y + axis.z * twist.z;
  twist.set(axis.x * t, axis.y * t, axis.z * t, twist.w).normalize();
  local.premultiply(twist.invert());
  twist.invert();
}
