// Run with node --test tools/test-traversal.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { module: physics } = await runnerImport('./src/physics.ts');
const { addCollider, removeColliders, collide, addRoof, roofBelow, meetsEave } = physics;

for (const [name, shape] of [
  ['rock', { x: 0, z: 0, r: .65 }],
  ['wall', { seg: [-2, 0, 2, 0], r: .65 }],
  ['fence', { rect: [-2, 2, -.65, .65] }],
]) {
  test(name + ' blocks below its top and supports the player after clearance', () => {
    const owner = {};
    addCollider({ ...shape, top: 2.8 }, owner);
    try {
      for (const y of [undefined, 0, 1.85, 2.79]) {
        const p = { x: 0, z: .5 };
        assert.equal(collide(p, .45, y), -Infinity);
        assert.equal(p.z, 1.1);
      }
      for (const y of [2.8, 3.69]) {
        const p = { x: 0, z: .5 };
        assert.equal(collide(p, .45, y), 2.8);
        assert.equal(p.z, .5);
      }
    } finally {
      removeColliders(owner);
    }
    assert.equal(collide({ x: 0, z: .5 }, .45, 3), -Infinity);
  });
}

test('the highest cleared surface wins, with world heights below sea level', () => {
  const owner = {};
  for (const top of [-4, -2, -3]) addCollider({ x: 0, z: 0, r: 1, top }, owner);
  assert.equal(collide({ x: 0, z: .2 }, .45, -1), -2);
  removeColliders(owner);
});

test('a rotated pitched roof supports uphill steps but not a visitor underneath or a missing section', () => {
  addRoof(16, 16, 10, 6, Math.PI / 2, (u, v) => u > 2 ? null : 5 - Math.abs(v) * .5);
  const edge = { x: 19, z: 16 }, slope = { x: 18.5, z: 16 };
  assert.equal(roofBelow(edge, 0), -Infinity);
  assert.equal(meetsEave(edge, 19.2, 16, 2, 3.69), true);
  assert.equal(meetsEave(edge, 19.2, 16, 1, 1.85), false);
  assert.equal(roofBelow(edge, 3.69), 3.5);
  assert.equal(roofBelow(slope, 3.5, edge.x, edge.z), 3.75);
  assert.equal(roofBelow({ x: 16, z: 13 }, 7), -Infinity);
  assert.equal(roofBelow({ x: 19.1, z: 16 }, 7), -Infinity);
});
