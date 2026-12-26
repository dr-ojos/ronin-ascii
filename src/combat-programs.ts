import * as THREE from 'three';
import { camera, renderer, scene } from './renderer';
import { compileWorld } from './world-effects';
import { cutPrograms } from './elemental-cut';
import { residueProgram } from './melee-fx';
import { spiritPrograms } from './eteru-combat';
import { moonPrograms } from './ronin-moon';
import { flourishPrograms } from './weapon-flourish';
import { hitParticles } from './particles';
import { impactPrograms } from './fx';
import { auraPoints } from './outfit';
import { strokeMesh } from './combat-strokes';
import { kiPrograms } from './ki';
import { bladePrograms } from './katana-fx';

// The camera kicks back on contact. Warm a narrow fringe just outside
// its first view so that newly exposed architecture doesn't stall hits.
function fringe() {
  const planes = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const outer = planes.clone();
  for (const plane of outer.planes) plane.constant += 12;
  const materials = new Set<THREE.Material>(), candidates: THREE.Mesh[] = [];
  scene.traverseVisible(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.frustumCulled || !mesh.layers.isEnabled(0)
        || !(mesh.material instanceof THREE.MeshStandardMaterial ||
          (mesh.material instanceof THREE.MeshBasicMaterial && mesh.material.map instanceof THREE.CanvasTexture))
        || materials.has(mesh.material)
        || planes.intersectsObject(mesh) || !outer.intersectsObject(mesh)) return;
    // Avoid descending into unrelated children in renderer.compile.
    if (mesh.children.length && mesh instanceof THREE.InstancedMesh) return;
    candidates.push(mesh.children.length ? new THREE.Mesh(mesh.geometry, mesh.material) : mesh);
    materials.add(mesh.material);
  });
  return candidates;
}

// Use idle frames under the cover, then finish any remaining work in play.
// One small batch per frame. The actual pools retain the compiled materials.
const combat = [
  () => [...bladePrograms(), ...cutPrograms()],
  () => [residueProgram(), ...spiritPrograms()],
  flourishPrograms,
  moonPrograms,
  hitParticles,
  () => [strokeMesh, ...impactPrograms()],
  kiPrograms
];
// Three r160 links at compile time but only reflects uniforms and attributes
// on first use. Poll without waiting for the driver, then reflect each program
// once. Without parallel compilation, leave reflection to the normal draw.
type Program = NonNullable<typeof renderer.info.programs>[number];
const pending = new Set<Program>();
function warm(objects: THREE.Object3D[], fxOnly: boolean) {
  // r160 appends newly linked programs during this synchronous call.
  // Skip cached programs, including materials already drawn in the world.
  const programs = renderer.info.programs;
  const first = programs?.length ?? 0;
  compileWorld(objects, fxOnly);
  if (!programs || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
  for (let i = first; i < programs.length; i++) pending.add(programs[i]);
}
function reflectReady() {
  const gl = renderer.getContext();
  const ext = renderer.extensions.get('KHR_parallel_shader_compile');
  for (const program of pending) {
    if (!program.program) { pending.delete(program); continue; }
    if (!gl.getProgramParameter(program.program, ext.COMPLETION_STATUS_KHR)) continue;
    pending.delete(program);
    program.getUniforms();
    program.getAttributes();
    break;
  }
}
const ready = [0, 0];
let scenery: THREE.Mesh[] | undefined;
renderer.domElement.addEventListener('webglcontextrestored', () => {
  pending.clear();
  ready.fill(0);
  scenery = undefined;
});
export function prepareCombat(hybrid: boolean, worldVisible = true) {
  if (pending.size) reflectReady();
  const mode = Number(hybrid);
  if (ready[mode] < combat.length) {
    warm(combat[ready[mode]++](), hybrid);
    return;
  }
  if (!worldVisible) return;
  if (!scenery) {
    warm([auraPoints], false);
    scenery = fringe();
  }
  if (scenery.length) warm(scenery.splice(0, 3), false);
}
