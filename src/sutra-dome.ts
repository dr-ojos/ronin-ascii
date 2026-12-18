import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { preserveInk } from './technique-finish';
import { mandalaTex } from './vfx-art';

// One translucent shell. The six gilded arches move with the paper seals.
// Leave the centre clear, especially in the elevated gameplay camera.
export function sutraDome(count: number, radius: number) {
  const root = new THREE.Group();
  root.name = 'sutra-dome';
  const u = {
    clock: {value:0}, protection: {value:1}, fade: {value:0}, pulse: {value:0},
    count: {value:count}, hit: {value:new THREE.Vector3()}, ripple: {value:2}
  };
  const mat = preserveInk(tagMat(new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false, blending:THREE.AdditiveBlending,
    uniforms:u,
    vertexShader: /* glsl */`
      varying vec3 local, eye, n;
      void main(){
        local = position;
        vec4 mv = modelViewMatrix * vec4(position,1.);
        eye = -mv.xyz;
        n = normalMatrix*normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 local, eye, n;
      uniform float clock, protection, fade, pulse, count, ripple;
      uniform vec3 hit;
      float line(float d, float width){
        float aa = max(.001,fwidth(d)*.76);
        return 1.-smoothstep(width,width+aa,abs(d));
      }
      void main(){
        vec3 p = normalize(local);
        float a = atan(p.x,p.z);
        float h = p.y;
        float rim = pow(1.-clamp(dot(normalize(n),normalize(eye)),0.,1.),2.);
        float petal = pow(.5+.5*cos(a*count),.55);
        float arch = h - (.22+.65*petal);
        float gold = line(arch,.008)+.45*line(arch+.055,.004);
        float knot = abs(sin(a*count*.5))*.48+abs(h-.19);
        gold += .65*line(knot-.28,.009)+.4*line(h+.28,.009);
        float crown = line(h-.885-.044*cos(a*count*2.),.006);
        float lower = line(h+.12-.15*cos(a*count),.009);
        float shine = pow(.5+.5*cos(a*count-h*11.+clock*4.),6.);
        float wave = length(p-hit)-ripple*2.4;
        float shock = (line(wave,.023)+.47*exp(-12.*abs(wave)))*(1.-smoothstep(.5,1.,ripple));
        float trim = (gold+lower+crown)*(.26+.54*shine+.28*pulse);
        float light = .035 + .84*rim + trim + 1.1*shock + pulse*(.16+.42*rim);
        vec3 copper = vec3(1.,.27,.025);
        vec3 sun = vec3(1.,.84,.32);
        vec3 color = mix(copper,sun,clamp(trim+rim+shock,0.,1.));
        float alpha = light*fade*(.55+.45*protection)*smoothstep(-.64,-.38,h);
        gl_FragColor = vec4(color+vec3(.48,.52,.44)*(shock+rim), min(.96,alpha));
      }`
  }),CLS.fx),.045);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1,72,44),mat);
  shell.position.y = .94;
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(1,1),preserveInk(tagMat(new THREE.MeshBasicMaterial({
    map:mandalaTex,color:0xffc14f,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false
  }),CLS.fx),.06));
  seal.rotation.x = -Math.PI/2;
  seal.position.y = .08;
  root.add(shell,seal);
  markCombatFx(root);
  let hitTime = -10;
  return {
    root,
    block(at: THREE.Vector3, time: number) {
      hitTime = time;
      u.hit.value.copy(at).sub(shell.position).normalize();
      u.hit.value.applyQuaternion(shell.quaternion.clone().invert());
    },
    reset() { hitTime = -10; },
    update(t: number, yaw: number, remaining: number, fade: number) {
      const open = 1 - (1-Math.min(1,t/.44))**3;
      const age = t-hitTime;
      const pulse = Math.max(0,1-age/.48)**2 + Math.max(0,1-t/.82);
      u.clock.value=t;
      u.fade.value=fade*open;
      u.protection.value=remaining/count;
      u.pulse.value=pulse;
      u.ripple.value=age/.5;
      const scale = radius * open * (1+.055*pulse+.016*Math.sin(t*3));
      shell.scale.set(scale,scale*.89,scale);
      shell.rotation.y=yaw;
      seal.rotation.z=-t*.47;
      seal.scale.setScalar(radius*2.54*open);
      seal.material.opacity=fade*open*(.58+.26*pulse);
    }
  };
}
