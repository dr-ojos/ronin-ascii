import * as T from 'three';
import { armourMaterial } from './eclipse-material';
import { legion,type LegionKind } from './legion';
import { edgeTrails } from './legion-trails';
import { sculptLegion } from './legion-sculpt';
import type { EnemyModel } from './types';

const cache=new Map<LegionKind,ReturnType<typeof sculptLegion>>();
const disc=new T.RingGeometry(.86,1,32).rotateX(-Math.PI/2);
const {sin,cos,max,PI,atan2,hypot}=Math;
const {damp,clamp}=T.MathUtils;
const sides=[-1,1];

// Solve thigh and shin from an actor-space foot target, preserving the
// staggered guard while the body crouches in anticipation of a strike.
function legMotion(rig:Record<string,T.Bone>,s:number,heavy:boolean){
  const leg=rig['thigh'+s],knee=rig['knee'+s],foot=rig['paw'+s];
  const a=knee.position.length(),b=foot.position.length();
  const angle=(v:T.Vector3)=>atan2(-v.z,-v.y);
  const aa=angle(knee.position),ab=angle(foot.position);
  return (drop:number,gait:number,run:number)=>{
    const lift=max(0,s*sin(gait))*run;
    const z=-.023+s*((heavy?.221:.16)*(1-run)+run*.39*cos(gait));
    const y=-.944+drop+.173*lift, d=clamp(hypot(y,z),.05,a+b-.001),dir=atan2(-z,-y);
    const upper=dir-Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
    const lower=dir+Math.acos(clamp((b*b+d*d-a*a)/(2*b*d),-1,1));
    leg.rotation.set(upper-aa,0,s*(heavy?.136:.078)*(1-.64*run));
    knee.rotation.x=lower-ab-leg.rotation.x;
    foot.rotation.set(ab-lower+.29*lift,s*.17,-leg.rotation.z);
  };
}

export function createLegion(k:LegionKind,palette:Parameters<typeof armourMaterial>[0]=legion[k]):EnemyModel {
  let sculpt=cache.get(k);
  if(!sculpt){sculpt=sculptLegion(k);cache.set(k,sculpt);}
  const {mat,heat,ash}=armourMaterial(palette);
  const {mesh,rig}=sculpt.spawn(mat),root=new T.Group();
  const ring=new T.Mesh(disc,new T.MeshBasicMaterial({color:palette.aura,opacity:0,transparent:true,depthWrite:false}));
  mesh.boundingSphere!.radius=3.92;
  root.name=k;ring.visible=false;root.add(mesh,ring);
  const trails=edgeTrails(mesh.skeleton,sculpt.edges,palette.aura,k==='naevira'||k==='lamiaLuto');
  root.add(trails.mesh);
  const butcher=k==='kharven',queen=k==='naevira',harpy=k==='arpiaHumo',lamia=k==='lamiaLuto';
  const reaper=k==='segadorAscua',lance=k==='lanceroFosa',serpent=lamia||queen;
  const {hips,chest,head,jaw}=rig,baseY=hips.position.y;
  const grip=new T.Quaternion(),aim=new T.Euler();
  const feet=serpent||harpy?[]:sides.map(s=>legMotion(rig,s,butcher));
  const coils=serpent?Array.from({length:11},(_,i)=>rig['coil'+i]):[];
  const skirt=Object.values(rig).filter(b=>b.name.startsWith('skirt'));
  let time=Math.random()*6,gait=time,wind=0,hit=0,run=0,rage=0,air=0,pitch=0;
  let leap=false,dash=false,cast=false,spin=false;
  return {
    root,ring,
    setFlash(v){mat.emissive.setScalar(.76*v);},
    dissolve(p){ash.value=p;mesh.castShadow=p<.43;},
    dispose(){trails.dispose();mesh.skeleton.dispose();mat.dispose();ring.material.dispose();},
    update(dt,o){
      time+=dt;
      gait+=dt*(reaper?9.61:7.98)*clamp(o.speed/4,.75,1.57);
      const p=clamp(o.progress??0,0,1),ready=o.state==='windup',strike=o.state==='strike';
      if(ready){
        leap=o.motion==='vault';dash=o.style==='charge';cast=o.style==='cast';
        spin=(o.move?.angle??0)>3.08;
      }
      wind=damp(wind,ready?Math.sqrt(p):0,21,dt);
      hit=damp(hit,strike?(dash?sin(p*PI):1-.52*p):0,strike?41:12,dt);
      run=damp(run,o.dazed||ready?0:strike?(dash&&!leap?1:0):o.moving,12,dt);
      rage=damp(rage,(o.phase??1)-1,4,dt);
      air=damp(air,strike&&leap?sin(PI*p):0,38,dt);
      const breath=sin(time*2.73),beat=sin(time*7.86),daze=Number(!!o.dazed);
      heat.value=(.97+.133*breath+1.51*wind+2.14*hit+.42*rage)*(1-.7*daze);
      const drop=(butcher?.093:reaper?.145:.051)+.128*wind+.047*hit-.016*breath+.027*run*cos(2*gait);
      for(const step of feet)step(drop,gait,run);
      const hover=harpy?.281+.082*beat+.184*wind-.223*hit:.119+.059*breath+.106*wind;
      hips.position.y=baseY+(feet.length?-drop:hover)+air*(harpy?.537:1.026);
      hips.rotation.z=.022*breath+run*.029*sin(gait)+(o.hit?.x??0)*(o.hit?.weight??0)*.29;
      hips.rotation.x=harpy?.234+.214*run-.18*wind+.26*hit:0;
      const turn=(lance?-.514:butcher?-.291:reaper?.284:.112)*(1-.72*run);
      pitch=damp(pitch,(reaper?.58:butcher?.186:serpent?-.05:.052)+.12*run+
        (dash&&!leap?.31:-.24)*wind+.382*hit+.38*daze-.19*(o.hit?.weight??0),19,dt);
      chest.rotation.set(pitch,turn+.11*run*cos(gait)+(lance?.19*wind-.163*hit:cast||dash?0:(spin?.97:.58)*(wind-hit)),.041*breath);
      head.rotation.set(-pitch*.59+.078*breath+(dash?.182:-.14)*wind+.186*daze,
        clamp(o.look??0,-.66,.66)*.61-turn*.83+.079*sin(time*1.38),.052*sin(time*1.81));
      if(jaw)jaw.rotation.x=.052+.043*breath+.37*wind+.224*hit;
      for(let i=0;i<coils.length;i++){
        const phase=time*2.64-.45*i;
        coils[i].rotation.set(.093+.091*sin(phase)+.085*run+.042*hit,.152*cos(phase),.271*cos(phase-.34)+.074*wind);
      }
      for(let i=0;i<skirt.length;i++){
        skirt[i].rotation.x=.209*run+.105*sin(time*3.18+i)+.243*hit;
        skirt[i].rotation.z=.081*cos(time*2.87-i*1.61);
      }
      for(const s of sides){
        if(queen){
          for(let i=0;i<3;i++){
            const w=rig['spire'+i+s];
            w.rotation.z=s*((1-i)*(.094*rage-.168)+.122*sin(time*2.11-.76*i)+.195*wind-.29*hit);
            w.rotation.y=s*(.303+.134*cos(time*2.4+i)-.145*rage+.34*run-.29*wind+.391*hit);
          }
        }
        if(harpy){
          rig['wing'+s].rotation.set(.14*cos(time*7.86),s*(.336+.68*beat+.425*wind-.55*hit),
            s*(.161*cos(time*7.86)+.189*wind-.257*hit));
          rig['thigh'+s].rotation.set(.154+s*.273+.174*beat-1.185*hit,0,s*.177);
          rig['knee'+s].rotation.x=.741-.6*hit;
          rig['paw'+s].rotation.x=.274-.39*hit;
        }
        if(serpent)rig['focus'+s].rotation.z=s*time*(1.88+.41*rage);
        const upper=rig['upper'+s],fore=rig['elbow'+s],wrist=rig['wrist'+s];
        const side=s>0;
        const open=serpent?.841:harpy?.689:reaper?.415:butcher?.684:.18;
        const raise=cast?1.34:dash&&!leap?-.38:side?.566:1.712;
        upper.rotation.set(-.119-.29*s*run*cos(gait)+s*.206-raise*wind-.84*hit,
          -.134*s,s*(open+.076*breath+.364*wind-.221*hit));
        fore.rotation.x=(serpent?-.714:reaper?-.198:side?-.643:-.269)-.211*wind+.141*sin(time*2.49+s);
        wrist.rotation.set(.225+.13*breath,.27*s,s*.12);
        if(lance&&side){
          upper.rotation.set(-.106+.48*wind-1.284*hit,-.082,.18+.164*wind);
          fore.rotation.x=-.614-.487*wind+.456*hit;
          // Keep the shaft on the weapon side as the chest twists. Aim
          // along local +Z through the thrust, then ease back to guard.
          const extension=Math.min(1,wind+1.48*hit);
          const tilt=.54+.952*extension+.181*hit;
          grip.setFromEuler(aim.set(tilt,.03,-.19+.21*extension));
          wrist.quaternion.copy(hips.quaternion).multiply(chest.quaternion)
            .multiply(upper.quaternion).multiply(fore.quaternion).invert().multiply(grip);
        }else if(lance){
          upper.rotation.set(-.22-.67*wind+.59*hit,0,-.32-.17*wind);
          fore.rotation.x=-.36-.06*wind;
        }else if(butcher){
          fore.rotation.x=-.437+s*.179-.374*wind;
          wrist.rotation.set(.956+.115*s+.325*wind+.861*hit,.246*s,-s*(1.11+.081*breath));
        }else if(reaper){
          upper.rotation.x-=.452;
          upper.rotation.y=s*(.169+.57*wind-.86*hit);
        }
        if(butcher||lamia){
          rig['upperlow'+s].rotation.set(-.175-.235*s+.115*breath-.441*wind-.727*hit,0,s*(.345+.078*breath));
          rig['elbowlow'+s].rotation.x=-.574+.213*s-.286*hit;
          rig['wristlow'+s].rotation.y=-.236*s;
        }
      }
      trails.step(dt,ready?p*p:0,strike,!!o.dazed);
    }
  };
}
