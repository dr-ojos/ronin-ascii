// Static ink under the fog of war. Only geography is charted ahead of time.
// Roads, destinations and encounters are overlaid by minimap as they are found.
import { COAST, HALF, SIZE, alpine, inland } from './frontier';
import {VALLEY,valleyShore,TOP,DEPTH,provinceAt,coastDistance,divideWeight} from './frontier';
import { realms } from './realms';
import { PASS, approaches, TRAILS, LAKES, RIVER, lakeRadius, seeded, vnoise, fbm } from './map';
import { groundY } from './terrain';

type Context = CanvasRenderingContext2D;
const home=new Path2D(),north=new Path2D(),visibleShore=new Path2D();
for(const [x,z] of valleyShore)visibleShore.lineTo(x,z);
for(const [x,z] of VALLEY)home.lineTo(x,z);
home.closePath();
for(const [x,z] of COAST)north.lineTo(x,z);
north.closePath();
const tints=realms.map(r=>[r.leaf>>16,(r.leaf>>8)&255,r.leaf&255]);
// Shaded engraving of the actual ridges with a cool wash in the valleys.
function highlandTint(x:number,z:number) {
  return (1-alpine(x,z)) * Math.min(1,Math.max(0,x*.002));
}
function engraving() {
  const n = SIZE / 6.25, sheet = document.createElement('canvas');
  sheet.width=n; sheet.height=DEPTH/6.25;
  const ctx = sheet.getContext('2d')!, img = ctx.createImageData(n,sheet.height);
  const rng = seeded(972);
  for (let j=0; j<sheet.height; j++) for (let i=0; i<n; i++) {
    const x=(i+.5)*6.25-HALF, z=(j+.5)*6.25-TOP, d=inland(x,z);
    if (d < -5 && coastDistance(x,z)<-5) continue;
    const h = groundY(x,z), sun = groundY(x+5,z+5)-groundY(x-5,z-5);
    const relief = 23*Math.tanh(.28*sun);
    const clouds = fbm(x*.006,z*.006,4);
    const warm = vnoise(x*.002+7,z*.002-2) * .6 + highlandTint(x,z)*.4;
    const high = Math.min(1,Math.max(0,(h+4)/35));
    const contour = Math.floor(h/6)!==Math.floor(groundY(x+2,z)/6);
    const fleck = (rng()-.5)*11 + (contour ? -6 : 0);
    const ink = relief*.79 + fleck + (clouds-.5)*52;
    const k=(i+j*n)*4;
    img.data[k] = 32 + ink + high*50 + 38*warm;
    img.data[k+1] = 53 + ink + high*36 + 14*warm;
    img.data[k+2] = 58 + ink + high*30 - 10*warm;
    const index=provinceAt(x+134*(clouds-.5),z+123*(fbm(x*.009+11,z*.009-9,3)-.5));
    if(d<5 && divideWeight(x,z)>.15){
      const snow=Math.min(1,Math.max(0,(h-65)/95));
      img.data[k]=52+ink+95*snow;
      img.data[k+1]=63+ink+101*snow;
      img.data[k+2]=79+ink+105*snow;
    }else if(index>=0){
      const pigment=tints[index],amount=.21+clouds*.14;
      for(let c=0;c<3;c++)img.data[k+c]+=amount*(pigment[c]-76);
    }
    img.data[k+3] = 255;
  }
  ctx.putImageData(img,0,0);
  return sheet;
}

// Split light and hatched shadows on the high peaks, scattered pine stands
// below them. Paint from north to south so nearer peaks overlap the far ones.
function ink(ctx:Context) {
  const rng=seeded(371);
  ctx.lineJoin='round';
  for (let j=-TOP; j<HALF; j+=24) for (let i=-HALF; i<HALF; i+=24) {
    const x=i+rng()*19, z=j+rng()*18, d=inland(x,z);
    const ridge=d<16 && divideWeight(x,z)>.38;
    if (d<14&&!ridge || Math.abs(x)<95 && z<-1140 && z>-1500)continue;
    if(ridge && ((i+HALF+((j+TOP)%96===0?24:0))%72!==0 || (j+TOP)%48!==0 || rng()<.13))continue;
    const h=groundY(x,z);
    if (ridge || ((d<76 && alpine(x,z)>.5 || h>13) && rng()<.42)) {
      const a=ridge?44+rng()*43:17+rng()*38, b=a*((ridge?.88:.56)+rng()*.65);
      ctx.beginPath(); ctx.moveTo(x-a,z); ctx.lineTo(x-a*.45,z-b*.43);
      ctx.lineTo(x-a*.33,z-b*.42); ctx.lineTo(x,z-b);
      ctx.lineTo(x+a*.29,z-b*.56); ctx.lineTo(x+a*.41,z-b*.6); ctx.lineTo(x+a,z);
      ctx.fillStyle='#14202ae6'; ctx.fill();
      ctx.strokeStyle='#b1a38088'; ctx.lineWidth=2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x,z-b); ctx.lineTo(x-a*.15,z-b*.43); ctx.lineTo(x-a*.23,z-b*.52);
      ctx.lineTo(x-a,z); ctx.fillStyle=ridge?'#90a5b680':'#b6b09270'; ctx.fill();
      if(ridge && h>56){
        ctx.beginPath();ctx.moveTo(x-a*.25,z-b*.64);ctx.lineTo(x,z-b);
        ctx.lineTo(x+a*.24,z-b*.64);ctx.lineTo(x+a*.057,z-b*.72);
        ctx.lineTo(x-a*.088,z-b*.58);ctx.lineTo(x-a*.075,z-b*.76);
        ctx.fillStyle=h>127?'#f4f5f1':'#beccd6';ctx.fill();
      }
      ctx.strokeStyle='#93968a80'; ctx.lineWidth=1.4; ctx.beginPath();
      for (let k=1;k<6;k++) {
        ctx.moveTo(x+a*.07*k,z-b*(.83-.13*k));ctx.lineTo(x+a*.15*k,z-b*.06);
      }
      ctx.stroke();
    } else if (vnoise(x*.006+3,z*.006-7)>.57 && rng()<.7) {
      const b=8+12*rng(), a=b*.38;
      ctx.beginPath(); ctx.moveTo(x-a,z); ctx.lineTo(x,z-b); ctx.lineTo(x+a,z);
      ctx.fillStyle='#0b1920ac'; ctx.fill(); ctx.strokeStyle='#72948680'; ctx.lineWidth=1.5; ctx.stroke();
    }
  }
}

const charts:HTMLCanvasElement[]=[];
let relief:HTMLCanvasElement|undefined;
function createChart(land:Path2D) {
  const c=document.createElement('canvas');
  c.width=SIZE/2;c.height=DEPTH/2;
  const ctx=c.getContext('2d')!;
  ctx.setTransform(.5,0,0,.5,HALF*.5,TOP*.5);
  ctx.lineJoin='round';
  const shore=land===home?visibleShore:north;
  // Faded depth bands and fine engraved wavelets.
  for (let w=172; w>=8; w-=8) {
    ctx.strokeStyle='#26607913'; ctx.lineWidth=w; ctx.stroke(shore);
  }
  const rng=seeded(905);
  ctx.lineWidth=1.6;
  for (let i=0; i<22000; i++) {
    const x=rng()*SIZE-HALF, z=rng()*DEPTH-TOP, d=coastDistance(x,z);
    if (d>-9 || d<-85 || z<-1240 && Math.abs(x)<140) continue;
    ctx.strokeStyle='rgba(135,186,197,' + (.09+.24*(1+d/85)) + ')';
    const w=4+10*rng();
    ctx.beginPath(); ctx.moveTo(x-w,z); ctx.quadraticCurveTo(x,z-3,x+w,z); ctx.stroke();
  }
  const lines = document.createElement('canvas');
  lines.width=c.width;lines.height=c.height;
  const sea = lines.getContext('2d')!;
  sea.setTransform(ctx.getTransform()); sea.lineJoin='round';
  for (const width of [80,35]) {
    sea.lineWidth=width+3; sea.strokeStyle='#5695a888'; sea.stroke(shore);
    sea.globalCompositeOperation='destination-out';
    sea.strokeStyle='#000'; sea.lineWidth=width; sea.stroke(shore);
    sea.globalCompositeOperation='source-over';
  }
  ctx.drawImage(lines,-HALF,-TOP,SIZE,DEPTH);
  if(land===home){
    // Soft darkness beyond the locked pass, with water only on the actual coast.
    ctx.save();ctx.clip(north);
    const mist=ctx.createLinearGradient(0,-2520,0,-1240);
    mist.addColorStop(0,'#080b10');mist.addColorStop(1,'#252933');
    ctx.fillStyle=mist;ctx.fillRect(-HALF,-TOP,SIZE,TOP);
    ctx.restore();
  }
  ctx.save(); ctx.clip(land);
  ctx.drawImage(relief??=engraving(),-HALF,-TOP,SIZE,DEPTH);
  ink(ctx);
  if(land===north){
    ctx.beginPath();
    for(const {pts} of TRAILS.concat(approaches)){
      ctx.moveTo(...pts[0]);for(const p of pts)ctx.lineTo(...p);
    }
    ctx.strokeStyle='#120b09cc';ctx.lineWidth=13;ctx.stroke();
    ctx.strokeStyle='#efc688dd';ctx.lineWidth=7;ctx.setLineDash([16,9]);ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();
    for(const pts of PASS){ctx.moveTo(...pts[0]);for(const p of pts)ctx.lineTo(...p);}
    ctx.strokeStyle='#21150b';ctx.lineWidth=16;ctx.stroke();
    ctx.strokeStyle='#ffce74';ctx.lineWidth=8;ctx.stroke();
  }
  ctx.beginPath();
  for (const p of RIVER.pts) ctx.lineTo(...p);
  ctx.lineWidth=17; ctx.strokeStyle='#091925'; ctx.stroke();
  ctx.lineWidth=8; ctx.strokeStyle='#5498a7'; ctx.stroke();
  for (const l of LAKES) {
    ctx.beginPath();
    for (let a=0; a<Math.PI*2; a+=.04) {
      const r=lakeRadius(l,a);
      ctx.lineTo(l.x+r*Math.cos(a),l.z+r*Math.sin(a));
    }
    ctx.closePath(); ctx.fillStyle='#102536'; ctx.fill(); ctx.lineWidth=3; ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth=10; ctx.strokeStyle='#090f15cb'; ctx.stroke(shore);
  ctx.lineWidth=5; ctx.strokeStyle='#ceaf80'; ctx.stroke(shore);
  return c;
}

// Caller has already translated to the centre of the view and rotated north.
export function drawAtlas(ctx:Context,x:number,z:number,scale:number,overview:boolean,second:boolean) {
  const land=second?north:home;
  const transform = ctx.getTransform();
  ctx.scale(scale,scale); ctx.translate(-x,-z);
  if (overview) ctx.drawImage(charts[+second] ??= createChart(land),-HALF,-TOP,SIZE,DEPTH);
  else {
    ctx.fillStyle='#101a24'; ctx.fill(land);
    ctx.strokeStyle='#a28f70'; ctx.lineWidth=1.15/scale; ctx.stroke(second?north:visibleShore);
  }
  ctx.clip(land);
  // Restore the screen transform without losing the world clip.
  ctx.setTransform(transform);
}

export function compass(ctx:Context,side:number) {
  const r=Math.min(37,side*.047);
  ctx.save(); ctx.translate(side-r-23, r+30);
  ctx.strokeStyle='#ba9b68'; ctx.lineWidth=.9;
  for (const a of [.72,.82]) {
    ctx.beginPath(); ctx.arc(0,0,r*a,0,2*Math.PI); ctx.stroke();
  }
  for (let k=0; k<8; k++) {
    ctx.rotate(Math.PI/4);
    const len=r*(k%2 ? 1 : .58);
    for (const sign of [-1,1]) {
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(sign*len*.14,-len*.21); ctx.lineTo(0,-len); ctx.closePath();
      ctx.fillStyle=sign<0 ? '#dac291' : '#473f37'; ctx.fill(); ctx.stroke();
    }
  }
  ctx.fillStyle='#f6d89d'; ctx.font='bold 14px Georgia, serif'; ctx.textAlign='center';
  ctx.textBaseline='bottom'; ctx.fillText('N',0,-r-3); ctx.restore();
}
