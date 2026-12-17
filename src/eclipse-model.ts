import * as T from 'three';
import type { EnemyModel } from './types';
import { eclipseAura, type EclipseKind } from './eclipse-foes';
import { sculptEclipse } from './eclipse-sculpt';
import { houndMotion } from './pyre-hound';
import { armourMaterial, vestments } from './eclipse-material';

const cache=new Map<EclipseKind,ReturnType<typeof sculptEclipse>>();
const disc=new T.RingGeometry(.86,1,40).rotateX(-Math.PI/2);
const {sin,cos,max,atan2,hypot}=Math;
const {damp,clamp}=T.MathUtils;

export function createEclipseFoe(k:EclipseKind,palette?:Parameters<typeof armourMaterial>[0]):EnemyModel {
  let spawn=cache.get(k);
  if(!spawn){spawn=sculptEclipse(k);cache.set(k,spawn);}
  const {mat,heat,ash}=palette?armourMaterial(palette,k==="canPira"):vestments(k),{mesh,rig}=spawn(mat);
  const root=new T.Group();
  root.name=k;
  mesh.boundingSphere!.radius=3.8;
  const ring=new T.Mesh(disc,new T.MeshBasicMaterial({color:palette?.aura??eclipseAura[k],opacity:0,transparent:true,depthWrite:false}));
  ring.visible=false;
  root.add(mesh,ring);
  const {hips,chest,head,halo,jaw}=rig;
  const hound=k==='canPira'?houndMotion(rig):null;
  const y0=hips?.position.y;
  const bull=k==='ormun', moth=k==='polillaSepulcral', priest=k==='velaria', angel=k==='saurel';
  const ground=!moth&&!priest&&!hound;
  let time=Math.random()*6, gait=time, swing=0, load=0, strike=0, rage=0, run=0;
  let cast=false, rush=false;
  const hems=Object.values(rig).filter(b=>b.name.startsWith('hem'));
  // Solve knee flexion from the foot contact. Opposite leads give the
  // shield bearer a forward guard and the brawler a loaded rear fist.
  const feet=ground?[-1,1].map(s=>{
    const leg=rig['leg'+s],knee=rig['knee'+s],foot=rig['foot'+s];
    const a=knee.position.length(),b=foot.position.length();
    const angle=(v:T.Vector3)=>atan2(-v.z,-v.y);
    const aa=angle(knee.position),ab=angle(foot.position);
    const y=leg.position.y+knee.position.y+foot.position.y;
    const lead=k==='penitente'||bull?s:-s;
    return (drop:number)=>{
      const lift=max(0,s*sin(gait))*run;
      const z=.036+lead*(bull?.243:angel?.139:.217)*(1-run)+s*run*.386*cos(gait);
      const dy=y-leg.position.y+drop+lift*.151;
      const d=clamp(hypot(dy,z),.01,a+b-.001);
      const dir=atan2(-z,-dy);
      const top=dir-Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
      const bottom=dir+Math.acos(clamp((b*b+d*d-a*a)/(2*b*d),-1,1));
      leg.rotation.set(top-aa,0,s*(bull?.137:.065)*(1-run*.63));
      knee.rotation.x=bottom-ab-leg.rotation.x;
      foot.rotation.set(ab-bottom+.29*lift,s*.195,-leg.rotation.z);
    };
  }):[];
  return {
    root,ring,
    setFlash(v){mat.emissive.setScalar(.72*v);},
    dissolve(p){ash.value=p;mesh.castShadow=p<.48;},
    dispose(){mesh.skeleton.dispose();mat.dispose();ring.material.dispose();},
    update(dt,o){
      if(hound){heat.value=hound(dt,o);return;}
      time+=dt;
      gait+=dt*7.4*clamp(o.speed/4,.82,1.65);
      if(o.state==='windup'){cast=o.style==='cast';rush=o.style==='charge';}
      const p=clamp(o.progress??0,0,1);
      run=damp(run,o.dazed?0:rush&&o.state==='strike'?1:o.moving,12,dt);
      load=damp(load,o.state==='windup'?Math.sqrt(p):0,18,dt);
      strike=damp(strike,o.state==='strike'?1-p*.65:0,o.state==='strike'?34:11,dt);
      rage=damp(rage,(o.phase??1)-1,4,dt);
      const breath=sin(time*2.55), daze=Number(!!o.dazed), flap=sin(time*(moth?12:2.32));
      const impact=o.hit?.weight??0;
      heat.value=(.94+.14*breath+load*1.66+strike*2.4+.36*rage)*(1-.7*daze);
      swing=damp(swing,(rush?.28:-.21)*load+.39*strike+.43*daze-impact*.22,19,dt);
      const drop=(bull?.096:angel?.049:.084)+.104*load+.067*strike-.018*breath+.033*run*cos(2*gait);
      hips.position.y=y0+(ground?-drop:.098*breath+.054*flap);
      for(const step of feet)step(drop);
      if(angel||moth)hips.position.y+=rush?load*.35+strike*.13:load*.19;
      hips.rotation.z=(ground?.008:.028)*breath+run*.021*sin(gait)+(o.hit?.x??0)*impact*.22;
      hips.rotation.x=moth?swing+.25*run:0;
      head.rotation.y=clamp(o.look??0,-.54,.54)*.6+.054*sin(time*1.34);
      head.rotation.x=.034*breath+(rush?.3:-.22)*load+.15*strike+.25*daze;
      if(jaw)jaw.rotation.x=.065+.07*breath+.49*load+.24*strike;

      if(halo)halo.rotation.z+=dt*(.15+.83*load+.45*rage);
      const twist=(bull?-.208:k==='penitente'?-.317:priest?.173:.149)*(1-run*.73);
      head.rotation.y-=twist*.86;
      if(chest) {
        chest.rotation.x=(bull?.191:priest?-.081:.033)+swing*.71+.03*breath+.079*run;
        chest.rotation.y=twist+.11*run*cos(gait)+(rush||cast?0:.39*load-.45*strike);
      }
      for(const s of [-1,1]){
        if(moth){
          rig['wing'+s].rotation.y=s*(.06+.54*flap+.47*load-.76*strike);
          rig['wing'+s].rotation.z=s*(.11*sin(time*12+.71)-.24*run);
          continue;
        }
        if(angel){
          const wing=rig['wing'+s];
          wing.rotation.y=s*(.17+.115*flap+.54*load-.56*strike+.41*run);
          wing.rotation.z=s*(.035+.071*breath+.23*load-.247*strike+.069*rage);
        }
        const idle=1-Math.max(load,strike,run*.8);
        const lead=s===1;
        const reach=bull?(lead?.21:-.24):priest?(lead?-.09:.24):angel?(lead?-.21:.14):(lead?.07:-.25);
        const bend=bull?(lead?-.92:-.155):priest?(lead?-.64:-.39):angel?(lead?-.16:-.71):(lead?-.26:-.57);
        const raise=rush?-.36:cast?1.38:s===-1?1.69:.49;
        rig['arm'+s].rotation.x=idle*reach+(priest?-.41:bull?-.26:-.093)+s*.092-s*.39*run*cos(gait)-raise*load-.99*strike;
        rig['arm'+s].rotation.z=s*((priest?.81+s*.142:k==='penitente'?.06:.211+s*.053)+.056*breath+.37*load-.13*strike);
        rig['arm'+s].rotation.y=-s*idle*(bull?.119:.14);
        rig['fore'+s].rotation.x=idle*bend+(priest?-.151:bull?-.184:k==='penitente'?-.062:-.226)+s*.087-.23*load+.048*breath;
        rig['hand'+s].rotation.x=(bull?.4:.14)+.13*cos(time*2.55)-.4*strike;
        rig['hand'+s].rotation.y=-s*((bull?.132:.398)+.08*breath);
        if(priest){
          const chain=rig['censer'+s];
          chain.rotation.z=-rig['arm'+s].rotation.z+s*.21*flap;
          chain.rotation.x=-rig['arm'+s].rotation.x-rig['fore'+s].rotation.x+.24*sin(time*3.35);
        }
      }
      for(let i=0;i<hems.length;i++){
        hems[i].rotation.x=.13*run+.083*sin(time*3+i)+.13*strike;
        hems[i].rotation.z=.068*cos(i*1.21+time*2.35);
      }
    }
  };
}
