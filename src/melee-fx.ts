import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { cutElement } from './melee-elements';
import { frostCluster, frostMaterial } from './impact-art';
import { addVfxProp, NOISE_GLSL, spawnMiniArc } from './vfx-art';
import { spray } from './particles';
import { addLight, removeLights } from './lights';
import { state } from './state';
import { quality } from './quality';

// The same strip bends from a narrow thrust into a complete sweep. Its cross
// section rises on the outer edge so a low camera still sees the moving crest.
const strip = new THREE.PlaneGeometry(1, 1, 96, 4);
const styles = { fuego: 0, hielo: 1, rayo: 2, agua: 3, viento: 4 };
function makeRibbon() {
  const material = tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, forceSinglePass: true,
    uniforms: {
      gain: { value: 1 }, hue: { value: new THREE.Color() }, edge: { value: new THREE.Color() },
      shape: { value: new THREE.Vector4() }, age: { value: 0 }, style: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec2 st;
      uniform vec4 shape;
      uniform float age, style;
      void main(){
        st = uv;
        float a = (2.*uv.x-1.)*shape.x;
        float flare = sin(3.14159*uv.x);
        float offset = (uv.y-.66)*(.19+.32*flare);
        float r = shape.y*(.8+offset+.25*(1.-exp(-4.*age)));
        float h = sin(a)*shape.z + offset*.94;
        if (style == 3.) h += .17*sin(5.*a-7.*age)*uv.y;
        if (style == 4.) h += .28*cos(2.*a+4.*age)*(1.-uv.y);
        vec3 p = vec3(sin(a)*r*shape.w, h, cos(a)*r);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform vec3 hue, edge;
      uniform float gain;
      uniform float age, style;
      uniform vec4 shape;
      ${NOISE_GLSL}
      float line(float d, float w){ return 1.-smoothstep(0.,max(fwidth(d),w),abs(d)); }
      void main(){
        float x=st.x, y=st.y, s=x*(8.+shape.x*9.);
        float n=vnoise(vec2(s-age*4.,y*4.+age*2.));
        float grain=vnoise(vec2(s*2.6-age*7.,y*8.));
        float rim=.67, body=0., bright=0., core=0.;
        if(style==0.){
          // The hot lip tears into turbulent tongues on the inside of the cut.
          float f=.62*n+.38*grain;
          rim+=.14*(f-.5);
          float heat=smoothstep(.27,.79,f+.88*(y-.55));
          body=heat*(1.-smoothstep(rim,rim+.19,y))*2.6;
          bright=line(y-rim,.068+.12*f)*(.52+f);
          core=line(y-rim,.042);
        } else if(style==1.){
          float tooth=fract(s*1.23+.3*y);
          float shard=abs(2.*tooth-1.);
          rim+=.26*shard*shard*(1.-age);
          float facet=step(.5,tooth)*.58+.24;
          body=facet*smoothstep(.09,.62,y+.22*shard)*step(y,rim);
          bright=line(y-rim,.052)+line(shard,.08)*body;
          core=line(y-.55,.026);
        } else if(style==2.){
          float seed=floor(age*8.);
          rim+=(vnoise(vec2(s*1.6,seed))-.5)*.38 + (vnoise(vec2(s*5.,seed))-.5)*.15;
          body=line(y-rim,.34)*1.55;
          bright=line(y-rim,.106);
          core=line(y-rim,.038)*2.3+line(y-.36-.4*(n-.5),.028)*grain;
        } else if(style==3.){
          float flow=sin(s*1.7-7.*age+.91*n);
          rim+=.107*flow+.085*(grain-.5);
          body=smoothstep(.03,.45,y)*step(y,rim)*(1.15+.83*grain);
          bright=line(y-rim,.11)+line(y-.4+.064*flow,.046)*.64;
          core=line(y-rim,.037)+line(y-rim+.1,.19)*smoothstep(.52,.8,grain);
        } else {
          float bend=sin(s*.41-4.*age);
          rim+=.09*bend;
          body=line(y-rim,.22)*.75;
          bright=line(y-rim,.046)+line(y-.4+.12*bend,.034)+line(y-.2+.08*bend,.022);
          core=line(y-rim,.018)+line(y-.84-.10*bend,.018)*n;
        }
        float front=smoothstep(-.08,.13,.54+age*2.7-x);
        float fade=front*smoothstep(0.,.14,min(x,1.-x))*(1.-smoothstep(.16,1.,age+.24*(1.-x)));
        vec3 col=hue*body + edge*bright + vec3(core);
        gl_FragColor=vec4(col,fade*gain);
      }`
  }), CLS.fx);
  const mesh = markCombatFx(new THREE.Mesh(strip, material));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

const idle: ReturnType<typeof makeRibbon>[] = [];
const origin = new THREE.Vector3(), tangent = new THREE.Vector3();
export function elementalCut(pos: THREE.Vector3, heading: number, arc: number, reach: number, tilt: number, heavy: boolean, compact: boolean) {
  const { id, glow, edge } = cutElement;
  const mesh = idle.pop() ?? makeRibbon();
  const u = mesh.material.uniforms;
  const sign = tilt > 0 ? -1 : 1;
  const radius = reach * (compact ? .78 : .94);
  u.shape.value.set(arc, radius, tilt*sign, sign);
  u.hue.value.setHex(glow);
  u.edge.value.setHex(edge);
  u.style.value = styles[id];
  u.age.value = 0;
  // The ASCII pass already blooms the luminous cells.
  u.gain.value = state.viewMode === '3d' ? 1 : .44;
  mesh.rotation.y = heading;
  mesh.position.copy(pos);
  mesh.position.y += 1.03;
  const offset = arc >= Math.PI ? 0 : radius*.62;
  const light = addLight({ x:pos.x+Math.sin(heading)*offset, y:pos.y+1.22, z:pos.z+Math.cos(heading)*offset,
    color:glow, intensity:0, distance:radius*1.75, decay:1.5, owner:mesh });
  addVfxProp(mesh, [], (heavy ? .42 : .32)*(compact ? .76 : 1), p => {
    u.age.value = p.t / p.life;
    light.intensity = (heavy ? 19 : 12)*(1-u.age.value)**2;
  }).cleanup = () => {
    removeLights(mesh);
    if (idle.length < 4) idle.push(mesh);
    else mesh.material.dispose();
  };

  const count = Math.ceil((4+arc*3.2)*(compact || quality==='baja' ? .64 : 1));
  for (let i=0; i<count; ++i) {
    const a = ((i+.5)/count*2-1)*arc*sign, yaw = heading+a;
    const x = Math.sin(yaw), z = Math.cos(yaw);
    origin.set(x*radius*.89, Math.sin(a)*tilt, z*radius*.89).add(mesh.position);
    tangent.set(z*sign*2+x, .62, -x*sign*2+z);
    if (id === 'fuego') {
      spray('flame', origin, glow, 2, 1.4, .28, { gravity:-5, life:.39, drift:tangent, color2:edge });
      spray('ember', origin, glow, 3, 3.9, .065, { gravity:-2, life:.65, flutter:2, color2:edge });
    } else if (id === 'viento') {
      spray('petal', origin, glow, 2, 2.1, .13, { gravity:2, life:.72, flutter:3, spin:9, drift:tangent.multiplyScalar(2), color2:edge });
    } else if (id === 'agua') {
      spray('glow', origin, glow, 4, 4.1, .139, { gravity:14, life:.58, lift:1.25, drift:tangent, color2:edge });
    } else if (id === 'hielo') {
      spray('vapor', origin, edge, 2, 1.2, .125, { gravity:1, life:.59, drift:tangent, color2:glow });
      spray('streak', origin, glow, 2, 3.6, .042, { gravity:9, life:.47, color2:edge });
    } else if (i%3===1) {
      spawnMiniArc(origin, origin.clone().addScaledVector(tangent,.56), edge, glow,
        { steps:7, spread:.19, radius:.018, life:.19, fork:heavy });
    }
  }
}

let crystals: THREE.BufferGeometry | undefined, ice: THREE.ShaderMaterial | undefined;
export function elementalImpact(contact: THREE.Vector3, heavy: boolean) {
  const { id, glow, edge } = cutElement;
  if (id === 'hielo') {
    const shard = markCombatFx(new THREE.Mesh(crystals ??= frostCluster(), ice ??= frostMaterial(false)));
    shard.position.copy(contact);
    shard.rotation.y = contact.x + contact.z;
    addVfxProp(shard, [], .46, p => {
      const t = p.t/p.life, s = (heavy ? .44 : .32)*Math.min(1,.35+t*5, (1-t)*2);
      shard.scale.set(s,s*1.85,s);
      shard.position.y = contact.y + t*.48;
    });
  } else if (id === 'rayo') {
    spawnMiniArc(contact, contact.clone().add(new THREE.Vector3(.24,heavy ? 2 : 1.3,-.28)), edge, glow,
      { fork:true, steps:10, spread:.32, radius:.034, life:.27 });
  } else if (id === 'agua') {
    spray('streak',contact,edge,18,4,.033,{ color2:glow, lift:1.15, gravity:17, life:.58 });
  } else if (id === 'fuego') {
    spray('ember',contact,glow,22,5,.055,{ color2:edge, lift:.82, gravity:-2, life:.65 });
    spray('smoke',contact,0x702211,4,1.5,.28,{ grow:2, gravity:-4, life:.44 });
  } else {
    spray('vapor',contact,edge,12,4,.086,{ color2:glow, flutter:2.4, gravity:-2, life:.44 });
  }
}
