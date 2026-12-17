import * as T from 'three';
import { Carving } from './realm-craft';
import { isLegion } from './legion';
import { createLegion } from './legion-model';
import { createEclipseFoe } from './eclipse-model';
import { lookOf,type RealmKind } from './realms';
import type { EnemyModel } from './types';

const cache=new Map<RealmKind,T.BufferGeometry[]>();
const bronze=new T.MeshStandardMaterial({vertexColors:true,metalness:.66,roughness:.32,side:T.DoubleSide});
function regalia(k:RealmKind){
  const {i,realm:r,slot}=lookOf(k),boss=!slot;
  const frame=new Carving(),fire=new Carving(),gold=r.cold?0xb1c6d5:0xd6a257;
  const l=r.aura;
  for(const s of [-1,1]){
    const z=-.11;
    frame.sweep(gold,[[s*.08,.08,z],[s*.29,.27,z-.09],[s*.41,.25,z],[s*.29,.075,.135]],.045,.018);
    fire.jewel(l,[s*.32,.22,.078],[.032,.084,.028],-s*.31);
    for(let j=0;j<(boss?7:4);j++){
      const t=j/6,x=.24+t*.45,h=.31+t*.18;
      if(i===0||i===6){
        const a=s*(.19+.61*t);
        frame.jewel(i?0x332c42:0x94bbd1,[s*x,h,-.16-t*.31],[.092,.27+t*.33,.095],-a,.32*j);
        fire.jewel(l,[s*x,h+.06,-.069-t*.31],[.019,.208+t*.24,.013],-a);
      }else if(i===2||i===5){
        const y=.19+Math.sin(t*2)*.38;
        frame.sweep(gold,[[s*.13,.18,z],[s*x,y,z-.17],[s*(x+.09),y+.28,z-.07]],.034,.004,7);
        fire.jewel(l,[s*(x+.05),y+.18,z-.14],[.046,.104,.018],s*.48);
        if(i===5)frame.sweep(0x57ae81,[[s*x,y,z],[s*(x+.22),y-.44,z-.24],[s*(x+.05),y-1,z-.62]],.027,.002);
      }else if(i===3||i===4){
        const end=.47+.45*Math.sin(2.86*t);
        frame.sweep(gold,[[s*.21,.26,z],[s*x,h,z-.27],[s*end,h+.29-.42*t,z-.45]],.059,.003,8);
        if(i===3)fire.jewel(l,[s*(.36+.22*t),h-.03,z-.25],[.048,.29,.025],-s*.9);
        else for(let u=0;u<6;u++)(u===5?fire:frame).ring(u===5?l:gold,[s*end,h+.28-.42*t-.067*u,z-.45],.043,.011,!!(u%2));
      }
    }
    if(i===2&&boss)frame.sweep(gold,[[s*.14,.22,z],[s*.64,.72,-.32],[s*.88,1.1,-.17],[s*.72,1.51,.017]],.08,.002,15);
  }
  if(i===1||i===7){
    const arc=i===7?Math.PI*1.41:2*Math.PI;
    frame.ring(gold,[0,.56,-.39],.74,.028,false,arc,i===7?2.58:0);
    fire.ring(l,[0,.56,-.39],.79,.009,false,arc,i===7?2.58:0);
    for(let j=0;j<24;j++){
      const a=j/24*arc+(i===7?2.58:0);
      (j%3?frame:fire).jewel(j%3?gold:l,[.81*Math.cos(a),.56+.81*Math.sin(a),-.39],[.038,j%3?.099:.228,.039],a-Math.PI/2);
    }
  }
  return [frame.finish(),fire.finish()];
}

export function regionalModel(k:RealmKind):EnemyModel{
  const {body,slot,realm}=lookOf(k);
  const model=isLegion(body)?createLegion(body,realm):createEclipseFoe(body,realm);
  model.root.name=k;
  const sk=(model.root.children[0] as T.SkinnedMesh).skeleton;
  const owner=sk.getBoneByName('chest')??sk.getBoneByName('hips')??sk.bones[0];
  let geo=cache.get(k);if(!geo){geo=regalia(k);cache.set(k,geo);}
  const glow=new T.MeshBasicMaterial({vertexColors:true}),trim=new T.Group();
  trim.add(new T.Mesh(geo[0],bronze),new T.Mesh(geo[1],glow));
  owner.add(trim);
  trim.scale.setScalar(slot?.58:1);
  const update=model.update,dispose=model.dispose,dissolve=model.dissolve;
  let t=0;
  model.update=(dt,o)=>{
    update(dt,o);t+=dt;
    const f=o.state==='windup'?o.progress??0:0;
    glow.color.setScalar(1.35+f*4+.3*Math.sin(t*3)+.4*(o.phase??1));
    trim.rotation.y=Math.sin(t*2)*.038;
    trim.rotation.x=-.12*f;
  };
  model.dispose=()=>{dispose?.();glow.dispose();};
  model.dissolve=p=>{dissolve?.(p);trim.visible=p<.39;};
  return model;
}
