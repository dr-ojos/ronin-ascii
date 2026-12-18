// The circular sweep and the dash. Weapon trails follow the hands in katana-fx.
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { cutElement } from './melee-elements';
import { addVfxProp, NOISE_GLSL } from './vfx-art';
import { spray } from './particles';
import { state } from './state';
import { quality } from './quality';
import type { WeaponForm, Vec3 } from './types';

const TAU = 2 * Math.PI;
const { sin, cos, pow } = Math;
const arcs = new Map<string, THREE.BufferGeometry>();

// One open arc follows the sweep. A second circular strike travels in reverse.
function sweepArc(form: WeaponForm, echo: boolean) {
  const heavy = form === 'broad' || form === 'cleaver';
  const span = form === 'dual' ? .42 : form === 'rapier' ? .48 : .6;
  const direction = echo ? -1 : 1;
  function point(t: number): Vec3 {
    const angle = direction * TAU * span * (t - 1);
    const r = .83 + .17 * t;
    const lift = form === 'dual' ? .32 * sin(angle * 2) : form === 'odachi' ? .59 * (t - .5) : .08 * sin(angle * 3);
    return [sin(angle) * r, (heavy ? .25 : .69) + lift, cos(angle) * r];
  }

  // The shader projects the tangent into the view plane to keep the arc
  // visible even when the camera looks straight across the sweep.
  const steps = 72;
  const vertices: number[] = [], tangents: number[] = [], details: number[] = [], indices: number[] = [];
  let prev = point(0), current = prev;
  for (let i = 0; i <= steps; i++) {
    const next = i === steps ? current : point((i + 1) / steps);
    const j = 2 * i;
    for (const side of [-1, 1]) {
      vertices.push(...current);
      tangents.push(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
      details.push(i / steps, side, heavy ? .21 : .15);
    }
    if (i < steps) indices.push(j, j+1, j+2, j+2, j+1, j+3);
    prev = current;
    current = next;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('along', new THREE.Float32BufferAttribute(tangents, 3));
  geo.setAttribute('detail', new THREE.Float32BufferAttribute(details, 3));
  geo.setIndex(indices);
  return geo;
}

// Disposing the last copy also evicts its linked GPU program. Keep a few
// idle materials per shader, never sharing uniforms between concurrent cuts.
const sweepPool: THREE.ShaderMaterial[] = [], rushPool: THREE.ShaderMaterial[] = [];
function recycle(pool: THREE.ShaderMaterial[], mat: THREE.ShaderMaterial) {
  if (pool.length < 8) pool.push(mat);
  else mat.dispose();
}

export function sweepFlourish(center: THREE.Vector3, yaw: number, reach: number, form: WeaponForm,
  accent: number, compact: boolean, echo: boolean) {
  const key = form + (echo ? '-echo' : '');
  let geo = arcs.get(key);
  if (!geo) {
    geo = sweepArc(form, echo);
    arcs.set(key, geo);
  }
  const mat = sweepPool.pop() ?? tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      hue: {value:new THREE.Color()}, rim: {value:new THREE.Color()},
      accent: {value:new THREE.Color()}, age: {value:0},
      gain: {value:1}
    },
    vertexShader: /* glsl */`
      attribute vec3 along;
      attribute vec3 detail;
      uniform float age;
      varying vec2 pen;
      void main(){
        vec4 v = modelViewMatrix*vec4(position,1.);
        vec3 a = mat3(modelViewMatrix)*along;
        vec2 tangent = a.xy*v.z-v.xy*a.z;
        vec2 side = vec2(-tangent.y,tangent.x)/max(.00001,length(tangent));
        float taper = sqrt(max(0.,sin(3.14159*detail.x)));
        v.xy += side*detail.y*detail.z*(.09+.91*taper)*(1.-.67*age);
        pen = detail.xy;
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */`
      uniform float age, gain;
      uniform vec3 hue, rim, accent;
      varying vec2 pen;
      void main(){
        float t=pen.x, d=abs(pen.y), line=max(.06,fwidth(pen.y)*.56);
        float glint=exp(-abs(t-age*1.8)*19.);
        float wash=(1.-d)*(1.-d);
        float edge=1.-smoothstep(.0,.28+line,d);
        float core=1.-smoothstep(.0,line+.035,d);
        float fade=(1.-smoothstep(.14,1.,age)) * smoothstep(0.,.15,t)*(1.-smoothstep(.78,1.,t));
        vec3 color=mix(hue,accent,.38)*wash*1.22+rim*edge*.76+vec3(core*(.38+glint));
        gl_FragColor=vec4(color,fade*gain);
      }`
  }),CLS.fx);
  mat.uniforms.hue.value.set(cutElement.glow);
  mat.uniforms.rim.value.set(cutElement.edge);
  mat.uniforms.accent.value.set(accent);
  mat.uniforms.age.value = 0;
  mat.uniforms.gain.value = (state.viewMode === '3d' ? 1 : .58) * (compact ? .66 : 1);
  const mesh = markCombatFx(new THREE.Mesh(geo,mat));
  mesh.name = 'weapon-sweep-' + key;
  const sparse = compact || quality === 'baja';
  mesh.position.copy(center);
  if (!echo) {
    const count = sparse ? 8 : 18;
    const pt = new THREE.Vector3(), drift = new THREE.Vector3();
    for (let i=0; i<count; i++) {
      const a = yaw+i*TAU/count;
      pt.copy(center).addScaledVector(drift.set(sin(a),0,cos(a)),reach*(.61+.1*sin(i*3.4)));
      pt.y += .38+.17*sin(i*2.4);
      drift.set(2.3*sin(a)+3*cos(a),1.8+sin(i),2.3*cos(a)-3*sin(a));
      spray('streak',pt,cutElement.glow,2,1.3,.041,
        {drift,gravity:8,life:.47,color2:cutElement.edge,drag:.966});
    }
  }
  const update = (t: number) => {
    mat.uniforms.age.value = t;
    const size = (.58+.44*(1-pow(1-t,5)))*reach*(echo ? .86 : 1);
    mesh.scale.set(size,.6+.5*(1-pow(1-t,3)),size);
    mesh.rotation.y = yaw + (echo ? -1 : 1) * TAU * (1 - pow(1-t, 2));
    mesh.position.y = center.y+.09+t*.22;
  };
  update(0);
  const prop = addVfxProp(mesh, [], echo ? .28 : .38, p => update(p.t / p.life));
  prop.cleanup = () => recycle(sweepPool, mat);
}

// L leaves two ribbons in world space, one across the shoulders and a lower
// one skimming the ground. Stamp each section after collision and floor height
// are resolved, so the tail follows the path actually travelled.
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
  const mat = rushPool.pop() ?? tagMat(new THREE.ShaderMaterial({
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
        float smoke=vnoise(vec2(flow*3.2,v*13.));
        float fade=(1.-smoothstep(.03,.43,age+.12*(.5-cloud)))*smoothstep(0.,.4,s);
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
    positions.needsUpdate=samples.needsUpdate=true;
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
