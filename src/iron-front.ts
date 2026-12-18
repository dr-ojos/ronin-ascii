import * as THREE from 'three';
import { FRONT_TIME, shockFront } from './brood-counter';
import { CLS, markCombatFx, tagMat } from './materials';
import type { ElementInk } from './melee-elements';
import { spray } from './particles';
import { quality } from './quality';
import { surfaceGlyphs } from './surface-glyphs';
import { surfaceY } from './structures';
import type { Enemy } from './types';
import { addVfxProp, spawnCinematicBolt } from './vfx-art';

// The lower rim stays on the wave. The lip bends in 3D above it; the fragment
// shader cuts the silhouette and lights the leading edge of each material.
const wall = new THREE.CylinderGeometry(1, 1, 1, 144, 10, true).translate(0, .5, 0);
const vertexShader = /* glsl */`
  varying vec2 polar;
  void main() {
    polar = vec2(uv.x * 6.2831853, position.y);
    vec3 p = position;
    p.xz *= 1. + .13 * p.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`;

const fragmentShader = /* glsl */`
  varying vec2 polar;
  uniform float age, mode, count, fade, hybrid;
  uniform vec3 core, outer;
  float band(float d, float w) { return 1. - smoothstep(w*.3, w, abs(d)); }
  float tri(float v) { return abs(fract(v)*2.-1.); }
  void main() {
    float a = polar.x, h = polar.y, t = age;
    float x = a*count, light = 0., alpha = 0.;
    vec3 base = outer;
    if (mode == 0.) {
      // Flames split and curl as the hotter inner tongues rise.
      float u = x + .9*sin(x*2.+h*7.-t*9.) + .35*sin(5.*x-h*13.+t*9.);
      float tip = .45 + .23*sin(u) + .13*cos(3.*u) + .12*sin(2.*u-t*6.);
      light = 1.-smoothstep(.0,.36,h+.2-tip*.54);
      alpha = 1.-smoothstep(tip-.15, tip+.025,h);
    } else {
      // Two offset, forked strokes with sharp corners and a short afterglow.
      float u=x*.34+floor(t*13.)*.37;
      float arc=.14+.36*tri(u)+.17*tri(2.8*u)+.085*tri(8.3*u);
      float d=min(abs(h-arc),abs(h-arc+.37*tri(u*.46)));
      light=band(d,.036);
      alpha=light+.68*exp(-d*12.);
    }
    light+=.85*band(h,.078);
    alpha+=.72*band(h,.16);
    vec3 color=mix(base,core,clamp(light,0.,1.))*(1.+light*.5);
    // The ASCII pass applies its own bloom to bright cells. Keep the hue
    // on the crest and reserve white glyphs for the thin inner rim.
    if (hybrid > .5) color=pow(outer,vec3(1.9))*(.28+.13*light);
    gl_FragColor=vec4(color, clamp(alpha,0.,1.)*fade);
  }`;

export function elementalFront(en: Enemy, ink: ElementInk, radius: number) {
  const id = ink.id, low = quality === 'baja';
  const at = en.g.position.clone();
  at.y = surfaceY(at.x, at.z) + .06;
  const count = 9 + (en.phase ?? 1) * 2 + Math.round(en.scale * 4);
  const mat = tagMat(new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { hybrid: surfaceGlyphs.uActorAscii, age: {value: 0}, fade: {value: 0}, mode: {value: id === 'rayo' ? 1 : 0}, count: {value: count},
      outer: {value: new THREE.Color(ink.glow)}, core: {value: new THREE.Color(ink.edge)} }
  }), CLS.fx);
  const mesh = markCombatFx(new THREE.Mesh(wall, mat));
  mesh.position.copy(at);
  mesh.rotation.y = en.g.rotation.y;
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  const height = Math.min(3.25, radius * .48);
  addVfxProp(mesh, [mat], .61, p => {
    const time = p.t / p.life, r = shockFront(p.t / FRONT_TIME) * radius;
    mesh.scale.set(r, height * Math.min(1, time * 6) * (1 - .68*time**3), r);
    mat.uniforms.age.value = time;
    mat.uniforms.fade.value = 1 - THREE.MathUtils.smoothstep(time, .52, 1);
  });
  if (id === 'rayo') {
    spawnCinematicBolt(at, { skyHeight: 8, branches: low ? 1 : 3, life: .34, radius: .12,
      glowColor: ink.glow, coreColor: ink.edge, skyPortal: false, groundImpact: false });
  }
  const segments = low ? 8 : 16;
  for (let i = 0; i < segments; i++) {
    const a = i / segments * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
    const origin = at.clone().addScaledVector(new THREE.Vector3(x, .12, z), radius*.5);
    const drift = new THREE.Vector3(x*4, 2, z*4);
    spray(id === 'fuego' ? 'flame' : 'streak',
      origin, ink.glow, 3, 1.2, id === 'fuego' ? .23 : .1,
      { drift, life: .72, gravity: id === 'fuego' ? -3 : 4, color2: ink.edge, flutter: .7 });
  }
}
