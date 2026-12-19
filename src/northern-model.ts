import * as T from 'three';
import { armourMaterial } from './eclipse-material';
import { northernPalette, type NorthernBoss } from './northern-bosses';
import { sculptNorthern } from './northern-sculpt';
import { northernFinish } from './northern-finish';
import { glyphShader } from './surface-glyphs';
import type { EnemyModel } from './types';

const skins=new Map<NorthernBoss,ReturnType<typeof sculptNorthern>>();
const circle=new T.RingGeometry(.86,1,48).rotateX(-Math.PI/2);
const {damp,clamp}=T.MathUtils;
const {sin,cos,PI}=Math;

export function createNorthernBoss(kind:NorthernBoss):EnemyModel {
  let spawn=skins.get(kind);
  if(!spawn){spawn=sculptNorthern(kind);skins.set(kind,spawn);}
  const palette=northernPalette[kind];
  const {mat,heat,ash}=armourMaterial(palette,false,northernFinish);
  const coat=mat.onBeforeCompile;
  mat.onBeforeCompile=(shader,renderer)=>{
    coat.call(mat,shader,renderer);
    glyphShader(shader,1,{rest:false,in3d:true,yUp:true,fine:false,luminous:true,plating:true});
  };
  mat.customProgramCacheKey=()=>'northern-glyph-vestments-1';
  const {mesh,rig}=spawn(mat);
  mesh.boundingSphere!.radius=5.3;
  const ring=new T.Mesh(circle,new T.MeshBasicMaterial({color:palette.aura,transparent:true,opacity:0,depthWrite:false}));
  ring.visible=false;
  const root=new T.Group();
  root.name=kind;
  root.add(mesh,ring);
  const {body}=rig;
  const y0=body.position.y;
  let t=0,load=0,release=0,rage=0,fall=0,move=0,cast=false,rush=false;
  return {
    root,ring,
    setFlash(v){mat.emissive.setScalar(v*.82);},
    dissolve(p){ash.value=p;mesh.castShadow=p<.48;},
    dispose(){mesh.skeleton.dispose();mat.dispose();ring.material.dispose();},
    update(dt,o){
      t+=dt*(1+.16*rage+o.moving*.25);
      if(o.state==='windup'){cast=o.style==='cast';rush=o.style==='charge';}
      const p=clamp(o.progress??0,0,1);
      load=damp(load,o.state==='windup'?Math.sqrt(p):0,17,dt);
      release=damp(release,o.state==='strike'?sin(PI*(.18+.8*p)):0,o.state==='strike'?29:8,dt);
      move=damp(move,o.moving,8,dt);
      rage=damp(rage,(o.phase??1)-1,3,dt);
      fall=damp(fall,o.dazed?1:0,8,dt);
      const tilt=o.hit?.weight??0,look=clamp(o.look??0,-.5,.5);
      const reach=release*(rush?1.2:cast?.42:1);
      heat.value=.84+.14*sin(3*t)+.24*rage+1.15*load+release;
      body.position.y=y0+.091*sin(2.72*t)+load*(cast?.22:-.12)-.12*reach-.21*fall;
      body.position.z=-.13*load+.27*reach;
      body.rotation.set(.09*move-.18*load+.24*reach+.19*fall-.17*tilt,.045*sin(2*t),.037*sin(t*1.4)+.13*(o.hit?.x??0)*tilt);
      if(kind==='veyrak'){
        rig.tail.rotation.set(.21*cos(t*2.72),.34*sin(t*2.13),0);
        rig.neck.rotation.set(-.16*load+.17*release+.09*sin(t*2.72),look*.49,.055*sin(t));
        rig.head.rotation.set(.08+.21*load-.12*reach,look*.51,.09*cos(t*2));
        rig.jaw.rotation.x=.064+.045*sin(t*3.5)+load*.51+.22*release;
        for(const s of [-1,1]){
          const beat=sin(2.72*t-.6);
          rig['claw'+s].rotation.set(.11*sin(t*2.72+s)-.64*reach,s*.18*load,s*(.14+.37*load));
          rig['leg'+s].rotation.x=.16*sin(t*2.72+s*.5)+.48*move-.29*load;
          rig['arm'+s].rotation.z=s*(.22*beat-.16*load+.27*release);
          rig['wing'+s].rotation.set(0,s*(.22*move+.37*reach),s*(.28*sin(2.72*t-1.41)+.31*load-.34*release+.052*rage));
        }
      }else if(kind==='neruma'){
        rig.shell.rotation.z=.102*sin(1.31*t)+.42*load-.24*release;
        rig.shell.rotation.x=.12*sin(2*t)-.31*load;
        rig.iris.rotation.y=look*.6+.15*sin(t*1.64);
        rig.iris.scale.y=.86-.75*Math.pow(Math.max(0,cos(t*1.31)),68)*(1-load);
        for(let i=0;i<8;i++){
          const s=i%2?1:-1,a=2.43*t+i*1.97;
          rig['tentacle'+i].rotation.set(.15*sin(a)-.42*reach+.18*move,s*(.25*cos(a)-.23*release),s*(.21*sin(a+.62)+.47*load-.16*release));
        }
      }else{
        body.rotation.y+=cast?.37*load-.59*release:.59*load-.82*release;
        rig.head.rotation.y=look-.61*body.rotation.y;
        rig.head.rotation.x=.085*sin(t*2.5)-.24*load+.33*fall;
        for(let i=0;i<16;i++)rig['rag'+i].rotation.set(.14*sin(3*t+i)+.26*move,.21*cos(2*t+i*.56),.09*cos(t*3+i));
        for(const s of [-1,1])for(let j=0;j<2;j++){
          const k=j+':'+s,dir=j?-1:1,wave=sin(t*2.51+s+j*2);
          rig['arm'+k].rotation.set(-.12*dir*load,s*(.11*wave+.43*load-.91*reach),s*dir*(.083*wave+.26*load-.32*release));
          rig['wrist'+k].rotation.set(.13*wave,s*(.19-.45*release),s*dir*(.165*cos(t*2+s)+.49*load-.88*release));
        }
      }
    }
  };
}
