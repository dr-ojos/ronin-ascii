// Sculpt in joint space. One indexed surface per material and bone, including the
// overlapping vanes. +Z is the gaze direction, Y is up. Mirror the right limbs.
import * as T from 'three';
import { bindHead } from './griffin-head';

type Point = [number,number,number];
type Section = [...Point,number,number];
const V = T.Vector3, { sin, cos, PI } = Math;
function joint(parent:T.Object3D,x=0,y=0,z=0) {
  const g=new T.Group();
  parent.add(g);
  g.position.set(x,y,z);
  return g;
}

class Skin {
  positions:number[]=[];
  colors:number[]=[];
  uv:number[]=[];
  indices:number[]=[];

  vertex(p:T.Vector3,c:T.Color,u:number,v:number,cols:number) {
    const i=this.positions.length/3;
    this.positions.push(p.x,p.y,p.z);
    this.colors.push(c.r,c.g,c.b);
    this.uv.push(u,v);
    if(u>0 && v>0)this.indices.push(i-cols-1,i-cols,i, i-cols-1,i,i-1);
  }
  // Sweep asymmetric cross sections through the spine. The first radius
  // follows the local right axis and the second follows the bend.
  loft(color:number, sections:Section[], n=12, end=color, axis:Point=[1,0,0]) {
    const a=new V(...axis), base=new T.Color(color), tip=new T.Color(end);
    const points=sections.map(([x,y,z])=>new V(x,y,z));
    for(let j=0;j<sections.length;j++){
      const t=j/(sections.length-1), [, , ,w,h]=sections[j];
      const f=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
      const b=new V().crossVectors(f,a).normalize();
      a.crossVectors(b,f).normalize();
      for(let i=0;i<=n;i++){
        const u=i/n, ang=2*PI*u;
        const p=points[j].clone().addScaledVector(a,cos(ang)*w).addScaledVector(b,sin(ang)*h);
        this.vertex(p,base.clone().lerp(tip,t).multiplyScalar(.88+.12*sin(ang)),u,t,n+1);
      }
    }
  }
  oval(c:number,x:number,y:number,z:number,w:number,h:number,d:number,n=10){
    const rings:Section[]=[];
    for(let i=0;i<=n;i++){
      const t=PI*i/n;
      rings.push([x,y,z-d*cos(t),w*sin(t),h*sin(t)]);
    }
    this.loft(c,rings,n+2);
  }
  // Remap a complete loft into one cell of the material atlas.
  tile(left:number,bottom:number,gain:number){
    for(let i=0;i<this.uv.length;i+=2){
      this.uv[i]=left+.014+.469*this.uv[i];
      this.uv[i+1]=bottom+.482-.468*this.uv[i+1];
    }
    for(let i=0;i<this.colors.length;i++)this.colors[i]=gain*(.74+this.colors[i]*.3);
  }
  geometry(){
    const geom=new T.BufferGeometry();
    for(const [key,values,size] of [['position',this.positions,3],['color',this.colors,3],['uv',this.uv,2]] as const)
      geom.setAttribute(key,new T.Float32BufferAttribute(values,size));
    geom.setIndex(this.indices);
    geom.computeVertexNormals();
    return geom;
  }
  mount(parent:T.Object3D,material:T.Material){
    const m=new T.Mesh(this.geometry(),material);
    m.castShadow=m.receiveShadow=true;
    parent.add(m);
    return m;
  }
}

function grain(horn:boolean){
  const w=512,h=256,pixels=new Uint8Array(w*h*4);
  let seed=797;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const strands=Array.from({length:w},()=>rand());
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w*2*PI,t=y/h,index=(x+w*y)*4;
    const sweep=u*3+sin(t*7+sin(u)*3)*.27;
    const mottle=sin(8*sweep+t*7)*sin(3*sweep-6*t)+.47*sin(19*sweep+22*t);
    const hair=strands[Math.floor(x+5*sin(u*4+8*t)+2*sin(33*t+u)+w)%w];
    const scratch=sin(t*205+sin(3*u)*4+sin(u*15+t*3));
    const l=horn?.86+.067*mottle+.09*rand()+.037*scratch-.33*(scratch<-.95?1:0)
                :.77+.119*mottle+.16*rand()-.23*hair+.059*sin(sweep*3);
    pixels[index]=Math.min(255,l*255);
    pixels[index+1]=Math.min(255,l*248);
    pixels[index+2]=Math.min(255,l*238);
    pixels[index+3]=255;
  }
  return reliefMap(pixels,w,h);
}
function reliefMap(pixels:Uint8Array<ArrayBuffer>,w:number,h:number){
  const map=new T.DataTexture(pixels,w,h);
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

class Quills extends Skin {
  private seed=417;
  rand(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296;}
  feather(start:Point,end:Point,width:number,across:Point,bow:Point,root:number,tip:number,primary=false){
    const a=new V(...start), dir=new V(...end).sub(a), side=new V(...across).normalize();
    const normal=new V().crossVectors(side,dir).normalize(), curve=new V(...bow);
    const c0=new T.Color(root), c1=new T.Color(tip), gain=.74+this.rand()*.39;
    const under=new T.Color(.32,.35,.39);
    const n=primary?18:8, m=primary?6:4, notch=3+Math.floor(this.rand()*(n-3));
    const pale=c1.b>.39, du=primary?.107:.136, dv=primary?.35:.227;
    const u0=(pale?.51:.01)+this.rand()*(.479-du);
    const v0=.98-this.rand()*(.45-dv);
    const torn=this.rand()>.3;
    for(let j=0;j<=n;j++){
      const t=j/n, r=width*(.11+.89*sin(PI*(.12+.88*t))**.64)*(1-.24*t);
      const center=a.clone().addScaledVector(dir,t).addScaledVector(curve,4*t*(1-t));
      for(let i=0;i<=m;i++){
        const u=i/m, q=u*2-1, edge=Math.abs(q);
        const cut=torn && edge===1 && (j===notch || primary && j===notch-4 && i===0);
        const p=center.clone().addScaledVector(side,q*r*(cut?.54:1))
          .addScaledVector(normal,r*(.21*(1-edge)-.13*q*q))
          .addScaledVector(dir,edge*(cut?.027:-.03)*sin(PI*t));
        const col=c0.clone().lerp(c1,t**1.45).multiplyScalar(gain*(1-.17*edge+.09*(q===0?1:0)));
        if(!pale)col.lerp(under,.54).multiplyScalar(2.37);
        this.vertex(p,col,u,t,m+1);
        this.uv[this.uv.length-2]=u0+du*u;
        this.uv[this.uv.length-1]=v0-dv*t;
      }
    }
  }
}

const ivory=0xfffcf3, silver=0xabafad, umber=0x483128, smoke=0x201d24, gold=0xa07a46;
export function shedQuill(){
  const q=new Quills();
  q.feather([0,0,0],[.16,1,0],.18,[1,0,0],[.03,.02,.16],silver,ivory,true);
  return q.geometry();
}
export function sculptGriffin(atlas:T.Texture,face:T.Texture,detail:T.Texture){
  const root=new T.Group(), body=joint(root), neck=joint(body,0,1.124,.54), skull=joint(neck,0,.371,.635);
  const jaw=joint(skull);
  const mask=bindHead(skull,jaw,face);
  const fur=grain(false), keratin=grain(true);
  const coat=new T.MeshStandardMaterial({vertexColors:true,roughness:.82,side:T.DoubleSide});
  const horn=coat.clone();horn.roughness=.58;
  const featherMat=coat.clone();
  featherMat.map=featherMat.bumpMap=atlas;featherMat.bumpScale=.026;
  const scales=coat.clone();
  scales.map=scales.bumpMap=detail;scales.bumpScale=.041;scales.roughness=.65;
  featherMat.emissiveMap=atlas;featherMat.emissive.setHex(0xaaa8a3);
  featherMat.emissiveIntensity=.16;
  coat.map=coat.bumpMap=fur;coat.bumpScale=.019;
  horn.map=horn.bumpMap=keratin;horn.bumpScale=.015;
  const trunk=new Skin(), bib=new Skin(), tongue=new Skin();
  const mantle=new Quills(), mane=new Quills(), crest=new Quills();
  trunk.loft(0x9e744f,[[0,1,-1.37,.02,.03],[0,1,-1.26,.33,.32],[0,1.02,-.95,.43,.43],[0,1,-.53,.362,.31],[0,.98,-.18,.38,.39],[0,1,.17,.51,.52],[0,1.05,.47,.56,.54],[0,1.09,.76,.42,.47],[0,1.16,.91,.09,.12]],28,smoke);
  bib.loft(0x292322,[[0,-.16,-.12,.41,.36],[0,.07,.05,.411,.385],[0,.2,.26,.354,.321],[0,.31,.473,.301,.259],[0,.38,.61,.221,.17]],26,0x968775);
  tongue.oval(0x481a19,0,-.016,.152,.144,.023,.196);
  tongue.mount(jaw,horn);
  // Dense swept hackles. Follow the *inclined* neck axis all the way
  // around the throat instead of trimming the chest on a horizontal ring.
  for(let j=0;j<4;j++)for(let i=0;i<52;i++){
    const a=2*PI*(i+j*.4+crest.rand()*.64)/52,x=sin(a),y=cos(a);
    const w=.216+.027*j, z=.019-.08*j;
    const l=.18+.315*crest.rand()+.046*y;
    crest.feather([w*x,w*.8*y,z],[x*(w+.083)+.047*(crest.rand()-.5),y*(w+.093),z-l],
      .021+crest.rand()*.03,[y,-x,0],[.042*x,.046*y,0],0xcabfac,ivory);
  }
  for(let j=0;j<6;j++)for(let i=-17;i<=17;i++){
    const u=(i+crest.rand()*.67)/17,t=j/5;
    const x=(.119+.111*t)*u;
    const y=.115+.134*t-u*u*.065, z=.306-.283*t;
    const rise=.079+.104*crest.rand()-.04*Math.abs(u);
    crest.feather([x,y,z],[x*1.32,y+rise,z-.18-.25*crest.rand()],.012+.019*crest.rand(),
      [1,-u*.15,0],[0,.026,0],0xab9f8b,ivory);
  }
  // Separate wisps over the brow and under the eye keep the profile
  // markings anchored while breaking the transition into the neck.
  for(const s of [-1,1]){
    for(let i=0;i<46;i++){
      const t=i/45, y=.195-.294*t;
      const x=.268-.068*Math.abs(t-.58);
      const gap=Math.abs(y-.031);
      const z=.101-.147*Math.exp(-gap*18);
      const length=.122+.143*crest.rand();
      crest.feather([s*x,y,z],[s*(.319+.046*crest.rand()),y*1.31+.019,z-length],
        .012+.019*crest.rand(),[0,1,0],[s*.025,.016,0],t>.39&&t<.66?0x705134:0xb49d7e,ivory);
    }
  }
  for(let i=-19;i<=19;i++){
    const u=i/19;
    crest.feather([u*.093,.086-u*u*.028,.346],[u*.17,.219+crest.rand()*.068,.095-.14*crest.rand()],
      .011+.01*crest.rand(),[1,-u*.27,0],[0,.034,0],0xdac7a8,ivory);
  }
  for(let j=0;j<9;j++)for(let i=0;i<49;i++){
    const a=2*PI*(i+.53*j+mane.rand()*.48)/49,x=sin(a),y=cos(a),t=j/8;
    const r=.243+.231*t,z=.594-.692*t, base=.355-.331*t;
    const l=.208+.263*mane.rand();
    const white=t+.27*mane.rand()<.67+.19*y;
    const throat=Math.max(0,-y);
    mane.feather([x*r,base+y*r*.87,z-y*r*.47],
      [x*(r+.127),base+y*(r+.115)-l*(.43+.64*throat),z-y*(r+.086)*.47-l*(.79-.73*throat)],
      .038+mane.rand()*.048,[y,-x*.87,x*.47],[x*.041,y*.048,throat*.049],white?0xaaa294:smoke,white?ivory:0x695541);
  }
  crest.mount(skull,featherMat);
  for(let j=0;j<6;j++)for(let i=0;i<32;i++){
    const a=2*PI*(i+.45*j)/32,x=sin(a),y=cos(a), t=j/5,w=.524-.15*t;
    mantle.feather([x*w,1.04+y*w,.65-t],[x*(w+.061),1+y*(w+.072)-.13,.1-t-.17*mantle.rand()],.107,[y,-x,0],[x*.047,y*.04,0],smoke,t>.85?0xb47742:0x6e5542);
  }
  trunk.mount(body,coat);mantle.mount(body,featherMat);
  bib.mount(neck,coat);mane.mount(neck,featherMat);

  const sides=[-1,1].map(s=>{
    const side=joint(body);side.scale.x=s;
    const wing=joint(side,.34,1.32,.38), wrist=joint(wing,1.46,.44,.02);
    const arm=new Skin(), inside=new Quills(), outside=new Quills();
    arm.loft(umber,[[0,0,0,.224,.247],[.43,.201,-.09,.209,.222],[.88,.32,-.194,.15,.168],[1.26,.422,-.08,.127,.131],[1.49,.44,.02,.067,.066]],14,smoke,[0,1,0]);
    arm.tile(0,.5,1.1);
    arm.mount(wing,featherMat);
    for(let j=0;j<5;j++){
      const count=[15,19,23,26,29][j], len=[1.72,1.33,1.02,.72,.43][j];
      for(let i=0;i<count;i++){
        const t=i/(count-1),y=.44*t+.031*j+.024*inside.rand(), z=-.166*sin(t*PI)+.045*j+.105*inside.rand();
        inside.feather([1.47*t,y,z],[1.47*t+len*(t*.47-.09),y-len*(.42-.16*t),z-len*(.77+.27*sin(PI*t)+inside.rand()*.12)],
          j<2?.153:.09,[1,.1,.21*t],[0,.117,-.13],j===2?0x716252:0x17151b,[0x584338,0x393134,inside.rand()>.43?0xb4aa97:0x6d5948,0x76533c,0x876c4e][j],j<2);
      }
    }
    for(let j=0;j<4;j++){
      const count=13+3*j;
      for(let i=0;i<count;i++){
        const t=i/(count-1),a=t*1.31-.09, l=(2.68-.82*t*t-.25*(1-t)**8+.24*outside.rand())*[1,.74,.512,.31][j];
        outside.feather([.08-.15*t,.045*j,-.32*t],[cos(a)*l,(.2-.46*t)*l+.035*j,-sin(a)*l-.22*t],
          j===0?.204:.15,[sin(a),.09,cos(a)],[.17,.26-.039*j,.033],j===2?0x766452:smoke,[0x514642,0x292632,(i<3||outside.rand()<.38?0x5f5245:ivory),0x70594a][j],true);
      }
    }
    // Lesser coverts wrap over the leading edge onto the underside.
    for(let j=0;j<7;j++)for(let i=0;i<24;i++){
      const a=j*.63-1.55,t=(i+.45*(j%2))/24,q=.219-.113*t;
      const y=.44*t+.07*sin(PI*t),z=-.147*sin(PI*t);
      const v=q*sin(a),u=q*cos(a);
      inside.feather([1.42*t,y+v,z+u],[1.42*t+.27+.15*inside.rand(),y+v*1.29+.085,z+u*1.22-.109],
        .094,[0,cos(a),-sin(a)],[0,.035*sin(a),.073*cos(a)],0x231a18,j===4?0xb49161:0x84674d);
    }
    inside.mount(wing,featherMat);outside.mount(wrist,featherMat);
    const leg=joint(side,.403,1.02,.575), haunch=joint(side,.316,1,-.942);
    const paw=joint(leg,0,-.881,.101), heel=joint(haunch,0,-.86,.018);
    const shoulder=new Skin(), foot=new Skin(), claws=new Skin(), hind=new Skin(), toes=new Skin(), spurs=new Skin();
    shoulder.loft(umber,[[0,.36,0,.09,.097],[0,.173,0,.225,.249],[0,-.081,.024,.21,.222],[0,-.31,-.045,.153,.147],[0,-.51,-.09,.114,.125],[0,-.597,-.056,.09,.08]],14,0x876240);
    spurs.loft(0x4c3c2b,[[0,-.445,-.067,.106,.103],[0,-.65,-.031,.071,.073],[0,-.87,.085,.1,.112]],12,gold);

    foot.oval(gold,0,-.03,.107,.146,.091,.172);
    for(const i of [-1,0,1,2]){
      const back=i===2, dx=back?-.048:i*.255, z=back?-.181:i?.35:.48;
      foot.loft(0x635137,[
        [0,-.003,.067,.081,.067],[dx*.32,-.02,z*.43,.07,.062],
        [dx*.47,-.023,z*.532,.078,.074],[dx*.65,-.046,z*.688,.057,.06],
        [dx*.79,-.043,z*.82,.066,.063],[dx*.91,-.06,z*.93,.052,.058],
        [dx,-.057,z,.048,.058],[dx*1.04,-.043,z*1.044,.039,.039]
      ],14,gold);
      claws.loft(0x493829,[
        [dx*.96,-.064,z*.962,.038,.042],[dx*1.05,-.038,z*1.046,.047,.052],
        [dx*1.14,-.024,z*1.122,.041,.04],[dx*1.23,-.025,z*1.207,.032,.033],
        [dx*1.29,-.049,z*1.271,.021,.026],[dx*1.33,-.097,z*1.302,.012,.016],
        [dx*1.35,-.147,z*1.308,.001,.001]
      ],12,0x100d0c);
    }
    paw.scale.set(.94,1,.91);
    foot.tile(0,.5,1.17);
    spurs.tile(0,.5,1.1);
    claws.mount(paw,horn);
    hind.loft(0xb4783e,[
      [0,.397,-.026,.019,.032],[0,.35,-.02,.174,.184],[0,.241,-.012,.232,.265],
      [0,.112,-.024,.267,.318],[0,-.034,.009,.256,.303],[0,-.154,.071,.221,.25],
      [0,-.245,.088,.187,.196],[0,-.312,.056,.155,.191],[0,-.38,-.032,.14,.157],
      [0,-.456,-.109,.119,.145],[0,-.512,-.143,.103,.116],[0,-.576,-.135,.088,.1],
      [0,-.67,-.09,.076,.085],[0,-.799,-.012,.083,.086],[0,-.896,.037,.102,.113]
    ],20,0xf2c78c);
    // Guard hairs at the thigh and ankle soften the silhouette in profile.
    const pelt=new Quills();
    for(let j=0;j<4;j++)for(let i=0;i<26;i++){
      const a=2*PI*(i+j*.41)/26,x=sin(a),z=cos(a),r=.251-.012*j;
      pelt.feather([x*r,.16-j*.109,z*(r+.031)],[x*(r+.016),-.061-j*.109-pelt.rand()*.104,z*(r+.01)-.054],
        .04,[z,0,-x],[.024*x,0,.037*z],0x8b542f,0xdbaa67);
    }
    pelt.tile(.5,0,1.25);
    pelt.mount(haunch,featherMat);
    toes.oval(0xc9965c,0,-.029,.063,.141,.113,.175);
    for(let i=-1;i<=1;i++)toes.oval(0xe3bd85,i*.084,-.067,.188-i*i*.032,.063,.068,.11);
    const trousers=new Quills();
    for(let j=0;j<4;j++)for(let i=0;i<24;i++){
      const a=2*PI*(i+.36*j)/24, x=sin(a),z=cos(a),r=.143+j*.034;
      trousers.feather([r*x,.323-j*.079,r*z],[(r+.091)*x,.079-j*.075-.147*trousers.rand(),(r+.09)*z-.057],
        .049,[z,0,-x],[.034*x,0,.036*z],smoke,0x604938);
    }
    for(let j=0;j<3;j++)for(let i=0;i<14;i++){
      const a=2*PI*(i+.4*j)/14, x=sin(a),z=cos(a),r=.236-.027*j;
      trousers.feather([r*x,.22-j*.15,r*z],[(r+.02)*x,-.21-j*.154-.11*trousers.rand(),r*z-.1],
        .075,[z,0,-x],[x*.047,0,z*.047],smoke,j===2?0x986f49:0x5f4637);
    }
    trousers.mount(leg,featherMat);
    shoulder.tile(0,.5,1.08);
    shoulder.mount(leg,featherMat);spurs.mount(leg,scales);foot.mount(paw,scales);
    hind.tile(.5,0,1.32);toes.tile(.5,0,1.3);
    hind.mount(haunch,featherMat);toes.mount(heel,featherMat);
    return {wing,wrist,leg,paw,haunch,heel,s};
  });
  let base=joint(body,0,1.08,-1.22);
  const tail=[];
  for(let i=0;i<7;i++){
    base=joint(base,0,0,i?-.217:0);
    const hair=new Skin(),r=.083-.007*i;
    hair.loft(0xaa7244,[[0,0,.047,r,r],[0,0,-.238,r-.006,r-.006]],9);
    if(i===6){
      const tuft=new Quills();
      for(let k=0;k<23;k++){
        const a=2*PI*k/23;
        tuft.feather([0,0,-.11],[.116*cos(a),.107*sin(a),-.49-.24*tuft.rand()],.053,[-sin(a),cos(a),0],[.04*cos(a),.043*sin(a),0],umber,0x9d713c);
      }
      tuft.mount(base,featherMat);
    }
    hair.tile(.5,0,.93);
    hair.mount(base,featherMat);tail.push(base);
  }
  return {root,body,neck,skull,jaw,tail,sides,fur,keratin,materials:[coat,featherMat,horn,mask,scales]};
}
