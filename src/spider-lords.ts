import { bossContact } from './boss-motion';
import * as T from 'three';
import { chitin } from './chitin';
import { spiderSculpt } from './spider-sculpt';
import type { EnemyModel } from './types';

const models=new Map<number,ReturnType<typeof spiderSculpt>>();
const {sin,cos,PI}=Math;
const smooth=T.MathUtils.smoothstep;

// Solve each leg against a toe target in model space. The original knee
// defines its bend plane, so breathing and rearing don't drag planted feet.
function walker(rig:Record<string,T.Bone>) {
  const legs=Array.from({length:8},(_,i)=>{
    const side=i<4?-1:1, pair=i%4, id=side+':'+pair;
    const hip=rig['hip'+id], knee=rig['knee'+id], heel=rig['heel'+id];
    const lower=heel.position.clone().add(rig['toe'+id].position);
    const rest=hip.position.clone().add(knee.position).add(lower).add(rig.heart.position);
    return {side,pair,hip,knee,rest,upper:knee.position.clone().normalize(),
      a:knee.position.length(),b:lower.length(),lower:lower.normalize()};
  });
  const dest=new T.Vector3(),axis=new T.Vector3(),joint=new T.Vector3(),inv=new T.Quaternion(),undo=new T.Quaternion();
  return (stride:number,step:number,lift:number,snap:number,air:number)=>{
    const body=rig.heart;
    inv.copy(body.quaternion).invert();
    for(const {side,pair,hip,knee,rest,upper,lower,a,b} of legs) {
      const t=stride+PI*(pair+(side<0?1:0))+.19*pair;
      const front=pair===0?1:pair===1?.42:0;
      dest.copy(rest);
      dest.x+=side*(front*(.31*lift-.28*snap)-.31*air);
      dest.y+=.233*Math.max(0,sin(t))*step+front*lift+air*(pair<2?1.56:1.28);
      dest.z+=-.36*cos(t)*step+front*(.27*snap-.19*lift)+.21*air;
      dest.sub(body.position).applyQuaternion(inv).sub(hip.position);
      const d=T.MathUtils.clamp(dest.length(),Math.abs(a-b)+.001,a+b-.001);
      const x=(d*d+a*a-b*b)/(2*d);
      axis.copy(dest).normalize();
      joint.copy(upper).addScaledVector(axis,-upper.dot(axis)).normalize()
        .multiplyScalar(Math.sqrt(Math.max(0,a*a-x*x))).addScaledVector(axis,x);
      hip.quaternion.setFromUnitVectors(upper,joint.normalize());
      dest.addScaledVector(joint,-a).normalize();
      knee.quaternion.setFromUnitVectors(lower,dest).premultiply(undo.copy(hip.quaternion).invert());
    }
  };
}

export function createSpider(weaver:boolean,map:T.Texture,back:T.Texture,color:number,young=false):EnemyModel {
  const key=Number(weaver)+2*Number(young);
  let spawn=models.get(key);
  if(!spawn){spawn=spiderSculpt(weaver,young);models.set(key,spawn);}
  const {model,rig,pulse}=chitin(spawn,weaver,map,back,color,young?.52:1);
  model.root.name=weaver?'nayra':'morveth';
  const {heart,head,abdomen}=rig, walk=walker(rig);
  for(const s of [-1,1]){
    const socket=new T.Object3D();
    socket.name=s<0?'silk-fang':'silk-fang-right';
    socket.position.set(-s*.148,-.443,.283);
    rig['jaw'+s].add(socket);
  }
  let time=0,stride=0,load=0,daze=0,cast=false,charge=false,leap=false;
  return {
    ...model,
    update(dt,o) {
      time+=dt;
      const wind=o.state==='windup',strike=o.state==='strike',p=T.MathUtils.clamp(o.progress??0,0,1);
      if(wind){
        cast=o.style==='cast'; charge=o.style==='charge'; leap=o.motion==='vault'||(charge&&!weaver);
      }
      const bite=!cast&&!charge;
      const snap=bite?(wind?smooth(p,.8,1):strike?1-smooth(p,.12,1):0):0;
      load+=((wind?smooth(p,0,.81):0)-load)*(1-Math.exp(-dt*(wind?15:26)));
      daze+=((o.dazed?1:0)-daze)*(1-Math.exp(-dt*16));
      const spit=!young&&cast?bossContact(o.state,p):0;
      const brace=load*(1-snap-spit), hit=strike?sin(PI*p):0, phase=(o.phase??1)-1;
      const air=leap?hit:0, rear=brace*(cast?.63:charge?0:1);
      const breath=sin(time*3.5), step=o.moving*(1-daze)*(1-air), recoil=o.hit?.weight??0;
      stride+=dt*Math.min(24,3.8+o.speed*(young?4.13:2.29));
      heart.position.set(.048*sin(stride)*step,
        .68+.021*breath+.029*step*cos(2*stride)+.13*rear-.18*daze-.17*(charge?brace:0)+1.36*air,
        .34*snap-.14*brace-.105*recoil);
      heart.rotation.set(-.34*rear+.146*snap+.15*recoil-.22*air*cos(PI*p),
        .047*step*sin(stride),.048*step*cos(stride)+.11*recoil*(o.hit?.x??0));
      abdomen.rotation.set(.064*breath+.23*rear+.14*snap+.19*air,.073*step*sin(stride-.6),.045*breath);
      abdomen.scale.setScalar(1+.022*breath+.064*brace);
      head.rotation.set(.076*breath-.137*brace+.09*snap,.32*(o.look??0),.051*sin(time*2));
      const sway=young?0:sin(time*1.87)*(1-step)*(1-brace)*(1-daze)*(1-air);
      if(!young){
        const crown=o.ascension;
        if(crown && !o.dazed){
          const rear=crown.rise+.1*crown.rage*(1-snap)*(1-step);
          heart.rotation.x-=.18*rear;
          abdomen.rotation.x+=rear*.31;
          head.rotation.x-=.146*rear;
          head.rotation.y+=.084*crown.rage*sin(time*2.23)*(1-brace)*(1-snap);
        }
        heart.position.x+=.084*sway;
        heart.position.z+=.227*spit;
        heart.rotation.x+=.245*spit-.13*brace;
        heart.rotation.z+=.094*sway;
        abdomen.rotation.y-=.17*sway;
        abdomen.rotation.x+=.19*spit+.083*sin(time*3.5-.7);
        head.rotation.z-=.08*sway;
        head.rotation.x-=.09*spit;
      }
      for(const s of [-1,1]){
        rig['jaw'+s].rotation.set(-.12*breath-.47*brace+.25*snap,s*(.17+.36*brace-.21*snap),s*(.27*brace+.073*sin(time*7)));
        rig['palp'+s].rotation.set(.13*sin(time*5+s)-.56*rear+.17*snap,s*(.24*brace-.18*snap),.09*breath);
        if(!young){
          rig['jaw'+s].rotation.x+=.45*spit+.1*s*sway;
          rig['palp'+s].rotation.z+=.21*sway+s*(.25*brace-.28*spit);
        }
      }
      walk(stride,step,rear,snap,air);
      pulse.value=(.68+.12*breath+.27*phase+1.38*brace+.61*hit)*(1-.76*daze);
    }
  };
}
