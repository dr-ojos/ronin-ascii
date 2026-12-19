import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCrowd, registerCostume } from '../src/crowd.ts';
import { shadowVolume } from '../src/shadow-volume.ts';
import { canopyVisibility } from '../src/canopy-visibility.ts';
import { stageTexture, prepareTexture, restoreTextures } from '../src/world-textures.ts';

function frustum(camera) {
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}
const box = p => new T.Box3().setFromCenterAndSize(p, new T.Vector3(.1,.1,.1));

test('directional culling preserves off-camera casters along every ray from the image', () => {
  const camera = new T.PerspectiveCamera(42,1.6,.1,260);
  const light = new T.OrthographicCamera(-400,400,400,-400,.1,1000);
  light.position.z = 500;
  const volume=shadowVolume(), shadow=frustum(light);
  let offscreen = 0;
  for (let i=0;i<12;i++) {
    camera.position.set(12*Math.cos(i),5,12*Math.sin(i));
    camera.lookAt(0,1,0);
    const view=frustum(camera);
    for (const dir of [[-.74,.46,-.49],[-.55,.7,-.45],[0,1,0],[1,0,0]]) {
      const sun=new T.Vector3(...dir).normalize();
      volume.update(view,shadow,sun);
      for (const x of [-1,0,1]) for (const y of [-1,0,1]) for (const z of [-1,.98,.999,1]) {
        const receiver=new T.Vector3(x,y,z).unproject(camera);
        for (const distance of [0,5,32,90]) {
          const caster=box(receiver.clone().addScaledVector(sun,distance));
          if (!shadow.intersectsBox(caster)) continue;
          if (!view.intersectsBox(caster)) offscreen++;
          assert.ok(volume.intersectsBox(caster));
        }
      }
    }
  }
  assert.ok(offscreen>1000);
});

test('sideways light keeps its filter margin, rejects unreachable foliage and respects light bounds', () => {
  const volume=shadowVolume();
  const view=frustum(new T.OrthographicCamera(-2,2,2,-2,.1,10));
  const shadow=frustum(new T.OrthographicCamera(-20,20,20,-20,.1,40));
  volume.update(view,shadow,new T.Vector3(1,0,0));
  const inside=(x,y) => volume.intersectsBox(box(new T.Vector3(x,y,-4)));
  assert.equal(inside(16,2.25),true);
  assert.equal(inside(-8,0),false);
  assert.equal(inside(15,4),false);
  assert.equal(inside(25,0),false);
});

test('a streamed shrub batch survives turns, preserving full bounds and matching colours', () => {
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4);
  for(let i=0;i<4;i++){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i*11,0,-4));
    mesh.setColorAt(i,new T.Color(i,0,0));
  }
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += 1.5;
  const radius = mesh.boundingSphere.radius;
  const select=canopyVisibility(mesh,1);
  const cam=new T.OrthographicCamera(-2,2,2,-2,.1,10);
  for(const id of [3,2,0,1,3]) {
    cam.position.x=id*11;
    select(frustum(cam),{intersectsBox:()=>false});
    mesh.onBeforeRender();
    assert.equal(mesh.count,1);
    assert.equal(mesh.instanceColor.getX(0),id);
    assert.equal(mesh.instanceMatrix.array[12],11*id);
    assert.equal(mesh.boundingSphere.radius,radius);
  }
});

test('cover uploads at most one ready map, avoids duplicates and handles disposal and restoration', () => {
  const uploaded=[], renderer={initTexture:t=>uploaded.push(t)};
  const a=new T.Texture(), b=new T.DataTexture(new Uint8Array(4),1,1), c=b.clone();
  b.needsUpdate=true;
  stageTexture(a); stageTexture(b); stageTexture(b); stageTexture(c);
  prepareTexture(renderer);
  assert.deepEqual(uploaded,[b]);
  c.dispose();
  prepareTexture(renderer);
  assert.deepEqual(uploaded,[b]);
  a.image={width:16,height:16}; a.needsUpdate=true;
  prepareTexture(renderer);
  assert.deepEqual(uploaded,[b,a]);
  b.dispose(); restoreTextures();
  prepareTexture(renderer); prepareTexture(renderer);
  assert.deepEqual(uploaded,[b,a,a]);
  a.dispose();
});

test('an isolated hit retains the crowd shadow shader, transform and individual glow', () => {
  const draw = createCrowd(), scene = new T.Scene();
  const geometry = new T.BoxGeometry(), source = new T.MeshStandardMaterial();
  const actors = [0, 1, 2].map(i => {
    const g = new T.Group(), copy = source.clone(), part = new T.Mesh(geometry, copy);
    part.castShadow = part.receiveShadow = true;
    g.position.x = i * 5;
    scene.add(g);
    g.add(part);
    registerCostume(g, [g], new Map([[source, copy]]));
    return { g, part, flash: 0 };
  });
  draw(scene, actors, () => {});
  actors[2].flash = 1;
  actors[2].part.material.emissive.setHex(0xff5511);
  draw(scene, actors, () => {
    const batches = scene.children.filter(o => o.isInstancedMesh);
    assert.deepEqual(batches.map(b => b.count), [2, 1]);
    const hit = batches[1], matrix = new T.Matrix4();
    hit.getMatrixAt(0, matrix);
    assert.ok(hit.castShadow && hit.receiveShadow);
    assert.ok(matrix.equals(actors[2].part.matrixWorld));
    assert.equal(hit.material, actors[2].part.material);
    assert.equal(batches[0].material.emissive.getHex(), 0);
    assert.ok(actors.every(a => !a.part.visible));
  });
  assert.ok(actors.every(a => a.part.visible));
});
