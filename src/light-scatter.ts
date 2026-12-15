// Scatter only HDR peaks, before tone mapping. Two small buffers shared by the
// world and hybrid views. The ASCII grid and interface stay out of the filter.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { renderer } from './renderer';

const light = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
const temp = light.clone();
const uniforms = {
  source: { value: null as THREE.Texture | null },
  stride: { value: new THREE.Vector2() },
  extract: { value: false }
};
const quad = new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false,
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy,0.,1.); }
  `,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D source;
    uniform vec2 stride;
    uniform bool extract;
    vec3 peak(vec2 offset) {
      vec3 c = texture2D(source,vUv + offset * stride).rgb;
      float hi = max(c.r,max(c.g,c.b));
      return c * (smoothstep(.8,2.4,hi) / (1. + hi * .12));
    }
    void main() {
      vec3 color;
      if (extract) {
        color = .25 * (peak(vec2(-1,-1)) + peak(vec2(1,-1)) + peak(vec2(-1,1)) + peak(vec2(1,1)));
      } else {
        color = texture2D(source,vUv).rgb * .2;
        for (int i=1; i<=4; ++i) {
          vec2 off = stride * (2.*float(i)-.5);
          color += (texture2D(source,vUv+off).rgb + texture2D(source,vUv-off).rgb) * (.2-.04*float(i));
        }
      }
      gl_FragColor = vec4(color,1.);
    }
  `
}));

export function scatterLight(view: THREE.WebGLRenderTarget) {
  const w = Math.ceil(view.width / 4), h = Math.ceil(view.height / 4);
  light.setSize(w,h);
  temp.setSize(w,h);
  uniforms.extract.value = true;
  uniforms.stride.value.set(1/view.width,1/view.height);
  uniforms.source.value = view.texture;
  renderer.setRenderTarget(light);
  quad.render(renderer);
  uniforms.extract.value = false;
  const radius = Math.max(.65, h / 210);
  uniforms.stride.value.set(radius/w,0);
  uniforms.source.value = light.texture;
  renderer.setRenderTarget(temp);
  quad.render(renderer);
  uniforms.stride.value.set(0,radius/h);
  uniforms.source.value = temp.texture;
  renderer.setRenderTarget(light);
  quad.render(renderer);
  return light.texture;
}
