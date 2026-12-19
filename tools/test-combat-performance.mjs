import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCrowd, registerCostume } from '../src/crowd.ts';
import { grassVisibility, GRASS_TILE } from '../src/grass-visibility.ts';

test('Oni equipment keeps its pose, layers and shadows, including transitions and exceptions', () => {
  const scene = new T.Scene(), draw = createCrowd(), base = new T.MeshStandardMaterial();
  const geo = new T.BoxGeometry(), matrix = new T.Matrix4();
  const actors = Array.from({length: 5}, (_, i) => {
    const g = new T.Group(), armour = new T.Group(), mat = base.clone(), part = new T.Mesh(geo, mat);
    g.position.x = i; armour.rotation.y = i / 2; part.position.z = .4;
    part.layers.enable(2); part.castShadow = part.receiveShadow = true;
    scene.add(g); g.add(armour); armour.add(part);
    registerCostume(g, [armour], new Map([[base, mat]]));
    return { g, armour, part };
  });
  actors[2].armour.visible = false;
  actors[3].part.material.emissive.setRGB(.2, .1, 0);
  actors[4].part.material.transparent = true;
  const batch = () => scene.children.find(o => o.isInstancedMesh);
  let first;
  draw(scene, actors, () => {
    first = batch();
    assert.equal(first.count, 2);
    assert.ok(first.castShadow && first.receiveShadow);
    assert.equal(first.layers.mask, actors[0].part.layers.mask);
    for (let i = 0; i < 2; ++i) {
      first.getMatrixAt(i, matrix);
      assert.deepEqual(matrix.elements, actors[i].part.matrixWorld.elements.map(Math.fround));
    }
    assert.deepEqual(actors.map(a => a.part.visible), [false, false, true, true, true]);
  });
  assert.equal(batch(), undefined);
  assert.throws(() => draw(scene, actors, () => {
    assert.equal(batch(), first);
    throw new Error('render failed');
  }), /render failed/);
  assert.ok(actors.every(a => a.part.visible));
  assert.equal(scene.matrixWorldAutoUpdate, true);
  let disposed = 0;
  first.addEventListener('dispose', () => disposed++);
  actors[2].armour.visible = true;
  draw(scene, actors, () => assert.equal(batch().count, 3));
  assert.equal(disposed, 1);
  draw(scene, [], () => assert.equal(batch(), undefined));
});

test('Wrapped grass never drops a visible tuft across seams, slopes, pushes or camera turns', () => {
  const grass = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 3600);
  const half = GRASS_TILE / 2, matrix = new T.Matrix4();
  const anchors = Array.from({length: grass.count}, (_, i) => {
    const x = i % 60 * GRASS_TILE / 60 - half, z = Math.floor(i / 60) * GRASS_TILE / 60 - half;
    grass.setMatrixAt(i, matrix.makeTranslation(x, i, z));
    return [x, z];
  });
  const grid = Float32Array.from({length: 129 ** 2}, (_, k) => (k % 129 - 64) * .5);
  const select = grassVisibility(grass, grid, 129, 6.25);
  const camera = new T.PerspectiveCamera(42, 1.6, .1, 260), frustum = new T.Frustum();
  const wrap = (a, c) => a + GRASS_TILE * Math.floor((c - a) / GRASS_TILE + .5);
  for (const x of [-100.01, -84, -4.001, 0, 3.999, 84, 143.2]) {
    const z = -x / 2, center = new T.Vector2(x, z);
    const pushes = Array.from({length: 8}, () => new T.Vector4(x, z, 4, 0));
    camera.position.set(x + 11 * Math.cos(x), x * .08 + 9, z + 11 * Math.sin(x));
    camera.lookAt(x, x * .08, z); camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    select(camera, center, pushes);
    assert.ok(grass.count > 0 && grass.count < anchors.length);
    const ids = new Set();
    for (let i = 0; i < grass.count; ++i) ids.add(grass.instanceMatrix.array[i * 16 + 13]);
    assert.equal(ids.size, grass.count);
    anchors.forEach(([a, b], i) => {
      const u = wrap(a, x), v = wrap(b, z);
      const d = Math.hypot(u - x, v - z) < 4 ? 5 : 1;
      for (const s of [-1, 1]) {
        if (frustum.containsPoint(new T.Vector3(u + s * d, u * .08 + 1, v))) assert.ok(ids.has(i));
      }
    });
    const version = grass.instanceMatrix.version;
    select(camera, center, pushes);
    assert.equal(grass.instanceMatrix.version, version);
  }
});

test('Simultaneous hits share the exact emissive color, without tinting other fighters', () => {
  const scene = new T.Scene(), draw = createCrowd();
  const base = new T.MeshStandardMaterial(), geo = new T.BoxGeometry();
  const actors = Array.from({ length: 6 }, (_, i) => {
    const g = new T.Group(), copy = base.clone(), part = new T.Mesh(geo, copy);
    const flash = i < 3 ? .9 : i === 3 ? .4 : 0;
    copy.emissive.setRGB(.24 * flash, .097 * flash, .058 * flash);
    g.add(part);
    scene.add(g);
    registerCostume(g, [g], new Map([[base, copy]]));
    return { g, part, flash };
  });
  const instances = () => scene.children.filter(o => o.isInstancedMesh);
  let hit, disposed = 0;
  draw(scene, actors, () => {
    const batches = instances();
    assert.equal(batches.length, 2);
    hit = batches.find(m => m.count === 3);
    assert.ok(hit.material.emissive.equals(actors[0].part.material.emissive));
    assert.ok(batches.find(m => m.count === 2).material.emissive.equals(base.emissive));
    assert.deepEqual(actors.map(a => a.part.visible), [false, false, false, true, false, false]);
  });
  hit.addEventListener('dispose', () => disposed++);
  assert.deepEqual(instances(), []);
  for (const actor of actors) actor.part.material.emissive.copy(base.emissive);
  draw(scene, actors, () => assert.equal(instances()[0].count, 6));
  for (const actor of actors) {
    actor.flash = .5;
    actor.part.material.emissive.setRGB(.12, .0485, .029);
  }
  assert.throws(() => draw(scene, actors, () => {
    assert.equal(instances().length, 1);
    assert.equal(instances()[0].count, 6);
    throw new Error('interrupted pass');
  }), /interrupted pass/);
  assert.equal(disposed, 1);
  assert.ok(actors.every(a => a.part.visible));
  assert.deepEqual(instances(), []);
  draw(scene, actors, () => instances()[0].addEventListener('dispose', () => disposed++));
  draw(scene, [], () => {});
  assert.equal(disposed, 2);
});
