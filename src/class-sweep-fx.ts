import * as THREE from 'three';
import type { ClassId } from './classes';
import { sweepShape } from './class-sweep-shapes';
import { CLS, markCombatFx, tagMat } from './materials';
import { cutElement } from './melee-elements';
import { addVfxProp } from './vfx-art';
import { addLight, removeLights } from './lights';
import { spray, type ParticleKind } from './particles';
import { quality } from './quality';
import { state } from './state';
import { strikeMaterials } from './strike-materials';

const palette: Record<ClassId, { hue: number; edge: number; life: number; particle: ParticleKind; spin: number }> = {
  ronin:   { hue:0x609aff, edge:0xf2ffff, life:.43, particle:'streak', spin:0 },
  jinwoo:  { hue:0x4931ff, edge:0x00faff, life:.54, particle:'jinGlyph', spin:0 },
  igris:   { hue:0xff1610, edge:0xffad25, life:.68, particle:'flame', spin:.16 },
  sohei:   { hue:0xff930d, edge:0xffef86, life:.62, particle:'ember', spin:.36 },
  xia:     { hue:0x00f984, edge:0x97ffed, life:.57, particle:'streak', spin:.48 },
  lumen:   { hue:0x00cba5, edge:0xaaffea, life:.56, particle:'petal', spin:-2.9 },
  hwarang: { hue:0xff1669, edge:0xff91cd, life:.66, particle:'petal', spin:.89 }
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
      hue:{value:new THREE.Color()}, edge:{value:new THREE.Color()}, element:{value:new THREE.Color()},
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
      uniform vec3 hue,edge,element;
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
          if(kind>3.5) color=element;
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
  compact: boolean, echo: boolean, last: boolean) {
  const { hue, edge, life, particle, spin } = palette[style];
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
  u.hue.value.set(hue);
  u.edge.value.set(edge);
  u.element.value.set(cutElement.glow);
  const direction=echo ? -1 : 1;
  const phase=yaw+(echo ? .42 : 0);
  const light=addLight({owner:mesh,x:at.x,y:at.y+1.53,z:at.z,color:hue,intensity:0,distance:reach*1.46,decay:1.5});
  const update=(t:number)=>{
    u.age.value=t;
    u.gain.value=(state.viewMode==='hybrid' ? .66 : 1)*(compact ? .78 : 1)*(last ? 1 : .72);
    const release=1-(1-t)**5;
    const size=reach*(.73+.27*release)*(last ? 1 : .88);
    mesh.scale.set(direction*size,(.78+.22*release)*(opening ? .56 : 1),size);
    mesh.rotation.y=phase+direction*spin*t;
    if (style==='xia') mesh.position.y=at.y+1.18*(1-release);
    if (style==='lumen') mesh.position.y=at.y+.69*t;
    light.intensity=(last ? 12 : 6)*(1-t)**3;
  };
  update(.018);
  const prop=addVfxProp(mesh,[],last ? life : life*.64,p=>update(p.t/p.life));
  prop.cleanup=()=>{ removeLights(mesh); materials.release(mat); };

  const pt=new THREE.Vector3(), drift=new THREE.Vector3();
  const count=compact || quality==='baja' || !last ? 10 : 22;
  const petals=particle==='petal', fire=particle==='flame';
  for (let i=0;i<count;i++) {
    const a=phase+2*Math.PI*i/count, x=Math.sin(a), z=Math.cos(a);
    const r=reach*(.63+.21*Math.sin(i*3.9));
    pt.set(at.x+x*r,at.y+(fire ? .29 : .84+.54*Math.sin(i*1.8)),at.z+z*r);
    const wind=direction*(petals ? 4 : 1.4);
    drift.set(1.4*x+wind*z,fire ? 4.6 : style==='xia' ? -2.5 : 2.2,1.4*z-wind*x);
    spray(particle,pt,hue,petals || fire ? 3 : 1,1.9,fire ? .33 : petals ? .15 : .058,
      {drift,color2:edge,life:petals ? 1.08 : .59,gravity:petals ? 6 : 4,flutter:petals ? 2 : .4,jitter:.14,noFloor:true});
  }
}
