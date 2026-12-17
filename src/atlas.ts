// Static ink under the fog of war. Only geography is charted ahead of time.
// Roads, destinations and encounters are overlaid by minimap as they are found.
import { FRONTIER, HALF, SIZE, alpine, inland } from './frontier';
import { GATE_Z, NORTH_END, northWidth } from './eclipse-valley';
import { LAKES, RIVER, lakeRadius, seeded, vnoise, fbm } from './map';
import { groundY } from './terrain';

type Context = CanvasRenderingContext2D;
const land = new Path2D();
land.moveTo(...FRONTIER[0]);
for (const [x,z] of FRONTIER) {
  if (Math.abs(x) < 4 && z < -1249) {
    for (let t=0; t<=GATE_Z-NORTH_END; t++) land.lineTo(-northWidth(t),GATE_Z-t);
    for (let t=GATE_Z-NORTH_END; t>=0; t--) land.lineTo(northWidth(t),GATE_Z-t);
  } else land.lineTo(x,z);
}
land.closePath();

// Shaded engraving of the actual ridges with a cool wash in the valleys.
function highlandTint(x:number,z:number) {
  return (1-alpine(x,z)) * Math.min(1,Math.max(0,x*.002));
}
function engraving() {
  const n = SIZE / 6.25, sheet = document.createElement('canvas');
  sheet.width = sheet.height = n;
  const ctx = sheet.getContext('2d')!, img = ctx.createImageData(n,n);
  const rng = seeded(972);
  for (let j=0; j<n; j++) for (let i=0; i<n; i++) {
    const x=(i+.5)*6.25-HALF, z=(j+.5)*6.25-HALF, d=inland(x,z);
    if (d < -5 && (z>GATE_Z || z<NORTH_END || Math.abs(x)>120)) continue;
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
  for (let j=-HALF; j<HALF; j+=24) for (let i=-HALF; i<HALF; i+=24) {
    const x=i+rng()*19, z=j+rng()*18, d=inland(x,z);
    if (d<14 || Math.abs(x)<108 && z<-1140) continue;
    const h=groundY(x,z);
    if ((d<76 && alpine(x,z)>.5 || h>13) && rng()<.42) {
      const a=17+rng()*38, b=a*(.56+rng()*.65);
      ctx.beginPath(); ctx.moveTo(x-a,z); ctx.lineTo(x-a*.45,z-b*.43);
      ctx.lineTo(x-a*.33,z-b*.42); ctx.lineTo(x,z-b);
      ctx.lineTo(x+a*.29,z-b*.56); ctx.lineTo(x+a*.41,z-b*.6); ctx.lineTo(x+a,z);
      ctx.fillStyle='#14202ae6'; ctx.fill();
      ctx.strokeStyle='#b1a38088'; ctx.lineWidth=2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x,z-b); ctx.lineTo(x-a*.15,z-b*.43); ctx.lineTo(x-a*.23,z-b*.52);
      ctx.lineTo(x-a,z); ctx.fillStyle='#b6b09270'; ctx.fill();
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

let chart: HTMLCanvasElement | undefined;
function createChart() {
  const c=document.createElement('canvas');
  c.width=c.height=SIZE/2;
  const ctx=c.getContext('2d')!;
  ctx.setTransform(.5,0,0,.5,HALF*.5,HALF*.5);
  ctx.lineJoin='round';
  // Faded depth bands and fine engraved wavelets.
  for (let w=172; w>=8; w-=8) {
    ctx.strokeStyle='#26607913'; ctx.lineWidth=w; ctx.stroke(land);
  }
  const rng=seeded(905);
  ctx.lineWidth=1.6;
  for (let i=0; i<22000; i++) {
    const x=rng()*SIZE-HALF, z=rng()*SIZE-HALF, d=inland(x,z);
    if (d>-9 || d<-85 || z<-1240 && Math.abs(x)<140) continue;
    ctx.strokeStyle='rgba(135,186,197,' + (.09+.24*(1+d/85)) + ')';
    const w=4+10*rng();
    ctx.beginPath(); ctx.moveTo(x-w,z); ctx.quadraticCurveTo(x,z-3,x+w,z); ctx.stroke();
  }
  const lines = document.createElement('canvas');
  lines.width = lines.height = c.width;
  const sea = lines.getContext('2d')!;
  sea.setTransform(ctx.getTransform()); sea.lineJoin='round';
  for (const width of [80,35]) {
    sea.lineWidth=width+3; sea.strokeStyle='#5695a888'; sea.stroke(land);
    sea.globalCompositeOperation='destination-out';
    sea.strokeStyle='#000'; sea.lineWidth=width; sea.stroke(land);
    sea.globalCompositeOperation='source-over';
  }
  ctx.drawImage(lines,-HALF,-HALF,SIZE,SIZE);
  ctx.save(); ctx.clip(land);
  ctx.drawImage(engraving(),-HALF,-HALF,SIZE,SIZE);
  ink(ctx);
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
  ctx.lineWidth=10; ctx.strokeStyle='#090f15cb'; ctx.stroke(land);
  ctx.lineWidth=5; ctx.strokeStyle='#ceaf80'; ctx.stroke(land);
  return c;
}

// Caller has already translated to the centre of the view and rotated north.
export function drawAtlas(ctx:Context,x:number,z:number,scale:number,overview:boolean) {
  const transform = ctx.getTransform();
  ctx.scale(scale,scale); ctx.translate(-x,-z);
  if (overview) ctx.drawImage(chart ??= createChart(),-HALF,-HALF,SIZE,SIZE);
  else {
    ctx.fillStyle='#101a24'; ctx.fill(land);
    ctx.strokeStyle='#a28f70'; ctx.lineWidth=1.15/scale; ctx.stroke(land);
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
