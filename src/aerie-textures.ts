import * as T from 'three';

// The face and material studies are shared by every visit to the nest.
// Loading starts at the outer ridge, before the creature enters view.
let maps: ReturnType<typeof loadMaps> | undefined;
function loadMaps(){
  const loader=new T.TextureLoader();
  const load=(name:string)=>{
    const t=loader.load(import.meta.env.BASE_URL+'textures/aural/'+name+'.jpg');
    t.anisotropy=8;
    t.colorSpace=T.SRGBColorSpace;
    return t;
  };
  return {atlas:load('materials'),face:load('head'),detail:load('detail')};
}
export const aerieTextures=()=>maps??=loadMaps();
