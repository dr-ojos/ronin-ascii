import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, tagTree } from './materials';
import { BLADE_PROFILE, type BladeProfile } from './samurai';
import { alloy, enamel, relicSteel, type Motif } from './jin-blade-finish';

export const JIN_BLADE_PROFILE: BladeProfile = {
  ...BLADE_PROFILE, curve: .128, width: .064, taper: .064, belly: .077
};

type Design = {
  sigil: Motif; id: string; form: 'katana' | 'dual'; len: number; profile: BladeProfile;
  steel: number; glow: number; accent: number;
};
type Point = [number,number];
const pi=Math.PI, ink=0x171220, bronze=0x634332, bone=0xe0d2b8;

// Each hand has three batches: sculpted metal and hide, enamel, and moving flecks.
// Decoration lives in the same local frame as the animation and trail samples.
export function sculptJin(w: Design, left: boolean) {
  const id=w.sigil, moon=id==='moon', trim=alloy(id);
  const glow=left?w.accent:w.glow, light=left?w.glow:w.accent;
  const {base,curve,belly,width,taper,length}=w.profile;
  const span=w.len*length, z=(t:number)=>base+t*span;
  const group=new T.Group();
  group.name=w.id+(left?'-left':'-right');
  const metal:T.BufferGeometry[]=[],lit:T.BufferGeometry[]=[],orbit:T.BufferGeometry[]=[];
  // inlay.xy holds panel UVs. Its third channel distinguishes unpainted
  // fittings (0), hide (-1), engraved faces (1) and raised leaves (2).
  function add(geo:T.BufferGeometry, tint:number, batch=metal, hide=false) {
    const g=geo.index?geo.toNonIndexed():geo;
    g.deleteAttribute('uv');
    const count=g.attributes.position.count, rgb=new Float32Array(count*3);
    const color=new T.Color(tint);
    for(let i=0;i<count;i++) color.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(batch===metal && !g.attributes.inlay) {
      const surface=new Float32Array(count*3);
      if(hide) for(let i=2;i<surface.length;i+=3) surface[i]=-1;
      g.setAttribute('inlay',new T.BufferAttribute(surface,3));
    }
    batch.push(g);
  }
  function wire(tint:number, points:Point[], radius:number) {
    const path=new T.CatmullRomCurve3(points.map(([a,b])=>new T.Vector3(0,b,z(a))));
    add(new T.TubeGeometry(path,Math.max(10,points.length*3),radius,5),tint,lit);
  }
  function stone(t:number,y:number,x:number,r:number,c:number,jewel=true) {
    add(new T.OctahedronGeometry(1).scale(r*.72,r,r*1.45).translate(x,y,z(t)),c,jewel?lit:metal);
  }
  function hoop(t:number,y:number,r:number,thick:number,c:number,litUp=false) {
    add(new T.TorusGeometry(r,thick,7,40).rotateY(pi/2).translate(0,y,z(t)),c,litUp?lit:metal);
  }

  // A swept, faceted leaf with a raised central ridge. Outline and spine follow
  // the same curve on both faces so each motif reads from either camera side.
  function plume(a:Point,b:Point,c:Point,size:number,tint:number,edge:number,fire=false) {
    const pos:number[]=[], idx:number[]=[], uv:number[]=[], n=16;
    const ribs:number[][]=[[],[]],faces:number[]=[];

    for(let j=0;j<=n;j++){
      const u=j/n,v=1-u;
      const t=a[0]*v*v+2*b[0]*u*v+c[0]*u*u, y=a[1]*v*v+2*b[1]*u*v+c[1]*u*u;
      const dz=span*((b[0]-a[0])*v+(c[0]-b[0])*u),dy=(b[1]-a[1])*v+(c[1]-b[1])*u;
      const r=size*(1-u**1.4)*(.66+.64*Math.sin(pi*u));
      const k=r/Math.max(.00001,Math.hypot(dz,dy));
      const h=.003*(1-u)+r*.48;
      pos.push(0,y+dz*k,z(t)-dy*k,h,y,z(t),0,y-dz*k,z(t)+dy*k,-h,y,z(t));
      for(let s=0;s<4&&j<n;s++){
        const p=j*4+s,q=j*4+(s+1)%4;
        idx.push(p,q,p+4,p+4,q,q+4);
      }
      for (const q of [1,0,1,0]) uv.push(u,q,2);
      // Taper the bright ridge to the same point as its supporting leaf.
      const stripe=.10*k;
      for(const [face,side] of [-1,1].entries()) for(const f of [-stripe,stripe])
        ribs[face].push(side*(h+.0005*v),y+dz*f,z(t)-dy*f);
      const i=2*j;
      if(j<n) faces.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx);
    g.setAttribute('inlay',new T.Float32BufferAttribute(uv,3));
    const facets=g.toNonIndexed(); facets.computeVertexNormals();
    add(facets,tint);
    for(const spine of ribs) {
      const ridge=new T.BufferGeometry();
      ridge.setAttribute('position',new T.Float32BufferAttribute(spine,3));
      ridge.setIndex(faces); ridge.computeVertexNormals();
      add(ridge,edge,fire?lit:metal);
    }
  }

  function section(t:number) {
    const bulge=belly*Math.sin(pi*t**1.6);
    let m=curve*t*t-bulge/2, r=(width-taper*t+bulge)/2;
    if(!moon) r*=Math.min(1,(1-t)/.32)**.77;
    if(id==='wraith') m+=.026*Math.sin(3*pi*t)*Math.sin(pi*t);
    if(id==='ruin') m+=.018*Math.sin(2*pi*t)*Math.sin(pi*t);
    if(id==='thorn') r*=.87+.14*Math.cos(10*pi*t);
    if(id==='abyss') r*=.89+.19*Math.sin(6*pi*t)**2;
    if(id==='elegy') r*=.94+.11*Math.cos(7*pi*t);
    if(id==='monarch') r*=1+.18*Math.sin(.9*pi*t);
    return {m,r:Math.max(0,r)};
  }
  const breaks:Point[]=id==='rift'?[[0,.32],[.352,.55],[.585,.735],[.765,.88],[.907,1]]
    :id==='ruin'?[[0,.28],[.31,.5],[.535,.7],[.73,.86],[.885,1]]:[[0,1]];
  // Keep the original gaps of the floating relics. UVs continue across the
  // gaps so the scrollwork looks like one broken design.
  for(const [a,b] of breaks) {
    const count=Math.ceil((b-a)*108);
    for(const face of [-1,1]) for(const side of [-1,1]) {
      const bands=[
        [0,.072,.016,.016,glow],
        [.072,.68,.015,.010,0xffffff],
        [.68,.735,.010,.011,trim],
        [.735,.80,.011,.009,ink],
        [.80,1,.009,0,side>0?0x675766:moon?0xf47856:0xb5b9c7]
      ];
      for(const [i,[lo,hi,h,k,c]] of bands.entries()) {
        const pos:number[]=[],uv:number[]=[],index:number[]=[];
        for(let j=0;j<=count;j++){
          const u=j/count,t=a+(b-a)*u,{m,r}=section(t),tip=Math.min(1,r/.021);
          const split=breaks.length>1?.012*(1-u*2):0;
          for(const [f,x] of [[lo,h],[hi,k]]){
            const nick=Math.max(0,1-Math.abs(t-.38)*95,1-Math.abs(t-.676)*135,1-Math.abs(t-.71)*165);
            const border=f===1&&side<0?1-nick*.15:f;
            const v=border===.072?border*(.68+.36*Math.sin(5*pi*t)):border;
            pos.push(face*x*tip,m+side*r*v,z(t+split*side*f*tip));
            uv.push(t,.5+side*(f-.072)/1.216,i===1?1:0);
          }
          if(j<count) {
            const p=j*2;
            index.push(p,p+1,p+2,p+1,p+3,p+2);
          }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        if(i!==0) g.setAttribute('inlay',new T.Float32BufferAttribute(uv,3));
        g.setIndex(index); g.computeVertexNormals();
        add(g,c,i===0?lit:metal);
      }
    }
  }
  // Dark leather with interlaced wraps and a fluted, jewelled pommel.
  const bottom=w.form==='dual'?-.108:moon?-.13:-.149;
  function band(at:number,h:number,r:number,tint:number,hide=false) {
    add(new T.CylinderGeometry(r,r*.93,h,16).rotateX(pi/2).translate(0,0,at),tint,metal,hide);
  }
  band((bottom+base)/2,base-bottom,.018,0x38252a,true);
  for(let i=0;i<10;i++) {
    const at=bottom+.014+i*(base-bottom-.05)/10;
    for(const s of [-1,1]) {
      const wrap=new T.TorusGeometry(.018,.0025,5,16).rotateX(s*.66).translate(0,0,at);
      add(wrap,s>0?0x674436:0x382539,metal,true);
    }
  }
  for(const at of [bottom,base-.028]){
    band(at,.025,.0235,bronze);
    for(const s of [-1,1]) band(at+s*.011,.004,.0245,trim);
    for(let j=0;j<10;j++) add(new T.OctahedronGeometry(.005).scale(.82,1.5,1)
      .translate(.023,0,0).rotateZ(j*pi/5).translate(0,0,at),trim);
  }
  const tail=(bottom-base-.025)/span;
  stone(tail,0,0,.024,trim,false);
  for(const f of [-1,1]) stone(tail,0,.014*f,.011,light);

  if (breaks.length>1) {
    const path:Point[]=Array.from({length:17},(_,j)=>{
      const t=.976*j/16;
      return [t,section(t).m];
    });
    wire(light,path,.003);
  }

  // Crown, fangs, crescent and thorn motifs project beyond the main silhouette.
  switch(id) {
    case 'moon':
      for(const s of [-1,1]) {
        plume([.07,0],[-.145,s*.076],[.085,s*.135],.034,bronze,trim);
        plume([.05,0],[-.056,s*.086],[.16,s*.083],.021,ink,trim);
        plume([.02,0],[.19,s*.07],[.34,s*.032],.016,trim,glow,true);
      }
      for(let i=0;i<3;i++) {
        const t=.16+i*.115,{m,r}=section(t);
        plume([t+.13,m+r*.66],[t,m+r+.016],[t-.07,m+r+.034-i*.008],.014,bronze,trim);
      }
      break;
    case 'thorn':
      for(let i=0;i<5;i++){
        const t=.14+i*.147,{m,r}=section(t);
        plume([t+.085,m+r*.55],[t-.085,m+r+.02],[t-.14,m+r+.096-i*.013],.029-i*.003,0x49354f,glow,true);
        plume([t+.06,m+r*.83],[t-.01,m+r+.03],[t-.11,m+r+.043-i*.005],.012,trim,ink);
      }
      plume([.1,0],[0,-.136],[-.16,-.087],.021,bronze,light,true);
      break;
    case 'wraith':
      for(const s of [-1,1]){
        plume([.18,0],[.035,s*.149],[-.18,s*.058],.028,0x385568,trim);
        plume([.05,s*.035],[.27,s*.18],[.54,s*.069-.043],.018,ink,light,true);
        wire(glow,[[.11,0],[.37,s*.084-.018],[.68,s*.07-.054],[.98,-.07]],.0027);
        for(let j=0;j<3;j++) stone(.42+j*.075,s*(.106-.018*j)-.035,0,.012-.002*j,light);
      }
      break;
    case 'viper':
      plume([.12,-.01],[.004,-.176],[-.193,-.059],.023,bronze,trim);
      for(let j=0;j<7;j++){
        const t=.08+j*.102,{m,r}=section(t);
        plume([t+.08,m+r*.64],[t-.07,m+r+.055],[t-.119,m+r+.028],.022,j%2?0x70202b:bronze,trim);
        stone(t-.054,m+r+.024,0,.007,glow);
      }
      for(const s of [-1,1]) plume([.04,.002],[-.016,s*.094],[-.108,s*.048],.021,ink,light,true);
      break;
    case 'rift':
      for(const s of [-1,1]){
        plume([.09,0],[-.11,s*.123],[.23,s*.145],.037,0x443755,trim);
        plume([.10,0],[.13,s*.111],[.3,s*.087],.018,0x231533,light,true);
        for(const t of [.32,.55,.735,.88]) {
          const {m,r}=section(t);
          stone(t+.017,m+s*(r+.014),0,.014,trim,false);
          for(const f of [-1,1]) stone(t+.017,m+s*(r+.014),.008*f,.007,light);
        }
      }
      break;
    case 'elegy':
      for(const s of [-1,1]){
        for(let i=0;i<4;i++){
          const t=.02+i*.12,h=s*(.165-i*.023);
          plume([t+.14,0],[t,h*.44],[t-.16,h],.034-i*.004,i%2?0x49384a:ink,trim);
          plume([t+.07,0],[t-.1,h*.63],[t+.09,h*.78],.016,bronze,glow,true);
          stone(t-.049,h*.67,0,.01,light);
        }
      }
      hoop(.02,0,.075,.005,trim);
      break;
    case 'abyss':
      for(const s of [-1,1]){
        plume([.12,.02*s],[-.12,s*.162],[-.17,s*.026],.032,0x663743,light,true);
        for(let i=0;i<6;i++){
          const t=.12+i*.13,{m,r}=section(t);
          plume([t-.05,m+s*r*.83],[t+.047,m+s*(r+.008)],[t+.033,m+s*(r+.056-i*.004)],.017-i*.001,bone,bronze);
          stone(t-.018,m+s*r*.93,0,.008,glow);
        }
      }
      break;
    case 'monarch':
      hoop(.03,0,.102,.007,trim);
      hoop(.03,0,.091,.002,light,true);
      for(let j=0;j<12;j++){
        const a=j*pi/6;
        const ray=new T.OctahedronGeometry(1).scale(.013,j%2?.055:.076,.022)
          .translate(0,.104,0).rotateX(a).translate(0,0,z(.03));
        add(ray,j%2?bronze:trim);
        for(const s of [-1,1]) stone(.03-.108*Math.sin(a)/span,.108*Math.cos(a),s*.011,.009,light);
      }
      for(let i=0;i<5;i++){
        const t=.17+i*.14,{m,r}=section(t);
        plume([t-.054,m+r*.7],[t+.05,m+r+.052],[t+.067,m+r+.082-i*.012],.023-i*.002,0x3d2e4a,trim);
      }
      break;
    case 'ruin':
      for(const s of [-1,1]){
        plume([.12,0],[-.22,s*.122],[.15,s*.164],.039,bronze,trim);
        plume([.13,0],[.058,s*.104],[.27,s*.114],.028,ink,light,true);
        for(let i=0;i<4;i++){
          const t=.28+i*.18,{m,r}=section(t);
          plume([t+.035,m+s*r*.8],[t-.065,m+s*(r+.019)],[t-.12,m+s*(r+.086-i*.014)],.023-i*.003,0x392f45,trim);
          stone(t-.068,m+s*(r+.045-i*.009),0,.009,i%2?glow:light);
        }
      }
      hoop(.04,0,.08,.005,trim);
      break;
  }

  // Layered setting, visible on both faces. Small motes orbit the jewel on
  // commissioned items; katana-fx selects them by name on each hand.
  const at=.038;
  hoop(at,0,.046,.006,trim);
  stone(at,0,0,.052,ink,false);
  for(const s of [-1,1]) {
    // The crown has a sunburst setting; serpents and jaws have slit pupils.
    const eye=id==='viper'||id==='abyss', royal=id==='monarch'||id==='elegy';
    const sides=royal?10:eye?8:id==='rift'?6:4;
    for(const [r,x,tint] of [[.041,.028,bronze],[.038,.034,trim],[.031,.041,ink],[.026,.044,trim]]){
      const seat=new T.CylinderGeometry(r*.82,r,.009,sides).rotateZ(-s*pi/2);
      seat.scale(1,eye?.62:1,royal?1:1.31);
      seat.translate(s*x,0,z(at));
      add(seat,tint);
    }
    const heart=new T.IcosahedronGeometry(sides===4 ? .017 : .020,1);
    heart.scale(.67,eye?.6:1,royal?1:1.34).translate(s*.048,0,z(at));
    heart.computeVertexNormals();
    add(heart,glow,lit);
    if(eye) add(new T.OctahedronGeometry(.01).scale(.42,1,.43).translate(.061*s,0,z(at)),ink);
    if(royal) for(let j=0;j<10;j++){
      const a=j*pi/5;
      stone(at+.034*Math.cos(a)/span,.034*Math.sin(a),s*.04,.004,light);
    }
    for(let j=0;j<8;j++){
      const a=j*pi/4;
      stone(at+Math.cos(a)*.043/span,Math.sin(a)*.043,s*.019,.0055,j%2?trim:light,j%2===0);
    }
    if(!moon) for(let j=0;j<5;j++) add(new T.OctahedronGeometry(.004).scale(.92,2.1,1)
      .translate(s*.047,.037,0).rotateX(2*j*pi/5),j%2?light:glow,orbit);
  }
  const fire=enamel(left);
  for(const batch of [metal,lit,orbit]){
    if(!batch.length) continue;
    const model=new T.Mesh(mergeGeometries(batch),batch===metal?relicSteel(id,w.steel):fire);
    if(batch===metal) { model.name='jin-blade'; model.castShadow=model.receiveShadow=true; }
    if(batch===orbit) { model.name='constellation'; model.position.z=z(at); }
    group.add(model);
  }
  return tagTree(group,CLS.actor);
}

export function createJinBlades(right:T.Object3D,left:T.Object3D,actorLayer?:number) {
  const models=new Map<string,T.Group>();
  return (show:boolean,dual:boolean,length:number,width:number)=>{
    for(const m of models.values()) m.visible=false;
    if(!show) return;
    for(const hand of dual?[right,left]:[right]){
      const name=dual?(hand===left?'jin-daga-izquierda':'jin-daga-derecha'):'jin-filo';
      const key=name+'-'+length+'-'+width;
      let model=models.get(key);
      if(!model) {
        const p=JIN_BLADE_PROFILE;
        model=sculptJin({
          id:name,sigil:'moon',form:dual?'dual':'katana',len:length,
          profile:{...p,base:dual?.113:p.base,width:p.width*width,curve:p.curve*width,belly:p.belly*width,taper:p.taper*width},
          steel:0x34122a,glow:0xff283a,accent:0xff9c55
        },hand===left);
        model.name=name;
        if(actorLayer!==undefined) model.traverse(o=>o.layers.enable(actorLayer));
        hand.add(model);
        models.set(key,model);
      }
      model.visible=true;
    }
  };
}
