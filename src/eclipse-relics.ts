import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { northAssets } from './eclipse-materials';
import { GATE_Z, northRoad, sideRoad, trackDistance } from './eclipse-valley';
import { seeded } from './map';
import { CLS, tagMat } from './materials';
import { groundY } from './terrain';
import { addLight } from './lights';

const loader = new GLTFLoader();
const undergrowth: {mesh:T.InstancedMesh; x:number; z:number}[]=[];
async function pieces(id:string) {
  const out:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  try {
    const {scene}=await loader.loadAsync(northAssets+id+'.gltf');
    scene.traverse(obj=>{
      if (!(obj instanceof T.Mesh)) return;
      const m=obj.material as T.MeshStandardMaterial;
      m.aoMap=m.roughnessMap;
      m.aoMapIntensity=.86;
      m.envMapIntensity=.43;
      m.transparent=false;
      m.depthWrite=true;
      if(m.map) m.map.anisotropy=4;
      tagMat(m,id==='grass_medium_02'?CLS.grassBlade:CLS.ground);
      out.push(obj);
    });
  } catch { console.warn('Paso del Eclipse · modelo no disponible',id); }
  return out;
}

export interface Plinth {x:number; y:number; z:number; size:number; yaw:number}
export async function sentinels(group:T.Group,sites:Plinth[],cutaway:(m:T.MeshStandardMaterial)=>void) {
  const [figure]=await pieces('gothic_statue');
  if(!figure) return;
  const {geometry,material}=figure;
  geometry.computeBoundingBox();
  const box=geometry.boundingBox!,center=box.getCenter(new T.Vector3());
  geometry.translate(-center.x,-box.min.y,-center.z);
  material.color.setHex(0xc2b8ae);
  material.normalScale.setScalar(1.2);
  cutaway(material);
  for(const {x,y,z,size,yaw} of sites) {
    const statue=new T.Mesh(geometry,material);
    statue.position.set(x,y,z);
    statue.rotation.y=yaw;
    statue.scale.setScalar(size/(box.max.y-box.min.y));
    statue.castShadow=statue.receiveShadow=true;
    group.add(statue);
    addLight({x:x+Math.sin(yaw)*2.16,y:y+1.12,z:z+Math.cos(yaw)*2.16,
      color:x < -30?0x75b8b8:0xff8841,intensity:18,distance:6,decay:1.27,flicker:.61});
  }
}

// Separate seeds and spatial batches keep distribution independent of download order.
// Grass and fallen branches never block footing, even if their files fail to arrive.
export async function scatterVerge(group:T.Group,grass:boolean) {
  const parts=await pieces(grass?'grass_medium_02':'dry_branches_medium_01');
  if(!parts.length) return;
  const random=seeded(grass?4099:925);
  const temp=new T.Object3D();
  const buckets=new Map<string,{index:number;x:number;z:number;poses:T.Matrix4[]}>();
  const count=grass?1020:121;
  for(let i=0;i<count;i++) {
    const side=random()<.5?-1:1;
    const fork=random()<.41, t=random()*246-132, x=fork?random()*184-92:northRoad(t);
    const spread=side*(3.1+random()**1.45*7.4);
    const cx=fork?x:x+spread,cz=GATE_Z-(fork?sideRoad(x)+spread*.83:t);
    const patch=grass?2+Math.floor(random()*5):1;
    for(let j=0;j<patch;j++) {
      const px=cx+random()*1.8-.9,pz=cz+random()*1.9-.95;
      const d=trackDistance(px,GATE_Z-pz);
      if(d<2.73 || (d>4 && Math.abs(groundY(px+1,pz)-groundY(px,pz))>.68)) continue;
      const index=grass?(random()<.77?0:2):i%parts.length;
      const sx=Math.floor(px/14),sz=Math.floor(pz/14),key=[sx,sz,index].join('/');
      let bucket=buckets.get(key);
      if(!bucket) {
        bucket={x:sx*14+7,z:sz*14+7,index,poses:[]}; buckets.set(key,bucket);
      }
      temp.position.set(px,groundY(px,pz)-.15*T.MathUtils.smoothstep(d,3,6)-(grass?.036:0),pz);
      const k=grass?1.73+random()*3.2:.89+random()*1.22;
      temp.rotation.set(0,random()*Math.PI*2,0);
      temp.scale.set(k*1.23,k,k*1.23);
      temp.updateMatrix();
      bucket.poses.push(temp.matrix.clone());
    }
  }
  const mat=parts[0].material;
  mat.color.setHex(grass?0xe39963:0x9d826f);
  if(grass) {
    const compile=mat.onBeforeCompile;
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float straw=dot(diffuseColor.rgb,vec3(.42,.48,.1));
        diffuseColor.rgb=straw*vec3(2.98,1.94,.85);
      `);
    };
  }
  for(const {x,z,index,poses} of buckets.values()) {
    const mesh=new T.InstancedMesh(parts[index].geometry,mat,poses.length);
    poses.forEach((pose,i)=>mesh.setMatrixAt(i,pose));
    mesh.receiveShadow=true; mesh.visible=false;
    undergrowth.push({mesh,x,z}); group.add(mesh);
  }
}

export function nearVerge(x:number,z:number) {
  for(const cell of undergrowth) cell.mesh.visible=(x-cell.x)**2+(z-cell.z)**2<34**2;
}
