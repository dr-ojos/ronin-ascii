// The eastern workshop in both villages. The gable, porch and roof lift off together.
import { stageTexture } from './world-textures';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, M, tagMat, CLS, shadowTree } from './materials';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finish, firelight, stoneUV, wallStone } from './courtyard-art';
import { bronzeTrim } from './dungeon-finishes';
import { courtLight, courtCollider, courtFloor, courtRoof } from './market-court';
import { FORGE_X as X, FORGE_Z as Z, FORGE_FLOOR as Y } from './shop-stage';

export const inWorkshop = (x:number,z:number) => Math.abs(x-X)<3.91 && z>Z-3.4 && z<Z+3.48;

export function buildForgeHouse(parent:T.Group) {
  const house=new T.Group(), shell=new T.Group(), room=new T.Group();
  house.name='Fragua del Alba';
  house.position.set(X,0,Z);
  house.add(room,shell);
  parent.add(house);
  const stone=wallStone(), rock=finish(0x95877a,'ruinStone'), basalt=finish(0x544e50,'ruinStone');
  const oak=finish(0x70402b,'oldOak'), ash=finish(0x492f27,'crossbeam'), board=finish(0x754632,'oakPlanks');
  const slate=finish(0x385568,'forgeSlate'), pavers=finish(0x776c63,'flagstone');
  const brass=finish(0xd6984e,'agedMetal'), iron=finish(0x38353a,'agedMetal'), copper=finish(0xb26239,'agedMetal');
  const trim=bronzeTrim(), windowLight=firelight('forge');
  const lit=(c:number,k:number)=>tagMat(M(c,{emissive:c,emissiveIntensity:k}),CLS.light);
  const gold=lit(0xffbf53,1.25), ember=lit(0xff4205,2.1), coal=firelight('hearth');
  function block(g:T.Group,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,rz=0) {
    const o=mat===rock || mat===basalt ? new T.Mesh(new RoundedBoxGeometry(w,h,d,1,.035),mat) : box(w,h,d,mat);
    if(mat===stone) stoneUV(o.geometry,x,y,z);
    o.position.set(x,y,z); o.rotation.z=rz; g.add(o); return o;
  }
  function band(g:T.Group,m:T.Material,x:number,y:number,z:number,r:number,h:number,top=r) {
    const o=new T.Mesh(new T.CylinderGeometry(top,r,h,12),m); o.position.set(x,y,z);g.add(o);
  }
  function beam(g:T.Group,m:T.Material,x:number,y:number,u:number,v:number,z:number,s:number) {
    block(g,m,(x+u)/2,(y+v)/2,z,Math.hypot(x-u,y-v),s,s,Math.atan2(v-y,u-x));
  }
  function plaque(g:T.Group,mat:T.Material,points:[number,number][],z:number,depth:number) {
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const obj=new T.Mesh(new T.ExtrudeGeometry(shape,{depth,bevelSize:.012,bevelThickness:.012,bevelSegments:1}),mat);
    obj.position.z=z; g.add(obj);
  }
  // Paved turn off the main approach, with a warm brass line running up the centre.
  for(let i=0;i<12;i++){
    const x=-10.8+i*.96;
    for(const s of [-1,1]) block(room,pavers,x,.053,6.5+s*.46,.924,.067,.88);
    block(room,brass,x,.09,6.5,.47,.013,.042);
  }
  for(let i=0;i<3;i++) block(room,pavers,0,.055,5.72-i*.65,2.64,.075,.624);
  block(room,basalt,0,Y/2,0,8.12,Y,7.08);
  block(room,pavers,0,Y-.03,0,7.99,.06,7);
  for(let i=0;i<3;i++) block(room,rock,0,Y-(i+.5)*Y/3,3.69+i*.31,2.96,.09,.33);
  block(room,stone,0,2.18,-3.41,8,4.36,.22);
  for(const s of [-1,1]) {
    block(room,stone,s*3.94,1.82,0,.2,3.64,7);
    block(shell,stone,s*2.65,1.76,3.39,2.7,3.52,.26);
    for(const z of [-3.4,-1.72,0,1.72,3.4]) {
      block(room,oak,s*3.94,1.74,z,.32,3.48,.27);
      block(room,basalt,s*3.94,.34,z,.43,.68,.43);
    }
    for(const x of [1.4,3.92]){
      block(shell,oak,x*s,1.8,3.64,.265,3.6,.36);
      block(shell,basalt,x*s,.38,3.64,.44,.76,.48);
      block(shell,trim,x*s,1.01,3.64,.302,.19,.392);
      for(const y of [.79,2.7,3.27]) block(shell,brass,x*s,y,3.64,.325,.073,.41);
    }
    beam(shell,oak,s*3.92,2.42,s*2.97,3.42,3.69,.21);
    beam(shell,oak,s*1.4,2.42,s*.62,3.24,3.65,.17);
    // Lanterns, glass core and ribbed brass cap.
    const x=s*1.39;
    block(shell,iron,x,2.64,3.96,.056,.075,.55);
    band(shell,brass,x,2.47,4.18,.023,.34);
    band(shell,gold,x,2.18,4.18,.119,.35,.148);
    band(shell,copper,x,2.41,4.18,.218,.14,.062);
    band(shell,iron,x,1.965,4.18,.07,.105,.178);
    for(let i=0;i<6;i++) band(shell,iron,x+.143*Math.cos(i*Math.PI/3),2.18,4.18+.143*Math.sin(i*Math.PI/3),.012,.37);
    courtLight({x:X+x,y:2.17,z:Z+4.18,color:0xff8e3a,intensity:5,distance:5,decay:1.55,flicker:.54});
  }
  // Deep blue slate courses and copper battens. Each eave projects beyond the masonry.
  const slope=.58, angle=Math.atan(slope), ridge=5.96;
  plaque(shell,board,[[-4,3.36],[0,ridge],[4,3.36]],3.31,.24);
  for(const s of [-1,1]){
    const top=(x:number)=>ridge-slope*x;
    block(shell,ash,s*2.27,top(2.27)-.09,0,5.29,.22,8.81,-s*angle);
    for(let i=0;i<11;i++){
      const x=(i+.5)*.414;
      block(shell,slate,s*x,top(x)+.05,0,.529,.109,8.85,-s*(angle+.067));
    }
    for(const z of [-4.4,-2.24,0,2.24,4.4])
      block(shell,copper,s*2.28,top(2.28)+.108,z,5.33,.089,.078,-s*angle);
    beam(shell,oak,0,ridge-.05,s*4.63,top(4.63)-.05,4.43,.27);
    beam(shell,oak,s*.36,3.5,s*1.97,4.6,3.62,.21);
    beam(shell,oak,s*2.24,3.5,s*2.24,4.52,3.62,.18);
    beam(shell,trim,0,ridge-.05,s*4.63,top(4.63)-.05,4.574,.154);
    block(shell,copper,s*4.5,3.23,0,.135,.21,8.98);
  }
  block(shell,copper,0,ridge+.12,0,.37,.2,9);
  block(shell,ash,0,3.4,3.68,8.48,.32,.4);
  block(shell,oak,0,4.6,3.66,.22,2.52,.22);
  // Sun disc with a cut-out anvil on the gable.
  const disc=new T.Mesh(new T.CircleGeometry(.72,40),iron); disc.position.set(0,4.59,3.86); shell.add(disc);
  for(const r of [.61,.73]){
    const ring=new T.Mesh(new T.TorusGeometry(r,.026,6,40),r>.7?brass:gold);
    ring.position.set(0,4.59,3.905);shell.add(ring);
  }
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    block(shell,brass,.875*Math.cos(a),4.59+.875*Math.sin(a),3.88,i%2?.16:.29,.049,.068,a);
  }
  plaque(shell,gold,[[-.54,4.79],[.49,4.79],[.445,4.64],[.19,4.54],[.141,4.42],[.32,4.31],[-.29,4.31],[-.126,4.44],[-.18,4.56],[-.39,4.66]],3.93,.066);
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#211416';ctx.fillRect(0,0,1024,160);
  ctx.strokeStyle='#d2944b';ctx.lineWidth=6;ctx.strokeRect(7,7,1010,146);ctx.lineWidth=2;ctx.strokeRect(17,17,990,126);
  ctx.font='bold 88px Georgia, serif';ctx.textAlign='center';ctx.fillStyle='#ffe3a3';ctx.fillText('FRAGUA DEL ALBA',512,110,933);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  stageTexture(tex);
  const sign=new T.Mesh(new T.PlaneGeometry(3.43,.536),tagMat(new T.MeshBasicMaterial({map:tex}),CLS.wood));
  sign.position.set(0,3.13,4.19);shell.add(sign);
  block(shell,oak,0,3.13,4.115,3.51,.612,.13);
  for(const x of [-1.18,1.18]) band(shell,brass,x,3.72,4.11,.032,.75);
  // A vaulted firebox outside and a larger hearth on the interior back wall.
  function hearth(g:T.Group,x:number,z:number) {
    block(g,basalt,x,1.32,z,1.95,2.64,.56);
    block(g,iron,x,1.17,z+.31,1.49,1.69,.09);
    block(g,coal,x,1.14,z+.37,1.3,1.27,.043);
    for(const s of [-1,1]) for(let j=0;j<4;j++)
      block(g,rock,x+s*.796,.478+j*.27,z+.42,.322,.248,.29);
    for(let i=0;i<11;i++){
      const a=Math.PI*(i+.5)/11;
      block(g,i===5?brass:rock,x+.799*Math.cos(a),1.4+.799*Math.sin(a),z+.42,.363,.211,.33,a);
    }
    for(let i=0;i<8;i++){
      const u=x-.525+.15*i,h=.29+.38*Math.sin(i*2.4)**2;
      band(g,i%2?ember:gold,u,.8+h/2,z+.504,.139,h,.008);
      block(g,iron,u,.739,z+.602,.039,.47,.06);
    }
    block(g,iron,x,.87,z+.604,1.39,.056,.07);
    block(g,trim,x,.39,z+.873,2.01,.136,.027);
    block(g,rock,x,.385,z+.4,2.08,.26,.93);
    block(g,oak,x,2.545,z+.263,2.14,.2,.83);
    courtLight({x:X+x,z:Z+z+.95,y:1.18,color:0xff560e,intensity:15,distance:6,decay:1.32,flicker:1});
  }
  hearth(shell,-2.67,3.77); hearth(room,-2.14,-3);
  block(shell,stone,-2.67,4.515,3.06,1.17,4.3,1.22);
  for(const y of [4.68,5.94,6.47,6.73]) block(shell,y>6.1?basalt:copper,-2.67,y,3.06,1.34,.146,1.39);
  block(shell,coal,-2.67,6.79,3.06,.92,.065,.99);
  for(let i=-2;i<=2;i++) block(shell,iron,-2.67+i*.204,6.838,3.06,.052,.045,1.12);
  // Latticed amber window and deep sill.
  block(shell,oak,2.615,1.817,3.583,1.99,1.755,.139);
  block(shell,windowLight,2.615,1.817,3.659,1.749,1.49,.042);
  for(let j=0;j<5;j++) block(shell,ash,1.74+j*.436,1.817,3.707,.076,1.59,.077);
  for(let j=0;j<4;j++) block(shell,ash,2.615,1.071+j*.497,3.712,1.81,.071,.078);
  block(shell,rock,2.615,.966,3.675,2.12,.153,.44);
  for(const x of [2.22,3.21]){
    band(shell,board,x,.502,4.14,.414,.948,.386);
    band(shell,trim,x,.47,4.14,.411,.129);
    for(const y of [.143,.756,.936]) band(shell,iron,x,y,4.14,.421,.066);
  }
  // Workbench, brass hardware, anvil, shelves and stacks of ingots.
  block(room,board,0,Y+.445,-1.025,3.8,.89,.63);
  block(room,ash,0,Y+.928,-1.025,4.01,.122,.86);
  for(const x of [-1.78,-.91,0,.91,1.78]){
    block(room,iron,x,Y+.45,-.69,.12,.89,.047);
    for(const y of [.17,.78]) band(room,brass,x,Y+y,-.653,.032,.045);
  }
  band(room,oak,.97,Y+.416,-1.89,.36,.83);
  block(room,iron,.97,Y+.87,-1.89,.51,.17,.3);
  block(room,iron,.97,Y+1.005,-1.89,.805,.109,.326);
  block(room,ember,.97,Y+1.073,-1.89,.56,.027,.068);
  for(const x of [1.32,3.44]) block(room,ash,x,1.58,-3.08,.143,2.83,.306);
  for(let i=0;i<3;i++){
    block(room,oak,2.38,.75+i*.724,-3,2.35,.126,.53);
    for(let j=0;j<4;j++) for(let k=0;k<(i+j)%3+1;k++)
      block(room,[brass,iron,copper][(i+j)%3],1.57+j*.53,.888+i*.724+k*.165,-2.99,.458,.153,.26);
  }
  for(const x of [-3.69,3.69]) block(room,oak,x,2.31,-1.95,.23,.21,2.82);
  // Batch architecture by finish. Keep the lift-off shell separate from the permanent interior.
  for(const g of [room,shell]){
    const batches=new Map<T.Material,T.BufferGeometry[]>();
    for(const o of [...g.children]){
      if(!(o instanceof T.Mesh) || o===sign) continue;
      o.updateMatrix();
      const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry;
      geo.applyMatrix4(o.matrix);
      if(!batches.has(o.material)) batches.set(o.material,[]);
      batches.get(o.material)!.push(geo); g.remove(o);
    }
    for(const [mat,geos] of batches) g.add(new T.Mesh(mergeGeometries(geos),mat));
    shadowTree(g);
  }
  const mist=document.createElement('canvas'); mist.width=mist.height=96;
  const paint=mist.getContext('2d')!, gradient=paint.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0,'#ffe1c7');gradient.addColorStop(.52,'#c1aea888');gradient.addColorStop(1,'#92899200');
  paint.fillStyle=gradient;paint.fillRect(0,0,96,96);
  const smokeTex=new T.CanvasTexture(mist);
  const smoke=Array.from({length:9},()=>{
    const puff=new T.Sprite(new T.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false,color:0x846d67}));
    shell.add(puff);return puff;
  });
  const wall=(x0:number,z0:number,x1:number,z1:number,top=3.5)=>
    courtCollider({rect:[X+x0,X+x1,Z+z0,Z+z1],top});
  wall(-4.06,-3.56,4.06,-3.29); wall(-4.06,-3.52,-3.8,3.57); wall(3.8,-3.52,4.06,3.57);
  wall(-4.06,3.23,-1.24,4.47); wall(1.24,3.23,4.06,4.52);
  wall(-2.01,-1.421,2.01,-.61,Y+1); wall(-3.2,-3.29,-1.12,-2.1,2.68);
  wall(.58,-2.21,1.36,-1.51,Y+1.1);wall(1.21,-3.29,3.54,-2.74,2.8);
  courtFloor((x,z)=>{
    const u=Math.abs(x-X),v=z-Z;
    if(u<4.06&&v>=-3.54&&v<=3.54) return Y;
    return u<=1.5&&v>3.54&&v<4.47 ? Y*(4.47-v)/.93 : null;
  });
  courtRoof(X,Z,9.18,8.86,u=>ridge+.154-Math.abs(u)*slope);
  return (x:number,y:number,z:number,time:number)=>{
    house.visible=Math.hypot(x-X,z-Z)<210;
    if(!house.visible) return;
    shell.visible=!(y<3.42 && (inWorkshop(x,z) || (Math.abs(x-X)<1.25 && z>Z+3.25 && z<Z+4.45)));
    ember.emissiveIntensity=1.8+.37*Math.sin(time*11)+.21*Math.sin(time*18.4);
    windowLight.emissiveIntensity=1.27+.12*Math.sin(time*4.2);
    smoke.forEach((p,i)=>{
      const t=(i/9+time*.345)%1;
      p.position.set(-2.67+t*t*1.92+.17*Math.sin(i+time*1.46),6.82+t*3.2,3.06+.21*Math.sin(time*.92+i));
      p.scale.setScalar(.63+1.56*t);p.material.opacity=.46*(1-t);
    });
  };
}
