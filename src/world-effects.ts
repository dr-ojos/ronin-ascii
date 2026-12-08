// Finish the 3D world before the hybrid renderer adds its pixel-sharp ASCII layers.
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { renderer, scene, camera } from './renderer';
import { quality } from './quality';

const graded = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
const smoothed = graded.clone();
const occlusion = graded.clone();
const output = new OutputPass();
const smaa = new SMAAPass(1, 1);
// Reconstruct normals from the existing depth buffer. This follows animated foliage,
// alpha-tested leaves and skinned characters without another geometry pass.
const gtao = new GTAOPass(scene, camera, 1, 1);
gtao.output = GTAOPass.OUTPUT.Denoise;
gtao.updateGtaoMaterial({ radius: 0.65, thickness: 0.35, distanceFallOff: 1, samples: 8 });
gtao.updatePdMaterial({ radius: 3, samples: 8 });
gtao.blendMaterial.uniforms.intensity.value = 0.65;

export function finishWorld(source: THREE.WebGLRenderTarget, toScreen = false) {
  const { width, height } = source;
  if (graded.width !== width || graded.height !== height) {
    graded.setSize(width, height);
    smoothed.setSize(width, height);
    smaa.setSize(width, height);
    const aoWidth = Math.ceil(width / 2), aoHeight = Math.ceil(height / 2);
    occlusion.setSize(aoWidth, aoHeight);
    gtao.setSize(aoWidth, aoHeight);
  }
  if (quality === 'alta' && source.depthTexture) {
    // r160 creates its internal target in the constructor before an external depth
    // buffer can be attached. Only the source's depth is sampled during rendering.
    gtao.setGBuffer(source.depthTexture);
    gtao.render(renderer, occlusion, source, 0, false);
    gtao.blendMaterial.uniforms.tDiffuse.value = occlusion.texture;
    gtao.renderPass(renderer, gtao.blendMaterial, source);
  }
  output.renderToScreen = toScreen && quality === 'baja';
  output.render(renderer, graded, source, 0, false);
  if (quality === 'baja') return graded.texture;
  smaa.renderToScreen = toScreen;
  smaa.render(renderer, smoothed, graded, 0, false);
  return smoothed.texture;
}

const view = new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
});
const drawingSize = new THREE.Vector2();

export const worldSceneDepth = view.depthTexture!;

export function renderWorld() {
  renderer.getDrawingBufferSize(drawingSize);
  if (view.width !== drawingSize.x || view.height !== drawingSize.y) view.setSize(drawingSize.x, drawingSize.y);
  renderer.setRenderTarget(view);
  renderer.render(scene, camera);
  finishWorld(view, true);
}
