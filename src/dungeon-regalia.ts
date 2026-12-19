// Attach to costume frames, not the world transform. Every piece follows
// its wearer through the full motion of the attack and the hit reaction.
import * as T from 'three';
import { Plates, enamel, finishes, type Lord } from './dungeon-metal';
import { mangaFinish } from './manga-art';
import { state } from './state';
import { LordMotion } from './dungeon-lord-motion';
import { soulFire } from './dungeon-soul-fire';
import { spray } from './particles';
import type { EnemyModel } from './types';

const sides=[-1,1], up:[number,number,number]=[0,1,.25];
const {sin,cos,PI}=Math;
function mask(kind:Lord){
  const p=new Plates();
  for(const s of sides){
    p.add([[0,.025,.161],[s*.085,.057,.138],[s*.158,.084,.06],[s*.19,.147,-.08]],.037);
    if(kind==='daimyoHueso'){
      p.add([[s*.091,.05,.01],[s*.222,.22,.006],[s*.225,.38,-.049],[s*.34,.55,-.16]],.047,.82);
      p.add([[s*.214,.24,0],[s*.357,.315,-.04],[s*.384,.438,-.07]],.031,.9);
      p.add([[s*.227,.32,-.037],[s*.16,.418,-.07],[s*.176,.505,-.08]],.024,.8);
    }else if(kind==='kagutsuchi'){
      p.add([[s*.075,.05,.02],[s*.262,.119,0],[s*.316,.303,-.13],[s*.219,.431,-.095],[s*.191,.489,0]],.086,.76);
    }else if(kind==='yukiOnna'){
      for(let i=0;i<3;i++)p.add([[s*.096,.015,.046],[s*(.18-.029*i),.14,.02],[s*(.315-.09*i),.245+i*.093,-.06]],.043);
    }else if(kind==='shidenCarmesi'){
      p.add([[s*.078,.041,.09],[s*.208,.129,.022],[s*.326,.288,-.154]],.047);
    }else {
      p.add([[s*.042,.08,.124],[s*.169,.175,.12],[s*.216,.31,.036],[s*.14,.52,-.02]],.067);
      p.add([[s*.115,.032,.08],[s*.19,-.044,0],[s*.225,-.196,-.061]],.059);
    }
  }
  p.add([[0,.016,.16],[0,.124,.159],[0,kind==='senorCripta'?.395:.221,.093]],.052,.63);
  return p;
}

function mantle(kind:Lord){
  const p=new Plates(), slim=kind==='shidenCarmesi'||kind==='yukiOnna';
  const span=slim?.44:kind==='kagutsuchi'?.625:.535;
  for(const s of sides){
    for(let i=0;i<3;i++){
      const y=-i*.068, x=span-i*.042;
      p.add([[s*.113,y,.007],[s*.245,y+.076,.035],[s*(x-.121),y+.05,.04],[s*x,y+(i?-.105:.156),-.06]],slim?.104:.133,.62,[0,1,.65]);
      p.add([[s*.097,y-.045,.174],[s*.212,y-.012,.193],[s*(x-.125),y-.024,.141],[s*(x-.056),y-.093,.062]],.062,.53);
    }
    // A breastplate of overlapping chevrons wraps round to the side seams.
    for(let i=0;i<3;i++){
      const y=-.11-.083*i, z=(slim?.238:.272)-.012*i;
      p.add([[0,y-.079,z],[s*.109,y-.037,z-.02],[s*.196,y,.122],[s*.225,y+.053,.005]],.061,.56);
    }
  }
  p.add([[0,-.018,.235],[0,-.128,slim?.26:.291],[0,-.352,.223]],.077,.72);
  return p;
}

function skirts(kind:Lord){
  const p=new Plates(), n=kind==='yukiOnna'?7:5;
  for(let i=0;i<n;i++){
    const a=(i/(n-1)-.5)*3.85, x=sin(a),z=cos(a), len=(kind==='yukiOnna'?.68:.46)-.072*(i%2);
    p.add([[x*.206,.012,z*.207],[x*.264,-.142,z*.246],[x*.31,-len*.73,z*.294],[x*.39,-len,z*.278]],n===7?.095:.126,.28,[x,0,z]);
  }
  return p;
}

// Different silhouettes in profile as well as from the overhead play camera.
function crest(kind:Lord){
  const p=new Plates();
  switch(kind){
    case 'mordrath':
      for(let i=0;i<3;i++){
        const x=.34*i;
        p.add([[0,0,0],[.56+x,.53-x,-.16],[.69+x,.94-x,-.2],[.49+x*1.4,1.38-x,-.12],[.18+x*1.65,1.57-x,.06]],.173,.73);
      }
      break;
    case 'senorCripta':
      for(let i=0;i<4;i++){
        const x=.16*i;
        p.add([[0,0,0],[.14+x*.65,.19-.09*i,-.13],[.2+x,.49-.119*i,-.18],[.1+x*1.57,.92-.183*i,-.31]],.105);
      }
      break;
    case 'yukiOnna':
      for(let i=0;i<7;i++){
        const a=i*.337, w=i%2?.63:.92;
        p.add([[0,0,0],[sin(a)*w*.56,cos(a)*w*.49,-.24],[sin(a)*w,cos(a)*w,-.35]],i%2?.06:.104,.76);
      }
      break;
    case 'kagutsuchi':
      for(let i=0;i<3;i++){
        const x=.22*i;
        p.add([[0,0,0],[.24+x,.162-.15*i,-.18],[.21+x,.43-.184*i,-.15],[.497+x,.77-.21*i,-.37]],.155,.76);
      }
      break;
    case 'daimyoHueso':
      for(let i=0;i<5;i++){
        const h=.68-.205*i;
        p.add([[0,0,0],[.33,h*.55,-.25],[.48+.067*i,h-.19,-.19],[.46+.099*i,h+.13,.01]],.072,.78);
      }
      break;
    case 'shidenCarmesi':
      for(let i=0;i<5;i++){
        const h=.59-i*.251;
        p.add([[0,0,0],[.3,h*.38,-.22],[.668,h-.2,-.38],[1.02-i*.088,h,-.6]],.078,.4);
      }
      break;
    case 'morveth':
      p.add([[0,0,0],[.47,.45,-.23],[.65,.95,-.45],[.43,1.44,-.56],[.093,1.6,-.56]],.172,.59);
      for(let i=0;i<3;i++)p.add([[.11,0,0],[.52,.48+i*.12,-.33],[1.04-i*.125,.51+i*.321,-.4]],.105);
      break;
    case 'nayra':
      for(let i=0;i<4;i++){
        const x=i*.31;
        p.add([[0,0,0],[.31+x*.72,.76-.122*i,-.29],[.15+x,1.47-i*.28,-.78]],.097,.63);
      }
      break;
    case 'karvax':
      for(let i=0;i<3;i++)p.add([[0,0,0],[.44,.4-.084*i,-.25],[.46+i*.196,.93-i*.22,-.45],[.34+i*.37,1.39-i*.37,-.58]],.175,.74);
      break;
    case 'selyth':
      for(let i=0;i<4;i++)p.add([[0,0,0],[.51,.4-.127*i,-.34],[.86+i*.071,.88-i*.28,-.63],[.76+i*.22,1.36-i*.395,-.56]],.101,.52);
      break;
  }
  return p;
}

function carapace(spider:boolean){
  const p=new Plates();
  for(const s of sides){
    if(spider){
      for(let i=0;i<4;i++){
        const z=-i*.239;
        p.add([[0,.79+z*.66,z-.06],[s*.31,.92+z*.18,z-.195],[s*.65,.81,z-.432],[s*.78,.49,z-.75]],.122,.44,up);
      }
    }else for(let i=0;i<3;i++){
      const z=.68-.28*i;
      p.add([[0,.267,z],[s*.241,.439,z-.192],[s*.502,.4,z-.352],[s*.746,.712,z-.64]],.128,.44,up);
    }
  }
  if(spider)p.add([[0,.16,.13],[0,.65,-.1],[0,1.11,-.496],[0,1.277,-.826],[0,1.18,-1.42]],.215,.46,up);
  else p.add([[0,.122,.865],[0,.428,.452],[0,.549,.021],[0,.43,-.82]],.141,.52,up);
  return p;
}

function jointPlates(twin:boolean, stinger:boolean){
  const p=new Plates();
  if(stinger){
    for(const s of sides)p.add([[0,.014,0],[s*.166,.132,.209],[s*.22,.209,.242],[s*.19,.369,.018]],.079,.48);
  }else{
    const h=twin?.198:.328;
    for(const s of sides)p.add([[.04,.064,-.159],[.057+s*h*.4,h,.082],[.078+s*h*.67,h*.85,.28],[.028+s*h,.55*h,.48]],.136,.38,up);
  }
  return p;
}

// Fine, broken metal tracery sweeps behind the head. The centre and floor
// stay clear. Alternate arcs face inward on the weaver's web.
function diadem(kind:Lord,outer:boolean){
  const p=new Plates(), n=kind==='yukiOnna'?6:kind==='nayra'||kind==='morveth'?8:kind==='daimyoHueso'?10:5;
  const sector=2*PI/n;
  for(let i=0;i<n;i++){
    const a=i*sector;
    const polar=(offset:number,r:number):[number,number,number]=>[sin(a+offset*sector)*r,cos(a+offset*sector)*r,0];
    if(outer){
      p.add([polar(-.19,1),polar(-.058,1.087),polar(.04,1.199),polar(.18,1.264)],.044,.52);
      p.add([polar(.035,1.19),polar(.147,1.114),polar(.245,1.08)],.022);
    }else{
      p.add([polar(-.46,1),polar(-.25,kind==='nayra'?.86:1),polar(0,1),polar(.25,kind==='nayra'?.86:1),polar(.46,1)],.022,.7,[0,0,1],true);
      p.add([polar(0,.865),polar(0,1),polar(0,1.136)],.047,.63);
      for(const s of sides)p.add([polar(s*.043,1.027),polar(s*.168,1.052),polar(s*.33,1.031)],.012);
    }
  }
  return p;
}

export function dressLord(model:EnemyModel, kind:Lord):EnemyModel {
  const titan=kind==='mordrath';
  const {root}=model, scorpion=kind==='karvax'||kind==='selyth', spider=kind==='morveth'||kind==='nayra';
  const beast=scorpion||spider||titan, shiden=kind==='shidenCarmesi';
  const socket=(name:string)=>root.getObjectByName(name)!;
  const heart=titan?socket('heart'):null;
  const back=socket(titan?'chest':spider?'abdomen':scorpion?'heart':shiden?'shiden-cuirass':'lord-chest');
  const {m:mat,time:flow,ash}=enamel(kind), owned:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  const mount=(parent:T.Object3D, plates:Plates, name:string)=>{
    const geo=plates.bake();
    const mesh=new T.Mesh(geo,mat);
    mesh.name=name;mesh.receiveShadow=true;owned.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  if(titan){
    // Four gold channels trace the individual ribs of each hinged gate.
    for(const s of sides){
      const inlay=new Plates();
      for(let i=0;i<4;i++){
        const y=.227-.131*i;
        inlay.add([[s*(.095-i*.068),y,-.106],[s*(.072-i*.068),y+.015,.164],
          [s*(-.244-.021*i),y-.027,.318],[s*(-.366-.018*i),y-.166,.371]],.046,.69);
      }
      mount(socket('gate'+s),inlay,'lord-furnace');
    }
  }else if(beast){
    mount(back,carapace(spider),'lord-shell');
    if(scorpion){
      for(const s of sides)mount(socket('palm'+s),jointPlates(kind==='selyth',false),'lord-gauntlet').scale.x=s;
      for(const s of kind==='selyth'?sides:[0])mount(socket('sting'+s),jointPlates(false,true),'lord-sting');
    }else{
      const crown=new Plates();
      for(const s of sides)crown.add([[0,.22,.55],[s*.289,.38,.31],[s*.441,.468,.04],[s*.393,.7,-.21]],.083,.61);
      mount(socket('head'),crown,'lord-brow');
    }
  }else{
    const crown=mount(socket(shiden?'shiden-helmet':'lord-mask'),mask(kind),'lord-crown');
    crown.scale.set(.91,.91,1);crown.position.y=.022;
    mount(back,mantle(kind),'lord-mantle').scale.set(shiden?.79:.94,.96,.98);
    if(!shiden){
      mount(socket('lord-belt'),skirts(kind),'lord-tassets');
      const greave=new Plates();
      greave.add([[0,.096,.117],[0,-.024,.14],[0,-.196,.101],[0,-.367,.073]],.092,.46);
      for(const s of sides){
        for(let i=0;i<3;i++){
          const h=-.098*i;
          greave.add([[0,h-.073,.123-i*.014],[s*.081,h-.016,.094-i*.014],
            [s*(.107-i*.009),h+.039,.019],[s*.083,h+.073,-.051]],.041,.54,up);
        }
      }
      for(const leg of ['LeftLeg','RightLeg'])mount(socket('lord-'+leg),greave,'lord-greave');
    }
  }
  const wings=crest(kind);
  const pair=sides.map(s=>{
    const m=mount(back,wings,'lord-crest');
    m.position.set(s*(spider?.36:scorpion?.295:.196),spider?.486:scorpion?.248:0,spider?-.42:scorpion?-.09:-.21);
    if(titan)m.position.set(s*.37,.42,-.52);
    return m;
  });
  const rings=[false,true].map(outer=>{
    const m=mount(back,diadem(kind,outer),outer?'lord-corona':'lord-diadem');
    m.position.set(0,spider?.62:scorpion?.774:.074,spider?-1.26:scorpion?-1.08:-.462);
    if(titan)m.position.set(0,.61,-.84);
    m.rotation.order='YXZ';m.visible=false;m.castShadow=false;
    return m;
  });
  const fire=soulFire(kind);
  back.add(fire);fire.position.copy(rings[0].position);
  mangaFinish(pair[0]);
  const point=new T.Vector3(), hue=finishes[kind][3], edge=finishes[kind][2];
  const motes=kind==='yukiOnna'?'vapor':shiden?'plasma':kind==='kagutsuchi'?'flame':kind==='nayra'||kind==='selyth'?'glow':'ember';
  const motion=new LordMotion();
  let beat=0;
  return {
    ...model,
    update(dt,o){
      if(dt>0)motion.update(dt,o.phase??motion.phase,o.state,o.progress??0,!!o.dazed);
      model.update(dt,{...o,ascension:motion});
      if(dt<=0)return;
      const {time,flash,rage,load,stun,release:pulse}=motion;
      const breath=sin(time*(1.84+rage*.44));
      flow.value+=dt*(2+rage+6*load);
      mat.emissiveIntensity=(.44+.42*rage+.17*breath+1.2*load+1.6*pulse+flash*2.6)*(1-.83*stun);
      const open=(.45+.14*rage+.15*load+.042*breath+.14*flash)*(1-.54*stun);
      const radius=(titan?1.54:beast?1.28:shiden?.59:.705)*(1+.043*breath+.106*load+.13*flash);
      fire.visible=ash.value===0&&rage>.04;
      fire.scale.setScalar(radius);
      const u=fire.material.uniforms;
      u.t.value=flow.value;
      u.rage.value=rage;
      u.energy.value=(state.viewMode==='hybrid'?.29:1)*(1-stun)*(.63+.5*load+.32*pulse+.77*flash);
      for(let i=0;i<2;i++){
        const m=pair[i],s=sides[i];
        const drift=.048*sin(time*2.84+i*.72);
        const spread=shiden?open*.85:open;
        m.scale.set(s*spread,spread,spread);
        m.rotation.set(-.13+drift-.19*o.moving+.25*pulse,s*(.31-.1*rage+.08*breath),s*(.22-.08*rage+.26*load-.36*pulse-.47*stun+drift));
        const halo=rings[i], expand=T.MathUtils.smoothstep(rage,1+i,1.96+i)*(1-.82*stun);
        halo.visible=expand>.03&&ash.value<.72;
        halo.scale.setScalar(expand*radius);
        halo.rotation.x=beast&&!titan?-.42:-.19;
        halo.rotation.z+=(i?-.66:.24)*dt*(1+1.8*load+3*flash);
      }
      fire.rotation.copy(rings[0].rotation);
      if(!o.fighting||o.dazed||ash.value>0)return;
      beat+=dt*(3+3*rage+13*load);
      if(beat>=1){
        beat%=1;
        if(heart){
          heart.localToWorld(point.set(0,0,.17));
          spray('glow',point,0x77fffa,1,.49,.14+load*.14,{gravity:-.56,life:.44,noFloor:true});
        }
        for(let i=0;i<2;i++){
          const m=pair[i];
          point.set(beast?.59:.39,beast?.76:.33,-.23);
          m.localToWorld(point);
          spray(motes,point,hue,1,.64,.105+.019*rage,{gravity:-1.35,life:.74,jitter:.18,flutter:1.4,color2:edge,noFloor:true});
          if(flash>.76)spray('streak',point,hue,6,4,.11,{gravity:3,lift:1,life:.61,color2:edge});
        }
      }
    },
    dissolve:model.dissolve ? (p:number)=>{
      ash.value=p;fire.visible=false;
      model.dissolve?.(p);
      if(p>.25)for(const part of owned)part.castShadow=false;
    }:undefined,
    dispose(){
      for(const part of owned){part.removeFromParent();part.geometry.dispose();}
      fire.removeFromParent();fire.geometry.dispose();fire.material.dispose();
      mat.dispose();model.dispose?.();
    }
  };
}
