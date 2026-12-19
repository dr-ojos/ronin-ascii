// One-shot effects: particle bursts (hits, deaths) and the dodge's halo (the cut itself leaves its trail in katana-fx.ts).
import * as THREE from 'three';
import { dashStrokes, updateStrokes } from './combat-strokes';
import { scene } from './renderer';
import { CLS, markCombatFx, tagMat } from './materials';
import { rnd } from './utils';
import { groundY } from './terrain';
import { makeShockRingMat, softGlowTex } from './vfx-art';

const idleBursts: THREE.PointsMaterial[] = [];
const bursts: { pts: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; v: THREE.Vector3[]; life: number; max: number; floor: number }[] = [];
function burstMaterial() {
  return idleBursts.pop() ?? tagMat(new THREE.PointsMaterial({
    map: softGlowTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
}
export function burst(pos: THREE.Vector3, color: THREE.ColorRepresentation, n = 60, speed = 7, size = 0.16) {
  const p = new Float32Array(n * 3), v: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    p.set([pos.x, pos.y, pos.z], i * 3);
    const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.2, 1.2), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1));
    v.push(d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const mat = burstMaterial();
  mat.color.set(color);
  mat.size = size * 1.9;
  mat.opacity = 1;
  const pts = new THREE.Points(geo, mat);
  scene.add(markCombatFx(pts)); bursts.push({ pts, v, life: 0.9, max: 0.9, floor: groundY(pos.x, pos.z) + 0.05 });
}

const SHOCK_PLANE = new THREE.PlaneGeometry(2, 2);
const rings: { g: THREE.Object3D; mat: THREE.ShaderMaterial; life: number; max: number; peak: number; grow: number }[] = [];
const idleRings: THREE.ShaderMaterial[] = [];
function ringMaterial(tint: THREE.ColorRepresentation, opacity: number) {
  const mat = idleRings.pop() ?? makeShockRingMat(0xffffff, tint, opacity);
  mat.uniforms.uOuter.value.set(tint);
  mat.uniforms.uOpacity.value = opacity;
  return mat;
}
export function impactPrograms() {
  const ring = ringMaterial(0xffffff, 0), burst = burstMaterial();
  idleRings.push(ring);
  idleBursts.push(burst);
  return [new THREE.Mesh(SHOCK_PLANE, ring), new THREE.Points(new THREE.BufferGeometry(), burst)];
}
export const dashGhost = dashStrokes;
/** a ring of light that spreads from your feet when you start the dodge */
export function dashRing(pos: THREE.Vector3, tint=0x7fd8ff) {
  const mat = ringMaterial(tint, 0.85), m = new THREE.Mesh(SHOCK_PLANE, mat);
  m.rotation.x = -Math.PI / 2; m.position.set(pos.x, groundY(pos.x, pos.z) + 0.08, pos.z); scene.add(markCombatFx(m));
  rings.push({ g: m, mat, life: 0.42, max: 0.42, peak: 0.85, grow: 2.2 });
}

/** a ring of light that runs along the ground from a heavy landing */
export function impactRing(pos: THREE.Vector3, color: THREE.ColorRepresentation, size = 4, layer: 'combat' | 'world' = 'combat') {
  const mat = ringMaterial(color, 0.95);
  const m = new THREE.Mesh(SHOCK_PLANE, mat);
  m.rotation.x = -Math.PI / 2; m.position.set(pos.x, groundY(pos.x, pos.z) + 0.09, pos.z);
  scene.add(layer === 'world' ? m : markCombatFx(m));
  rings.push({ g: m, mat, life: 0.5, max: 0.5, peak: 0.95, grow: size });
}

export function updateFx(dt: number) {
  updateStrokes(dt);
  for (let i = rings.length - 1; i >= 0; i--) {
    const h = rings[i]; h.life -= dt;
    const k = Math.max(0, h.life / h.max);
    h.mat.uniforms.uOpacity.value = h.peak * k;
    h.g.scale.setScalar(1 + (1 - k) * h.grow);
    if (h.life <= 0) {
      scene.remove(h.g);
      if (idleRings.length < 8) idleRings.push(h.mat);
      else h.mat.dispose();
      rings.splice(i, 1);
    }
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i], pa = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.v.length; k++) {
      b.v[k].y -= 9 * dt; b.v[k].multiplyScalar(0.985);
      pa.array[k * 3] += b.v[k].x * dt; pa.array[k * 3 + 1] = Math.max(b.floor, pa.array[k * 3 + 1] + b.v[k].y * dt); pa.array[k * 3 + 2] += b.v[k].z * dt;
    }
    pa.needsUpdate = true; b.life -= dt; b.pts.material.opacity = Math.max(0, b.life / b.max);
    if (b.life <= 0) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      if (idleBursts.length < 8) idleBursts.push(b.pts.material);
      else b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }
}
