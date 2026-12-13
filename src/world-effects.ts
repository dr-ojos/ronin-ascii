// Finish the 3D world before the hybrid renderer adds its pixel-sharp ASCII layers.
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { renderer, scene, camera } from './renderer';
import { state } from './state';
import { quality } from './quality';

const graded = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
const smoothed = graded.clone();
const occlusion = graded.clone();
const output = new OutputPass();
// Keep detail in highlights on pale masonry and metal during bursts of additive light.
output.material.fragmentShader = output.material.fragmentShader.replace('// tone mapping', /* glsl */`
  vec3 film = gl_FragColor.rgb;
  float y = dot(film,vec3(.2126,.7152,.0722));
  vec3 grade = mix(vec3(.68,.78,1.0),vec3(1.02,.95,.86),smoothstep(.04,.98,y));
  vec2 frame = vUv - .5;
  float edge = 1.-.38*smoothstep(.08,.51,dot(frame,frame));
  gl_FragColor.rgb = mix(vec3(y),film,.91) * grade * edge * .86 / (1.+.086*y);
`);
// Keep the subject in focus during selection. Distant scenery recedes into cool haze.
// Reuse the output pass and scene depth, with no extra geometry pass during play.
const portrait = new OutputPass();
const portraitDepth = { value: null as THREE.DepthTexture | null };
const portraitLens = { value: new THREE.Vector4() };
Object.assign(portrait.uniforms, { portraitDepth, portraitLens });
portrait.material.fragmentShader = portrait.material.fragmentShader
  .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse, portraitDepth; uniform vec4 portraitLens;')
  .replace('// tone mapping', /* glsl */`
    float z = texture2D(portraitDepth,vUv).r;
    float depth = portraitLens.z / (1.-z * portraitLens.w);
    float farField = smoothstep(3.7,5.7,depth);
    vec3 rgb = gl_FragColor.rgb;
    if (farField > .01) {
      vec3 bokeh = rgb;
      for (int j = 0; j < 12; j++) {
        float angle = float(j) * 2.39996;
        vec2 off = vec2(cos(angle),sin(angle)) * sqrt(float(j+1)) * portraitLens.xy;
        bokeh += texture2D(tDiffuse, vUv + off * farField).rgb;
      }
      bokeh /= 13.;
      float grey = dot(bokeh,vec3(.2126,.7152,.0722));
      vec3 mist = mix(vec3(grey),bokeh,.48) * vec3(.17,.21,.29);
      rgb = mix(rgb, mist / (1.+mist*3.) + vec3(.004,.007,.013), farField);
    }
    vec2 vignette = (vUv-vec2(.7,.53))*vec2(1.8,1.25);
    gl_FragColor.rgb = rgb * (1.-.62*smoothstep(.16,.95,length(vignette)));
  `);
const smaa = new SMAAPass(1, 1);
// Reconstruct normals from the existing depth buffer. This follows animated foliage,
// alpha-tested leaves and skinned characters without another geometry pass.
const gtao = new GTAOPass(scene, camera, 1, 1);
gtao.output = GTAOPass.OUTPUT.Denoise;
gtao.updateGtaoMaterial({ radius: 0.65, thickness: 0.35, distanceFallOff: 1, samples: 8 });
gtao.updatePdMaterial({ radius: 3, samples: 8 });
gtao.blendMaterial.uniforms.intensity.value = 0.65;

export function finishWorld(source: THREE.WebGLRenderTarget, toScreen = false) {
  const { width, height } = source;
  if (graded.width !== width || graded.height !== height) {
    graded.setSize(width, height);
    smoothed.setSize(width, height);
    smaa.setSize(width, height);
    const aoWidth = Math.ceil(width / 2), aoHeight = Math.ceil(height / 2);
    occlusion.setSize(aoWidth, aoHeight);
    gtao.setSize(aoWidth, aoHeight);
  }
  if (quality === 'alta' && source.depthTexture) {
    // r160 creates its internal target in the constructor before an external depth
    // buffer can be attached. Only the source's depth is sampled during rendering.
    gtao.setGBuffer(source.depthTexture);
    gtao.render(renderer, occlusion, source, 0, false);
    gtao.blendMaterial.uniforms.tDiffuse.value = occlusion.texture;
    gtao.renderPass(renderer, gtao.blendMaterial, source);
  }
  const focus = state.showcase && !state.menu && innerWidth > 820 && !!source.depthTexture && quality !== 'baja';
  const pass = focus ? portrait : output;
  if (focus) {
    portraitDepth.value = source.depthTexture;
    portraitLens.value.set(1.7 / width, 1.7 / height, camera.near, 1 - camera.near / camera.far);
  }
  pass.renderToScreen = toScreen && quality === 'baja';
  pass.render(renderer, graded, source, 0, false);
  if (quality === 'baja') return graded.texture;
  smaa.renderToScreen = toScreen;
  smaa.render(renderer, smoothed, graded, 0, false);
  return smoothed.texture;
}

const view = new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
});
const drawingSize = new THREE.Vector2();

export const worldSceneDepth = view.depthTexture!;

export function renderWorld() {
  renderer.getDrawingBufferSize(drawingSize);
  if (view.width !== drawingSize.x || view.height !== drawingSize.y) view.setSize(drawingSize.x, drawingSize.y);
  renderer.setRenderTarget(view);
  renderer.render(scene, camera);
  finishWorld(view, true);
}
