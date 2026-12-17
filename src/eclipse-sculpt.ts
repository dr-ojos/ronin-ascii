import { Shell, type P, type Row } from './scorpion-sculpt';
import { sculptHound } from './pyre-hound';
import type { EclipseKind } from './eclipse-foes';

const {sin,cos,PI}=Math, sides=[-1,1];
const steel=0, gold=1, bone=2, fire=5, eye=6, black=7, plume=8;

export function sculptEclipse(kind:EclipseKind) {
  if(kind==='canPira')return sculptHound();
  const m=new Shell(true);
  const joint=m.joint.bind(m);
  // Scale the head and thorax in bind space, keeping the full wingspan.
  function finish(){
    function shape(name:string,x:number,y:number,z:number):P{
      return name==='head'?[x*.58,1.23+(y-1.23)*.775,.101+(z-.13)*.65]:
        [name.startsWith('wing')?x:x*.754,y,z*.8];
    }
    for(let i=0;i<m.pos.length;i+=3){
      const bone=m.pivots[m.bones[i/3*4]];
      const [x,y,z]=shape(bone.name,m.pos[i],m.pos[i+1],m.pos[i+2]);
      m.pos[i]=x;m.pos[i+1]=y;m.pos[i+2]=z;
    }
    for(const b of m.pivots)b.at.set(...shape(b.name,b.at.x,b.at.y,b.at.z));
    return m.bake();
  }
  function path(b:number,id:number,rows:Row[],n=10,ridge=.45,steps=2*(rows.length-1)){
    m.curve(b,[170.5,170.5,0,512],rows,id,ridge,n,steps);
  }
  function hook(b:number,id:number,a:P,v:P,z:P,r:number,t=.001){
    path(b,id,[[...a,r],[...v,r*.64],[...z,t]],10,.72,6);
  }
  function oval(b:number,id:number,[x,y,z]:P,[w,h,d]:P,n=12){
    const rows:Row[]=[];
    for(let i=0;i<=6;i++){
      const v=PI*(i/6-.5);
      rows.push([x,y+h*sin(v),z,w*cos(v),d*cos(v)]);
    }
    path(b,id,rows,n,.25,6);
  }
  function arc(b:number,id:number,center:P,rx:number,ry:number,r:number,steps=30){
    const rows:Row[]=[];
    for(let i=0;i<=steps;i++){
      const a=2*PI*i/steps;
      rows.push([center[0]+rx*sin(a),center[1]+ry*cos(a),center[2],r]);
    }
    path(b,id,rows,7,.12,steps);
  }
  const body=joint('hips',-1,[0,1.14,0]);
  const head=joint('head',body,[0,1.25,.137]);
  path(body,plume,[[0,.646,-.36,.017],[0,.896,-.205,.119],[0,1.173,0,.176],[0,1.322,.084,.144],[0,1.4,.146,.001]],14,1.2);
  oval(head,bone,[0,1.26,.16],[.154,.162,.153]);
  for(const s of sides){
    hook(head,black,[s*.022,1.236,.292],[s*.072,1.256,.293],[s*.167,1.297,.252],.042,.016);
    hook(head,eye,[s*.024,1.231,.333],[s*.088,1.26,.323],[s*.143,1.292,.292],.012);
    hook(head,bone,[s*.087,1.182,.232],[s*.092,1.051,.333],[s*.024,1.01,.397],.047);
    hook(head,gold,[s*.064,1.378,.162],[s*.157,1.658,.174],[s*.376,1.713,.125],.024);
    const b=joint('wing'+s,body,[s*.104,1.176,-.024]);
    // Split upper sails, trailing swallowtails and prominent false eyes.
    for(const lower of [false,true]){
      const y=lower?.927:1.415,x=lower?.63:.779,d=lower?-.19:-.094;
      path(b,plume,[[s*.071,1.18,0,.068],[s*x*.6,(y+1.18)*.5,d*.56,.062,.26],[s*x,y,d,.057,lower?.243:.295],[s*x*1.46,lower?.516:1.838,d-.087,.008,.069],[s*x*1.49,lower?.224:1.993,d-.14,.001]],21,.73,16);
      for(let i=-2;i<=2;i++){
        const t=i*.109;
        hook(b,i===2||i===-2?gold:black,[s*.095,1.18,.044],[s*x,y+t,d+.068],[s*x*1.476,lower?.377+t*.22:1.896+t*.37,d-.092],.012,.006);
      }
      const center:P=[x*s,y,d+.09];
      oval(b,black,center,[.128,.169,.028]);
      arc(b,gold,[x*s,y,d+.102],.124,.151,.016,20);
      arc(b,fire,[x*s,y,d+.119],.074,.096,.019,18);
      oval(b,eye,[x*s,y,d+.13],[.028,.059,.017]);
    }
    for(let i=0;i<3;i++)hook(body,steel,[s*.091,1.212-i*.085,.045],[s*(.215+.043*i),1.112-i*.1,.155],[s*.125,.913-.112*i,.252],.023);
  }
  return finish();
}
