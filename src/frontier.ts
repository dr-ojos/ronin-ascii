// World coordinates remain fixed for fog saves. The square is only texture storage.
import type { XZ } from './types';
export const HALF = 2600, SIZE = 2 * HALF;
type Point = [number, number];

export const provinces: [string,string,number,number,number][] = [
  ['colmillos','COLMILLOS DE INVIERNO',-1110,-1680,410],
  ['cenital','SIERRA DEL ALBA',1080,-1500,400],
  ['ambar','BOSQUE DE ÁMBAR',1890,-365,390],
  ['sierpe','COSTA DE LA SIERPE',1420,1120,350],
  ['ascuas','PÁRAMO DE ASCUAS',650,1780,440],
  ['sauces','VALLE DE LOS SAUCES',-800,1630,410],
  ['umbral','CABO DEL UMBRAL',-1890,620,390],
  ['noche','MARCA DE LA NOCHE',-1710,-510,320]
];

// Clockwise from the pass. Keep deep inlets between the northern ranges, the
// twin eastern capes, the southern canyon and the long western peninsula.
const chart: Point[] = [
  [140,-1200],[215,-1155],[303,-1228],[437,-1220],[515,-1100],[455,-1025],
  [564,-858],[638,-931],[700,-1090],[836,-1152],[905,-1028],[842,-946],
  [891,-852],[781,-745],[678,-705],[628,-572],[774,-620],[861,-565],
  [997,-654],[1115,-624],[1217,-475],[1172,-368],[1064,-343],[1100,-185],
  [1246,-130],[1308,-6],[1200,94],[1113,52],[1076,167],[1140,290],
  [1060,412],[970,446],[962,563],[839,667],[959,720],[1095,690],[1188,821],
  [1058,901],[889,882],[812,965],[681,918],[599,812],[500,888],
  [570,1100],[465,1190],[355,1174],[269,1278],[160,1161],[218,1022],
  [138,925],[52,1103],[-96,1197],[-202,1133],[-309,1205],[-488,1110],
  [-554,963],[-471,834],[-606,764],[-735,889],[-832,1010],[-985,1035],
  [-1088,970],[-1080,826],[-950,834],[-857,730],[-694,661],[-736,535],
  [-900,586],[-1000,461],[-1174,434],[-1275,274],[-1198,113],[-1290,4],
  [-1215,-96],[-1042,-108],[-963,-235],[-1149,-323],[-1203,-481],
  [-1108,-622],[-1164,-774],[-1003,-830],[-910,-743],[-810,-785],
  [-786,-981],[-656,-1096],[-524,-1063],[-415,-1126],[-300,-1020],
  [-216,-1072],[-239,-1194],[-141,-1226]
];

// Expand the outer peninsulas, leaving the ravine and its shoulders fixed.
const knots:Point[]=chart.map(([x,z],i)=>{
  if(i===0||i===chart.length-1)return [x,-1243];
  if(i===1||i===chart.length-2)return [x*1.25,-1260];
  return [x*1.84,z*1.84];
});

// Subdivide the long slopes at three scales. No shared RNG with camps or loot.
function trace() {
  const points: Point[] = [];
  function split(a: Point, b: Point, depth: number) {
    const dx = b[0]-a[0], dz = b[1]-a[1];
    if (!depth || dx*dx+dz*dz < 22*22) { points.push(a); return; }
    const wobble = .135 * Math.sin(a[0]*.437 + b[1]*.289 + depth);
    const mid: Point = [a[0]+dx*.5-dz*wobble, a[1]+dz*.5+dx*wobble];
    split(a,mid,depth-1); split(mid,b,depth-1);
  }
  for (let i=1; i<knots.length; i++) split(knots[i-1],knots[i],4);
  points.push(knots[knots.length-1]);
  // The original gate joins the valley on this short arc.
  for (let x=-120; x<=120; x+=4) points.push([x,-Math.sqrt(1250**2-x*x)]);
  return points;
}
export const FRONTIER = trace();

// Signed distance in metres, positive inland. Rasterise once for the height
// field, fog, vegetation and spawn checks. Beyond the foothills only sign matters.
const STEP = 4, N = SIZE / STEP + 1, BAND = 128;
function raster() {
  const field = new Float32Array(N*N).fill(BAND*BAND);
  const rows: number[][] = Array.from({length:N},()=>[]);
  const lo = (x:number) => Math.max(0, Math.ceil((x+HALF)/STEP));
  const hi = (x:number) => Math.min(N-1, Math.floor((x+HALF)/STEP));
  for (let i=0; i<FRONTIER.length; i++) {
    const [x,z] = FRONTIER[i], [u,v] = FRONTIER[(i+1)%FRONTIER.length];
    const dx=u-x, dz=v-z, len2=dx*dx+dz*dz;
    const left=lo(Math.min(x,u)-BAND), right=hi(Math.max(x,u)+BAND);
    for (let j=lo(Math.min(z,v)-BAND); j<=hi(Math.max(z,v)+BAND); j++) {
      const wz=j*STEP-HALF, b=wz-z;
      if ((wz<z)!==(wz<v)) rows[j].push(x+dx*b/dz);
      for (let k=left; k<=right; k++) {
        const a=k*STEP-HALF-x, t=Math.max(0,Math.min(1,(a*dx+b*dz)/len2));
        const d=(a-t*dx)**2+(b-t*dz)**2, idx=j*N+k;
        if (d<field[idx]) field[idx]=d;
      }
    }
  }
  rows.forEach((row,j)=>{
    row.sort((a,b)=>a-b);
    for (let i=0,k=0; i<N; i++) {
      while (k<row.length && i*STEP-HALF>=row[k]) k++;
      field[j*N+i]=Math.sqrt(field[j*N+i])*(k%2 ? 1 : -1);
    }
  });
  return field;
}
const distance = raster();
export function inland(x:number,z:number) {
  if (Math.abs(x)>=HALF || Math.abs(z)>=HALF) return -BAND;
  const a=(x+HALF)/STEP, b=(z+HALF)/STEP, i=Math.floor(a), j=Math.floor(b);
  const t=a-i, f=b-j, k=j*N+i;
  return (distance[k]*(1-t)+distance[k+1]*t)*(1-f)+(distance[k+N]*(1-t)+distance[k+N+1]*t)*f;
}

// Slide along the local normal, including inside concave coves. For a teleport
// beyond the distance band, find a safe point on the way back to the shrine.
export function constrainFrontier(p:XZ) {
  let d=inland(p.x,p.z);
  if (d>=0) return;
  for (let k=0; k<16; k++) {
    const nx=inland(p.x+1,p.z)-inland(p.x-1,p.z);
    const nz=inland(p.x,p.z+1)-inland(p.x,p.z-1);
    const len=Math.hypot(nx,nz);
    if (len<.1) break;
    p.x+=nx*(.02-d)/len; p.z+=nz*(.02-d)/len;
    d=inland(p.x,p.z);
    if (d>=0) return;
  }
  let low=0, high=1;
  for (let i=0; i<18; i++) {
    const mid=(low+high)/2;
    if (inland(p.x*mid,p.z*mid)>=0) low=mid; else high=mid;
  }
  p.x*=low; p.z*=low;
}

// Mountains shelter the north and west. The ridges taper into sea cliffs.
export function alpine(x:number,z:number) {
  const t=Math.max(0,Math.min(1,(-.46*x-z-112+65*Math.sin(x*.006))/180));
  // Raise the west and north, leave the southern river mouth open.
  return t*t*(3-2*t);
}
