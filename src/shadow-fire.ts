import * as THREE from 'three';
import { aura } from './companion-aura';
import { CLS, tagMat } from './materials';

/** smooth 3D value noise in [0, 1] for the shadow fire */
const FIRE_NOISE = /* glsl */ `
float fireHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fireNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fireHash(i), fireHash(i + vec3(1,0,0)), f.x), mix(fireHash(i + vec3(0,1,0)), fireHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fireHash(i + vec3(0,0,1)), fireHash(i + vec3(1,0,1)), f.x), mix(fireHash(i + vec3(0,1,1)), fireHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

export function shadowShells(ember = false) {
  // A back-face shell gives the silhouette a continuous edge even at gameplay distance.
  const outline = new THREE.MeshBasicMaterial({ color: 0x08dcff, side: THREE.BackSide, toneMapped: false });
  if (ember) aura.tint(outline);
  outline.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      #ifdef USE_SKINNING
        vec3 rimNormal = -transformedNormal;
      #else
        vec3 rimNormal = normalMatrix * normal;
      #endif
      mvPosition.xyz += normalize(rimNormal) * clamp(-mvPosition.z * .0013, .005, .024);
      gl_Position = projectionMatrix * mvPosition;`
    );
  };
  // Around that edge burns a neon fire: a wider back-face shell whose surface is pushed out by
  // noise that climbs the body, licking upward into tongues that tear apart at their tips.
  const fireTime = { value: 0 },
    fireGain = { value: 1 };
  const fire = tagMat(
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
    CLS.fx
  );
  fire.customProgramCacheKey = () => (ember ? 'summon-fire' : 'shadow-fire');
  fire.onBeforeCompile = (sh) => {
    sh.uniforms.uFireTime = fireTime;
    sh.uniforms.uStyle = ember ? aura.style : { value: 0 };
    sh.uniforms.uGlow = { value: ember ? aura.glow : new THREE.Color(0., .48, 1.) };
    sh.uniforms.uEdge = { value: ember ? aura.edge : new THREE.Color(.72, 1., 1.) };
    sh.uniforms.uFireGain = fireGain;
    sh.vertexShader =
      'uniform float uFireTime, uFireGain, uStyle;\nuniform vec3 uGlow, uEdge;\nvarying float vFire;\nvarying vec3 vFirePos;\n' +
      FIRE_NOISE +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        #ifdef USE_SKINNING
          vec3 fireNormal = normalize(-transformedNormal);
        #else
          vec3 fireNormal = normalize(normalMatrix * normal);
        #endif
        vec3 fw = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float climb = fireNoise(fw * vec3(6., 1.7, 6.) - vec3(0., uFireTime * 3.2, 0.));
        float lick = fireNoise(fw * vec3(9., 4.5, 9.) - vec3(0., uFireTime * 4.4, 0.));
        vFire = climb * .7 + lick * .3;
        vFirePos = fw;
        vec3 viewUp = normalize(mat3(viewMatrix) * vec3(0., 1., 0.));
        float reach = clamp(-mvPosition.z * .0042, .016, .075) * ${ember ? '1.4' : '1.'} * min(uFireGain, 1.4);
        float tongue = smoothstep(.3, .85, vFire);
        float lift = 1.8 * tongue;
        if (uStyle == 1.) {
          tongue = step(.54, climb) * smoothstep(.2, .8, lick);
          lift = tongue * .48;
        } else if (uStyle == 2.) {
          tongue = step(.56, lick);
          lift = 0.;
        } else if (uStyle >= 3.) {
          tongue = .48 + .34 * sin(fw.y * 9. - uFireTime * 6. + 4. * climb);
          lift = uStyle == 3. ? .25 : .66;
        }
        mvPosition.xyz += fireNormal * reach * (.35 + .9 * tongue) + viewUp * reach * lift * (.45 + .55 * max(fireNormal.y, 0.));
        gl_Position = projectionMatrix * mvPosition;`
      );
    sh.fragmentShader =
      'uniform float uFireTime, uFireGain, uStyle;\nuniform vec3 uGlow, uEdge;\nvarying float vFire;\nvarying vec3 vFirePos;\n' +
      FIRE_NOISE +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float flick = fireNoise(vFirePos * vec3(17., 4.5, 17.) - vec3(0., uFireTime * 7., 0.));
        float heat = vFire * .58 + flick * .55;
        float body = smoothstep(.4, .66, heat);
        float core = smoothstep(.62, .95, heat);
        if (uStyle == 1.) {
          body = .28 + .55 * step(.6, heat);
          core = smoothstep(.72,.87,heat);
        } else if (uStyle == 2.) {
          core = 1. - smoothstep(.01,.06,abs(heat-.62));
          body = .24 + .76 * core;
        } else if (uStyle >= 3.) {
          float crest = sin(vFirePos.y * 13. - uFireTime * 6. + heat * 6.);
          core = smoothstep(.78,1.,crest);
          body = smoothstep(-.75,.86,crest) * .75;
        }
        diffuseColor.rgb = mix(uGlow, uEdge, core) * (1.15 + 1.4 * core);
        diffuseColor.a = body * min(uFireGain, 1.6);
        if (diffuseColor.a < .02) discard;`
      );
  };
  return { outline, fire, fireTime, fireGain };
}

export function addShadowShells(shells: THREE.Mesh[], outline: THREE.Material, fire: THREE.Material) {
  for (const part of shells) {
    const shell = part.clone(false);
    shell.material = outline;
    shell.position.setScalar(0);
    shell.quaternion.identity();
    shell.scale.setScalar(1);
    shell.castShadow = shell.receiveShadow = false;
    part.add(shell);
    const flame = shell.clone(false);
    flame.material = fire;
    flame.renderOrder = 2;
    part.add(flame);
  }
}
