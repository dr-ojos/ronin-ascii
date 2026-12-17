// Late-bound textures so the north adds no asset requests in the starting area.
import * as T from 'three';

export const northAssets = import.meta.env.BASE_URL + 'textures/eclipse/';
const slot = () => ({value: null as T.Texture | null});
export const northMaps = {
  uTrailColor:slot(), uTrailNormal:slot(), uTrailArm:slot(), uMudColor:slot(), uMudNormal:slot(),
  uScansReady:{value:0}
};

export async function loadTrail() {
  const loader = new T.TextureLoader();
  const path='stony_dirt_path_', mud='brown_mud_rocks_01_';
  const load = async (name:string) => {
    const tex = await loader.loadAsync(northAssets+'textures/'+name+'_1k.jpg');
    if (name.endsWith('diff')) tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=4;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    return tex;
  };
  try {
    const maps=await Promise.all([path+'diff',path+'nor_gl',path+'arm',mud+'diff',mud+'nor_gl'].map(load));
    [northMaps.uTrailColor.value,northMaps.uTrailNormal.value,northMaps.uTrailArm.value,
      northMaps.uMudColor.value,northMaps.uMudNormal.value]=maps;
    northMaps.uScansReady.value=1;
  } catch { console.warn('Paso del Eclipse · suelo procedural en uso'); }
}

export const northUniforms = /* glsl */`
  uniform sampler2D uEclipseShade, uTrailColor, uTrailNormal, uTrailArm, uMudColor, uMudNormal;
  uniform float uScansReady;
`;

// Blend the two photogrammetry surfaces in linear space. A broken boundary
// formed by gravel, erosion and wheel grooves follows the actual earthwork.
export const trailFinish = /* glsl */`
  if(uScansReady>.5 && region>.001) {
    vec2 stoneUV = valley / 3.86 + .019 * gritMap.rg;
    vec2 mudUV = mat2(.8,.6,-.6,.8)*valley/3.14 + .015 * gritMap.gb;
    vec3 compact = texture2D(uTrailColor,stoneUV).rgb;
    vec3 damp = texture2D(uMudColor,mudUV).rgb;
    vec2 arm = texture2D(uTrailArm,stoneUV).rg;
    vec2 n1 = texture2D(uTrailNormal,stoneUV).rg*2.-1.;
    vec2 n2 = texture2D(uMudNormal,mudUV).rg*2.-1.;
    n2 = mat2(.8,-.6,.6,.8)*n2;
    float road = smoothstep(.06,.89,bed+.34*(gritMap.r-.56)+.24*(grit-.52));
    float gravel = mix(.37,.035,road);
    float wetness = smoothstep(.49,.77,gritMap.r*.48+gritMap.g*.26+rut*.3+(1.-arm.x)*.4);
    vec3 trail = compact*vec3(1.19,.96,.76)*(.54+.55*arm.x);
    vec3 verge = mix(damp*vec3(.8,.99,1.19),vec3(dot(damp,vec3(.27,.52,.21))),.53);
    vec3 earth = mix(verge,trail,road);
    earth *= (.62+.56*gritMap.b+.21*stain)*(1.-.48*rut)*(1.-.39*wetness);
    earth *= mix(vec3(.67,.71,.79),vec3(1.,.91,.8),road);
    diffuseColor.rgb=mix(diffuseColor.rgb,earth*(1.-occlusion),region*.94);
    vec2 slope = mix(n2,n1,road)*(1.07+gravel)*(1.-.53*wetness);
    normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*region);
    roughnessFactor=mix(roughnessFactor,clamp(.42+.49*arm.y-.26*wetness+.23*occlusion,.46,.96),region);
    relief=mix(relief,.43-.29*rut+.21*arm.x,region*.85);
  }
`;
