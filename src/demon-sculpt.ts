import { Sculpt, type Section } from './horde-skin';
import type { HordeKind } from './types';
import { MathUtils } from 'three';
import { hordeForm, isHordeBoss } from './hordes';

const sides=[-1,1];
const mix = (a:number,b:number,y:number,at:number,r:number):[number,number,number] => [a,b,MathUtils.smoothstep(y,at-r,at+r)];
const bell = (x:number,w:number) => Math.exp(-x*x/(w*w));

export function demonSculpt(kind:HordeKind) {
  const form=hordeForm(kind), m=new Sculpt(), lord=form==='lord', oracle=form==='oracle', brute=form==='brute';
  const spirit=oracle||form==='acolyte', feral=form==='feral';
  const pelvis=m.joint('pelvis',-1,0,672,0), spine=m.joint('spine',pelvis,0,548,0);
  const chest=m.joint('chest',spine,0,426,0), neck=m.joint('neck',chest,0,235,0);
  const head=m.joint('head',neck,0,158,40), jaw=m.joint('jaw',head,0,159,76);
  const cloth=m.joint('cloth',pelvis,0,613,109);
  const high=isHordeBoss(kind), acolyte=spirit&&!oracle;
  const torso=(y:number)=>y<305?mix(neck,chest,y,231,48):y<498?mix(chest,spine,y,436,54):mix(spine,pelvis,y,563,48);
  const back=!spirit;
  m.loft(torso,[
    [0,106,-9,6,6],[0,155,-10,49,55],[0,202,-12,57,68],[0,237,-8,89,78],
    [0,279,-2,181,88],[0,316,0,181,103],[0,355,0,174,105],[0,411,-4,161,94],
    [0,462,-8,137,83],[0,501,-11,111,78],[0,530,-9,110,84],[0,559,-5,124,94],
    [0,589,0,136,98],[0,642,-2,151,99],[0,690,-10,134,92],[0,730,0,83,63],[0,748,0,2,3]
  ],1,{back,sides:high?36:24,relief:(x,y,s)=>{
    const d=Math.abs(x);
    if(s<0) return s*s*(27*bell(d-77,47)*bell(y-342,85)+18*bell(d-48,44)*bell(y-660,54));
    return s*s*(31*bell(d-76,58)*bell(y-349,39) + 13*bell(d-34,27)*bell(y-454,71)*(.6+.4*Math.cos((y-414)*.145))
      -9*bell(d,11)*bell(y-355,99)+8*bell(d-112,23)*bell(y-423,46));
  }});
  // Brow shelf, eye sockets, snout and the projecting lower mandible.
  const nose=feral?203:spirit?176:166;
  m.loft(head,[
    [0,spirit?58:40,27,2,2,1,0,77],[0,82,39,49,65],[0,110,51,64,76],
    [0,126,60,63,82],[0,139,60,57,71],[0,151,72,49,76],
    [0,164,84,41,69],[0,181,93,33,54],[0,194,88,23,38],[0,208,76,2,2]
  ],1,{back:true,sides:24,relief:(x,y,s)=>s>0 ? s*s*(bell(x,19)*bell(y-155,30)*(nose-145)-12*bell(Math.abs(x)-22,10)*bell(y-141,9)):0});
  if(!spirit) {
    m.loft(jaw,[[0,175,100,26,41],[0,190,108,34,41],[0,205,110,23,40],[0,feral?238:221,125,1,1]],1,{sides:14});
    for(const s of sides) for(let i=0;i<4;i++) {
      const x=6+i*5,z=nose-9-i*2;
      m.loft(head,[[x,162,z,3.2,4,2,x,163],[x,172,z+1,2,3,1,x,171],[x,185+(i===3?8:0),z-3,.1,.1,.1,x,171]],s,{sides:6});
    }
  }
  if(acolyte) {
    // The lesser spirits are cowled, with torn vestments instead of a crown.
    m.loft(head,[[0,32,12,2,3,1,0,640],[0,54,6,53,77,41,0,690],[0,104,14,81,127,67,0,778],
      [0,171,5,80,109,71,0,857],[0,219,-11,98,78,68,0,929],[0,277,-8,138,56,71,0,1016]],1,{sides:16});
    for(const s of sides) m.loft(head,[[52,89,96,18,22,14,23,735],[62,169,87,26,48,23,36,812],
      [82,256,78,28,57,24,33,893],[91,400,66,19,41,14,31,978],[111,535,70,1,1,1,11,1021]],s,{sides:10});
  }
  if(oracle) m.loft(head,[[0,79,41,2,5,1,0,86],[0,96,39,75,81,69],[0,111,37,84,94,77],[0,123,39,76,87,66],[0,132,35,51,65,47]],1,{sides:24});
  if(oracle) m.loft(head,[[0,0,101,1,1],[0,49,94,16,26],[0,91,80,37,50],[0,125,86,26,59],[0,149,137,3,6]],1,{reverse:false});
  if(spirit) {
    m.loft(head,[[0,144,136,17,11],[0,169,158,18,18],[0,205,164,8,13],[0,274,143,.5,1]],1,{sides:10});
    // Cowl falling over the nape; the rear has uninterrupted woven fabric.
    m.loft(neck,[[0,92,9,16,8,13,0,741],[0,136,-12,66,39,60,0,817],[0,220,-39,88,62,79,0,908],
      [0,277,-67,136,67,91,0,1011],[0,325,-114,127,28,87,0,1086],[0,478,-115,2,1,1,0,1297]],1,{sides:20});
  }
  for(const s of sides) {
    // Recurved horns sweep through depth, rather than lying in the face plane.
    if(lord || brute) {
      const profile: Section[]=[[35,104,46,30,36],[58,76,33,46,48],[97,57,0,43,46],[131,67,-37,39,42],
        [158,100,-72,36,38],[186,137,-84,32,34],[224,158,-65,27,29],[256,151,-31,23,24],
        [278,122,2,19,21],[280,82,30,15,16],[266,44,55,10,11],[235,17,69,5,6],[205,9,78,.3,.3]];
      if(brute) for(const row of profile) {
        const [x,y,z,w]=row;
        row[5]=w*.91;row[6]=x;row[7]=y;
        row[0]=x*.74;row[1]=124+(100-y)*.69;row[2]=40+z+x*.43;
        if(kind==='grathul') {row[0]*=1.18;row[3]=w*1.22;row[4]=row[4]!*1.22;}
      }
      // Azhrak's rise straight up and fork at the tip, like a bolt held still.
      if(kind==='azhrak') profile.splice(0,profile.length,
        [35,104,46,30,36],[52,70,38,30,32,27,58,76],[70,24,28,26,27,23,97,57],[84,-38,18,22,22,19,131,67],
        [94,-104,12,17,17,15,158,100],[98,-168,14,12,12,10,186,137],[92,-222,22,7,7,6,224,158],[78,-262,36,.3,.3,.2,256,151]);
      if(kind==='azhrak') m.loft(head,[[90,-120,12,10,10],[124,-150,8,7,7],[150,-196,4,.3,.3]],s,{bend:true,sides:10});
      m.loft(head,profile,s,{bend:true,sides:high?18:12,relief:(x,y,t)=>t*2.7*Math.sin((x+y*.31)*.34)});
    } else if (feral) {
      const k=kind==='ulkra'?1.45:1;
      m.loft(head,[[46,79,12,19*k,19*k],[46+37*k,79-19*k,12-27*k,13*k,15*k],[46+50*k,79-41*k,12-63*k,9*k,9*k],[46+26*k,79-61*k,12-106*k,.3,.3]],s,{bend:true,sides:9});
    } else {
      if(oracle) for(const x of [25,49,78]){
        const y=(x===78?45:19)-(kind==='hielmora'?(x===25?92:x===49?64:30):0);
        m.loft(head,[[x,y,40,.3,.3],[x,80,46,6,10],[x,109,56,13,17],[x*.87,153,73,.3,.3]],s,{sides:9});
      }
      for(let k=0;k<5;k++){
        const y=300+k*33;
        m.loft(chest,[[10,y-9,111,8,7],[48,y+4,108,10,11],[98,y+14,84,9,10],
          [123,y+7,56,8,9],[127,y-7,15,1,2]],s,{bend:true,sides:9});
      }
    }
    const arm=m.joint('arm'+s,chest,192*s,313,0), elbow=m.joint('elbow'+s,arm,287*s,483,7);
    const hand=m.joint('hand'+s,elbow,397*s,666,13);
    const sleeve=(y:number)=>y<378?mix(chest,arm,y,287,45):y<570?mix(arm,elbow,y,483,48):mix(elbow,hand,y,663,36);
    m.loft(sleeve,[
      [166,255,0,3,3],[183,273,-2,52,58],[197,311,-7,78,88],[211,353,-3,71,85],
      [231,388,1,59,69],[248,422,7,61,65],[267,458,10,52,52],[286,481,6,42,45],
      [305,504,6,50,52],[324,537,9,60,57],[346,573,10,49,46],[377,619,14,36,35],
      [399,658,18,30,28],[406,685,26,36,28],[414,716,35,38,25],[422,740,43,27,15],[425,751,48,1,1]
    ],s,{back,sides:high?18:12,relief:(_x,y,t)=>t*t*14*bell(y-413,32)});
    // Four hooked fingers and an opposed thumb, with a different depth per knuckle.
    for(let i=0;i<4;i++){
      const x=416+13*i, z=63-18*i, y=863+(i===1?38:i===2?26:0);
      m.loft(hand,[[x-11,709,z,14,16,6,410+i*8],[x,759,z+10,12,12,7],
        [x+7,806,z+16,11,11,6,Math.min(461,x+5)],[x+5,838,z+25,9,10,6,444],
        [x-5,y-13,z+43,5,6,3,443,852],[x-20,y,z+62,.3,.3,.1,446,859]],s,{sides:8});
    }
    m.loft(hand,[[393,699,45,21,17],[377,732,67,14,16],[367,770,82,12,12,6],[365,793,99,8,9,5],[367,820,118,.1,.1,1,366,797]],s,{sides:9});
    // The pauldrons stay on the clavicle as the upper arm swings underneath.
    const shell=oracle?1.21:brute?1.38:1;
    if(brute) {
      for(let i=0;i<4;i++) {
        const x=143+i*38;
        m.loft(chest,[[x,384,-10,39,66,28,212,359],[x,300,-44,57,102,49,196,308],
          [x+14,258,-68,47,87,35,204,297],[x+48,228,-91,26,59,21,204,275],
          [x+87,113+i*53,-92,1,1,1,195,240]],s,{sides:11});
      }
    }
    m.loft(chest,[[179,250,-5,1,2],[188,265,-2,45,61],[201,297,0,72*shell,95],
      [207,318,0,78*shell,97],[221,342,0,66*shell,89],[243,361,0,45,71],[271,399,0,1,2]],s,{sides:18,back});
    if(!acolyte) for(let i=0;i<3;i++){
      const x=196+i*33;
      m.loft(chest,[[x,306,-13,24,33],[x+6,272,-22,19,22,13,x,278],
        [x+17,235+27*i,-25,10,12,7,192,259],[x+4,kind==='hielmora'?60+i*38:spirit?128+i*42:202+i*39,-55,.3,.3,1,194,244]],s,{sides:10});
    }
    m.loft(chest,[[246,329,-7,23,29],[281,320,-22,15,17,10,272,323],[317,296,-35,.3,.3,1,289,323]],s,{bend:true,sides:9});

    if(acolyte) {
      for(let i=0;i<3;i++) {
        const x=65+i*34;
        m.loft(cloth,[[x,585,28,41,39,33,31,669],[x+12,714,31,69,96,46,23,728],
          [x+36,933,25,58,87,42,35,886],[x+16,1108,-26,33,48,27,23,1032],
          [x+49,1355-i*86,-93,1,1,1,13,1193]],s,{sides:10});
      }
      continue;
    }
    const thigh=m.joint('thigh'+s,pelvis,s*99,666,0), shin=m.joint('shin'+s,thigh,s*169,946,49);
    const foot=m.joint('foot'+s,shin,s*235,1351,-8);
    const leg=(y:number)=>y<790?mix(pelvis,thigh,y,654,56):y<1112?mix(thigh,shin,y,946,62):mix(shin,foot,y,1351,42);
    m.loft(leg,[
      [90,592,-16,5,5],[98,623,-16,66,71],[110,684,-5,81,94],[125,743,9,80,96],
      [141,792,31,79,92],[152,839,43,69,76],[164,891,45,56,58],[172,932,53,50,57],
      [178,959,48,49,49],[190,993,35,64,63],[200,1046,13,66,71],[204,1089,1,58,65],
      [214,1140,-2,42,51],[227,1203,-10,32,42],[234,1253,-13,36,44],[242,1293,-12,44,49],
      [239,1340,-6,34,43],[245,1389,13,44,62],[248,1426,37,49,89],[251,1482,47,55,102],[252,1507,41,1,4]
    ],s,{back,sides:high?20:12,relief:(x,y,t)=>13*t*bell(x-135,39)*bell(y-778,91)});
    const toes=spirit||feral?4:2;
    for(let i=0;i<toes;i++){
      const w=65/toes, x=258+w*(2*i-toes+1);
      m.loft(foot,[[x,1416,68,2,3,2,257],[x,1449,78,w,84,w*.78,x],[x,1493,96,w*1.07,97,w*.87,x],
        [x,1516,100,w,96,w*.78,x,1502],[x,1518,117,.2,.3,1,x,1505]],s,{sides:10});
    }
  }
  // The later lords carry a silhouette of their own on the same body plan:
  // basalt fins down Grathul's back, Ulkra's quill mane, Azhrak's storm crest.
  const spike=(y:number,x:number,z:number,w:number,rise:number,reach:number,s:number)=>
    m.loft(torso,[[x,y,z,w,w*.9],[x+6,y-rise*.45,z-reach*.45,w*.62,w*.58],[x+12,y-rise,z-reach,.3,.3]],s,{sides:9});
  if(kind==='grathul') for(const s of sides) for(let k=0;k<5;k++) spike(292+k*52,34+k*4,-82+k*6,26-k*2.5,96-k*9,92-k*7,s);
  if(kind==='ulkra') for(const s of sides) for(let k=0;k<7;k++) spike(214+k*40,16+k*7,-66-k*2,15-k,78-k*4,96-k*5,s);
  if(kind==='azhrak') for(let k=0;k<3;k++)
    m.loft(head,[[0,70+k*24,6-k*20,10,15],[0,40+k*22,-18-k*24,6,9],[0,-12+k*30,-44-k*30,.3,.3]],1,{sides:8});
  // Separate front and rear panels with fluted folds and ragged hems.
  for(const f of sides) {
    const hem=feral?1012:spirit?1442:1287;
    m.loft((y)=>mix(pelvis,cloth,y,638,64),[[0,555,f*78,75,12],[0,611,f*103,90,14],
      [0,719,f*123,93,14],[0,849,f*132,77,11],[0,hem-112,f*123,44,9,29],[0,hem-24,f*132,14,7,6],[0,hem,f*123,1,2,1,0,hem-52]],1,
      {sides:24,relief:(x,y)=>9*Math.cos(x*.15)*MathUtils.smoothstep(y,600,840)});
  }
  return m.bake();
}
