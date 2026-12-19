import * as THREE from 'three';
import { camera, renderer } from './renderer';

// A tightly framed reflection of the animated silhouette. Only draw the
// player's actor layer, never the world, shadows, particles or UI.
const target = new THREE.WebGLRenderTarget(256, 256);
const mirror = new THREE.PerspectiveCamera(45, 1, .05, 100);
const actors = new THREE.Scene();
const level = { value: 0 };
const material = new THREE.MeshNormalMaterial();
material.onBeforeCompile = sh => {
  sh.uniforms.uPlane = level;
  sh.vertexShader = 'varying float vLevel; uniform float uPlane;\n' + sh.vertexShader.replace(
    '#include <project_vertex>', `#include <project_vertex>
    vLevel = dot(mvPosition.xyz - viewMatrix[3].xyz, viewMatrix[1].xyz) - uPlane;`);
  sh.fragmentShader = 'varying float vLevel;\n' + sh.fragmentShader.replace(
    '#include <clipping_planes_fragment>', 'if (vLevel < 0.) discard;');
};
actors.overrideMaterial = material;
const center = new THREE.Vector3(), clear = new THREE.Color();
export const reflection = {
  uMirror: { value: target.texture },
  uMirrorVP: { value: new THREE.Matrix4() },
  uMirrorFade: { value: 0 }
};

export function reflectPlayer(root: THREE.Object3D, layer: number, waterY: number, fade: number) {
  reflection.uMirrorFade.value = fade;
  if (!fade) return;
  level.value = waterY;
  mirror.position.copy(camera.position);
  mirror.position.y = 2 * waterY - camera.position.y;
  center.copy(root.position).y += 1;
  mirror.lookAt(center);
  mirror.fov = 2 * Math.atan(2.4 / mirror.position.distanceTo(center)) * THREE.MathUtils.RAD2DEG;
  mirror.layers.set(layer);
  mirror.updateProjectionMatrix();
  mirror.updateMatrixWorld();
  reflection.uMirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
  const previous = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
  renderer.getClearColor(clear);
  actors.children.push(root);
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.render(actors, mirror);
  } finally {
    actors.children.pop();
    renderer.setClearColor(clear, alpha);
    renderer.setRenderTarget(previous);
  }
}
