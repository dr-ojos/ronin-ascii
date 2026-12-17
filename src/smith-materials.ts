// The heroes' leather, steel and brocade scans, with separate colour and wear
// painted for the workshop. All relief follows the garment UVs as the smith turns.
import * as T from 'three';
import { M } from './materials';
import { leather, hide, brocade } from './warrior-materials';
import { forgedMetalPBR } from './class-armor';
import { seeded } from './map';

type Fabric = 'coat' | 'apron' | 'scarf' | 'strap';
function clothMap(kind: Fabric, workshop: boolean) {
  const canvas = document.createElement('canvas'), n = 512;
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!, rand = seeded(7854);
  const bib = kind === 'apron', belt = kind === 'strap', scarf = kind === 'scarf';
  c.fillStyle = bib ? (workshop ? '#523327' : '#79432b') : belt ? '#5c3223'
    : scarf ? (workshop ? '#174c50' : '#8d2320') : (workshop ? '#1c4746' : '#253450');
  c.fillRect(0,0,n,n);
  if (!bib && !belt) {
    c.strokeStyle = '#e1b67455'; c.lineWidth = 1.6;
    for (let y=0; y<=n; y+=32) for (let x=0; x<=n; x+=32) {
      c.beginPath(); c.moveTo(x-16,y); c.lineTo(x,y-16); c.lineTo(x+16,y); c.lineTo(x,y+16); c.closePath(); c.stroke();
    }
  }
  for (let i=0;i<92;i++) {
    const x=rand()*n, y=rand()*n, r=12+rand()*67;
    const stain=c.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,i%3 ? '#140d0c73' : '#ffb87a42'); stain.addColorStop(1,'#190d0d00');
    c.fillStyle=stain; c.fillRect(x-r,y-r,2*r,2*r);
  }
  for (let i=0;i<16000;i++) {
    c.fillStyle = i%3 ? '#0b05053d' : '#ffe2b949';
    c.fillRect(rand()*n,rand()*n,rand()*4,rand()*2);
  }
  if (bib || belt || scarf) {
    c.strokeStyle='#2a160f'; c.lineWidth=14; c.strokeRect(10,9,492,494);
    c.strokeStyle='#d5a069'; c.lineWidth=3; c.setLineDash([6,5]); c.strokeRect(13,12,486,488); c.setLineDash([]);
    if (bib) {
      // Burnished maker's mark above the belt. The apron is twice as tall as it is wide.
      c.save(); c.translate(256,93); c.scale(1,.4);
      for (const [r,w] of [[101,4],[89,7],[78,2]]) {
        c.strokeStyle='#d69e5d'; c.lineWidth=w; c.beginPath(); c.arc(0,0,r,0,Math.PI*2); c.stroke();
      }
      for (let i=0;i<16;i++) { c.rotate(Math.PI/8); c.fillStyle='#f8d28a'; c.fillRect(-3,86,6,13); }
      c.fillStyle='#e8b979';
      if (workshop) c.fill(new Path2D('M-67 -29H67L49 -6L22 5L14 23L40 42H-39L-15 22L-24 0L-55 -10Z'));
      else { c.rotate(Math.PI/4); c.lineWidth=10; for(const r of [18,44]) c.strokeRect(-r,-r,2*r,2*r); }
      c.restore();
    }
    if (scarf) {
      c.strokeStyle='#d7a55c'; c.lineWidth=6;
      for (const y of [42,470]) {
        c.beginPath(); c.moveTo(0,y);
        for (let i=0;i<32;i++) c.lineTo((i+1)*16,y+(i%2?0:25));
        c.stroke();
      }
    }
  }
  for (let i=0;i<(bib?740:125);i++) {
    const x=rand()*n,y=rand()*n;
    c.strokeStyle = i%3 ? '#1d0f1082' : '#f7d2a04d';
    c.lineWidth=.45+rand()*2;
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+rand()*24-14,y+rand()*8); c.stroke();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4;
  return tex;
}

function surface(color:number, params:T.MeshStandardMaterialParameters) {
  const m=M(color,{side:T.DoubleSide,metalness:0,...params});
  m.userData.titanSurface=true;
  return m;
}
function fabric(kind:Fabric,workshop=false) {
  const skin=kind==='apron'||kind==='strap';
  const m=surface(0xffffff,{map:clothMap(kind,workshop),normalMap:skin?leather:brocade,
    roughnessMap:skin?hide:null,roughness:.94});
  m.normalScale.setScalar(skin ? .57 : .32);
  return m;
}
function burnish() {
  const c=document.createElement('canvas'); c.width=c.height=512;
  const ctx=c.getContext('2d')!, rand=seeded(23341);
  ctx.fillStyle='#e4dfd7'; ctx.fillRect(0,0,512,512);
  for(let i=0;i<260;i++){
    const x=rand()*512,y=rand()*512,r=rand()*39+4;
    const patch=ctx.createRadialGradient(x,y,0,x,y,r);
    patch.addColorStop(0,i%3?'#2b170c80':'#978468a8'); patch.addColorStop(1,'#32150500');
    ctx.fillStyle=patch; ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<9500;i++){
    const x=rand()*512,y=rand()*512;
    ctx.fillStyle=i%2?'#261d185e':'#fff8d560'; ctx.fillRect(x,y,2,1+rand()*2);
    if(i%17) continue;
    ctx.strokeStyle='#4d423883'; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+rand()*26-6,y-rand()*19); ctx.stroke();
  }
  const t=new T.CanvasTexture(c); t.colorSpace=T.SRGBColorSpace; t.anisotropy=4;
  return t;
}
const patina=burnish();
function alloy(color:number) {
  const maps=forgedMetalPBR();
  const m=surface(color,{metalness:.56,roughness:.98,map:patina,normalMap:maps.normal,roughnessMap:maps.rough});
  m.normalScale.setScalar(.49);
  return m;
}
export const iron=alloy(0x686772), bronze=alloy(0xdd9348), brass=alloy(0xffcb77), steel=alloy(0xa3a4aa);
export const strap=fabric('strap'), glove=surface(0x3c211a,{normalMap:leather,roughnessMap:hide});
export const shadow=surface(0x171319,{normalMap:brocade,roughness:.89});
export const ember=surface(0xffba41,{emissive:0xff6109,emissiveIntensity:2.25});
export const outfit = (workshop:boolean) => ({
  coat:fabric('coat',workshop), scarf:fabric('scarf',workshop), bib:fabric('apron',workshop)
});
