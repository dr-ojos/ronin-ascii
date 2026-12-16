import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { NOISE_GLSL } from './vfx-art';
import { spray } from './particles';
import { quality } from './quality';
import type { OrbElement } from './elemental-orb';

type Palette = { color: number; core: number; rim: number };
const styles = { fuego: 0, rayo: 1, agua: 2, viento: 3 };
function luminous(el: OrbElement, info: Palette, vertexShader: string, fragmentShader: string) {
  return tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: {
      hue: { value: new THREE.Color(info.color) }, edge: { value: new THREE.Color(info.core) },
      ink: { value: new THREE.Color(info.rim) }, style: { value: styles[el] }, time: { value: 0 }
    },
    vertexShader, fragmentShader: `
      uniform float time, style;
      uniform vec3 hue, edge, ink;
      ${NOISE_GLSL}
      ${fragmentShader}`
  }), CLS.fx);
}

// A closed tube, tapered toward the launch point. The same local +Z axis
// follows a horizontal cast or a steep descent from the top of the jump.
const tube = new THREE.CylinderGeometry(.62,.035,1,36,14,true).rotateX(Math.PI/2).translate(0,0,-.5);
export function comet(el: OrbElement, info: Palette) {
  const mat = luminous(el, info, /* glsl */`
    varying vec2 st;
    void main(){
      st=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`, /* glsl */`
    varying vec2 st;
    void main(){
      float a=st.x*6.283185, u=st.y;
      float n=pnoise(vec2(st.x*12.,u*6.+time*9.),12.);
      float grain=pnoise(vec2(st.x*24.,u*9.+time*14.),24.);
      float bands=0., veil=0., hot=0.;
      if(style==0.){
        float fire=.65*n+.35*grain+.55*u;
        veil=smoothstep(.35,.9,fire);
        bands=smoothstep(.81,1.26,fire);
        hot=bands*bands;
      } else if(style==1.){
        float bend=vnoise(vec2(u*20.,floor(time*18.)))-.5;
        float zig=abs(sin(a*2.+bend*3.+u*4.));
        veil=exp(-zig*3.);
        bands=1.-smoothstep(.04,.32,zig);
        hot=exp(-zig*13.);
      } else {
        float phase=a*3.+u*(style==2.?7.:13.)+time*8.;
        float flow=abs(sin(phase+.48*n));
        bands=1.-smoothstep(.03,.36,flow);
        hot=bands*n;
        veil=style==2. ? .24+.61*grain : .12+.22*n;
      }
      vec3 color=ink*veil+hue*(.45*veil+bands)+edge*hot;
      gl_FragColor=vec4(color,smoothstep(.01,.81,u)*.84);
    }`);
  const mesh = new THREE.Mesh(tube,mat);
  mesh.name='orb-comet';
  mesh.visible=false;
  return mesh;
}

// The expanding front is one deforming mesh. An irregular ridge throws
// narrow jets upward, with a fading luminous seam along the ground.
const crown = new THREE.CylinderGeometry(1,1,1,144,10,true);
export function blastFront(el: OrbElement, info: Palette) {
  const mat = luminous(el,info, /* glsl */`
    uniform float time, style;
    varying vec2 st;
    void main(){
      st=uv;
      float a=uv.x*6.283185;
      float shock=1.-pow(1.-min(1.,time*1.4),3.);
      float teeth=pow(.5+.5*sin(a*19.+sin(a*7.)*3.),4.);
      float lift=.12+.32*teeth+.08*sin(5.*a+time*9.);
      if(style==2.) lift=.22+.15*sin(a*7.+time*5.)+.07*teeth;
      if(style==3.) lift=.18+.15*sin(a*4.+time*12.)+.06*teeth;
      vec3 p=position;
      p.xz*=.06+shock*(.76+.035*sin(11.*a)+.18*uv.y);
      p.y=.012+uv.y*lift*sin(3.14159*pow(time,.59));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`, /* glsl */`
    varying vec2 st;
    void main(){
      float t=st.y;
      float n=pnoise(vec2(st.x*42.,t*5.-time*9.),42.);
      float f=pnoise(vec2(st.x*91.,t*2.-time*7.),91.);
      float seam=exp(-t*11.)+exp(-abs(t-.15-.14*n)*24.);
      float veil=smoothstep(.06,.81,n+.35*f-.6*t);
      float sparks=smoothstep(.63,.89,f)*veil;
      vec3 col=ink*veil*1.6+hue*(veil+seam)+edge*(sparks+seam*.62);
      gl_FragColor=vec4(col,(1.-smoothstep(.29,1.,time))*(1.-smoothstep(.47,1.,t)));
    }`);
  const mesh = new THREE.Mesh(crown,mat);
  mesh.name='orb-blast-front';
  return mesh;
}

// Tangential spray for wind, ballistic droplets for water, hot ejecta for
// fire and short, sharp fragments for lightning. All use the particle pools.
export function blastSpray(at: THREE.Vector3, el: OrbElement, info: Palette, aerial: boolean) {
  const n = (quality==='baja' ? 6 : 12)*(aerial ? 2 : 1);
  const point=at.clone(), drift=new THREE.Vector3();
  for (let i=0; i<n; i++) {
    const angle=2*Math.PI*i/n, x=Math.sin(angle), z=Math.cos(angle);
    const speed=(aerial ? 12 : 7)*(1+.23*Math.sin(5*i));
    const curl=el==='viento' ? 7 : 0;
    point.set(at.x+x*.45,at.y+.24,at.z+z*.45);
    drift.set(x*speed+z*curl,2+4*Math.random(),z*speed-x*curl);
    spray('streak',point,info.color,3,2.3,.046,
      {color2:info.core,drift,gravity:12,drag:.97,life:.62,noFloor:true});
    drift.multiplyScalar(.72);
    if (el==='fuego') spray('ember',point,info.rim,3,3,.077,{drift,gravity:-1,life:1.1,color2:info.color});
    if (el==='agua') spray('glow',point,info.color,4,3,.12,{drift,lift:1.4,gravity:19,life:.84,color2:info.core});
    if (el==='viento') spray('petal',point,info.color,2,2,.125,{drift,gravity:4,flutter:3.5,spin:8,life:1.14});
    if (aerial && i%3===0) spray('smoke',point,info.rim,1,.9,.42,{drift,gravity:-1,life:.65,grow:2.8});
  }
}
