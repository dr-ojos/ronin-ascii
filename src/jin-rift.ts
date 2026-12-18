// Jin's heavy cut. The rising edge and its shorter shadow cross in front
// of the fighter. Both are cosmetic and follow the weapon's strike clock.
import * as THREE from 'three';
import { bladeSplinters } from './combat-strokes';
import type { Strike } from './combat-moves';
import { addLight, removeLights } from './lights';
import { CLS, markCombatFx, tagMat } from './materials';
import type { ElementInk } from './melee-elements';
import { spray } from './particles';
import { quality } from './quality';
import { state } from './state';
import { surfaceNoise } from './surfaces';
import { addVfxProp, spawnMiniArc } from './vfx-art';

const blade = new THREE.PlaneGeometry(1,1,80,6);
const cyan = 0x38faff;
const pool: THREE.ShaderMaterial[] = [];

function edgeMaterial() {
  return pool.pop() ?? tagMat(new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    uniforms:{
      tile:{value:surfaceNoise()}, age:{value:0}, strength:{value:1},
      shadow:{value:0}, hand:{value:1}, range:{value:0}, span:{value:0}, fall:{value:0},
      ink:{value:new THREE.Color()}, rim:{value:new THREE.Color()}, exposure:{value:1}
    },
    vertexShader: /* glsl */`
      varying vec2 st;
      uniform float age, range, hand, shadow, strength, span, fall;
      void main(){
        st = uv;
        float t = max(0.,age-shadow*.14);
        float u = mix(uv.x,1.-uv.x,fall)*2.-1.;
        float bend = 1.-u*u;
        float fan = .68+.32*smoothstep(0.,.23,t);
        // The two hooked tips trail the belly of the blade in depth.
        float z = range*(.46+.45*(1.-pow(1.-min(t*2.,1.),3.))-(.39-.24*shadow)*u*u-.08*shadow);
        float x = hand*span*strength*fan*(u*(1.-.32*shadow)+.16*bend);
        float y = .11+strength*(1.46+1.68*u+.23*u*u+.78*t-.46*shadow*bend);
        float width = (uv.y-.5)*strength*pow(max(.0,bend),.82)*(1.-.49*shadow);
        vec3 pos = vec3(x-width*hand*.95, y+width*2.26,z+width*1.35);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform sampler2D tile;
      uniform vec3 ink, rim;
      uniform float age, shadow, exposure;
      void main(){
        float t = age-shadow*.14;
        if(t<0.) discard;
        float u = st.x, v = st.y;
        float head = smoothstep(-.04,.23,t);
        float draw = 1.-smoothstep(head,head+.16,u);
        vec2 flow = vec2(u*1.4-t*.58,v*.65+.11*sin(u*8.+shadow));
        vec3 grain = texture2D(tile,flow).rgb;
        float fibres = texture2D(tile,vec2(flow.x*.73,v*3.+grain.r*.18)).g;
        float tear = grain.g*.51+grain.r*.23+fibres*.26;
        float fade = 1.-smoothstep(.31,.82,t+.58*(.5-tear)+.33*(1.-u));
        float d = v-.65-.035*(grain.r-.5);
        float line = exp(-abs(d)*53.);
        float strand = exp(-abs(d+.32+.078*sin(u*6.+t*7.)+.038*grain.g)*72.);
        float fringe = exp(-abs(d-.12+.041*sin(13.*u-7.*t))*83.);
        float bevel = exp(-abs(d)*11.);
        float plume = smoothstep(.46,.76,tear+.37*d);
        float core = smoothstep(-.54,-.14,d+.72*(tear-.5))*(1.-smoothstep(.005,.15,d));
        // Obsidian under the cutting edge, a bright bevel and isolated filaments.
        vec3 col = mix(vec3(.003,.002,.018),vec3(.09,.018,.26),tear*tear);
        col += ink*(1.34*bevel+.68*plume+strand)+rim*(line*1.65+.76*fringe);
        col += vec3(.84)*line*line;
        col += vec3(.09,.72,1.)*pow(fibres,5.)*core;
        float a = max(core,max(.7*strand,.8*fringe))+.55*plume*bevel;
        a *= smoothstep(.0,.055,u)*(1.-smoothstep(.91,1.,u))*draw*fade;
        if(a<.012) discard;
        gl_FragColor = vec4(col,min(1.,a)*exposure);
        #include <colorspace_fragment>
      }`
  }),CLS.fx);
}

export function jinRift(origin: THREE.Vector3, yaw: number, reach: number, strike: Strike, ink: ElementInk,
  dir: -1 | 1, last: boolean, compact: boolean) {
  compact ||= quality === 'baja';
  const span = reach*Math.min(.79,Math.sin(Math.min(Math.PI/2,strike.arc)));
  const forward = new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const across = new THREE.Vector3(forward.z,0,-forward.x);
  const group = new THREE.Group();
  group.name = 'jin-rift-' + ink.id;
  group.position.copy(origin);
  group.rotation.y = yaw;
  const edges = last ? [edgeMaterial(),edgeMaterial()] : [edgeMaterial()];
  const power = last ? 1 : .72;
  for (const [i,mat] of edges.entries()) {
    const u = mat.uniforms;
    u.age.value = 0;
    u.range.value = reach;
    u.span.value = span;
    u.fall.value = strike.quake ? 1 : 0;
    u.strength.value = power;
    u.hand.value = i ? -dir : dir;
    u.shadow.value = i;
    u.ink.value.setHex(i ? 0x0ca6e7 : ink.id === 'hielo' ? 0x328bef : ink.glow);
    u.rim.value.setHex(i ? cyan : ink.edge);
    const mesh = new THREE.Mesh(blade,mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = i;
    group.add(mesh);
  }
  const light = addLight({ x:origin.x, y:origin.y, z:origin.z, color:ink.glow, intensity:0, distance:6, decay:1.55, owner:group });
  const point = new THREE.Vector3(), drift = new THREE.Vector3();
  const samples = (last ? 22 : 12)/(compact ? 2 : 1);
  let emitted = 0, returned = 0;
  addVfxProp(markCombatFx(group),[],last ? .59 : .27,p => {
    const t = p.t/p.life;
    for (const mat of edges) {
      mat.uniforms.age.value = t;
      mat.uniforms.exposure.value = state.viewMode === 'hybrid' ? (last ? .37 : .25) : 1;
    }
    const r = reach*(.46+.45*(1-(1-Math.min(t*2,1))**3));
    light.x = group.position.x+forward.x*r;
    light.z = group.position.z+forward.z*r;
    light.y = group.position.y+1+1.6*t;
    light.intensity = power*18*(1-t)**2;
    // Shed fragments as the edge climbs. The first phase is elemental,
    // the return stroke releases Jin's cyan glyphs.
    for (let i=0; i<edges.length; i++) {
      const age = t-.14*i;
      if (age < 0) continue;
      const head = THREE.MathUtils.smoothstep(age,-.04,.23);
      const hand = i ? -dir : dir;
      const count = i ? Math.ceil(samples*.5) : samples;
      let n = i ? returned : emitted;
      while (n < count*head) {
        const u = ((n++ + .5)/count*2-1)*(strike.quake ? -1 : 1);
        const bend = 1-u*u;
        const side = hand*span*power*(.68+.32*head)*(u*(1-.32*i)+.16*bend);
        const depth = reach*(.46+.45*(1-(1-Math.min(age*2,1))**3)-(.39-.24*i)*u*u-.08*i);
        point.copy(group.position).addScaledVector(forward,depth).addScaledVector(across,side);
        point.y += .11+power*(1.46+1.68*u+.23*u*u+.78*age-.46*i*bend);
        drift.copy(forward).multiplyScalar(1.3).addScaledVector(across,hand*(strike.quake ? -4 : 4));
        drift.y = strike.quake ? -2.4 : 3;
        if (last || n%2) bladeSplinters(point,drift,i ? cyan : ink.glow);
        if (i) {
          spray('jinGlyph',point,cyan,2,1.3,.082,{drift,color2:0x147bff,gravity:4,life:.68,noFloor:true});
          continue;
        }
        if (ink.id === 'fuego') {
          spray('flame',point,ink.glow,2,1.4,.34,{color2:ink.edge,drift,gravity:-1,life:.36});
          spray('ember',point,ink.edge,2,3.2,.12,{drift,flutter:1.7,gravity:3,life:.73});
        } else if (ink.id === 'rayo') {
          if (n%4===1) spawnMiniArc(point.clone(),point.clone().addScaledVector(drift,.32),
            ink.edge,ink.glow,{spread:.18,life:.22,steps:8,radius:.026});
        } else if (ink.id === 'viento') {
          spray('petal',point,ink.glow,2,2.8,.14,{color2:ink.edge,drift,flutter:5,spin:10,life:.72});
        } else {
          const ice = ink.id==='hielo';
          spray(ice ? 'vapor' : 'glow',point,ink.edge,last ? 2 : 1,2.1,ice ? .18 : .15,
            {color2:ink.glow,drift,gravity:ice ? 2 : 16,life:.59});
        }
      }
      if (i) returned = n;
      else emitted = n;
    }
  }).cleanup = () => {
    removeLights(group);
    for (const mat of edges) {
      if (pool.length<5) pool.push(mat);
      else mat.dispose();
    }
  };
}
