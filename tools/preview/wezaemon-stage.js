// Present the real model on a small arena. Marks and waves are rendered in
// model units (the boss is scaled up in the game), without a damage simulation.
import * as T from 'three';
import { scene, renderer } from '../../src/renderer.ts';
import {
  addVfxProp,
  clearVfxArt,
  mandalaTex,
  makeShockRingMat,
  spawnCinematicBolt,
  spawnGroundSeal,
  updateVfxArt,
} from '../../src/vfx-art.ts';
import { updateParticles, clearParticles, spray } from '../../src/particles.ts';
import { chargeStorm, stormRelease, stormMoon } from '../../src/wezaemon-storm.ts';

const V = T.Vector3,
  pi = Math.PI;
const point = new T.PointLight(0x75dcff, 0, 7, 1.8);
const flash = new T.PointLight(0x76eaff, 0, 11, 1.6);
const plane = new T.PlaneGeometry(2, 2);
const color = (hot) => (hot ? 0xff3d20 : 0x41ceff);
export function arena() {
  renderer.toneMapping = T.NoToneMapping;
  renderer.shadowMap.enabled = false;
  scene.add(point, flash);
  const stage = document.createElement('canvas');
  stage.width = stage.height = 1536;
  const ctx = stage.getContext('2d');
  ctx.translate(768, 768);
  const floor = ctx.createRadialGradient(0, 0, 10, 0, 0, 766);
  floor.addColorStop(0, '#53657a');
  floor.addColorStop(0.42, '#293749');
  floor.addColorStop(1, '#0b111c');
  ctx.fillStyle = floor;
  ctx.fillRect(-768, -768, 1536, 1536);
  ctx.strokeStyle = '#0a111eaa';
  ctx.lineWidth = 2;
  for (let r = 130; r < 760; r += 93) {
    const n = Math.round(r / 28);
    for (let j = 0; j < n; j++) {
      const a = ((j + r * 0.007) * 2 * pi) / n;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + (2 * pi) / n);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
      ctx.lineTo((r + 93) * Math.cos(a), (r + 93) * Math.sin(a));
      ctx.stroke();
    }
  }
  for (let j = 0; j < 44000; j++) {
    ctx.fillStyle = j % 3 ? '#1017222e' : '#dce3df2b';
    ctx.fillRect(Math.random() * 1536 - 768, Math.random() * 1536 - 768, Math.random() * 5, 1);
  }
  ctx.strokeStyle = '#99c6ca80';
  for (const r of [116, 123, 300, 307, 322]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 2 * pi);
    ctx.stroke();
  }
  for (let j = 0; j < 96; j++) {
    ctx.rotate(pi / 48);
    ctx.fillStyle = '#adc2d377';
    ctx.fillRect(-1, 306, 2, j % 4 ? 8 : 16);
  }
  const tex = new T.CanvasTexture(stage);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const mesh = new T.Mesh(new T.CircleGeometry(8, 96), new T.MeshStandardMaterial({ map: tex, roughness: 0.53, metalness: 0.47 }));
  mesh.rotation.x = -pi / 2;
  mesh.position.y = -0.032;
  scene.add(mesh);
  scene.fog = new T.FogExp2(0x101a29, 0.044);
  const dust = [];
  for (let i = 0; i < 700; i++) dust.push(Math.random() * 26 - 13, Math.random() * 10, Math.random() * 19 - 14);
  const motes = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(dust, 3)),
    new T.PointsMaterial({ color: 0x9cdaff, size: 0.014, transparent: true, opacity: 0.55, depthWrite: false })
  );
  scene.add(motes);
  return motes;
}
function shock(at, radius, c) {
  const mat = makeShockRingMat(0xf3ffff, c);
  const ring = new T.Mesh(plane, mat);
  ring.rotation.x = -pi / 2;
  ring.position.copy(at);
  ring.position.y = 0.035;
  addVfxProp(ring, [mat], 0.57, (p) => {
    const f = p.t / p.life;
    ring.scale.setScalar(radius * (1 - (1 - f) ** 3));
    mat.uniforms.uOpacity.value = 1.2 * (1 - f * f);
  });
}
function wave(at, a, final, width) {
  const m = stormMoon(width, a * 0.84, final);
  m.rotation.y = a;
  const dir = new V(Math.sin(a), 0, Math.cos(a));
  addVfxProp(m, [], 0.86, (p) => {
    const f = p.t / p.life;
    m.position.copy(at).addScaledVector(dir, 5.8 * f + 0.43);
    m.position.y = 0.55;
    const fade = 1 - T.MathUtils.smoothstep(f, 0.76, 1);
    m.scale.set(width * fade, fade, fade);
  });
}
function slash(at, full, c) {
  const geo = new T.RingGeometry(0.57, 1, 96, 3, full ? 0 : -0.36, full ? 2 * pi : pi + 0.72);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(c) }, fade: { value: 1 } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 tint;uniform float fade;varying vec2 p;
      void main(){float r=length(p);float a=atan(p.y,p.x);
      float rim=exp(-abs(r-.955)*98.);
      float body=smoothstep(.59,1.,r)*(.42+.17*sin(a*13.+r*142.));
      gl_FragColor=vec4(tint*(body+rim*1.6)+rim*.72,fade);}`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.position.copy(at);
  mesh.position.y = 0.87;
  mesh.rotation.x = pi / 2;
  mesh.rotation.y = full ? 0 : 0.32;
  addVfxProp(
    mesh,
    [mat],
    0.47,
    (p) => {
      const u = p.t / p.life;
      mesh.scale.setScalar((full ? 3.8 : 2.65) * (1 - 0.64 * (1 - u) ** 4));
      mat.uniforms.fade.value = 1 - u;
    },
    [geo]
  );
}
let lastMove,
  lastState,
  spots = [],
  kick = 0;
export function clearStage() {
  clearVfxArt();
  clearParticles();
  lastMove = undefined;
  lastState = 'idle';
  kick = 0;
  point.intensity = flash.intensity = 0;
}
export function stepStage(root, move, state, u, phase, dt) {
  if (!dt) return kick;
  const at = root.position,
    c = color(phase === 3),
    final = phase === 3;
  const wind = state === 'windup',
    strike = state === 'strike';
  if (wind && lastMove !== move) {
    const life = Math.max(move.minWindup, move.windup * 0.76 * (final ? 0.78 : 0.86));
    chargeStorm(root, life, final);
    spots = [];
    if (move.shape === 'zones') {
      if (move.layout === 'ring') {
        for (let j = 0; j < 6; j++) spots.push(new V(2.25 * Math.cos((j * pi) / 3), 0.015, 2.25 * Math.sin((j * pi) / 3)));
      } else
        for (const [x, z] of [
          [0, 1.75],
          [-1.75, 1.75],
          [1.75, 1.75],
          [0, 3.5],
          [0, 0],
        ])
          spots.push(new V(x, 0.015, z));
      spots.forEach((p) => spawnGroundSeal(p, mandalaTex, c, { size: 1.9, spin: 1.4, life: life + 0.55 }));
    } else spawnGroundSeal(at.clone(), mandalaTex, c, { size: 2.55, life: life + 0.2, spin: -1.5 });
  }
  if (strike && lastState !== 'strike') {
    stormRelease(root, move.shape, final, !!move.innerRadius, move.duration);
    kick = 1;
    flash.color.setHex(c);
    flash.position.copy(at).add(new V(-0.8, 1.6, 1));
    flash.intensity = 13;
    switch (move.shape) {
      case 'zones':
        spots.forEach((spot, i) => {
          spawnCinematicBolt(spot, {
            glowColor: c,
            outerColor: c,
            life: 0.5 + i * 0.033,
            radius: i ? 0.033 : 0.053,
            branches: i ? 1 : 3,
            skyPortal: false,
            groundImpact: false,
            skyHeight: 29,
          });
          spray('streak', spot, c, 38, 3.9, 0.085, { life: 0.48, lift: 0.68, noFloor: true, color2: 0xffffff });
          shock(spot, 1.3, c);
        });
        break;
      case 'wave':
        for (let i = -2; i <= 2; i++) wave(at.clone(), i * move.spread, final, move.width);
        break;
      case 'arc':
        slash(at, !!move.innerRadius, c);
        shock(at, move.innerRadius ? 4 : 2.6, c);
        break;
      case 'charge':
        shock(at, 2, c);
        break;
    }
  }
  if (strike && move.shape === 'charge')
    spray('streak', at, c, 5, 2, 0.087, { life: 0.28, gravity: 0, noFloor: true, drift: new V(0, 0.26, -5) });
  lastMove = move;
  lastState = state;
  point.color.setHex(c);
  point.position.copy(at).add(new V(-0.8, 1, 1));
  point.intensity = wind ? 2.4 * u * u : 0;
  kick *= Math.exp(-dt * 11);
  flash.intensity *= Math.exp(-dt * 13);
  updateVfxArt(dt);
  updateParticles(dt);
  return kick;
}
