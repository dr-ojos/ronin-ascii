// One sculpt per design and hand. Batch the relief, enamel and floating emblem separately.
// The catalogue portraits use this same builder without loading the world or player rig.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, tagTree } from './materials';
import { sculptLycaonBlade } from './lycaon-blade-art';
import { LYCAON_BLADES } from './lycaon-relics';
import { HERO_BLADES, type HeroBlade, type Sigil } from './hero-blades';

const cache = new Map<string,T.Group>();
const pulse = { value: 0 }, heat = { value: 0 }, mixed = { value: false };
export function lightHeroBlades(time: number, swing: number, hybrid = false) {
  mixed.value = hybrid;
  pulse.value = time;
  heat.value = swing;
}

export function heroBladeModel(mark: Sigil, left = false) {
  const key = mark + (left ? '-left' : '-right');
  if (!cache.has(key)) {
    const lunar = LYCAON_BLADES.find(b => b.sigil === mark);
    cache.set(key, lunar ? sculptLycaonBlade(lunar, left, pulse, heat, mixed)
      : sculpt(HERO_BLADES.find(b => b.sigil === mark)!, left));
  }
  return cache.get(key)!.clone();
}

type Point = [number, number];
const pi = Math.PI;
function sculpt(w: HeroBlade, left: boolean) {
  const group = new T.Group();
  group.name = w.id + (left ? '-left' : '-right');
  const id = w.sigil, elf = w.cls === 'lumen';
  const glow = left ? w.accent : w.glow, secondary = left ? w.glow : w.accent;
  const trim = elf ? 0xefbb60 : 0xc5a3be, pearl = elf ? 0xfff1cf : 0xc4d6ff;
  const ink = elf ? 0x102538 : 0x110f20;
  const { base, curve, belly, width, taper, length } = w.profile;
  const z = (t: number) => base + t * w.len * length;
  const y = (t: number) => curve*t*t - belly * Math.sin(pi * t**1.6) / 2;
  const metal: T.BufferGeometry[] = [], enamel: T.BufferGeometry[] = [], orbit: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, color: number, batch = metal) {
    const geometry = g.index ? g.toNonIndexed() : g;
    geometry.deleteAttribute('uv');
    const p = geometry.attributes.position, rgb = new Float32Array(p.count * 3);
    const c = new T.Color(color);
    for (let i=0; i<p.count; i++) c.toArray(rgb,i*3);
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
    batch.push(geometry);
  }
  // Smooth strips follow the silhouette. Split the normals at the ridges for specular glints.
  function ribbon(color: number, start: number, end: number,
    edge: (t:number, u:number)=>[number,number,number,number], lit=false) {
    const n = Math.max(6,Math.ceil(54*(end-start)));
    for(const side of [-1,1]) {
      const pos:number[]=[], index:number[]=[];
      for(let i=0;i<=n;i++){
        const u=i/n, t=start+(end-start)*u;
        const [a,b,h,k]=edge(t,u);
        pos.push(side*h,a,z(t),side*k,b,z(t));
        const j=i*2;
        if(i<n) index.push(j,j+1,j+2,j+1,j+3,j+2);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setIndex(index);
      g.computeVertexNormals();
      add(g,color,lit?enamel:metal);
    }
  }
  // Curved reliefs, each defined as a closed outline in the plane of the blade.
  function relief(color:number, depth:number, points:Point[], lit=false) {
    const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(z(u),v)));
    const g=new T.ExtrudeGeometry(shape,{depth, bevelSegments:2, bevelThickness:.0017, bevelSize:.0014});
    add(g.rotateY(-pi/2).translate(depth/2,0,0),color,lit?enamel:metal);
  }
  function thread(color:number, points:Point[], radius=.0025, x=0, lit=false) {
    const line=new T.CatmullRomCurve3(points.map(([u,v])=>new T.Vector3(x,v,z(u))));
    add(new T.TubeGeometry(line,18,radius,6,false),color,lit?enamel:metal);
  }
  function gem(color:number,t:number,v:number,size:number,stretch:number,lit=true) {
    add(new T.OctahedronGeometry(1).scale(size*.91,size,stretch).translate(0,v,z(t)),color,lit?enamel:metal);
  }
  function halo(color:number,t:number,v:number,r:number,tube:number,lit=false) {
    add(new T.TorusGeometry(r,tube,7,44).rotateY(pi/2).translate(0,v,z(t)),color,lit?enamel:metal);
  }
  function band(color:number, a:number, b:number, r:number) {
    add(new T.CylinderGeometry(r,r*.94,b-a,14).rotateX(pi/2).translate(0,0,(a+b)*.5),color);
  }
  const bottom=w.form==='dual'?-.108:-.149;
  band(ink,bottom,base,.018);
  for(let i=0;i<11;i++){
    const at=bottom+.009+i*(base-bottom-.03)/11;
    add(new T.TorusGeometry(.018,.0026,5,16).rotateY(.31).translate(0,0,at),i%5 ? w.steel : trim);
  }
  band(trim, bottom-.015,bottom+.009,.023);
  band(trim,base-.031,base+.01,.024);
  gem(glow,(bottom-.025-base)/(length*w.len),0,.016,.028);

  function bounds(t:number) {
    let m=y(t), r=(width-taper*t+belly*Math.sin(pi*t**1.6))*.5;
    if(id==='wraith') m+=.026*Math.sin(3*pi*t)*Math.sin(pi*t);
    if(id==='thorn') r*=.82+.17*Math.abs(Math.cos(5*pi*t));
    if(id==='sun') r*=.82+.35*Math.sin(2*pi*t)**2;
    if(id==='leaf') r*=.66+.57*Math.sin(pi*t);
    if(id==='elegy') r*=.94+.11*Math.cos(7*pi*t);
    if(id==='comet') r*=.78+.42*t*t;
    if(id==='prism') r*=.86+.22*Math.abs(Math.sin(3*pi*t));
    if(id==='seraph') r*=.9+.3*Math.sin(pi*t)**2;
    if(id==='abyss') r*=.84+.24*Math.sin(6*pi*t)**2;
    if(id==='monarch') r*=1+.18*Math.sin(.9*pi*t);
    if(id==='ruin') m+=.018*Math.sin(2*pi*t)*Math.sin(pi*t);
    r*=Math.min(1,Math.max(0,(1-t)/(id==='kite'?.21:.32))**.77);
    return {m,r};
  }
  const spans:Point[]=id==='rift'?[[0,.32],[.352,.55],[.585,.735],[.765,.88],[.907,1]]
    :id==='ruin'?[[0,.28],[.31,.5],[.535,.7],[.73,.86],[.885,1]]:[[0,1]];
  for(const [start,end] of spans) {
    for(const sign of [-1,1]){
      for(const [lo,hi,h,k,c] of [
        [0,.64,.014,.009,sign===1 ? w.steel : ink],
        [.64,.78,.009,.008,sign===1?trim:glow],
        [.78,1,.008,0,sign===1?ink:pearl]
      ]){
        ribbon(c,start,end,t=>{
          const {m,r}=bounds(t), tip=Math.min(1,r/.024);
          return [m+sign*r*lo,m+sign*r*hi,h*tip,k*tip];
        },c===glow);
      }
    }
    // Luminous vein that tapers into the point.
    ribbon(glow,start,end,(t,u)=>{
      const {m,r}=bounds(t), a=r*(.04+.11*Math.sin(pi*u));
      const h=.0146*Math.min(1,r/.024);
      return [m-a,m+a,h,h];
    },true);
  }
  const side = left ? -1 : 1;
  switch(id){
    case 'leaf':
      for(const s of [-1,1]){
        thread(trim,[[.12,0],[.02,.076*s],[-.1,.099*s],[-.14,.052*s]],.006);
        for(let i=0;i<5;i++){
          const t=.16+i*.12;
          for(const x of [-.014,.014]) thread(i%2?trim:glow,[[t,y(t)],[t+.05,y(t+.05)+s*.016],[t+.105,y(t+.105)+s*.032]],.0018,x,i%2===0);
        }
      }
      break;
    case 'tide':
      for(let i=0;i<3;i++){
        const t=.14+i*.22;
        thread(pearl,[[t-.24,y(t)+.016],[t-.07,y(t)+.084],[t+.04,y(t)+.057],[t+.18,y(t)+.019]],.008);
        thread(glow,[[t-.17,y(t)+.05],[t-.06,y(t)+.068],[t+.12,y(t)+.02]],.003,0,true);
      }
      halo(trim,.01,-.052,.046,.007); gem(secondary,.01,-.053,.018,.024);
      break;
    case 'kite':
      for(let i=0;i<6;i++){
        const t=.04+i*.115, b=y(t);
        relief(i%2?pearl:w.steel,.013,[[t,b],[t-.105,b+.045],[t-.22,b+.138-i*.013],[t+.03,b+.072],[t+.1,b+.012]]);
        for(const x of [-.009,.009]) thread(glow,[[t-.17,b+.094-i*.01],[t-.042,b+.043],[t+.05,b+.01]],.003,x,true);
      }
      break;
    case 'sun':
      halo(trim,.035,0,.087,.009);
      halo(secondary,.035,0,.072,.004,true);
      for(let j=0;j<12;j++) add(new T.OctahedronGeometry(1).scale(.008,.038,.011)
        .translate(0,.101,0).rotateX(pi*j/6).translate(0,0,z(.035)),j%3?trim:glow);
      for(const s of [-1,1]) relief(trim,.029,[[.02,0],[.38,.016*s],[.54,.049*s],[.29,.036*s]]);
      break;
    case 'equinox':
      for(const s of [-1,1]){
        thread(trim,[[.32,0],[.12,.085*s],[-.11,.1*s],[-.18,.042*s]],.008);
        for(let i=0;i<3;i++){
          const t=.24+i*.205, v=y(t);
          relief(i%2?trim:pearl,.014,[[t-.11,v],[t-.06,v+s*.065],[t+.18,v+s*(.116-i*.012)],[t+.03,v+s*.042]]);
        }
      }
      halo(glow,.038,0,.083,.004,true);
      break;
    case 'thorn':
      for(let i=0;i<5;i++){
        const t=.12+i*.15, v=y(t);
        relief(w.steel,.02,[[t-.08,v+.013],[t-.16,v+.123-i*.012],[t+.065,v+.041],[t+.1,v]]);
        relief(glow,.023,[[t-.115,v+.092-i*.011],[t-.024,v+.03],[t+.028,v+.038]],true);
      }
      break;
    case 'wraith':
      for(const s of [-1,1]){
        thread(trim,[[-.18,s*.059],[.015,s*.094],[.23,s*.028]],.008);
        thread(secondary,[[.17,0],[.42,s*.067-.02],[.69,s*.055-.028],[.97,-.07]],.004,0,true);
        gem(glow,.45,.074*s-.02,.013,.06);
      }
      break;
    case 'viper':
      thread(trim,[[-.2,-.012],[-.13,-.086],[.035,-.102],[.14,-.03]],.009);
      for(let j=0;j<7;j++){
        const t=.08+j*.105;
        relief(j%2?ink:w.steel,.024,[[t-.106,y(t)+.068],[t+.08,y(t)+.036],[t+.016,y(t)-.016]]);
        for(const x of [-.016,.016]) thread(secondary,[[t-.065,y(t)+.05],[t,y(t)+.033],[t+.02,y(t)]],.002,x,true);
      }
      break;
    case 'rift':
      thread(secondary,[[0,0],[.44,.002],[1,curve]],.006,0,true);
      for(const s of [-1,1]){
        relief(w.steel,.024,[[-.11,s*.036],[.09,s*.127],[.21,s*.121],[.074,s*.076],[.18,0],[0,0]]);
        for(const t of [.32,.55,.735,.88]) gem(secondary,t+.02,s*.061*(1-t*.52),.009,.022);
      }
      break;
    case 'elegy':
      for(const s of [-1,1]){
        for(let i=0;i<4;i++){
          const t=.02+i*.12, h=s*(.16-i*.022);
          relief(i%2?ink:w.steel,.023,[[t-.08,0],[t-.18,h],[t,h*.53],[t+.18,h*.67],[t+.05,0]]);
          relief(i===0?trim:glow,.028,[[t-.15,h*.87],[t-.02,h*.38],[t+.115,h*.57],[t-.018,h*.29]],i!==0);
          gem(secondary,t-.095,h*.52,.007,.014);
        }
      }
      halo(pearl,.02,0,.075,.006);
      break;
    // ---- supreme commissions
    case 'comet':
      // the comet's head rides near the point; its tail streams back to the guard
      gem(pearl,.84,y(.84),.026,.05);
      halo(secondary,.84,y(.84),.04,.005,true);
      halo(trim,.84,y(.84),.052,.003);
      for(let j=0;j<8;j++) add(new T.OctahedronGeometry(1).scale(.005,.03+.022*(j%2),.008)
        .translate(0,.06,0).rotateX(pi*j/4).translate(0,y(.84),z(.84)),j%2?pearl:secondary,enamel);
      for(const s of [-1,1]) for(let i=0;i<3;i++){
        const v=s*(.018+i*.02);
        thread(i===1?secondary:glow,[[.82,y(.82)+v*.4],[.58,y(.58)+v],[.3,y(.3)+v*1.4],[.02,v*1.8]],.0028-i*.0005,s*.0135,true);
      }
      for(let j=0;j<5;j++){ const t=.16+j*.13; gem(j%2?secondary:pearl,t,y(t)+(j%2?.028:-.028),.008,.014); }
      halo(trim,.03,0,.072,.008); halo(glow,.03,0,.059,.003,true);
      break;
    case 'prism':
      // crystal fins on both edges, each with an enamel core of its own colour; seven gems for the spectrum
      for(const s of [-1,1]) for(let i=0;i<5;i++){
        const t=.08+i*.17, {m,r}=bounds(t), c=[glow,secondary,pearl,trim,glow][i];
        relief(i%2?pearl:w.steel,.018,[[t-.07,m+s*r*.8],[t+.02,m+s*(r+.07-i*.01)],[t+.09,m+s*r*.8]]);
        relief(c,.024,[[t-.03,m+s*r*.9],[t+.02,m+s*(r+.045-i*.008)],[t+.05,m+s*r*.9]],true);
      }
      for(let j=0;j<7;j++){ const t=.13+j*.11; gem([0xff5a6a,0xffa53b,0xfff35a,0x5aff8a,0x5ad7ff,0x7a6aff,0xd35aff][j],t,y(t),.007,.013); }
      halo(pearl,.03,0,.066,.005); halo(glow,.03,0,.055,.003,true);
      break;
    case 'seraph':
      // wings of long feathers fanning back from the guard, each feather with a lit quill
      for(const s of [-1,1]) for(let i=0;i<6;i++){
        const th=1.45+i*.25, L=.3-i*.026, c=Math.cos(th), sn=Math.sin(th), half=.017-i*.0012;
        const p0:Point=[.06-i*.012,s*.03], p1:Point=[p0[0]+L*c,p0[1]+s*L*sn];
        const mid:Point=[p0[0]+L*.55*c,p0[1]+s*L*.55*sn], nx=-sn*half, ny=s*c*half;
        relief(i%2?pearl:trim,.014+.002*(i%2),[p0,[mid[0]+nx,mid[1]+ny],p1,[mid[0]-nx,mid[1]-ny]]);
        for(const x of [-.009,.009]) thread(glow,[p0,mid,[p0[0]+L*.92*c,p0[1]+s*L*.92*sn]],.0018,x,true);
      }
      halo(trim,.05,0,.1,.008); halo(glow,.05,0,.084,.004,true); halo(pearl,.05,0,.118,.003);
      gem(pearl,.05,0,.03,.045);
      for(let j=0;j<4;j++){ const t=.3+j*.16; gem(secondary,t,y(t),.008,.02); }
      break;
    case 'abyss':
      // the jaws: hooked fangs along both edges, each with a lit inner tooth
      for(const s of [-1,1]) for(let i=0;i<6;i++){
        const t=.1+i*.13, {m,r}=bounds(t);
        relief(i%2?ink:w.steel,.02,[[t-.05,m+s*r*.8],[t+.06,m+s*(r+.05-i*.004)],[t+.02,m+s*r*.8]]);
        relief(glow,.024,[[t-.02,m+s*r*.86],[t+.04,m+s*(r+.03-i*.003)],[t+.012,m+s*r*.86]],true);
      }
      for(const s of [-1,1]) thread(trim,[[-.16,s*.03],[-.04,s*.085],[.1,s*.06],[.18,s*.02]],.008);
      gem(secondary,.04,0,.028,.05);
      break;
    case 'monarch':
      // a crown of ten spikes round the guard, and the king's spines along the back of the blade
      for(let j=0;j<10;j++) add(new T.OctahedronGeometry(1).scale(.008,.045+.025*(j%2),.012)
        .translate(0,.098,0).rotateX(pi*j/5).translate(0,0,z(.03)),j%2?glow:trim,j%2?enamel:metal);
      halo(trim,.03,0,.092,.009); halo(secondary,.03,0,.076,.004,true);
      for(let i=0;i<5;i++){
        const t=.16+i*.15, {m,r}=bounds(t);
        relief(i%2?ink:w.steel,.022,[[t-.07,m+r*.85],[t+.04,m+r+.06-i*.006],[t+.05,m+r*.85]]);
        gem(secondary,t-.01,m-r*.55,.007,.016);
      }
      for(const x of [-.0145,.0145]) thread(secondary,[[.06,y(.06)+.012],[.4,y(.4)+.016],[.78,y(.78)+.01]],.0022,x,true);
      break;
    case 'ruin':
      // two royal swords broken into floating pieces over a black fire, with shards and broken crowns
      thread(secondary,[[0,0],[.5,y(.5)],[1,y(1)]],.005,0,true);
      for(const s of [-1,1]){
        relief(w.steel,.026,[[-.12,s*.04],[.06,s*.14],[.2,s*.13],[.08,s*.08],[.2,0],[0,0]]);
        for(let i=0;i<4;i++){
          const t=.3+i*.18, {m,r}=bounds(t);
          relief(i%2?ink:w.steel,.022,[[t-.06,m+s*r*.9],[t-.12,m+s*(r+.07-i*.01)],[t+.02,m+s*(r+.02)],[t+.04,m+s*r*.9]]);
          gem(i%2?glow:secondary,t-.06,m+s*(r+.045-i*.008),.008,.018);
        }
      }
      halo(pearl,.04,0,.09,.005); halo(glow,.04,0,.076,.003,true);
      break;
  }
  // Double-sided compass in the guard. The opposite hand runs in counterphase.
  const at=.038;
  halo(trim,at,0,.042,.009);
  gem(ink,at,0,.042,.058,false);
  for(const s of [-1,1]) {
    add(new T.OctahedronGeometry(1).scale(.015,.021,.035).translate(.039*s,0,z(at)),glow,enamel);
    for(let j=0;j<6;j++) add(new T.OctahedronGeometry(1).scale(.004,.012,.005)
      .translate(.044*s,.04,0).rotateX(j*pi/3),j%2 ? secondary : pearl,orbit);
  }
  const steel=new T.MeshStandardMaterial({vertexColors:true,metalness:.65,roughness:.29,side:T.DoubleSide});
  // Lift the dark facets in backlight without bleaching the enamel under the shop lamps.
  steel.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.),3.);
      outgoingLight = min(outgoingLight, diffuseColor.rgb*1.8 + vec3(.24))
        + diffuseColor.rgb*.48 + vec3(.025,.038,.079)*(.32+grazing);
      #include <opaque_fragment>
    `);
  };
  steel.customProgramCacheKey=()=>'commission-steel';
  const glowMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  glowMat.onBeforeCompile=sh=>{
    sh.uniforms.uPulse=pulse;
    sh.uniforms.uHeat=heat;
    sh.vertexShader='varying float vRun;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vRun = position.z;');
    sh.fragmentShader='varying float vRun; uniform float uPulse,uHeat;\n'+sh.fragmentShader
      .replace('#include <opaque_fragment>',`
        float focus = pow(.5+.5*cos(vRun*12.-uPulse*4.+${left?'3.14':'0.'}),6.);
        outgoingLight = outgoingLight * (1.28+uHeat+1.4*focus) + vec3(.21*focus);
        #include <opaque_fragment>
      `);
  };
  glowMat.customProgramCacheKey=()=>'commission-'+side;
  for(const batch of [metal,enamel,orbit]){
    const m=new T.Mesh(mergeGeometries(batch),batch===metal?steel:glowMat);
    if(batch===orbit) { m.name='constellation'; m.position.z=z(at); }
    m.castShadow=m.receiveShadow=batch===metal;
    group.add(m);
  }
  return tagTree(group,CLS.actor);
}
