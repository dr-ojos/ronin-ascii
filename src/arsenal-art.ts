// Personal weapons and Masa's regular stock. The profile is shared by the
// glints, trails and sculpt so the glow follows the point on a moving hand.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, tagTree } from './materials';
import { alloy, enamel, relicSteel } from './jin-blade-finish';
import { relicWorkshop } from './relic-workshop';
import { bladeSection, type BladeProfile } from './samurai';
import type { Weapon } from './weapons';

const pi=Math.PI, ink=0x171724, iron=0x485163, brass=0x875531;
const dies = {
  oath:0x540f21, dawn:0x0e4852, lotus:0x543424, cloud:0x11544a, blossom:0x512038,
  raven:0x1c2940, ember:0x5b201a, thunder:0x362956, dragon:0x184439,
  frost:0x234774, spire:0x273451, forge:0x372324
};
type Die = keyof typeof dies;
function dieFor(w:Weapon):Die {
  if(w.cls==='igris') return 'oath';
  if(w.cls==='lumen') return 'dawn';
  if(w.form==='staff') return 'lotus';
  if(w.cls==='xia') return w.form==='spear'?'dragon':w.fx.extra==='blood'?'ember':
    w.fx.extra==='bolts'?'thunder':w.form==='odachi'?'raven':w.form==='dual'?'blossom':'cloud';
  if(w.cls==='hwarang') return 'blossom';
  if(w.form==='rapier') return 'spire';
  if(w.form==='cleaver'||w.form==='broad') return 'forge';
  switch(w.fx.extra) {
    case 'blood': case 'flames': return 'ember';
    case 'bolts': return 'thunder';
    case 'feathers': return 'blossom';
  }
  return (w.glow & 255)>190 ? 'frost':'raven';
}

export function stockProfile(w:Weapon,base:number):BladeProfile {
  const profile=(width:number,curve=0,belly=0,taper=.009)=>({
    base,length:.72,width:width*(w.width??1),curve,belly,taper
  });
  if(w.cls==='xia' && w.form!=='spear') {
    const long=w.form==='odachi', pair=w.form==='dual';
    return profile(long?.068:pair?.042:.046+w.tier*.002, long?.086:pair?.056:.062, .003, .011);
  }
  switch(w.form) {
    case 'staff': return profile(.055,0,0,0);
    case 'dual': return w.cls==='lumen'?profile(.058,.068,.04):profile(.056,.074,.032);
    case 'spear':
      if(w.id==='woldo'||w.id==='guandao') return profile(.082,.1,.074);
      return profile(.067,0,.026,.036);
    case 'rapier': return profile(.036,0,0,.023);
    case 'broad': return w.cls==='igris'?profile(.216,0,.021,.085):profile(.131,.012,.025,.033);
    case 'cleaver': return profile(.157,.018,.022,-.033);
    case 'odachi': return profile(.078,.1,.013);
    default:
      if(w.look==='dao') return profile(.065,.077,.022,-.023);
      if(w.look==='jian') return profile(.064,0,.012,.022);
      if(w.look==='hwandu') return profile(.068,.009,0,.015);
      return profile(.052+w.tier*.004,.052,.005);
  }
}

// Leave a narrow eased point on thrusting weapons and a clipped edge on sabres.
export function crossSection(w:Weapon,t:number) {
  const {center,width}=bladeSection(w.stockProfile!,t);
  const end=w.form==='cleaver'?.09:w.form==='spear'?.44:w.cls==='igris'?.32:
    w.look==='jian'||w.form==='rapier'||w.cls==='lumen'?.27:.146;
  const point=Math.min(1,Math.max(0,(1-t)/end));
  const clip=(w.cls==='xia' && w.form!=='spear')||w.look==='dao'||(!w.look&&!w.form)||w.form==='odachi'||w.form==='cleaver';
  const notch=Math.max(0,1-Math.abs(t-.37)*99,1-Math.abs(t-.695)*120,1-Math.abs(t-.72)*171);
  const r=width*.5*point**.79*(1-.14*notch);
  return {center:center+(clip?width*.52*point*(1-point):0),r};
}

export function sculptStock(w:Weapon,left=false) {
  const {base,length}=w.stockProfile!, span=length*w.len*(left&&w.cls==='lumen'?.56:1);
  const {metal,lit,orbit,add,stone,plume,hoop,z}=relicWorkshop(base,span);
  const id=w.id, die=dieFor(w), trim=alloy(die);
  const glow=left&&w.cls==='lumen'?0xff5086:w.glow, light=w.fx.hot;
  const dual=w.form==='dual', pole=w.form==='spear', staff=w.form==='staff';
  // Xiákè's swords keep the round tsuba and inlays, with no projecting blade ornaments.
  const xiaBlade=w.cls==='xia' && !pole;
  const heavy=w.form==='cleaver'||w.form==='broad', rank=Math.floor(w.tier);
  const dark=new T.Color(w.traveler ? w.steel : dies[die]).lerp(new T.Color(w.glow),.075).getHex();
  const celestial=w.traveler ? w.fx.extra==='stars' : ['eunha','osa-mayor','chilseong','sainggeom','estoque-estrella','ame-nuboko'].includes(id);
  const phoenix=w.traveler ? w.fx.extra==='feathers' : ['bonghwang','hoo-tsubasa','cheonma','kusanagi'].includes(id);
  const crown=['dangun','mugen','masamune','tenrai','zanbato-sol'].includes(id);
  const bottom=pole?-1.04:staff?-.88*w.len:heavy||w.form==='odachi'?-.207:dual?-.108:-.145;
  const radius=heavy?.024:dual?.016:.019;
  const at=staff?.822:.021/span;
  const tOf=(p:number)=>(p-base)/span;
  const band=(a:number,b:number,r:number,c:number,hide=false,top=r)=>{
    add(new T.CylinderGeometry(top,r,b-a,16).rotateX(pi/2).translate(0,0,(a+b)/2),c,metal,hide);
  };
  function collar(p:number,r:number) {
    band(p-.016,p+.016,r,brass);
    for(const s of [-1,1]) band(p+s*.013-.003,p+s*.013+.003,r+.002,trim);
    for(let i=0;i<8;i++) add(new T.OctahedronGeometry(.005).scale(.82,1,1.7)
      .translate(r,0,0).rotateZ(i*pi/4).translate(0,0,p),i%2?ink:trim);
  }
  const handleTop=staff?z(at):base+.009;
  if(staff||pole){
    // Unroll two copies of the engraving around the long haft, leaving dark
    // flutes between the gilt bands. Hand wraps still use the leather grain.
    const oak=new T.CylinderGeometry(radius,radius,handleTop-bottom,16,32,true);
    const uv=oak.attributes.uv, panel=new Float32Array(uv.count*3);
    for(let j=0;j<uv.count;j++) panel.set([uv.getY(j),uv.getX(j),1],3*j);
    oak.setAttribute('inlay',new T.BufferAttribute(panel,3));
    add(oak.rotateX(pi/2).translate(0,0,(bottom+handleTop)/2),dark);
  } else band(bottom,handleTop,radius,0x301e24,true);
  const grip=(a:number,b:number,n:number)=>{
    for(let i=0;i<n;i++) for(const s of [-1,1]){
      add(new T.TorusGeometry(radius,.0031,5,14).rotateX(s*.58).translate(0,0,a+(i+.5)*(b-a)/n),
        s===1?dark:0x765447,metal,true);
    }
    collar(a,radius+.005);collar(b,radius+.005);
  };
  if(pole||staff){
    grip(-.115,.105,8);grip(.303,.447,6);
    for(const p of [bottom+.053,bottom+.123,-.264,.536]) collar(p,.025);
    for(let i=0;i<8;i++) {
      const a=i*pi/4;
      add(new T.CylinderGeometry(.003,.0018,.51,5).rotateX(pi/2)
        .translate(.019,0,bottom+.39).rotateZ(a),i%2?brass:dark);
    }
  } else grip(bottom+.024,base-.04,dual?7:heavy?13:10);
  collar(bottom,radius+.007);
  if((w.cls==='hwarang'&&!pole)||w.form==='cleaver'){
    const p=tOf(bottom-.052);
    hoop(p,0,.047,.009,trim);hoop(p,0,.037,.003,glow,true);
    for(const s of [-1,1]) plume([p-.038/span,0],[p,s*.038],[p+.037/span,0],.009,dark,trim);
    stone(p,0,0,.011,glow);
  } else {
    stone(tOf(bottom-.022),0,0,radius*1.56,trim,false);
    for(const f of [-1,1]) stone(tOf(bottom-.026),0,f*radius,.012,glow);
  }
  function blade() {
    const h=heavy?.022:w.form==='rapier'?.008:.013;
    const symmetric=w.look==='jian'||die==='oath'||w.form==='rapier'||(pole && id!=='guandao');
    for(const f of [-1,1]) for(const s of [-1,1]){
      // Split normals at the ridges. UVs follow the curves and continue over both faces.
      const bands=[
        [0,.075,1,1,glow],[.075,.68,1,.68,0xffffff],[.68,.73,.68,.76,trim],
        [.73,.81,.76,.56,ink],[.81,.96,.56,.1,s<0||symmetric?0xb1bccb:iron],
        [.96,1,.1,0,s<0||symmetric?0xf3f6f7:trim]
      ];
      for(const [i,[lo,hi,a,b,c]] of bands.entries()){
        const pos:number[]=[],uv:number[]=[],idx:number[]=[];
        for(let j=0;j<=96;j++){
          const t=j/96,{center,r}=crossSection(w,t);
          for(const [v,x] of [[lo,a],[hi,b]]){
            const edge=v===.075?v*(1+.48*Math.sin(pi*t*(4+rank))):v;
            pos.push(f*x*h*Math.min(1,r/.016),center+s*r*edge,z(t));
            uv.push(t,.5+s*(v-.075)/1.21,i===1?1:0);
          }
          const k=2*j;
          if(j<96)idx.push(k,k+1,k+2,k+1,k+3,k+2);
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        if(i)g.setAttribute('inlay',new T.Float32BufferAttribute(uv,3));
        g.setIndex(idx);g.computeVertexNormals();add(g,c,i?metal:lit);
      }
    }
  }
  if(!staff) blade();
  collar(staff?z(.54):base-.012,radius+.013);
  // Swept quillons. Their lengths are in metres to keep guards hand-sized
  // even on a short off-hand dagger.
  function wing(s:number,reach:number,bend:number,tip:number,size:number,c:number,lit=false,offset=0){
    const a=at+offset/span;
    plume([a,0],[a+bend/span,s*reach*.62],[a+tip/span,s*reach],size,c,lit?glow:trim,lit);
  }
  if(xiaBlade){
    // Tsuba lies across the blade, with open petals and an inset brass rim.
    const r=dual?.057:w.form==='odachi'?.085:.069;
    const petals=dual?5:4+2*rank;
    band(base-.009,base+.004,r*.67,ink);
    for(const [radius,tint] of [[r,trim],[r*.9,dark],[r*.62,brass]]){
      add(new T.TorusGeometry(radius,.004,6,48).translate(0,0,base),tint);
    }
    for(let i=0;i<petals;i++){
      const angle=2*pi*i/petals;
      add(new T.TorusGeometry(r*.27,.003,5,16).scale(.64,1,1)
        .translate(.79*r,0,0).rotateZ(angle).translate(0,0,base),trim);
      add(new T.OctahedronGeometry(.005).scale(1.7,1,1).translate(.8*r,0,0)
        .rotateZ(angle).translate(0,0,base),glow,lit);
    }
    band(base+.004,base+.029,.026,trim);
  } else if(staff) staffHead();
  else for(const s of [-1,1]) {
    if(die==='oath'){
      // Cathedral arches around a suspended ruby, hooked black iron lugs.
      wing(s,.218,-.127,.055,.042,ink);
      wing(s,.189,-.051,.099,.023,brass,true);
      wing(s,.154,.11,.184,.025,dark,false,.035);
      for(let i=0;i<4;i++){
        const a=.055+i*.078;
        plume([a,s*.045],[a+.04,s*.104],[a+.153,s*(.147-.016*i)],.022-i*.002,i%2?iron:brass,trim);
      }
      for(const f of [-1,1])for(let j=0;j<5;j++)
        stone(.197+j*.109,s*.034,f*.018,.007,j%2?trim:glow,j%2===0);
    } else if(die==='dawn'){
      const k=left?.72:1;
      wing(s,.144*k,-.118*k,-.052*k,.026,brass);
      wing(s,.125*k,.087*k,.164*k,.024,dark,true);
      for(let i=0;i<3;i++) {
        const a=.09+i*.12,y=crossSection(w,a).center;
        plume([a,y+s*.017],[a+.1,y+s*.086*k],[a+.26,y+s*(.086-.009*i)*k],.019,0x247278,trim);
      }
    } else if(pole) {
      const trident=id==='dangpa-dragon'||id==='fangtian';
      wing(s,trident?.119:.082,-.058,trident?.21:.079,.019,brass,true);
      if(trident)plume([.22,s*.095],[.6,s*.128],[.89,s*.091],.026,dark,trim);
      if(id==='woldo'||id==='guandao'){
        if(s>0)for(let j=0;j<4;j++)plume([.15+j*.12,.015],[.15+j*.12,.12],[j*.12-.044,.139-j*.011],.024,dark,trim);
        else wing(s,.17,.12,.29,.024,dark);
      }
      wing(s,.055,-.154,-.235,.015,dark,false,-.018);
    } else if(w.cls==='hwarang'||die==='blossom'){
      for(let j=0;j<3+rank;j++){
        const a=j*pi/(4+rank)-.72;
        wing(s,.148*Math.cos(a),.028,.153*Math.sin(a),.019,j%2?brass:dark,j%2===0);
      }
      wing(s,.066,.18,.231,.018,brass,false,.027);
    } else if(w.form==='rapier'){
      wing(s,.158,.085,-.023,.017,brass);
      wing(s,.112,-.05,-.12,.013,dark,true);
      if(s<0)plume([at,-.03],[at-.109/span,-.187],[tOf(bottom),0],.012,brass,trim);
    } else if(heavy) {
      const axe=w.form==='cleaver';
      wing(s,.166,axe?-.15:.08,axe?-.022:.154,.039,iron);
      wing(s,.147,-.053,.03,.024,brass,true);
      for(let i=0;i<3+rank;i++){
        const a=.048+i*.071;
        plume([a,s*.035],[a+.03,s*.096],[a+.094,s*(.125-.007*i)],.021,i%2?dark:iron,trim);
      }
    } else {
      // A broken crescent and swept raven feathers on the ronin's tsuba.
      wing(s,.103,-.089,-.034,.025,dark);
      wing(s,.085,.078,.124,.017,brass,true);
      const n=1+rank+(die==='ember'?1:0);
      for(let i=0;i<n;i++){
        const p=.04+i*.066, forward=die==='thunder'||die==='frost';
        plume([p,s*.014],[p+.032,s*.065],[p+(forward?.15:-.094),s*(.084-.009*i)],.014,dark,trim);
      }
      if(rank===3)wing(s,.13,.124,.218,.018,brass,false,.027);
    }
  }

  function staffHead(){
    const club=['kanabo-templo','tetsubo-monje','ashura'].includes(id);
    const rings=id.startsWith('shakujo')||['yamabushi','jizo','konsaibo','konsaibo-trueno'].includes(id);
    const flame=id==='fudo'||id==='tengu-bo';
    const sun=id==='dainichi'||id==='amida'||id==='raiden-bo';
    const vajra=id==='kongo'||id==='bishamon'||id==='nio';
    const crown=id==='bo'?.093:id==='bo-bambu'||id==='jo-viento'?.057:.114;
    const p=z(at);
    band(z(.46),p,.022,dark,false,.034);
    if(w.tier>0) for(const s of [-1,1]){
      const turns=flame?2:vajra?1.5:1;
      const vine=Array.from({length:28},(_,i)=>{
        const u=i/27, a=2*pi*u*turns;
        return new T.Vector3(.037*s*Math.cos(a),.037*s*Math.sin(a),z(.35+.37*u));
      });
      add(new T.TubeGeometry(new T.CatmullRomCurve3(vine),42,.0036,5),glow,lit);
    }
    for(let j=0;j<3;j++)collar(z(.56+j*.066),.033+j*.004);
    if(club){
      band(z(.55),z(.982),.044,iron,false,.069);
      for(let j=0;j<5;j++) {
        const b=z(.58+j*.09), r=.048+.005*j;
        band(b-.006,b+.006,r,brass);
        for(let i=0;i<8;i++)add(new T.OctahedronGeometry(.021)
          .scale(1.7,.66,.94).translate(r,0,b).rotateZ((i+j*.5)*pi/4),j%2?trim:dark);
      }
      collar(z(.986),.069);
    }else{
      hoop(at,0,crown,.012,trim);
      hoop(at,0,crown-.014,.004,glow,true);
      if(rings){
        hoop(at,0,crown+.034,.005,brass);
        for(const s of [-1,1]) wing(s,crown+.044,.068,.018,.013,brass,true);
      }
      if(sun)for(let i=0;i<16;i++)add(new T.OctahedronGeometry(.015)
        .scale(.68,i%2?1.43:2.95,.93).translate(0,crown+.01,0).rotateX(i*pi/8)
        .translate(0,0,p),i%2?glow:brass,i%2?lit:metal);
      if(rings)for(const s of [-1,1])for(let j=0;j<3;j++){
        add(new T.TorusGeometry(.037,.005,6,28).rotateY(.64+j*.19)
          .translate(0,s*(.062+j*.032),p-.126+j*.031),j%2?iron:trim);
      }
      if(vajra) {
        for(let j=0;j<6;j++){
          const path=new T.CatmullRomCurve3([new T.Vector3(0,.022,z(.55)),new T.Vector3(0,.087,z(.7)),
            new T.Vector3(0,.085,z(.887)),new T.Vector3(0,.002,z(1))]);
          add(new T.TubeGeometry(path,22,.011,6).rotateZ(j*pi/3),j%2?brass:trim);
        }
      }
      for(const s of [-1,1]){
        for(let i=0;i<(flame?6:2+rank);i++){
          const a=.54+.045*i, reach=crown*(.79+.135*i);
          plume([a,0],[a+.106,s*reach*1.25],[a+(flame?.28:.163),s*reach],.024,
            i%2?dark:brass,i%2?trim:glow,i%2===0);
        }
        if(!sun)wing(s,crown*.51,.094,z(1)-p,.016,dark,true);
      }
      stone(1,0,0,.016,light);
    }
  }

  // Named pieces carry their crest beyond the guard. Use blade-space
  // samples for the settings so even the sabres keep the stones seated.
  if(celestial){
    for(const f of [-1,1]){
      const path:T.Vector3[]=[];
      for(let i=0;i<7;i++){
        const a=.19+.096*i, {center,r}=crossSection(w,a);
        const y=center+Math.sin(i*1.82)*r*.42, x=(w.form==='rapier'?.009:.014)*f;
        path.push(new T.Vector3(x,y,z(a)));
        stone(a,y,x,.009,trim,false);stone(a,y,x*1.37,.0056,light);
      }
      add(new T.TubeGeometry(new T.CatmullRomCurve3(path),36,.0014,5),glow,lit);
    }
    hoop(at,0,.091,.005,trim);
  }
  if(phoenix){
    for(let i=0;i<6;i++){
      const a=.11+i*.094;
      const {center,r}=crossSection(w,a);
      plume([a,center+r*.8],[a-.1,center+r+.062],[a-.23,center+r+.181-.023*i],.022,
        i%2?brass:dark,i%2?light:glow,true);
    }
  } else if(crown) {
    hoop(at,0,.106,.007,trim); hoop(at,0,.095,.003,glow,true);
    for(const s of [-1,1]){
      wing(s,.205,-.11,.068,.026,ink,true);
      wing(s,.156,.056,.213,.02,brass);
      for(let i=0;i<4;i++){
        const a=.12+.104*i, {center,r}=crossSection(w,a);
        plume([a,center+s*r*.54],[a+.07,center+s*(r+.045)],
          [a+.21,center+s*(r+.084-i*.014)],.017,i%2?dark:brass,trim);
      }
    }
  } else if(!xiaBlade && !staff && !pole && !celestial && (w.fx.extra==='blood'||w.fx.extra==='flames'||w.fx.extra==='bolts')){
    const teeth=w.fx.extra==='blood', fire=w.fx.extra==='flames';
    for(let i=0;i<3+rank;i++){
      const a=.15+i*.11,{center,r}=crossSection(w,a),s=fire||teeth||i%2?1:-1;
      const y=center+s*r*.76;
      plume([a,y],[a+(teeth?.081:-.035),y+s*.058],
        [a+(fire?.17:teeth?-.049:.094),y+s*(.088-i*.009)],.016,dark,glow,true);
    }
  }

  // A stone in a stepped bezel on both sides, with moving crumbs of enamel.
  const size=xiaBlade?.54:die==='oath'?1.37:dual?.75:heavy?1.12:1;
  const n=die==='oath'?6:die==='blossom'?5:die==='cloud'?8:4;
  hoop(at,0,.049*size,.004,trim);
  if(staff) add(new T.CylinderGeometry(.04,.04,.137,8).rotateZ(pi/2).translate(0,0,z(at)),dark);
  for(const f of [-1,1]){
    const depth=staff?.066:.026;
    for(const [j,c] of [ink,trim,dark,trim].entries()){
      add(new T.CylinderGeometry(.045-j*.006,.048-j*.006,.01,n)
        .rotateZ(-f*pi/2).scale(1,size,1.32*size).translate(f*(depth+j*.006),0,z(at)),c);
    }
    add(new T.IcosahedronGeometry(.019,1).scale(.77,size,size*1.46)
      .translate(f*(depth+.024),0,z(at)),glow,lit);
    for(let j=0;j<n;j++){
      const a=(j+.5)*2*pi/n;
      stone(at+.043*size*Math.cos(a)/span,.043*size*Math.sin(a),f*(depth+.006),.005,light);
      add(new T.OctahedronGeometry(.0042).scale(.78,2.4,1)
        .translate(f*(depth+.022),.054*size,0).rotateX(a),j%2?glow:light,orbit);
    }
  }
  const group=new T.Group();
  group.name=id+(left?'-left':'-right');
  const fire=enamel(left,die==='oath'?1:staff?2:w.cls==='lumen'?3:w.cls==='hwarang'?4:w.cls==='xia'?5:6);
  for(const batch of [metal,lit,orbit]){
    const m=new T.Mesh(mergeGeometries(batch),batch===metal?relicSteel(die,dies[die],glow):fire);
    if(batch===metal){m.name='stock-metal';m.castShadow=m.receiveShadow=true;}
    if(batch===orbit){m.name='constellation';m.position.z=z(at);}
    group.add(m);
  }
  return tagTree(group,CLS.actor);
}
