import * as T from 'three';
import { tagMat, CLS } from './materials';
import type { Core } from './dawn-catalogue';

// Procedural micro-surfaces shared across the whole collection. Texture space is in model coordinates.
type Finish = 'steel' | 'gilt' | 'leather' | 'ivory';
const surfaces = new Map<Finish, ReturnType<typeof surface>>();
function surface(kind: Finish) {
  const n = 512, data = new Uint8Array(n*n*4), relief = new Uint8Array(n*n*4);
  let seed = 17477;
  const random = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296);
  const grain = Float32Array.from({length:256*256}, () => random() - .5);
  function noise(u:number,v:number,size:number) {
    const x=u*size, y=v*size, i=Math.floor(x), j=Math.floor(y);
    const at=(a:number,b:number)=>grain[(a & size-1)+256*(b & size-1)];
    return T.MathUtils.lerp(T.MathUtils.lerp(at(i,j),at(i+1,j),x-i),T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),x-i),y-j);
  }
  for (let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const u=x/n,v=y/n, k=(y*n+x)*4, m=noise(u,v,8)+noise(u,v,32)*.48+noise(u,v,128)*.26;
    const pit=Math.max(0,-m-.32), scratch=noise(u*.25,v,256), fleck=random()-.5;
    const wave=Math.sin(2*Math.PI*(v*24+noise(u,v,4)*1.7+noise(u,v,16)*.28));
    const leather=kind==='leather', bone=kind==='ivory', gold=kind==='gilt';
    const seam=leather && Math.cos((u*10+v*2)*2*Math.PI)>.89 ? 70 : 0;
    const grainLine=bone ? 23*scratch : leather ? 54*noise(u,v,128) : gold ? 6*wave : 15*wave+27*scratch;
    const t=T.MathUtils.clamp(207 + grainLine + 55*m + fleck*34 - pit*190 - seam,20,255);
    data[k]=t; data[k+1]=t*(1-.13*pit); data[k+2]=t*(1-.22*pit); data[k+3]=255;
    relief[k]=T.MathUtils.clamp(150+fleck*22+grainLine*.6-pit*155-seam,0,255);
    relief[k+1]=T.MathUtils.clamp(186+fleck*37-m*92+pit*130,60,255);
    relief[k+2]=relief[k+3]=255;
  }
  function texture(pixels:Uint8Array<ArrayBuffer>, color:boolean) {
    const tex=new T.DataTexture(pixels,n,n);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4; tex.magFilter=T.LinearFilter; tex.minFilter=T.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;
    if(color) tex.colorSpace=T.SRGBColorSpace;
    tex.needsUpdate=true;
    return tex;
  }
  const bumpMap=texture(relief,false);
  return {map:texture(data,true),bumpMap,roughnessMap:bumpMap};
}
const library=new Map<string,T.MeshStandardMaterial>();
function finish(kind:Finish, color:number, metalness:number, roughness:number, emission=0) {
  const key=[kind,color,metalness,roughness,emission].join('/');
  let mat=library.get(key);
  if (!mat) {
    if(!surfaces.has(kind)) surfaces.set(kind,surface(kind));
    mat=tagMat(new T.MeshStandardMaterial({ ...surfaces.get(kind), color, metalness, roughness,
      bumpScale:kind==='leather' ? .0006 : .00018, emissive:color,
      emissiveIntensity:emission||.064, flatShading:emission>0 }),CLS.actor);
    library.set(key,mat);
  }
  return mat;
}
export function dawnPalette(c:Core) {
  return {
    ebony:finish('steel',0x28303a,.74,.55), steel:finish('steel',c.steel,.68,.52),
    edge:finish('steel',0xdce2e8,.76,.34), gilt:finish('gilt',c.trim,.72,.41),
    patina:finish('gilt',0x845330,.68,.66), wrap:finish('leather',0x572d2b,.08,.91),
    horn:finish('ivory',c.id==='lobo'?0xffe5bd:c.trim,.18,.53),
    gem:finish('steel',c.glow,.38,.24,.86), light:finish('gilt',c.glow,.2,.32,2.25)
  };
}
