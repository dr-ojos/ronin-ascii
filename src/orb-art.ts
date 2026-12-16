import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { NOISE_GLSL } from './vfx-art';
import { spray } from './particles';
import { state } from './state';
import { quality } from './quality';
import type { OrbElement } from './elemental-orb';

type Palette = { color: number; core: number; rim: number };
// The hybrid pass raises the brightest sample in each cell and adds bloom.
// Preserve dark gaps between strands and the saturated edge of the glyphs.
export const orbExposure = { get value() { return state.viewMode==='hybrid' ? 1 : 0; } };
export const exposeOrb = /* glsl */`
  if (glyphPass > .5) {
    vec3 rgb = clamp(gl_FragColor.rgb,0.,1.);
    gl_FragColor.rgb = rgb * rgb * .19;
  }
`;
const styles = { fuego: 0, rayo: 1, agua: 2, viento: 3 };
function luminous(el: OrbElement, info: Palette, vertexShader: string, fragmentShader: string) {
  return tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: {
      glyphPass: orbExposure, hue: { value: new THREE.Color(info.color) }, edge: { value: new THREE.Color(info.core) },
      ink: { value: new THREE.Color(info.rim) }, style: { value: styles[el] }, time: { value: 0 }, opacity: { value: 1 }
    },
    vertexShader, fragmentShader: `
      uniform float time, style, opacity, glyphPass;
      uniform vec3 hue, edge, ink;
      ${NOISE_GLSL}
      ${fragmentShader}`
  }), CLS.fx);
}

// Wakes wrap the actual direction of flight. The crest is attached to the
// projectile and the far end frays into independent streaks.
const tube = new THREE.CylinderGeometry(1,1,1,44,32,true).rotateX(Math.PI/2).translate(0,0,-.5);
export function comet(el: OrbElement, info: Palette) {
  const mat = luminous(el, info, /* glsl */`
    uniform float time,style;
    varying vec2 st;
    void main(){
      st=uv;
      float a=uv.x*6.283185, back=1.-uv.y;
      vec3 p=position;
      float radius=.64-.31*back;
      if(style==0.) radius+=.15*sin(a*5.+back*7.+time*16.)+.12*sin(a*9.-back*11.-time*20.);
      if(style==1.) radius=.48+.18*sin(a*3.+floor(time*17.)+back*34.);
      if(style==2.) radius+=.22*cos(a*3.+back*7.-time*13.);
      if(style==3.) radius=.64+.58*back+.15*sin(a*4.+back*8.+time*14.);
      p.xy*=radius;
      if(style==2.) p.y-=.68*back*back;
      if(style==0.) p.y+=.37*back*back;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`, /* glsl */`
    varying vec2 st;
    void main(){
      float a=st.x*6.283185, u=st.y;
      float n=pnoise(vec2(st.x*12.,u*5.+time*10.),12.);
      float grain=pnoise(vec2(st.x*31.,u*8.+time*13.),31.);
      float fade=opacity*smoothstep(.0,.38,u)*(1.-smoothstep(.89,1.,u));
      if(style==0.){
        float f=.58*n+.36*grain+.79*u;
        vec3 col=mix(vec3(.7,.002,.001),vec3(1.35,.135,.002),smoothstep(.52,1.12,f));
        col+=vec3(.28,.67,.28)*smoothstep(1.04,1.42,f);
        gl_FragColor=vec4(col,fade*smoothstep(.37,.89,f));
      }else if(style==1.){
        float bend=vnoise(vec2(u*29.,floor(time*17.)))-.5;
        float zig=abs(sin(a*2.+bend*4.+u*4.));
        gl_FragColor=vec4(vec3(.33,.15,1.)+edge*exp(-zig*9.),fade*(.19+exp(-zig*4.)));
      }else{
        bool wind=style==3.;
        float phase=a*3.+u*(wind?8.:5.)+time*11.+.65*n;
        float flow=.5+.5*cos(phase);
        float body=smoothstep(wind?.6:.3,1.,flow+.24*n-.19*grain);
        float crest=exp(-abs(flow-.89+.08*grain)*31.);
        vec3 col=mix(ink,hue,body*.86)+edge*(crest+.25*grain);
        gl_FragColor=vec4(col,fade*(body*.75+crest*.7));
      }
      ${exposeOrb}
    }`);
  // Keep colour in the wake against bright ground. Only electrical arcs
  // should brighten every layer they cross.
  if(el!=='rayo') mat.blendDst=THREE.OneMinusSrcAlphaFactor;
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
      if(style==2.) lift=.26+.14*sin(a*7.+time*5.)+.24*teeth;
      if(style==3.) {
        lift=.09+.15*pow(.5+.5*sin(a*5.+time*12.),3.);
        a+=.6*uv.y;
      }
      vec3 p=position;
      p.xz*=.06+shock*(.76+.035*sin(11.*a)+.18*uv.y);
      if(style==3.) p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*vec2(0.,length(p.xz));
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
      float mask=(1.-smoothstep(.29,1.,time))*(1.-smoothstep(.47,1.,t));
      if(style==3.) mask*=.65*smoothstep(.03,.56,n+.3*sin(st.x*31.4159+time*9.));
      if(style==2.) col=mix(ink*1.7,edge,clamp(veil*.55+sparks+.38*seam,.0,1.));
      if(style==1.) mask*=.24+.76*smoothstep(.49,.76,f);
      gl_FragColor=vec4(col,mask);
      ${exposeOrb}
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
    if (el==='agua') {
      drift.y+=4;
      spray('glow',point,info.color,5,5,.17,{drift,lift:1.4,gravity:23,life:.92,color2:info.core});
      spray('streak',point,0xc3fffd,3,4,.11,{drift,gravity:22,life:.8,noFloor:true});
    }
    if (el==='viento') spray('petal',point,0x87ed59,3,2,.165,
      {drift,gravity:4,flutter:3.5,spin:8,life:1.14,color2:i%3 ? info.color : 0xffcd54});
    if (el==='rayo') spray('streak',point,0x7666ff,3,6,.064,
      {drift,gravity:22,lift:.75,life:.47,color2:info.core});
    if (aerial && i%3===0) spray('smoke',point,info.rim,1,.9,.42,{drift,gravity:-1,life:.65,grow:2.8});
  }
}

// Scratch vectors are copied by the particle pools on spawn.
const point = new THREE.Vector3(), drift = new THREE.Vector3();
export function gatherSpray(center: THREE.Vector3, el: OrbElement, info: Palette, k: number, dt: number) {
  const budget = Math.min(10,dt*(quality==='baja' ? 72 : 180));
  const count = Math.floor(budget+Math.random());
  for(let i=0;i<count;i++){
    const a = k*10+i*2.4, x=Math.sin(a), z=Math.cos(a);
    const r = (.85+Math.random())*(1.6-.8*k), h=(Math.random()-.5)*2.4;
    point.set(center.x+x*r,center.y+h,center.z+z*r);
    drift.subVectors(center,point).multiplyScalar(6);
    if(el==='viento'||el==='agua') { drift.x+=3*z; drift.z-=3*x; }
    spray(el==='viento' && i%2===0 ? 'petal':'streak',point,info.color,1,1,
      el==='viento' && i%2===0 ? .144 : .068,{drift,gravity:0,spin:9,life:.22,noFloor:true,color2:info.core});
  }
}

export function wakeSpray(at: THREE.Vector3, dir: THREE.Vector3, el: OrbElement, info: Palette, t: number) {
  const n=quality==='baja' ? 3 : 6;
  const len=Math.hypot(dir.x,dir.z);
  for(let i=0;i<n;i++){
    const a=t*13+i*2.4, x=Math.cos(a), y=Math.sin(a);
    const r=el==='viento' ? .89 : .59;
    // Local circular cross section, including the tilted airborne shot.
    point.set((x*dir.z-y*dir.x*dir.y)/len,y*len,(-x*dir.x-y*dir.z*dir.y)/len);
    drift.copy(point).multiplyScalar(2.6).addScaledVector(dir,-3.8);
    point.multiplyScalar(r).add(at);
    if(el==='viento') {
      drift.y+=x*5;
      drift.x-=y*dir.z*5;
      drift.z+=y*dir.x*5;
      spray('petal',point,i%3 ? 0x85f86b : 0xffc347,1,1.5,.16,
        {drift,gravity:6,flutter:3.4,life:.76,spin:11,color2:info.color});
      spray('streak',point,info.core,1,2,.05,{drift,life:.29,gravity:1});
    } else if(el==='fuego') {
      spray('ember',point,0xff5008,3,4,.094,{drift,gravity:-6,flutter:2.4,life:.65,color2:0xffce44});
      if(i%2===0) spray('smoke',point,0x492322,1,.8,.36,{drift,gravity:-4,grow:2.1,life:.52});
    } else if(el==='agua') {
      spray('glow',point,info.color,3,3,.14,{drift,color2:info.core,gravity:22,life:.62});
      spray('streak',point,0x4bdcff,1,1,.072,{drift,gravity:18,life:.48});
    } else {
      spray('streak',point,0x8275ff,2,6,.057,{drift,gravity:1,life:.28,color2:info.core});
    }
  }
}
