import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, tagTree } from './materials';
import { lunarFire } from './lycaon-fire';
import type { LYCAON_BLADES } from './lycaon-relics';

type Point = [number, number];
type Blade = typeof LYCAON_BLADES[number];
const iron = 0x24202a, dark = 0x100c15, patina = 0x66503e, gold = 0xbe965e, bone = 0xd4c4a7;
const pi = Math.PI;

// Object-space wear stays anchored as the player turns the blade.
function agedMetal() {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, metalness: .72, roughness: .38, side: T.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vRelic;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vRelic=position;');
    sh.fragmentShader = 'varying vec3 vRelic;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = vRelic.zy + vRelic.x * vec2(.14,.43);
      float band = sin(p.x * 12. + p.y * 28.) + .4*sin(p.x*38.-p.y*16.);
      float grain = fract(52.982 * fract(dot(floor(p * 726.),vec2(.06711,.005837))));
      float vein = abs(sin(p.y*297. + band*2.3 + sin(p.x*17.)));
      float wear = .86 + .135*grain - .21*pow(1.-vein,4.);
      float gleam = pow(max(0.,sin(p.x*15. + p.y*21. + normal.x*2.)),6.);
      vec3 alloy = diffuseColor.rgb;
      outgoingLight = wear * (min(outgoingLight,alloy*.96+.055)
        + alloy*(.42 + gleam*.55 + .095*band) + vec3(.004,.003,.008));
      #include <opaque_fragment>
    `);
  };
  mat.customProgramCacheKey = () => 'lycaon-tarnish';
  return mat;
}

export function sculptLycaonBlade(w: Blade, left: boolean, time: T.IUniform<number>, heat: T.IUniform<number>, mixed: T.IUniform<boolean>) {
  const root = new T.Group();
  root.name = w.id + (left ? '-left' : '-right');
  const pair = w.form === 'dual';
  const metal: T.BufferGeometry[] = [], gems: T.BufferGeometry[] = [];
  const { base, length, width, taper, curve, belly } = w.profile;
  const span = length*w.len, z = (t: number) => base + span*t;
  function section(t: number) {
    const swell = belly * Math.sin(pi*t**1.6);
    const m = curve*t*t - swell/2;
    const tip = Math.min(1,(1-t)/.34)**.78;
    const nick = [0.37,.573,.59,.78,.85].reduce((v,c) => v + Math.max(0,1-Math.abs(t-c)/.009), 0);
    return { m, r:(width - taper*t + swell)*.55*tip*(1-.17*nick) };
  }
  function add(g: T.BufferGeometry, tint: number, lit = false) {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = new T.Color(tint), count = g.attributes.position.count, rgb = new Float32Array(count*3);
    for (let i=0; i<count; i++) c.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    (lit ? gems : metal).push(g);
  }
  // Relief coordinates are measured from the guard in the plane of the blade.
  function plate(c: number, d: number, pts: Point[], lit=false) {
    const outline = new T.Shape(pts.map(([a,b])=>new T.Vector2(a,b)));
    const geo = new T.ExtrudeGeometry(outline, { depth:d, bevelSize:.0012, bevelThickness:.0016, bevelSegments:1 });
    add(geo.rotateY(-pi/2).translate(d/2,0,base),c,lit);
  }
  function ridge(c: number, pts: Point[], r: number, x: number, lit=false) {
    const path = new T.CatmullRomCurve3(pts.map(([a,b])=>new T.Vector3(x,b,base+a)));
    add(new T.TubeGeometry(path,12,r,5,false),c,lit);
  }
  function jewel(c: number, a: number,b: number,x: number, r: number, lit=false) {
    add(new T.OctahedronGeometry(r).scale(.85,1,1.65).translate(x,b,base+a),c,lit);
  }
  // Recessed central channel, broad faces, narrow dark breaks and bright ground bevels.
  const facets = [
    [0,.085,.012,.012,iron],[.085,.115,.012,.015,gold],[.115,.18,.015,.017,0x55505a],
    [.18,.69,.017,.009,w.steel],[.69,.73,.009,.008,0x65636c],[.73,.97,.008,.001,0xe2e4ea],[.97,1,.001,0,0xf3efe6],
  ];
  for (const s of [-1,1]) for (const face of [-1,1]) for (const [lo,hi,a,b,col] of facets) {
    const pos: number[] = [], idx: number[] = [];
    for (let i=0;i<=128;i++) {
      const t=i/128, {m,r}=section(t), k=face*Math.min(1,r/.03);
      pos.push(a*k,m+s*r*lo,z(t), b*k,m+s*r*hi,z(t));
      const j=i*2;
      if(i<128) idx.push(j,j+1,j+2,j+1,j+3,j+2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos,3));
    g.setIndex(idx); g.computeVertexNormals();
    add(g, s<0 && col===w.steel ? 0x9da1a9 : col);
  }
  // Broken scripture set into the fuller, with a dark socket around each rune.
  for(let i=0;i<(pair?5:8);i++) {
    const t=.25+i*(pair?.111:.076), a=t*span, b=section(t).m, s=i%2?1:-1;
    const v=section(t+.019).m-b;
    plate(iron,.033,[[a-.021,b],[a,b+.015*s],[a+.021,b+v],[a,b-.012*s]]);
    plate(w.glow,.036,[[a-.014,b],[a,b+.008*s],[a+.012,b+v],[a,b-.002*s]],true);
  }
  // Wound leather, bronze ferrules, and a faceted pommel imprisoned between claws.
  const heel=pair?-.112:-.152;
  add(new T.CylinderGeometry(.018,.021,base-heel,14).rotateX(pi/2).translate(0,0,(base+heel)/2),0x421d20);
  for(let i=0;i<13;i++){
    const at=heel+(base-heel-.035)*i/13;
    for(const s of [-1,1]) add(new T.TorusGeometry(.019,.0026,4,12).rotateY(s*.46).translate(0,0,at), s<0?dark:0x713a32);
  }
  for(const at of [heel,heel+.027,base-.054,base-.037]){
    add(new T.CylinderGeometry(.024,.025,.013,12).rotateX(pi/2).translate(0,0,at),patina);
    add(new T.TorusGeometry(.025,.0027,4,12).translate(0,0,at),gold);
  }
  const pom=heel-base-.041;
  jewel(iron,pom,0,0,.037);
  for(const f of [-1,1]) jewel(w.accent,pom,0,.029*f,.012,true);
  for(const s of [-1,1]){
    plate(gold,.023,[[pom+.057,0],[pom+.027,s*.032],[pom-.014,s*.036],[pom-.063,0],[pom-.007,s*.023]]);
  }
  // Both silhouettes share a wolf reliquary. The long blade has swept horns,
  // the pair has three recurved dorsal talons with bone tips.
  for(const s of [-1,1]){
    const k=pair?.76:1;
    const mirrored=(p:Point[]):Point[] => p.map(([a,b])=>[a*k,s*b*k]);
    plate(iron,.04,mirrored([[-.045,.018],[.024,.118],[.009,.16],[.116,.206],[.073,.154],[.102,.104],[.218,.048],[.083,0]]));
    plate(patina,.045,mirrored([[.018,.035],[.034,.128],[.026,.158],[.101,.192],[.05,.15],[.081,.094],[.159,.051]]));
    plate(dark,.048,mirrored([[.036,.12],[.052,.148],[.086,.185],[.064,.151],[.091,.105],[.176,.059],[.124,.064]]));
    plate(bone,.032,mirrored([[.019,.164],[.062,.178],[.126,.206],[.094,.169],[.07,.129],[.053,.153]]));
    for(const f of [-1,1]){
      ridge(gold,mirrored([[-.02,.027],[.035,.119],[.026,.156],[.102,.195]]),.0031,f*.026);
      ridge(gold,mirrored([[.046,.112],[.087,.084],[.156,.063],[.246,.012]]),.0026,f*.026);
      for(let i=0;i<3;i++)jewel(gold,(.042+i*.024)*k,s*(.083-.012*i)*k,f*.027,.006);
    }
    plate(iron,.033,mirrored([[.032,0],[.133,.071],[.235,.024],[.313,0],[.136,.022]]));
    plate(gold,.036,mirrored([[.12,.054],[.225,.023],[.283,.008],[.2,.025]]));
    if (!pair) {
      plate(iron,.034,mirrored([[.023,.077],[-.07,.13],[-.129,.12],[-.049,.099],[.01,.036]]));
      plate(gold,.037,mirrored([[.022,.072],[-.068,.124],[-.125,.12],[-.064,.115]]));
    }
  }
  if(pair) for(let i=0;i<3;i++){
    const t=.26+i*.15, a=t*span, b=section(t).m+section(t).r*.55, h=.126-i*.022;
    plate(iron,.03,[[a-.04,b],[a-.083,b+h],[a-.025,b+h*.81],[a+.072,b+.011],[a+.083,b-.027]]);
    plate(bone,.033,[[a-.081,b+h],[a-.025,b+h*.79],[a+.025,b+.035],[a-.032,b+h*.55]]);
    plate(patina,.035,[[a-.051,b+h*.6],[a+.039,b+.02],[a+.062,b-.008],[a-.033,b+.029]]);
    for(const f of [-1,1])jewel(gold,a,b+.025,f*.02,.007);
  }
  // Raised skull, hollow eye sockets, brows and paired fangs on both faces.
  add(new T.OctahedronGeometry(1).scale(.026,.075,.092).translate(0,0,base+.044),iron);
  for(const s of [-1,1]){
    const mirror=(p:Point[]):Point[]=>p.map(([a,b])=>[a,s*b]);
    plate(patina,.061,mirror([[.063,.009],[.144,.068],[.057,.061],[.016,.042],[.011,.004]]));
    plate(iron,.066,mirror([[.068,.02],[.121,.056],[.052,.05],[.018,.018]]));
    plate(bone,.064,mirror([[.09,0],[.062,.048],[.034,.054],[-.025,.028],[-.051,0]]));
    plate(dark,.072,mirror([[.051,.009],[.057,.047],[.022,.043],[.009,.013]]));
    plate(w.glow,.078,mirror([[.044,.038],[.033,.016],[.021,.014],[.029,.035]]),true);
    plate(gold,.082,mirror([[.072,.022],[.057,.051],[.049,.032],[.022,.005],[.055,.011]]));
    plate(bone,.058,mirror([[.012,.031],[-.052,.03],[-.012,.014]]));
    for(const f of [-1,1])ridge(patina,mirror([[.001,.016],[.008,.028],[.017,.044]]),.003,f*.036);
  }
  jewel(dark,-.029,0,0,.042);
  for(const f of [-1,1]){
    jewel(iron,-.03,0,.037*f,.015);
    jewel(bone,.015,0,.053*f,.016);
    jewel(gold,.072,0,.057*f,.018);
    jewel(w.accent,.072,0,.068*f,.011,true);
  }
  const steel = new T.Mesh(mergeGeometries(metal),agedMetal());
  steel.castShadow=steel.receiveShadow=true;
  root.add(steel,new T.Mesh(mergeGeometries(gems),new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})));
  tagTree(root,CLS.actor);
  root.add(lunarFire(section,z,time,heat,mixed,left));
  return root;
}
