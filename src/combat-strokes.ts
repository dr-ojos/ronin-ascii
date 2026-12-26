// A single batch of tapered cuts and flying slivers in world space. The
// centreline follows the strike, only the narrow cross-section faces camera.
import * as THREE from 'three';
import { camera, scene } from './renderer';
import { CLS, markCombatFx, tagMat } from './materials';
import { rnd } from './utils';

const capacity = 384;
const strokes = Array.from({ length: capacity }, () => ({
  at: new THREE.Vector3(), direction: new THREE.Vector3(), tint: new THREE.Color(),
  age: 0, life: 0, width: 0, length: 0, travel: 0, gravity: 0, hot: 0
}));
let cursor = 0;
const geometry = new THREE.BufferGeometry();
const position = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage);
const color = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage);
const indices: number[] = [];
for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i+1, i+2, i+2, i+1, i+3);
geometry.setIndex(indices);
geometry.setAttribute('position', position);
geometry.setAttribute('color', color);
const mesh = markCombatFx(new THREE.Mesh(geometry, tagMat(new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide, fog: false, toneMapped: false
}), CLS.fx)));
mesh.material.forceSinglePass = true;
mesh.visible = mesh.frustumCulled = false;
scene.add(mesh);
export { mesh as strokeMesh };

const axis = new THREE.Vector3(), center = new THREE.Vector3(), across = new THREE.Vector3();
function stroke(at: THREE.Vector3, tint: number, length: number, width: number, life: number, travel: number, gravity: number, hot: number) {
  const s = strokes[cursor];
  cursor = (cursor + 1) % capacity;
  s.at.copy(at);
  s.direction.copy(axis).normalize();
  s.tint.setHex(tint);
  s.length = length; s.width = width; s.life = life; s.age = 0;
  s.travel = travel; s.gravity = gravity; s.hot = hot;
}

export function impactStroke(at: THREE.Vector3, yaw: number, slope: number, tint: number, power: number, blocked: boolean, crit: boolean) {
  const x = Math.cos(yaw), z = -Math.sin(yaw);
  const hue = blocked ? 0xffac40 : crit ? 0xff892e : tint;
  const scale = power * (blocked ? 0.66 : crit ? 1.22 : 1);
  // A clean through-line on a cut, a short opposing fork on a guard.
  for (const sign of [-1, 1]) {
    axis.set(x * sign, slope * sign, z * sign);
    stroke(at, hue, scale * (sign > 0 ? 0.97 : 0.62), 0.042 * scale, 0.135, 0.16, 0, 2.2);
    if (blocked || crit) {
      axis.set(-x * slope * sign, sign, -z * slope * sign);
      stroke(at, hue, scale * 0.56, 0.029 * scale, 0.115, 0.11, 0, 1.8);
    }
  }
  const count = blocked ? 10 : crit ? 13 : 7;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + rnd(-0.25, 0.25);
    const side = Math.cos(angle), forward = blocked ? rnd(-1, -0.2) : rnd(-0.25, 0.85);
    axis.set(x * side - z * forward, Math.sin(angle) * 0.65 + 0.22, z * side + x * forward);
    stroke(at, hue, rnd(0.13, 0.42) * scale, rnd(0.009, 0.023) * scale,
      rnd(0.16, 0.31), rnd(0.48, 1.38) * scale, 4.5, rnd(0.3, 0.85));
  }
}

// Splinters fly along the moving edge and fall behind as the blade accelerates.
export function bladeSplinters(at: THREE.Vector3, drift: THREE.Vector3, tint: number) {
  for (let i=0; i<2; i++) {
    axis.copy(drift);
    axis.x += rnd(-2,2);
    axis.y += rnd(-4,3);
    axis.z += rnd(-2,2);
    stroke(at,tint,rnd(.09,.48),rnd(.012,.026),rnd(.23,.48),rnd(.7,2.4),5.2,.47);
  }
}

export function dashStrokes(pos: THREE.Vector3, yaw: number, strength: number, tint=0x61dfff) {
  const x = Math.sin(yaw), z = Math.cos(yaw);
  for (let i = 0; i < 5; i++) {
    const offset = (i % 2 ? 1 : -1) * rnd(0.14, 0.4);
    center.set(pos.x + offset * z, pos.y + 0.14 + i * 0.28 + rnd(-0.09, 0.09), pos.z - offset * x);
    axis.set(-x, rnd(-0.05, 0.09), -z);
    stroke(center, tint, rnd(0.5, 1.28) * strength, rnd(0.008, 0.028), 0.19, 0.16, 0, 0.18);
  }
}

/** Claws rake across the target, horns lift, and spirit fire rises from the marked ground. */
export function lairStrokes(at: THREE.Vector3, yaw: number, color: number, kind: 'goblin' | 'kabuto' | 'chamanGoblin') {
  const x = Math.cos(yaw), z = -Math.sin(yaw);
  if (kind === 'chamanGoblin') {
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, dx = Math.sin(a), dz = Math.cos(a);
      center.set(at.x + dx * .74, at.y, at.z + dz * .74);
      axis.set(-dx * .4 + dz * .26, 1, -dz * .4 - dx * .26);
      stroke(center, color, i % 2 ? .62 : 1.28, .024, .33, .43, -.7, .46);
    }
  } else if (kind === 'kabuto') {
    for (const s of [-1, 1]) {
      center.set(at.x + s*x*.16, at.y, at.z + s*z*.16);
      axis.set(-z*.38 + s*x*.18, 1, x*.38 + s*z*.18);
      stroke(center, color, 1.38, .058, .21, .19, 0, .86);
    }
  } else {
    for (let i = -1; i <= 1; i++) {
      center.set(at.x - x*.61, at.y + .89 + i*.124, at.z - z*.61);
      axis.set(x, -.38, z);
      stroke(center, color, i ? 1.16 : 1.39, .029, .17, .36, 0, .72);
    }
  }
}

/** Secondary motion on a confirmed contact, sharing the existing dynamic batch. */
export function signatureImpact(at: THREE.Vector3, yaw: number, hero: string, heavy: boolean) {
  const scale = heavy ? 1.3 : .87;
  const x = Math.cos(yaw), z = -Math.sin(yaw);
  if(hero === 'igris') {
    for(let i=0;i<10;i++){
      const a=i*2.4;
      axis.set(Math.cos(a), rnd(.2,2.6), Math.sin(a));
      stroke(at,i%2 ? 0xff4424 : 0xffab39, rnd(.08,.18), .018, rnd(.32,.54), scale*rnd(.65,1.46), 4, .23);
    }
  } else if(hero === 'ronin') {
    // Steel on steel: a silver cross and a few slivers thrown along the cut.
    for(const k of [-1,1]) {
      axis.set(x*k, .82*k, z*k);
      stroke(at,0xe6f1ff,scale*.86,.031,.17,.26,0,1.5);
    }
    for(let i=0;i<(heavy ? 9 : 5);i++){
      const side=i%2 ? 1 : -1;
      axis.set(x*side, rnd(-.2,.9), z*side);
      stroke(at,0x9cc4ff,rnd(.2,.46),.016,rnd(.24,.42),scale*rnd(.8,1.7),5,.6);
    }
  } else if(hero === 'lumen') {
    for(const k of [-1,1]) {
      axis.set(x*k, -.58*k, z*k);
      stroke(at,0xff54ab,scale*.77,.026,.17,.3,0,1.19);
      axis.set(x*k, .58*k, z*k);
      stroke(at,0x20ffcf,scale*.77,.022,.16,.3,0,1.12);
    }
  } else if(hero === 'jinwoo') {
    for(let k=-1;k<=1;k++){
      center.set(at.x+k*x*.27,at.y-.26,at.z+k*z*.27);
      axis.set(x*.4,1,z*.4);
      stroke(center,0x8e53ff,scale*(1.2-Math.abs(k)*.36),.041,.25,.38,-1.1,1.1);
    }
  }
}

export function updateStrokes(dt: number) {
  let i = 0;
  for (const s of strokes) {
    if (s.age >= s.life) continue;
    const u = s.age / s.life, fade = 1 - u, d = s.direction;
    center.copy(s.at).addScaledVector(d, s.travel * u * (2 - u));
    center.y -= s.gravity * s.age * s.age;
    across.subVectors(camera.position, center).cross(d).setLength(s.width * fade);
    const { x, y, z } = center, len = s.length * (1 - u * u);
    position.setXYZ(i, x - d.x * len * 0.11, y - d.y * len * 0.11, z - d.z * len * 0.11);
    position.setXYZ(i+1, x + across.x, y + across.y, z + across.z);
    position.setXYZ(i+2, x - across.x, y - across.y, z - across.z);
    position.setXYZ(i+3, x + d.x * len, y + d.y * len, z + d.z * len);
    const { r, g, b } = s.tint, core = s.hot * fade * fade;
    color.setXYZ(i, core, core, core);
    for (let j = i+1; j <= i+2; j++) color.setXYZ(j, r * fade + core, g * fade + core, b * fade + core);
    color.setXYZ(i+3, r * fade * 0.32, g * fade * 0.32, b * fade * 0.32);
    i += 4;
    s.age += dt;
  }
  mesh.visible = i > 0;
  if (i) {
    geometry.setDrawRange(0, i / 4 * 6);
    for (const attr of [position, color]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, i * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
