// Shared depth mask for independent silhouettes in 3D and Mixto.
import * as THREE from 'three';
import { ACTOR_LAYER } from './ascii';
import { camera, DPR, renderer, scene } from './renderer';
import { eclipseFire, ECLIPSE_LAYER } from './wezaemon-aura';
import type { AuraPalette } from './fine-aura';
import type { Avatar, Enemy } from './types';

const OUTLINE_LAYER = 3;
const actorDepth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
const mask = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthTexture: actorDepth });
const depthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
const size = new THREE.Vector2(), point = new THREE.Vector3(), bounds = new THREE.Vector4();

// Reuse the pose matrices from the main pass without traversing the world a second time.
const actorScene = new THREE.Scene();
actorScene.matrixWorldAutoUpdate = false;
const uniforms = {
  uScale: { value: 1 },
  uWhite: { value: false },
  uGlow: { value: new THREE.Color() },
  uEdge: { value: new THREE.Color() },
  uTime: { value: 0 },
  uOrigin: { value: new THREE.Vector2() },
  tActor: { value: actorDepth },
  tWorld: { value: null as THREE.DepthTexture | null },
  uPixel: { value: new THREE.Vector2() },
  uBounds: { value: bounds },
  uCameraClip: { value: new THREE.Vector2(camera.near, camera.far) },
};
const ink = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */`
    varying vec2 vUv;
    uniform vec4 uBounds;
    void main() {
      vUv = mix(uBounds.xy, uBounds.zw, uv);
      gl_Position = vec4(vUv * 2. - 1., 0., 1.);
    }
  `,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tActor, tWorld;
    uniform vec2 uPixel, uCameraClip;

    float distanceFromCamera(float depth) {
      float n = uCameraClip.x, f = uCameraClip.y;
      return n * f / (f - depth * (f - n));
    }

    float visibleBody(vec2 uv, float limit) {
      float depth = texture2D(tActor, uv).r;
      if (depth >= 1.) return 0.;
      float d = distanceFromCamera(depth);
      float world = distanceFromCamera(texture2D(tWorld, uv).r);
      return step(d, min(world + .035, limit));
    }

    uniform float uTime;
    uniform vec2 uOrigin;

    float hash(vec2 p) {
      vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    float noiseAt(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                 mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
    }

    #ifdef ECLIPSE_FIRE
    ${eclipseFire}
    #else
    uniform vec3 uGlow, uEdge;
    uniform float uScale;
    uniform bool uWhite;
    vec4 jinFlames(float limit) {
      vec2 px = uPixel * uScale;
      vec2 p = (vUv - uOrigin) / px;
      // A thin continuous root, including the underside of the cape and boots.
      float rim = 0.;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * .785398163;
        rim += visibleBody(vUv + vec2(cos(a), sin(a)) * uPixel * (1. + .52*uScale), limit);
      }
      rim = min(1., rim * .52);

      // The wandering swordsman has a white filament and a narrow, breathing halo.
      // All the light comes from the visible pose, with no detached particles.
      if (uWhite) {
        float light = 0.;
        for (int j = 1; j <= 3; j++) {
          float coverage = 0.;
          for (int i = 0; i < 8; i++) {
            float a = (float(i) + .33 * float(j)) * .785398163;
            coverage += visibleBody(vUv + vec2(cos(a), sin(a)) * px * (2. * float(j)), limit);
          }
          light += min(1., coverage * .28) * (4. - float(j));
        }
        float glow = light * (.085 + .015*sin(uTime*4. + p.y*.08));
        // Two rising currents bend the white flames even at rest. Sample
        // back towards the pose so the bright roots follow each sword cut.
        vec2 flow = p * vec2(.112, .032) - vec2(0., uTime * 2.65);
        float curl = noiseAt(flow * .55 + vec2(0., uTime * .52)) - .5;
        flow.x += 1.6*curl + .32*sin(flow.y*1.9 + uTime);
        float ripple = noiseAt(flow * 2.13 + 7.);
        float heat = smoothstep(.23, .79, .69*noiseAt(flow) + .31*ripple);
        float reach = mix(14., 47., heat) * (.94 + .09*sin(uTime*3.6));
        float drift = 17.*curl + 2.8*sin(uTime*4.2 - p.y*.09);
        float lift = 0.;
        for (int i = 1; i <= 12; i++) {
          float h = float(i) / 12.;
          vec2 base = vUv + px * vec2(drift*h*h + (ripple-.5)*4.*h, -reach*h);
          float root = visibleBody(base, limit);
          lift = max(lift, root * (1. - .94*h));
        }
        glow += lift * (.26 + .61*heat) * (.8 + .4*ripple);
        return vec4(vec3(1.), min(.98, .89*rim + glow));
      }

      // Advect the noise upwards in actor space. Trace each tongue back down
      // to the current pose, curving sideways as it lifts off the silhouette.
      vec2 flow = p * vec2(.185, .055) - vec2(0., uTime*3.15);
      float curl = noiseAt(flow*.67 + vec2(0.,uTime*.93)) - .5;
      flow.x += 1.85*curl + .29*sin(flow.y*2.2 + uTime);
      float ripple = noiseAt(flow*2.18 + 13.);
      float heat = .68*noiseAt(flow) + .32*ripple;
      float flare = smoothstep(.25,.8,heat);
      float reach = 8. + 21.*flare;
      float body = 0., halo = 0.;
      for (int i = 0; i < 7; i++) {
        float h = float(i) / 6.;
        vec2 base = vUv + px * vec2(h*(curl*15. + (ripple-.5)*4.), .75 - h*reach);
        vec2 side = vec2(px.x * (1.65 + 5.8*flare) * (.43 + 2.35*h*(1. - h)), px.y*reach*.045);
        float mid = visibleBody(base,limit);
        float l = visibleBody(base-side,limit), r = visibleBody(base+side,limit);
        float root = .62*mid + .38*max(l,r) + .12*(l+r);
        halo += root * (1. - h*.65);
        body = max(body, root * (1. - .86*h));
      }
      float flame = (.6*body + .17*halo) * (.4 + flare * (.74 + .44*ripple));
      float alpha = max(.58*rim, .46*smoothstep(.015, .79, flame));
      if (alpha < .01) discard;
      vec3 color = mix(uGlow * vec3(.57,.32,.93), uGlow, smoothstep(.18,.95,flame));
      color = mix(color, uEdge, max(.87*rim, smoothstep(.74,1.58,flame)));
      return vec4(color, alpha);
    }
    #endif

    void main() {
      float limit = distanceFromCamera(texture2D(tWorld, vUv).r) + .085;
      if (visibleBody(vUv, limit) > .5) discard;
      #ifdef ECLIPSE_FIRE
      gl_FragColor = burningEdge(limit);
      #else
      gl_FragColor = jinFlames(limit);
      #endif
    }
  `,
  depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
});
const fire = ink.clone();
fire.uniforms = uniforms;
fire.defines = { ECLIPSE_FIRE: 1 };
const composite = new THREE.Scene();
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink);
quad.frustumCulled = false;
composite.add(quad);
const screenCamera = new THREE.Camera();

export function renderJinOutline(avatar: Avatar, sceneDepth: THREE.DepthTexture | null, time: number,
                                 palette: AuraPalette, lens = camera) {
  if (!avatar.root.visible) return;
  uniforms.uGlow.value.copy(palette.glow).convertLinearToSRGB();
  uniforms.uEdge.value.copy(palette.edge).convertLinearToSRGB();
  renderBody(avatar.root, 1, sceneDepth, time, lens, avatar);
}

export function renderErrantAura(enemies: readonly Enemy[], sceneDepth: THREE.DepthTexture, time: number) {
  const foe = enemies.find(e => e.kind === 'xiakeMaldito' && e.hp > 0 && e.g.visible);
  if (foe) renderBody(foe.g, foe.scale, sceneDepth, time, camera);
}

function renderBody(root: THREE.Object3D, scale: number, sceneDepth: THREE.DepthTexture | null,
                    time: number, lens: THREE.PerspectiveCamera, avatar?: Avatar) {
  uniforms.uWhite.value = !avatar;
  bounds.set(1, 1, 0, 0);
  includeBody(root.position, scale, lens);
  if (bounds.x >= bounds.z || bounds.y >= bounds.w) return;
  point.copy(root.position);
  point.y += .95 * scale;
  point.applyMatrix4(lens.matrixWorldInverse);
  const height = innerHeight * .9 * lens.projectionMatrix.elements[5] / Math.max(lens.near, -point.z);
  uniforms.uScale.value = THREE.MathUtils.clamp(height / 195, .78, 2.);
  point.applyMatrix4(lens.projectionMatrix);
  uniforms.uOrigin.value.set(point.x*.5 + .5, point.y*.5 + .5);
  uniforms.uTime.value = time;
  function mark(part: THREE.Object3D) {
    // A hunter's contact shadow is a transparent plane directly under the root.
    if (!avatar && part.parent === root && (part as THREE.Mesh).isMesh) return;
    if (!part.visible || part === avatar?.katana || part === avatar?.offhand) return;
    if ((part as THREE.Mesh).isMesh && (part.castShadow || part.layers.isEnabled(ACTOR_LAYER))) part.layers.enable(OUTLINE_LAYER);
    for (const child of part.children) mark(child);
  }
  mark(root);
  // The isolated 3D picker has no foreground scenery or scene depth texture.
  actorScene.children[0] = root;
  drawOutline(OUTLINE_LAYER, sceneDepth ?? actorDepth, actorScene, lens);
  actorScene.children.length = 0;
}

export function renderEclipseAura(enemies: readonly Enemy[], sceneDepth: THREE.DepthTexture, time: number) {
  bounds.set(1, 1, 0, 0);
  for (const en of enemies) {
    if (en.kind !== 'wezaemonOscuro' || en.hp <= 0 || !en.g.visible) continue;
    // Cull the whole pose before a corner behind the near plane forces full-screen bounds.
    point.copy(en.g.position);
    point.y += en.scale;
    if (point.applyMatrix4(camera.matrixWorldInverse).z > 2.5 * en.scale) continue;
    point.applyMatrix4(camera.projectionMatrix);
    uniforms.uOrigin.value.set(point.x*.5 + .5, point.y*.5 + .5);
    includeBody(en.g.position, en.scale);
  }
  if (bounds.x >= bounds.z || bounds.y >= bounds.w) return;
  uniforms.uTime.value = time;
  drawOutline(ECLIPSE_LAYER, sceneDepth);
}

function includeBody(at: THREE.Vector3, scale: number, lens = camera) {
  for (const x of [-1.3, 1.3]) for (const y of [-.45, 2.4]) for (const z of [-1.3, 1.3]) {
    point.set(at.x + x * scale, at.y + y * scale, at.z + z * scale);
    if (point.applyMatrix4(lens.matrixWorldInverse).z >= -lens.near) {
      bounds.set(0, 0, 1, 1);
      return;
    }
    point.applyMatrix4(lens.projectionMatrix).multiplyScalar(.5).addScalar(.5);
    bounds.set(Math.min(bounds.x, point.x), Math.min(bounds.y, point.y), Math.max(bounds.z, point.x), Math.max(bounds.w, point.y));
  }
}

function drawOutline(layer: number, sceneDepth: THREE.DepthTexture, source = scene, lens = camera) {
  uniforms.uCameraClip.value.set(lens.near, lens.far);
  renderer.getDrawingBufferSize(size);
  if (mask.width !== size.x || mask.height !== size.y) mask.setSize(size.x, size.y);
  uniforms.tWorld.value = sceneDepth;
  uniforms.uPixel.value.set(DPR / size.x, DPR / size.y);
  const layers = lens.layers.mask, background = source.background, override = source.overrideMaterial;
  const shadows = renderer.shadowMap.autoUpdate, autoClear = renderer.autoClear;
  lens.layers.set(layer);
  source.background = null;
  source.overrideMaterial = depthMaterial;
  renderer.shadowMap.autoUpdate = false;
  // The main pass just updated the same scene at this pose.
  const matrices = source.matrixWorldAutoUpdate;
  source.matrixWorldAutoUpdate = false;
  try {
    renderer.setRenderTarget(mask);
    renderer.clear(false, true, false);
    renderer.render(source, lens);
  } finally {
    source.matrixWorldAutoUpdate = matrices;
    source.background = background;
    source.overrideMaterial = override;
    lens.layers.mask = layers;
    renderer.shadowMap.autoUpdate = shadows;
  }

  renderer.setRenderTarget(null);
  renderer.autoClear = false;
  quad.material = layer === ECLIPSE_LAYER ? fire : ink;
  renderer.render(composite, screenCamera);
  renderer.autoClear = autoClear;
}
