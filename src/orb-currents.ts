import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { orbExposure, exposeOrb } from './orb-art';
import { quality } from './quality';
import { NOISE_GLSL } from './vfx-art';
import type { OrbElement } from './elemental-orb';

// The CPU supplies one strip and a stable identity per strand. The GPU bends
// each copy into its own path. No per-frame geometry uploads or particle meshes.
function strips(count: number, steps: number) {
  const plane = new THREE.PlaneGeometry(1, 1, steps, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position',plane.attributes.position);
  geo.setAttribute('uv',plane.attributes.uv);
  geo.setAttribute('lane',new THREE.InstancedBufferAttribute(Float32Array.from({length:count},(_,i)=>i),1));
  geo.instanceCount = count;
  return geo;
}

const currents = strips(24, 52);
const leaves = strips(64, 8);
const mantle = strips(12, 32);
const vertex = /* glsl */`
  attribute float lane;
  uniform float clock;
  varying vec2 st;
  varying float id;
  const float PI=3.14159265;
  // Widen sharply at the mouth. Offset the funnel axis as it climbs.
  vec3 funnel(float y, float r, float a){
    vec2 sway=vec2(sin(y*5.+clock*4.),cos(y*6.+clock*3.))*.18*y;
    vec2 xz=sway+vec2(cos(a),sin(a))*r;
    return vec3(xz.x,y,xz.y);
  }
  float radiusAt(float h){
    return .135+.22*h+.56*h*h+.028*sin(h*15.-clock*7.);
  }
`;

function sheet(geometry: THREE.InstancedBufferGeometry, path: string, paint: string) {
  const material = tagMat(new THREE.ShaderMaterial({
    uniforms:{clock:{value:0}, alpha:{value:1}, glyphPass:orbExposure},
    transparent:true, depthWrite:false, toneMapped:false,
    side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:vertex + /* glsl */`
      void main(){
        st=uv; id=lane;
        float u=uv.x, v=uv.y-.5, seed=fract(lane*.618034+.157);
        float taper=pow(max(0.,sin(PI*u)),.68);
        vec3 p;
        ${path}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:/* glsl */`
      uniform float clock,alpha,glyphPass;
      varying vec2 st;
      varying float id;
      ${NOISE_GLSL}
      void main(){
        float u=st.x, v=st.y;
        float cut=smoothstep(0.,.07,u)*(1.-smoothstep(.8,1.,u));
        ${paint}
        gl_FragColor.a*=alpha;
        ${exposeOrb}
      }`,
  }),CLS.fx);
  const mesh = new THREE.Mesh(geometry,material);
  // The shader expands the unit strip well outside its original bounds.
  mesh.frustumCulled=false;
  return mesh;
}

// An inner column of torn cloud, long climbing scythes and short outrunning
// filaments. Their speeds differ so the silhouette never spins as a rigid prop.
export function cyclone() {
  const wind=sheet(currents, /* glsl */`
    float a=lane*2.4-clock*(7.+seed*3.);
    float h,r;
    if(lane<4.){
      h=u;
      a=lane*PI*.5-clock*7.+u*10.+.35*sin(u*7.+clock*3.);
      h+=v*.145*taper;
      r=radiusAt(h)*(.78+.05*sin(a*3.));
    } else {
      float wide=1.-step(10.,lane);
      float base=fract(lane*.377+.05);
      h=.055+.86*base+(.28*wide+.16)*(u-.48)+.065*sin(clock*4.+lane);
      a+=u*(2.8+2.2*seed+wide);
      float width=(.032+wide*.116)*taper;
      h=clamp(h,.02,1.)+v*width;
      r=radiusAt(h)*(.98+.35*seed)+(.16+.32*seed)*u*u+v*width*.85;
    }
    p=funnel(h,r,a);
  `, /* glsl */`
    float n=vnoise(vec2(u*8.-clock*3.,v*4.+id*17.));
    float thread=vnoise(vec2(u*11.-clock*5.,v*22.+id*8.+n*1.6));
    float edge=1.-smoothstep(.0,.16,abs(v-.79-.13*n));
    float body=smoothstep(.12,.78,n*.56+thread*.44+.23*v);
    vec3 teal=mix(vec3(.001,.021,.043),vec3(.003,.33,.15),body);
    vec3 col=mix(teal,vec3(.15,1.,.78),v*v*.51+thread*.05);
    col+=vec3(.71,1.,.85)*(edge+.25*smoothstep(.76,.89,thread));
    float mask=smoothstep(.02,.32,v+.17*n)*(1.-smoothstep(.88,1.,v));
    float opacity=id<4. ? .48+body*.39 : .48+body*.41;
    if(id>=10.) { col=mix(vec3(.04,1.,.45),vec3(1.,1.,.74),thread*thread); opacity=.97; }
    gl_FragColor=vec4(col,cut*mask*opacity);
  `);
  wind.name='orb-cyclone';
  const flecks=sheet(leaves, /* glsl */`
    float h=fract(seed+clock*(.47+.36*fract(lane*.31)));
    float a=lane*1.71-clock*(7.+3.*seed)+h*3.;
    float r=radiusAt(h)*(1.13+.7*seed)+.13+.1*sin(a*3.);
    vec3 radial=vec3(cos(a),0.,sin(a));
    vec3 along=vec3(-sin(a),.32*cos(clock*7.+lane),cos(a));
    float roll=clock*12.+lane;
    vec3 across=radial*cos(roll)+vec3(0.,sin(roll),0.);
    p=funnel(h,r,a)+(along*(u-.5)+across*v*.41*taper+radial*taper*.17)
      *(.059+.095*seed)*smoothstep(0.,.1,h)*(1.-smoothstep(.78,1.,h));
  `, /* glsl */`
    vec3 leaf=mix(vec3(.028,.37,.12),vec3(.47,.82,.079),fract(id*.31));
    if(mod(id,4.)<1.) leaf=vec3(1.,.39,.04);
    gl_FragColor=vec4(leaf*(.42+.7*step(.5,v))+.045*cut,.98);
  `);
  flecks.name='orb-leaves';
  const group=new THREE.Group();
  group.add(wind,flecks);
  flecks.visible=quality!=='baja';
  const mats=[wind.material,flecks.material];
  return {group,mats,update(t:number,opacity=1) {
    for(const m of mats) { m.uniforms.clock.value=t; m.uniforms.alpha.value=opacity; }
  }};
}

// All three effects wrap the forward axis. Fire streams backwards, water
// crests in rolling sheets, and the forked discharge changes in discrete snaps.
export function corona(el: Exclude<OrbElement,'viento'>) {
  const path = {
    fuego: /* glsl */`
      float a=lane*2.4+u*1.75+clock*4.+.34*sin(u*8.+clock*8.+lane);
      float r=.26+.35*u+.34*taper+.14*sin(u*9.-clock*14.+lane);
      r+=v*(.26+.34*seed)*taper;
      p=vec3(cos(a)*r,sin(a)*r,.6-u*(1.2+seed)+.16*sin(a*3.));
    `,
    agua: /* glsl */`
      float a=lane*2.4+u*3.55+clock*(4.+seed*2.);
      float r=.62+.55*u*u+.08*sin(a*3.+clock*3.);
      r+=v*taper*(lane<3.?.46:.06);
      p=vec3(cos(a)*r,sin(a)*r,.48*sin(a+lane)+.38-.88*u+v*taper*.22);
      if(lane>=6.) {
        // Detached crests sweep around the sphere in short, elliptical arcs.
        float q=lane*2.4+clock*5.+u*.35;
        float d=1.12+seed*.3+v*.16*taper;
        p=vec3(cos(q)*d,sin(q)*d,.58*sin(q*2.)-.3*u);
      }
    `,
    rayo: /* glsl */`
      float tick=floor(clock*12.+seed);
      float a=lane*2.4+tick*.3;
      float jag=fract(sin(lane*37.+tick+floor(u*9.)*17.)*2743.)-.5;
      float r=.15+(.55+.78*seed)*taper+.26*jag+v*.158*taper;
      a+=.72*u+jag*.23;
      p=vec3(cos(a)*r,sin(a)*r,.55-u*1.48+jag*.42+v*.065);
    `
  };
  const paint = {
    fuego: /* glsl */`
      float flame=vnoise(vec2(u*5.-clock*9.,v*4.+id))+.38*vnoise(vec2(u*12.-clock*12.,v*8.));
      float heat=clamp(flame+.6-.74*u-.75*v,0.,1.);
      vec3 col=mix(vec3(.86,.035,.003),vec3(1.4,.43,.009),smoothstep(.08,.67,heat));
      col+=vec3(.25,.56,.36)*smoothstep(.65,1.,heat);
      gl_FragColor=vec4(col,cut*smoothstep(.05,.58,heat));
    `,
    agua: /* glsl */`
      float foam=vnoise(vec2(u*23.-clock*6.,v*4.+id));
      vec3 col=mix(vec3(.006,.093,.59),vec3(.035,.85,1.),v);
      col+=vec3(.95)*smoothstep(.82,1.,v+.21*foam);
      gl_FragColor=vec4(col,cut*(.44+.55*v));
    `,
    rayo: /* glsl */`
      float core=1.-abs(2.*v-1.);
      gl_FragColor=vec4(mix(vec3(.28,.08,1.),vec3(.8,1.35,1.85),core*core),cut*(.45+.55*core));
    `
  };
  return sheet(mantle,path[el],paint[el]);
}
