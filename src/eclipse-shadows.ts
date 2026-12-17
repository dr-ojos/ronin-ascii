// Small, single-channel contact map. The seven pooled flames can light the
// stones from any angle, but their undersides should stay occluded.
import * as T from 'three';

const size = 2048;
export const eclipseShade = { value: new T.DataTexture(new Uint8Array([0]),1,1,T.RedFormat) };
eclipseShade.value.needsUpdate = true;

export function contactMap() {
  const pixels = new Uint8Array(size*size);
  const tex = new T.DataTexture(pixels,size,size,T.RedFormat);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  eclipseShade.value.dispose();
  eclipseShade.value = tex;
  tex.needsUpdate = true;
  return (x:number,z:number,r:number,strength=.84) => {
    const u=(x+160)*size/320, v=(z+1400)*size/320, radius=r*size/320;
    const i0=Math.max(0,Math.floor(u-radius)),i1=Math.min(size-1,Math.ceil(u+radius));
    const j0=Math.max(0,Math.floor(v-radius)),j1=Math.min(size-1,Math.ceil(v+radius));
    for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++){
      const factor=Math.max(0,1-((i+.5-u)**2+(j+.5-v)**2)/(radius*radius));
      const k=j*size+i;
      pixels[k]=Math.max(pixels[k],Math.round(255*strength*factor*factor));
    }
  };
}
