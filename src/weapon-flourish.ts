// Calligraphic accents. Each figure is a single batch of tapered 3D strokes.
// Only J radiates from the player. K and L inherit the actual grip-to-tip frame.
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
type Path = (t: number) => Vec3;
const shapes = new Map<string, THREE.BufferGeometry>();

// The path tangent is projected into the view plane in the shader. Even a
// thrust along the camera axis keeps a fine, readable edge as the camera turns.
class Ink {
  vertices: number[] = [];
  tangents: number[] = [];
  details: number[] = [];
  indices: number[] = [];
  stroke(steps: number, width: number, path: Path, gilded = 0) {
    const start = this.vertices.length / 3;
    let prev = path(0), point = prev;
    for (let i=0; i<=steps; i++) {
      const t = i/steps, next = i === steps ? point : path((i+1)/steps);
      const j = start + 2*i;
      for (const side of [-1,1]) {
        this.vertices.push(...point);
        this.tangents.push(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]);
        this.details.push(t,side,width,gilded);
      }
      if (i<steps) this.indices.push(j,j+1,j+2,j+2,j+1,j+3);
      prev = point; point = next;
    }
  }
  bake() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.vertices,3));
    geo.setAttribute('along',new THREE.Float32BufferAttribute(this.tangents,3));
    geo.setAttribute('detail',new THREE.Float32BufferAttribute(this.details,4));
    geo.setIndex(this.indices);
    return geo;
  }
}

// Disposing the last copy also evicts its linked GPU program. Keep a few
// idle materials per shader, never sharing uniforms between concurrent cuts.
const edgePool: THREE.ShaderMaterial[] = [], rushPool: THREE.ShaderMaterial[] = [];
function recycle(pool: THREE.ShaderMaterial[], mat: THREE.ShaderMaterial) {
  if (pool.length < 8) pool.push(mat);
  else mat.dispose();
}

function figure(key: string, build: (ink: Ink) => void, accent: number, life: number, compact: boolean) {
  let geo = shapes.get(key);
  if (!geo) {
    const ink = new Ink();
    build(ink);
    geo = ink.bake();
    shapes.set(key,geo);
  }
  const mat = edgePool.pop() ?? tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      hue: {value:new THREE.Color()}, rim: {value:new THREE.Color()},
      accent: {value:new THREE.Color()}, age: {value:0},
      gain: {value:1}
    },
    vertexShader: /* glsl */`
      attribute vec3 along;
      attribute vec4 detail;
      uniform float age;
      varying vec3 pen;
      void main(){
        vec4 v = modelViewMatrix*vec4(position,1.);
        vec3 a = mat3(modelViewMatrix)*along;
        vec2 tangent = a.xy*v.z-v.xy*a.z;
        vec2 side = vec2(-tangent.y,tangent.x)/max(.00001,length(tangent));
        float taper = sqrt(max(0.,sin(3.14159*detail.x)));
        v.xy += side*detail.y*detail.z*(.09+.91*taper)*(1.-.67*age);
        pen = detail.xyw;
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */`
      uniform float age, gain;
      uniform vec3 hue, rim, accent;
      varying vec3 pen;
      void main(){
        float t=pen.x, d=abs(pen.y), line=max(.06,fwidth(pen.y)*.56);
        float glint=exp(-abs(t-age*1.8)*19.);
        float wash=(1.-d)*(1.-d);
        float edge=1.-smoothstep(.0,.28+line,d);
        float core=1.-smoothstep(.0,line+.035,d);
        float fade=(1.-smoothstep(.14,1.,age)) * smoothstep(0.,.15,t)*(1.-smoothstep(.78,1.,t));
        vec3 color=mix(hue,accent,.38*pen.z)*wash*1.22+rim*edge*.76+vec3(core*(.38+glint));
        gl_FragColor=vec4(color,fade*gain);
      }`
  }),CLS.fx);
  mat.uniforms.hue.value.set(cutElement.glow);
  mat.uniforms.rim.value.set(cutElement.edge);
  mat.uniforms.accent.value.set(accent);
  mat.uniforms.age.value = 0;
  mat.uniforms.gain.value = (state.viewMode === '3d' ? 1 : .58) * (compact ? .66 : 1);
  const mesh = markCombatFx(new THREE.Mesh(geo,mat));
  mesh.name = 'weapon-' + key;
  // Geometry stays cached per figure. Its material owns this cast's colours and clock.
  const prop = addVfxProp(mesh,[],life, p => { mat.uniforms.age.value = p.t/p.life; });
  prop.cleanup = () => recycle(edgePool, mat);
  return { mesh, prop, mat };
}

function orbit(ink: Ink, form: WeaponForm, sparse: boolean, echo: boolean) {
  const count = {katana:3, dual:2, spear:4, staff:6, broad:5, cleaver:9, odachi:2, rapier:8}[form];
  const polar = (angle: number, r: number, y: number): Vec3 => [sin(angle)*r,y,cos(angle)*r];
  if (echo) {
    for (let i=0; i<count; i++) {
      const a = TAU*i/count;
      ink.stroke(32,.12,t => polar(a+TAU*t/count,.93,.1+sin(t*Math.PI)*.18));
      ink.stroke(8,.09,t => polar(a,.76+t*.38,.06+.42*t),1);
    }
    return;
  }
  for (let i=0; i<count; i++) {
    const a = TAU*i/count, span = TAU/count;
    const heavy = form==='broad' || form==='cleaver';
    ink.stroke(Math.ceil(100/count),heavy ? .19 : .115,t => {
      const angle = a+span*t*1.12;
      const lift = form==='dual' ? .38*sin(angle*2) : form==='odachi' ? .59*(t-.5) : .07*sin(angle*3);
      return polar(angle,.86+.13*t,heavy ? .2 : .65+lift);
    });
    if (form==='staff' || form==='rapier') {
      // A lotus of six rounded petals, or eight sharp fencing points.
      for (const side of [-1,1]) ink.stroke(14,.063,t =>
        polar(a+side*.31*(form==='staff' ? sin(Math.PI*t) : 1-t),.46+t*.59,.17+.25*sin(Math.PI*t)),1);
    } else if (heavy || form==='spear') {
      for (const side of [-1,1]) ink.stroke(8,.11,t =>
        polar(a+.13*side*(1-t),.67+.38*t, .16+t*(form==='cleaver' ? .97 : .55)),1);
    } else {
      ink.stroke(40,.06,t => polar(a+span*t,.63+.31*t,1.04-.63*t+.18*sin(span*t)),1);
    }
  }
  if (!sparse) for (let i=0; i<count*3; i++) {
    const a = TAU*i/(count*3);
    ink.stroke(6,.047,t => polar(a+.135*t,.94+.14*t,.16+.24*t+.14*sin(i*4)),1);
  }
}

export function sweepFlourish(center: THREE.Vector3, yaw: number, reach: number, form: WeaponForm,
  accent: number, compact: boolean, echo: boolean) {
  const sparse = compact || quality === 'baja';
  const {mesh,prop,mat} = figure('orbit-'+form+(echo ? '-echo' : sparse ? '-small' : ''), ink => orbit(ink,form,sparse,echo),
    accent,echo ? .34 : .53, compact);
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
    mesh.rotation.y = yaw + (echo ? -.7-t : t)*1.36;
    mesh.position.y = center.y+.09+t*.22;
  };
  update(0);
  prop.tick = p => update(p.t/p.life);
}

// Ornament around the steel, in blade coordinates (z=1 is the measured tip).
function flourish(ink: Ink, form: WeaponForm, strong: boolean) {
  const piercing = form==='rapier' || form==='spear';
  const heavy = form==='cleaver' || form==='broad';
  const end = piercing ? (strong ? 2 : 1.63) : strong ? 1.29 : 1.13;
  ink.stroke(12,strong ? .24 : .15,t => [0,0,.08+(end-.08)*t]);
  if (piercing) {
    // A barbed spearhead at the end of the thrust.
    for (let i=0; i<4; i++) {
      const a=i*Math.PI*.5;
      ink.stroke(10,.078,t => [cos(a)*.26*(1-t),sin(a)*.26*(1-t),end-.52*(1-t)]);
    }
  }
  if (piercing || form==='staff') {
    const strands = form==='staff' ? 3 : 2;
    for (let i=0; i<strands; i++) ink.stroke(44,form==='rapier' ? .047 : .071,t => {
      const a = TAU*(i/strands+t*(form==='spear' ? .83 : 1.72));
      const r = (.09+sin(Math.PI*t)*(form==='rapier' ? .21 : .36))*(1-t*.61);
      return [r*cos(a),r*sin(a),.24+t*(end-.24)];
    },1);
  } else {
    const feathers = heavy ? 4 : form==='odachi' ? 3 : 2;
    for (let i=0; i<feathers; i++) {
      const start = .24+i*.54/feathers;
      const width = (strong ? .63 : .37)*(heavy ? 1.24 : .85)*(1-i*.12);
      ink.stroke(16,heavy ? .108 : .066,t =>
        [-width*pow(1-t,1.45),.075*sin(t*Math.PI)*(i%2 ? 1 : -1),start+(end-start)*t],1);
    }
  }
  // Four-point tip glint and a staggered fan of splinters.
  const count = strong ? 16 : 8;
  for (let i=0; i<count; i++) {
    const a = TAU*i/count, r = (i%(count/4)===0 ? .73 : .25+.15*cos(i*4))*(strong ? 1.22 : .69);
    ink.stroke(5,i%(count/4)===0 ? .095 : .052,t =>
      [r*t*cos(a),r*t*sin(a),1+t*(heavy ? -.53 : piercing ? -.27 : .22*sin(i))],i%2);
  }
}

export function edgeFlourish(base: THREE.Vector3, tip: THREE.Vector3, previous: THREE.Vector3,
  form: WeaponForm, accent: number, strong: boolean, compact: boolean) {
  const z = tip.clone().sub(base), length = z.length();
  if (length<.04 || !Number.isFinite(length)) return;
  z.normalize();
  const x = tip.clone().sub(previous);
  x.addScaledVector(z,-x.dot(z));
  if (x.lengthSq()<.00001) x.set(0,1,0).cross(z);
  if (x.lengthSq()<.00001) x.set(1,0,0);
  x.normalize();
  const y = new THREE.Vector3().crossVectors(z,x);
  const {mesh,prop,mat} = figure('edge-'+form+Number(strong), ink => flourish(ink,form,strong),
    accent,strong ? .34 : .22,compact);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
  const baseOrigin = base.clone();
  mesh.position.copy(baseOrigin);
  const drift = (form==='spear' || form==='rapier' ? z : x).clone().multiplyScalar(strong ? 4.8 : 3);
  const count = compact || quality === 'baja' ? 4 : strong ? 16 : 9;
  spray('streak',tip,cutElement.glow,count,strong ? 5.6 : 3.7,strong ? .06 : .045,
    {drift,life:strong ? .55 : .39,gravity:6,color2:cutElement.edge,drag:.962});
  spray('glow',tip,cutElement.glow,2,.35,strong ? .55 : .29,
    {life:.17,gravity:0,grow:1.2});
  mesh.scale.z = length;
  prop.tick = p => {
    const t = p.t/p.life;
    mat.uniforms.age.value = t;
    mesh.scale.x = mesh.scale.y = 1+.52*t;
    mesh.position.copy(baseOrigin).addScaledVector(z,t*(form==='rapier' || form==='spear' ? .52 : .09));
  };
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
