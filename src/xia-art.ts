import * as T from 'three';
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
  hat.rotation.x = -.125;
  const brim = new T.Group();
  brim.scale.set(.74,.88,.74);
  brim.position.y = .022;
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
  const ink = new T.MeshStandardMaterial({color:0x211720, roughness:.42});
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
  band(.119,.062,.009,ink);
  for(const s of [-1,1]){
    const path = new T.CatmullRomCurve3([new T.Vector3(s*.097,.103,0), new T.Vector3(s*.094,-.019,.053),
      new T.Vector3(s*.052,-.101,.075), new T.Vector3(0,-.121,.071)]);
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

// Everyday dress: the loose kosode and the pleated hakama share the player's
// existing cloth simulation. The lapels are cut along the same profile as the chest.
export function xiaKimono() {
  const V=T.Vector3, chest=new T.Group(), waist=new T.Group();
  const silk = new T.MeshStandardMaterial({color:0x254055,roughness:.9,side:T.DoubleSide});
  silk.userData.role='cloth';
  const binding = new T.MeshStandardMaterial({color:0x12121f,roughness:.8,side:T.DoubleSide});
  binding.userData.role='lacquer';
  const lining = new T.MeshStandardMaterial({color:0x465870,roughness:.84,side:T.DoubleSide});
  const skin = new T.MeshStandardMaterial({color:0xc28e70,vertexColors:true,roughness:.86,side:T.DoubleSide});
  skin.userData.asciiSkin=true;
  skin.userData.illustratedFace=true;
  const grain=texture(512,512,x=>{
    x.fillStyle='#dedfe2';x.fillRect(0,0,512,512);
    for(let i=0;i<512;i++){
      x.fillStyle=i%3?'#191c2919':'#ffffff26';x.fillRect(0,i,512,1);
      x.fillStyle=i%2?'#11112110':'#ffffff20';x.fillRect(i,0,1,512);
    }
    for(let i=0;i<17;i++){
      x.beginPath();x.moveTo(30*i,-4);x.bezierCurveTo(30*i+40,180,30*i-51,328,30*i,513);
      x.strokeStyle='#08122825';x.lineWidth=6+i%4;x.stroke();
    }
  });
  silk.map=grain;
  for(const mat of [silk,lining,binding]){mat.userData.illustrated=true;mat.emissiveIntensity=.055}
  // Paint the shadow cast by the chin and the two overlapping lapels.
  function shadeSkin(geo:T.BufferGeometry, neck=false){
    const uv=geo.attributes.uv, colors=[];
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i), v=uv.getY(i);
      const light=neck ? .52-.29*v+.09*Math.cos(tau*(u-.5))
        : (.36+.64*Math.sin(Math.PI*u))*(.53+.49*Math.sin(Math.PI*v))*(.78+.26*u);
      colors.push(light, light*.93, light*.95);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return geo;
  }
  const profile = new T.CatmullRomCurve3([[.19,-.298,.149],[.221,-.19,.16],[.238,-.055,.183],
    [.254,.095,.18],[.237,.194,.144],[.18,.247,.103],[.084,.294,.081]].map(p=>new V(...p)));
  const torso = new T.PlaneGeometry(1,1,72,38);
  const p=torso.attributes.position;
  function point(a:number,t:number,offset=0) {
    const axis=profile.getPoint(t);
    const fold=(Math.sin(13*a+t*4)+.56*Math.sin(19*a-t*6))*(.004+.007*Math.sin(t*Math.PI));
    return new V(Math.sin(a)*(axis.x+fold+offset),axis.y,Math.cos(a)*(axis.z+fold+offset));
  }
  for(let i=0;i<p.count;i++){
    const t=torso.attributes.uv.getY(i),a=tau*(torso.attributes.uv.getX(i)-.5);
    const v=point(a,t);p.setXYZ(i,v.x,v.y,v.z);
  }
  torso.computeVertexNormals();
  chest.add(new T.Mesh(torso,silk));
  function strip(y0:number,y1:number,from:(t:number)=>number,to:(t:number)=>number,offset:number,mat:T.Material){
    const geo=new T.PlaneGeometry(1,1,12,32),uv=geo.attributes.uv, pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const t=T.MathUtils.lerp(y0,y1,uv.getY(i)),a=T.MathUtils.lerp(from(t),to(t),uv.getX(i));
      const v=point(a,t,offset);pos.setXYZ(i,v.x,v.y,v.z);
    }
    if(mat===skin)shadeSkin(geo);
    geo.computeVertexNormals();chest.add(new T.Mesh(geo,mat));
  }
  const lapel=(t:number)=>.92*(t-.48)+.28*Math.pow(t,9);
  strip(.49,1,t=>-lapel(t),lapel,.009,skin);
  // Fit the neck to the opening in the robe, tapering towards the jaw.
  const neck = new T.PlaneGeometry(1,1,72,8);
  for(let i=0;i<neck.attributes.position.count;i++){
    const u=neck.attributes.uv.getX(i),t=neck.attributes.uv.getY(i),a=tau*(u-.5);
    const v=point(a,1,Math.abs(a)<lapel(1) ? .009 : 0);
    v.lerp(new V(.048*Math.sin(a),.404,.026+.049*Math.cos(a)),Math.sqrt(t));
    v.y=.293+.111*t;
    neck.attributes.position.setXYZ(i,v.x,v.y,v.z);
  }
  neck.computeVertexNormals();
  chest.add(new T.Mesh(shadeSkin(neck,true),skin));
  for(const s of [-1,1]){
    const low=s<0?.44:.03;
    strip(low,1,t=>s*(lapel(t)-.025),t=>s*(lapel(t)+.196),s<0?.014:.019,lining);
    strip(low,1,t=>s*lapel(t),t=>s*(lapel(t)+.18),s<0?.018:.023,silk);
  }
  const obi=new T.Mesh(new T.CylinderGeometry(.207,.222,.135,48),binding);
  obi.position.y=.035;obi.scale.z=.825;waist.add(obi);
  for(const y of [-.018,.009,.074]){
    const cord=new T.Mesh(new T.TorusGeometry(.22-y*.09,.007,6,48),lining);
    cord.rotation.x=Math.PI/2+.064;cord.scale.y=.84;cord.position.y=y;waist.add(cord);
  }
  const wood=new T.MeshStandardMaterial({color:0x21171c,roughness:.39,metalness:.23});
  const nickel=new T.MeshStandardMaterial({color:0xa19688,metalness:.76,roughness:.42});
  const shortHilt=new T.Group();
  for(const short of [true,false]){
    const saya=new T.Group(),len=short?.56:.82;
    saya.position.set(short?.219:.246,short?.015:.086,.166);
    saya.rotation.set(short?-.26:-.56,short?-.48:-.38,.08);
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
  // Each cross section follows the actual shoulder, elbow and wrist. The
  // underside drops under gravity even while the sword arm turns over.
  const sleeves=new T.Group(),arms=[-1,1].map(s=>{
    const g=new T.PlaneGeometry(1,1,24,18);
    const m=new T.Mesh(g,silk);m.frustumCulled=false;sleeves.add(m);
    const inner=new T.Mesh(new T.CylinderGeometry(.057,.086,1,18,1,true),binding);
    sleeves.add(inner);
    return {g,inner,side:s<0?'Right':'Left',s};
  });
  const inv=new T.Matrix4(), a=new V(),b=new V(),c=new V(),axis=new V(),x=new V(),y=new V(),mid=new V(),v=new V();
  function drape(bones:Record<string,T.Object3D>, dual:boolean){
    shortHilt.visible=!dual;
    if(!sleeves.visible || !bones.LeftHand)return;
    inv.copy(sleeves.parent!.matrixWorld).invert();
    for(const {g,inner,side,s} of arms){
      bones[side+'Arm'].getWorldPosition(a).applyMatrix4(inv);
      bones[side+'ForeArm'].getWorldPosition(b).applyMatrix4(inv);
      bones[side+'Hand'].getWorldPosition(c).applyMatrix4(inv);
      inner.position.lerpVectors(b,c,.46);
      inner.scale.y=b.distanceTo(c)*1.04;
      inner.quaternion.setFromUnitVectors(y.set(0,1,0),axis.subVectors(c,b).normalize());
      const pos=g.attributes.position;
      for(let j=0;j<=18;j++){
        const t=j/18,f=T.MathUtils.smoothstep(t,.48,.77);
        mid.lerpVectors(a,b,Math.min(1,t*1.55)).addScaledVector(axis.subVectors(c,b),Math.max(0,t-.645)*1.30);
        axis.subVectors(b,a).lerp(x.subVectors(c,b),f).normalize();
        x.set(s,0,0).addScaledVector(axis,-s*axis.x);
        if(x.lengthSq()<.01)x.set(0,0,1);
        x.normalize();y.crossVectors(axis,x).normalize();
        const flare=T.MathUtils.smoothstep(t,0,.24),r=.106+.014*flare-.015*t;
        mid.y+=.042*(1-flare);mid.x-=s*.052*(1-flare);
        for(let i=0;i<=24;i++){
          const u=tau*i/24,w=r+.011*Math.sin(7*u+3*t)+.007*Math.sin(4*u-6*t);
          v.copy(mid).addScaledVector(x,w*Math.cos(u)).addScaledVector(y,w*Math.sin(u));
          const drop=T.MathUtils.clamp(.5+(mid.y-v.y)*4,0,1)*flare;
          v.y-=.22*drop*t;v.x+=s*(.025*flare+.056*t*drop);
          pos.setXYZ(j*25+i,v.x,v.y,v.z);
        }
      }
      pos.needsUpdate=true;g.computeVertexNormals();
    }
  }
  const pleats=texture(512,256,x=>{
    for(let i=0;i<512;i++){
      const a=tau*i/512,k=.68+.29*Math.cos(a*12)+.12*Math.sin(a*24)+.09*Math.sin(a*7);
      x.fillStyle=`rgb(${37*k},${36*k},${52*k})`;x.fillRect(i,0,1,256);
    }
    x.fillStyle='#0c0b18';x.fillRect(0,248,512,6);
    x.fillStyle='#565366';x.fillRect(0,250,512,1);
  });
  function dye(cloth:number,sash:number) {
    silk.color.setHex(cloth);binding.color.setHex(sash);
    silk.emissive.copy(silk.color);binding.emissive.copy(binding.color);
    lining.color.copy(silk.color).multiplyScalar(1.7);
  }
  return {chest,waist,sleeves,drape,pleats,dye};
}
