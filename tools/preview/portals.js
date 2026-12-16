import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { renderHybrid, resizeAscii } from '../../src/ascii';
import { buildPortalGateway, PORTAL_PALETTES } from '../../src/portal-art';
import { camera, renderer, scene } from '../../src/renderer';
import { renderWorld } from '../../src/world-effects';

const designs = {
  white: { role: 'overworld', palette: 'yukiOnna', finish: 'Piedra blanca tallada, molduras plateadas y un velo de luz.' },
  red: { role: 'overworld', palette: 'shuten', finish: 'Piedra oscura y brasas carmesí. Los enemigos tienen más vida, hacen más daño y llegan en grupos más numerosos.' },
  overworld: { role: 'overworld', palettes: ['senorCripta', 'kagutsuchi', 'daimyoHueso'], finish: 'Basalto erosionado, bronce con pátina y un dintel partido.' },
  retreat: { role: 'retreat', palettes: Object.keys(PORTAL_PALETTES).filter(key => key !== 'victory'), finish: 'Arco de dovelas, placas oscurecidas y un sello de bronce.' },
  victory: { role: 'victory', palette: 'victory', finish: 'Piedra verde, molduras doradas y una corona de jade.' }
};

const stage = document.querySelector('#stage');
const select = document.querySelector('#palette');
const paletteOptions = new Map([...select.options].map(option => [option.value, option]));
const display = document.querySelector('#materials');
const label = document.querySelector('#palette-label');
const roleButtons = [...document.querySelectorAll('[data-role]')];
const viewButtons = [...document.querySelectorAll('[data-view]')];
const angleButtons = [...document.querySelectorAll('[data-angle]')];
const params = new URLSearchParams(location.search);
let specimen = Object.hasOwn(designs, params.get('portal')) ? params.get('portal') : 'white';
let mode = params.get('vista') === 'hybrid' ? 'hybrid' : '3d';
let angle = params.get('angulo') === 'frente' ? 'front' : 'quarter';
let portal;

stage.prepend(renderer.domElement);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
scene.background.set(0x262938);
scene.fog = new THREE.FogExp2(0x262938, 0.037);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 4.7;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI * 0.53;
controls.target.set(0, 2.57, 0);

scene.add(new THREE.HemisphereLight(0xe1e6ff, 0x6b594c, 1.55));
const key = new THREE.DirectionalLight(0xffdec1, 2.45);
key.position.set(-6, 9, 5);
key.castShadow = true;
key.shadow.mapSize.set(1536, 1536);
Object.assign(key.shadow.camera, { left: -4.8, right: 4.8, top: 5.5, bottom: -4.5, near: 0.5, far: 21 });
key.shadow.normalBias = 0.024;
scene.add(key);
const rim = new THREE.DirectionalLight(0xaebdff, 1.3);
rim.position.set(4, 4, -4);
scene.add(rim);
const glow = new THREE.PointLight(0xffffff, 8, 9, 1.65);
glow.position.set(0, 2.25, 1.1);
scene.add(glow);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({ color: 0x33343e, roughness: 0.86, metalness: 0.07 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.04;
floor.receiveShadow = true;
scene.add(floor);

function mark(buttons, name, value) {
  for (const button of buttons) button.setAttribute('aria-pressed', button.dataset[name] === value ? 'true' : 'false');
}

function show(next, preferredPalette) {
  portal?.dispose();
  specimen = next;
  const { role, palette: fixedPalette, palettes, finish } = designs[specimen];
  const color = fixedPalette ?? (palettes.includes(preferredPalette) ? preferredPalette : specimen === 'retreat' ? 'kuro' : palettes[0]);
  if (palettes) {
    select.replaceChildren(...palettes.map(key => paletteOptions.get(key)));
    select.value = color;
  }
  const palette = PORTAL_PALETTES[color];
  portal = buildPortalGateway(scene, 0, 0, 0, 0, role, palette);
  glow.color.set(palette.tones[1]);
  label.hidden = select.hidden = !palettes;
  display.textContent = finish;
  mark(roleButtons, 'role', specimen);
}

function frame() {
  const distance = 10.7 * Math.max(1, 0.89 / camera.aspect);
  const theta = angle === 'front' ? 0 : 0.35;
  camera.position.set(Math.sin(theta) * distance, angle === 'front' ? 3.38 : 3.85, Math.cos(theta) * distance);
  controls.update();
  mark(angleButtons, 'angle', angle);
}

new ResizeObserver(() => {
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  resizeAscii();
  frame();
}).observe(stage);

for (const button of roleButtons) button.addEventListener('click', () => show(button.dataset.role));
for (const button of viewButtons) button.addEventListener('click', () => {
  mode = button.dataset.view;
  mark(viewButtons, 'view', mode);
});
for (const button of angleButtons) button.addEventListener('click', () => {
  angle = button.dataset.angle;
  frame();
});
select.addEventListener('change', () => show(specimen, select.value));

show(specimen, params.get('paleta'));
mark(viewButtons, 'view', mode);
frame();
renderer.setAnimationLoop(time => {
  portal.update(time / 1000);
  controls.update();
  if (mode === 'hybrid') renderHybrid(scene, camera);
  else renderWorld();
});
