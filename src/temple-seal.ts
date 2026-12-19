import * as T from 'three';
import { addCollider, removeColliders } from './physics';
import type { TemplePlace } from './map';
import { sealRadius, templeArms } from './temple-trials';

const seals = new Map<TemplePlace, ReturnType<typeof createSeal>>();

export function createSeal(place: TemplePlace, x: number, z: number) {
  // Luminous knots around the base of a translucent curtain. The top fades
  // out so the master and enemy windups stay visible through both sides.
  const clock = {value:0};
  const mesh = new T.Mesh(new T.CylinderGeometry(sealRadius,sealRadius,3.4,80,1,true),
    new T.ShaderMaterial({
      transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
      uniforms:{clock, hue:{value:new T.Color(templeArms[place.technique].neon)}},
      vertexShader:`
        varying vec2 st;
        void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        varying vec2 st;
        uniform vec3 hue;
        uniform float clock;
        void main(){
          float u=st.x*24.+clock*.27, v=st.y;
          float x=abs(fract(u)-.5);
          float diamond=abs(x+abs(v-.166)*3.1-.245);
          float links=1.-smoothstep(.012,.034,diamond);
          float band=abs(abs(v-.166)-.044);
          float thread=(1.-smoothstep(.002,.009,band))*smoothstep(.19,.27,x);
          float beam=pow(max(0.,cos(6.283*u)),12.)*(.6+.4*sin(12.566*u+clock*2.-v*6.));
          float veil=(.13+.17*beam)*(1.-smoothstep(0.,.95,v));
          float pulse=.81+.19*sin(clock*2.5);
          float a=veil+(.58*links+.43*thread)*pulse+.56*exp(-v*25.);
          gl_FragColor=vec4(hue+vec3(.16)*links,a);
        }`
    }));
  mesh.name='Sello · '+place.master;
  mesh.userData.noShadow=true;
  mesh.raycast=()=>{};
  mesh.visible=false;
  const seal={mesh,clock,x,z,active:false};
  seals.set(place,seal);
  return seal;
}

export const sealed = (place:TemplePlace) => !!seals.get(place)?.active;

export function setSeal(place:TemplePlace, active:boolean) {
  const seal=seals.get(place);
  if (!seal || seal.active===active) return;
  seal.active=active;
  seal.mesh.visible=active;
  if (active) addCollider({x:seal.x,z:seal.z,r:sealRadius},seal);
  else removeColliders(seal);
}
