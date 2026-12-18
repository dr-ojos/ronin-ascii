import type { ShaderMaterial } from 'three';

// One pool per shader. Keeping a bounded number of idle materials prevents
// Three from deleting the last program between consecutive sword strikes.
export function strikeMaterials(limit: number) {
  const idle: ShaderMaterial[] = [];
  return {
    take(uniforms: ShaderMaterial['uniforms'], make: () => ShaderMaterial) {
      const mat = idle.pop();
      if (!mat) return make();
      // WebGLRenderer holds the dictionary. Replace the entries in place so
      // the new strike owns its own timers, palette, direction and reach.
      Object.assign(mat.uniforms, uniforms);
      mat.uniformsNeedUpdate = true;
      return mat;
    },
    release(mat: ShaderMaterial) {
      if (idle.length < limit) idle.push(mat);
      else mat.dispose();
    }
  };
}
