import * as T from 'three';
import { Shell, type P, type Row } from './scorpion-sculpt';
import type { EnemyModel } from './types';

const iron=0, ivory=2, sinew=3, ember=5, eye=6, coal=7, fur=10;
const sides=[-1,1];
const {sin,cos,PI,atan2,hypot,abs}=Math;
const {clamp,lerp,damp,smoothstep}=T.MathUtils;

// +Z points down the muzzle. Proximal joints are separate from the back:
// the scapula slides against the ribs as the foot takes the animal's weight.
export function sculptHound(){
  const m=new Shell(false);
  const joint=m.joint.bind(m);
  function loft(j:number,id:number,rows:Row[],n=10,steps=2*(rows.length-1),flute=.34){
    m.curve(j,[170.5,170.5,0,512],rows,id,flute,n,steps);
  }
  function barb(j:number,id:number,a:P,b:P,c:P,w:number,flat=1){
    loft(j,id,[[...a,w,w*flat],[...b,w*.64,w*flat*.57],[...c,.001]],7,5);
  }
  function knot(j:number,id:number,[x,y,z]:P,[w,h,d]:P,n=10){
    loft(j,id,[[x,y-h,z,.001],[x,y-.64*h,z,w*.77,d*.81],[x,y,z,w,d],
      [x,y+.68*h,z,w*.75,d*.76],[x,y+h,z,.001]],n,6);
  }
  const root=joint('ground',-1,[0,0,0]);
  const hips=joint('hips',root,[0,.898,-.534]);
  const chest=joint('chest',root,[0,.91,.444]);
  const neck=joint('neck',chest,[0,1.029,.51]);
  const head=joint('head',neck,[0,.992,.914]);
  const jaw=joint('jaw',head,[0,.923,1.028]);
  // Single continuous back, tucked loin and deep brisket. The skin of the
  // lumbar curve blends between pelvis and rib cage, including its scars.
  const blendStart=m.bones.length/4;
  loft(hips,fur,[[0,.908,-.834,.011],[0,.92,-.732,.173,.193],[0,.924,-.539,.226,.235],
    [0,.958,-.286,.163,.175],[0,.939,-.102,.184,.211],[0,.892,.112,.243,.294],
    [0,.879,.337,.263,.353],[0,.907,.535,.241,.338],[0,.93,.694,.176,.234],[0,.964,.776,.008]],26,32);
  for(const s of sides){
    for(let i=0;i<5;i++){
      const z=.334-i*.098,w=.271-i*.017;
      loft(hips,i===0||i===3?iron:sinew,[[s*.069,1.168,z,.068],[s*w,1.018,z-.078,.034],
        [s*w,.861+i*.017,z-.056,.025],[s*w*.67,.693+.029*i,z+.044,.003]],10,9,1);
      loft(hips,ember,[[s*.117,1.144,z+.039,.018],[s*(w+.031),1.024,z-.057,.014],
        [s*(w+.023),.866+.017*i,z-.036,.009],[s*w*.85,.743+.033*i,z+.032,.001]],7,8);
    }
  }
  const blendEnd=m.bones.length/4;
  loft(neck,fur,[[0,.971,.339,.127],[0,.997,.508,.267,.318],[0,1.01,.704,.228,.266],
    [0,1.014,.865,.174,.184],[0,.998,1.018,.144,.14]],18,15);
  // Swept hackles in staggered layers. Longer locks frame the throat.
  for(const s of sides){
    for(let i=0;i<19;i++){
      const t=i/18,z=.95-.74*t, r=.127+.136*sin(t*2.64),y=1.034+.099*sin(PI*t)+.041*cos(34*t);
      const b=t<.57?neck:chest;
      barb(b,i%4?fur:coal,[s*r*.76,y,z],[s*r*1.19,y+.062,z-.102],
        [s*(r+.094+.043*sin(i*5)),y+.086*cos(24*t)-.031,z-.244-.096*sin(i*2)],.061,.61);
      if(i<12)barb(b,fur,[s*r*.61,y-.089,z],[s*r*1.11,y-.166,z-.071],
        [s*(r+.058),y-.341-.093*sin(i*4),z-.133],.064,.63);
    }
    for(let i=0;i<7;i++){
      const z=.797-i*.117, y=1.226+.052*sin(i*.87)-.014*i;
      const b=i<3?neck:chest;
      barb(b,iron,[s*.071,y-.104,z],[s*.087,y+.046,z-.081],[s*.136,y+.135+.047*sin(i*3.6),z-.237],.07,.78);
      barb(b,ember,[s*.111,y-.068,z],[s*.123,y+.028,z-.072],[s*.128,y+.091,z-.156],.012);
    }
  }
  // Skull narrows sharply at the stop. The lips cover the roots of
  // individual canine teeth and the jaw pivots behind the eye.
  loft(head,coal,[[0,1.013,.846,.086],[0,1.006,.958,.171,.178],[0,.995,1.079,.154,.154],
    [0,.975,1.185,.112,.099],[0,.945,1.31,.091,.078],[0,.931,1.389,.058,.045]],18,17);
  loft(head,ivory,[[0,1.156,.934,.068,.027],[0,1.129,1.044,.134,.049],[0,1.069,1.164,.079,.03],
    [0,1.011,1.252,.067,.021],[0,.996,1.345,.032,.008]],16,13,.96);
  knot(head,coal,[0,.961,1.359],[.092,.056,.057]);
  loft(jaw,sinew,[[0,.918,1.003,.114,.074],[0,.859,1.101,.112,.049],[0,.848,1.229,.081,.037],
    [0,.852,1.332,.067,.031],[0,.871,1.363,.023,.018]],14,13);
  for(const s of sides){
    const p=(x:number,y:number,z:number):P=>[x*s,y,z];
    knot(head,coal,p(.041,.97,1.403),[.018,.017,.009],7);
    const ear=joint('ear'+s,head,p(.113,1.109,.974));
    barb(ear,fur,p(.108,1.096,.989),p(.164,1.213,.897),p(.21,1.361,.831),.081,.55);
    barb(ear,sinew,p(.125,1.103,1.021),p(.17,1.21,.928),p(.211,1.346,.839),.049,.33);
    barb(head,coal,p(.074,1.011,1.197),p(.128,1.049,1.141),p(.172,1.098,1.065),.042);
    barb(head,ember,p(.076,1.016,1.216),p(.141,1.047,1.169),p(.178,1.063,1.095),.023);
    knot(head,eye,p(.129,1.039,1.185),[.014,.014,.012],7);
    barb(head,ivory,p(.043,1.042,1.213),p(.143,1.084,1.126),p(.204,1.121,.98),.032);
    barb(head,ivory,p(.073,.927,1.217),p(.157,.976,1.113),p(.192,.992,.997),.027);
    barb(head,iron,p(.134,1.047,1.065),p(.192,1.079,.919),p(.256,1.219,.672),.051);
    for(let i=0;i<4;i++)barb(head,fur,p(.126,1.039-i*.042,1.036),p(.196,1.027-i*.048,.971),p(.213,.991-i*.082,.809),.046,.61);
    for(let i=0;i<8;i++){
      const z=1.111+i*.032, x=.114-i*.006;
      barb(head,ivory,p(x,.931,z),p(x+.006,.884,z-.005),p(x-.003,i===5?.791:.859,z-.022),i===5?.021:.012);
      barb(jaw,ivory,p(x*.89,.846,z+.006),p(x*.94,.878,z+.009),p(x*.99,i===6?.948:.899,z+.004),i===6?.016:.009);
    }
    // Independent upper limb, forearm, pastern and paw, with opposite
    // bend directions on the fore and hind pairs.
    for(const front of [true,false]){
      const tag=(front?'fore':'hind')+s, x=front?.202:.174;
      const a=front?p(x,.915,.483):p(x,.91,-.539);
      const b=front?p(x,.562,.276):p(x,.561,-.291);
      const c=front?p(x,.187,.511):p(x,.315,-.681);
      const d=front?p(x,.078,.552):p(x,.078,-.632);
      const upper=joint('root'+tag,root,a), lower=joint('bend'+tag,upper,b);
      const ankle=joint('ankle'+tag,lower,c), paw=joint('paw'+tag,ankle,d);
      if(front){
        loft(upper,fur,[[s*.136,1.192,.302,.031],[s*.173,1.057,.39,.119,.171],
          [...a,.142,.172],[s*.226,.759,.425,.121,.156],[...b,.082],[s*x,.499,.27,.02]],16,16);
        barb(upper,iron,p(.183,1.121,.459),p(.324,.974,.438),p(.313,.764,.317),.068,.67);
        for(let j=0;j<3;j++){
          const z=.577-j*.061;
          loft(upper,ember,[[s*.225,1.125,z-.111,.006],[s*.321,1.012,z-.041,.016],
            [s*.351,.909,z,.009],[s*.323,.781+j*.028,z-.023,.001]],7,9);
        }
        barb(upper,fur,p(x,.616,.302),p(x,.566,.193),p(x,.413,.088),.067);
      }else{
        loft(upper,fur,[[s*.117,1.131,-.545,.036],[...a,.145,.218],[s*.182,.779,-.473,.134,.211],
          [s*.178,.626,-.369,.105,.143],[...b,.083],[s*x,.515,-.271,.034]],16,16);
        barb(upper,sinew,p(.284,.972,-.56),p(.302,.783,-.435),p(.221,.551,-.254),.047);
        barb(upper,ember,p(.277,1.013,-.57),p(.347,.833,-.477),p(.28,.639,-.37),.014);
        for(let i=0;i<4;i++)barb(upper,fur,p(.091,1.032,-.417-.042*i),
          p(.199,1.054,-.425-.042*i),p(.273,.993,-.62-.041*i),.054,.61);
        barb(upper,fur,p(x,.91,-.67),p(x,.757,-.66),p(x,.591,-.698),.081);
      }
      loft(lower,fur,[[...b,.081],[s*x,b[1]-.107,b[2]+(front?.064:-.109),front?.079:.099],
        [s*x,c[1]+.061,c[2]+(front?-.042:.065),.042],[...c,.049]],12,11);
      barb(lower,ivory,p(x+.046,b[1],b[2]+.017),p(x+.059,(b[1]+c[1])/2,(b[2]+c[2])/2),p(x+.034,c[1],c[2]),.023);
      loft(ankle,coal,[[...c,.05],[s*x,lerp(c[1],d[1],.56),lerp(c[2],d[2],.56),.044],[...d,.056]],11,7);
      knot(paw,fur,[s*x,.079,d[2]+.036],[.081,.064,.098]);
      for(let i=0;i<4;i++){
        const u=s*x+.038*(i-1.5),z=d[2]+.118-.024*abs(i-1.5);
        knot(paw,coal,[u,.046,z],[.029,.044,.058],7);
        barb(paw,ivory,[u,.062,z+.035],[u,.043,z+.081],[u,.009,z+.098],.015);
      }
    }
  }
  let parent=hips;
  for(let i=0;i<5;i++){
    const z=-.704-.207*i,y=.977-.067*i,r=.083-i*.009;
    const b=joint('tail'+i,parent,[0,y,z]);
    loft(b,fur,[[0,y+.012,z+.042,r*.8],[0,y,z,r],[0,y-.046,z-.157,r],[0,y-.068,z-.212,i===4?.001:r*.69]],11,7);
    for(const s of sides)barb(b,i===4?ember:fur,[s*r*.43,y,z],[s*r,y-.036,z-.121],[s*r*.58,y-.123,z-.253],r*.51);
    parent=b;
  }
  const spawn=m.bake();
  let weighted=false;
  return (material:T.Material)=>{
    const model=spawn(material);
    if(!weighted){
      const g=model.mesh.geometry, pos=g.getAttribute('position');
      const index=g.getAttribute('skinIndex'), weights=g.getAttribute('skinWeight');
      for(let i=blendStart;i<blendEnd;i++){
        const f=smoothstep(pos.getZ(i),-.52,.36);
        index.setY(i,chest);weights.setXY(i,1-f,f);
      }
      weighted=true;
    }
    return model;
  };
}

// Angle in the sagittal plane measured from the downward vertical.
// The targets are in actor space: the back can dip while paws stay planted.
const angle=(dy:number,dz:number)=>atan2(-dz,-dy);
function pawSolver(rig:Record<string,T.Bone>,front:boolean,s:number){
  const tag=(front?'fore':'hind')+s;
  const upper=rig['root'+tag],knee=rig['bend'+tag],ankle=rig['ankle'+tag],paw=rig['paw'+tag];
  const origin=upper.position.clone(), a=knee.position.length(),b=ankle.position.length(),c=paw.position.length();
  const rest=(bone:T.Bone)=>angle(bone.position.y,bone.position.z);
  const ra=rest(knee),rb=rest(ankle),rc=rest(paw);
  const stagger=s*(front?.122:-.147);
  const offset=front?(s>0?0:.5):(s>0?.5:0);
  return (cycle:number,run:number,gallop:number,span:number,dip:number,reach:number,flight:number,kick:number)=>{
    const support=.54-.2*gallop;
    const bound=front?(s>0?.05:.188):(s>0?.552:.711);
    const phase=(cycle+lerp(offset,bound,gallop))%1;
    const t=clamp((phase-support)/(1-support),0,1);
    const lift=sin(PI*t)*run;
    const travel=phase<support?.5-phase/support:smoothstep(t,0,1)-.5;
    const stride=span*support*travel*run;
    const swingThrough=sin(PI*t)*sin(2*PI*t)*run*gallop;
    const targetZ=(front?.55:-.661)+stagger*(1-run)+stride-.214*swingThrough+kick*(front?.914:-.476);
    const targetY=.078+lift*(front?.247:.234)+flight*(front?.308:.236);
    // The carpus curls back after toe-off. Rear hocks push off first.
    const pastern=rc+(front?1.13:.7)*lift*cos(PI*t*.83)+(front?-.54:.52)*kick;
    const hockY=targetY+cos(pastern)*c, hockZ=targetZ+sin(pastern)*c;
    const y=origin.y+dip+.034*lift;
    const z=origin.z+reach+(front?.34:.18)*stride;
    upper.position.set(origin.x+s*(.024+.028*(1-run)),y,z);
    const dy=hockY-y,dz=hockZ-z,dist=clamp(hypot(dy,dz),abs(a-b)+.001,a+b-.001);
    const line=angle(dy,dz),sign=front?1:-1;
    const top=line+sign*Math.acos(clamp((dist*dist+a*a-b*b)/(2*dist*a),-1,1));
    const bottom=line-sign*Math.acos(clamp((dist*dist+b*b-a*a)/(2*dist*b),-1,1));
    upper.rotation.x=top-ra;
    knee.rotation.x=bottom-rb-upper.rotation.x;
    ankle.rotation.x=pastern-rc-(bottom-rb);
    paw.rotation.x=rc-pastern+.46*lift*cos(PI*t)+.11*kick;
  };
}

export function houndMotion(rig:Record<string,T.Bone>){
  const {hips,chest,neck,head,jaw}=rig;
  const fore=sides.map(s=>pawSolver(rig,true,s)),hind=sides.map(s=>pawSolver(rig,false,s));
  const tail=Array.from({length:5},(_,i)=>rig['tail'+i]);
  let cycle=Math.random(),time=cycle*6,run=0,gallop=0,dip=0,impact=0,bite=0,yaw=0,flight=0;
  let leap=false;
  return (dt:number,o:Parameters<EnemyModel['update']>[1])=>{
    if(o.state==='windup'||o.style)leap=o.style==='charge';
    const p=clamp(o.progress??0,0,1),attack=o.state==='strike';
    const prep=o.state==='windup'?smoothstep(p,0,.87):0;
    const launch=leap&&attack;
    const speed=clamp(o.speed/1.08,1,7);
    time+=dt;
    run=damp(run,o.dazed||attack||o.state==='windup'?0:o.moving,17,dt);
    gallop=damp(gallop,smoothstep(speed,2.75,4.75),7,dt);
    const cadence=1.11+.272*speed, span=speed/cadence;
    cycle=(cycle+dt*cadence)%1;
    const beat=cycle*2*PI,breath=sin(time*2.83);
    dip=damp(dip,prep,launch?41:17,dt);
    bite=damp(bite,attack?(leap?sin(PI*p):1-p*.66):0,attack?37:14,dt);
    flight=damp(flight,launch?sin(PI*p):0,launch?50:23,dt);
    impact=damp(impact,launch?smoothstep(p,.65,.97):0,launch?25:12,dt);
    yaw=damp(yaw,clamp(o.look??0,-.7,.7),9,dt);
    const fold=sin(beat-.54)*run*gallop;
    const bounce=.039*cos(2*beat+.14)*run,stun=Number(!!o.dazed);
    const shift=.112*flight-.123*dip+.107*bite-.136*impact;
    const frontY=.015*breath-.057+bounce-.134*dip-.104*impact-.112*stun+.054*fold;
    const rearY=.009*sin(time*2.83-.53)+bounce*.74-.102*dip-.052*impact-.044*fold;
    const frontZ=shift-.082*fold,rearZ=.46*shift+.081*fold;
    rig.ground.position.y=.325*flight;
    hips.position.set(.018*sin(beat)*run,.898+rearY,-.534+rearZ);
    chest.position.set(-.021*sin(beat)*run,.91+frontY,.444+frontZ);
    hips.rotation.x=.086*fold-.088*dip;
    chest.rotation.set(.057+.129*fold+.114*dip-.16*flight+.19*impact,.07*sin(beat)*run+.08*yaw,.044*run*cos(beat)+.032*breath);
    neck.rotation.x=.086+.068*sin(time*1.82)-.15*fold-.22*bite-.17*dip;
    neck.rotation.y=.33*yaw+.096*sin(time*1.58)*(1-run);
    head.rotation.x=-.046-.054*breath-.161*dip+.145*bite-.22*(o.hit?.weight??0)+.18*stun;
    head.rotation.y=.58*yaw+.124*cos(time*1.29)*(1-run);
    head.rotation.z=.073*sin(time*1.66)+.18*bite;
    jaw.rotation.x=.079+.05*sin(6*time)+.48*dip+.28*bite+.12*run;
    for(let i=0;i<2;i++){
      fore[i](cycle,run,gallop,span,frontY,frontZ,flight,flight);
      hind[i](cycle,run,gallop,span,rearY,rearZ,flight,flight);
      rig['ear'+sides[i]].rotation.x=.11*sin(4*time+2*i)-.48*dip-.24*run;
    }
    for(let i=0;i<tail.length;i++){
      tail[i].rotation.x=(i===0?-.393:.15)+.076*sin(3*time-.51*i)+.098*run*cos(beat-.64*i)+.111*dip-.067*flight;
      tail[i].rotation.y=.18*sin(2.13*time-.58*i)-yaw*.19+.063*run*sin(beat-.74*i);
    }
    return (.94+.14*breath+dip*1.86+bite*2.4)*(1-.7*stun);
  };
}
