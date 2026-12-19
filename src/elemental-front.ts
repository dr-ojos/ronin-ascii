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
const modes = { fuego: 0, agua: 1, viento: 2, hielo: 3, rayo: 4, sombra: 5, veneno: 6, oro: 7 };
function style(en: Enemy, ink: ElementInk) {
  switch (en.kind) {
    case 'kuroSombra': case 'gashadokuro': case 'kuroganeVacio': case 'wezaemonOscuro': return 'sombra';
    case 'orochiVeneno': case 'ulkra': return 'veneno';
    case 'bishamontenOro': return 'oro';
    default: return ink.id;
  }
}

const vertexShader = /* glsl */`
  uniform float age, mode, count;
  varying vec2 polar;
  void main() {
    polar = vec2(uv.x * 6.2831853, position.y);
    float a = polar.x, h = polar.y;
    vec3 p = position;
    float bend = .13 * h;
    if (mode == 1.) bend = .2 * sin(h*4.4) + .05 * sin(a*count - age*7.) * h;
    if (mode == 2.) bend = .16 * sin(h*7. + a*3. - age*10.);
    if (mode == 5.) bend = -.23 * h*h;
    p.xz *= 1. + bend;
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
    } else if (mode == 1.) {
      float crest = .55+.16*sin(x-t*6.)+.07*cos(3.*x+t*7.)+.04*sin(6.*x-t*8.);
      light = band(h-crest,.085)+.62*band(h-.28-.115*sin(x+t*5.),.04);
      alpha = (.34+.55*light)*(1.-smoothstep(crest,crest+.11,h));
    } else if (mode == 2.) {
      for (int i=0; i<3; i++) {
        float f=float(i), u=3.*a-10.*t+f*2.094;
        float d=h-.44-.29*sin(u)-.11*cos(u*2.);
        float strength=smoothstep(-.95,.8,cos(u));
        light+=band(d,.025)*strength;
        alpha+=band(d,.12)*strength;
      }
      alpha+=light;
    } else if (mode == 3. || mode == 7.) {
      float u=x/3.14159265, face=fract(u);
      float tip=(1.-tri(u))*(.62+.28*cos(floor(u)*2.4));
      if (mode == 7.) tip=pow(1.-tri(u),3.)*.86;
      light=.4*step(.5,face)+band(h-tip,.045)+.42*band(face-.48,.07);
      alpha=(.52+light)*(1.-smoothstep(tip,tip+.035,h));
    } else if (mode == 4.) {
      // Two offset, forked strokes with sharp corners and a short afterglow.
      float u=x*.34+floor(t*13.)*.37;
      float arc=.14+.36*tri(u)+.17*tri(2.8*u)+.085*tri(8.3*u);
      float d=min(abs(h-arc),abs(h-arc+.37*tri(u*.46)));
      light=band(d,.036);
      alpha=light+.68*exp(-d*12.);
    } else if (mode == 5.) {
      float lip=.48+.18*sin(x-7.*t)+.09*cos(2.*x+4.*t);
      light=band(h-lip,.04)+.55*band(h-lip-.13,.024);
      base*=.08+.25*pow(sin(x*2.-t*8.+h*9.)*.5+.5,4.);
      alpha=.74*(1.-smoothstep(lip-.1,lip,h))+light;
    } else {
      float r=length(vec2(fract(x*.4)-.5,fract(h*2.-t*1.8+.3*sin(x))-.5));
      light=band(r-.24,.06);
      alpha=(.47+.5*light+.24*sin(x+h*8.-t*5.))*(1.-smoothstep(.22,.82,h));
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
  const id = style(en, ink), low = quality === 'baja';
  const at = en.g.position.clone();
  at.y = surfaceY(at.x, at.z) + .06;
  const count = 9 + (en.phase ?? 1) * 2 + Math.round(en.scale * 4);
  const mat = tagMat(new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: id === 'sombra' ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { hybrid: surfaceGlyphs.uActorAscii, age: {value: 0}, fade: {value: 0}, mode: {value: modes[id]}, count: {value: count},
      outer: {value: new THREE.Color(ink.glow)}, core: {value: new THREE.Color(ink.edge)} }
  }), CLS.fx);
  const mesh = markCombatFx(new THREE.Mesh(wall, mat));
  mesh.position.copy(at);
  mesh.rotation.y = en.g.rotation.y;
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  const height = Math.min(3.25, radius * .48);
  const heightLife = id === 'hielo' || id === 'oro' ? .78 : .61;
  addVfxProp(mesh, [mat], heightLife, p => {
    const time = p.t / p.life, r = shockFront(p.t / FRONT_TIME) * radius;
    mesh.scale.set(r, height * Math.min(1, time * 6) * (1 - .68*time**3), r);
    mat.uniforms.age.value = time;
    mat.uniforms.fade.value = 1 - THREE.MathUtils.smoothstep(time, .52, 1);
  });
  if (id === 'rayo') {
    spawnCinematicBolt(at, { skyHeight: 8, branches: low ? 1 : 3, life: .34, radius: .12,
      glowColor: ink.glow, coreColor: ink.edge, skyPortal: false, groundImpact: false });
  }
  // Tangential spray for wind, ballistic spray for water, rising ash for flame.
  const segments = low ? 8 : 16;
  for (let i = 0; i < segments; i++) {
    const a = i / segments * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
    const origin = at.clone().addScaledVector(new THREE.Vector3(x, .12, z), radius*.5);
    const swirl = id === 'viento' ? 9 : id === 'sombra' ? -6 : 0;
    const drift = new THREE.Vector3(x*4+z*swirl, id === 'agua' ? 5 : 2, z*4-x*swirl);
    spray(id === 'fuego' ? 'flame' : id === 'viento' ? 'petal' : id === 'veneno' ? 'smoke' : 'streak',
      origin, ink.glow, 3, 1.2, id === 'veneno' ? .45 : id === 'fuego' ? .23 : .1,
      { drift, life: .72, gravity: id === 'agua' ? 15 : id === 'fuego' ? -3 : 4, color2: ink.edge, flutter: .7 });
  }
}
