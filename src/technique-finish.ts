import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { state } from './state';

// The glyph pass samples the brightest neighbour and adds bloom. Compress just
// these large surfaces before that pass, keeping fine sparks at full intensity.
const mixto = { get value() { return state.viewMode === 'hybrid'; } };
export function preserveInk<T extends THREE.Material>(mat: T, lift = 0) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uTechniqueInk = mixto;
    shader.uniforms.uInkLift = { value: lift };
    shader.fragmentShader = 'uniform float uInkLift; uniform bool uTechniqueInk;\n' + shader.fragmentShader.replace(/}\s*$/, `
      if (uTechniqueInk) {
        vec3 rgb = max(gl_FragColor.rgb, vec3(0.));
        float peak = max(rgb.r,max(rgb.g,rgb.b));
        vec3 tint = rgb / max(.001,peak);
        // Dark solid silhouettes need to clear the glyph threshold even on the unlit side.
        float ink = uInkLift + .22*peak / (.57 + peak);
        gl_FragColor.rgb = tint*tint * ink;
      }
    }`);
  };
  mat.customProgramCacheKey = () => key() + '|technique-ink';
  return mat;
}

export function strokeMaterial(opacity = 1, additive = true) {
  return tagMat(new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    forceSinglePass: true, toneMapped: false, opacity,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  }), CLS.fx);
}

// Dark reflected metal keeps a solid silhouette inside the halo. Bands follow
// object-space height, so the engraving stays attached during the strike.
export function gilded(bronze: boolean) {
  return preserveInk(tagMat(new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: .9 }, bronze: { value: bronze } },
    vertexShader: `
      varying vec3 N, V, local;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        N = normalMatrix * normal;
        V = -p.xyz;
        local = position;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      uniform bool bronze;
      varying vec3 N, V, local;
      void main() {
        vec3 n = normalize(N);
        float rim = pow(1.-clamp(dot(n,normalize(V)),0.,1.),2.);
        float light = .5 + .5*dot(n, normalize(vec3(-.48,.76,.44)));
        vec3 shade = bronze ? vec3(.095,.049,.026) : vec3(.33,.081,.009);
        vec3 col = mix(shade, vec3(1.,.53,.058), light*light);
        float stripe = pow(max(0.,sin(light*18.)),12.)*.24;
        float engraving = 0.;
        if (bronze) {
          float angle = atan(local.x,local.z);
          float wave = local.y + .08*cos(angle*12.);
          engraving = 1.-smoothstep(.01,.033,min(abs(wave+.41),abs(wave-.36)));
          engraving += 1.-smoothstep(.012,.03,abs(abs(local.y)-.73));
        }
        col += vec3(1.,.77,.36)*(stripe + rim*.96 + engraving*.83);
        gl_FragColor = vec4(col,uOpacity);
      }`,
    transparent: true, depthWrite: false, toneMapped: false
  }), CLS.fx), .09);
}
