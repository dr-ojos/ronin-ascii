import test from 'node:test';
import assert from 'node:assert/strict';
import { patrolPath, riverBounds } from '../src/path-queries.ts';

function walk(pts, length, t) {
  let s = t % (2 * length);
  if (s > length) s = 2 * length - s;
  for (let i = 1; i < pts.length; ++i) {
    const [x, z] = pts[i - 1], [u, v] = pts[i];
    const d = Math.hypot(u - x, v - z);
    if (s <= d) {
      const k = d ? s / d : 0;
      return [x + (u - x) * k, z + (v - z) * k];
    }
    s -= d;
  }
  return pts.at(-1);
}

test('Patrol positions match linear traversal across turns, duplicates and repeated trips', () => {
  const pts = Array.from({ length: 2600 }, (_, i) => [i * 2, Math.cos(i / 30) * 20]);
  pts.splice(77, 0, pts[76]);
  const path = patrolPath(pts), out = { x: 0, z: 0 };
  const length = pts.reduce((sum, [x, z], i) => i ? sum + Math.hypot(x - pts[i-1][0], z - pts[i-1][1]) : 0, 0);
  assert.equal(path.length, length);
  for (let i = 0; i <= 800; ++i) {
    const t = i * length / 100;
    const [x, z] = walk(pts, length, t);
    path.sample(t, out);
    assert.ok(Math.hypot(out.x - x, out.z - z) < 1e-8);
  }
  patrolPath([[1, 2], [1, 2]]).sample(123, out);
  assert.deepEqual(out, { x: 1, z: 2 });
});

test('River bounds keep both banks through negative strips, long joins and bends', () => {
  const pts = [[-340,-165], [-292,-236], [0,0], [88,0], [80,16], [10,-18]];
  const near = riverBounds(pts, 4.5);
  for (let i = 1; i < pts.length; i++) {
    const [x,z] = pts[i-1], [u,v] = pts[i];
    for (let j = 0; j <= 100; j++) for (let a = 0; a < 6.3; a += .1) {
      assert.ok(near(x + (u-x)*j/100 + 4.5*Math.cos(a), z + (v-z)*j/100 + 4.5*Math.sin(a)));
    }
  }
  assert.equal(near(800, 10), false);
  assert.equal(near(30, -220), false);
  assert.equal(near(10, 80), false);
});
