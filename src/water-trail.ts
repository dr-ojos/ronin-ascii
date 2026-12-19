import * as THREE from 'three';
import { CLS, tagMat } from './materials';

// Newest point first. A negative strength marks the start of a wet stretch,
// so leaving the water, jumping or teleporting cannot draw a line across it.
const count = 12;
const path = Array.from({ length: count }, () => new THREE.Vector4(0, 0, -99, 0));
export const wakePath = { value: path };
let drawing = false;
function pushPoint(x: number, z: number, t: number, power: number) {
  for (let i = count - 1; i > 0; i--) path[i].copy(path[i - 1]);
  path[0].set(x, z, t, power);
}

export function traceWater(x: number, z: number, t: number, power: number) {
  if (!power) { drawing = false; return; }
  const head = path[0];
  if (!drawing || t < head.z || t - head.z > .12 || Math.hypot(x - head.x, z - head.y) > 1.6) {
    pushPoint(x, z, t, -power);
    drawing = true;
  }
  if (head.w < 0 || t - path[1].z >= .105) pushPoint(x, z, t, power);
  else head.set(x, z, t, power);
}

// Disturb the actual surface normals and break the crests into flecks of foam.
// Evaluated inside the water / puddle masks, so it stops at the bank.
export const WAKE_GLSL = /* glsl */`
uniform vec4 uWake[${count}];
vec3 footWake(vec2 p, float t, vec2 velocity) {
  vec4 head = uWake[0];
  if (t - head.z > 1.1 || distance(p, head.xy) > 16.0) return vec3(0.);
  float best = 5., age = 0., power = 0.;
  vec2 delta = vec2(0.);
  for (int i = 0; i < ${count - 1}; i++) {
    vec4 a = uWake[i], b = uWake[i+1];
    if (t - a.z > 1.1) break;
    if (a.w < 0. || t < a.z) continue;
    // Older parts of the wake have travelled farther downstream.
    vec2 ab = b.xy - a.xy + velocity * (a.z - b.z);
    vec2 ap = p - a.xy - velocity * (t - a.z);
    float h = clamp(dot(ap, ab) / max(.00001, dot(ab, ab)), 0., 1.);
    vec2 d = ap - h * ab;
    float d2 = dot(d,d);
    if (d2 < best) {
      best = d2; delta = d;
      age = t - mix(a.z, b.z, h);
      power = mix(a.w, abs(b.w), h);
    }
  }
  if (best > 4. || age > 1.1) return vec3(0.);
  float d = sqrt(best);
  float radius = .15 + age * (.72 + power * 1.08);
  if (d > radius + .25) return vec3(0.);
  float churn = wNoise(p * 6. + vec2(t*.8, -t*.55));
  float fleck = wNoise(p * 21. - t*.9);
  float x = d - radius + (churn - .5) * .19 + (fleck - .5) * .065;
  float crest = 1. - smoothstep(.015, .115, abs(x));
  float echo = 1. - smoothstep(.0, .075, abs(x + .23));
  float froth = (1. - smoothstep(-.04, .06, x)) * smoothstep(.42, .82, .54*churn + .46*fleck);
  float fade = power * (1. - smoothstep(.03, 1.1, age));
  vec2 slope = delta / max(d, .01) * (.55*crest - .32*echo + .45*froth);
  return vec3(slope, (crest + .43*echo) * (.25 + .95*churn) + 1.4*froth) * fade;
}
`;

// One small batch for both feet. Elongate drops along their velocity and
// round them at the apex. Retire each one as it hits the surface.
const drops = Array.from({ length: 96 }, () => ({
  p: new THREE.Vector3(), v: new THREE.Vector3(), level: 0, size: 0
}));
let cursor = 0, mesh: THREE.InstancedMesh | undefined;
const axis = new THREE.Vector3(0, 1, 0), unit = new THREE.Vector3(), transform = new THREE.Object3D();
export function kickWater(scene: THREE.Scene, x: number, y: number, z: number, dx: number, dz: number, power: number) {
  if (!mesh) {
    const mat = tagMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }), CLS.water);
    mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, drops.length);
    mesh.name = 'water-footfalls';
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const colors = [0xf1fcff, 0x8cbada, 0xb5dbec, 0x789ec2].map(c => new THREE.Color(c));
    for (let i = 0; i < drops.length; i++) mesh.setColorAt(i, colors[i % colors.length]);
    scene.add(mesh);
  }
  for (let i = 0; i < 6 + power * 22; i++) {
    const drop = drops[cursor++ % drops.length];
    const side = (i % 2 ? 1 : -1) * (.45 + Math.random() * 2.4) * power;
    const back = (Math.random() * 3.5 - .45) * power;
    drop.level = y;
    drop.p.set(x + dz * side * .055, y + .04, z - dx * side * .055);
    drop.v.set(dz * side - dx * back, (.85 + Math.random() * 3.3) * power, -dx * side - dz * back);
    drop.size = (.012 + Math.random() ** 2 * .04) * (.55 + power * .55);
  }
}
export function updateDrops(dt: number) {
  if (!mesh) return;
  let live = 0;
  for (const d of drops) {
    if (!d.size) continue;
    d.p.addScaledVector(d.v, dt);
    d.p.y -= 7 * dt * dt;
    d.v.y -= 14 * dt;
    if (d.p.y < d.level) { d.size = 0; continue; }
    transform.position.copy(d.p);
    transform.quaternion.setFromUnitVectors(axis, unit.copy(d.v).normalize());
    transform.scale.set(d.size, d.size * (1 + Math.abs(d.v.y) * .65), d.size);
    transform.updateMatrix();
    mesh.setMatrixAt(live++, transform.matrix);
  }
  mesh.visible = live > 0;
  mesh.count = live;
  if (live) mesh.instanceMatrix.needsUpdate = true;
}
