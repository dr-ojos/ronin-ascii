import * as T from 'three';
import type { LegendaryWeapon } from './legendary';
import { relief, type Knot } from './calamity-metal';

const iron=0x353340, black=0x15151e, silver=0xd2d9df, bone=0xeed7ad, bronze=0x895336;
const sides=[-1,1];
export function calamityModel(w:LegendaryWeapon, base:number, span:number) {
  const {add,rod,torus,gem,sweep,rib,rotor,build}=relief(w.id,base);
  const id=w.legend, pole=id==='storm'||id==='winter', dual=id==='serpent';
  const cold=pole||id==='void';
  const trim=cold ? 0xc0cddd : 0xd9a75a, shade=cold ? 0x59617d : bronze;
  const light=w.glow, hot=w.fx.hot;
  const body=new T.Color(w.steel).lerp(new T.Color(light),.105).getHex();
  const line=(path:Knot[],x:number,c=light,smooth=0)=>rib(c,path,2,x,smooth,true);
  function blade(path:Knot[],h:number,alloy=body,edge=silver,back=shade) {
    // A bright cutting plane, recessed channel, central arris and heavy spine.
    sweep(path,[[-1,0,edge],[-.92,.23,silver],[-.67,.61,black],[-.6,.52,alloy],
      [-.14,1,alloy],[.31,.85,black],[.39,.61,back],[.72,.87,iron],[1,0,iron],
      [.72,-.87,back],[.39,-.61,black],[.31,-.85,alloy],[-.14,-1,alloy],
      [-.6,-.52,black],[-.67,-.61,silver],[-.92,-.23,edge]],h);
  }
  // Wrapped leather between chased ferrules. The long staves carry a second grip.
  const rear=(pole ? -940 : dual ? -95 : -238)-base, end=id==='winter'?span*.49:0;
  const r=dual?16:pole?19:21;
  rod(black,rear,end,r);
  function cuff(z:number,radius:number,len:number) {
    rod(shade,z-len,z,radius,radius+4);
    rod(iron,z-len*.83,z-len*.16,radius+2,radius+5);
    for (const d of [-len,-len*.23,0]) rod(trim,z+d-3,z+d+2,radius+5);
    for(let i=0;i<6;i++) add(new T.OctahedronGeometry(1).scale(4,5,len*.34)
      .translate(radius+4,0,z-len*.51).rotateZ(i*Math.PI/3),trim);
  }
  const wrapStart=pole ? -base-165 : rear+37, wrapEnd=pole ? 345-base : -42;
  rod(id==='war'?0x922e22:0x452d30,wrapStart,wrapEnd,r+1,r+1,'hide');
  for(let a=wrapStart+10;a<wrapEnd-6;a+=dual?18:23) {
    add(new T.TorusGeometry(r,3.1,4,12).rotateY(.43).translate(0,0,a),black,'hide');
    add(new T.TorusGeometry(r+1,1.4,4,12).rotateY(-.43).translate(0,0,a),shade);
  }
  cuff(rear+38,r+1,39); cuff(end-6,r+5,44);
  if(pole) {
    cuff(wrapStart,r,47); cuff(wrapEnd+47,r,47);
    for(const [a,b] of [[rear+38,wrapStart-47],[wrapEnd+47,end-50]]) {
      for(let i=0;i<6;i++) add(new T.CylinderGeometry(4,4,b-a,5).rotateX(Math.PI/2)
        .translate(0,r,(a+b)/2).rotateZ(i*Math.PI/3),i%2?shade:body);
      for(const z of [a+52,b-62]) {
        rod(trim,z-6,z+12,r+6); rod(light,z,z+6,r+7,r+7,'enamel');
      }
    }
    blade([[rear-137,0,0],[rear-45,0,41],[rear,0,22]],17,body,silver,trim);
    line([[rear-116,0,0],[rear-43,0,7],[rear-12,0,0]],17);
  } else {
    const size=dual?24:34;
    gem(shade,rear-14,0,0,size*1.2,size*1.5,size);
    gem(body,rear-15,0,0,size,size*1.43,size+4);
    for(const s of sides) rib(trim,[[rear+14,s*r,5],[rear-20,s*size,7],[rear-size*2,0,0]],9,0,9);
    gem(light,rear-15,0,size+1,8,15,5,true);
  }

  switch(id) {
    case 'eclipse': {
      // A lunar sickle. Bone crescents curl around a dark solar disc.
      blade([[0,0,65],[116,0,91],[224,1,76],[335,4,70],[468,9,65],[614,16,62],
        [727,23,63],[801,31,68],[893,46,74],[983,61,73],[1093,82,64],
        [1190,105,52],[1275,131,31],[span,156,0]],22,0x792637,0xf9d4b4,0x9b5745);
      line([[38,0,12],[239,-11,8],[485,-5,4],[716,6,7],[914,23,9],[1140,76,4],[1300,137,0]],22,light,32);
      for(let i=0;i<3;i++){
        const z=78+i*186, y=55+i*5;
        rib(iron,[[z-53,y-31,41],[z+15,y+54,34],[z+87,y+96,16],[z+153,y+104,0]],29,0,13);
        rib(bone,[[z-46,y-22,19],[z+14,y+58,24],[z+79,y+93,11],[z+153,y+104,0]],11,24,13);
        rib(bronze,[[z,y,10],[z+21,y+38,5],[z+91,y+91,0]],8,32,9);
        line([[z+10,y-24,2],[z+66,y-4,5],[z+108,y+19,0]],23);
      }
      for(const s of sides) {
        rib(shade,[[85,s*59,43],[-11,s*102,42],[-45,s*151,25],[-32,s*208,12],[18,s*246,0]],31,0,18);
        rib(bone,[[89,s*61,17],[10,s*103,27],[-32,s*155,17],[-24,s*207,9],[18,s*246,0]],14,26,18);
        rib(trim,[[-43,s*36,18],[24,s*98,16],[127,s*92,11],[208,s*43,0]],10,31,16);
        for(let i=0;i<4;i++) gem(trim,204+i*39,s*(33-i*3),22,7-i,16,5);
      }
      gem(iron,32,0,0,114,134,55);
      torus(trim,32,0,36,83,9); torus(light,32,0,47,67,6,true);
      add(new T.SphereGeometry(61,24,14).scale(1.13,1,1).translate(0,0,32),black);
      rotor(32,62,13,61,light);
      break;
    }
    case 'storm': {
      // Two swept wings frame a broken lightning bolt and a long silver point.
      for(const s of sides) {
        blade([[0,s*19,22],[106,s*56,49],[214,s*65,42],[313,s*67,25],[366,s*65,36],
          [462,s*46,27],[602,s*21,14],[span,0,0]],21,0x375796,silver,trim);
        rib(shade,[[5,s*28,17],[65,s*124,34],[132,s*186,26],[213,s*218,12],[336,s*233,0]],24,0,15);
        for(let i=0;i<3;i++) {
          const z=58+56*i,y=105+i*36;
          rib(i===1?body:silver,[[z,s*y,22],[z+84,s*(y+26),22],[z+147,s*(y+17),12],[462-i*41,s*(y+9),0]],16,0,11);
          line([[z,s*y,0],[z+87,s*(y+28),5],[415-i*33,s*(y+11),0]],16,light,10);
        }
        rib(trim,[[-65,s*23,0],[9,s*61,15],[81,s*94,11],[210,s*77,0]],14,24,10);
        line([[83,s*53,6],[221,s*59,6],[318,s*55,2],[367,s*62,6],[576,s*27,0]],21);
      }
      const bolt:Knot[]=[[42,0,6],[160,-21,12],[234,18,6],[257,-12,7],[338,10,8],[401,-9,3],[642,0,0]];
      rib(light,bolt,8,0,0,true); line(bolt.map(([z,y,r])=>[z,y,r*.48]),8,hot);
      gem(shade,49,0,0,69,99,48); gem(light,49,0,44,37,77,14,true);
      torus(trim,49,0,43,50,6); rotor(49,58,4,47,hot);
      break;
    }
    case 'forge': {
      // A split basalt slab. The magma is recessed beneath overlapping cast ribs.
      blade([[0,0,99],[130,0,125],[286,-7,119],[445,-10,127],[668,-12,142],[751,-12,141],
        [769,-2,127],[787,-12,145],[909,-9,157],[969,-8,143],[span,0,0]],34,0x4e3030,0xd8aa83,iron);
      rib(black,[[0,0,70],[322,0,65],[805,-4,94],[989,-6,72],[1060,0,0]],37);
      const magma:Knot[]=[[0,0,37],[138,13,22],[208,-9,35],[283,9,41],[321,-3,28],[406,8,42],
        [484,-13,25],[540,3,47],[595,1,34],[706,5,50],[761,-12,48],[817,0,39],[907,-14,66],
        [954,-5,36],[995,-12,33],[1045,0,0]];
      line(magma,37,0xff3c08);
      line(magma.map(([z,y,r],i)=>[z,y*.64,r*(i%3===1?.13:.51)]),40,0xffa119);
      line(magma.map(([z,y,r],i)=>[z,y*.48,r*(i%2?.14:.03)]),43,0xffef8c);
      for(let i=0;i<5;i++) {
        const z=113+i*154;
        const brace:Knot[]=[[z,-87-i*6,21],[z+68,-45,32],[z+78,39,38],[z+42,113+i*6,41],[z-13,161+i*6,0]];
        rib(iron,brace,37);
        rib(iron,brace,18,44);
        rib(bronze,[[z,-87-i*6,4],[z+64,-41,11],[z+73,41,14],[z+38,108+i*6,17],[z-13,161+i*6,0]],9,58);
        for(const y of [-55,74]) gem(trim,z+56,y,65,11,12,9);
        line([[z+92,-24,5],[z+120,-61,4],[z+107,-77,3],[z+149,-108-i*6,0]],32);
        line([[z+128,18,6],[z+107,59,3],[z+139,68,3],[z+112,112+i*6,0]],31);
        rib(shade,[[z-36,70,14],[z-23,123+i*6,19],[z-66,185+i*6,0]],17);
      }
      for(const s of sides) {
        rib(iron,[[91,s*37,48],[9,s*143,44],[-74,s*165,35],[-149,s*132,0]],41);
        rib(trim,[[89,s*68,12],[10,s*156,15],[-70,s*183,12],[-149,s*132,0]],9,37);
      }
      gem(shade,28,0,0,135,158,74); torus(iron,28,0,49,93,19);
      torus(trim,28,0,65,86,6); torus(light,28,0,69,66,10,true);
      gem(0xff9f18,28,0,70,49,49,12,true); rotor(28,85,8,84,black);
      gem(0xffef8c,28,0,84,19,25,5,true);
      break;
    }
    case 'winter': {
      // A suspended snow crystal inside an open reliquary of silver and blue ice.
      const z=span-231;
      for(const s of sides) {
        rib(body,[[337,s*18,21],[423,s*122,35],[520,s*194,30],[655,s*201,29],
          [755,s*148,16],[817,s*63,0]],28,0,22);
        rib(silver,[[345,s*16,12],[427,s*128,20],[519,s*211,9],[655,s*219,11],
          [765,s*148,8],[817,s*63,0]],14,21,22);
        line([[371,s*39,0],[461,s*156,7],[574,s*190,4],[728,s*153,0]],28,light,18);
        for(let i=0;i<3;i++) {
          const a=359+i*61,b=44+i*49;
          blade([[a,s*b,11],[a+27,s*(b+61),28],[a+66,s*(b+93),15],[a+125,s*(b+135),0]],
            21,0x699bec,0xc3efff,0x9ccfee);
          line([[a,s*b,1],[a+29,s*(b+59),6],[a+125,s*(b+135),0]],21);
        }
        rib(trim,[[721,s*164,0],[734,s*84,12],[786,s*51,16],[span,0,0]],15,0,15);
        rib(shade,[[190,s*29,0],[322,s*36,14],[392,s*68,17],[428,s*147,0]],20,0,12);
        gem(light,407,s*95,24,13,20,6,true);
      }
      torus(shade,z,0,0,158,10); torus(silver,z,0,0,143,5);
      torus(light,z,0,0,134,2,true);
      for(let i=0;i<12;i++) {
        const a=2*Math.PI*i/12;
        add(new T.OctahedronGeometry(1).scale(13,12,i%3?19:32).translate(0,0,151)
          .rotateX(a).translate(0,0,z),i%3?trim:body);
      }
      gem(body,z,0,0,67,105,45); gem(light,z,0,32,42,76,18,true);
      gem(silver,span-44,0,0,27,44,22); rotor(z,51,6,128,hot,true);
      break;
    }
    case 'serpent': {
      // Four recurved fangs per blade. A scaled jade spine wraps the slit pupil.
      blade([[0,0,41],[85,-6,53],[156,-10,59],[227,-16,60],[313,-18,60],
        [399,-9,54],[476,10,51],[544,39,36],[589,75,19],[span,112,0]],18,0x20594c,0xe0f5c8,0x84b990);
      line([[22,-9,6],[195,-27,4],[333,-34,6],[465,-10,4],[571,64,0]],17,light,21);
      for(let i=0;i<4;i++) {
        const z=56+i*104,y=32+i*2;
        rib(shade,[[z,y-12,27],[z+14,y+37,28],[z+60,y+72,14],[z+117,y+78,0]],21,0,13);
        rib(bone,[[z,y,12],[z+20,y+39,17],[z+64,y+68,10],[z+117,y+78,0]],10,16,13);
        for(let j=0;j<3;j++) {
          const a=z+j*31;
          rib(j===0?trim:0x57a57d,[[a,y-2,9],[a+21,y-21,12],[a+64,y-35,0]],6,19,7);
        }
      }
      for(const s of sides) {
        rib(trim,[[-29,s*21,14],[18,s*66,22],[75,s*85,15],[148,s*78,0]],13,0,12);
        rib(body,[[-60,0,9],[17,s*46,24],[95,s*29,20],[173,0,0]],19,20,12);
        rib(trim,[[-28,0,2],[28,s*30,6],[79,s*20,5],[129,0,0]],5,37,12);
      }
      gem(black,37,0,0,46,90,43); gem(light,37,0,41,23,58,6,true);
      gem(black,37,0,48,22,7,6); rotor(37,55,4,19,hot);
      break;
    }
    case 'war': {
      // A cathedral spire between gilt pinions, with two torn vermilion pennants.
      blade([[0,0,87],[130,0,114],[238,0,93],[338,0,82],[703,0,61],[795,0,81],
        [848,0,109],[904,0,91],[1021,0,47],[span,0,0]],24,0x863126,silver,trim);
      for(const s of sides) {
        rib(trim,[[51,s*58,7],[265,s*51,13],[678,s*31,6],[835,s*71,9],[span,0,0]],6,20);
        line([[202,s*33,0],[319,s*32,4],[695,s*15,3],[852,s*51,5],[1060,s*14,0]],25);
        rib(0x9e2326,[[-271,s*179,0],[-213,s*139,19],[-122,s*154,26],[-47,s*144,20],[19,s*89,12]],8,0,16);
        rib(0xb83122,[[-206,s*101,0],[-158,s*124,13],[-56,s*113,10],[24,s*75,9]],6,0,12);
        rib(shade,[[40,s*17,35],[-21,s*101,37],[-39,s*194,26],[8,s*272,0]],28,0,14);
        for(let i=0;i<5;i++) {
          const a=i*43,b=254-i*39;
          rib(trim,[[4,s*35,6],[a+11,s*(b*.61),25],[a+39,s*(b*.84),19],[a+92,s*b,0]],17,19,13);
          rib(i%2?shade:bone,[[a,s*(b*.45),1],[a+24,s*(b*.75),8],[a+92,s*b,0]],5,35,10);
        }
      }
      rib(trim,[[82,0,6],[253,0,23],[721,0,11],[844,0,22],[1081,0,0]],10,24);
      line([[108,0,4],[272,0,9],[711,0,3],[845,0,11],[1047,0,0]],34,hot);
      for(let i=0;i<6;i++) gem(0x85211c,304+i*67,0,37,9-i*.8,18,4);
      gem(trim,44,0,0,116,153,60); gem(0x81211d,44,0,0,98,138,74);
      torus(trim,44,0,58,72,9); gem(light,44,0,71,52,68,11,true); rotor(44,85,8,63,hot);
      break;
    }
    case 'void': {
      // Jagged fracture planes, floating splinters and a narrow continuous energy thread.
      line([[0,0,6],[225,-8,4],[410,6,3],[638,-3,5],[802,5,3],[span,0,0]],0);
      const cuts=[0,196,324,526,639,825,span];
      for(let i=0;i<cuts.length-1;i++) {
        const a=cuts[i], b=cuts[i+1], s=i%2?1:-1, last=i===5;
        const path:Knot[]=[[a,s*32,9],[a+27,s*5,48],[a+49,0,61],
          [b-52,0,last?23:56],[b-27,-s*6,last?12:43],[b-(last?0:7),last?0:-s*39,0]];
        blade(path,21,0x353258,0x89daef,0x6749a6);
        line([[a,s*32,0],[a+32,s*21,5],[a+46,-s*17,3],[a+65,-s*29,0]],21);
        line([[a+21,-36,0],[a+52,-52,6],[b-44,last?-14:-45,4],[b-7,last?0:-s*39,0]],14);
        if(!last) {
          gem(0x635992,b,68,0,13,39,11);
          gem(light,b-21,88,0,4,16,4,true);
          gem(0x645198,b-9,-64,0,9,23,9);
        }
      }
      for(const s of sides) {
        rib(iron,[[-49,s*17,21],[-13,s*115,42],[38,s*160,34],[147,s*141,18],[243,s*92,0]],33);
        rib(0x777192,[[-24,s*68,7],[30,s*162,19],[116,s*153,12],[243,s*92,0]],12,27);
        line([[-22,s*46,2],[-2,s*115,6],[40,s*146,5],[183,s*121,0]],34);
        rib(shade,[[15,s*36,17],[76,s*97,20],[156,s*81,0]],20,20);
      }
      gem(black,19,0,0,95,118,58); torus(0x7255bb,19,0,42,69,8);
      torus(light,19,0,46,55,4,true); gem(0x42257d,19,0,52,31,51,11);
      rotor(19,64,5,48,light);
      break;
    }
  }
  return build();
}
