// Raised heraldry on moving plates. Each metal batch stays in the local
// space of one joint, including the chains and the sculpted shield boss.
import * as T from 'three';
import { HangingCloth } from './cloth';
import { socket, type forgeIron } from './iron-forge';
import { engrave, swatch } from './lord-materials';
import { face } from './lord-regalia';
import type { Finish, Visor } from './lord-styles';
import { Carving, type Point } from './realm-craft';
import type { TempleArm } from './temple-trials';
import { weather } from './weathering';

type Weapon = TempleArm['weapon'];
type Livery = { mask:Visor; crest:Visor; finish:Finish; metal:number; edge:number; cloth:number };
const liveries = {
  greatsword:{mask:'oak',crest:'jackal',finish:'steel',metal:0x586960,edge:0xe6b76c,cloth:0x145539},
  mace:{mask:'skull',crest:'dragon',finish:'lamellar',metal:0x764536,edge:0xf1a555,cloth:0x941d0e},
  flail:{mask:'knight',crest:'skull',finish:'scale',metal:0x425377,edge:0x83bcc0,cloth:0x1b356e},
  hammer:{mask:'lion',crest:'knight',finish:'gilt',metal:0x61506f,edge:0xffcd70,cloth:0x661a54},
  spear:{mask:'rime',crest:'lion',finish:'ice',metal:0x5a7081,edge:0xd7e6f4,cloth:0x257083}
} as const satisfies Record<Weapon,Livery>;
// Fetch the relief sheets while the first rank forms, before the visor is visible.
export function prepareTempleKnight(arm:TempleArm) {
  const {mask,crest,finish}=liveries[arm.weapon];
  for (const part of [mask,crest,finish] as const) swatch(part);
}

const {PI,sin,cos}=Math;
const iron=0x47414a, bone=0xe3c896;

function antique(m:T.MeshStandardMaterial, finish:Finish, tint:number, scale:number, edge=false) {
  m.color.setHex(tint);
  m.roughness=edge ? .47 : .66;
  m.metalness=edge ? .52 : .38;
  const mat=engrave(weather(m,'metal',{scale:10,wear:edge ? .37 : .27,under:edge?0xe7c68c:0xada795,
    grime:.74,mottle:.73}),finish,scale,.96);
  // Preserve the chased relief against the night sky, including the side
  // that faces away from the lamps. Do not wash the whole plate in neon.
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|temple-patina';
  mat.onBeforeCompile=(sh,r)=>{
    compile.call(mat,sh,r);
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_physical_fragment>',`
      totalEmissiveRadiance+=diffuseColor.rgb*.27;
      #include <lights_physical_fragment>
    `);
  };
  return mat;
}

// Distinct profiles above the eye line, readable in the overhead camera.
function crown(c:Carving, weapon:Weapon, edge:number) {
  for(const s of [-1,1]){
    const root:Point=[s*.102,.042,0];
    c.ring(edge,[s*.126,.064,.074],.051,.009);
    if(weapon==='greatsword'){
      c.sweep(bone,[root,[s*.19,.125,-.014],[s*.34,.22,-.085],[s*.405,.35,-.08],[s*.39,.44,-.006]],.049,.002,17);
      for(let j=0;j<3;j++) {
        const x=s*(.204+.065*j),y=.136+.044*j;
        c.sweep(j===0?edge:bone,[[x,y,-.043],[x-s*.027,y+.11,-.031],[x+s*.006,y+.205,.048]],.023,.001);
      }
    } else if(weapon==='mace'){
      const curl:Point[]=[root,[s*.176,.146,-.028],[s*.318,.16,-.018],[s*.384,.045,.071],
        [s*.309,-.071,.144],[s*.238,-.016,.176],[s*.286,.05,.184]];
      c.sweep(iron,curl,.091,.004,28,12);
      const curve=new T.CatmullRomCurve3(curl.map(p=>new T.Vector3(...p)));
      for(let i=1;i<=12;i++){
        const a=i/15,r=.096-.083*a;
        c.rod(i%3?bone:edge,curve.getPointAt(a).toArray(),curve.getPointAt(a+.022).toArray(),r,r*.98,12);
      }
    } else if(weapon==='flail'){
      for(let j=0;j<3;j++){
        const d=.15+j*.053;
        c.sweep(j===1?edge:iron,[root,[s*d,.044,-.09],[s*(d+.051),.21-j*.04,-.127],[s*(d+.14),.315-j*.063,-.2]],.046,.002);
        c.ring(edge,[s*d,-.026-j*.043,.05],.046-j*.007,.008);
      }
    } else if(weapon==='hammer'){
      c.ring(edge,[0,.038,-.153],.34,.018,false,PI-.17,s>0 ? .085 : PI+.085);
      c.ring(edge,[0,.038,-.153],.299,.006,false,PI-.17,s>0 ? .085 : PI+.085);
      for(let j=0;j<7;j++){
        const a=PI*(.08+j*.14),x=sin(a)*s,y=cos(a);
        c.jewel(j%2?iron:edge,[x*.35,.038+y*.35,-.15],[.029,j%2 ? .071 : .127,.026],-a*s);
      }
    } else {
      for(let j=0;j<4;j++) {
        const a=.17+j*.27;
        c.jewel(j%2?edge:0x719cc3,[s*sin(a)*.227,.046+cos(a)*.215,-.043],[.051,.26-.032*j,.061],-s*a);
      }
    }
    c.sweep(edge,[[0,.162,.111],[s*.084,.119,.129],[s*.139,.072,.091],[s*.162,-.086,.072]],.014,.006);
  }
  c.jewel(edge,[0,.131,.144],[.038,.071,.02]);
}

function escutcheon(c:Carving,edge:number,weapon:Weapon){
  // A raised circular reliquary over a pointed keel, with flanking vanes.
  const n=weapon==='hammer'?12:weapon==='flail'?8:10;
  for(const r of [.217,.256,.28]) c.ring(r===.256?iron:edge,[0,.04,.236],r,r===.256 ? .029 : .009);
  for(let i=0;i<n;i++){
    const a=i*2*PI/n, r=.254;
    c.jewel(edge,[sin(a)*r,.04+cos(a)*r,.267],[.024,.051,.028],-a);
  }
  for(const s of [-1,1]){
    c.sweep(edge,[[0,-.748,.221],[s*.117,-.451,.228],[s*.253,-.183,.227],[s*.328,.126,.215],[s*.305,.553,.21]],.017,.004,16);
    for(let i=0;i<4;i++){
      const y=-.575+.093*i;
      c.sweep(i%2?edge:iron,[[0,y,.242],[s*(.075+.031*i),y+.134,.24],[s*(.153+.035*i),y+.296,.221]],.027,.003);
      c.sweep(edge,[[s*.102,.26,.221],[s*(.18+.041*i),.325,.23],[s*(.158+.052*i),.39+.075*i,.208]],.024,.002);
    }
  }
  c.jewel(edge,[0,-.421,.24],[.058,.263,.036]);
}

export function finishTempleMetal(art:ReturnType<typeof forgeIron>, arm:TempleArm) {
  const {metal,finish,edge}=liveries[arm.weapon];
  const {black,steel,bevel,joint,rubbed,rimMetal}=art;
  // The base Iron enamel is blue. These knights expose the underlying plate.
  for(const m of [black,steel,bevel]) {
    m.map=null;
    m.clearcoat=.07;
  }
  antique(black,'steel',new T.Color(metal).multiplyScalar(.4).getHex(),2.9);
  antique(steel,finish,metal,2.4);
  antique(bevel,'steel',0xc0b49d,3.4,true);
  antique(rimMetal,'gilt',edge,2.85,true);
  antique(rubbed,'gilt',edge,4.1,true);
  weather(joint,'leather',{scale:24,grime:.8,wear:.34});
}

export function dressTempleKnight(art:ReturnType<typeof forgeIron>,arm:TempleArm,head:T.Group,chest:T.Group,
  hips:T.Group,shield:T.Group,arms:T.Group[]) {
  finishTempleMetal(art,arm);
  const {weapon,neon}=arm,{mask,crest,metal,edge,cloth}=liveries[weapon];
  const {mesh,trim}=art;
  const inlay=antique(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}),'gilt',0xfff3de,3.7,true);
  const mount=(parent:T.Object3D,c:Carving)=>mesh(parent,c.finish(),inlay);
  const gem=(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number)=>{
    mesh(parent,new T.OctahedronGeometry(1),trim,x,y,z).scale.set(w,h,w*.61);
  };
  // Keep Iron's neck proportions. The raised visor and crest share its pivot.
  head.scale.multiplyScalar(.92);

  const visor=face(mask,neon);
  visor.position.set(0,-.001,.027);
  visor.scale.set(1.10,1.16,1.11);
  head.add(visor);
  const helm=new Carving();
  crown(helm,weapon,edge);
  mount(head,helm);
  gem(head,0,.137,.168,.014,.032);

  const idol=face(crest,neon);
  idol.position.set(0,.036,.142);
  idol.scale.set(1.61,1.49,1.24);
  shield.add(idol);
  const ward=new Carving();
  escutcheon(ward,edge,weapon);
  mount(shield,ward);
  gem(shield,0,-.408,.286,.023,.118);
  mesh(shield,new T.TorusGeometry(.214,.006,6,48),trim,0,.04,.26);
  for(const s of [-1,1]){
    art.seam(shield,trim,[[0,-.711,.212],[s*.199,-.32,.214],[s*.307,.021,.209],[s*.326,.472,.206]],.009);
    art.seam(shield,trim,[[s*.03,.317,.243],[s*.171,.428,.243],[s*.29,.651,.228]],.008);
  }

  const bib=new Carving(),skirt=new Carving();
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const y=.121+.106*j,z=.248+.022*j;
      bib.sweep(edge,[[0,y,z],[s*(.146+j*.027),y+.08,z-.03],[s*(.18+j*.042),y+.164,z-.076]],.012,.004);
      bib.jewel(edge,[s*(.126+.024*j),y+.094,z-.014],[.012,.023,.012],-s*.54);
      const x=s*(.047+j*.076),len=.607-.092*j;
      skirt.jewel(j===1?metal:iron,[x*1.1,-len*.46,.197-j*.023],[.073,len*.55,.052],s*.14);
      skirt.sweep(edge,[[x,.026,.232-j*.023],[x*1.28,-len*.44,.236-j*.023],[x*1.55,-len,.191-j*.023]],.009,.004);
    }
    // Double chain suspended from the gorget, each oval rolled through its neighbour.
    for(let i=0;i<12;i++){
      const u=i/11;
      bib.ring(i%2?edge:bone,[s*(.02+.273*u),.402+.135*u*u,.282-.078*u*u],.016,i%2 ? .003 : .005,false,PI*2);
    }
    const pauldron=new Carving();
    const count=weapon==='spear'?6:weapon==='mace'?3:4;
    for(let j=0;j<count;j++){
      const t=j/(count-1),h=(weapon==='spear' ? .35 : .272)-t*.17;
      const point:Point=[s*(.216+.175*t),h,-.12+.221*t];
      pauldron.sweep(j%2?edge:metal,[[s*.036,.032,-.12+.185*t],[s*.178,.096,-.12+.215*t],point],.078,.002,10,8);
      pauldron.rod(edge,[s*(.154+.034*t),.085,-.12+.218*t],[s*(.171+.034*t),.106,-.12+.218*t],.067,.056,10);
    }
    mount(arms[s<0?0:1],pauldron);
  }
  bib.ring(edge,[0,.45,.282],.077,.015);
  bib.jewel(edge,[0,.45,.279],[.056,.147,.049]);
  mount(chest,bib);mount(hips,skirt);
  gem(chest,0,.45,.326,.036,.078);

  const velvet=engrave(new T.MeshStandardMaterial({color:cloth,side:T.DoubleSide,roughness:.89}),'damask',1.6,.83);
  const cloak=new HangingCloth({
    cols:19,rows:12,closed:false,material:velvet,gravity:8,drag:4,drape:17,drapeMoving:7,
    flutter:3.2,ceiling:true,behind:.09,
    rest(i,j,p) {
      const u=i/9-1,v=j/12;
      const rip=(.12+.095*sin(i*7.3)+.16*(i%5===1?1:0))*v**6;
      return p.set(u*(.33+.35*v),-1.66*v-.057*u*u+rip,-.065-.37*v+.044*cos(u*16+v*2));
    }
  });
  socket(chest,0,.565,-.174).add(cloak.mesh);
  return {
    update(dt:number,run:number,ground:number){cloak.update(dt,run,[],ground+.043);},
    dispose(){
      for(const m of [visor,idol]){m.geometry.dispose();m.material.dispose();}
      cloak.mesh.geometry.dispose();velvet.dispose();inlay.dispose();
    }
  };
}
