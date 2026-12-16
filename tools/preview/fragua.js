// Studio render of the very meshes held by the avatar. Use the same framing for the inventory.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FAMILIES, CORES, designId } from '../../src/dawn-catalogue';
import { dawnModel, disposeDawn } from '../../src/dawn-art';
const stage=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.01,20);
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
renderer.setSize(640,640);
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.22;
const pmrem=new T.PMREMGenerator(renderer);
stage.environment=pmrem.fromScene(new RoomEnvironment(),.035).texture;
pmrem.dispose();
camera.position.z=4;
function key(color,intensity,x,y,z) {
  const l=new T.DirectionalLight(color,intensity);
  l.position.set(x,y,z); stage.add(l);
}
key(0xffe4bd,2.1,2,5,3); key(0xa7cfff,2.4,-4,1,1); key(0xffd4a1,2.9,3,-4,-3);
function photo(family,core,rune=0) {
  const item=dawnModel({family,core,rune}), group=new T.Group();
  // The game's ASCII pass encodes material IDs in alpha. Thumbnails need opaque surfaces.
  for(const child of item.children) child.material.onBeforeCompile=()=>{};
  item.rotation.order='ZYX';
  item.rotation.y=Math.PI/2;
  item.rotateX(.28);
  item.rotateY(.13);
  item.rotation.z=Math.PI+(family.id==='guadana'?1.02:.8);
  group.add(item);
  if(family.form==='dual') {
    const twin=item.clone();
    twin.position.set(.115,-.115,0);
    item.position.set(-.115,.115,0);
    group.add(twin);
  }
  const box=new T.Box3().setFromObject(group,true), size=box.getSize(new T.Vector3());
  group.position.copy(box.getCenter(new T.Vector3())).negate();
  const extent=Math.max(size.x,size.y)*.555;
  Object.assign(camera,{left:-extent,right:extent,top:extent,bottom:-extent});
  camera.updateProjectionMatrix();
  stage.add(group);renderer.render(stage,camera);stage.remove(group);
  disposeDawn(item);
  return renderer.domElement.toDataURL('image/webp',.95);
}
const grid=document.querySelector('section'),nav=document.querySelector('nav');
function show(k) {
  grid.replaceChildren();
  [...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===k));
  FAMILIES.forEach((f,i)=>{
    const c=CORES[k]??CORES[[0,2,3,1,0,4,1,3,4,2,4,0,3,2,4,1,0,1,0,3,2,4,1,3][i]];
    const card=document.createElement('figure');
    card.innerHTML='<img alt="'+f.label+'"><figcaption><small>'+f.label+' · '+c.name+'</small>'+f.title+'</figcaption>';
    card.querySelector('img').src=photo(f,c);
    grid.append(card);
  });
}
[...CORES.map(c=>c.name),'Selección'].forEach((name,i)=>{
  const b=document.createElement('button'); b.textContent=name; b.onclick=()=>show(i);nav.append(b);
});
window.dawnPhoto=(i,k)=>({id:designId(FAMILIES[i],CORES[k]),url:photo(FAMILIES[i],CORES[k])});
show(CORES.length);
