import * as T from 'three';
import { player } from './state';

// A body ten metres tall hides whoever fights under its belly. Dither the parts
// between the lens and the player, as the griffin's wings do.
const hero = { value: player.pos };
const patched = new WeakSet<T.Material>();

function open(mat: T.Material) {
  if (patched.has(mat)) return;
  patched.add(mat);
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uCutHero = hero;
    shader.vertexShader = 'varying vec3 vCutView;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvCutView = mvPosition.xyz;');
    shader.fragmentShader = 'uniform vec3 uCutHero; varying vec3 vCutView;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      vec3 cutSpot = (viewMatrix * vec4(uCutHero + vec3(0., 1.05, 0.), 1.)).xyz;
      if (vCutView.z - cutSpot.z > .9) {
        // Compare on the player's own depth plane: the opening keeps its size at any height.
        float off = length(vCutView.xy * cutSpot.z / vCutView.z - cutSpot.xy);
        float coverage = smoothstep(1.35, 2.7, off);
        float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        if (threshold > coverage) discard;
      }`);
  };
  mat.customProgramCacheKey = () => key + '|body-cutaway';
  mat.needsUpdate = true;
}

/** Call once the model wears its final materials. They must belong to this body alone. */
export function cutawayBody(root: T.Object3D) {
  root.traverse(o => {
    if (o instanceof T.Mesh && (o.material instanceof T.MeshStandardMaterial || o.material instanceof T.MeshBasicMaterial))
      open(o.material);
  });
}
