// Linear PBR data. Sources and license are included alongside the textures.
import * as T from 'three';
const loader = new T.TextureLoader();
function data(name: string) {
  const tex = loader.load(import.meta.env.BASE_URL + 'textures/warriors/' + name + '.jpg');
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
export const metal = data('metal_nor_gl'), wear = data('metal_disp'), pits = data('metal_ao');
export const leather = data('leather_nor_gl'), hide = data('leather_arm');
export const brocade = data('brocade_nor_gl');
