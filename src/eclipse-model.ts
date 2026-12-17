import * as T from 'three';
import type { EnemyModel } from './types';
import { eclipseAura, type EclipseKind } from './eclipse-foes';
import { sculptEclipse } from './eclipse-sculpt';
import { houndMotion } from './pyre-hound';
import { vestments } from './eclipse-material';

const cache=new Map<EclipseKind,ReturnType<typeof sculptEclipse>>();
const disc=new T.RingGeometry(.86,1,40).rotateX(-Math.PI/2);
const {sin}=Math;
const {damp,clamp}=T.MathUtils;

export function createEclipseFoe(k:EclipseKind):EnemyModel {
  let spawn=cache.get(k);
  if(!spawn){spawn=sculptEclipse(k);cache.set(k,spawn);}
  const {mat,heat,ash}=vestments(k),{mesh,rig}=spawn(mat);
  const root=new T.Group();
  root.name=k;
  mesh.boundingSphere!.radius=3.8;
  const ring=new T.Mesh(disc,new T.MeshBasicMaterial({color:eclipseAura[k],opacity:0,transparent:true,depthWrite:false}));
  ring.visible=false;
  root.add(mesh,ring);
  const {hips,head}=rig;
  const hound=k==='canPira'?houndMotion(rig):null;
  const y0=hips.position.y;
  let time=Math.random()*6, gait=time, swing=0, load=0, strike=0, rage=0, run=0;
  let rush=false;
  return {
    root,ring,
    setFlash(v){mat.emissive.setScalar(.72*v);},
    dissolve(p){ash.value=p;mesh.castShadow=p<.48;},
    dispose(){mesh.skeleton.dispose();mat.dispose();ring.material.dispose();},
    update(dt,o){
      if(hound){heat.value=hound(dt,o);return;}
      time+=dt;
      gait+=dt*7.4*clamp(o.speed/4,.82,1.65);
      if(o.state==='windup')rush=o.style==='charge';
      const p=clamp(o.progress??0,0,1);
      run=damp(run,o.dazed?0:rush&&o.state==='strike'?1:o.moving,12,dt);
      load=damp(load,o.state==='windup'?Math.sqrt(p):0,18,dt);
      strike=damp(strike,o.state==='strike'?1-p*.65:0,o.state==='strike'?34:11,dt);
      rage=damp(rage,(o.phase??1)-1,4,dt);
      const breath=sin(time*2.55), daze=Number(!!o.dazed), flap=sin(time*12);
      const impact=o.hit?.weight??0;
      heat.value=(.94+.14*breath+load*1.66+strike*2.4+.36*rage)*(1-.7*daze);
      swing=damp(swing,(rush?.28:-.21)*load+.39*strike+.43*daze-impact*.22,19,dt);
      hips.position.y=y0+.098*breath+.054*flap;
      hips.position.y+=rush?load*.35+strike*.13:load*.19;
      hips.rotation.z=.028*breath+run*.021*sin(gait)+(o.hit?.x??0)*impact*.22;
      hips.rotation.x=swing+.25*run;
      head.rotation.y=clamp(o.look??0,-.54,.54)*.6+.054*sin(time*1.34);
      head.rotation.x=.034*breath+(rush?.3:-.22)*load+.15*strike+.25*daze;
      head.rotation.y-=.149*(1-run*.73)*.86;
      for(const s of [-1,1]){
        rig['wing'+s].rotation.y=s*(.06+.54*flap+.47*load-.76*strike);
        rig['wing'+s].rotation.z=s*(.11*sin(time*12+.71)-.24*run);
      }
    }
  };
}
