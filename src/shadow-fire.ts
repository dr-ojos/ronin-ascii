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

export function shadowShells(ember = false, palette?: { glow: THREE.Color; edge: THREE.Color }) {
  // A back-face shell gives the silhouette a continuous edge even at gameplay distance.
  const outline = new THREE.MeshBasicMaterial({ color: palette?.glow ?? 0x08dcff, side: THREE.BackSide, toneMapped: false });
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
    sh.uniforms.uGlow = { value: ember ? aura.glow : palette?.glow ?? new THREE.Color(0., .48, 1.) };
    sh.uniforms.uEdge = { value: ember ? aura.edge : palette?.edge ?? new THREE.Color(.72, 1., 1.) };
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

// Place the flame roots just behind the animated
// body so its own depth cuts out the silhouette, even as the camera orbits.
export function shadowPlumes(root: THREE.Group, bones: THREE.Bone[] | Record<string, THREE.Object3D>, clock: { value: number }, gain: { value: number }, tone: 'cyan' | 'crimson' | 'violet' = 'cyan') {
  const soldier = !Array.isArray(bones);
  const joints = !soldier
    ? new Map(bones.map(b => [b.name.replace(/^mixamorig/, ''), b]))
    : new Map(Object.entries(bones));
  const anchors: { bone?: THREE.Object3D; point: THREE.Vector3; start: number; end: number }[] = [];
  const shapes: number[] = [];
  // The positions are also the attachment points for the procedural (unrigged) oni.
  function row(name: string, x: number, y: number, radius: number, height: number, count: number) {
    const start = shapes.length / 4;
    for (let i = 0; i < count; i++) {
      const side = 2 * i / (count - 1) - 1;
      const seed = (start + i) * 2.39996;
      const length = soldier ? (name === 'Head' ? .58 : .79) : 1;
      shapes.push(side * radius * (soldier ? 1.12 : 1), (soldier ? .115 : .164) + .37 * radius, height * length * (1 - .24 * Math.abs(side)), seed);
    }
    anchors.push({ bone: joints.get(name), point: new THREE.Vector3(x, y, 0), start, end: start + count });
  }
  row('Head', 0, 1.67, .175, .89, 5);
  row('Spine2', 0, 1.44, .29, .64, 5);
  row('Hips', 0, .95, .268, .57, 4);
  row('Spine1', 0, 1.19, .26, .53, 4);
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right';
    row(side + 'Arm', s * .24, 1.43, .145, .68, 3);
    row(side + 'ForeArm', s * .31, 1.19, .105, .49, 3);
    row(side + 'Hand', s * .32, .94, .08, .39, 2);
    row(side + 'UpLeg', s * .12, .81, .135, .51, 3);
    row(side + 'Leg', s * .13, .51, .098, .61, 3);
    row(side + 'Foot', s * .15, .11, .077, .59, 3);
  }

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, -1,1,0, 1,1,0], 3));
  geo.setIndex([0,1,2, 2,1,3]);
  geo.instanceCount = shapes.length / 4;
  const centers = new THREE.InstancedBufferAttribute(new Float32Array(geo.instanceCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('centerPoint', centers);
  geo.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 4));
  const mat = tagMat(new THREE.ShaderMaterial({
    defines: tone === 'crimson' ? { CRIMSON_SHADOW: 1 } : tone === 'violet' ? { VIOLET_SHADOW: 1 } : {},
    uniforms: { clock, gain },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec3 centerPoint;
      attribute vec4 shape;
      uniform float clock, gain;
      varying vec3 plume;
      void main() {
        vec4 v = modelViewMatrix * vec4(centerPoint, 1.);
        float scale = length(modelViewMatrix[0].xyz);
        float pulse = .93 + .14*sin(6.*clock + shape.w) + .085*sin(10.2*clock - shape.w);
        // Keep the tips legible at the high, distant gameplay camera.
        float farView = smoothstep(8., 21., -v.z);
        float rise = shape.z * pulse * (.76 + .27*gain + .29*farView);
        float lean = sign(shape.x) * .056 + .036*sin(4.1*clock + shape.w);
        float h = position.y;
        float spread = mix(.58, 1.08 + .27*farView, smoothstep(.05, .52, h));
        v.xyz += scale * vec3(shape.x*spread + position.x*shape.y*(1.+.22*farView) + lean*h, (h-.2)*rise, -.105);
        plume = vec3(position.xy, shape.w);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */`
      ${FIRE_NOISE}
      uniform float clock, gain;
      varying vec3 plume;
      void main() {
        float h = plume.y, seed = plume.z;
        // Turbulence travels from the root to the tip, splitting the outer wisps.
        vec3 p = vec3(plume.x*2.6, 3.5*h - clock*2.35, seed + clock*.44);
        float eddy = fireNoise(p);
        float detail = fireNoise(p*2.3 + eddy);
        float curl = .17*sin(7.*h - clock*6. + seed) + .36*(eddy-.5);
        float x = plume.x + curl * (.25 + h);
        float heat = .68*eddy + .32*detail - .5;
        float taper = (1.-h) * smoothstep(.02,.23,h);
        float d = abs(x) - taper*.39 - heat*(.36 + .46*h);
        float body = 1.-smoothstep(-.075,.052,d);
        float core = 1.-smoothstep(-.19,-.055,d + .15*h);
        float halo = max(0., 1.-abs(plume.x)) * (1.-h*.82);
        float fade = smoothstep(.0,.2,h) * (1.-smoothstep(.63,1.,h));
        #ifdef CRIMSON_SHADOW
        vec3 light = mix(vec3(1.25,0.,.06), vec3(2.,.02,.08), body) + vec3(1.,.14,.19)*core;
        #elif defined(VIOLET_SHADOW)
        vec3 light = mix(vec3(.42,.02,1.2), vec3(.94,.14,1.8), body) + vec3(.48,.29,1.)*core;
        #else
        vec3 cyan = mix(vec3(0.,1.62,2.), vec3(0.,.44,1.34), h);
        vec3 light = mix(vec3(0.,.59,1.25), cyan, body) + vec3(.42,1.,1.)*core;
        #endif
        float opacity = max(body, .62*halo*halo) * fade;
        gl_FragColor = vec4(light, opacity * min(1.,.57*gain+.34));
      }`
  }), CLS.fx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = tone === 'violet' ? 'Fuego del Baluarte' : tone === 'crimson' ? 'Fuego carmesí de la sombra' : 'Fuego cian de la sombra';
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  root.add(mesh);
  const inverse = new THREE.Matrix4();
  return {
    update() {
      inverse.copy(root.matrixWorld).invert();
      for (const { bone, point, start, end } of anchors) {
        if (bone) point.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse);
        for (let i = start; i < end; i++) centers.setXYZ(i, point.x, point.y, point.z);
      }
      centers.needsUpdate = true;
    },
    dispose() {
      root.remove(mesh);
      geo.dispose();
      mat.dispose();
    }
  };
}

export function guardFire(root: THREE.Group, rig: ReturnType<typeof import('./skeleton-art').skeletonRig>,
  clock: { value: number }, gain: { value: number }, tone: 'cyan' | 'crimson' | 'violet' = 'cyan') {
  const { hips, torso, head, left, right, legL, legR } = rig;
  // Use the very same flame system as recruited shadows, bound to the rigid suit.
  const chest = new THREE.Group(), waist = new THREE.Group();
  chest.position.y = .36;
  waist.position.y = .14;
  torso.add(chest, waist);
  return shadowPlumes(root, {
    Hips: hips, Spine1: waist, Spine2: chest, Head: head,
    LeftArm: left.arm, LeftForeArm: left.elbow, LeftHand: left.wrist,
    RightArm: right.arm, RightForeArm: right.elbow, RightHand: right.wrist,
    LeftUpLeg: legL.hip, LeftLeg: legL.knee, LeftFoot: legL.foot,
    RightUpLeg: legR.hip, RightLeg: legR.knee, RightFoot: legR.foot
  }, clock, gain, tone);
}
