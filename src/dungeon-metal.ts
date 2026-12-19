// A plate is swept along a curved spine. The die runs continuously from the
// socket to the tip, over the two bevels and back along the underside.
import * as T from 'three';
import { burnish, distress, line, mirror, paintMap, panel } from './jin-engraving';
import type { dungeonFights } from './dungeon-bosses';
import type { IronKind } from './iron';

export type Lord = Exclude<keyof typeof dungeonFights, IronKind>;
export const finishes = {
  mordrath: ['#171220', '#985429', '#ffda82', 0xff6a19],
  senorCripta: ['#251541', '#695393', '#ffcd83', 0xb879ff],
  yukiOnna: ['#163357', '#7ed8eb', '#f5ffff', 0x78ecff],
  kagutsuchi: ['#220f13', '#84352b', '#ee9940', 0xff4a0d],
  daimyoHueso: ['#152c30', '#b7a986', '#ffe6bc', 0x50ffae],
  shidenCarmesi: ['#110d1b', '#682035', '#ffa96b', 0xff341d],
  karvax: ['#230d14', '#72342e', '#ffa75d', 0xff5317],
  selyth: ['#082e39', '#0e837e', '#cffcda', 0x36ffd6],
  morveth: ['#1e0d23', '#851839', '#ffb590', 0xff1840],
  nayra: ['#19103b', '#6757a6', '#e2dcff', 0xa670ff]
} as const;

function engrave(kind: Lord) {
  const [shade, mid, rim] = finishes[kind];
  const face = panel(256,512), veins = panel(256,512);
  const enamel = face.createLinearGradient(0,0,256,0);
  for (const [i,c] of [rim,shade,mid,shade,mid,shade,mid,shade,rim].entries()) enamel.addColorStop(i/8,c);
  face.fillStyle = enamel; face.fillRect(0,0,256,512);
  const edge = 'M6 0V512 M25 0V512 M128 0V512';
  line(face,edge,rim,9);
  line(face,'M250 0V512 M231 0V512',rim,9);
  const ice = kind==='yukiOnna'||kind==='nayra', fire = kind==='mordrath'||kind==='kagutsuchi'||kind==='karvax';
  mirror(face,128,()=>{
    for(let i=0;i<6;i++){
      face.save(); face.translate(0,i*84);
      const rib = ice ? 'M0 102L84 38L59 23L2 71L38 19'
        : fire ? 'M0 97Q78 86 88 14Q39 65 22 43L3 8'
        : 'M0 99Q51 24 84 30C115 38 61 84 58 55Q55 39 83 51';
      line(face,rib,'#080712',13); line(face,rib,rim,5);
      line(face,'M99 0V86',shade,6);
      for(const y of [14,55]){
        face.fillStyle='#0c0912';face.beginPath();face.arc(110,y,6,0,Math.PI*2);face.fill();
        face.fillStyle=rim;face.beginPath();face.arc(109,y-1,4,0,Math.PI*2);face.fill();
      }
      face.restore();
    }
  });
  const gem = new Path2D('M128 86L180 203L128 322L76 203Z');
  face.fillStyle=shade;face.fill(gem);face.strokeStyle=rim;face.lineWidth=9;face.stroke(gem);
  distress(face,false);
  veins.fillStyle='#090909'; veins.fillRect(0,0,256,512);
  line(veins,'M128 0V88 M128 322V512 M16 0V512 M240 0V512','#acacac',7);
  line(veins,'M128 132L152 203L128 276L104 203Z','#fff',14);
  mirror(veins,128,()=>{
    for(let y=35;y<500;y+=84){
      veins.save(); veins.translate(0,y);
      line(veins,fire?'M0 24L61 -6L53 14L106 -26':'M0 58Q32 9 84 0','#999',fire?8:4);
      veins.restore();
    }
  });
  return {map:paintMap(face), emissiveMap:paintMap(veins)};
}

const dies = new Map<Lord, ReturnType<typeof engrave>>();
export function enamel(kind:Lord){
  let maps=dies.get(kind);
  if(!maps){maps=engrave(kind);dies.set(kind,maps);}
  const m=new T.MeshStandardMaterial({...maps,emissive:finishes[kind][3],emissiveIntensity:.52,side:T.DoubleSide});
  burnish(m);
  // Let the channels shine through the tarnish. The wave travels from
  // root to tip, following the plate UVs even when the skeleton twists.
  const forged=m.onBeforeCompile;
  const time={value:0}, ash={value:0};
  m.onBeforeCompile=(sh,r)=>{
    forged.call(m,sh,r);
    sh.uniforms.uVeinTime=time;
    sh.uniforms.uLordAsh=ash;
    sh.fragmentShader='uniform float uVeinTime, uLordAsh;\n'+sh.fragmentShader.replace('#include <tonemapping_fragment>', `
      if(uLordAsh>0.){
        float edge=1.-vEmissiveMapUv.y + .09*sin(vEmissiveMapUv.x*31.) - 1.45*uLordAsh;
        if(edge<0.) discard;
        gl_FragColor.rgb+=emissive*(1.-smoothstep(0.,.08,edge));
      }
      float run = max(0.,cos(vEmissiveMapUv.y*6.283185-uVeinTime));
      vec3 inlay = texture2D(emissiveMap,vEmissiveMapUv).rgb;
      gl_FragColor.rgb += emissive*inlay*(.53+1.32*pow(run,5.0));
      #include <tonemapping_fragment>
    `);
  };
  m.customProgramCacheKey=()=>'lord-enamel';
  m.userData.glyphIn3d=kind==='shidenCarmesi';
  return {m,time,ash};
}

type Point=[number,number,number];
const V=T.Vector3;
export class Plates {
  private pos:number[]=[];
  private uv:number[]=[];
  private indices:number[]=[];

  // Use a parallel-transport frame along each ridge. A bend through the
  // vertical must not flip the face of a horn or twist its engraving.
  add(path:Point[], width:number, depth=.38, facing:Point=[0,0,1], blunt=false) {
    const curve=new T.CatmullRomCurve3(path.map(p=>new V(...p)));
    const steps=path.length*4, tangent=new V(), normal=new V(...facing), across=new V(), center=new V(), v=new V();
    const section=[[-1,0],[-.89,.42],[-.67,.49],[-.18,.78],[0,1],[.18,.78],[.67,.49],[.89,.42],[1,0],[.62,-.38],[0,-.5],[-.62,-.38],[-1,0]];
    const n=section.length;
    for(let j=0;j<=steps;j++){
      const f=j/steps;
      curve.getPoint(f,center);curve.getTangent(f,tangent);
      across.crossVectors(tangent,normal);
      if(across.lengthSq()<1e-6)across.crossVectors(tangent,Math.abs(tangent.x)>.9?new V(0,1,0):new V(1,0,0));
      across.normalize();normal.crossVectors(across,tangent).normalize();
      const w=width*(blunt?.04+.96*Math.sin(Math.PI*f)**.45:(1-f)**.72*(.56+1.14*Math.sin(Math.PI*f**.65)));
      for(let k=0;k<n;k++){
        const [x,y]=section[k], a=this.pos.length/3;
        v.copy(center).addScaledVector(across,x*w).addScaledVector(normal,y*w*depth);
        this.pos.push(v.x,v.y,v.z); this.uv.push(.5+x*.5,f);
        if(k&&j)this.indices.push(a-n-1,a-n,a, a-n-1,a,a-1);
      }
    }
    return this;
  }
  bake(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.indices);g.computeVertexNormals();
    return g;
  }
}
