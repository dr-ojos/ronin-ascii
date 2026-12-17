import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { runnerImport } from 'vite';

const { module: { BladeTrail } } = await runnerImport('./src/boss-fx.ts');

function weapon() {
  const actor = new Group(), blade = new Group();
  actor.add(blade);
  const trail = new BladeTrail(blade, actor, new Vector3(), new Vector3(0, 1, 0), 0xff8822);
  return { actor, blade, trail, mesh: trail.mesh };
}

for (const fps of [30, 60, 144, 240]) {
  test(`The edge stays in world space and expires by elapsed time at ${fps} fps`, () => {
    const { actor, blade, trail, mesh } = weapon();
    const dt = 1 / fps, { position, film } = mesh.geometry.attributes;
    assert.equal(mesh.visible, false);
    trail.update(dt, .8, false, false);
    assert.equal(mesh.geometry.drawRange.count, 6); // glint only
    for (let i=0; i<fps; ++i) {
      actor.position.x = i * dt;
      blade.rotation.z = i * dt;
      trail.update(dt, 0, true, false);
    }
    assert.ok(mesh.visible && mesh.geometry.drawRange.count > 6);
    assert.ok(Math.abs(position.getX(4) - actor.position.x) < 1e-6);
    assert.ok(Math.abs(position.getX(5) - actor.position.x + Math.sin(blade.rotation.z)) < 1e-6);
    const last = 4 + 2 * (mesh.geometry.drawRange.count / 6 - 1);
    assert.equal(position.getX(last), position.getX(last+1)); // tapered tail
    for (let i=6; i<=last; i+=2) assert.ok(film.getX(i) > film.getX(i-2));
    const x = position.getX(5);
    actor.position.x += 3;
    trail.update(0, 0, true, false);
    trail.update(.07, 0, false, false);
    assert.equal(position.getX(5), x);
    assert.ok(mesh.visible);
    trail.update(.15, 0, false, false);
    assert.equal(mesh.visible, false);
    trail.dispose();
  });
}

test('No ribbon crosses a teleport, a cancelled stroke or a second attack', () => {
  const { blade, trail, mesh } = weapon();
  const sample = () => trail.update(1/60, 0, true, false);
  sample();
  blade.position.x = 1;
  sample();
  assert.ok(mesh.visible);
  blade.position.x = 10;
  sample();
  assert.equal(mesh.visible, false);
  blade.position.x++;
  sample();
  assert.ok(mesh.visible);
  trail.update(.01, 0, false, false);
  sample();
  assert.equal(mesh.visible, false);
  blade.position.x++;
  sample();
  trail.update(.01, 0, false, true);
  assert.equal(mesh.visible, false);
  trail.dispose();
});

test('A straight spear thrust gives the shader an axis and a tapered width', () => {
  const { blade, trail, mesh } = weapon();
  for (let i=0; i<6; ++i) {
    blade.position.y = i / 5;
    trail.update(1/60, 0, true, false, true);
  }
  const { position, film } = mesh.geometry.attributes;
  assert.equal(position.getY(4), position.getY(5));
  assert.deepEqual(mesh.material.uniforms.uThrust.value.toArray(), [0,1,0]);
  assert.equal(film.getZ(4), -1);
  const last = 4 + 2 * (mesh.geometry.drawRange.count / 6 - 1);
  assert.ok(Math.abs(film.getZ(last)) < .01);
  trail.dispose();
});
