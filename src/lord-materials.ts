import * as T from 'three';
import { sheets, type Sheet, type Finish, type Style } from './lord-styles';
import type { EnemyModel } from './types';

const maps = new Map<Sheet, { map: T.Texture; ready: { value:number } }>();
export function swatch(finish: Finish) {
  const sheet = (Object.keys(sheets) as Sheet[]).find(k => sheets[k].some(s => s === finish))!;
  const i = sheets[sheet].findIndex(s => s === finish);
  if (!maps.has(sheet)) {
    const ready = { value:0 };
    const map = new T.TextureLoader().load(import.meta.env.BASE_URL + 'textures/lords/' + sheet + '.jpg',
      () => { ready.value=1; });
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    maps.set(sheet,{ map,ready });
  }
  return { ...maps.get(sheet)!, offset:new T.Vector2(i%2,1-(i>>1)) };
}

// The sculptors use a mix of painted UVs, packed, vertex-coloured plates
// and skinned geometry. Project detail in bind space to keep grain locked
// to the animated limb without replacing the original emissive masks.
export function engrave(mat:T.MeshStandardMaterial, finish:Finish, frequency:number, depth:number) {
  const {map,ready,offset}=swatch(finish);
  const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|lord-relief-v1';
  mat.userData.forged=true;
  mat.onBeforeCompile=(sh,r)=>{
    compile.call(mat,sh,r);
    Object.assign(sh.uniforms,{
      engraving:{value:map}, cutReady:ready,
      cutParams:{value:new T.Vector4(offset.x,offset.y,frequency,depth)},
    });
    const varying='varying vec3 cutPos,cutAxis;\n';
    sh.vertexShader=varying+sh.vertexShader.replace('void main() {',`void main() {
      cutPos=position; cutAxis=normal;`);
    sh.fragmentShader=varying+`
      uniform sampler2D engraving;
      uniform vec4 cutParams;
      uniform float cutReady;
      vec3 cutSample(vec2 coord){
        // Mirror before reaching a neighbouring swatch, leave a mip border.
        vec2 p=abs(fract(coord*.5)*2.-1.);
        return texture2D(engraving,cutParams.xy*.5+.017+.466*p).rgb;
      }
    `+sh.fragmentShader.replace('#include <lights_physical_fragment>',`
      vec3 cutWeight=pow(abs(cutAxis),vec3(5.));
      cutWeight/=max(.001,dot(cutWeight,vec3(1.)));
      vec3 cutLocal=cutPos*cutParams.z+vec3(.23,.17,.38);
      vec3 relief=cutSample(cutLocal.zy)*cutWeight.x+
        cutSample(cutLocal.xz)*cutWeight.y+cutSample(cutLocal.xy)*cutWeight.z;
      float heightCut=dot(relief,vec3(.28,.57,.15));
      float facet=clamp(sqrt(heightCut)*2.45,.11,2.25);
      float strengthCut=cutParams.w*cutReady;
      vec3 originalCut=diffuseColor.rgb;
      float tintCut=dot(originalCut,vec3(.28,.57,.15));
      vec3 raised=originalCut*(facet*1.14+.17)+relief*(.09+.36*tintCut);
      diffuseColor.rgb=mix(originalCut,raised,strengthCut);
      roughnessFactor=clamp(roughnessFactor+strengthCut*(.11-.28*facet),.24,1.);
      // View-space gradient supplies relief on meshes without tangent data.
      vec3 slope=dFdx(heightCut)*dFdx(vViewPosition)+dFdy(heightCut)*dFdy(vViewPosition);
      float magnitude=max(.00001,length(dFdx(vViewPosition))+length(dFdy(vViewPosition)));
      normal=normalize(normal+strengthCut*clamp(slope*4.5/magnitude,vec3(-.28),vec3(.28)));
      #include <lights_physical_fragment>
    `);
  };
  return mat;
}

// Isolate shared wardrobe materials. Retain live colours and the original
// shader closures for damage, phase changes, dissolution and the ASCII pass.
export function dressSurfaces(model:EnemyModel, style:Style, units:number) {
  const replacements=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  const parts: [T.Mesh,T.MeshStandardMaterial][]=[];
  model.root.traverse(obj=>{
    if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.MeshStandardMaterial)) return;
    const src=obj.material;
    if (src.transparent || src.wireframe || !obj.geometry.attributes.normal) return;
    let dst=replacements.get(src);
    if (!dst) {
      dst=src.clone();
      dst.color=src.color;
      dst.emissive=src.emissive;
      dst.onBeforeCompile=src.onBeforeCompile.bind(src);
      dst.customProgramCacheKey=src.customProgramCacheKey.bind(src);
      const metal=src.metalness>.32, gold=metal && src.color.r>src.color.b*1.45;
      const textile=obj.name==='cape-cloth' || src.userData.glyphRest;
      const finish=textile?'damask':obj.name==='titan-plate'?style.body:gold?'gilt':metal && !src.vertexColors?'steel':style.body;
      const freq=finish==='fur'?2.4:finish==='damask'?1.25:finish==='scale'?1.95:1.58;
      const depth=src.map && !style.mask ? (finish==='fur'?.96:.65) : .88;
      engrave(dst,finish,freq*(src.userData.bodyPaint?.kind==='oni'?.01:units),depth);
      replacements.set(src,dst);
    }
    parts.push([obj,src]);
    obj.material=dst;
  });
  const flash=model.setFlash;
  if(flash)model.setFlash=value=>{
    flash(value);
    for(const [src,dst] of replacements)dst.emissiveIntensity=src.emissiveIntensity;
  };
  const dispose=model.dispose;
  model.dispose=()=>{
    for(const [part,src] of parts) part.material=src;
    replacements.forEach(m=>m.dispose());
    dispose?.();
  };
}
