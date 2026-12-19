// Linear PBR data. Sources and license are included alongside the textures.
import { stageTexture } from './world-textures';
import * as T from 'three';
const loader = new T.TextureLoader();
function data(name: string) {
  const tex = loader.load(import.meta.env.BASE_URL + 'textures/warriors/' + name + '.jpg');
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  stageTexture(tex);
  return tex;
}
export const metal = data('metal_nor_gl'), wear = data('metal_disp'), pits = data('metal_ao');
export const leather = data('leather_nor_gl'), hide = data('leather_arm');
export const brocade = data('brocade_nor_gl');

// Tangents for projected maps must follow the animated skin, not the camera.
// Map coordinates are in the bind pose, while the derivatives use the final
// deformed surface. A collapsed projection falls back to the geometric normal.
export const surfaceGrain = /* glsl */`
vec3 grainNormal(vec3 n, vec3 eye, vec2 tex, vec2 slopes){
  vec3 across=cross(dFdy(eye),n), along=cross(n,dFdx(eye));
  vec2 dx=dFdx(tex), dy=dFdy(tex);
  vec3 t=dx.x*across+dy.x*along, b=dx.y*across+dy.y*along;
  float scale=inversesqrt(max(1e-18,max(dot(t,t),dot(b,b))));
  return normalize(n+(slopes.x*t+slopes.y*b)*scale);
}
`;
