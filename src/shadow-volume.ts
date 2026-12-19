import * as THREE from 'three';

// A caster can affect the image if a ray from the view towards the sun
// reaches it. Extrude the view frustum in that direction and intersect
// with the light's own volume. No receiver depth readback is needed.
export function shadowVolume() {
  const planes = Array.from({ length: 16 }, () => new THREE.Plane());
  const facing = new Float64Array(6);
  const point = new THREE.Vector3();
  let count = 0;
  let light: THREE.Frustum;
  return {
    update(view: THREE.Frustum, shadow: THREE.Frustum, toSun: THREE.Vector3) {
      light = shadow;
      count = 0;
      const faces = view.planes;
      for (let i = 0; i < 6; i++) {
        facing[i] = faces[i].normal.dot(toSun);
        if (facing[i] >= 0) planes[count++].copy(faces[i]);
      }
      // Positive combinations of two faces are valid inside the view.
      // Cancel their slope along the light ray to get a silhouette plane.
      for (let i = 0; i < 6; i++) if (facing[i] > 0) {
        for (let j = 0; j < 6; j++) if (facing[j] < 0) {
          const a = faces[i], b = faces[j], plane = planes[count];
          plane.normal.copy(a.normal).multiplyScalar(-facing[j]).addScaledVector(b.normal, facing[i]);
          if (plane.normal.lengthSq() < 1e-12) continue;
          plane.constant = -facing[j] * a.constant + facing[i] * b.constant;
          plane.normalize();
          count++;
        }
      }
    },
    intersectsBox(box: THREE.Box3) {
      if (!light.intersectsBox(box)) return false;
      for (let i = 0; i < count; i++) {
        const plane = planes[i], n = plane.normal;
        point.set(n.x > 0 ? box.max.x : box.min.x, n.y > 0 ? box.max.y : box.min.y,
          n.z > 0 ? box.max.z : box.min.z);
        // In addition to the vegetation's wind margin, allow half a metre
        // for normal bias and filter taps, even at the smallest shadow size.
        if (plane.distanceToPoint(point) < -.5) return false;
      }
      return true;
    }
  };
}
