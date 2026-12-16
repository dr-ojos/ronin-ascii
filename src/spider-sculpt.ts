import { Shell, type P, type Row, type Atlas } from './scorpion-sculpt';

// Four pairs, front to rear. Patella and ankle are deliberately out of plane:
// the toes converge in front of the fangs and brace wide behind the abdomen.
const knees:P[]=[[.83,1.42,1.01],[1.27,1.16,.56],[1.37,1.1,-.23],[1.02,1.29,-.92]];
const toes:P[]=[[1.04,0,1.95],[1.98,0,.98],[2.09,0,-.5],[1.56,0,-1.7]];
const plate:Atlas=[170.5,39,163,93], neck:Atlas=[170.5,26,181,218];
const enamel:Atlas=[101,14,324,407], claw:Atlas=[98,11,404,450], bone:Atlas=[101,20,118,89];
const core:Atlas=[170.5,11,111,147];
const mix=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

export function spiderSculpt(weaver:boolean,young:boolean) {
  const m=new Shell(young);
  function thorn(j:number,a:P,b:P,c:P,r:number,glow=0) {
    m.curve(j,bone,[[...a,r],[...b,r*.56],[...c,.001]],glow,.54,9,7);
  }
  function segment(j:number,a:P,b:P,r:number,atlas:Atlas,distal=false) {
    const row=(t:number,w:number):Row=>[...mix(a,b,t),w*r];
    m.curve(j,atlas,[row(-.06,.08),row(.03,.97),row(.23,1.11),row(.64,distal?.76:.86),
      row(.89,distal?.47:.96),row(1.04,.065)],0,.89,16,15);
    // Iridescent membrane inside a scalloped joint socket.
    m.curve(j,core,[row(.84,.29),row(.96,distal?.39:.75),row(1.05,.4),row(1.08,.01)],.27,0,10,5);
    if(!young) m.curve(j,bone,[row(.08,.83),row(.12,1.14),row(.21,1.13),row(.25,1)],.033,.88,14,5);
  }
  const heart=m.joint('heart',-1,[0,.68,0]);
  const abdomen=m.joint('abdomen',heart,[0,.72,-.22]);
  const head=m.joint('head',heart,[0,.69,.44]);
  // A sloping opisthosoma, narrow waist and separate carapace. Paint runs
  // continuously from the spinnerets to the thorax across the dorsal dome.
  const start=m.mask.length;
  m.curve(abdomen,plate,weaver?[
    [0,1.33,-1.83,.005],[0,1.31,-1.63,.32,.39],[0,1.22,-1.33,.56,.56],
    [0,1.1,-.94,.64,.63],[0,.91,-.6,.52,.47],[0,.71,-.18,.21,.16],[0,.7,0,.02]
  ]:[
    [0,1.09,-1.79,.005],[0,1.18,-1.61,.47,.49],[0,1.19,-1.34,.71,.7],
    [0,1.12,-.95,.79,.8],[0,1,-.64,.68,.65],[0,.75,-.31,.35,.34],[0,.7,-.05,.02]
  ],0,.27,48,40);
  const end=m.mask.length;
  m.curve(heart,neck,[[0,.7,-.64,.02],[0,.67,-.27,.46,.31],[0,.68,.18,.57,.432],
    [0,.71,.48,.51,.395],[0,.69,.75,.26,.26],[0,.67,.79,.01]],0,.51,28,21);
  m.curve(head,bone,[[0,.75,.28,.02],[0,.78,.57,.49,.387],[0,.756,.81,.48,.35],
    [0,.69,.991,.31,.24],[0,.635,1.067,.015]],0,.35,32,22);
  if(!weaver) {
    // Paint the hourglass on the moving dome, following its curvature.
    for(let i=start;i<end;i+=3) {
      const x=Math.abs(m.pos[i]), t=Math.abs(m.mask[i+2]-.43);
      if(m.mask[i+1]>.93 && t<.23 && x<.047+t*1.2) m.mask[i]=1.02;
    }
  } else {
    thorn(abdomen,[0,1.65,-1.31],[0,1.92,-1.64],[0,2.36,-1.86],.16,.12);
  }
  for(const s of [-1,1]) {
    const p=(x:number,y:number,z:number):P=>[s*x,y,z];
    // Raised ribs skirt the sides of the widow. On the weaver these grow
    // into a fan of swept horns around the luminous central ribcage.
    for(let i=0;i<3;i++) {
      const z=-.66-.31*i, h=i===0?1.03:1.22;
      if(weaver) {
        thorn(abdomen,p(.38,h+.18,z),p(.64-i*.05,h+.47,z-.21),p(.97-i*.18,1.71+i*.247,z-.47),.142,.072);
        thorn(abdomen,p(.43,h,z),p(.69,h+.04,z-.16),p(.93,h+.21,z-.43),.113);
      } else {
        m.curve(abdomen,enamel,[[...p(.16,1.58+.15*i,z+.115),.012],[...p(.54,h+.41,z),.085],
          [...p(.74,h+.11,z-.09),.09],[...p(.7,h-.18,z-.21),.059],[...p(.56,h-.38,z-.25),.001]],.035,.82,12,15);
        thorn(abdomen,p(.59,h+.198,z),p(.769,h+.34,z-.12),p(.84,h+.47,z-.29),.086);
      }
    }
    thorn(abdomen,p(.12,1,-1.52),p(.206,.94,-1.74),p(.224,.81,-1.91),.1);
    thorn(head,p(.317,.972,.73),p(.492,1.135,.604),p(weaver?.49:.68,weaver?1.48:1.21,.378),.118);
    thorn(head,p(.362,.7,.794),p(.483,.74,.854),p(.597,.829,.948),.073);
    // Black bezels and eight rounded, emissive ocelli.
    for(const [x,y,z,r] of [[.125,.88,1.11,.101],[.302,.851,1.039,.066],[.206,1.012,.993,.054],[.373,.953,.926,.046]]) {
      for(const socket of [true,false]){
        const w=r*(socket?1.42:1), a=z-(socket?r*.67:0);
        m.curve(head,socket?claw:core,[[...p(x,y,a-w),.001],[...p(x,y,a),w,w*.88],[...p(x,y,a+.74*w),.001]],socket?0:1.73,0,14,9);
      }
    }
    const jaw=m.joint('jaw'+s,head,p(.183,.625,.89));
    m.curve(jaw,enamel,[[...p(.13,.697,.77),.042],[...p(.22,.617,.98),.171],[...p(.228,.493,1.123),.138],
      [...p(.194,.398,1.18),.087],[...p(.179,.34,1.194),.01]],0,.69,19,17);
    m.curve(jaw,bone,[[...p(.219,.473,1.119),.095],[...p(.19,.363,1.224),.086],
      [...p(.12,.231,1.249),.043],[...p(.035,.182,1.173),.001]],.16,.27,15,16);
    const palp=m.joint('palp'+s,heart,p(.4,.61,.47));
    segment(palp,p(.4,.61,.47),p(.614,.581,.916),.113,enamel);
    thorn(palp,p(.61,.578,.89),p(.554,.448,1.127),p(.368,.336,1.291),.119,.062);
    for(let i=0;i<4;i++){
      const code=s+':'+i, k=knees[i], t=toes[i], breadth=weaver?1.055:1;
      const a=p(.322,.63,.494-.24*i), b=p(k[0]*breadth,k[1]+(weaver?.17:0),k[2]), foot=p(t[0]*breadth,.006,t[2]);
      const ankle=mix(b,foot,.68);
      ankle[0]+=s*.099;
      const hip=m.joint('hip'+code,heart,a), knee=m.joint('knee'+code,hip,b), heel=m.joint('heel'+code,knee,ankle);
      m.joint('toe'+code,heel,foot);
      const r=(weaver?.102:.139)*(i===0?1.14:1);
      segment(hip,a,b,r,neck);
      segment(knee,b,ankle,r*.91,enamel,true);
      const toe=mix(ankle,foot,.72);
      toe[0]+=s*.034;
      m.curve(heel,claw,[[...ankle,r*.54],[...mix(ankle,toe,.3),r*.55],[...toe,r*.26],[...foot,.001]],0,.45,12,11);
      thorn(knee,mix(b,ankle,.09),[b[0]+s*.052,b[1]+r,b[2]],[b[0]+s*.11,b[1]+(weaver?.329:.234),b[2]-.064],r*.87,.029);
      if(!young) for(let j=0;j<5;j++) {
        const u=mix(b,ankle,.17+j*.125), dir=j%2?-1:1;
        const v:P=[u[0]+s*r*.65,u[1]+r*.22,u[2]+dir*r*.75];
        thorn(knee,u,v,[v[0]+s*r*.59,v[1]+r*.88,v[2]+dir*r*.45],r*.246);
      }
    }
  }
  return m.bake();
}
