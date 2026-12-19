import * as T from 'three';
import { Carving, type Point } from './realm-craft';
import { engrave, dressSurfaces, swatch } from './lord-materials';
import { styles, type Style, type Visor } from './lord-styles';
import { fitBeastHead } from './lord-fit';
import { isLycaon } from './event-balance';
import type { EnemyKind, EnemyModel } from './types';

const sides=[-1,1];
const {sin,cos,PI}=Math;
const iron=0x484959;

// The cheek, brow, nose and lower jaw are separate lobes on a continuous
// convex shell. Keep the engraving and pupils registered to the same UVs.
export function face(type:Visor, aura:number) {
  const {map,offset,ready}=swatch(type);
  const skull=type==='skull', helm=type==='knight';
  const eyes=skull||type==='dragon'?.657:helm?.582:type==='lion'?.57: .686;
  const spacing=type==='porcelain'||type==='oak'||type==='rime'?.226:.186;
  const geo=new T.PlaneGeometry(1,1,48,42);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),a=2*u-1,b=v-eyes;
    const f=Math.abs(a);
    const oval=(x:number,y:number,w:number,h:number)=>Math.exp(-(((f-x)/w)**2+((b-y)/h)**2));
    const arch=.023*oval(.4,.092,.43,.112)+.019*oval(.56,-.145,.29,.13);
    const nose=(helm?.022:skull?.014:.047)*oval(0,-.13,.25,.22);
    const mouth=(helm?.006:.019)*oval(.25,-.32,.39,.11);
    const chin=1-(skull?.37:.22)*(1-T.MathUtils.smoothstep(v,0,.37));
    const x=sin(a*1.32)*.131*chin;
    const y=.024+b*(skull?.249:.269)-.022*f*f*(1-v);
    const z=.161+arch+nose+mouth-.112*f*f-.039*b*b-.01*oval(.37,0,.18,.053);
    position.setXYZ(i,x,y,z);
    uv.setXY(i,(offset.x+.012+.976*u)/2,(offset.y+.012+.976*v)/2);
  }
  geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.005,roughness:skull?.76:.46,
    metalness:skull?.07:.39,side:T.DoubleSide});
  mat.userData.asciiSkin=true;
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{iris:{value:new T.Color(aura)},center:{value:new T.Vector2(.5+offset.x,eyes+offset.y)},visorReady:ready});
    sh.fragmentShader='uniform vec3 iris; uniform vec2 center; uniform float visorReady;\n'+sh.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec2 deltaEye=abs(2.*vMapUv-center);
        float shine=1.-smoothstep(.008,.048,length(vec2(deltaEye.x-${spacing},deltaEye.y*2.25)));
        totalEmissiveRadiance+=iris*shine*2.6+diffuseColor.rgb*.21;
        diffuseColor.rgb*=1.47;
        if(visorReady<.5) discard;
      `);
  };
  mat.customProgramCacheKey=()=> 'lord-eyes-'+spacing;
  return new T.Mesh(geo,mat);
}

// A pointed, folded plate, curved lengthwise along a cubic spline.
// The ridge and hem catch separate highlights when the wearer turns.
function lame(c:Carving,color:number,knots:Point[],width:number,side:number,sharp=1) {
  const spline=new T.CatmullRomCurve3(knots.map(k=>new T.Vector3(...k)));
  const g=new T.PlaneGeometry(1,1,4,10),pos=g.attributes.position;
  for(let r=0;r<=10;r++){
    const t=r/10,at=spline.getPoint(t),dir=spline.getTangent(t);
    const w=width*(.19+sin(PI*(.19+.8*t))**.65)*(1-sharp*t**4);
    for(let j=0;j<5;j++){
      const f=j/2-1;
      pos.setXYZ(r*5+j,at.x-dir.y*w*f*side,at.y+dir.x*w*f*side,
        at.z+w*(.46-.58*Math.abs(f)));
    }
  }
  g.computeVertexNormals();
  c.add(g,color,[0,0,0],[1,1,1]);
  g.dispose();
}

function harness(s:Style,helm:Carving,bib:Carving,skirt:Carving) {
  const {trim,relief:n,mask,site}=s;
  const base=new T.Color(trim).multiplyScalar(.32).getHex();
  const open=site==='grove'||site==='thorn'||site==='tempest';
  // Overlapping rings bridge the moving jaw and the cuirass. Their flared
  // bases follow the chest so the neck can rotate freely within the rim.
  for(let i=0;i<3;i++){
    const y=.065-i*.032,r=.095+i*.014;
    bib.rod(i===1?base:iron,[0,y+.017,0],[0,y-.026,0],r,r+.017,24);
    bib.ring(trim,[0,y+.014,0],r+.002,.003,true);
  }
  for(const d of sides){
    const out=mask==='lion'?.255:open?.31:.206;
    const h=.073+n*.021;
    const root:Point=[d*.087,.046,.107];
    const tip:Point=[d*out,h,-.083];
    const arc:Point[]=[root,[d*.151,.093,.046],[d*out*.96,h*.63,-.026],tip];
    helm.sweep(trim,arc,.021,.0006,16,9);
    if(open)helm.sweep(trim,[arc[1],[d*.174,h*.7,.028],[d*.157,h+.048,-.057]],.016,.001);
    for(let i=0;i<3;i++){
      const y=.041-i*.048;
      lame(helm,i===1?trim:base,[[d*.094,y,.113],[d*.146,y-.024,.069],[d*(.16+.012*i),y-.08,-.039]],.022,d);
    }
    // Layered gorget, overlapping spaulders and chased borders.
    for(let j=0;j<4;j++){
      const y=-.109*j*.68;
      const z=.269-j*.012;
      const p:Point[]=[[0,y-.18,z],[d*.127,y-.128,z-.021],[d*.205,y-.073,.168],[d*.238,y-.039,.018]];
      lame(bib,j%2?base:iron,p,.06,d,.28);
      bib.sweep(trim,p.map(([x,b,a])=>[x,b-.045,a+.008]),.007,.0025,11);
      const reach=.313+n*.011-j*.017;
      const wing:Point[]=[[d*.103,y-.008,.117],[d*.224,y+.025,.15],[d*reach,y+.018,.095],
        [d*(reach+.061),y+(j?-.09:open?.19:.082),-.04]];
      lame(bib,j===0?trim:base,wing,.057,d);
      bib.sweep(trim,wing,.009,.0015);
      bib.jewel(trim,[d*.214,y+.005,.188],[.011,.011,.012],0,0,true);
    }
    for(let j=0;j<3;j++){
      const x=d*(.052+j*.071),z=.185-.037*j;
      const p:Point[]=[[x,0,z],[x*1.18,-.158,z+.025],[x*1.48,-.285-.083*(j===1?1:0),z+.05]];
      lame(skirt,j===1?base:iron,p,.051,d,.32);
      skirt.sweep(trim,p,.004,.002);
    }
    const clasp:Point=[0,-.156,.303];
    for(let i=0;i<n;i++){
      const t=i/n;
      bib.jewel(trim,[d*(.012+t*.176),-.146+.135*t*t,.304-.113*t*t],[.009,.011,.01],0,0,true);
    }
    bib.sweep(trim,[clasp,[d*.052,-.099,.287],[d*.018,-.039,.223]],.007,.002);
  }
  bib.ring(trim,[0,-.16,.3],.048,.007);
  bib.jewel(s.trim,[0,-.16,.302],[.034,.057,.018]);
}

function mantle(c:Carving,style:Style,kind:EnemyKind){
  const {relief:n,trim,body}=style;
  const chitin=kind==='morveth'||kind==='nayra'||kind==='selyth'||kind==='karvax';
  const fur=body==='fur' || kind==='silene';
  const demon=kind==='vorag'||kind==='noctiluma'||kind==='hielmora'||kind==='azhrak'||kind==='grathul';
  const x0=chitin?.16:fur?.12:.11;
  const y0=chitin?.23:fur?.02:.34;
  const z0=chitin?.17:fur?.065:.11;
  const span=chitin?.44:fur?.32:.41;
  const count=fur?33:demon?4:Math.min(7,n+1);
  for(const d of sides)for(let i=0;i<count;i++){
    const t=i/count,angle=t*PI*1.32;
    const k=sin(i*13.7+d)*.041;
    const colour=new T.Color(trim).multiplyScalar(.24+.47*(cos(i*2.7)*.5+.5)).getHex();
    if(fur){
      const r=.168+.061*sin(i*1.22),a=angle-.9;
      const p:Point[]=[[d*x0*cos(a),y0+x0*sin(a),z0],
        [d*r*1.22*cos(a),r*1.26*sin(a),-.079],
        [d*(span+k)*cos(a+.23),.34*sin(a+.23)-.11,-.22+k],
        [d*(span+k)*1.24*cos(a+.29),.42*sin(a+.29)-.18,-.37+k]];
      lame(c,colour,p,.043,d);
    } else if(chitin) {
      const x=d*(.24+.13*sin(t*PI)),z=.38-t*.82;
      const path:Point[]=[[d*x0,y0-.081,z],[x,.31+k,z-.06],[x*1.33,.424+k,z-.19],[x*1.42,.47+k,z-.3]];
      lame(c,colour,path,.064,d);
      c.sweep(trim,path,.011,.001,7,5);
    } else if(demon){
      // The host's shoulders start much closer together than the titans'.
      // Seat curved gorget lames below the collarbone and clear the horns.
      const y=.146-.054*i;
      const path:Point[]=[[0,y-.093,.16],[d*.119,y-.018,.151],[d*.207,y+.036,.085],
        [d*(.348-.026*i),y+.082-.07*t,-.035]];
      lame(c,colour,path,.033,d,.62);
      c.sweep(trim,path,.005,.001,9,5);
      c.jewel(trim,[d*.146,y+.016,.159],[.008,.012,.009],0,0,true);
      if(i===0) c.sweep(trim,[[d*.181,y+.062,.09],[d*.275,.282,.042],[d*.312,.36,-.06]],.023,.001);
    } else {
      const x=d*(span+.08*sin(t*PI)), y=y0-.26*t;
      const barb=style.site==='thorn'||style.site==='glacier';
      const path:Point[]=[[d*x0,y-.08,z0+.045],[d*.20,y+.009,.17],[x*.74,y+.075,.063-.18*t],
        [x,y+(barb?.25:.025)-t*.14,-.085-.18*t]];
      lame(c,colour,path,.039,d);
      c.sweep(trim,path,.006,.001,8,5);
    }
  }
}

export function dressLordArt(model:EnemyModel,kind:EnemyKind,aura:number) {
  const style=styles[kind];
  if(!style)return;
  const {root}=model;
  const restoreHead=fitBeastHead(root,kind);
  dressSurfaces(model,style,kind==='wezaemon'||kind==='wezaemonOscuro'?.001:1);
  const additions:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
  function mount(socket:T.Object3D,mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
    mesh.name='lord-relief';
    socket.add(mesh);
    additions.push(mesh);
  }
  function metal(socket:T.Object3D,c:Carving){
    const finish=style!.body==='fur'?'fur':style!.body==='scale'?'scale':style!.trim===0xffc374?'gilt':'steel';
    const m=engrave(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:finish==='fur'?.03:.4,roughness:.53}),finish,3.3,.87);
    mount(socket,new T.Mesh(c.finish(),m));
  }
  const helm=root.getObjectByName('lord-mask'),bib=root.getObjectByName('lord-chest'),belt=root.getObjectByName('lord-belt');
  if(style.mask && helm && bib && belt){
    mount(helm,face(style.mask,aura));
    const a=new Carving(),b=new Carving(),c=new Carving();
    harness(style,a,b,c);
    metal(helm,a);metal(bib,b);metal(belt,c);
  }else{
    const anchor=isLycaon(kind)?'wolf':kind==='nayra'||kind==='morveth'?'abdomen':
      kind==='karvax'||kind==='selyth'?'heart':style.body==='fur'||kind==='silene'?'head':'chest';
    const socket=root.getObjectByName(anchor);
    if(socket && (socket instanceof T.Bone || isLycaon(kind))){
      const c=new Carving();
      mantle(c,style,kind);
      metal(socket,c);
    }
  }
  const dispose=model.dispose,dissolve=model.dissolve;
  if(dissolve) model.dissolve=p=>{
    dissolve?.(p);
    for(const item of additions)item.visible=p<.37;
  };
  model.dispose=()=>{
    restoreHead?.();
    for(const item of additions){
      item.removeFromParent();item.geometry.dispose();item.material.dispose();
    }
    dispose?.();
  };
}
