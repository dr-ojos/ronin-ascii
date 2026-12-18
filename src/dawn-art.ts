// The reliquaries of the Dawn forge. Draw in the broadside plane, then turn to the avatar's local +Z.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Design } from './dawn-catalogue';
import { dawnPalette } from './dawn-materials';

type Path = [number,number][];
type Mat = T.MeshStandardMaterial;
const tau=Math.PI*2;
export function dawnModel({family:f,core,rune}:Design) {
  const m=dawnPalette(core), group=new T.Group(), buckets=new Map<Mat,T.BufferGeometry[]>();
  const add=(g:T.BufferGeometry,mat:Mat)=>{
    const geo=g.index ? g.toNonIndexed() : g;
    const p=geo.attributes.position, uv=geo.attributes.uv, normals=geo.attributes.normal;
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      uv.setXY(i,(p.getX(i)+(Math.abs(normals.getX(i))>.7?z:0))*3.1,
        (p.getY(i)+(Math.abs(normals.getY(i))>.7?z:0))*3.1);
    }
    if (!buckets.has(mat)) buckets.set(mat,[]);
    buckets.get(mat)!.push(geo);
  };
  // Layered chased relief, mirrored onto the reverse face.
  function relief(path:Path,mat:Mat,depth:number,bevel=.003,z=0) {
    const shape=new T.Shape(path.map(([x,y])=>new T.Vector2(x,y)));
    const geo=new T.ExtrudeGeometry(shape,{depth:depth*2,bevelThickness:bevel,
      bevelSize:bevel,bevelSegments:1,steps:1}).translate(0,0,z-depth);
    if(z) add(geo.clone().translate(0,0,-2*z),mat);
    add(geo,mat);
  }
  function line(points:Path,z:number,r:number,mat:Mat) {
    for(const s of [-1,1]) {
      const path=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,z*s)));
      add(new T.TubeGeometry(path,Math.max(6,points.length*3),r,5,false),mat);
    }
  }
  function spindle(a:number,b:number,r:number,mat:Mat,end=r) {
    add(new T.CylinderGeometry(end,r,b-a,14).rotateZ(-Math.PI/2).translate((a+b)/2,0,0),mat);
  }
  function ring(x:number,y:number,z:number,r:number,d:number,mat:Mat,arc=tau,start=0) {
    const geo=new T.TorusGeometry(r,d,6,Math.ceil(32*arc/tau),arc).rotateZ(start).translate(x,y,z);
    if(z) add(geo.clone().translate(0,0,-2*z),mat);
    add(geo,mat);
  }
  function stone(x:number,y:number,z:number,r:number,mat:Mat,ratio=1) {
    const geo=new T.IcosahedronGeometry(r,0).scale(ratio,1,.77).translate(x,y,z);
    if(z) add(geo.clone().translate(0,0,-2*z),mat);
    add(geo,mat);
  }
  function shaft(a:number,b:number,rad:number) {
    spindle(a,b,rad,m.ebony);
    const count=Math.ceil((b-a)/.17);
    for(let i=0;i<count;i++){
      const x=a+(b-a)*i/count;
      if(x<.32) spindle(x,x+(b-a)/count,rad*1.08,m.wrap);
      spindle(x,x+.022,rad*1.26,m.patina);
      for(const d of [0,.019]) spindle(x+d,x+d+.004,rad*1.31,m.gilt);
      if(x>=.32) for(const s of [-1,1]) line([[x,s*rad*.4],[x+.06,s*rad*.7],[x+.13,0]],rad*.82,.0028,m.gilt);
    }
    const lo=Math.max(a,-.26), hi=Math.min(b,.29);
    for(let i=0;i<2;i++){
      const pts=Array.from({length:91},(_,j)=>{
        const t=j/90,theta=t*tau*9*(i?1:-1);
        return new T.Vector3(lo+(hi-lo)*t,Math.sin(theta)*rad*1.1,Math.cos(theta)*rad*1.1);
      });
      add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),96,.0033,5),i?m.patina:m.ebony);
    }
    spindle(a-.05,a,rad*.62,m.gilt,rad*1.4);
    stone(a-.05,0,0,rad*1.32,m.steel,1.48);
    stone(a-.062,0,rad,.009,m.gem);
  }
  function wings(x:number,y:number,s:number,k:number,z:number) {
    // Nested barbs form the heraldic wings surrounding the core.
    for(let i=0;i<4;i++){
      const u=x-i*k*.025,v=y+s*k*i*.026;
      const pt=(a:number,b:number):[number,number]=>[u+k*a,v+s*k*b];
      relief([pt(-.054,0),pt(.006,-.03),pt(.132-.018*i,.026),pt(.192-.02*i,.082),
        pt(.09-.015*i,.054),pt(.016,.047)],i%2?m.patina:m.steel,.005,.004,z+i*.004);
      line([pt(-.05,0),pt(.026,.024),pt(.092-.012*i,.034),pt(.181-.02*i,.077)],z+.01+i*.004,.004*k,m.gilt);
    }
  }
  function rose(x:number,y:number,z:number,k:number) {
    const at=(a:number,b:number):[number,number]=>[x+k*a,y+k*b];
    const star:Path=[];
    for(let j=0;j<24;j++){
      const a=tau*j/24,r=j%2?.059:j%6===0?.109:.078;
      star.push(at(Math.cos(a)*r,Math.sin(a)*r));
    }
    relief(star,m.patina,.007,.003,z);
    ring(x,y,z+.01,.056*k,.007*k,m.gilt);
    for(let j=0;j<12;j++){
      const a=tau*(j+.5)/12;
      stone(...at(Math.cos(a)*.053,Math.sin(a)*.053),z+.016,.005*k,j%3===0?m.light:m.ebony);
    }
    stone(x,y,z+.012,.045*k,m.gem,1.06);
    // Four different luminous sigils on the crown of the stone.
    const marks:Path[]=[
      [at(-.024,0),at(0,.019),at(.024,0),at(0,-.019),at(-.024,0)],
      [at(-.021,.014),at(.013,.017),at(.021,-.011),at(-.012,-.015),at(-.012,.002),at(.005,.002)],
      [at(-.025,-.01),at(-.015,.011),at(0,0),at(.013,-.013),at(.025,.01)],
      [at(-.022,.015),at(-.018,-.013),at(.018,-.013),at(.022,.015),at(.01,0),at(0,.021),at(-.01,0),at(-.022,.015)]
    ];
    line(marks[rune],z+.014+.033*k,.003*k,m.light);
    for (const side of [-1,1]) {
      const p=(a:number,b:number)=>at(a,side*b);
      switch(core.id){
        case 'lobo':
          relief([p(-.066,.016),p(-.045,.056),p(.012,.082),p(.113,.069),p(.039,.059),p(-.019,.026)],m.horn,.007,.003,z+.006);
          break;
        case 'velo':
          for(let i=0;i<3;i++) line([p(-.08,.02),p(-.024,.073+i*.012),p(.06,.074+i*.007),p(.15,.025)],z+i*.003,.0026,m.gilt);
          break;
        case 'cristal':
          for(let i=0;i<3;i++) stone(...p(-.055+.042*i,.07+i%2*.02),z,.019*k,m.gem,1.66);
          break;
        case 'onice':
          ring(...p(0,.061),z,.046*k,.009*k,m.gilt);
          stone(...p(0,.085),z+.005,.018*k,m.ebony);
          break;
        case 'obsidiana':
          for(let i=0;i<3;i++) {
            const u=-.085+i*.05;
            relief([p(u,.04),p(u+.05,.05),p(u+.096,.123-i*.013),p(u+.05,.094)],m.ebony,.01,.003,z);
            line([p(u+.009,.047),p(u+.046,.064),p(u+.084,.11-i*.013)],z+.014,.003,m.gem);
          }
      }
    }
  }
  // Tapered surfaces with a bright broken bevel, a dark central channel and a raised ridge.
  function leaf(spine:[number,number,number][],d:number,etched=true) {
    const tri=(a:number[],b:number[],c:number[],mat:Mat)=>{
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c],3));
      g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(6),2));
      g.computeVertexNormals(); add(g,mat);
    };
    const stops=[-1,-.78,-.34,-.23,0,.23,.34,.78,1], heights=[.01,.74,1,.82,1.1,.82,1,.74,.01];
    const mats=[m.edge,m.steel,m.gilt,m.ebony,m.ebony,m.gilt,m.steel,m.edge];
    for(const s of [-1,1]) for(let i=0;i<spine.length-1;i++){
      const pt=(i:number,j:number)=>{
        const [x,y,w]=spine[i];
        return [x,y+stops[j]*w,s*heights[j]*Math.min(d,w*.54)];
      };
      for(let j=0;j<8;j++){
        const A=pt(i,j),B=pt(i+1,j),C=pt(i+1,j+1),D=pt(i,j+1);
        tri(A,s>0?B:C,s>0?C:B,mats[j]); tri(A,s>0?C:D,s>0?D:C,mats[j]);
      }
    }
    if(!etched) return;
    for(let i=1;i<spine.length-1;i++){
      const [x,y,w]=spine[i];
      if(w<.035 || x+w*.56>spine[spine.length-1][0]) continue;
      for(const s of [-1,1]){
        const p=(a:number,b:number):[number,number]=>[x+a*w,y+b*s*w];
        line([p(-.54,.31),p(-.04,.59),p(.43,.46),p(.08,.3)],d+.0005,.0023,m.gilt);
        stone(...p(.08,.5),d,.004,m.patina);
      }
      stone(x,y,d*1.12,.005,m.gem,2.4);
    }
  }
  const tip=f.tip;
  switch(f.id){
    case 'katana': case 'odachi': case 'gemelas': case 'mandoble': case 'cuchillon': case 'estoque': {
      const twin=f.id==='gemelas', slim=f.id==='estoque', great=f.id==='mandoble', giant=f.id==='cuchillon';
      const base=twin?.1:slim?.138:.18, curve=great||slim?0:twin?.103:f.id==='odachi'?.15:.067;
      const width=slim?.028:twin?.065:great?.109:giant?.147:f.id==='odachi'?.064:.049;
      const d=slim?.011:great||giant?.029:.019;
      shaft(twin?-.108:f.id==='odachi'?-.28:-.18,base,slim||twin?.019:.025);
      const shape:[number,number,number][]=[];
      for(let i=0;i<=13;i++){
        const t=i/13, flare=giant?(i===12?1.28:i%3===1?.86:1):great?(i===2?1.16:i===3?.65:i===10?.92:.81):twin?1+.32*Math.sin(t*3):1-t*.46;
        shape.push([base+t*(tip-base),curve*t*t+(giant&&i===13?.086:0),i===13?.0001:width*flare]);
      }
      leaf(shape,d);
      const k=slim?.68:twin?.62:great||giant?1.18:.82;
      for(const s of [-1,1]){
        wings(base+.029,0,s,k,d+.004);
        if(great||giant||f.id==='odachi'){
          line([[base-.04,0],[base-.063,s*.097],[base-.115,s*.17],[base-.09,s*.218]],.008,.011,m.gilt);
          stone(base-.092,s*.215,0,.017,m.gem);
        }
        if(slim) {
          line([[.138,0],[.123,s*.085],[.058,s*.135],[-.023,s*.136],[-.089,s*.11]],.008,.008,m.gilt);
          line([[-.18,0],[-.148,s*.078],[-.074,s*.113],[.116,s*.104],[.192,0]],.015,.006,m.patina);
        }
      }
      rose(base+.03,0,d+.031,k);
      break;
    }
    case 'lanza':
      shaft(-.9,.97,.026);
      leaf([[.81,0,.025],[.93,0,.12],[1.05,0,.075],[1.145,0,.091],[1.26,0,.058],[1.39,0,.034],[tip,0,.0001]],.024);
      for(const s of [-1,1]){
        wings(.919,0,s,1,.031);
        line([[.72,0],[.94,s*.131],[1.03,s*.134],[1.24,s*.097]],.005,.009,m.gilt);
        stone(1.206,s*.103,0,.018,m.edge,3.1);
      }
      rose(.96,0,.063,1);
      break;
    case 'baculo':
      shaft(-.82,.85,.026);
      for(const s of [-1,1]){
        wings(.805,0,s,1,.023);
        line([[.667,0],[.87,s*.14],[1.065,s*.18],[1.208,s*.108]],0,.016,m.gilt);
        stone(1.166,s*.137,0,.036,m.horn,1.61);
        ring(.865,s*.149,0,.044,.006,m.patina);
      }
      for(let i=0;i<3;i++) ring(1.035,0,0,.116+i*.018,.005,i===1?m.steel:m.gilt);
      rose(1.035,0,.01,.96);
      stone(tip-.043,0,0,.031,m.gem,1.55);
      break;
    case 'hacha':
      shaft(-.28,1.106,.032);
      for(const s of [-1,1]) {
        const arc:Path=[[.76,.03],[.704,.168],[.58,.269],[.817,.353],[.986,.361],[1.121,.321],[1.22,.235],
          [1.107,.248],[1.044,.159],[1.125,.075],[1.053,.016]];
        const path=(k:number)=>arc.map(([x,y]):[number,number]=>[.93+(x-.93)*k,s*(.15+(y-.15)*k)]);
        relief(path(1),m.edge,.008,.006);
        relief(path(.89),m.steel,.019,.009);
        relief(path(.74),m.gilt,.029,.004);
        relief(path(.69),m.ebony,.033,.002);
        for(let j=0;j<5;j++){
          const x=.776+.055*j;
          line([[x-.04,s*.246],[x+.025,s*.268],[x+.042,s*.212],[.928,s*.124]],.039,.004,m.gilt);
          stone(x,s*.278,.039,.007,m.gem);
        }
        wings(.867,s*.064,s,1,.048);
      }
      stone(1.127,0,0,.051,m.edge,2.26);
      rose(.93,0,.084,1.37);
      break;
    case 'martillo':
      shaft(-.28,.996,.034);
      for(const s of [-1,1]) {
        const block=(a:number,b:number,width:number,mat:Mat,depth:number)=>{
          const l=.886-width,r=.886+width;
          relief([[l,s*a],[r,s*a],[r-.012,s*b],[l+.012,s*b]],mat,depth,.012);
        };
        block(-.01,.22,.157,m.steel,.101);
        block(.17,.204,.183,m.patina,.115);
        block(.203,.228,.187,m.gilt,.12);
        block(.234,.298,.183,m.ebony,.114);
        block(.29,.334,.198,m.edge,.129);
        for(let i=0;i<5;i++){
          const x=.76+i*.062;
          stone(x,s*.26,.116,.019,m.gilt);
          relief([[x-.019,s*.143],[x,s*.053],[x+.019,s*.143]],m.gilt,.007,.003,.117);
        }
        wings(.867,0,s,1,.12);
      }
      rose(.889,0,.164,1.39);
      break;
    case 'guadana': {
      shaft(-.76,1.24,.028);
      const arc:Path=[[.989,-.139],[1.178,-.149],[1.32,-.018],[1.411,.241],[1.391,.501],[1.295,.726],[1.119,.929],
        [1.26,.64],[1.259,.409],[1.18,.232],[1.021,.119],[.926,.123],[1.018,.03]];
      for(const [i,mat] of [m.edge,m.steel,m.gilt,m.ebony].entries()){
        const path:Path=arc.map(([x,y])=>[x+(1.34-x)*i*.12,y*(1-i*.052)]);
        relief(path,mat,.006+i*.007,.004);
      }
      for(let i=0;i<6;i++){
        const t=i*.078;
        line([[1.222+t*.33,.11+t],[1.307+t*.15,.09+t],[1.357,.13+t]],.034,.004,m.gilt);
      }
      stone(1.27,0,0,.062,m.edge,3.25);
      wings(1.08,0,-1,1.26,.04); wings(1.09,0,1,1,.04);
      rose(1.125,0,.073,1.29);
      break;
    }
    case 'maza':
      shaft(-.223,.944,.032);
      for(let i=0;i<12;i++){
        const a=tau*i/12, u=Math.cos(a), v=Math.sin(a);
        const p=(r:number):[number,number]=>[.864+r*u,r*v];
        const [x,y]=p(.185);
        relief([p(.21),[x-.039*v,y+.039*u],p(.305),[x+.039*v,y-.039*u]],m.edge,.017,.005);
        stone(...p(.176),.048,.028,m.patina);
      }
      add(new T.DodecahedronGeometry(.199,1).translate(.864,0,0),m.steel);
      ring(.864,0,.134,.143,.013,m.gilt);
      rose(.864,0,.197,1.52);
      break;
    case 'tridente':
      shaft(-.94,1.17,.029);
      for(const s of [-1,1]){
        const fork:Path=[[.897,0],[1.032,.104],[1.113,.184],[1.506,.188],[1.586,.134],[1.46,.24],
          [1.469,.201],[1.077,.216],[.926,.134]];
        relief(fork.map(([x,y])=>[x,y*s]),m.edge,.017,.008);
        line([[.917,.077*s],[1.087,.195*s],[1.359,.195*s]],.027,.007,m.gilt);
        stone(1.353,.195*s,0,.03,m.gem,2.25);
      }
      leaf([[1,0,.032],[1.21,0,.066],[1.36,0,.048],[1.5,0,.058],[tip,0,.0001]],.024);
      rose(1.04,0,.05,1.06);
      break;
    case 'flamigera': {
      shaft(-.25,.18,.027);
      const wave:[number,number,number][]=[];
      for(let i=0;i<=40;i++){
        const t=i/40;
        wave.push([.18+t*(tip-.18),Math.sin(t*9*Math.PI)*.042, .082*(1-.43*t)*Math.min(1,8*(1-t))+.0001]);
      }
      leaf(wave,.022,false);
      for(const s of [-1,1]){
        line([[.2,0],[.11,.095*s],[.157,.176*s],[.245,.185*s],[.228,.136*s]],.01,.016,m.gilt);
        stone(.231,.146*s,.013,.022,m.gem);
      }
      rose(.2,0,.043,1.11);
      break;
    }
    case 'abanicos':
      shaft(-.114,.19,.022);
      for(let i=-4;i<=4;i++){
        const polar=(length:number,j:number):[number,number]=>[.084+Math.cos(j*.188)*length,Math.sin(j*.188)*length];
        const path=(k:number):Path=>[polar(.055,i),polar(.359*k,i-.58),polar(.429*k,i),polar(.359*k,i+.58)];
        relief(path(1),m.edge,.005,.003);
        relief(path(.92),i%2?m.steel:m.ebony,.01,.003);
        line([polar(.086,i),polar(.19,i-.17),polar(.361,i)],.015,.0037,m.gilt);
        stone(...polar(.324,i),.016,.011,m.gem);
      }
      ring(.084,0,.02,.252,.005,m.gilt,1.64,-.82);
      rose(.14,0,.037,.66);
      break;
    case 'aros': {
      // A continuous bar through the open centre leaves room for a gloved fist.
      const hub=.052, radius=.205;
      spindle(hub-radius,hub+radius,.016,m.ebony);
      spindle(-.084,.084,.019,m.wrap);
      for(const s of [-1,1]) {
        for(const x of [.075,.087]) spindle(s*x-.004,s*x+.004,.024,m.gilt);
        for(const side of [-1,1])
          line([[s*.09,0],[s*.113,.024*side],[hub+s*.174,.088*side]],.005,.007,m.gilt);
      }
      for(let i=0;i<14;i++) {
        const p=(r:number,j:number):[number,number]=>[hub+Math.cos(tau*j/14)*r,Math.sin(tau*j/14)*r];
        relief([p(radius,i),p(.222,i+1),p(tip-hub,i+1.68),p(.25,i+.5)],m.edge,.009,.003);
        stone(...p(radius,i),.028,.009,m.gem);
      }
      ring(hub,0,0,radius,.027,m.steel);
      for(const r of [.18,.225]) ring(hub,0,.016,r,.006,m.gilt);
      rose(hub+radius-.012,0,.031,.68);
      break;
    }
    case 'cetro':
      shaft(-.26,.83,.026);
      for(const s of [-1,1]){
        line([[.607,0],[.776,s*.143],[.885,s*.14],[1.027,s*.094],[1.113,s*.182]],.003,.018,m.gilt);
        ring(.877,s*.136,.006,.064,.009,m.patina);
        stone(1.105,s*.171,0,.037,m.gem,1.37);
      }
      stone(.992,0,0,.09,m.gem,2.14);
      for(let i=0;i<3;i++)ring(.986,0,.073,.073+i*.013,.004,m.gilt);
      rose(.788,0,.044,1.23);
      break;
    case 'pico':
      shaft(-.317,1.02,.033);
      relief([[.78,-.18],[1.11,-.18],[1.136,-.309],[.75,-.26]],m.edge,.061,.013);
      relief([[.846,-.205],[.837,.136],[.786,.277],[.58,.523],[.86,.326],[1.06,.086],[1.049,-.208]],m.steel,.043,.011);
      line([[.87,-.196],[.903,.105],[.816,.28],[.672,.43]],.059,.011,m.gilt);
      for(const y of [-.194,-.155,.128]) line([[.835,y],[.921,y+.02],[1.049,y]],.06,.008,m.gilt);
      rose(.937,0,.072,1.418);
      break;
    case 'alabarda':
      shaft(-.9,1.194,.03);
      leaf([[1.107,0,.03],[1.265,0,.061],[1.39,0,.041],[tip,0,.0001]],.019);
      relief([[.8,.282],[1.019,.168],[1.067,0],[1.187,-.22],[1.241,.023],[1.25,.13],[1.435,.242],[1.222,.312],[1.011,.323]],m.edge,.01,.005);
      relief([[.91,.274],[1.05,.175],[1.11,.031],[1.214,.1],[1.356,.23],[1.173,.279]],m.steel,.026,.004);
      ring(1.138,.175,.036,.087,.009,m.gilt);
      stone(1.138,.174,.032,.057,m.gem);
      rose(1.142,0,.047,1.05);
      break;
    case 'luna':
      shaft(-.84,.932,.025);
      for(const s of [-1,1]) {
        const crescent:Path=[[.814,0],[.875,.147],[1.004,.261],[1.186,.281],[1.323,.207],[1.139,.232],[1.007,.132],[.989,0]];
        relief(crescent.map(([x,y])=>[x,s*y]),m.edge,.016,.006);
        line([[.897,0],[.927,.133*s],[1.049,.232*s],[1.192,.256*s]],.024,.009,m.gilt);
        stone(1.065,.232*s,.024,.019,m.gem);
      }
      ring(1.113,0,0,.147,.007,m.gilt);
      rose(1.132,0,.01,1.38);
      break;
    case 'guja':
      shaft(-.82,.93,.03);
      leaf([[.848,0,.041],[.959,.002,.116],[1.09,.015,.104],[1.253,.049,.126],
        [1.377,.105,.107],[1.492,.19,.066],[tip,.353,.0001]],.021);
      for(let i=0;i<3;i++) ring(.74+i*.057,-.069,0,.048,.006,m.gilt);
      rose(.963,0,.04,1.14);
      break;
    case 'kris':
      shaft(-.113,.12,.021);
      leaf([[.123,0,.027],[.202,0,.074],[.264,.041,.051],[.321,0,.049],[.395,-.041,.049],
        [.463,0,.041],[.526,.038,.034],[.597,0,.029],[.649,-.026,.018],[tip,0,.0001]],.013,false);
      for(const s of [-1,1]) line([[.123,0],[.091,.092*s],[.141,.126*s],[.18,.101*s]],.016,.01,m.gilt);
      rose(.158,0,.033,.78);
      break;
    case 'relicario':
      shaft(-.67,.769,.031);
      for(let i=0;i<7;i++){
        const y=(i-3)*.056, h=1.314-.092*Math.abs(i-3);
        relief([[.72,y],[h-.08,y-.027],[h,y],[h-.08,y+.027]],m.steel,.024,.004);
        line([[.823,y*.71],[h-.13,y],[h-.04,y]],.03,.005,m.gilt);
        stone(h-.093,y,.038,.016,m.gem,1.74);
      }
      for(const s of [-1,1]){
        line([[.654,0],[.787,s*.16],[.928,s*.222],[1.07,s*.192]],.01,.015,m.patina);
        ring(.842,s*.201,0,.039,.005,m.gilt);
      }
      rose(.861,0,.058,1.3);
      break;
    case 'guantes':
      // Flared cuff, overlapping knuckle plates and four separately seated talons.
      spindle(-.132,-.048,.075,m.steel,.06);
      spindle(-.133,-.12,.078,m.gilt,.076);
      spindle(-.074,.055,.065,m.ebony,.068);
      for(let i=0;i<3;i++){
        const x=-.076+.041*i;
        spindle(x,x+.048,.073,m.steel,.063);
        spindle(x,x+.007,.074,m.gilt);
      }
      for(let i=0;i<4;i++){
        const y=(i-1.5)*.039, outer=i===0||i===3;
        const length=outer?tip-.054:tip;
        const path:Path=[[.031,y-.014],[.11,y-.015],[length-.071,y*1.32-.008],
          [length,y*1.36+.008],[length-.083,y*1.32+.007],[.107,y+.014],[.03,y+.015]];
        relief(path,m.edge,.009,.002);
        relief([[.058,y],[.106,y-.009],[length-.05,y*1.34],[.104,y+.009]],m.steel,.002,.001,.011);
        stone(.055,y,0,.029,m.gilt,1.4);
        stone(.061,y,.021,.012,m.gem);
      }
      rose(-.019,0,.069,.65);
      break;
  }
  // One draw per finish. Shared materials stay resident, individual geometry is released on preview change.
  group.name='alba-'+f.id+'-'+core.id;
  for(const [mat,geos] of buckets){
    const geo=mergeGeometries(geos);
    geo.rotateY(-Math.PI/2);
    const mesh=new T.Mesh(geo,mat);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  return group;
}

export function disposeDawn(group:T.Group) {
  for(const child of group.children) (child as T.Mesh).geometry.dispose();
}
