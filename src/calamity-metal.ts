import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLS, tagTree } from './materials';

// One seamless tile for the entire collection. Red carries relief, green roughness.
// The grooves follow local Z even when the model is turned over in the left hand.
function rolledSteel() {
  const n = 512, pixels = new Uint8Array(n*n*4);
  let seed = 4282;
  const rand = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
  const field = Float32Array.from({length:65536}, () => rand()-.5);
  function noise(u:number, v:number, cols:number, rows=cols) {
    const x=u*cols, y=v*rows, i=Math.floor(x), j=Math.floor(y);
    const at=(a:number,b:number) => field[(a & (cols-1))+256*(b & (rows-1))];
    return T.MathUtils.lerp(T.MathUtils.lerp(at(i,j),at(i+1,j),x-i),T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),x-i),y-j);
  }
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const u=i/n, v=j/n, k=(j*n+i)*4, fleck=rand()-.5;
    const cloud=noise(u,v,8)+.5*noise(u,v,32)+.28*noise(u,v,128);
    const pits=Math.max(0,-cloud-.27);
    const folds=2*Math.PI*(v*17 + 2.7*noise(u,v,4) + .36*noise(u,v,16));
    const vein=Math.pow(.5+.5*Math.cos(folds),5);
    const scratch=noise(u,v,16,256);
    const tone=215 + 65*cloud + 46*scratch + 31*fleck - 52*vein - 160*pits;
    pixels[k]=T.MathUtils.clamp(tone,10,255);
    pixels[k+1]=T.MathUtils.clamp(178-78*cloud-42*scratch+48*fleck+47*vein+110*pits,65,255);
    pixels[k+2]=T.MathUtils.clamp(170+cloud*205+scratch*38,0,255);
    pixels[k+3]=255;
  }
  const tex = new T.DataTexture(pixels,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter; tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true; tex.anisotropy=4; tex.needsUpdate=true;
  return tex;
}

function finishes() {
  const tile=rolledSteel();
  const metal=new T.MeshStandardMaterial({vertexColors:true, metalness:.71, roughness:.5,
    bumpMap:tile, roughnessMap:tile, bumpScale:.00039, envMapIntensity:1.12});
  // Keep the folds visible in diffuse light and a little reflected colour at night.
  metal.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float roll = texture2D(roughnessMap, vRoughnessMapUv).r;
      diffuseColor.rgb *= roll * roll * 1.27;
      totalEmissiveRadiance += diffuseColor.rgb * .16;
    `);
  };
  metal.customProgramCacheKey=()=> 'calamity-folds-1';
  const hide=new T.MeshStandardMaterial({vertexColors:true,metalness:.04,roughness:.97,
    bumpMap:tile,roughnessMap:tile,bumpScale:.00088});
  const enamel=new T.MeshBasicMaterial({vertexColors:true});
  // The same pitting breaks up the light in the crystal, enamel and molten seams.
  enamel.map=tile;
  enamel.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 p = vMapUv;
      float grain = texture2D(map, p).r;
      float heat = texture2D(map, p * vec2(1.3, .72) + grain * .092).b;
      float ember = smoothstep(.22,.82,heat);
      diffuseColor.rgb *= .24 + ember * 1.05;
      diffuseColor.rgb *= vec3(.45 + grain, .18 + heat, .34 + grain);
    `);
  };
  enamel.customProgramCacheKey=()=> 'calamity-inlay-1';
  return {metal,hide,enamel};
}
let palette: ReturnType<typeof finishes>;
type Finish = keyof ReturnType<typeof finishes>;
export type Knot = [number, number, number]; // distance, elevation, half width
type Section = [number, number, number][]; // lateral fraction, height fraction, colour of next facet
type V = T.Vector3;
const pi=Math.PI;

// Local coordinates are millimetres from the guard. Work in relief on both faces,
// then merge by finish. The only moving part is the independently spinning seal.
export function relief(name:string, base:number) {
  palette ??= finishes();
  const parts:Record<Finish,T.BufferGeometry[]>={metal:[],hide:[],enamel:[]};
  const seal:T.BufferGeometry[]=[];
  const root=new T.Group(); root.name=name;
  let axis=0;
  function add(geo:T.BufferGeometry, color:number, finish:Finish='metal', moving=false) {
    const g=geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p=g.attributes.position, n=g.attributes.normal;
    const tint=new T.Color(color);
    const rgb=new T.BufferAttribute(new Float32Array(p.count*3),3);
    const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const t=(z-.55*y+.23*x)*.016;
      const k=finish==='metal' ? .8+.21*Math.cos(t)+.61*Math.pow(.5+.5*Math.sin(t*1.73+n.getY(i)*1.5),5) : 1;
      rgb.setXYZ(i,tint.r*k,tint.g*k,tint.b*k);
      uv.setXY(i,(z+x*.29)/396,(y+x*.57)/222);
    }
    g.setAttribute('uv',uv); g.setAttribute('color',rgb);
    (moving ? seal : parts[finish]).push(g);
  }
  // Sweep a custom, closed, ridged cross-section along a curved spine.
  function sweep(path:Knot[], profile:Section, height:number, offset=0, finish:Finish='metal', smooth=0) {
    const rows = smooth ? new T.CatmullRomCurve3(path.map(k=>new T.Vector3(...k))).getPoints(smooth) :
      path.map(k=>new T.Vector3(...k));
    const facets=new Map<number,number[]>();
    function triangle(c:number,a:V,b:V,d:V) {
      if (!facets.has(c)) facets.set(c,[]);
      facets.get(c)!.push(a.x,a.y,a.z,b.x,b.y,b.z,d.x,d.y,d.z);
    }
    const bands=rows.map(({x:z,y,z:r},i)=>{
      const a=rows[Math.max(i-1,0)], b=rows[Math.min(i+1,rows.length-1)];
      const dz=b.x-a.x, dy=b.y-a.y, w=Math.max(.12,r)/Math.hypot(dz,dy);
      const h=height*Math.min(1,Math.max(.02,r)/Math.abs(height));
      return profile.map(([v,d])=>new T.Vector3(offset+h*d,y+v*w*dz,z-v*w*dy));
    });
    for(let j=0;j<profile.length;j++) {
      const k=(j+1)%profile.length, c=profile[j][2];
      for(let i=1;i<bands.length;i++) {
        const a=bands[i-1], b=bands[i];
        triangle(c,a[j],a[k],b[j]); triangle(c,b[j],a[k],b[k]);
      }
      for(const i of [0,bands.length-1]) {
        const b=bands[i], mid=new T.Vector3(offset,rows[i].y,rows[i].x);
        triangle(c,mid,b[i ? k : j],b[i ? j : k]);
      }
    }
    for(const [c,v] of facets) add(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(v,3)),c,finish);
  }
  function rib(c:number, path:Knot[], depth:number, x=0, smooth=0, lit=false) {
    const p:Section=[[-1,0,c],[-.45,.8,c],[.16,1,c],[1,0,c],[.45,-.8,c],[-.16,-1,c]];
    for (const side of x ? [-x,x] : [0]) sweep(path,p,depth,side,lit?'enamel':'metal',smooth);
  }
  function rod(c:number,a:number,b:number,r:number,end=r,finish:Finish='metal') {
    add(new T.CylinderGeometry(end,r,b-a,12).rotateX(pi/2).translate(0,0,(a+b)/2),c,finish);
  }
  function torus(c:number,z:number,y:number,x:number,r:number,t:number,lit=false) {
    for (const side of x ? [-x,x] : [0]) add(new T.TorusGeometry(r,t,6,32)
      .rotateY(pi/2).translate(side,y,z),c,lit?'enamel':'metal');
  }
  function gem(c:number,z:number,y:number,x:number,r:number,l:number,h:number,lit=false) {
    for(const side of x ? [-x,x] : [0]) add(new T.OctahedronGeometry(1)
      .scale(h,r,l).translate(side,y,z),c,lit?'enamel':'metal');
  }
  function rotor(z:number, x:number, count:number, r:number, c:number, snow=false) {
    axis=z;
    for (let i=0;i<count;i++) for(const s of [-1,1]) {
      const a=i*2*pi/count;
      add(new T.OctahedronGeometry(1).scale(3,r*.082,r*.31).translate(x*s,0,r*.69).rotateX(a),c,'enamel',true);
      if(snow) for(const j of [-1,1]) add(new T.OctahedronGeometry(1).scale(3,5,r*.22)
        .rotateX(j*.83).translate(x*s,-j*r*.13,r*.67).rotateX(a),c,'enamel',true);
    }
  }
  function build() {
    for(const f of Object.keys(parts) as Finish[]) {
      const g=mergeGeometries(parts[f]).translate(0,0,base).scale(.001,.001,.001);
      const m=new T.Mesh(g,palette[f]);
      m.castShadow=m.receiveShadow=f!=='enamel'; root.add(m);
    }
    const disk=new T.Mesh(mergeGeometries(seal).scale(.001,.001,.001),palette.enamel);
    disk.name='seal'; disk.position.z=(base+axis)*.001; root.add(disk);
    return tagTree(root,CLS.actor);
  }
  return {add,rod,torus,gem,sweep,rib,rotor,build};
}
