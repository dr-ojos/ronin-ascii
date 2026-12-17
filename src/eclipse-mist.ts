import * as T from 'three';
import { CLS, tagMat } from './materials';
import { surfaceNoise } from './surfaces';
import { groundY } from './terrain';
import { seeded } from './map';

const seconds = {value:0};
const motes:T.Sprite[]=[];
let halo:T.Texture;
export function glow(group:T.Group,x:number,y:number,z:number,r:number,tint:number,power:number) {
  if (!halo) {
    const c=document.createElement('canvas');
    c.width=c.height=128;
    const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'#fff'); g.addColorStop(.19,'#ffffff9a'); g.addColorStop(.5,'#ffffff34'); g.addColorStop(1,'#ffffff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    halo=new T.CanvasTexture(c);
  }
  const mat=tagMat(new T.SpriteMaterial({map:halo,color:tint,depthWrite:false,transparent:true,
    fog:false,opacity:power,blending:T.AdditiveBlending}),CLS.light);
  const s=new T.Sprite(mat);
  s.position.set(x,y,z);s.scale.set(r,r,1);s.userData.power=power;group.add(s);motes.push(s);
}

export function mist(group:T.Group) {
  const random=seeded(482103);
  // Shallow banks move at two different rates through the lower parts of
  // the ruins. Attenuation keeps the space immediately around the hero clear.
  const mat=tagMat(new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{noiseMap:{value:surfaceNoise()},clock:seconds},
    vertexShader:`
      varying vec2 vUV;
      varying vec3 wp;
      void main(){
        vUV=uv;
        vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
        wp=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D noiseMap;
      uniform float clock;
      varying vec2 vUV;
      varying vec3 wp;
      void main(){
        vec2 p=wp.xz*.043 + wp.y*vec2(.03,.07);
        vec3 n=texture2D(noiseMap,p-vec2(clock*.018,clock*.006)).rgb;
        float w=texture2D(noiseMap,p*2.67+vec2(-clock*.04,n.r*.15)).r;
        float bank=smoothstep(.32,.79,n.r*.6+n.g*.11+w*.33);
        float edge=(1.-smoothstep(.1,.5,length(vUV-.5)))*smoothstep(.14,.47,vUV.y);
        float dist=distance(wp,cameraPosition);
        float fade=smoothstep(12.,25.,dist)*(1.-smoothstep(35.,62.,dist));
        vec3 color=mix(vec3(.29,.46,.51),vec3(.57,.32,.25),smoothstep(-38.,55.,wp.x));
        gl_FragColor=vec4(color,bank*fade*edge*.23);
        #include <colorspace_fragment>
      }`
  }),CLS.light);
  const sheets=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,172);
  const tmp=new T.Object3D();
  for(let i=0;i<sheets.count;i++) {
    const x=i<35?(random()-.5)*23:(random()-.5)*201;
    const z=i<35?-1185-random()*115:-1299-random()*71;
    tmp.position.set(x,groundY(x,z)+.47+random()*.89,z);
    tmp.rotation.set(-1.34+random()*.52,random()*.53-.265,0,'YXZ');
    tmp.scale.set(13+random()*14,5+random()*6,1);tmp.updateMatrix();
    sheets.setMatrixAt(i,tmp.matrix);
  }
  group.add(sheets);
}
export function updateMist(t:number,p:T.Vector3) {
  seconds.value=t;
  for(const s of motes) {
    const d=p.distanceTo(s.position);
    s.visible=d<54;
    if(s.visible) s.material.opacity=s.userData.power*(1-T.MathUtils.smoothstep(d,25,54))*(.93+.07*Math.sin(t*7.3+s.position.z));
  }
}
