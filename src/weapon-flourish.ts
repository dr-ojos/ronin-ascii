// The dash. Weapon trails follow the hands in katana-fx.
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { cutElement } from './melee-elements';
import { addVfxProp, NOISE_GLSL } from './vfx-art';
import { sweepProgram } from './class-sweep-fx';
import { state } from './state';

const { sin, cos } = Math;
// Disposing the last copy also evicts its linked GPU program. Keep a few
// idle materials per shader, never sharing uniforms between concurrent cuts.
const rushPool: THREE.ShaderMaterial[] = [];
function recycle(pool: THREE.ShaderMaterial[], mat: THREE.ShaderMaterial) {
  if (pool.length < 8) pool.push(mat);
  else mat.dispose();
}

// L leaves two ribbons in world space, one across the shoulders and a lower
// one skimming the ground. Stamp each section after collision and floor height
// are resolved, so the tail follows the path actually travelled.
function rushMaterial() {
  return rushPool.pop() ?? tagMat(new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    blending:THREE.AdditiveBlending,
    uniforms:{
      hue:{value:new THREE.Color()}, edge:{value:new THREE.Color()},
      elapsed:{value:0}, gain:{value:1}
    },
    vertexShader: /* glsl */`
      attribute vec4 sampleData;
      varying vec4 path;
      void main(){
        path=sampleData;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec4 path;
      uniform vec3 hue, edge;
      uniform float elapsed, gain;
      ${NOISE_GLSL}
      void main(){
        float s=path.x, v=path.y, age=max(0.,elapsed-path.z);
        float flow=s-3.5*elapsed+path.w*7.;
        float cloud=vnoise(vec2(flow*1.45,v*5.2+elapsed));
        float fade=(1.-smoothstep(.03,.43,age+.12*(.5-cloud)))*smoothstep(0.,.4,s);
        if (fade == 0.) discard;
        float smoke=vnoise(vec2(flow*3.2,v*13.));
        float drift=.16*sin(1.65*flow)+.1*(cloud-.5);
        float a=abs(v-drift-.15);
        float b=abs(v+.31-.14*sin(2.26*flow+.9)-.08*smoke);
        float hot=exp(-a*36.)+.73*exp(-b*51.);
        float mist=(1.-v*v)*smoothstep(.23,.82,.6*cloud+.4*smoke);
        float threads=exp(-a*6.)+.63*exp(-b*8.)+.48*exp(-abs(abs(v)-.68-drift)*32.)*smoke;
        vec3 light=hue*(mist+threads)+edge*hot+vec3(.38*hot*hot);
        gl_FragColor=vec4(light,fade*gain*(1.-.32*path.w)*(1.-smoothstep(.81,1.,abs(v))));
      }`
  }),CLS.fx);
}

export function rushTrail(origin: THREE.Vector3, yaw: number, compact: boolean) {
  const sections = 64;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(sections*12),3).setUsage(THREE.DynamicDrawUsage);
  const samples = new THREE.BufferAttribute(new Float32Array(sections*16),4).setUsage(THREE.DynamicDrawUsage);
  const indices: number[] = [];
  for (let i=0; i<sections-1; i++) {
    for (const j of [4*i,4*i+2]) indices.push(j,j+1,j+4, j+4,j+1,j+5);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('sampleData',samples);
  geometry.setDrawRange(0,0);
  const mat = rushMaterial();
  mat.uniforms.hue.value.set(cutElement.glow);
  mat.uniforms.edge.value.set(cutElement.edge);
  mat.uniforms.elapsed.value = 0;
  mat.uniforms.gain.value = (compact ? .72 : 1) * (state.viewMode === '3d' ? 1 : .57);
  const mesh = markCombatFx(new THREE.Mesh(geometry,mat));
  mesh.name='elemental-rush';
  mesh.frustumCulled=false;
  const prop = addVfxProp(mesh,[],.7,p => { mat.uniforms.elapsed.value=p.t; },[geometry]);
  prop.cleanup = () => recycle(rushPool, mat);
  const rightX=cos(yaw), rightZ=-sin(yaw), last=origin.clone();
  let length=0, count=0;
  function stamp(at: THREE.Vector3) {
    if (count>=sections) return;
    const j=count*4;
    for (let k=0; k<4; k++) {
      const low=k>=2, side=k%2 ? 1 : -1;
      const lateral=side*(low ? .55 : .23);
      const height=low ? .14 : .98+side*.53;
      positions.setXYZ(j+k,at.x+rightX*lateral,at.y+height,at.z+rightZ*lateral);
      samples.setXYZW(j+k,length,side,prop.t,low ? 1 : 0);
    }
    count++;
    geometry.setDrawRange(0,(count-1)*12);
    // Several simulation steps can append sections before one draw.
    for (const attribute of [positions, samples]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * 4 * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
  stamp(origin);
  return (at: THREE.Vector3) => {
    const delta=last.distanceTo(at);
    if (delta<.065 || delta>2) return;
    length+=delta;
    last.copy(at);
    stamp(at);
  };
}

export function flourishPrograms() {
  const rush = rushMaterial();
  recycle(rushPool, rush);
  // Geometry is never drawn. Neither shader uses vertex colors or morphs.
  const geo = new THREE.BufferGeometry();
  return [new THREE.Mesh(geo, rush), sweepProgram()];
}
