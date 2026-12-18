import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { runnerImport } from 'vite';
const {module:{sculptGriffin,shedQuill}}=await runnerImport('./src/griffin-art.ts');
import { grassVisibility } from '../src/grass-visibility.ts';

test('Griffin has symmetric articulated wings, grounded feet and valid batches', () => {
  const {root,sides,materials,fur,keratin} = sculptGriffin(new T.Texture(),new T.Texture(),new T.Texture());
  const [left,right] = sides;
  assert.equal(left.s,-right.s);
  const point = new T.Vector3();
  const x=right.wrist.getWorldPosition(point).x;
  assert.equal(left.wrist.getWorldPosition(point).x,-x);
  assert.ok(new T.Box3().setFromObject(root,true).getSize(point).x>8);
  for (const {paw,heel} of sides) for (const foot of [paw,heel]){
    assert.ok(Math.abs(new T.Box3().setFromObject(foot,true).min.y)<.035);
  }
  function check(geo){
    for (const key of ['position','normal','color','uv']){
      if(key==='color' && geo.type==='SphereGeometry')continue;
      const attr=geo.getAttribute(key);
      assert.ok(attr.array.every(Number.isFinite));
      assert.equal(attr.count,geo.getAttribute('position').count);
    }
    assert.ok(geo.index.array.every(i=>i<geo.getAttribute('position').count));
    geo.dispose();
  }
  root.traverse(o=>{if(o.isMesh)check(o.geometry);});
  check(shedQuill());
  fur.dispose();keratin.dispose();
  materials.forEach(m=>m.dispose());
});

test('A low camera sees the meadow on a raised plateau after the north extension', () => {
  const width=101, rows=181, heights=new Float32Array(width*rows);
  heights.fill(24,width*114,width*140);
  const grass=new T.InstancedMesh(new T.BufferGeometry(),new T.MeshBasicMaterial(),1);
  grass.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-4));
  const select=grassVisibility(grass,heights,width,1);
  const cam=new T.PerspectiveCamera(40,1.6,.1,100);
  cam.position.set(0,25,6);
  cam.lookAt(0,24,-4);
  cam.updateMatrixWorld();
  select(cam,new T.Vector2(),[]);
  assert.equal(grass.count,1);
  grass.dispose();grass.geometry.dispose();grass.material.dispose();
});
