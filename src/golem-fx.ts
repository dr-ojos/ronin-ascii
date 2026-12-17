import * as T from 'three';
import type { Enemy } from './types';
import type { EnemyAttack } from './enemy-moves';
import { golems, type GolemKind } from './golem-moves';
import { markCombatFx } from './materials';
import { spray } from './particles';
import { surfaceY } from './structures';
import { addVfxProp } from './vfx-art';

const point=new T.Vector3(), temp=new T.Object3D();
const fragment=new T.DodecahedronGeometry(1,0);
const tracks=new WeakMap<Enemy,number>();

// Use distance, not frame count. Keep surface dust close to the ground,
// and pull sparks off the animated wrist during a wind-up.
export function golemTrail(en:Enemy,kind:GolemKind,dt:number,speed:number) {
  const {elite}=golems[kind],at=en.g.position;
  const wraith=golems[kind].wraith || (kind==='mordrath' && en.attack?.move.color===golems.ossyra.aura);
  const aura=kind==='mordrath' && wraith?golems.ossyra.aura:golems[kind].aura;
  if(kind==='mordrath'){
    for(const side of [-1,1]){
      const foot=en.g.getObjectByName('foot'+side);
      if(!foot?.userData.contact)continue;
      foot.userData.contact=0;
      foot.getWorldPosition(point);
      point.y=surfaceY(point.x,point.z)+.06;
      spray('smoke',point,0x907162,9,2.24,.38,{gravity:-.41,lift:.26,grow:2.14,life:.61});
      spray('ember',point,0xff6723,5,1.93,.097,{life:.45,lift:1.4,gravity:6});
    }
    if(en.state!=='windup')return;
  }
  const old=tracks.get(en)??0;
  const step=old+dt*(en.state==='windup'?19:wraith?6+speed:speed*(elite?.76:1.12));
  tracks.set(en,step);
  if(Math.floor(step)===Math.floor(old))return;
  const side=Math.floor(step)%2?1:-1;
  if(en.state==='windup'){
    const hand=en.g.getObjectByName('fist'+side);
    if(kind==='mordrath'){
      const node=en.g.getObjectByName(side===1?'heart':'captive-1');
      if(node){
        node.getWorldPosition(point);
        spray('glow',point,0x48ffdb,2,1.34,.17,{life:.55,jitter:.16,gravity:-2.4,color2:0xe5fffa});
      }
    }
    if(!hand)return;
    hand.getWorldPosition(point);
    spray('glow',point,aura,2,1.4,.17,{life:.27,lift:.52,gravity:-1.1,color2:0xffffe1});
    spray(wraith?'vapor':'ember',point,aura,3,1,.093,{life:.41,gravity:-2.6,jitter:.21});
  }else{
    point.set(at.x+side*Math.cos(en.g.rotation.y)*.41*en.scale,0,at.z-side*Math.sin(en.g.rotation.y)*.41*en.scale);
    point.y=surfaceY(point.x,point.z)+.12;
    spray(wraith?'vapor':'smoke',point,wraith?0x5fc5b6:0x84624e,wraith?1:4,1.23,.33,{gravity:-.64,grow:1.5,life:.59});
    spray(wraith?'glow':'ember',point,aura,wraith?1:3,1.85,.069,{life:.51,lift:1,gravity:wraith?-2:6});
  }
}

// One batch per impact. The shards follow the actual sector or annulus,
// leaving the inner refuge clear for the entire duration of Ossyra's blast.
export function golemImpact(kind:GolemKind,attack:EnemyAttack) {
  const {move,origin,yaw}=attack;
  if(kind==='mordrath' && move.shape==='zones' && move.layout==='rift')raiseFangs(attack);
  if(move.shape!=='arc')return;
  const {elite}=golems[kind],inner=move.innerRadius??0;
  const wraith=golems[kind].wraith || (kind==='mordrath' && move.color===golems.ossyra.aura);
  const aura=kind==='mordrath'?move.color:golems[kind].aura;
  const n=inner?46:elite?27:11;
  const mat=new T.MeshStandardMaterial({color:wraith?0x638886:0x492e27,emissive:aura,emissiveIntensity:.28,flatShading:true});
  const field=markCombatFx(new T.InstancedMesh(fragment,mat,n));
  field.frustumCulled=false;
  field.count=0;
  const bits=Array.from({length:n},(_,i)=>{
    const a=yaw+move.angle*(2*(i+.5)/n-1),r=inner+.28+(move.radius-inner-.68)*Math.random();
    const x=origin.x+Math.sin(a)*r,z=origin.z+Math.cos(a)*r;
    const at=new T.Vector3(x,surfaceY(x,z)+.075,z);
    if(i%3===0)spray(wraith?'streak':'ember',at,aura,4,3.6,.15,{life:.42,lift:1.7,color2:wraith?0xc7fff8:0xffcb66});
    return {at,a,r,v:Math.random(),size:(.059+Math.random()*.108)*(elite?1:.72)};
  });
  addVfxProp(field,[mat],wraith?1.25:.91,p=>{
    const t=p.t/p.life;
    mat.emissiveIntensity=.34*(1-t);
    for(const [i,b] of bits.entries()){
      const f=T.MathUtils.clamp((t-.166*b.r/move.radius)/.83,0,1);
      const rise=wraith?Math.sin(Math.PI*f)*(1.3+b.v):4*f*(1-f)*(.38+.94*b.v);
      const slide=wraith?.47*f:.49*f*b.v;
      temp.position.copy(b.at);
      temp.position.x+=slide*Math.sin(b.a+(wraith?1.57:0));
      temp.position.z+=slide*Math.cos(b.a+(wraith?1.57:0));
      temp.position.y+=rise;
      const scale=b.size*T.MathUtils.smoothstep(f,0,.085)*(1-T.MathUtils.smoothstep(f,.63,1));
      temp.scale.set(scale,scale*(wraith?2.56:1.31),scale*.74);
      temp.rotation.set(b.v+f*4,b.a+f*2,wraith?.19:b.a);
      temp.updateMatrix();field.setMatrixAt(i,temp.matrix);
    }
    field.count=n;
    field.instanceMatrix.needsUpdate=true;
  });
}

// Curved volcanic teeth rise in two banks. Keep the tips inside the six
// marked pools. One instanced draw serves all 24 teeth.
const fang=new T.CylinderGeometry(.012,1,1,10,8).translate(0,.5,0);
const surface=fang.attributes.position, tint=[];
for(let i=0;i<surface.count;i++){
  const x=surface.getX(i),y=surface.getY(i),z=surface.getZ(i);
  const chip=1+.11*Math.sin(9*x+7*z+4*y);
  surface.setXYZ(i,x*chip+y*y*1.28,y,z*chip);
  const heat=Math.pow(1-y,5)+Math.pow(y,7)+.2*Math.max(0,Math.sin(8*x+4*z+y))**7;
  tint.push(.086+heat*2,.032+heat*.34,.029+heat*.018);
}
fang.setAttribute('color',new T.Float32BufferAttribute(tint,3));
fang.computeVertexNormals();

function raiseFangs({zones,yaw}:EnemyAttack){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.32});
  const teeth=markCombatFx(new T.InstancedMesh(fang,mat,zones.length*4));
  teeth.frustumCulled=false;
  teeth.count=0;
  const bank=zones.flatMap(({x,z},i)=>{
    const y=surfaceY(x,z);
    point.set(x,y+.1,z);
    spray('ember',point,0xff7218,17,3.7,.11,{lift:3,gravity:6,life:.68,color2:0xffff97});
    return Array.from({length:4},(_,j)=>{
      const a=yaw+j*1.57+i*.7;
      return {x:x+.46*Math.sin(a),y,z:z+.46*Math.cos(a),height:j?1.3+.6*Math.random():2.95,side:i<3?1:-1,delay:(i%3)*.04+j*.02};
    });
  });
  addVfxProp(teeth,[mat],1.57,p=>{
    bank.forEach((b,i)=>{
      const t=p.t-b.delay;
      const rise=T.MathUtils.smoothstep(t,0,.18)*(1-T.MathUtils.smoothstep(t,.54,1.4));
      temp.position.set(b.x,b.y-.19,b.z);
      temp.rotation.set(0,b.side<0?yaw+Math.PI:yaw,0);
      temp.scale.set(.38*rise,b.height*rise,.39*rise);
      temp.updateMatrix();teeth.setMatrixAt(i,temp.matrix);
    });
    teeth.count=bank.length;
    teeth.instanceMatrix.needsUpdate=true;
  });
}
