import { bossContact } from './boss-motion';
import * as T from 'three';
import { chitin } from './chitin';
import type { EnemyModel } from './types';
import { scorpionSculpt } from './scorpion-sculpt';

const tailDrive=[.55,.18,.042,-.1,-.16,-.14,.046];
const models=new Map<number,ReturnType<typeof scorpionSculpt>>();

export function createScorpion(twin:boolean, map:T.Texture, back:T.Texture, color:number, young=false):EnemyModel {
  const key=Number(twin)+2*Number(young);
  let spawn=models.get(key);
  if(!spawn){ spawn=scorpionSculpt(twin,young);models.set(key,spawn); }
  const {model,rig,pulse}=chitin(spawn,twin,map,back,color,young?.57:1);
  let time=0, stride=0, load=0, daze=0, side=1, winding=false, cast=false, rush=false, slam=false;
  const heart=rig.heart, tails=twin?[-1,1]:[0], sides=[-1,1];
  for(const s of tails){
    const tip=new T.Object3D();
    tip.name=young&&s<=0?'crystal-sting':'venom'+s;
    tip.position.set(s*(.376*.58-.418),1.239-1.946,.722-.308);
    rig['sting'+s].add(tip);
  }
  const {sin,cos,PI}=Math;
  return {
    ...model,
    update(dt,o){
      time+=dt;
      const wind=o.state==='windup', p=T.MathUtils.clamp(o.progress??0,0,1);
      if(wind&&!winding){
        side=-side;cast=o.style==='cast'; rush=o.style==='charge'; slam=o.motion==='crush';
      }
      winding=wind;
      load+=((wind?T.MathUtils.smoothstep(p,0,.9):0)-load)*(1-Math.exp(-dt*(wind?14:26)));
      daze+=((o.dazed?1:0)-daze)*(1-Math.exp(-dt*14));
      const phase=(o.phase??1)-1, step=o.moving*(1-daze);
      const hit=o.state==='strike'?sin(PI*(rush?p:Math.sqrt(p))):0;
      // A small scorpion releases its shard from the raised tip. For a
      // melee sting it has to reach full extension on the damage frame.
      const lash=young&&!cast ? (wind?T.MathUtils.smoothstep(p,.74,1):o.state==='strike'?1-T.MathUtils.smoothstep(p,.1,.94):0) : 0;
      if(young&&!cast) load*=1-lash;
      const contact=young||rush?hit:bossContact(o.state,p);
      if(!young&&!rush)load*=1-contact;
      const impact=slam?contact:0, sting=young?lash:cast||slam?contact:0, snap=cast||rush?0:contact;
      const recoil=o.hit?.weight??0, air=rush?hit:0;
      stride+=dt*Math.min(20,4+o.speed*(young?3.68:2.65));
      const breath=sin(2.8*time), bob=.035*step*sin(stride*2);
      heart.position.set(.027*step*sin(stride),.57+.019*breath+bob-.135*daze-.076*load-.082*impact+.075*air,.19*snap+.073*air);
      heart.rotation.set(.049*step*cos(stride)-.117*load+.122*impact+.105*recoil,
        .28*(o.look??0)+.069*step*sin(stride)+side*.118*(load-snap),.039*step*cos(stride)+.105*recoil*(o.hit?.x??0));
      const crown=o.ascension;
      const arch=crown ? (crown.rise+.09*crown.rage*(1-contact))*(1-daze) : 0;
      heart.position.y+=arch*.092;
      heart.rotation.x-=arch*.18;
      const sway=young?0:(1-step)*(1-load)*(1-contact)*(1-daze)*sin(time*1.8);
      heart.position.x+=.076*sway;
      heart.rotation.z+=.068*sway;
      pulse.value=(.71+.115*breath+phase*.295+load*1.51+hit*.68)*(1-.68*daze);
      for(const s of sides){
        rig['jaw'+s].rotation.y=s*(.085+.062*sin(time*6)+.26*load+.13*hit);
        const arm=rig['arm'+s], palm=rig['palm'+s], finger=rig['finger'+s];
        arm.rotation.set(.061*sin(time*2+s)+.074*s*step*cos(stride)-load*(cast?.14:.41)+.125*snap+.095*daze,
          s*(.03+(cast?.16:.36)*load-.252*snap-.14*air),s*(.12*load-.2*snap));
        palm.rotation.set(.065*sin(3*time+s)+.12*load,s*(-.276-.198*load-.187*snap),s*(.058*breath+.29*load));
        finger.rotation.y=s*(-.31-.047*sin(4*time+s)-.305*load+.374*snap);
        if(!young){
          const reach=s===side?snap:0;
          arm.rotation.x-=.14*s*sway+.2*reach+.42*arch;
          arm.rotation.y+=s*.24*arch;
          finger.rotation.y-=s*.28*arch;
          arm.rotation.y+=s*(.15*sway-.18*reach);
          palm.rotation.z+=.18*sway-.31*s*reach;
          finger.rotation.y+=.13*sway+s*.12*reach;
        }
        for(let i=0;i<4;i++){
          const code=s+':'+i, a=stride+PI*(i+(s<0?1:0))+.26*i;
          const lift=Math.max(0,sin(a))*step, swing=cos(a)*step;
          const hip=rig['hip'+code], knee=rig['knee'+code];
          hip.rotation.set(.082*swing,s*.268*swing,s*(.167*lift+.081*daze+.057*load-.59*bob));
          knee.rotation.z=s*(-.156*lift+.093*daze+.076*load);
        }
      }
      for(const s of tails){
        const lead=!twin||s===(young?-1:side), strike=sting*(lead?1:.64);
        for(let i=0;i<7;i++){
          const tail=rig['tail'+s+':'+i];
          // Open the arch on windup, then drive the telson down past the head.
          const drive=tailDrive[i]*(young?1.16:1);
          tail.rotation.x=.019*sin(time*2.8-i*.433+s)+drive*strike
            +(i<3?-.095:.043)*load+.019*air+.056*daze;
          tail.rotation.z=.021*sin(time*2-i*.58+s)+(i<3?-.082:.049)*s*load;
          tail.rotation.y=.023*cos(time*2.3-i*.47)+.027*s*phase-.084*s*strike;
          if(!young){
            tail.rotation.y+=.051*sin(time*2.22-i*.49+s)*(1-contact);
            tail.rotation.x+=.036*sin(time*3.1-i*.65+s)*(1-strike);
            tail.rotation.z+=arch*.092*sin(time*4-i*.56+s);
          }
        }
        rig['sting'+s].rotation.x=.08*breath+.18*load-.34*strike;
      }
    }
  };
}
