// Finish the 3D world before the hybrid renderer adds its pixel-sharp ASCII layers.
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { renderer, scene, camera } from './renderer';
import { dungeonElev, player, state } from './state';
import { scatterLight } from './light-scatter';
import { surfaceNoise } from './surfaces';
import { COMBAT_FX_LAYER } from './materials';
import { quality } from './quality';

const graded = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
const smoothed = graded.clone();
const output = new OutputPass();
const atmosphere = {
  glow: { value: null as THREE.Texture | null },
  depthMap: { value: null as THREE.DepthTexture | null },
  mistTile: { value: null as THREE.Texture | null },
  toWorld: { value: new THREE.Matrix4() },
  haze: { value: new THREE.Color() },
  weather: { value: new THREE.Vector4() }
};
Object.assign(output.uniforms, atmosphere);
// Keep detail in highlights on pale masonry and metal during bursts of additive light.
output.material.fragmentShader = output.material.fragmentShader
  .replace('uniform sampler2D tDiffuse;', `
    uniform sampler2D tDiffuse, glow, depthMap, mistTile;
    uniform mat4 toWorld;
    uniform vec4 weather;
    uniform vec3 haze;
  `)
  .replace('// tone mapping', /* glsl */`
  vec3 film = gl_FragColor.rgb;
  // Material IDs in the scene alpha have already served the glyph pass.
  // The displayed frame must also be opaque when captured from WebGL.
  gl_FragColor.a = 1.;
  if (weather.w > .5) {
    film += texture2D(glow,vUv).rgb * .34;
    if (weather.w > 1.5) {
      float z = texture2D(depthMap,vUv).r;
      vec4 wp = toWorld * vec4(vec3(vUv,z)*2.-1.,1.);
      vec3 p = wp.xyz / wp.w;
      vec2 drift = vec2(.012,-.008)*weather.y;
      vec2 uv = p.xz*.037;
      float fog = texture2D(mistTile,uv+drift).r*.7 + texture2D(mistTile,uv.yx*1.83-drift).r*.3;
      float layer = 1.-smoothstep(.12,1.8,p.y-weather.z);
      float veil = smoothstep(.38,.8,fog)*layer*smoothstep(2.,12.,1./wp.w);
      film += haze*veil*.36;
    } else if (weather.w > .9) {
      float z = texture2D(depthMap,vUv).r;
      vec4 wp = toWorld * vec4(vec3(vUv,z)*2.-1.,1.);
      vec3 p = wp.xyz / wp.w;
      // A clear first plane, drifting bands between distant trees and a
      // brighter veil in low ground. Sample in world space so it stays put
      // when the camera turns. The sky and its ridges have no depth.
      float distanceZ = 1./wp.w;
      if (z < .99999 && (distanceZ > 25. || weather.x > .001)) {
        vec2 uv = p.xz * .014 + vec2(.007,-.003) * weather.y;
        float cloud = texture2D(mistTile,uv).r * .72 + texture2D(mistTile,uv.yx*1.8).r * .28;
        float bank = smoothstep(.23,.81,cloud);
        float low = 1.-smoothstep(1.,12.,p.y-weather.z);
        float distanceMist = .18*smoothstep(25.,54.,distanceZ) + .24*smoothstep(44.,101.,distanceZ);
        float veil = distanceMist * (.58+.74*bank*low) * (1.-.74*weather.x);
        film = mix(film,haze*(1.15+.24*low),veil);
        float rainMist = smoothstep(5.,28.,distanceZ) * (1.-smoothstep(1.,8.,p.y-weather.z));
        film = mix(film,vec3(.107,.148,.202),rainMist*bank*weather.x*.52);
      }
    }
  }
  float y = dot(film,vec3(.2126,.7152,.0722));
  vec3 grade = mix(vec3(.68,.78,1.0),vec3(1.02,.95,.86),smoothstep(.04,.98,y));
  vec2 frame = vUv - .5;
  float edge = 1.-.38*smoothstep(.08,.51,dot(frame,frame));
  gl_FragColor.rgb = mix(vec3(y),film,.93-.14*weather.x) * grade * edge * .86 / (1.+.086*y);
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
    gl_FragColor.a = 1.;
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
// SMAA stores only the two binary edge flags. Keep the interpolated
// weights at half precision, as in the original pass.
smaa.edgesRT.texture.format = THREE.RGFormat;
smaa.edgesRT.texture.type = THREE.UnsignedByteType;
// Reconstruct normals from the existing depth buffer. This follows animated foliage,
// alpha-tested leaves and skinned characters without another geometry pass.
const gtao = new GTAOPass(scene, camera, 1, 1);
// Occlusion is a scalar. Keep the same half-float samples and denoise
// weights, replicate the channel where the stock RGB shaders read it.
gtao.gtaoRenderTarget.texture.format = THREE.RedFormat;
gtao.gtaoRenderTarget.depthBuffer = gtao.pdRenderTarget.depthBuffer = false;
gtao.pdMaterial.fragmentShader = gtao.pdMaterial.fragmentShader
  .replaceAll('sampleTexel.rgb', 'sampleTexel.rrr').replaceAll('texel.rgb', 'texel.rrr');
gtao.blendMaterial.fragmentShader = gtao.blendMaterial.fragmentShader.replace('texel.rgb', 'texel.rrr');
// Match the old half-float -> R8 conversion in the denoiser, without
// allocating an RGBA16F target and copying its red channel in another pass.
gtao.pdRenderTarget.texture.format = THREE.RedFormat;
gtao.pdRenderTarget.texture.type = THREE.UnsignedByteType;
gtao.pdMaterial.defines.FRAGMENT_OUTPUT =
  'vec4(unpackHalf2x16(packHalf2x16(vec2(denoised.r, 0.))).x, 0., 0., 1.)';
gtao.blendMaterial.uniforms.tDiffuse.value = gtao.pdRenderTarget.texture;
// For a PerspectiveCamera these are the only nonzero entries in the
// inverse projection, including the offset for asymmetric frusta.
for (const material of [gtao.gtaoMaterial, gtao.pdMaterial]) {
  material.fragmentShader = material.fragmentShader.replace(
    'vec4 viewSpacePosition = cameraProjectionMatrixInverse * clipSpacePosition;', `
      mat4 projInv = cameraProjectionMatrixInverse;
      vec4 viewSpacePosition = vec4(
        vec2(projInv[0].x, projInv[1].y) * clipSpacePosition.xy + projInv[3].xy,
        projInv[3].z, projInv[2].w * clipSpacePosition.z + projInv[3].w);`);
}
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
    gtao.setSize(aoWidth, aoHeight);
  }
  if (quality === 'alta' && source.depthTexture) {
    // r160 creates its internal target in the constructor before an external depth
    // buffer can be attached. Only the source's depth is sampled during rendering.
    gtao.setGBuffer(source.depthTexture);
    // Same uniforms and clears as GTAOPass.render with external depth.
    const u = gtao.gtaoMaterial.uniforms;
    u.cameraNear.value = camera.near;
    u.cameraFar.value = camera.far;
    u.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    u.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    u.cameraWorldMatrix.value.copy(camera.matrixWorld);
    gtao.renderPass(renderer, gtao.gtaoMaterial, gtao.gtaoRenderTarget, 0xffffff, 1);
    gtao.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    gtao.renderPass(renderer, gtao.pdMaterial, gtao.pdRenderTarget, 0xffffff, 1);
    gtao.renderPass(renderer, gtao.blendMaterial, source);
  }
  const focus = state.showcase && !state.menu && innerWidth > 820 && !!source.depthTexture && quality !== 'baja';
  const pass = focus ? portrait : output;
  if (focus) {
    portraitDepth.value = source.depthTexture;
    portraitLens.value.set(1.7 / width, 1.7 / height, camera.near, 1 - camera.near / camera.far);
  } else {
    const effects = quality !== 'baja';
    const rain = state.inDungeon || state.showcase ? 0 : state.rainAmt;
    const interior = state.inDungeon && !!source.depthTexture;
    if (interior) atmosphere.haze.value.setHex(state.inKuroCastle ? 0x914841 :
      dungeonElev.style === 'catacumbas' ? 0x976bc9 : dungeonElev.style === 'cavernas' ? 0x4397a6 : 0xa07052);
    else if (scene.fog) atmosphere.haze.value.copy(scene.fog.color);
    const outdoors = !state.showcase && !state.inDungeon && !!source.depthTexture;
    atmosphere.weather.value.set(rain, state.time, player.pos.y - player.jumpY,
      effects ? (interior ? 2 : outdoors ? 1 : .75) : 0);
    atmosphere.glow.value = effects ? scatterLight(source) : null;
    atmosphere.depthMap.value = source.depthTexture;
    atmosphere.mistTile.value = surfaceNoise();
    atmosphere.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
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

// Link only, in the same linear color space and light configuration as the
// actual draw. compile() visits the supplied leaves without drawing them.
export function compileWorld(leaves: THREE.Object3D[], fxOnly: boolean) {
  const previous = renderer.getRenderTarget(), layers = camera.layers.mask;
  const batch = new THREE.Group();
  batch.children = leaves;
  try {
    if (fxOnly) camera.layers.set(COMBAT_FX_LAYER);
    renderer.setRenderTarget(view);
    renderer.compile(batch, camera, scene);
  } finally {
    camera.layers.mask = layers;
    renderer.setRenderTarget(previous);
  }
}
