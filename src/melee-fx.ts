import { strikeMaterials } from './strike-materials';
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { cutElement, type ElementInk, type MeleeElement } from './melee-elements';
import { frostCluster, frostMaterial, impactScar } from './impact-art';
import { addVfxProp, NOISE_GLSL, spawnMiniArc } from './vfx-art';
import { spray } from './particles';
import { addLight, removeLights } from './lights';
import { state } from './state';
import type { Enemy } from './types';

// Both hands reuse the actual swept geometry from katana-fx. Age runs from
// the current edge back along the stroke, and st.y runs from guard to tip.
export const styles = { fuego: 0, hielo: 1, rayo: 2, agua: 3, viento: 4 };
export function bladeFilm() {
  return tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, forceSinglePass: true,
    uniforms: {
      etch: { value: 0 }, metal: { value: new THREE.Color() },
      gain: { value: 1 }, hue: { value: new THREE.Color() }, edge: { value: new THREE.Color() },
      age: { value: 0 }, style: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec2 st;
      attribute vec2 aTrailUv;
      attribute vec3 color;
      varying float strength;
      void main(){
        st = aTrailUv;
        strength = color.r;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      varying float strength;
      uniform vec3 hue, edge;
      uniform float gain, etch;
      uniform vec3 metal;
      uniform float age, style;
      ${NOISE_GLSL}
      float line(float d, float w){ return 1.-smoothstep(0.,max(fwidth(d),w),abs(d)); }
      void main(){
        float x=st.x, y=st.y, s=x*12.;
        float n=vnoise(vec2(s-age*4.,y*4.+age*2.));
        float grain=vnoise(vec2(s*2.6-age*7.,y*8.));
        float rim=.74, body=0., bright=0., core=0.;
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
          rim+=.21*shard*shard*(1.-x);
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
        float fade=strength*(1.-smoothstep(.04,1.,x))*smoothstep(.0,.22,y);
        vec3 col=hue*body + edge*bright + vec3(core);
        // Player steel stays continuous at the tip. Keep the moving elemental
        // detail inside the bevel, where it won't break up the silhouette.
        if(etch>0.){
          float d = abs(y-.935);
          float lip = 1.-smoothstep(0.,clamp(fwidth(y),.029,.095),d);
          float thread = line(y-.81-.047*x,.013)*smoothstep(.28,.65,grain);
          float veil = smoothstep(.11,.9,y)*(1.-smoothstep(.91,1.,y));
          float wake = smoothstep(.16,.58,y)*(1.-smoothstep(.68,.9,y));
          vec3 steel = mix(vec3(.39,.69,1.),metal,.24);
          vec3 bevel = mix(steel,edge,.36);
          float head = 1.-smoothstep(0.,.18,x);
          col = col*wake*(.24+.16*head)*etch
              + bevel*veil*(.26+.14*grain)
              + mix(edge,steel,.52)*(.42*thread+.6*exp(-19.*d))
              + vec3(.84,.94,1.)*lip*(1.1+.55*head);
          fade = strength*(1.-smoothstep(.18,1.,x));
        }
        gl_FragColor=vec4(col,fade*gain);
      }`
  }), CLS.fx);
}

export function colorFilm(mat: THREE.ShaderMaterial, element: ElementInk, time: number) {
  const u = mat.uniforms;
  u.style.value = styles[element.id];
  u.hue.value.setHex(element.glow);
  u.edge.value.setHex(element.edge);
  u.age.value = time;
  u.gain.value = state.viewMode === '3d' ? 1.33 : .44;
}

const drift = new THREE.Vector3();
export function bladeFlecks(at: THREE.Vector3, direction: THREE.Vector3, element: ElementInk) {
  const { id, glow, edge } = element;
  drift.copy(direction).normalize().multiplyScalar(1.6);
  if (id === 'fuego') {
    spray('flame',at,glow,2,1.45,.23,{ gravity:-4, life:.32, drift, color2:edge });
    spray('ember',at,glow,3,3.3,.059,{ gravity:2, life:.6, flutter:2, color2:edge });
  } else if (id === 'hielo') {
    spray('vapor',at,edge,1,1,.12,{ gravity:1, life:.43, drift, color2:glow });
    spray('streak',at,glow,2,3.1,.037,{ gravity:9, life:.37, color2:edge });
  } else if (id === 'agua') {
    spray('glow',at,glow,4,3.1,.112,{ gravity:14, life:.55, lift:.65, drift, color2:edge });
  } else if (id === 'viento') {
    spray('petal',at,glow,2,1.72,.115,{ gravity:2, life:.59, flutter:2.5, spin:9, drift, color2:edge });
  } else {
    spray('streak',at,glow,3,4.3,.027,{ gravity:0, life:.19, drift, color2:edge });
  }
}

let crystals: THREE.BufferGeometry | undefined, ice: THREE.ShaderMaterial | undefined;
export function elementalImpact(contact: THREE.Vector3, heavy: boolean, ink: ElementInk = cutElement) {
  const { id, glow, edge } = ink;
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
    spray('smoke',contact,ink.smoke ?? 0x702211,4,1.5,.28,{ grow:2, gravity:-4, life:.44 });
  } else {
    spray('vapor',contact,edge,12,4,.086,{ color2:glow, flutter:2.4, gravity:-2, life:.44 });
  }
}

// One mantle per living enemy. Subsequent hits refresh it in place, including
// when a different element takes over during a combo.
const shell = new THREE.CylinderGeometry(.46,.48,1.68,32,7,true);
const residueMaterials = strikeMaterials(24);
const marks = new WeakMap<Enemy, (element: MeleeElement, duration: number) => void>();
const plungeDuration = 2.1;
function takeResidue(u: THREE.ShaderMaterial['uniforms']) {
  return residueMaterials.take(u, () => tagMat(new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    blending:THREE.AdditiveBlending, uniforms:u,
    vertexShader: /* glsl */`
      varying vec2 st;
      uniform float time,style;
      void main(){
        st=uv;
        vec3 pos=position;
        float theta=uv.x*6.283185;
        float ripple=sin(theta*5.+uv.y*4.-time*4.)+.5*cos(theta*7.-uv.y*7.+time*3.);
        pos.xz *= .80+.24*sin(uv.y*3.14159);
        if(style==0.){
          pos.xz *= 1.+.19*ripple;
          pos.y+=.088*ripple;
        }
        if(style==4.) pos.xz *= 1.14+.17*ripple;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform vec3 hue,edge;
      uniform float time,strength,style;
      ${NOISE_GLSL}
      float stripe(float x,float w){ return 1.-smoothstep(.0,w,abs(x)); }
      void main(){
        float x=st.x*6.283185, y=st.y, t=time;
        if (strength == 0.) discard;
        float a=0., hot=0.;
        vec2 p=vec2(0.);
        if(style<=2.) p=vec2(cos(x),sin(x));
        float n=0.;
        if(style==0. || style==2.) n=vnoise(p*5.+vec2(y*2.,y*3.-t*2.8));
        if(style==0.){
          vec2 flow=vec2(x*2.4+n*1.7,y*3.-t*3.6);
          float flame=.46*n+.64*vnoise(flow)+.18*vnoise(flow*2.8)-.6*y;
          a=smoothstep(.14,.46,flame)*1.26;
          hot=stripe(flame-.43,.11)*.81;
          a*=smoothstep(.02,.28,y);
        } else if(style==1.){
          vec2 crystal=vec2(st.x*15.+y*.8,y*3.);
          float f=abs(fract(crystal.x)-.5)*2.+abs(fract(crystal.y)-.5);
          a=(.26+.48*step(f,.74))*smoothstep(.36,.77,vnoise(p*4.+floor(crystal.y)));
          hot=a*stripe(f-.71,.11);
        } else if(style==2.){
          float phase=floor(t*11.);
          float bolt=.52+.54*(vnoise(p*5.+phase)-.5)+.23*(vnoise(p*19.-phase)-.5);
          a=stripe(y-bolt,.16);
          hot=stripe(y-bolt,.031)+stripe(y-.38-.28*(n-.5),.018);
        } else if(style==3.){
          float crest=.39+.13*sin(x*3.+t*5.)+.078*sin(x*7.-t*4.);
          a=.58*stripe(y-crest,.22)+.48*stripe(y-crest-.15,.056);
          hot=stripe(y-crest,.036);
        } else {
          float helix=fract(2.*y-st.x+t*1.6+.08*sin(2.*x+t*3.));
          a=stripe(helix-.5,.22)*(.42+.39*cos(x+t*8.));
          hot=stripe(helix-.49,.045)*.75;
        }
        float mask=smoothstep(.0,.24,y)*(1.-smoothstep(.67,1.,y));
        gl_FragColor=vec4(hue*a+edge*hot,strength*mask);
      }`
  }), CLS.fx));
}

export function markEnemy(en: Enemy, slam: boolean) {
  const duration = slam ? plungeDuration : .76;
  const refresh = marks.get(en);
  if (refresh) return refresh(cutElement,duration);
  const u = {
    hue:{ value:new THREE.Color() }, edge:{ value:new THREE.Color() },
    time:{ value:0 }, strength:{ value:1 }, style:{ value:0 }
  };
  const mat = takeResidue(u);
  const mesh = markCombatFx(new THREE.Mesh(shell,mat));
  mesh.name = 'elemental-residue';
  const scale = Math.min(2.3,en.scale);
  mesh.scale.setScalar(scale);
  const point = new THREE.Vector3(), away = new THREE.Vector3();
  let element = cutElement, pulse = 0;
  const effect = addVfxProp(mesh,[],duration,(p,dt) => {
    if (!en.g.parent || en.hp <= 0) { mesh.visible=false; p.t=p.life; return; }
    mesh.position.copy(en.g.position);
    mesh.position.y += (element.id === 'fuego' ? 1.12 : .96)*scale;
    u.time.value += dt;
    // Let the point of contact read before the residue blooms on the target.
    const plunge = p.life === plungeDuration;
    const bloom = plunge ? 1 : .48 * THREE.MathUtils.smoothstep(p.t, 0, .1);
    u.strength.value = (state.viewMode==='3d' ? .96 : .47)*bloom*(1-THREE.MathUtils.smoothstep(p.t/p.life,plunge ? .64 : .24,1));
    pulse -= dt;
    if (pulse <= 0 && p.t/p.life < .78) {
      pulse = .14;
      const a = u.time.value*13 + en.seed;
      away.set(Math.sin(a),.17,Math.cos(a));
      point.copy(mesh.position).addScaledVector(away,.38*scale);
      if (element.id==='rayo') {
        spray('streak',point,element.glow,3,2.5,.025,{color2:element.edge,life:.17,gravity:1});
      } else if (element.id==='agua') {
        spray('glow',point,element.edge,3,1.2,.09,{gravity:12,life:.4,color2:element.glow});
      } else bladeFlecks(point,away,element);
    }
  });
  const apply = (e: MeleeElement, life: number) => {
    element=e;
    effect.t=0; effect.life=life; pulse = life === plungeDuration ? 0 : .08;
    u.hue.value.setHex(e.glow);
    u.edge.value.setHex(e.edge);
    u.style.value=styles[e.id];
  };
  marks.set(en,apply);
  effect.cleanup = () => { marks.delete(en); residueMaterials.release(mat); };
  apply(cutElement,duration);
}

export function plungeImpact(at: THREE.Vector3, heading: number, compact: boolean) {
  const element = cutElement;
  const radius = compact ? 3.25 : 4.35;
  const scar = impactScar(at,radius,false,element);
  const light = addLight({ x:at.x, y:at.y+1.2, z:at.z, color:element.glow, distance:radius*1.8,
    decay:1.52, intensity:32, owner:scar });
  addVfxProp(scar,[scar.material],2.75,p => {
    scar.material.uniforms.progress.value = p.t/p.life;
    light.intensity = 32*Math.exp(-5.4*p.t);
  },[scar.geometry]).cleanup = () => removeLights(scar);
  const point = at.clone(), dir = new THREE.Vector3();
  for (let i=0; i<(compact ? 12 : 20); i++) {
    const a=heading+i*2.4;
    dir.set(Math.sin(a),.32+.28*Math.sin(i*3.7),Math.cos(a));
    point.copy(at).addScaledVector(dir,.19+.34*(i%4));
    point.y=at.y+.14;
    bladeFlecks(point,dir,element);
    spray('streak',point,element.glow,2,4.6,.036,{ gravity:14, life:.65, color2:element.edge, drift:dir.multiplyScalar(3.2) });
    if (i<4 && element.id==='rayo') spawnMiniArc(point,point.clone().addScaledVector(dir,.61),element.edge,element.glow,
      { steps:9, spread:.25, radius:.026, life:.24 });
    if (i<5 && element.id==='hielo') elementalImpact(point.clone(),true);
  }
  spray('smoke',at,0x77695d,compact ? 5 : 10,2.1,.61,{gravity:-1,life:.75,grow:1.23,jitter:.55});
}

export function residueProgram() {
  const mat = takeResidue({});
  residueMaterials.release(mat);
  return new THREE.Mesh(shell, mat);
}
