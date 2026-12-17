import { mordrathMotion } from './mordrath-motion';
import * as T from 'three';
import type { EnemyModel } from './types';
import { carveGolem } from './golem-sculpt';
import { golemMaterial } from './golem-material';
import { golemMotion } from './golem-motion';
import { golems, type GolemKind } from './golem-moves';

const cache=new Map<GolemKind,ReturnType<typeof carveGolem>>();
const disc=new T.RingGeometry(.86,1,32).rotateX(-Math.PI/2);
const {damp,clamp}=T.MathUtils;

// The enemy greaves and claws are longer than the companion's boots.
// Find the lowest point of each sole in model space. World transforms
// (terrain height, actor scale and yaw) are applied later by the AI.
function footContact(hips:T.Bone, hip:T.Bone, shin:T.Bone, foot:T.Bone, claws:boolean) {
  const local=new T.Matrix4();
  const reach=claws?.384:.314;
  return ()=>{
    hip.updateMatrix();shin.updateMatrix();foot.updateMatrix();
    local.copy(hips.matrix).multiply(hip.matrix).multiply(shin.matrix).multiply(foot.matrix);
    const a=local.elements;
    const sole=a[13]-.158*a[5]-.125*Math.abs(a[1]);
    return Math.min(sole-.118*a[9],sole+reach*a[9],sole+.046*a[5]+(reach+.08)*a[9]);
  };
}

export function createGolem(kind:GolemKind):EnemyModel {
  const {elite,wraith,aura}=golems[kind];
  const titan=kind==='mordrath';
  let spawn=cache.get(kind);
  if(!spawn){spawn=carveGolem(wraith,elite,titan);cache.set(kind,spawn);}
  const {mat,pulse,time,rage,ash}=golemMaterial(wraith,titan);
  const {mesh,rig}=spawn(mat), {root:hips,waist,chest,neck,mask:head,jaw}=rig;
  if(titan)mesh.boundingSphere!.radius=3.65;
  const arm=(s:number)=>({
    clavicle:rig['clav'+s],upper:rig['arm'+s],fore:rig['elbow'+s],
    wrist:rig['fist'+s],fingers:rig['fingers'+s]
  });
  const leg=(s:number)=>({hip:rig['hip'+s],shin:rig['shin'+s],ankle:rig['foot'+s]});
  const animate=golemMotion({
    hips,waist,chest,neck,head,jaw,armL:arm(1),armR:arm(-1),legL:leg(1),legR:leg(-1)
  },hips.position.y/1.31,hips.position.y);
  const left=footContact(hips,rig.hip1,rig.shin1,rig.foot1,wraith);
  const right=footContact(hips,rig['hip-1'],rig['shin-1'],rig['foot-1'],wraith);
  const root=new T.Group(),ring=new T.Mesh(disc,new T.MeshBasicMaterial({color:aura,opacity:0,transparent:true,depthWrite:false}));
  root.name=kind;
  ring.visible=false;root.add(mesh,ring);

  const giant=titan?mordrathMotion(root,rig):null;
  let attackStyle=0, vault=false, lastYaw=0, turnRate=0;
  let previousPitch=0,previousRoll=0,ground=0;
  return {
    root,ring,
    setFlash(v){mat.emissive.setScalar(v*.8);},
    dispose(){mesh.skeleton.dispose();mat.dispose();ring.material.dispose();},
    dissolve(p){ash.value=p;mesh.castShadow=p<.45;},
    update(dt,o){
      time.value+=dt;
      rage.value=damp(rage.value,(o.phase??1)>1?1:0,4,dt);
      if(giant){
        const {heat,power,air}=giant(dt,o);
        mesh.position.y=air;
        pulse.value=(heat+power*1.46+.59*rage.value)*(o.dazed?.28:1);
        return;
      }
      // Keep the selected motion after the AI clears the warning or queues
      // the next move. The next windup starts only after this impact.
      if(o.state==='windup'){
        vault=o.motion==='vault';
        if(vault || o.move?.shape==='zones' || o.move?.angle===Math.PI)attackStyle=3;
        else if(o.style==='charge'||o.style==='cast')attackStyle=2;
        else attackStyle=wraith?1:0;
      }
      const p=clamp(o.progress??0,0,1);
      const airborne=vault && o.state==='strike';
      // Hold the companion's raised fists through the leap, then drive
      // them into the ground during the last part of the charge.
      const rising=airborne && p<.77;
      const yaw=root.rotation.y-lastYaw;
      if(dt>0)turnRate=damp(turnRate,clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw))/dt,-5,5),10,dt);
      lastYaw=root.rotation.y;
      hips.position.y-=ground;
      chest.rotation.x-=previousPitch;
      chest.rotation.z-=previousRoll;
      const {heat,power}=animate(dt,{
        moving:o.dazed||o.state!=='idle'?0:o.moving,speed:o.speed,turnRate,
        state:rising?'windup':o.state,attackStyle,
        attackProg:airborne?(rising?1:(p-.77)/.23):p
      });
      hips.updateMatrix();
      const lowest=Math.min(left(),right());
      const jump=attackStyle===3 && o.state==='windup';
      // Preserve the upward part of the leap and the idle breathing cycle.
      const target=jump || airborne ? 0 : Math.max(0,-lowest);
      ground=Math.max(target,damp(ground,target,24,dt));
      hips.position.y+=ground;
      mesh.position.y=airborne?1.47*4*p*(1-p):0;
      previousPitch=damp(previousPitch,(o.dazed?.46:0)-.19*(o.hit?.weight??0),16,dt);
      previousRoll=damp(previousRoll,(o.hit?.x??0)*(o.hit?.weight??0)*.15,17,dt);
      chest.rotation.x+=previousPitch;
      chest.rotation.z+=previousRoll;
      pulse.value=(heat+power*1.46+.59*rage.value)*(o.dazed?.28:1);
    }
  };
}
