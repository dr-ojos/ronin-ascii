import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { state } from './state';
import { addVfxProp } from './vfx-art';

const loader = new THREE.TextureLoader().setPath(import.meta.env.BASE_URL + 'textures/techniques/');
const rays = loader.load('effect_3.png'), star = loader.load('spotlight_8.png');
const plane = new THREE.PlaneGeometry(2, 2);

// One depth-tested billboard. The sharp glint dies first, the rays travel out.
export function techniqueFlash(at: THREE.Vector3, color: number, radius: number) {
  const mat = tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { rays: {value:rays}, star: {value:star}, tint: {value:new THREE.Color(color)},
      age: {value:0}, gain: {value:1} },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        vec4 p = modelViewMatrix * vec4(0.,0.,0.,1.);
        p.xy += point * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 point;
      uniform sampler2D rays, star;
      uniform float age, gain;
      uniform vec3 tint;
      void main() {
        float a = .25+.49*age;
        vec2 uv = mat2(cos(a),sin(a),-sin(a),cos(a))*point;
        float r = texture2D(rays,.5+.5*uv).a;
        float s = texture2D(star,.5+.5*point*vec2(1.,1.7)).a;
        float fade = 1.-age;
        vec3 light = tint*r*fade*5. + mix(tint,vec3(1.),.72)*s*fade*fade*2.;
        gl_FragColor = vec4(light, gain * fade * (1.-smoothstep(.8,1.,length(point))));
      }`
  }), CLS.fx);
  const m = markCombatFx(new THREE.Mesh(plane, mat));
  m.position.copy(at);
  m.renderOrder = 6;
  addVfxProp(m, [mat], .46, p => {
    const t = p.t/p.life;
    m.scale.setScalar(radius*(1-.8*(1-t)**4));
    mat.uniforms.age.value = t;
    mat.uniforms.gain.value = state.viewMode === 'hybrid' ? .36 : 1;
  });
}
