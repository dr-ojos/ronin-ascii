import * as T from 'three';

// Only three encounter clusters can be resident at once. A zero radius
// disables the entry on both the grass and the underlying terrain.
export const siteAreas = {value:Array.from({length:3},()=>new T.Vector4())};
export const siteFade = {value:new T.Vector3(1,1,1)};
export const siteRock = {value:null as T.Texture|null};
export const siteGroundGLSL = `
  uniform vec4 uSiteArea[3];
  uniform vec3 uSiteFade;
  vec2 siteAt(vec2 p) {
    vec2 hit=vec2(0.);
    for(int i=0;i<3;i++){
      vec4 area=uSiteArea[i];
      vec2 delta=p-area.xy;
      if(dot(delta,delta)<area.z*area.z) {
        float w=uSiteFade[i]*(1.-smoothstep(.47,1.,length(delta)/area.z));
        if(w>hit.x) hit=vec2(w,area.w);
      }
    }
    return hit;
  }
`;
