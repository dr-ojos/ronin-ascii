// The world polylines are immutable. Share one length table between all
// patrols on a road, including those walking the return leg.
type Point = readonly [number, number];

export function patrolPath(points: readonly Point[]) {
  const distances = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    distances[i] = distances[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = distances[points.length - 1];
  function sample(t: number, out: { x: number; z: number }) {
    let s = length ? t % (2 * length) : 0;
    if (s > length) s = 2 * length - s;
    let lo = 0, hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (distances[mid] < s) lo = mid;
      else hi = mid;
    }
    const a = points[lo], b = points[hi], span = distances[hi] - distances[lo];
    const k = span > 0 ? (s - distances[lo]) / span : 0;
    out.x = a[0] + (b[0] - a[0]) * k;
    out.z = a[1] + (b[1] - a[1]) * k;
  }
  return { length, sample };
}

// Conservative river bounds per strip. Cover whole segments, including
// gaps between splines. Near water the existing exact bank test still runs.
export function riverBounds(points: readonly Point[], radius: number) {
  const rows = new Map<number, { left: number; right: number }>();
  const row = (z: number) => Math.floor(z / 16);
  for (let i = 1; i < points.length; ++i) {
    const a = points[i - 1], b = points[i];
    const left = Math.min(a[0], b[0]) - radius, right = Math.max(a[0], b[0]) + radius;
    const end = row(Math.max(a[1], b[1]) + radius);
    for (let j = row(Math.min(a[1], b[1]) - radius); j <= end; ++j) {
      const bounds = rows.get(j);
      if (!bounds) rows.set(j, { left, right });
      else {
        bounds.left = Math.min(left, bounds.left);
        bounds.right = Math.max(right, bounds.right);
      }
    }
  }
  return (x: number, z: number) => {
    const bounds = rows.get(row(z));
    return !!bounds && x >= bounds.left && x <= bounds.right;
  };
}
