import * as THREE from 'three';
import type { ClassId } from './classes';
import { sweepShape } from './class-sweep-shapes';
import { CLS, markCombatFx, tagMat } from './materials';
import type { MeleeElement } from './melee-elements';
import { addVfxProp } from './vfx-art';
import { state } from './state';
import { strikeMaterials } from './strike-materials';

// The class determines the silhouette and motion. Both hands use the
// melee element captured at the start of the attack, even on a miss.
const motion: Record<ClassId, { life: number; spin: number }> = {
  ronin:   { life:.43, spin:0 },
  jinwoo:  { life:.54, spin:0 },
  igris:   { life:.68, spin:.16 },
  sohei:   { life:.62, spin:.36 },
  xia:     { life:.57, spin:.48 },
  lumen:   { life:.56, spin:-2.9 },
  hwarang: { life:.66, spin:.89 }
};
const shapes = new Map<string,THREE.BufferGeometry>();
const materials = strikeMaterials(5);
const loader = new THREE.TextureLoader().setPath(import.meta.env.BASE_URL+'textures/sweeps/');
const star = loader.load('spotlight_5.png'), rays = loader.load('effect_2.png'), swirl = loader.load('effect_4.png');

function material() {
  return materials.take({}, () => tagMat(new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide, forceSinglePass:true,
    uniforms:{
      star:{value:star}, rays:{value:rays}, swirl:{value:swirl},
      hue:{value:new THREE.Color()}, edge:{value:new THREE.Color()},
      age:{value:0}, gain:{value:1}
    },
    vertexShader: /* glsl */`
      attribute vec3 along, detail, ink;
      uniform float age;
      varying vec2 pen;
      varying vec3 stroke;
      void main(){
        vec4 v = modelViewMatrix*vec4(position,1.);
        float t=clamp((age-ink.y)/(1.-ink.y),0.,1.);
        pen=detail.xy;
        stroke=vec3(ink.x,t,ink.z);
        if(ink.x>.5 && ink.x<3.5){
          vec2 uv=vec2(2.*detail.x-1.,detail.y);
          float a=t*(ink.x>2.5 ? -3.6 : .57);
          v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*uv*detail.z*(.62+.68*t);
        }else{
          vec3 a=mat3(modelViewMatrix)*along;
          vec2 tangent=a.xy*v.z-v.xy*a.z;
          vec2 side=vec2(-tangent.y,tangent.x)/max(.00001,length(tangent));
          float taper=sqrt(max(0.,sin(3.14159*detail.x)));
          // Cubic size-over-life from TrailDemo (1, .95, .75, 0).
          float k=1.-t;
          float width=k*k*k+2.85*k*k*t+2.25*k*t*t;
          v.xy+=side*detail.y*detail.z*(.08+.92*taper)*width;
        }
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 pen;
      varying vec3 stroke;
      uniform float gain;
      uniform vec3 hue,edge;
      uniform sampler2D star, rays, swirl;
      void main(){
        float kind=stroke.x,t=stroke.y,u=pen.x,d=abs(pen.y);
        float fade=smoothstep(0.,.045,t)*(1.-smoothstep(.29,.96,t));
        vec3 light;
        if(kind>.5 && kind<3.5){
          vec2 uv=vec2(u,.5+.5*pen.y);
          float a=kind<1.5 ? texture2D(star,uv).a : kind<2.5 ? texture2D(rays,uv).a : texture2D(swirl,uv).a;
          light=mix(hue,edge,kind<1.5 ? .76 : .18)*a*(kind<1.5 ? 2.8 : 1.65);
          fade*=1.-smoothstep(.17,.67,t);
        }else{
          float head=kind>3.5 ? 1.68*t : .22+3.85*t;
          float tail=kind>3.5 ? head-.19 : (t-.46)*2.;
          fade*=smoothstep(tail-.12,tail+.05,u)*(1.-smoothstep(head-.09,head+.03,u));
          float wash=(1.-d)*(1.-d);
          float core=1.-smoothstep(.0,.085+min(.46,fwidth(pen.y)*.51),d);
          float line=exp(-4.2*d);
          vec3 color=mix(hue,edge,stroke.z);
          if(kind>3.5) color=hue;
          float fire=.81+.19*sin(u*53.-t*19.+sin(28.*u+9.*t));
          light=1.67*color*wash*fire+edge*.65*line+vec3(.33+exp(-abs(u-head)*14.))*core;
        }
        gl_FragColor=vec4(light,fade*gain);
      }`
  }),CLS.fx));
}

export function sweepProgram() {
  const mat = material();
  materials.release(mat);
  return new THREE.Mesh(new THREE.BufferGeometry(),mat);
}

export function classSweepFx(style: ClassId, at: THREE.Vector3, yaw: number, reach: number,
  ink: MeleeElement, compact: boolean, echo: boolean, last: boolean) {
  const { life, spin } = motion[style];
  const opening=!last && (style==='lumen' || style==='sohei');
  const key=style+(opening ? '-opening' : '');
  let shape=shapes.get(key);
  if (!shape) {
    shape=sweepShape(style,opening);
    shapes.set(key,shape);
  }
  const mat=material(), u=mat.uniforms;
  const mesh=markCombatFx(new THREE.Mesh(shape,mat));
  mesh.name='class-sweep-'+style;
  mesh.position.copy(at);
  u.hue.value.set(ink.glow);
  u.edge.value.set(ink.edge);
  const direction=echo ? -1 : 1;
  const phase=yaw+(echo ? .42 : 0);
  const update=(t:number)=>{
    u.age.value=t;
    u.gain.value=(state.viewMode==='hybrid' ? .66 : 1)*(compact ? .78 : 1)*(last ? 1 : .72);
    const release=1-(1-t)**5;
    const size=reach*(.73+.27*release)*(last ? 1 : .88);
    mesh.scale.set(direction*size,(.78+.22*release)*(opening ? .56 : 1),size);
    mesh.rotation.y=phase+direction*spin*t;
    if (style==='xia') mesh.position.y=at.y+1.18*(1-release);
    if (style==='lumen') mesh.position.y=at.y+.69*t;
  };
  update(.018);
  const prop=addVfxProp(mesh,[],last ? life : life*.64,p=>update(p.t/p.life));
  prop.cleanup=()=>materials.release(mat);
}
