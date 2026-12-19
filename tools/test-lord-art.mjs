import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import { runnerImport } from 'vite';
import * as T from 'three';
import { styles,sheets } from '../src/lord-styles.ts';
import { realms } from '../src/realms.ts';
import { fitLordMask, fitBeastHead } from '../src/lord-fit.ts';

test('Visors fit the shoulder line and stay seated on the neck through turns',()=>{
  for(const frame of ['warrior','hunter','titan']){
    const pivot=new T.Vector3(0,1.56,.008);
    const neck=new T.Group(),mask=new T.Group(),eye=new T.Group();
    neck.position.copy(pivot);
    fitLordMask(mask,pivot,.256,.36,frame);
    assert.ok(.254*mask.scale.x<=.36*.49+1e-6);
    const height=.269*mask.scale.y;
    assert.ok(height>.19 && height<.22);
    assert.ok(mask.position.y-height/2<pivot.y);
    neck.attach(mask);
    eye.position.set(.05,.024,.16);mask.add(eye);
    const distance=()=>eye.getWorldPosition(new T.Vector3()).distanceTo(pivot);
    const rest=distance();
    neck.rotation.set(.28,-.94,.15);
    assert.ok(Math.abs(distance()-rest)<1e-6);
  }
});

test('Predators retain muzzle length relative to width without shrinking ordinary wolves',()=>{
  for(const kind of ['hrim','lycaon','lycaonSupremo','ulkra','grathul','gorath','ormun','lobo','grifo']){
    const body=new T.Group(),head=new T.Bone(),jaw=new T.Bone();
    head.name=kind.startsWith('lycaon')?'wolf':'head';
    body.add(head);head.add(jaw);jaw.position.set(0,-.05,.2);
    head.scale.setScalar(.81);
    const restore=fitBeastHead(body,kind);
    if(kind==='lobo'||kind==='grifo')assert.equal(restore,undefined);
    else{
      assert.ok(head.scale.x<head.scale.z && head.scale.z<.81);
      assert.equal(jaw.getWorldPosition(new T.Vector3()).z,.2*head.scale.z);
      restore();
    }
    assert.deepEqual(head.scale.toArray(),[.81,.81,.81]);
    assert.deepEqual(body.scale.toArray(),[1,1,1]);
  }
});

test('Every boss and elite has a site and a finish, Aural retains his original sculpt',()=>{
  const src=readFileSync('src/enemies.ts','utf8').split('export const KINDS:')[1].split('export const isElite')[0];
  const roster=realms.map(r=>r.ids[0]);
  for(const m of src.matchAll(/^  (\w+): *\{([\s\S]*?)(?=^  \w+: *\{|^\};)/gm)){
    if(/\b(?:elite|boss)\s*: *\{/.test(m[2]) && m[1]!=='grifo')roster.push(m[1]);
  }
  assert.deepEqual(Object.keys(styles).sort(),roster.sort());
  for(const k of Object.keys(sheets))assert.ok(existsSync('public/textures/lords/'+k+'.jpg'));
  for(const style of Object.values(styles)){
    assert.ok(Object.values(sheets).flat().includes(style.body));
    if(style.mask)assert.ok([...sheets.visages,...sheets.relics].includes(style.mask));
  }
});

function withoutGpu(t){
  t.mock.method(T.TextureLoader.prototype,'load',function(_,loaded){
    const tex=new T.Texture();
    loaded?.(tex);
    return tex;
  });
}

test('Arena batches cover every biome, remain bounded and unload without altering camps',async t=>{
  withoutGpu(t);
  const {module:{updateLordSites,clearLordSites}}=await runnerImport('./src/lord-sites.ts');
  const scene=new T.Scene(),hero=new T.Vector3();
  const floor=(x,z)=>.04*x+.02*z;
  const seen=new Set();
  const foes=[];
  for(const [kind,style] of Object.entries(styles)){
    if(seen.has(style.site))continue;
    seen.add(style.site);
    const camp=Object.freeze({x:0,z:0,r:12,boss:kind,temp:true});
    foes.push({kind,hp:2,camp});
    updateLordSites(scene,[],foes.slice(-1),hero,false,1,floor);
    assert.equal(scene.children.length,1);
    const site=scene.children[0];
    assert.equal(site.userData.kind,kind);
    assert.ok(site.children.length>=3 && site.children.length<=5);
    let disposed=0;
    for(const mesh of site.children){
      const g=mesh.geometry;
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),kind);
      if(g.index)assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
      g.addEventListener('dispose',()=>disposed++);
    }
    updateLordSites(scene,[],foes.slice(-1),hero,false,2,floor);
    assert.equal(scene.children[0],site);
    updateLordSites(scene,[],[],hero,false,3,floor);
    assert.equal(disposed,site.children.length);
  }
  assert.equal(seen.size,12);
  const duplicate={...foes[0],camp:{...foes[0].camp}};
  updateLordSites(scene,[],[foes[0],duplicate],hero,false,4,floor);
  assert.equal(scene.children.length,1);
  updateLordSites(scene,[],foes,hero,true,4,floor);
  assert.equal(scene.children.length,3);
  clearLordSites();
  assert.equal(scene.children.length,0);
});

test('An animated guard keeps hit colour, shared assets, and the original death path',async t=>{
  withoutGpu(t);
  const {module:{dressLordArt}}=await runnerImport('./src/lord-regalia.ts');
  const root=new T.Group(),src=new T.MeshStandardMaterial(),part=new T.Mesh(new T.BoxGeometry(),src);
  root.add(part);
  for(const name of ['lord-chest','lord-mask','lord-belt']){
    const socket=new T.Group();socket.name=name;root.add(socket);
  }
  let cleaned=false;
  const model={root,dispose(){cleaned=true;}};
  dressLordArt(model,'guardianFuego',0xff5511);
  assert.equal(model.dissolve,undefined);
  assert.notEqual(part.material,src);
  assert.equal(part.material.emissive,src.emissive);
  assert.equal(src.userData.forged,undefined);
  assert.equal(root.getObjectsByProperty('name','lord-relief').length,4);
  model.dispose();
  assert.ok(cleaned);
  assert.equal(part.material,src);
  assert.equal(root.getObjectsByProperty('name','lord-relief').length,0);
});

test('Horde scenery follows the boss wave, reverses smoothly and releases the mist after retreat',async t=>{
  withoutGpu(t);
  const {module:{updateLordSites,clearLordSites}}=await runnerImport('./src/lord-sites.ts');
  const scene=new T.Scene(),hero=new T.Vector3();
  for(const inside of [false,true]){
    const camp={x:0,z:0,r:14,temp:true,boss:inside?'mordrath':'noctiluma',
      ...inside?{dungeonHorde:{},dungeonRoom:'trono'}:{massAttack:{}}};
    const boss={camp,kind:camp.boss,hp:100,g:new T.Group(),scale:2};
    const escort={camp,kind:'golemBrasa',hp:20};
    let time=0;
    const step=(dt,foes)=>updateLordSites(scene,[],foes,hero,inside,time+=dt,(x,z)=>x*.05-z*.03,dt);
    step(.1,[escort]);
    assert.equal(scene.children.length,0);
    step(.6,[boss,escort]);
    const root=scene.children[0],bank=root.getObjectByName('horde-fog');
    const density=bank.material.uniforms.density;
    const presence=root.children.find(o=>o.isPoints).material.uniforms.presence;
    assert.ok(density.value>presence.value&&presence.value>0);
    const first=density.value;
    step(.3,[]);
    assert.ok(density.value>0&&density.value<first);
    step(2.4,[boss]);
    assert.equal(scene.children[0],root);
    assert.equal(density.value,1);
    assert.equal(presence.value,1);
    let disposed=0;
    for(const asset of [bank,bank.geometry,bank.material])asset.addEventListener('dispose',()=>disposed++);
    boss.hp=0;
    step(1.5,[boss,escort]);
    assert.ok(density.value<1&&density.value>presence.value&&presence.value>0);
    assert.equal(disposed,0);
    step(1.55,[]);
    assert.equal(scene.children.length,0);
    assert.equal(disposed,3);
  }
  clearLordSites();
});
