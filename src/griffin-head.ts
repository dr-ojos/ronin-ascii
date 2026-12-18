import * as T from 'three';

// The cranium, cere and tomium are cross sections in the 1536 x 1024
// profile study. Preserve the painted landmarks on both sides of the
// curved surface. The inner palate and jaw hinge have their own topology.
type Profile = [number,number,number,number]; // z, crown, underside, half breadth
const face: Profile[] = [
  [200,365,482,12],[272,246,622,184],[370,184,695,259],[495,148,710,331],
  [632,137,657,343],[714,143,619,312],[764,147,574,292],[820,151,555,258],
  [872,160,546,239],[926,178,543,221],[997,217,551,199],[1060,267,563,177],
  [1114,315,579,163],[1159,370,590,155],[1215,393,599,143],[1270,411,611,129],
  [1325,441,632,108],[1379,477,666,88],[1410,507,705,65],[1437,549,732,45],
  [1451,604,752,27],[1455,660,770,18],[1443,731,789,12],[1419,810,814,1],
];
const bill: Profile[] = [
  [668,564,611,140],[758,571,609,238],[810,561,589,222],[863,551,581,213],
  [921,547,574,196],[1007,558,602,169],[1106,582,627,145],[1200,600,655,123],
  [1293,620,682,98],[1363,658,700,68],[1395,688,707,15]
];
const unit=1/1160;
const origin=new T.Vector3(0,445,708);
const hinge=new T.Vector3(0,-117*unit,56*unit);

function form(rows:Profile[],lower:boolean){
  const pos:number[]=[],uv:number[]=[],rgb:number[]=[],idx:number[]=[];
  const around=48;
  const spline=new T.CatmullRomCurve3(rows.map(([x,y,b])=>new T.Vector3(x,y,b)),false,'catmullrom',.37);
  const widths=new T.CatmullRomCurve3(rows.map(([x,,,w])=>new T.Vector3(x,w,0)),false,'catmullrom',.39);
  const steps=(rows.length-1)*4;
  for(let j=0;j<=steps;j++){
    const t=j/steps;
    const {x,y:top,z:bottom}=spline.getPoint(t);
    const width=widths.getPoint(t).y;
    for(let i=0;i<=around;i++){
      const a=i/around*2*Math.PI, flank=Math.cos(a), up=Math.sin(a);
      const y=T.MathUtils.lerp(bottom,top, .5+.5*up);
      // Recess the orbit below the bony shelf. Pinch the tip to a blade.
      const brow=Math.exp(-(((x-869)/153)**2+((y-326)/55)**2));
      const socket=Math.exp(-(((x-827)/82)**2+((y-406)/49)**2));
      const ridge=Math.exp(-(((x-1140)/130)**2+((y-474)/40)**2));
      const breadth=width+(lower?0:38*brow-18*socket+9*ridge);
      const side=Math.sign(flank)*Math.abs(flank)**(lower?.56:x>1020?.79:.91);
      const point=new T.Vector3(side*breadth,origin.y-y,x-origin.z).multiplyScalar(unit);
      if(lower)point.sub(hinge);
      pos.push(point.x,point.y,point.z);
      // Sample just inside the silhouette so grazing angles do not read backdrop.
      uv.push(Math.min(x,1460)/1536,1-(y+up*6)/1024);
      const shade=(lower?.87:1.13)*(1+socket*.9)*(lower&&up>.74?.12:1)*(1-.62*Math.max(0,-up)**4);
      rgb.push(shade,shade,shade);
      if(i&&j){
        const k=pos.length/3-1;
        idx.push(k-around-2,k-around-1,k,k-around-2,k,k-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function bindHead(skull:T.Group,jaw:T.Group,map:T.Texture){
  const mask=new T.MeshStandardMaterial({
    vertexColors:true,map,roughness:.73,bumpMap:map,bumpScale:.026,side:T.DoubleSide,
    emissiveMap:map,emissive:0xdac7b5,emissiveIntensity:.172
  });
  jaw.position.copy(hinge);
  for(const [g,rows] of [[skull,face],[jaw,bill]] as const){
    const mesh=new T.Mesh(form(rows,g===jaw),mask);
    mesh.castShadow=mesh.receiveShadow=true;
    g.add(mesh);
  }
  return mask;
}
