// World coordinates remain fixed for fog saves. The old island occupies the southern rows of the expanded grid.
import type { XZ } from './types';
export const HALF = 2600, SIZE = 2 * HALF;
export const TOP=7200, DEPTH=TOP+HALF;
type Point = [number, number];

export const southernRegions: [string,string,number,number,number][] = [
  ['colmillos','COLMILLOS DE INVIERNO',-1110,-1680,410],
  ['cenital','SIERRA DEL ALBA',1080,-1500,400],
  ['ambar','BOSQUE DE ÁMBAR',1890,-365,390],
  ['sierpe','COSTA DE LA SIERPE',1420,1120,350],
  ['ascuas','PÁRAMO DE ASCUAS',650,1780,440],
  ['sauces','VALLE DE LOS SAUCES',-800,1630,410],
  ['umbral','CABO DEL UMBRAL',-1890,620,390],
  ['noche','MARCA DE LA NOCHE',-1710,-510,320]
];

export const provinces: typeof southernRegions = [
  ['ventisca','FIORDOS DE HIELO',-866,-6071,410],
  ['aurora','CUMBRES DEL SOL',604,-5822,375],
  ['resina','ARBOLEDA DORADA',1640,-5161,390],
  ['coral','ARRECIFES DE SAL',1850,-3501,360],
  ['forja','CALDERA DE SANGRE',826,-3233,410],
  ['loto','RIBERAS DEL LOTO',-384,-3322,370],
  ['basalto','ACANTILADOS NEGROS',-1720,-3198,415],
  ['astral','PÁRAMOS LUNARES',-1820,-5054,430]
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
export const HOME = trace();
// Walkable edge of the northern territory. The old coastal coves now
// define the foot of the mountain range on either side of the abbey.
const northKnots:Point[]=[
  [-122,-1244],[-7,-1250],[-4,-1250],[-8,-1267],[-74,-1290],[-120,-1310],
  [-140,-1440],[-82,-1620],[-117,-1750],[-224,-1860],[-161,-2070],[-335,-2320],
  [-604,-2519],[-830,-2430],[-952,-2787],[-1210,-2644],[-1410,-2805],
  [-1590,-2340],[-1780,-2230],[-2010,-2340],[-1920,-2608],[-2280,-3108],
  [-2120,-3465],[-1920,-3572],[-2050,-3912],[-1830,-4108],[-1990,-4322],
  [-2300,-4251],[-2448,-4572],[-2380,-4947],[-2120,-5090],[-2240,-5572],
  [-2010,-5839],[-1750,-5625],[-1660,-6018],[-1440,-5857],[-1420,-6536],
  [-1210,-6821],[-997,-6482],[-733,-6857],[-512,-6393],[-330,-6553],[-145,-6107],
  [-207,-5643],[35,-5286],[179,-5804],[305,-6464],[532,-6660],[720,-6286],
  [879,-6357],[967,-5982],[1280,-5750],[1420,-6428],[1710,-6696],[1870,-6375],
  [1760,-6018],[1960,-5572],[2210,-5447],[2290,-5108],[2140,-4804],[1880,-4572],
  [2110,-4286],[2330,-4322],[2430,-4019],[2250,-3680],[2340,-3305],[2140,-2841],
  [1960,-3108],[1800,-2501],[1510,-2644],[1420,-3001],[1180,-2573],[949,-2769],
  [740,-2466],[442,-2591],[260,-2390],[221,-2140],[109,-1930],[177,-1700],
  [103,-1520],[138,-1330],[86,-1290],[8,-1267],[4,-1250],[122,-1244]
];
export const FRONTIER=HOME.slice(0,-61);
for(let i=1;i<northKnots.length;i++){
  const [x,z]=northKnots[i-1],[u,v]=northKnots[i],dx=u-x,dz=v-z;
  const n=Math.ceil(Math.hypot(dx,dz)/13);
  for(let j=0;j<n;j++){
    const t=j/n;
    const d=z< -1520 && v< -1520?Math.sin(t*Math.PI)*(.056*Math.sin(13*t+i*3)+.023*Math.sin(t*42-i)):0;
    FRONTIER.push([x+t*dx+d*dz,z+t*dz-d*dx]);
  }
}
FRONTIER.push(northKnots[northKnots.length-1]);


// Keep the original movement limits and exploration coordinates intact.
// The external coastline extends across the saddle in two short headlands.
function nearest(x:number,z:number){
  const d=([u,v]:Point)=>(x-u)**2+(z-v)**2;
  return FRONTIER.reduce((a,p,i)=>d(p)<d(FRONTIER[a])?i:a,0);
}
const southernShore=FRONTIER.slice(nearest(1639,-1568),nearest(-2142,-1424)+1);
const northernShore=FRONTIER.slice(nearest(-2010,-2340),nearest(1800,-2501)+1);
const west:Point[]=[[-2074,-1514],[-2079,-1602],[-1962,-1700],[-1978,-1834],
  [-1895,-1890],[-1920,-1951],[-1864,-2063],[-1973,-2176],[-1965,-2242]];
const east:Point[]=[[1704,-2442],[1735,-2389],[1688,-2273],[1767,-2216],
  [1787,-2110],[1827,-2060],[1774,-1926],[1818,-1876],[1736,-1744],[1758,-1655]];
export const COAST=southernShore.concat(west,northernShore,east);
// Before the gate opens, end the chart at the southern crest.
const crest:Point[]=[[-1590,-1870],[-1252,-2342],[-907,-2178],[-641,-2213],[-396,-2150],
  [-327,-1864],[-216,-1456],[-132,-1318],[-21,-1253],[0,-1250],[21,-1253],[139,-1353],
  [248,-1650],[273,-1906],[417,-2320],[782,-2327],[1020,-2156],[1100,-1960],
  [1275,-2234],[1549,-2342]];
export const valleyShore=east.slice(3).concat(southernShore,west.slice(0,4));
export const VALLEY=valleyShore.concat(crest);

// Signed distance in metres, positive inland. Rasterise once for the height
// field, fog, vegetation and spawn checks. Beyond the foothills only sign matters.
const STEP = 4, N = SIZE / STEP + 1, M=DEPTH/STEP+1, BAND = 128;
function raster(boundary:Point[]) {
  const field = new Float32Array(N*M).fill(BAND*BAND);
  const rows: number[][] = Array.from({length:M},()=>[]);
  const lo = (x:number) => Math.max(0, Math.ceil((x+HALF)/STEP));
  const hi = (x:number) => Math.min(N-1, Math.floor((x+HALF)/STEP));
  for (let i=0; i<boundary.length; i++) {
    const [x,z] = boundary[i], [u,v] = boundary[(i+1)%boundary.length];
    const dx=u-x, dz=v-z, len2=dx*dx+dz*dz;
    const left=lo(Math.min(x,u)-BAND), right=hi(Math.max(x,u)+BAND);
    for (let j=Math.max(0,Math.ceil((Math.min(z,v)-BAND+TOP)/STEP)); j<=Math.min(M-1,Math.floor((Math.max(z,v)+BAND+TOP)/STEP)); j++) {
      const wz=j*STEP-TOP, b=wz-z;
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
const distance=raster(FRONTIER),shore=raster(COAST);
export function coastDistance(x:number,z:number){return sample(shore,x,z);}
export function inland(x:number,z:number){return sample(distance,x,z);}
function sample(distance:Float32Array,x:number,z:number) {
  if (Math.abs(x)>=HALF || z>=HALF || z<=-TOP) return -BAND;
  const a=(x+HALF)/STEP, b=(z+TOP)/STEP, i=Math.floor(a), j=Math.floor(b);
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

// The difference between the two fields isolates the impassable rock.
export function divideWeight(x:number,z:number){
  if(z> -1110||z< -3200||Math.abs(x)>2290)return 0;
  const sea=coastDistance(x,z);
  const f=Math.max(0,Math.min(1,(sea-inland(x,z))/42));
  return f*f*(3-2*f)*Math.min(1,Math.max(0,(sea+7)/29));
}

export function alpine(x:number,z:number) {
  if(z> -3200)return divideWeight(x,z);
  if(inNorth(x,z))return Math.max(0,Math.min(1,(-z-4930)/1330));
  return 0;
}
// The narrow route through the mountains belongs to the northern territory.
export function inNorth(x:number,z:number){
  if(z>=-1250)return false;
  if(z< -2270 || x< -1400 && z< -2100)return true;
  const a=Math.abs(x);
  return a<(z> -1540?157:z> -1770?211:z> -2090?323:391);
}
export function provinceAt(x:number,z:number) {
  if(!inNorth(x,z)||z>=-1710)return -1;
  let best=Infinity,index=-1;
  for(let i=0;i<provinces.length;i++){
    const p=provinces[i],v=(x-p[2])**2+(z-p[3])**2;
    if(v<best){best=v;index=i;}
  }
  return index;
}
