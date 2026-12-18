// A living particle flame along a boss weapon: tongues of fire are born along the blade, rise with
// buoyancy, sway and taper while they cool from white-hot through the boss colour to a dark ember.
// Each tongue stays rooted to the spot of the weapon it was born on (it follows the swing), while
// its rise, sway and drift happen in world space: the fire always climbs upwards, whatever the angle.
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';

const VERT = /* glsl */ `
attribute vec4 aBirth;   // xyz: where it was born (weapon space), w: birth time
attribute vec4 aVel;     // xyz: drift velocity (world, in blade lengths), w: lifetime
attribute vec2 aSeed;    // x: size (blade lengths), y: random 0..1
uniform float uTime, uScale, uPix;
varying float vK, vSeed;
void main() {
  float age = uTime - aBirth.w, k = age / aVel.w;
  vK = k; vSeed = aSeed.y;
  if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec3 p = (modelMatrix * vec4(aBirth.xyz, 1.0)).xyz + aVel.xyz * age * uScale;
  p.y += 1.2 * uScale * age * age;                         // hot air: the tongue speeds up as it rises
  float s = aSeed.y * 6.2832, sway = 0.04 * uScale * k;
  p.x += sin(uTime * 7.3 + s * 3.0 + age * 11.0) * sway;  // licking, turbulent sway
  p.z += cos(uTime * 6.1 + s * 5.0 + age * 9.0) * sway;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float grow = (0.6 + 0.4 * smoothstep(0.0, 0.1, k)) * (1.0 - 0.75 * k); // born on the edge, thins to a point
  gl_PointSize = aSeed.x * uScale * grow * uPix / max(0.05, -mv.z);
}`;

const FRAG = /* glsl */ `
uniform vec3 uCore, uColor, uEdge;
uniform float uOpacity;
varying float vK, vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  c.y -= 0.14;                                             // teardrop: round belly low, a pointed tongue on top
  c.x *= 1.9 + max(0.0, -c.y) * 3.2;
  float d = length(c) * 2.0;
  float a = 1.0 - smoothstep(0.0, 1.0, d);
  a *= a * a;
  vec3 col = mix(uCore, uColor, smoothstep(0.05, 0.4, vK));
  col = mix(col, uEdge, smoothstep(0.55, 1.0, vK));
  float fade = smoothstep(0.0, 0.02, vK) * (1.0 - smoothstep(0.3, 1.0, vK));
  float flick = 0.7 + 0.3 * sin(vSeed * 47.0 + vK * 26.0);
  float alpha = a * fade * flick * uOpacity;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}`;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _buf = new THREE.Vector2();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class WeaponFlame {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly birth: Float32Array;
  private readonly vel: Float32Array;
  private readonly seed: Float32Array;
  private head = 0;
  private time = 0;
  private carry = 0;
  private readonly localLen: number;
  private readonly side1 = new THREE.Vector3();
  private readonly side2 = new THREE.Vector3();

  /** a, b: the ends of the burning edge in the anchor's local space; rate: tongues per second at full blaze;
   *  radius: how thick the weapon is there (local units), so the fire is born on its surface, not inside it */
  constructor(private readonly anchor: THREE.Object3D, private readonly a: THREE.Vector3, private readonly b: THREE.Vector3,
              color: THREE.ColorRepresentation, private readonly count: number, private readonly rate: number,
              private readonly radius = 0) {
    this.localLen = Math.max(1e-3, a.distanceTo(b));
    const dir = b.clone().sub(a).normalize();
    this.side1.set(1, 0, 0).cross(dir);
    if (this.side1.lengthSq() < 1e-4) this.side1.set(0, 1, 0).cross(dir);
    this.side1.normalize(); this.side2.crossVectors(dir, this.side1);
    this.birth = new Float32Array(count * 4).fill(-1e4);
    this.vel = new Float32Array(count * 4).fill(1);
    this.seed = new Float32Array(count * 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aBirth', new THREE.BufferAttribute(this.birth, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aVel', new THREE.BufferAttribute(this.vel, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 2).setUsage(THREE.DynamicDrawUsage));
    const c = new THREE.Color(color);
    const core = c.clone().lerp(new THREE.Color(0xffffff), 0.5);
    const edge = c.clone().multiplyScalar(0.45).lerp(new THREE.Color(0x300604), 0.4);
    const mat = tagMat(new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uScale: { value: 1 }, uPix: { value: 500 }, uOpacity: { value: 0.6 },
        uCore: { value: core }, uColor: { value: c }, uEdge: { value: edge }
      }
    }), CLS.fx);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.castShadow = pts.receiveShadow = false;
    pts.renderOrder = 3;
    pts.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getDrawingBufferSize(_buf);
      mat.uniforms.uPix.value = _buf.y * 0.5 * camera.projectionMatrix.elements[5];
    };
    this.points = markCombatFx(pts);
    anchor.add(pts);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }

  /** intensity 0..1: how hard it burns now */
  update(dt: number, intensity: number) {
    this.time += dt;
    const u = this.points.material.uniforms;
    u.uTime.value = this.time;
    // the blade's length in the world sets the size of the fire (bosses and their weapons are scaled)
    this.anchor.updateWorldMatrix(true, false);
    _a.copy(this.a).applyMatrix4(this.anchor.matrixWorld);
    _b.copy(this.b).applyMatrix4(this.anchor.matrixWorld);
    u.uScale.value = Math.max(0.05, _a.distanceTo(_b));

    this.carry += this.rate * intensity * dt;
    let n = Math.min(Math.floor(this.carry), this.count >> 1);
    this.carry -= Math.floor(this.carry);
    if (n <= 0) return;
    const j = 0.02 * this.localLen;
    while (n-- > 0) {
      const i = this.head; this.head = (this.head + 1) % this.count;
      const t = Math.pow(Math.random(), 0.8);                  // a touch more fire towards the tip
      _a.lerpVectors(this.a, this.b, t);
      if (this.radius > 0) {
        const ang = Math.random() * Math.PI * 2, r = this.radius * rnd(0.9, 1.15);
        _a.addScaledVector(this.side1, Math.cos(ang) * r).addScaledVector(this.side2, Math.sin(ang) * r);
      }
      this.birth.set([_a.x + rnd(-j, j), _a.y + rnd(-j, j), _a.z + rnd(-j, j), this.time - rnd(0, dt)], i * 4);
      this.vel.set([rnd(-0.07, 0.07), rnd(0.1, 0.3), rnd(-0.07, 0.07), rnd(0.18, 0.4)], i * 4);
      this.seed.set([rnd(0.07, 0.15) * (0.75 + 0.45 * intensity), Math.random()], i * 2);
    }
    const geo = this.points.geometry;
    geo.attributes.aBirth.needsUpdate = true;
    geo.attributes.aVel.needsUpdate = true;
    geo.attributes.aSeed.needsUpdate = true;
  }
}
