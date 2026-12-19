import * as T from 'three';
import { distress } from './jin-engraving';
import { cuts } from './xia-gear';
import type { Armor } from './armor';

const tau = Math.PI * 2;
function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Flat crown, gently rolled shoulder and downturned lip, all in head space.
export function xiaKasa() {
  const hat = new T.Group();
  hat.name = 'xia-kasa';
  hat.userData.part = 'kasa';
  hat.position.z = -.009;
  hat.rotation.x = -.135;
  const brim = new T.Group();
  brim.scale.set(.74,.88,.74);
  brim.position.y = -.018;
  hat.add(brim);
  const straw = texture(1024, 192, x => {
    x.fillStyle = '#b78b50'; x.fillRect(0,0,1024,192);
    for (let i=0; i<256; i++) {
      const k = Math.sin(974*i) * .13;
      x.fillStyle = `rgba(56,28,14,${.27+k})`; x.fillRect(i*4,0,1.7,192);
      x.fillStyle = `rgba(255,231,147,${.25-k})`; x.fillRect(i*4+2,0,1,192);
      for (let j=0;j<16;j++) {
        x.fillStyle=(i+j)%2 ? '#ffde922f' : '#412a1980';
        x.fillRect(i*4,j*12,4,5);
      }
    }
    for (let i=0; i<192; i+=12) {
      x.fillStyle='#452915aa'; x.fillRect(0,i,1024,1.6);
      x.fillStyle='#ffdea987'; x.fillRect(0,i+2,1024,1);
    }
  });
  const weave = new T.MeshStandardMaterial({map: straw, bumpMap: straw, bumpScale: .002, roughness: .86, side: T.DoubleSide});
  weave.userData.illustrated = true;
  const ink = new T.MeshStandardMaterial({color:0x211720, roughness:.82, metalness:0});
  ink.userData.illustrated = true;
  const cord = new T.MeshStandardMaterial({color:0x8e1d14, roughness:.73});
  cord.userData.role='scarf';
  const gilt = new T.MeshStandardMaterial({color:0xe5b665, metalness:.68, roughness:.33});
  const profile = [[.302,.026],[.298,.036],[.273,.049],[.229,.065],[.175,.083],[.13,.102],[.095,.12],[.06,.128],[0,.13]];
  brim.add(new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),96),weave));
  function band(r:number,y:number,thickness:number,m:T.Material) {
    const ring=new T.Mesh(new T.TorusGeometry(r,thickness,6,80),m);
    ring.rotation.x=Math.PI/2; ring.position.y=y; brim.add(ring);
  }
  band(.302,.026,.006,ink); band(.298,.036,.002,gilt);
  band(.245,.06,.006,cord); band(.235,.064,.002,gilt);
  band(.063,.128,.005,ink); band(.051,.13,.0025,gilt);
  // The inner band follows the forehead and meets the underside of the straw.
  const lining = new T.Mesh(new T.LatheGeometry([
    new T.Vector2(.068,.083), new T.Vector2(.072,.035),
    new T.Vector2(.075,.035), new T.Vector2(.072,.083)
  ],48),ink);
  lining.scale.z = 1.1;
  hat.add(lining);
  for(const s of [-1,1]){
    const path = new T.CatmullRomCurve3([new T.Vector3(s*.073,.042,0), new T.Vector3(s*.071,-.019,.053),
      new T.Vector3(s*.043,-.093,.066), new T.Vector3(0,-.113,.062)]);
    hat.add(new T.Mesh(new T.TubeGeometry(path,14,.003,6),cord));
  }
  return hat;
}

const html = (n:number) => '#' + new T.Color(n).getHexString();
// A single articulated mesh per section. Seven vertices across each overlapping
// lame follow the hip, with the bottom lip standing proud of the next row.
export function xiaSkirt(a: Armor) {
  const cut = cuts[a.id as keyof typeof cuts] ?? {panels:8,rows:5,drop:.355,crest:4};
  const robe = a.robe, l = a.look;
  const base = l?.lame ?? robe?.linen ?? 0x17232b;
  const braid = l?.lace ?? robe?.accent ?? robe?.mantle ?? 0xb02d24;
  const edging = l?.metal ?? 0xe8c281;
  const map = texture(256,512,x=>{
    const height=512/cut.rows;
    for(let j=0;j<cut.rows;j++){
      const y=j*height;
      const grad=x.createLinearGradient(0,y,0,y+height);
      for(const [u,k] of [[0,.14],[.23,.58],[.8,.96],[.95,1.45],[1,.2]])
        grad.addColorStop(u, '#'+new T.Color(base).multiplyScalar(k).getHexString());
      x.fillStyle=grad; x.fillRect(0,y,256,height+1);
      for(let i=0;i<256;i+=5){
        x.fillStyle='#ffffff0c'; x.fillRect(i,y,1,height);
        x.fillStyle='#00000025'; x.fillRect(i+1,y,2,height);
      }
      for(const p of [16,46,210,240]){
        for(const s of [-1,1]){
          x.beginPath(); x.moveTo(p+s*6,y+4); x.lineTo(p-s*6,y+height*.77);
          x.strokeStyle='#08080c'; x.lineWidth=10; x.stroke();
          x.strokeStyle=html(braid); x.lineWidth=7; x.stroke();
          x.strokeStyle='#fff7cd66'; x.lineWidth=1.5; x.stroke();
        }
        x.fillStyle=html(edging);x.beginPath();x.arc(p,y+height*.88,4,0,tau);x.fill();
      }
    }
    x.strokeStyle=html(edging);x.lineWidth=6;x.strokeRect(3,2,250,506);
    x.fillStyle=html(braid);x.fillRect(4,476,248,20);
    x.save();x.translate(128,396);x.scale(1,.82);
    x.beginPath();x.arc(0,0,46,0,tau);x.fillStyle='#17121f';x.fill();x.stroke();
    x.fillStyle=html(edging);
    for(let i=0;i<cut.crest;i++){
      x.rotate(tau/cut.crest);x.beginPath();x.ellipse(0,22,8,15,.28,0,tau);x.fill();
    }
    x.restore();
  });
  const mat=new T.MeshStandardMaterial({map, bumpMap:map, bumpScale:.0016, metalness:.26, roughness:.48, side:T.DoubleSide});
  mat.userData.illustrated=true;
  const group=new T.Group(), panels=[];
  group.name='xia-kusazuri';
  const count=cut.panels;
  const belt=new T.Mesh(new T.CylinderGeometry(.208,.219,.082,48,1,true),new T.MeshStandardMaterial({color:braid, roughness:.72}));
  belt.scale.z=.84; belt.position.y=.035; group.add(belt);
  const geo=new T.BufferGeometry(), pos:number[]=[], uv:number[]=[], indices:number[]=[];
  for(let row=0;row<cut.rows;row++){
    for(let j=0;j<2;j++) for(let i=0;i<=6;i++){
      const u=i/6, v=(row+j)/cut.rows;
      const theta=(u-.5)*tau/count*.955, r=.216+.079*v+.009*j;
      pos.push(Math.sin(theta)*r,-v*cut.drop-.009*j,Math.cos(theta)*r-.216);
      uv.push(u,1-v);
      if(!j && i<6){
        const p=pos.length/3-1; indices.push(p,p+7,p+1,p+1,p+7,p+8);
      }
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  for(let i=0;i<count;i++){
    const angle=(i+.5)*tau/count, dirX=Math.sin(angle), dirZ=Math.cos(angle);
    const pivot=new T.Group(), panel=new T.Mesh(geo,mat), restPitch=-.115;
    pivot.rotation.order='YXZ'; pivot.rotation.y=angle; pivot.rotation.x=restPitch;
    pivot.position.set(dirX*.216,.012,dirZ*.184);
    panel.scale.y=1-.13*Math.max(0,dirZ);
    pivot.add(panel); group.add(pivot); panels.push({pivot,dirX,dirZ,restPitch});
  }
  return {group,panels};
}

// The sheaths follow the original sash, leaving both arms free to animate.
export function xiaScabbards() {
  const V=T.Vector3, waist=new T.Group();
  const binding=new T.MeshStandardMaterial({color:0x12121f,roughness:.8});
  const lining=new T.MeshStandardMaterial({color:0x465870,roughness:.84});
  binding.userData.role='lacquer';
  const wood=new T.MeshStandardMaterial({color:0x21171c,roughness:.39,metalness:.23});
  const nickel=new T.MeshStandardMaterial({color:0xa19688,metalness:.76,roughness:.42});
  const shortHilt=new T.Group();
  for(const short of [true,false]){
    const saya=new T.Group(),len=short?.56:.82;
    saya.position.set(short?.235:.246,short?-.018:.068,.123);
    saya.rotation.set(short?-.19:-.56,short?-.21:-.38,.08);
    waist.add(saya);
    const line=new T.QuadraticBezierCurve3(new V(),new V(0,.006,-len*.52),new V(0,.072,-len));
    const sheath=new T.Mesh(new T.TubeGeometry(line,28,.024,12),wood);
    sheath.scale.x=.72;saya.add(sheath);
    for(const t of [0,.07,.098,.99]){
      const band=new T.Mesh(new T.CylinderGeometry(.025,.026,.013,12),nickel);
      band.rotation.x=Math.PI/2;band.scale.x=.74;band.position.copy(line.getPoint(t));saya.add(band);
    }
    if(short){
      saya.add(shortHilt);
      const guard=new T.Mesh(new T.TorusGeometry(.049,.008,8,36),nickel);
      shortHilt.add(guard);
      const h=new T.Mesh(new T.CylinderGeometry(.016,.017,.23,12),binding);
      h.position.z=.12;h.rotation.x=Math.PI/2;shortHilt.add(h);
      for(let i=0;i<10;i++)for(const side of [-1,1]){
        const wrap=new T.Mesh(new T.TorusGeometry(.016,.003,5,12),lining);
        wrap.rotation.x=side*.59;wrap.position.z=.019+.022*i;shortHilt.add(wrap);
      }
    }
  }
  return {waist,shortHilt};
}

// The ten pressed folds line up with the 30 columns of the moving robe.
// Use the same weave and embroidered border as the other travelling clothes.
let lastHakama: { dye: number; map: T.CanvasTexture } | undefined;
export function hakamaMap(silk: T.Texture, dye: number) {
  if (lastHakama?.dye === dye) return lastHakama.map;
  lastHakama?.map.dispose();
  const map=texture(1200,768,c=>{
    for(let k=0;k<2;k++) c.drawImage(silk.image,k*600,0,600,768);
    c.globalCompositeOperation='multiply';
    c.fillStyle='#'+new T.Color(dye).multiplyScalar(1.55).getHexString(); c.fillRect(0,0,1200,768);
    c.globalCompositeOperation='source-over';
    const fade=c.createLinearGradient(0,0,0,768);
    fade.addColorStop(0,'#030c26d9');fade.addColorStop(.23,'#030c2600');
    fade.addColorStop(.83,'#34599f05');fade.addColorStop(1,'#07122cd0');
    c.fillStyle=fade;c.fillRect(0,0,1200,768);
    for(let i=0;i<1200;i+=6){
      c.fillStyle=i%24===0?'#cfdef022':'#182c542e';
      c.fillRect(i,0,1,768);
    }
    // Indigo-on-indigo overlapping wave embroidery above a double stitched hem.
    waves(c,1200,743,3,'#98bbdf8a');
    for(const y of [690,751,758]){ c.fillStyle='#dec68fbd'; c.fillRect(0,y,1200,2); }
    c.save();
    c.globalCompositeOperation='multiply';
    const fold=c.createLinearGradient(0,0,120,0);
    for(const [u,ink] of [[0,'#47516b'],[.08,'#76859f'],[.33,'#f5f6f8'],[.62,'#bdcbe0'],
      [.67,'#ffffff'],[.71,'#72829b'],[.98,'#495775'],[1,'#47516b']] as const) fold.addColorStop(u,ink);
    c.fillStyle=fold;
    for(let i=0;i<10;i++){ c.fillRect(0,0,120,768); c.translate(120,0); }
    c.restore();
    c.globalAlpha=.58; distress(c,true);
  });
  lastHakama={dye,map};
  return map;
}

function waves(c:CanvasRenderingContext2D,width:number,y:number,rows:number,color:string){
  c.strokeStyle=color; c.lineWidth=1.65;
  for(let j=0;j<rows;j++) for(let i=-1;i<=width/40;i++) for(const r of [5,10,15,20]){
    c.beginPath();c.arc(40*i+20*(j%2),y-j*14,r,Math.PI,2*Math.PI);c.stroke();
  }
}

// Paired highlight and occlusion along curved creases, baked in cloth UVs.
export function whiteWeave(silk:T.Texture) {
  return texture(800,768,c=>{
    c.drawImage(silk.image,0,0,800,768);
    for(let i=0;i<23;i++){
      const x=17+i*35, y=64+64*Math.cos(i*7), len=470+198*Math.sin(i*9);
      c.save();c.translate(x,y);c.rotate(.11*Math.sin(i*3.4));
      for(const [offset,w,col] of [[0,26,'#23345119'],[0,9,'#2a3e6038'],[8,7,'#fffff751']] as const){
        c.beginPath(); c.moveTo(offset,0);
        c.bezierCurveTo(offset+36,len*.31,offset-53,len*.83,offset-16,len);
        c.lineWidth=w;c.strokeStyle=col;c.lineCap='round';c.stroke();
      }
      c.restore();
    }
    const shade=c.createLinearGradient(0,0,0,768);
    shade.addColorStop(0,'#38486670');shade.addColorStop(.19,'#ffffff14');
    shade.addColorStop(.61,'#2538581c');shade.addColorStop(1,'#28355493');
    c.fillStyle=shade;c.fillRect(0,0,800,768);
    c.globalAlpha=.55; distress(c,true);
  });
}

export function jacketMap(silk:T.Texture) {
  return texture(800,768,c=>{
    c.drawImage(silk.image,0,0);
    c.globalAlpha=.84;
    mon(c,400,252,34);
  });
}

function mon(c:CanvasRenderingContext2D,x:number,y:number,r:number){
  c.save();
  c.translate(x,y);
  c.scale(r,r);
  c.strokeStyle='#122948';c.lineWidth=.082;
  c.beginPath();c.arc(0,0,.96,0,tau);c.stroke();
  c.fillStyle='#223657';
  for(let i=0;i<8;i++){
    c.rotate(tau/8);
    c.beginPath();c.moveTo(0,-.15);
    c.bezierCurveTo(-.33,-.61,-.09,-.72,0,-.84);
    c.bezierCurveTo(.09,-.72,.33,-.61,0,-.15);
    c.fill();
  }
  c.restore();
}

// The broad sleeves hang from the original shoulder and elbow. The lower
// seam drops with gravity while the upper edge clears the sword hand.
export function kimonoSleeves(silk: T.Texture, brocade: T.Texture) {
  const map=texture(800,768,c=>{
    c.drawImage(silk.image,0,0);
    mon(c,400,252,38);
    waves(c,800,709,2,'#1d3869c0');
    for(const [y,h,color] of [[714,3,'#1a3257'],[724,44,'#182d50'],[728,3,'#e0be7b'],[758,3,'#c1a574']] as const){
      c.fillStyle=color; c.fillRect(0,y,800,h);
    }
    c.strokeStyle='#d3dceb';c.lineWidth=2;
    for(let i=0;i<40;i++){
      c.beginPath();c.moveTo(i*20,744);c.lineTo(i*20+10,737);c.lineTo(i*20+20,744);
      c.lineTo(i*20+10,751);c.closePath();c.stroke();
    }
  });
  const mat=new T.MeshStandardMaterial({map,color:0xe2e9f4,normalMap:brocade,roughness:.93,side:T.DoubleSide});
  mat.normalScale.setScalar(.87);
  mat.userData.illustrated=true;
  const group=new T.Group(), cols=40, rows=24;
  const arms=['Left','Right'].map((side,i)=>{
    const geometry=new T.PlaneGeometry(1,1,cols,rows);
    const mesh=new T.Mesh(geometry,mat);
    mesh.frustumCulled=false;
    group.add(mesh);
    return {side,sign:i===0?1:-1,geometry,held:new T.Vector3(),velocity:new T.Vector3(),ready:false};
  });
  const inv=new T.Matrix4(), a=new T.Vector3(),b=a.clone(),h=a.clone(),p=a.clone();
  const arm=a.clone(),fore=a.clone(),axis=a.clone(),x=a.clone(),z=a.clone(),v=a.clone();
  const anchor=a.clone(), lag=a.clone(), force=a.clone(), across=a.clone();
  function update(bones:Record<string,T.Object3D>,dt:number,time:number){
    if(!group.visible || !bones.LeftHand){
      for(const sleeve of arms)sleeve.ready=false;
      return;
    }
    group.updateWorldMatrix(true,false);
    inv.copy(group.matrixWorld).invert();
    bones.LeftArm.getWorldPosition(across).sub(bones.RightArm.getWorldPosition(v)).transformDirection(inv);
    for (const sleeve of arms) {
      const {side,sign,geometry,held,velocity}=sleeve;
      bones[side+'Arm'].getWorldPosition(a).applyMatrix4(inv);
      bones[side+'ForeArm'].getWorldPosition(b).applyMatrix4(inv);
      bones[side+'Hand'].getWorldPosition(h).applyMatrix4(inv);
      arm.subVectors(b,a).normalize(); fore.subVectors(h,b).normalize();
      // The hanging pocket trails the bent elbow in world space. Keep it
      // bounded during fast slashes and reset when entering the shop.
      anchor.lerpVectors(b,h,.28).applyMatrix4(group.matrixWorld);
      if(!sleeve.ready || held.distanceToSquared(anchor)>1.5){
        held.copy(anchor);velocity.set(0,0,0);sleeve.ready=true;
      }
      for(let remaining=Math.min(dt,.05);remaining>0;){
        const step=Math.min(remaining,1/120);
        force.subVectors(anchor,held).multiplyScalar(118).addScaledVector(velocity,-13);
        velocity.addScaledVector(force,step);held.addScaledVector(velocity,step);remaining-=step;
      }
      lag.copy(held).applyMatrix4(inv).sub(anchor.applyMatrix4(inv)).clampLength(0,.125);
      lag.z+=.011*Math.sin(time*2.7+sign);
      const pos=geometry.attributes.position;
      x.copy(across).multiplyScalar(sign).projectOnPlane(arm);
      if(x.lengthSq()<.04)x.set(0,1,0).projectOnPlane(arm);
      x.normalize();
      for(let j=0;j<=rows;j++){
        const t=j/rows, top=T.MathUtils.smoothstep(t,0,.33);
        const turn=T.MathUtils.smoothstep(t,.50,.93);
        p.lerpVectors(a,b,Math.min(1,t/.675)).addScaledVector(arm,-.022*(1-top));
        p.addScaledVector(fore,h.distanceTo(b)*Math.max(0,t-.675)*1.11);
        axis.lerpVectors(arm,fore,turn).normalize();
        x.projectOnPlane(axis).normalize();
        z.crossVectors(axis,x).normalize();
        p.addScaledVector(across,-sign*.048*(1-top));
        p.y+=.032*(1-top);
        const radius=.066+.029*top+.026*t;
        for(let i=0;i<=cols;i++){
          const u=tau*i/cols;
          const r=radius+.009*Math.cos(6*u+3*t)+.006*Math.cos(9*u-5*t)+.004*Math.sin(18*t+4*u);
          v.copy(p).addScaledVector(x,r*Math.cos(u)).addScaledVector(z,r*Math.sin(u));
          const drop=T.MathUtils.smoothstep(p.y-v.y,-.07,.09);
          v.y-=.184*drop*t*t;
          v.addScaledVector(across,sign*top*(.013+.072*t*drop));
          v.addScaledVector(lag,t*t*(.22+.78*drop));
          pos.setXYZ(j*(cols+1)+i,v.x,v.y,v.z);
        }
      }
      pos.needsUpdate=true; geometry.computeVertexNormals();
    }
  }
  return {group,update};
}
