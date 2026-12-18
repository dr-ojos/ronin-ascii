import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { canopyVisibility, branchVisibility } from '../src/canopy-visibility.ts';
import { createCrowd, registerCostume } from '../src/crowd.ts';

function volume(x) {
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 20);
  camera.position.set(x, 0, 8);
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

test('foliage keeps offscreen casters, colours, wind margin and the complete camera collision mesh', () => {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 145);
  for (let i = 0; i < mesh.count; i++) {
    const x = [0, 15, 30, 3][Math.floor(i / 48)];
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, 0));
    mesh.setColorAt(i, new T.Color(i, 0, 0));
  }
  const select = canopyVisibility(mesh);
  select(volume(15), volume(30));
  mesh.onBeforeShadow();
  assert.equal(mesh.count, 96);
  assert.equal(mesh.instanceColor.getX(48), 96);
  mesh.onBeforeRender();
  assert.equal(mesh.count, 48);
  assert.equal(mesh.instanceColor.getX(0), 48);
  const version = mesh.instanceMatrix.version;
  select(volume(15), volume(30));
  assert.equal(mesh.instanceMatrix.version, version);
  const ray = new T.Raycaster(new T.Vector3(0,0,5), new T.Vector3(0,0,-1));
  assert.ok(ray.intersectObject(mesh).some(hit => hit.instanceId === 0));
  assert.equal(mesh.count, 48);
  select(volume(0), volume(60));
  mesh.onBeforeRender();
  assert.equal(mesh.count, 49);
  assert.equal(mesh.instanceColor.getX(48), 144);
  select(volume(80), volume(70));
  mesh.onBeforeShadow();
  assert.equal(mesh.count, 0);
});

test('merged trees keep separate light and colour indices, restore the original for raycasts and survive camera turns', () => {
  const geo = new T.BufferGeometry(), positions = [], indices = [];
  for (const x of [0, 15, 30, 45]) {
    const n = positions.length / 3;
    positions.push(x,0,0, x+1,0,0, x,1,0);
    for (let j = 0; j < (x===45 ? 1 : 512); j++) indices.push(n, n+1, n+2);
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mesh = new T.Mesh(geo), original = geo.index, select = branchVisibility(mesh);
  for (const i of [1, 2, 3, 0, 0, 2]) {
    const j = (i+1)%4;
    select(volume(i*15), volume(j*15));
    mesh.onBeforeShadow();
    assert.equal(geo.index.getX(0), j*3);
    assert.equal(geo.drawRange.count, j===3 ? 3 : 1536);
    mesh.onAfterShadow();
    assert.equal(geo.index, original);
    mesh.onBeforeRender();
    assert.equal(geo.index.getX(0), i*3);
    assert.equal(geo.drawRange.count, i===3 ? 3 : 1536);
    mesh.onAfterRender();
    assert.equal(geo.index, original);
    assert.equal(geo.drawRange.count, Infinity);
  }
});

test('clubs retain all stud transforms, individual hit flashes and original parents after each pass', () => {
  const draw = createCrowd(), scene = new T.Scene(), geo = new T.ConeGeometry(), material = new T.MeshStandardMaterial();
  const actors = Array.from({length: 24}, (_, i) => {
    const g = new T.Group(), club = new T.Group(), copy = material.clone();
    const studs = new T.InstancedMesh(geo, copy, 48);
    for (let j=0;j<48;j++) studs.setMatrixAt(j, new T.Matrix4().makeRotationX(j*.1).setPosition(j*.1, .5, 0));
    g.position.x = i; club.rotation.y = i*.4;
    scene.add(g); g.add(club); club.add(studs);
    registerCostume(g, [club], new Map([[material, copy]]));
    return { g, club, studs };
  });
  actors[23].studs.material.emissive.setRGB(.2,.1,0);
  draw(scene, actors, () => {
    const batch = scene.children.find(o => o.isInstancedMesh);
    assert.equal(batch.count, 23*48);
    assert.ok(actors[23].studs.visible);
    const expected = new T.Matrix4(), actual = new T.Matrix4();
    actors[15].studs.getMatrixAt(33,expected);
    expected.premultiply(actors[15].studs.matrixWorld);
    batch.getMatrixAt(15*48+33,actual);
    assert.deepEqual(actual.elements, expected.elements.map(Math.fround));
  });
  assert.ok(actors.every(a=>a.studs.visible && a.studs.parent === a.club));
});

test('an area hit keeps the crowd buffers warm until the last owner leaves', () => {
  const draw = createCrowd(), scene = new T.Scene(), geo = new T.BoxGeometry(), material = new T.MeshStandardMaterial();
  const actors = [0, 1].map(() => {
    const g = new T.Group(), copy = material.clone(), part = new T.Mesh(geo, copy);
    scene.add(g); g.add(part);
    registerCostume(g, [g], new Map([[material, copy]]));
    return {g, part};
  });
  const batch = () => scene.children.find(o => o.isInstancedMesh);
  let original, released = 0;
  draw(scene, actors, () => { original = batch(); });
  original.addEventListener('dispose', () => released++);
  for (const a of actors) a.part.material.emissive.setHex(0x402010);
  draw(scene, actors, () => assert.equal(batch(), undefined));
  for (const a of actors) a.part.material.emissive.setHex(0);
  draw(scene, actors, () => assert.equal(batch(), original));
  assert.equal(released, 0);
  actors[0].part.layers.enable(2);
  draw(scene, actors, () => assert.equal(batch(), undefined));
  actors[1].part.layers.enable(2);
  draw(scene, actors, () => assert.equal(batch().layers.mask, actors[0].part.layers.mask));
  assert.equal(released, 1);
  draw(scene, [], () => {});
});

test('rapid strikes reuse a bounded set of materials without sharing active timers or colours', async () => {
  const {strikeMaterials} = await import('../src/strike-materials.ts');
  const pool = strikeMaterials(1);
  let created = 0, disposed = 0;
  function strike(color) {
    const uniforms = {age:{value:0}, hue:{value:new T.Color(color)}};
    const material = pool.take(uniforms, () => {
      const mat = new T.ShaderMaterial({uniforms});
      created++;
      mat.addEventListener('dispose', () => disposed++);
      return mat;
    });
    return {uniforms,material};
  }
  const first = strike(0xff0000), concurrent = strike(0x44aa00);
  assert.notEqual(first.material, concurrent.material);
  first.uniforms.age.value = 1;
  assert.equal(concurrent.uniforms.age.value,0);
  const dictionary = first.material.uniforms;
  pool.release(first.material);
  pool.release(concurrent.material);
  assert.equal(disposed,1);
  for (let i=0;i<50;i++) {
    const next = strike(0x4400ff);
    assert.equal(next.material, first.material);
    assert.equal(next.material.uniforms, dictionary);
    assert.equal(next.material.uniforms.age.value, 0);
    assert.equal(next.material.uniforms.hue.value.getHex(),0x4400ff);
    next.uniforms.age.value = .5;
    assert.equal(dictionary.age.value,.5);
    assert.equal(next.material.uniformsNeedUpdate,true);
    pool.release(next.material);
  }
  assert.equal(created,2);
});
