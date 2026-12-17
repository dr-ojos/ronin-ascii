// Shared by the encounter and the choreography viewer. All event positions are visual only.
import * as T from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { addVfxProp, spawnMiniArc, spawnGroundSeal, mandalaTex, softGlowTex, vfxTime } from './vfx-art';
import { spray } from './particles';

const V = T.Vector3,
  blue = 0x37dfff,
  red = 0xff492b, violet = 0xb339ff;
const center = new V();
export function chargeStorm(root: T.Object3D, life: number, final: boolean, dark = false) {
  const tint = dark ? violet : final ? red : blue,
    scale = root.scale.x;
  const blade = root.getObjectByName('wezaemon-katana');
  if (!blade) return;
  const flare = tagMat(
    new T.SpriteMaterial({ map: softGlowTex, color: tint, depthWrite: false, blending: T.AdditiveBlending, transparent: true }),
    CLS.fx
  );
  const light = markCombatFx(new T.Sprite(flare));
  flare.opacity = 0;
  let last = -1;
  addVfxProp(light, [flare], life, (p) => {
    if (!root.parent || !root.visible) {
      p.life = 0;
      return;
    }
    const u = p.t / life;
    light.position.set(225, 1571, 0);
    blade.localToWorld(light.position);
    light.scale.setScalar(scale * (0.12 + 1.18 * u * u));
    flare.opacity = 0.18 + 0.53 * u;
    const index = Math.floor(u * 16);
    if (index === last) return;
    last = index;
    if (u < 0.28 || u > 0.91) return;
    center.copy(light.position);
    const theta = index * 2.4;
    const drift = new V(Math.sin(theta), 0.4 * Math.cos(theta * 2), Math.cos(theta)).multiplyScalar(scale * (1 - u * 0.72));
    const source = center.clone().add(drift);
    spray('streak', source, tint, 4, 0.35, 0.052 * scale, {
      life: 0.28,
      gravity: 0,
      jitter: 0.05,
      noFloor: true,
      drift: drift.multiplyScalar(-5),
      color2: 0xffffff,
    });
    if (index % 3 === 0) spawnMiniArc(source, center, 0xecffff, tint, { radius: 0.015 * scale, life: 0.12, spread: 0.09 * scale });
  });
}

// A pose is frozen in world space. It never moves with a later turn, nor can it be targeted.
function echo(root: T.Object3D, color: number) {
  const silhouette = new T.Group();
  const mat = tagMat(
    new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, blending: T.AdditiveBlending }),
    CLS.fx
  );
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.visible || !(o.material instanceof T.MeshStandardMaterial)) return;
    const m = new T.Mesh(o.geometry, mat);
    m.matrixAutoUpdate = false;
    m.matrix.copy(o.matrixWorld);
    silhouette.add(m);
  });
  addVfxProp(markCombatFx(silhouette), [mat], 0.235, (p) => {
    mat.opacity = 0.16 * (1 - p.t / p.life) ** 2;
  });
}

export function stormRelease(root: T.Object3D, shape: string, final: boolean, full: boolean, duration = 0.35, dark = false) {
  const tint = dark ? violet : final ? red : blue,
    scale = root.scale.x,
    at = root.position.clone();
  const waist = at.clone().add(new V(0, 0.93 * scale, 0));
  const yaw = root.rotation.y;
  if (shape === 'charge') {
    const previous = waist.clone();
    let last = -1;
    addVfxProp(new T.Group(), [], duration, (p) => {
      if (!root.parent || !root.visible) {
        p.life = 0;
        return;
      }
      const i = Math.floor((p.t * 5) / duration);
      if (i === last) return;
      last = i;
      const now = root.position.clone().add(new V(0, (0.6 + 0.08 * i) * scale, 0));
      if (i < 4) echo(root, tint);
      spawnMiniArc(previous, now, 0xeaffff, tint, {
        steps: 10,
        spread: 0.19 * scale,
        radius: 0.024 * scale,
        life: 0.19,
        fork: i % 2 === 0,
      });
      previous.copy(now);
    });
  } else if (shape === 'zones') {
    // Forks climb the silhouette while the rain is released on the marked ground.
    for (const sign of [-1, 1]) {
      const foot = at.clone().add(new V(sign * 0.57 * scale, 0.08, 0.13));
      spawnMiniArc(foot, waist.clone().add(new V(0, 1.65 * scale, 0)), 0xdbffff, tint, {
        steps: 15,
        spread: 0.35 * scale,
        radius: 0.023 * scale,
        life: 0.4,
        fork: true,
      });
    }
  } else {
    if (full) spawnGroundSeal(at, mandalaTex, tint, { size: 2.3 * scale, life: 0.86, spin: 3.8, opacity: 0.64 });
    for (let i = 0; i < 9; i++) {
      const a = yaw + (i / 8 - 0.5) * (full ? 5.78 : 2.8);
      const direction = new V(Math.sin(a), 0.14 * Math.sin(a * 4), Math.cos(a));
      const from = waist.clone().addScaledVector(direction, 0.7 * scale);
      spray('streak', from, tint, 6, 1.5 * scale, 0.075 * scale, {
        life: 0.34,
        gravity: 1,
        jitter: 0.18 * scale,
        color2: 0xf4ffff,
        drift: direction.multiplyScalar(4 * scale),
      });
    }
  }
}

// Each crescent has a swept volume, a white cutting edge and a fragmented
// wake. Bank is purely visual. The projectile centre stays on the AI lane.
const moonSheet = new T.PlaneGeometry(2, 2, 32, 8);
function moonMaterial(tint: number) {
  return tagMat(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      toneMapped: false,
      uniforms: { time: vfxTime, tint: { value: new T.Color(tint) } },
      vertexShader: `
      varying vec2 coord;
      void main(){
        coord=vec2(position.x,1.-uv.y);
        float x=coord.x,tail=coord.y;
        vec3 p=vec3(x,.22*x*x-.31*tail,.08-.55*x*x-1.18*tail);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform vec3 tint;
      uniform float time;
      varying vec2 coord;
      void main(){
        float x=coord.x,t=coord.y;
        float fin=1.-smoothstep(.7,1.,abs(x));
        float rim=exp(-abs(t-.068)*64.);
        float hair=abs(t-.21-.054*sin(x*14.+time*17.)-.028*sin(42.*x-time*43.));
        float flow=.5+.5*sin(95.*t+16.*x*x-36.*time);
        float stream=pow(max(0.,cos(22.*x+3.*t+time*6.)),14.);
        float wake=exp(-t*(5.+5.*x*x))*(.7+.4*flow+stream)+.57*exp(-hair*82.);
        gl_FragColor=vec4(vec3(rim*1.65)+tint*(rim+wake),fin*smoothstep(0.,.049,t)*(1.-t));
      }`,
    }),
    CLS.fx
  );
}
const moons = [moonMaterial(blue), moonMaterial(red), moonMaterial(violet)];
export function stormMoon(width: number, bank: number, final: boolean, dark = false) {
  const moon = new T.Mesh(moonSheet, moons[dark ? 2 : Number(final)]);
  moon.rotation.order = 'YXZ';
  moon.rotation.z = bank;
  moon.scale.set(width, 1, 1);
  const echo = new T.Mesh(moonSheet, moon.material);
  echo.rotation.z = -bank * 0.58;
  echo.position.set(0, 0.24, -0.24);
  echo.scale.set(0.74, 0.78, 0.78);
  moon.add(echo);
  return markCombatFx(moon);
}
