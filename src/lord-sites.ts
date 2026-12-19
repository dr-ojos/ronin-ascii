// Dressing follows the location of an encounter, never the boss's moving feet.
// No random gameplay rolls, new colliders or changes to the navigation mesh.
import * as T from 'three';
import { hordeFog } from './horde-fog';
import { peacefulErrant } from './errant-duel';
import { Carving, type Point } from './realm-craft';
import { styles, type Style, type Site, type Finish } from './lord-styles';
import { engrave, swatch } from './lord-materials';
import { siteAreas, siteFade, siteRock } from './lord-ground';
import { CLS, tagMat } from './materials';
import { seeded, sanctums, TEMPLES } from './map';
import { realms } from './realms';
import type { Camp,Enemy,EnemyKind } from './types';

const {sin,cos,PI,abs}=Math;
const tau=2*PI;
type Height=(x:number,z:number)=>number;
type Ground=readonly [Finish,number,number];
const palette:Record<Site,Ground>={
  // stone, mineral tint, airborne pollen / embers
  glacier:['ice',0xaccce5,0xb3edff],foundry:['basalt',0xab7870,0xff8233],
  grove:['moss',0xabb581,0xffdd85],tidal:['ice',0x669c9c,0x84ffdf],
  royal:['tracery',0xbd9e8c,0xffba61],grave:['basalt',0x908a92,0xd8bed2],
  astral:['tracery',0x79659a,0xc585ff],web:['moss',0x776481,0xdccaff],
  tempest:['ice',0x7788a5,0x9debff],solar:['tracery',0xdec28a,0xffde88],
  hunt:['moss',0x788390,0xff595a],thorn:['moss',0x86915b,0xc7fe75],
};

const crags=Array.from({length:5},(_,index)=>{
  // Bedding planes, shear and a broken crown, shared across rock piles.
  const rock=new T.DodecahedronGeometry(1,0);
  const v=rock.attributes.position;
  for(let i=0;i<v.count;i++){
    let x=v.getX(i),y=v.getY(i),z=v.getZ(i);
    const f=1+.13*sin(5*z+index+4*y)*cos(9*x-y);
    x=x*f+y*.25; z=z*f-y*.12;
    y=T.MathUtils.clamp(y,-.77,.76)+x*.19+.079*sin(7*z+index+5*x);
    v.setXYZ(i,x,y,z);
  }
  rock.computeVertexNormals();
  return rock;
});
const leaf=new T.IcosahedronGeometry(1,0);
const q=(x:number,y:number,z:number)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));

// Jagged outcrops with interrupted strata and secondary fractures.
const outcrops=Array.from({length:8},(_,i)=>{
  const r=seeded(813+i),n=18,levels=12,geo=new T.PlaneGeometry(1,1,n,levels);
  const positions=geo.attributes.position;
  const radius=Array.from({length:n},()=>.59+r()*.62);
  const cap=Array.from({length:n},()=>.79+r()*.13);
  for(let j=0;j<=levels;j++){
    const t=j/levels,lip=j%4===0?.076:0;
    for(let k=0;k<=n;k++){
      const a=tau*(k%n)/n,crease=sin(17*a+3*i+t*21);
      const w=(.94-.4*t*t+lip+.078*crease)*radius[k%n];
      const y=t*cap[k%n]+.11*t*sin(a+i)+.032*crease;
      const foot=j===0,top=j===levels;
      const ridge=(f:number)=>Math.sign(f)*Math.pow(abs(f),.66)*w;
      positions.setXYZ(j*(n+1)+k,top?.07:ridge(cos(a))+.12*t,top?.87:foot?-.19:y,top?0:ridge(sin(a)));
    }
  }
  geo.computeVertexNormals();
  return geo;
});

function hordeBoss(c:Camp){
  return c.massAttack||c.dungeonHorde?c.boss:undefined;
}

function siteGeometry(style:Style,camp:Camp,kind:EnemyKind,height:Height,compact:boolean) {
  const {site,trim,relief}=style;
  const [finish,pigment,glint]=palette[site];
  const rockColor=new T.Color(pigment).multiplyScalar(site==='foundry'?.24:.48).getHex();
  const hash=Array.from(kind).reduce((a,c)=>Math.imul(a^c.charCodeAt(0),16777619),2166136261);
  const rand=seeded(hash), root=new T.Group();
  root.name='boss-site';
  root.userData.kind=kind;
  const x0=camp.x,z0=camp.z,y0=height(x0,z0);
  root.position.set(x0,y0,z0);
  const temple=TEMPLES.find(p=>p.guardian===kind && p.technique===camp.technique);
  const province=realms.findIndex(r=>r.ids[0]===kind);
  const angle=temple?.facing??sanctums[province]?.ry??0;
  root.rotation.y=angle;
  const sample=(x:number,z:number)=>height(x0+x*cos(angle)+z*sin(angle),z0-x*sin(angle)+z*cos(angle))-y0;
  const radius=compact?6.9:camp.dungeonRoom?Math.min(14,camp.r*.82):camp.worldEvent?19:temple?10:province!==-1?14:11.6;
  const stone=new Carving(),metal=new Carving(),detail=new Carving(),light=new Carving();
  const cinder=0x292122,bronze=0xa87842;
  const scale=compact?.28:camp.worldEvent?1.39:camp.dungeonRoom?.79:temple?.82:1;
  function chip(x:number,y:number,z:number,r:number,h:number,c=rockColor){
    stone.add(crags[Math.floor(rand()*5)],c,[x,y,z],[r,h,r*(.58+rand()*.53)],q(rand()*.26,rand()*tau,rand()*.33-.17));
  }
  function chain(a:Point,b:Point,sag:number){
    const at=(t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*t*(1-t)*sag,a[2]+(b[2]-a[2])*t];
    metal.sweep(0x604334,[a,at(.5),b],.026,.026,13,5);
    for(let j=0;j<=15;j++)metal.rod(trim,at(j/16),at((j+.52)/16),.042,.042,5);
  }
  function column(x:number,y:number,z:number,h:number,r:number){
    const count=Math.max(3,Math.floor(h/.94));
    const unit=h/count,twist=rand();
    stone.block(rockColor,[x,y+.19,z],[3.25*r,.54,3.25*r],0,twist);
    for(let i=0;i<count;i++){
      const a=y+i*unit,w=r*(1.12-i/count*.32);
      stone.rod(rockColor,[x,a,z],[x,a+unit,z],w,w*.96,10);
      if(i%2===0)metal.rod(bronze,[x,a,z],[x,a+.068,z],w*1.13,w*1.1,10);
    }
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      const p=(k:number,v:number):Point=>[x+k*r*cos(a),y+v,z+k*r*sin(a)];
      stone.rod(rockColor,p(1.05,.42),p(.78,h-.24),.17*r,.115*r,6);
      if(i%2===0)metal.jewel(trim,p(1,h-.4),[.085,.225,.085]);
    }
    stone.rod(rockColor,[x,y+h-.33,z],[x,y+h+.03,z],r*.85,r*1.28,8);
    metal.rod(trim,[x,y+h-.1,z],[x,y+h,z],1.26*r,1.33*r,8);
  }

  // Distinct silhouettes above the combat plane. Gaps down both axes keep
  // the approach to a temple, portal or chest open.
  const count=compact?4:site==='royal'||site==='web'?6:8;
  for(let i=0;i<count;i++){
    const a=(i+.5)*tau/count+(rand()-.5)*.16;
    const d=radius*(.94+.18*rand());
    const x=sin(a)*d,z=cos(a)*d,y=sample(x,z);
    const back=z<0, h=(2.9+rand()*2.5+relief*.19)*scale*(back?1:.48);
    const side=x>0?1:-1;
    if(!Number.isFinite(y)||abs(y)>4.9)continue;
    const p=(dx:number,v:number,dz=0):Point=>[x+dx*side*scale,y+h*v,z+dz*scale];
    for(let j=0;j<13;j++){
      const b=j*2.4, r=scale*(.36+rand()*.95);
      const X=x+cos(b)*j*.18*scale,Z=z+sin(b)*j*.16*scale;
      const floor=sample(X,Z);
      if(abs(floor-y)<2)chip(X,floor+.16*r,Z,r,r*(1-j*.053));
    }
    if(!compact&&!camp.dungeonRoom&&!camp.town){
      for(let j=0;j<7;j++){
        const X=x+side*(1.7+rand()*3)*scale,Z=z+(j-3)*1.12*scale;
        const bottom=sample(X,Z);
        if(abs(bottom-y)>3)continue;
        const rise=h*(.29+rand()*.79)*(formalSite(site)?.41:1);
        stone.add(outcrops[(i+j)%8],rockColor,[X,bottom-.19,Z],
          [(.81+rand()*1.55)*scale,rise,(.8+rand()*1.45)*scale],q(.14*rand(),rand()*tau,-side*.21));
      }
    }
    if(site==='glacier'||site==='tidal'||site==='foundry'){
      for(let j=0;j<7;j++){
        const k=j-3, rise=(1-abs(k)*.168)*(.82+rand()*.32);
        const w=(.43+rand()*.48)*scale;
        const base=p(k*.65,-.05,rand()-.5),top=p(k*.88+.34,rise,.09);
        const end:Point=[top[0]+k*.06,top[1]+(site==='foundry'?.13:.26*h),top[2]-.26];
        const high=rise*h*(.67+.51*rand()), dir=q(rand()*.24,rand()*tau,-side*(k*.1+.17));
        stone.add(outcrops[(j+i)%8],site==='foundry'?cinder:rockColor,base,[w*1.7,high,w*1.5],dir);
        if(site!=='foundry') detail.add(outcrops[j],0x7395ab,base,[w*.69,high*1.29,w*.72],q(.19,.4,-side*k*.2));
        if(j%2===0){
          const vein:Point[]=[base,p(k*.7+.13,rise*.35,w*.68),p(k*.78+.36,rise*.61,w*.59),top,end];
          light.sweep(glint,vein,.027*scale,.002,9,4);
        }
      }
      if(site==='foundry'&&back&&!compact)chain(p(-2,.44),p(2,.48),h*.17);
      if(site==='tidal')for(let j=0;j<5;j++){
        const b=j*.9;
        detail.sweep(0x77bbaa,[p(0,0,-1),p(sin(b),.32,-1),p(sin(b)*1.4,.62,cos(b)),p(.7*sin(b),.93,cos(b))],.17*scale,.004);
      }
    }else if(site==='grove'||site==='thorn'||site==='hunt'){
      const pale=site==='hunt'?0x777985:0x755b46;
      const limb:Point[]=[p(-.37,-.08),p(.21,.32,.27),p(-.35,.68),p(.22,1.19,-.41)];
      stone.sweep(pale,limb,.73*scale,.054*scale,16,9);
      for(let j=0;j<9;j++){
        const sign=j%2?1:-1, b=j*2.39;
        const v=.26+.56*rand(),reach=sign*(rand()+1.13), tip=p(reach,v+.41,sin(b));
        const fork=p(reach*.6,v+.18,cos(b)*.5);
        stone.sweep(pale,[p(.07,v),fork,tip],.22*scale,.006,8);
        detail.sweep(site==='thorn'?0xb89676:pale,[fork,p(reach,v+.26,cos(b)),p(reach*1.28,v+.35,cos(b))],.083*scale,.003,6);
        const u=2.3*cos(b),w=2.3*sin(b);
        stone.sweep(pale,[p(.17,.23),p(u*.42,.091,w*.4),p(u,-.04,w)],.22*scale,.017,6);
        if(site==='grove'||site==='thorn')for(let k=0;k<48;k++){
          const b=k*2.39,l=(.083+rand()*.22)*scale;
          detail.add(leaf,k%7===1?0xb99b52:site==='thorn'?0x473846:0x48633c,[tip[0]+l*sin(b)*3,tip[1]+rand()*l*2,tip[2]+l*cos(b)*3],[l,.12*l,.5*l],q(.4,b,b*.21));
        }
      }
      if(site==='hunt')light.jewel(glint,p(0,.33,.59),[.046,.19,.046]);
    }else if(site==='web'||site==='grave'){
      for(let j=0;j<4;j++){
        const w=(j-2)*.65,rise=1-j*.14;
        const path:Point[]=[p(.6,-.04,w),p(.68,.49*rise,w),p(-.27,rise,w),p(-2.1,rise*1.13,w+.1)];
        detail.sweep(0xd2bd9a,path,.33*scale,.013,14,8);
        metal.rod(bronze,path[0],p(.67,.17,w),.356*scale,.319*scale);
      }
      if(site==='web'){
        const at=(t:number,b:number)=>p(-.75+1.52*t*cos(b),.54+.44*t*sin(b),-.61+.28*t);
        for(let j=0;j<12;j++){
          const b=j*tau/12;
          detail.rod(0xeae7fe,at(0,b),at(1,b),.016*scale,.009*scale,3);
          for(let k=1;k<7;k++)detail.rod(0xc3bddd,at(k/7,b),at(k/7,b+tau/12),.009*scale,.006*scale,3);
        }
      }else if(!compact)for(let j=0;j<4;j++){
        const r=.37+rand()*.28;
        stone.block(rockColor,p(-1-rand(),.08,(j-2)*.74),[r,.68+rand(),.22],.38*rand(),a);
      }
    }else{
      column(x,y,z,h,.63*scale);
      if(site==='royal'){
        const end=p(1.59,.88),start=p(-1.59,.88);
        metal.rod(trim,start,end,.06,.06);
        for(const s of [-1,1]){
          // A wind-blown, torn double pennant with stitched edges.
          for(let j=0;j<12;j++){
            const b=(.64+j*.066)*s;
            const tail=.25+rand()*.14+.06*cos(j*.62);
            detail.sweep(j===0||j===11?trim:0xa12c39,[p(b,.88),p(b+.13,.72,-.25),p(b+.24,.59,.08),p(b+.45,tail,-.41)],.059*scale,.035*scale,7,4);
          }
        }
      }else if(site==='tempest'){
        for(let j=-1;j<=1;j++){
          const r=.42*scale;
          metal.jewel(trim,p(j*.52,1.05),[r*.48,h*(j?.29:.46),r*.51],-side*j*.19);
          light.jewel(glint,p(j*.52,1.06,.19),[.034,h*.24,.025],-side*j*.19);
        }
      }else{
        const r=h*.239;
        const phase=site==='solar'?tau:PI*1.48;
        metal.ring(trim,p(0,1.24),r,.078*scale,false,phase,-.65);
        for(let j=0;j<relief*2;j++){
          const b=j*phase/(relief*2)-.65;
          metal.jewel(trim,[x+r*cos(b),y+h*1.24+r*sin(b),z],[.076*scale,r*(j%2?.19:.39),.096*scale],b-PI/2);
        }
        light.jewel(glint,p(0,1.24),[.11*scale,.35*scale,.12*scale]);
      }
    }
  }

  // Broken pavement and scatter. Each fragment sits on a local tangent
  // plane so a ledge or a step cannot stretch the floor over empty space.
  const formal=formalSite(site);
  const n=compact?46:146;
  for(let j=0;j<n;j++){
    const a=j*2.39996, d=radius*(.41+.74*rand()), x=d*cos(a),z=d*sin(a);
    const y=sample(x,z),w=(.13+rand()*.66)*scale;
    if(abs(y)>3.4)continue;
    if(formal && j%2===0 && abs(y-sample(x+w,z+w))<.18){
      stone.block(rockColor,[x,y-.044,z],[w*1.79,.12,w],.023,a,.02);
    }else{
      chip(x,y-.013,z,w,.06+w*.13);
      if(j%3===1){
        for(let k=0;k<5;k++){
          const size=.055+rand()*.064;
          detail.add(leaf,k===0?trim:rockColor,[x+.38*sin(k),y+size,z+.32*cos(k)],[size,.12+rand()*.32,size*.65],q(rand()*.4,k,rand()-.5));
        }
      }
    }
  }

  // Fade through obstructing scenery along the camera-to-player segment.
  // Keep opaque depth for the glyph pass and for enemy attack telegraphs.
  const sight={value:new T.Vector3()},target={value:new T.Vector3()};
  const presence={value:hordeBoss(camp)?0:1};
  const solids:T.Mesh[]=[];
  function batch(pieces:Carving,material:T.MeshStandardMaterial){
    const g=pieces.finish();
    if(!g.attributes.position.count){g.dispose();material.dispose();return;}
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'|periphery';
    material.onBeforeCompile=(sh,r)=>{
      compile.call(material,sh,r);
      sh.uniforms.siteFocus=sight;
      sh.uniforms.siteTarget=target;
      sh.uniforms.sitePresence=presence;
      sh.fragmentShader='uniform float sitePresence; uniform vec3 siteFocus,siteTarget;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec3 endView=(viewMatrix*vec4(siteFocus,1.)).xyz;
        float segment=clamp(dot(-vViewPosition,endView)/max(.01,dot(endView,endView)),0.,1.);
        float clearance=length(vViewPosition+endView*segment);
        vec3 bossView=(viewMatrix*vec4(siteTarget,1.)).xyz;
        float toward=clamp(dot(-vViewPosition,bossView)/max(.01,dot(bossView,bossView)),0.,1.);
        clearance=min(clearance,length(vViewPosition+bossView*toward));
        float reveal=smoothstep(.84,2.24,clearance)*smoothstep(.36,2.1,length(vViewPosition));
        float pixel=fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)));
        if(sitePresence<1.){
          // Keep depth testing intact while the highest tips emerge from the mist.
          reveal*=smoothstep(0.,.57,sitePresence);
          pixel=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
        }
        if(reveal<=pixel)discard;
      `);
    };
    const mesh=new T.Mesh(g,tagMat(material,CLS.ground));
    mesh.receiveShadow=true;
    solids.push(mesh);
    root.add(mesh);
  }
  const paint=(f:Finish,repeat:number,metalness=.04)=>engrave(new T.MeshStandardMaterial({
    side:T.DoubleSide,vertexColors:true,roughness:metalness>.3?.46:.79,metalness
  }),f,repeat,.97);
  const inlay:Finish=site==='royal'?'damask':site==='grave'||site==='web'?'ivory':site==='glacier'||site==='tidal'?'ice':formal?'gilt':'moss';
  batch(stone,paint(finish,.36));
  batch(detail,paint(inlay,.73));
  batch(metal,paint(site==='tempest'?'steel':'gilt',.88,.49));
  batch(light,new T.MeshStandardMaterial({vertexColors:true,emissive:glint,emissiveIntensity:1.21}));

  const dust=new T.BufferGeometry();
  const seeds=new Float32Array((compact?45:156)*3);
  for(let i=0;i<seeds.length;i+=3){
    const a=rand()*tau,r=radius*(.39+rand()*.8);
    seeds[i]=r*sin(a); seeds[i+1]=rand()*4;seeds[i+2]=r*cos(a);
  }
  dust.setAttribute('position',new T.BufferAttribute(seeds,3));
  const clock={value:0};
  const mist=tagMat(new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:clock,presence,tint:{value:new T.Color(glint)},drift:{value:site==='glacier'?-.58:site==='foundry'?.68:.19}},
    vertexShader:`
      uniform float time,drift;
      varying float strength;
      void main(){
        vec3 p=position;
        p.y=mod(p.y+time*drift,4.);
        p.x+=sin(time*.64+position.z)*.63;
        strength=sin(p.y*.785)*(.54+.26*cos(time*1.3+p.x*23.));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(54./max(1.,-mv.z),1.,9.);
      }`,
    fragmentShader:`
      uniform float presence;
      uniform vec3 tint;
      varying float strength;
      void main(){
        float a=max(0.,1.-length(2.*gl_PointCoord-1.));
        gl_FragColor=vec4(tint,presence*strength*a*a);
      }`
  }),CLS.light);
  root.add(new T.Points(dust,mist));
  const fog=hordeBoss(camp)?hordeFog(radius,sample,rand,glint,clock,sight,target):null;
  if(fog)root.add(fog);
  const ground=swatch(finish);
  let progress=0;
  let groundWeight=fog?0:1;
  return {
    root, kind, radius, ground,
    // Only the scenery lingers. The encounter and its enemies can be
    // removed immediately, including during an unfinished entrance.
    advance(dt:number,active:boolean){
      if(!fog)return active;
      progress=T.MathUtils.clamp(progress+(active?dt/2.4:-dt/3),0,1);
      fog.material.uniforms.density.value=T.MathUtils.smoothstep(progress,0,.72);
      presence.value=T.MathUtils.smoothstep(progress,.12,1);
      const drop=4.5*(1-presence.value)**2;
      for(const mesh of solids)mesh.position.y=-drop;
      if(ground.ready.value)groundWeight=Math.min(presence.value,groundWeight+dt);
      return active||progress>0;
    },
    get groundWeight(){return groundWeight;},
    tick(time:number,hero:T.Vector3,boss?:Enemy){
      clock.value=time;
      sight.value.copy(hero);sight.value.y+=1.08;
      if(boss?.g){
        target.value.copy(boss.g.position);
        target.value.y+=boss.scale*.78;
      }else if(!fog)target.value.copy(sight.value);
    },
    dispose(){
      root.removeFromParent();
      fog?.dispose();
      for(const o of root.children)if(o instanceof T.Mesh||o instanceof T.Points){
        o.geometry.dispose();o.material.dispose();
      }
    }
  };
}

const loaded=new Map<Camp,ReturnType<typeof siteGeometry>>();
function formalSite(site:Site){return site==='solar'||site==='royal'||site==='astral'||site==='tempest';}
export function clearLordSites(){
  siteAreas.value.forEach(area=>area.z=0);
  loaded.forEach(site=>site.dispose());
  loaded.clear();
}

// Retain fixed sites after the victory. The mobile bosses leave only small,
// temporary traces in the clearing where the encounter began.
export function updateLordSites(scene:T.Scene,camps:Camp[],foes:Enemy[],hero:T.Vector3,inside:boolean,time:number,height:Height,dt=0){
  const nearby=new Map<Camp,{kind:EnemyKind;score:number;compact:boolean}>();
  function offer(c:Camp,kind:EnemyKind|undefined,active:boolean){
    const lord=hordeBoss(c);
    if(!kind||!styles[kind]||(lord&&kind!==lord))return;
    const d=(hero.x-c.x)**2+(hero.z-c.z)**2;
    const compact=!!(c.route||c.hunter||c.town||c.villageRaid||(!c.name&&!c.finalBoss&&!c.massAttack&&!c.worldEvent&&!c.temp&&!inside&&c.z>-1300));
    const range=(compact?30:inside?43:70)+(loaded.has(c)?9:0);
    if(d>range*range)return;
    const score=lord?-Infinity:d-(active?800:0)-(kind===c.boss?500:0)-(loaded.has(c)?90:0);
    if(score<(nearby.get(c)?.score??Infinity))nearby.set(c,{kind,score,compact});
  }
  if(!inside)for(const c of camps)if(!c.temp&&!c.route&&!c.wildlife&&c.name)offer(c,c.boss??c.elite,false);
  for(const e of foes)if(e.hp>0&&!peacefulErrant(e))offer(e.camp,e.kind,true);
  // Keep the horde in one of the three terrain slots through the last
  // wisp, even if a patrol moves closer while the arena is dissolving.
  for(const [c,art] of loaded){
    const active=nearby.get(c)?.kind===art.kind;
    if(!art.advance(dt,active))continue;
    if(!active)nearby.set(c,{kind:art.kind,score:-Infinity,compact:false});
  }
  const ranked=[...nearby].sort((a,b)=>a[1].score-b[1].score);
  const candidates:typeof ranked=[];
  for(const entry of ranked){
    const [camp,v]=entry;
    if(candidates.some(([c,other])=>v.kind===other.kind&&Math.hypot(c.x-camp.x,c.z-camp.z)<6))continue;
    candidates.push(entry);
    if(candidates.length===siteAreas.value.length)break;
  }
  for(const [c,site] of loaded)if(!candidates.some(([camp,v])=>camp===c&&v.kind===site.kind)){
    site.dispose();loaded.delete(c);
  }
  siteAreas.value.forEach(area=>area.z=0);
  let slot=0;
  for(const [c,{kind,compact}] of candidates){
    let art=loaded.get(c);
    if(!art){
      art=siteGeometry(styles[kind]!,c,kind,height,compact);
      art.advance(dt,true);
      scene.add(art.root);loaded.set(c,art);
    }
    art.tick(time,hero,foes.find(e=>e.camp===c&&e.kind===kind));
    if(!inside){
      const {map,offset,ready}=art.ground;
      if(ready.value){
        siteRock.value=map;
        siteFade.value.setComponent(slot,art.groundWeight);
        siteAreas.value[slot++].set(art.root.position.x,art.root.position.z,art.radius*1.7,offset.x+2*(1-offset.y));
      }
    }
  }
}
