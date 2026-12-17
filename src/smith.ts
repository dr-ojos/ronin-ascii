import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { grp, mesh } from './samurai';
import { mangaFinish } from './manga-art';
import { panel, smithPortrait, stroke, type Point } from './smith-portrait';
import { outfit, strap, glove, iron, brass, bronze, steel, shadow } from './smith-materials';

type Wardrobe = ReturnType<typeof outfit>;
const pi = Math.PI;
const stud = new THREE.SphereGeometry(.009,8,6);

function buckle(g:THREE.Group,x:number,y:number,z:number,w:number,h:number) {
  mesh(new RoundedBoxGeometry(w,h,.014,1,.005),bronze,g,x,y,z);
  mesh(new RoundedBoxGeometry(w-.021,h-.02,.012,1,.005),glove,g,x,y,z+.008);
  mesh(new RoundedBoxGeometry(.008,h-.011,.009,1,.004),brass,g,x,y,z+.016);
}

function tailoring(body:THREE.Group, clothes:Wardrobe, workshop:boolean) {
  const {coat,scarf,bib}=clothes;
  // A close-fitted waist, gathered shirt, crossed collar and overlapping folds.
  panel(body,coat,56,34,(u,v)=>{
    const a=u*pi, y=.85+v*.745;
    const chest=Math.exp(-((v-.76)**2)*18);
    const cinch=.027*Math.cos(v*9)-.167*v**13;
    const r=.222+chest*.045+cinch+.009*Math.sin(12*a+v*7)*Math.sin(v*pi);
    return [Math.sin(a)*r,y,Math.cos(a)*r*.628];
  });
  panel(body,shadow,40,10,(u,v)=>{
    const r=.183-.096*v;
    return [Math.sin(pi*u)*r,1.406+.226*v,.018+Math.cos(pi*u)*r*.86];
  });
  for(let i=0;i<3;i++) panel(body,scarf,52,10,(u,v)=>{
    const a=u*pi, front=Math.cos(a), side=Math.sin(a), fold=Math.sin(pi*v);
    const radius=.144+i*.044+fold*.013+.009*Math.sin(7*a+v);
    return [side*radius,1.561+.091*v-i*.047-.041*front+.034*side+.008*Math.sin(3*a+v),
      .019+front*radius*.806];
  });
  const apron=(u:number,v:number):Point=>{
    const width=.232-.092*Math.max(0,(v-.58)/.42);
    return [u*width,.505+v*.902+.048*u*u*(1-v),.215-.064*u*u+.012*Math.cos(12*u+2*v)*(1-v)];
  };
  panel(body,bib,32,32,apron);
  for(const s of [-1,1]){
    // Broad leather straps lie flush over the shoulder rather than piercing the bib.
    panel(body,strap,8,18,(u,v)=>{
      const a=v*2.14;
      return [s*(.102+.07*v)+u*.028,1.351+.242*Math.sin(a),.205*Math.cos(a)+.011+.005*(1-u*u)];
    });
    buckle(body,s*.105,1.374,.22,.072,.055);
    for(const y of [1.33,1.44,1.475]) mesh(stud,brass,body,s*(.107+.19*(y-1.38)),y,y>1.46?.195:.211);
    for(let i=0;i<4;i++){
      const [x,y,z]=apron(s*.89,.61+i*.103);
      mesh(stud,bronze,body,x,y,z+.004);
    }
  }
  panel(body,strap,40,6,(u,v)=>[.249*Math.sin(u*pi),.978+.098*v+.021*Math.sin(u*pi),.033+.206*Math.cos(u*pi)]);
  buckle(body,0,1.029,.243,.137,.103);
  for(const s of [-1,1]) for(let i=0;i<3;i++){
    const a=s*(.39+i*.142);
    mesh(stud,brass,body,.252*Math.sin(a),1.027+.024*Math.sin(a),.034+.208*Math.cos(a));
  }
  // A leather tool roll at the hip, with three punches of differing lengths.
  const roll=grp(body,.181,.967,.155); roll.rotation.set(.12,.55,-.08);
  mesh(new RoundedBoxGeometry(.127,.181,.064,2,.022),strap,roll);
  for(let i=-1;i<=1;i++){
    mesh(new THREE.CylinderGeometry(.009,.012,.147,9),steel,roll,i*.031,.079+.015*i,.024);
    mesh(new THREE.CylinderGeometry(.014,.014,.022,9),bronze,roll,i*.031,.152+.015*i,.024);
  }
  mesh(new RoundedBoxGeometry(.131,.044,.034,1,.007),glove,roll,0,.061,.037);
  for(const s of [-1,1]) mesh(stud,brass,roll,s*.046,.061,.055);
  // Mantle pin, set off-centre so the beard and collar remain clear.
  const pin=grp(body,-.169,1.493,.181);
  pin.rotation.y=-.47;
  mesh(new THREE.CylinderGeometry(.054,.054,.019,24).rotateX(pi/2),iron,pin);
  mesh(new THREE.TorusGeometry(.047,.006,6,28),brass,pin,0,0,.009);
  mesh(new THREE.OctahedronGeometry(.032),workshop?bronze:steel,pin,0,0,.014).scale.z=.5;
}

function sleeve(arm:THREE.Group,side:number,clothes:Wardrobe,workshop:boolean) {
  panel(arm,clothes.coat,36,20,(u,v)=>{
    const a=u*pi, r=.089+.014*Math.sin(v*pi)+.005*Math.sin(8*a+v*5)-.074*v**6;
    return [side*(.078-.071*v)+r*Math.sin(a),-.245+.319*v,r*Math.cos(a)];
  });
  // Articulated lames, flared on the outside and chamfered along the bottom.
  const layers=workshop ? (side===1 ? 3:2) : (side===1 ? 2:1);
  for(let i=0;i<layers;i++){
    const plate=(u:number,v:number):Point=>{
      const a=u*pi,r=(.124+.007*i-.053*v**5)*(1+.021*Math.cos(a*10));
      return [side*(.069-.018*i-.029*v)+r*Math.sin(a),
        -.15+.067*i+v*.158+.021*Math.cos(a*3)*side*(1-v),r*Math.cos(a)];
    };
    panel(arm,workshop ? iron:strap,40,10,plate);
    const edge=Array.from({length:35},(_,j)=>plate(j/17-1,0));
    stroke(arm,workshop?bronze:glove,edge,.007);
    for(const u of [-.26,0,.26]) mesh(stud,brass,arm,...plate(u,.17));
  }
  for (const [y,r,h,m] of [[-.211,.113,.058,clothes.scarf],[-.236,.114,.012,bronze]] as const)
    mesh(new THREE.CylinderGeometry(r,r,h,24),m,arm,side*.075,y,0);
}

function gauntlet(elbow:THREE.Group,s:number,workshop:boolean) {
  const bracer=grp(elbow,0,-.012,-.008);
  bracer.rotation.set(-.435,0,-s*.067);
  panel(bracer,glove,32,16,(u,v)=>{
    const a=pi*u,r=.046+.032*v+.006*Math.sin(v*pi);
    return [r*Math.sin(a),-.292+.305*v,r*Math.cos(a)];
  });
  for(let i=0;i<3;i++){
    const r=.06+.011*i;
    mesh(new THREE.CylinderGeometry(r+.007,r,.077,20),workshop?iron:strap,bracer,0,-.222+i*.072,0);
    mesh(new THREE.CylinderGeometry(r+.004,r+.003,.012,20),bronze,bracer,0,-.254+i*.072,0);
    mesh(stud,brass,bracer,0,-.221+i*.072,r+.003);
  }
  const palm=grp(elbow,-s*.02,-.309,.129);
  palm.rotation.x=-.14;
  mesh(new RoundedBoxGeometry(.077,.103,.097,3,.026),glove,palm,s*.019,0,0);
  for(let i=0;i<4;i++){
    const z=.034-i*.023;
    stroke(palm,strap,[[s*.029,-.024,z],[s*.015,-.052,z],[-s*.026,-.043,z],[-s*.035,-.006,z]],.014,.01);
    mesh(stud,bronze,palm,s*.045,-.034,z);
  }
  stroke(palm,glove,[[0,.03,.034],[-s*.042,.021,.03],[-s*.045,-.009,.012]],.021,.014);
}

function boots(body:THREE.Group,s:number) {
  const leg=grp(body,s*.148,0,s*.061);
  panel(leg,shadow,28,20,(u,v)=>{
    const a=pi*u,r=.077+.038*v+.033*Math.sin(pi*v)+.008*Math.cos(a*9+v*2);
    return [s*(.051-.075*v)+r*Math.sin(a),.08+.88*v,r*.86*Math.cos(a)-s*.06*v];
  });
  mesh(new THREE.CylinderGeometry(.112,.08,.36,20),glove,leg,s*.038,.262,0);
  for(const y of [.153,.374,.436]) mesh(new THREE.CylinderGeometry(.079+y*.09,.078+y*.09,.037,20),strap,leg,s*.038,y,0);
  mesh(new RoundedBoxGeometry(.165,.124,.289,3,.056),glove,leg,s*.041,.081,.066);
  mesh(new RoundedBoxGeometry(.17,.04,.291,1,.017),shadow,leg,s*.041,.021,.066);
}

// Collapse rigid details within each joint, leaving the scan, the eyes and the
// six animated transforms independent. Never transform a shared stud in place.
function batch(g:THREE.Group) {
  const batches=new Map<THREE.Material,THREE.Mesh[]>();
  for(const child of g.children){
    if(child instanceof THREE.Group) batch(child);
    if(!(child instanceof THREE.Mesh) || child.geometry.attributes.color) continue;
    if(!batches.has(child.material)) batches.set(child.material,[]);
    batches.get(child.material)!.push(child);
  }
  for(const [mat,parts] of batches){
    if(parts.length<2) continue;
    const indexed=parts.every(part=>part.geometry.index);
    const geos=parts.map(part=>{
      part.updateMatrix(); g.remove(part);
      const geo=!indexed && part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
      return geo.applyMatrix4(part.matrix);
    });
    mesh(mergeGeometries(geos),mat,g);
  }
}

export function createSmith(workshop=false) {
  const root=new THREE.Group(),body=grp(root),head=grp(body,0,1.745,.048);
  root.name=workshop?'Eira':'Masa';
  const clothes=outfit(workshop);
  smithPortrait(head,workshop,clothes.scarf);
  tailoring(body,clothes,workshop);
  const arms=[-1,1].map(side=>{
    boots(body,side);
    const shoulder=grp(body,side*.244,1.464), elbow=grp(shoulder,side*.074,-.241,-.009);
    sleeve(shoulder,side,clothes,workshop);
    gauntlet(elbow,side,workshop);
    return {shoulder,elbow};
  });
  const [{shoulder:armR,elbow:elbowR},{shoulder:armL,elbow:elbowL}]=arms;
  const hammer=grp(elbowR,.021,-.305,.123);
  stroke(hammer,strap,[[0,-.016,-.115],[0,0,0],[0,.054,.302]],.022,.025);
  const forge = new THREE.Shape();
  forge.moveTo(-0.075, -0.027); forge.lineTo(0.066, -0.027); forge.lineTo(0.071, -0.016);
  forge.lineTo(0.071, 0.023); forge.lineTo(0.052, 0.032); forge.lineTo(-0.075, 0.032); forge.closePath();
  mesh(new THREE.ExtrudeGeometry(forge, { depth: 0.058, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2 }),
    iron, hammer, 0, 0.05, 0.251);
  mesh(new THREE.BoxGeometry(0.026, 0.075, 0.072), steel, hammer, -0.076, 0.05, 0.28);
  mesh(new THREE.CylinderGeometry(0.027, 0.034, 0.036, 8).rotateZ(Math.PI / 2), steel, hammer, 0.084, 0.05, 0.28);
  for (const x of [-.049,.042]) mesh(new RoundedBoxGeometry(.011,.078,.08,1,.004),bronze,hammer,x,.053,.28);
  for (const s of [-1,1]) mesh(new THREE.OctahedronGeometry(.02),brass,hammer,0,.053,.28+s*.036).scale.z=.35;
  batch(body);
  mangaFinish(root);
  return { root, body, head, armR, armL, elbowR, elbowL };
}
