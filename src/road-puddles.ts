// CPU version of wHash / wNoise in water.ts. The hash multiplies large
// fractional values, so keep the intermediate rounding of GLSL highp floats.
const f = Math.fround;
const fract = (x: number) => x - Math.floor(x);
function hash(x: number, z: number) {
  const a = fract(f(x * f(.1031))), b = fract(f(z * f(.1031)));
  const ax = f(a + f(33.33)), bz = f(b + f(33.33));
  const d = f(f(f(a * bz) + f(b * ax)) + f(a * ax));
  return fract(f(f(f(a + d) + f(b + d)) * f(a + d)));
}
function smooth(x: number) {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
}
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return (1 - v) * ((1 - u) * hash(i, j) + u * hash(i + 1, j))
    + v * ((1 - u) * hash(i, j + 1) + u * hash(i + 1, j + 1));
}

// Query just the nearby road segments, including the two wheel ruts.
type Point = readonly [number, number];
interface Segment { a: Point; b: Point; width: number }
const cell = (x: number) => Math.floor(x / 12);
const key = (i: number, j: number) => i * 65536 + j;
export function roadPuddles() {
  const grid = new Map<number, Segment[]>();
  function add(road: { pts: readonly Point[]; width: number }) {
    const { pts, width } = road, r = width / 2;
    for (let n = 1; n < pts.length; n++) {
      const a = pts[n - 1], b = pts[n], segment = { a, b, width };
      for (let i = cell(Math.min(a[0], b[0]) - r); i <= cell(Math.max(a[0], b[0]) + r); i++) {
        for (let j = cell(Math.min(a[1], b[1]) - r); j <= cell(Math.max(a[1], b[1]) + r); j++) {
          const k = key(i, j), list = grid.get(k);
          if (list) list.push(segment);
          else grid.set(k, [segment]);
        }
      }
    }
  }
  function at(x: number, z: number, wet: number) {
    if (wet <= .1) return false;
    const segments = grid.get(key(cell(x), cell(z)));
    if (!segments) return false;
    let distance = 1;
    for (const { a, b, width } of segments) {
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
      if (t < 0 || t > 1) continue;
      distance = Math.min(distance, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) / width);
    }
    if (distance > .4) return false;
    const rut = 1 - smooth(Math.abs(distance - .2) / .1);
    const dip = noise(x * .55, z * .55) * .6 + noise(x * 1.5 + 4, z * 1.5 + 4) * .28
      + rut * .1 * noise(x * .9 + 2, z * .9 + 2);
    return dip > 1.02 - .4 * wet + .0175;
  }
  return { add, at };
}
