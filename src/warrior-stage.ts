// A separate portrait camera keeps the rotating hero independent of the world,
// including the terrain and camera position where a previous run ended.
import * as THREE from 'three';
import { renderer, scene } from './renderer';
import { COMBAT_FX_LAYER } from './materials';
import { asciiSceneDepth, fitActorGrid, renderHybrid } from './ascii';
import { fitGlyphs, setActorAscii } from './surface-glyphs';
import { state } from './state';
import { renderJinOutline } from './jin-outline';
import type { Avatar } from './types';
import type { AuraPalette } from './fine-aura';
import hallUrl from './eclipse-hall.jpg';

const stage = new THREE.Scene();
const lens = new THREE.PerspectiveCamera(35, 1, .05, 20);
lens.layers.enable(COMBAT_FX_LAYER);
const lights = new THREE.Group();
stage.add(lights);
lights.add(new THREE.HemisphereLight(0xffe4c6, 0x784a45, .54));
function lamp(color: number, power: number, x: number, y: number, z: number) {
  const light = new THREE.DirectionalLight(color, power);
  light.position.set(x, y, z);
  lights.add(light, light.target);
  return light;
}
lamp(0xffd6a8, 1.5, -5, 4, 3);
lamp(0xadcaff, .44, 4, 1, 2);
const rim = lamp(0xff6527, 4.8, 2, 2, -3);
lamp(0xffb046, 2.5, -3, 1, -2);

// Soft foot contact fades into the engraved stone under the character.
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.25), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 v; void main(){v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 v; void main(){gl_FragColor=vec4(.014,.005,.003,.79*(1.-smoothstep(.06,.49,length(v))));}',
}));
shadow.rotation.x = -Math.PI / 2;
lights.add(shadow);

const target = new THREE.Vector3();
export function renderWarriorStage(avatar: Avatar, palette: AuraPalette) {
  const hero = avatar.root;
  if (!stage.background) {
    const map = new THREE.TextureLoader().load(hallUrl);
    map.colorSpace = THREE.SRGBColorSpace;
    stage.background = map;
  }
  const w = innerWidth, h = innerHeight;
  const distance = state.cls === 'igris' ? 5.08 : 4.78;
  const yaw = state.yaw;
  const pos = hero.position;
  lights.position.copy(pos);
  lights.rotation.y = yaw;
  rim.intensity = 4.8 + .25 * Math.sin(state.time * 3.6);
  lens.position.set(pos.x + Math.sin(yaw)*distance, pos.y + 1.46, pos.z + Math.cos(yaw)*distance);
  lens.lookAt(target.copy(pos).addScaledVector(stage.up, .92));
  // Align the feet with the dais and the head with the eclipse.
  lens.setViewOffset(w, h, -.218*w, .085*h, w, h);
  stage.environment = scene.environment;
  const tall = renderer.domElement.height * 1.8 / (2 * distance * Math.tan(THREE.MathUtils.degToRad(lens.fov/2)));
  const hybrid = state.viewMode === 'hybrid';
  setActorAscii(hybrid);
  fitGlyphs(tall);
  const parent = hero.parent!;
  const exposure = renderer.toneMappingExposure;
  stage.add(hero);
  try {
    if (hybrid) {
      fitActorGrid(tall);
      renderHybrid(stage, lens);
    } else {
      renderer.toneMappingExposure = .72;
      renderer.setRenderTarget(null);
      renderer.render(stage, lens);
    }
    if (state.cls === 'jinwoo') {
      renderJinOutline(avatar, hybrid ? asciiSceneDepth : null, state.time, palette, lens);
    }
  } finally {
    renderer.toneMappingExposure = exposure;
    parent.add(hero);
  }
}
