// Shared depth mask for independent silhouettes in 3D and Mixto.
import * as THREE from 'three';
import { ACTOR_LAYER } from './ascii';
import { camera, DPR, renderer, scene } from './renderer';
import { eclipseFire, ECLIPSE_LAYER } from './wezaemon-aura';
import type { Avatar, Enemy } from './types';

const OUTLINE_LAYER = 3;
const actorDepth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
const mask = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthTexture: actorDepth });
const depthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
const size = new THREE.Vector2(), point = new THREE.Vector3(), bounds = new THREE.Vector4();

const uniforms = {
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
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tActor, tWorld;
    uniform vec2 uPixel, uCameraClip;
    uniform vec4 uBounds;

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

    #ifdef ECLIPSE_FIRE
    ${eclipseFire}
    #endif

    void main() {
      if (any(lessThan(vUv, uBounds.xy)) || any(greaterThan(vUv, uBounds.zw))) discard;
      float limit = distanceFromCamera(texture2D(tWorld, vUv).r) + .085;
      if (visibleBody(vUv, limit) > .5) discard;
      #ifdef ECLIPSE_FIRE
      gl_FragColor = burningEdge(limit);
      #else
      float core = 0., glow = 0.;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * .785398163;
        vec2 ray = vec2(cos(a), sin(a)) * uPixel;
        core = max(core, visibleBody(vUv + ray * 1.45, limit));
        glow = max(glow, visibleBody(vUv + ray * 3.25, limit));
      }
      if (core + glow < .5) discard;
      gl_FragColor = vec4(mix(vec3(.24, .06, .74), vec3(.57, .58, 1.), core), max(core * .98, glow * .48));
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

export function renderJinOutline(avatar: Avatar, sceneDepth: THREE.DepthTexture) {
  if (!avatar.root.visible) return;
  bounds.set(1, 1, 0, 0);
  includeBody(avatar.root.position, 1);
  function mark(part: THREE.Object3D) {
    if (!part.visible || part === avatar.katana || part === avatar.offhand) return;
    if ((part as THREE.Mesh).isMesh && (part.castShadow || part.layers.isEnabled(ACTOR_LAYER))) part.layers.enable(OUTLINE_LAYER);
    for (const child of part.children) mark(child);
  }
  mark(avatar.root);
  drawOutline(OUTLINE_LAYER, sceneDepth);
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

function includeBody(at: THREE.Vector3, scale: number) {
  for (const x of [-1.3, 1.3]) for (const y of [-.45, 2.4]) for (const z of [-1.3, 1.3]) {
    point.set(at.x + x * scale, at.y + y * scale, at.z + z * scale);
    if (point.applyMatrix4(camera.matrixWorldInverse).z >= -camera.near) {
      bounds.set(0, 0, 1, 1);
      return;
    }
    point.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
    bounds.set(Math.min(bounds.x, point.x), Math.min(bounds.y, point.y), Math.max(bounds.z, point.x), Math.max(bounds.w, point.y));
  }
}

function drawOutline(layer: number, sceneDepth: THREE.DepthTexture) {
  renderer.getDrawingBufferSize(size);
  if (mask.width !== size.x || mask.height !== size.y) mask.setSize(size.x, size.y);
  uniforms.tWorld.value = sceneDepth;
  uniforms.uPixel.value.set(DPR / size.x, DPR / size.y);
  const layers = camera.layers.mask, background = scene.background, override = scene.overrideMaterial;
  const shadows = renderer.shadowMap.autoUpdate, autoClear = renderer.autoClear;
  camera.layers.set(layer);
  scene.background = null;
  scene.overrideMaterial = depthMaterial;
  renderer.shadowMap.autoUpdate = false;
  // The main pass just updated the same scene at this pose.
  const matrices = scene.matrixWorldAutoUpdate;
  scene.matrixWorldAutoUpdate = false;
  try {
    renderer.setRenderTarget(mask);
    renderer.clear(false, true, false);
    renderer.render(scene, camera);
  } finally {
    scene.matrixWorldAutoUpdate = matrices;
    scene.background = background;
    scene.overrideMaterial = override;
    camera.layers.mask = layers;
    renderer.shadowMap.autoUpdate = shadows;
  }

  renderer.setRenderTarget(null);
  renderer.autoClear = false;
  quad.material = layer === ECLIPSE_LAYER ? fire : ink;
  renderer.render(composite, screenCamera);
  renderer.autoClear = autoClear;
}
