import * as THREE from 'three';
import type { MeleeElement } from './melee-elements';

// One live palette for the whole party. Materials and uniforms keep references
// to these colours, so switching element doesn't rebuild any meshes or programs.
const styles = { fuego: 0, hielo: 1, rayo: 2, agua: 3, viento: 4 } as const;
export function createAuraPalette() {
  const glow = new THREE.Color(), edge = new THREE.Color();
  const style = { value: 0 };
  let current: MeleeElement | undefined;
  return {
    glow, edge, style,
    sync(element: MeleeElement) {
      if (current === element) return;
      current = element;
      glow.setHex(element.glow);
      edge.setHex(element.edge);
      style.value = styles[element.id];
    },
    tint<T extends THREE.Material & { color: THREE.Color }>(material: T, channel: 'glow' | 'edge' = 'glow') {
      material.color = channel === 'glow' ? glow : edge;
      return material;
    }
  };
}
export const aura = createAuraPalette();

// Eight strips share one draw and a single geometry across species. Their
// centre lines are animated in actor space; widen in view space to keep a
// readable profile at the game's high camera angle.
const streams = 8, segments = 24;
function makeStrips() {
  const data: number[] = [], indices: number[] = [];
  for (let i = 0; i < streams; i++) {
    for (let j = 0; j <= segments; j++) {
      const k = data.length / 3;
      data.push(j / segments, -1, i, j / segments, 1, i);
      if (j < segments) indices.push(k, k+1, k+2, k+1, k+3, k+2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
  geo.setIndex(indices);
  return geo;
}
const strips = makeStrips();

export function elementalStreams(radius: number, height: number, flying: boolean, phase: number, palette: Pick<typeof aura, 'style' | 'glow' | 'edge'> = aura) {
  const clock = { value: 0 }, gain = { value: 1 };
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      clock, gain, style: palette.style, glow: { value: palette.glow }, edge: { value: palette.edge },
      size: { value: new THREE.Vector3(radius, height, flying ? 1 : 0) },
      phase: { value: phase }
    },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */`
      uniform float clock, phase, style, gain;
      uniform vec3 size;
      varying vec4 band;
      float rand(float x){ return fract(sin(x*17.13)*4375.63); }
      void main(){
        float t=clock+phase, s=position.x, i=position.z;
        float seed=i*2.39996+phase, pulse=fract(t*1.06+i*.618);
        float a=seed+t*.78, h=.0, r=.0, width=.0, opacity=1.;
        float arch=sin(s*3.14159);
        if(style==0.){
          // A rolling base, a curling tip and a brief flare before lift-off.
          a+=.55*s+.18*sin(8.*s-6.*t+i)*s;
          h=.15+.32*pulse+.42*s;
          r=.49+.11*sin(seed+t*3.)+.29*s+.055*sin(12.*s-t*7.+i);
          width=.225*arch*(1.32-s);
          opacity=sin(pulse*3.14159);
        } else if(style==1.){
          // Faceted floating splinters, with a glint moving across the ridge.
          a=seed+.38*t;
          h=.24+.48*rand(i+1.)+.06*sin(t*2.+i)+.19*s;
          r=.76+.11*sin(seed)+.105*s;
          width=.064*min(s*3.,(1.-s)*1.5);
          opacity=.58+.34*sin(seed+t*3.);
        } else if(style==2.){
          // Short, staggered discharges. Endpoints stay attached between ticks.
          float tick=floor(t*9.+i*.37);
          float noise=rand(tick*31.+i*67.+floor(s*24.+.5))-.5;
          a=seed+t*.72+s*1.34;
          h=.25+.33*rand(i)+s*.23+.15*arch*noise;
          r=.76+.16*noise*arch;
          width=.038*(.4+.6*arch);
          opacity=.15+.85*step(.64,rand(tick+seed));
        } else if(style==3.){
          // Paired waves roll in the same direction, the finer one trailing.
          float pair=floor(i*.5), lip=mod(i,2.);
          a=pair*1.5708+t*1.65+s*1.94-.23*lip;
          h=.28+.12*pair+.09*sin(a*2.-t*5.)+.042*lip;
          r=.82+.085*sin(a*3.-t*3.)-.045*lip;
          width=(.077-.048*lip)*arch;
          opacity=.66;
        } else {
          // Rising, stretched gusts peel off the flanks.
          a=seed+t*3.6+2.75*s;
          h=.09+.36*rand(i)+.52*s+.035*sin(a*2.+t);
          r=.72+.25*s+.06*sin(seed+t*3.);
          width=(.023+.019*mod(i,2.))*arch;
          opacity=.46+.36*sin(i+t*3.);
        }
        vec3 p=vec3(cos(a)*r*size.x,h*size.y,sin(a)*r*size.x);
        if(size.z>.5){ p.x*=1.35; p.y-=size.y*.5; p.z-=.35+s*.44; }
        vec4 v=modelViewMatrix*vec4(p,1.);
        vec2 dir=style<1.5 ? vec2(1.,.17*sin(a)) : normalize(vec2(.28*cos(a),1.));
        v.xy+=dir*position.y*width*length(modelViewMatrix[0].xyz)*size.x*(.86+.2*gain);
        band=vec4(s,position.y,opacity,seed);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */`
      varying vec4 band;
      uniform vec3 glow, edge;
      uniform float gain, style, clock;
      void main(){
        float x=band.x, y=abs(band.y);
        float rim=1.-smoothstep(.05,1.,y);
        float hot=1.-smoothstep(.0,.4,y);
        if(style==0.) {
          float curl=sin(x*13.-clock*8.+band.w)+.42*sin(x*26.-clock*13.+band.w);
          float drift=band.y+.24*curl;
          float flux=.5+.5*sin(19.*x-9.*clock+sin(4.*drift+band.w)*2.);
          float flame=abs(drift)+.14*flux+.22*x;
          rim=(1.-smoothstep(.14,.98,flame))*(1.-.38*x);
          hot=(1.-smoothstep(.02,.57,flame))*(1.35-x);
          hot+=.38*(1.-smoothstep(.0,.14,abs(drift-.34+.12*curl)));
        }
        if(style==1.) {
          rim=.65+.28*sign(band.y);
          hot=.6*hot+.4*smoothstep(.87,1.,sin(7.*x+clock*5.));
        }
        if(style==3.) hot=1.-smoothstep(.0,.42,abs(band.y-.42));
        float fade=smoothstep(.0,.13,x)*(1.-smoothstep(.77,1.,x));
        gl_FragColor=vec4(glow*1.38+edge*hot*1.13,min(1.,rim*fade*band.z*gain));
      }`
  });
  const mesh = new THREE.Mesh(strips, mat);
  mesh.name = 'Aura elemental';
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return { mesh, clock, gain };
}
