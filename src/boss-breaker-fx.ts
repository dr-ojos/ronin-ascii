// The art of a boss's Ruptura (boss-breaker.ts): the beat it gathers itself under your blows, and the
// burst that throws you off it. Built from the same shader kit as the boss attacks (vfx-art.ts):
//  - the gather: the danger circle drawn on the ground at the burst's reach, a Fresnel shell that
//    implodes onto its chest, motes of its colour sucked in, a light swelling on it
//  - the burst: an anamorphic flash, a dome of energy thrown out, two shock fronts at different speeds,
//    a column of light, the ground fractured under it, sparks, dust and its element's own particles
// Nothing here applies damage or moves anyone.
import { elementalFront } from './elemental-front';
import { hasElementalCounter } from './phase-counter';
import { warningDisc } from './ground-warning';
import { FRONT_TIME, shockFront } from './brood-counter';
import * as THREE from 'three';
import { markCombatFx, tagMat, CLS } from './materials';
import { addVfxProp, anamorphicFlareTex, makeEnergyPillarMat, makeFresnelShellMat, makeShockRingMat, spawnGroundTendrils } from './vfx-art';
import { shidenWindupFx, type Palette } from './shiden-fx';
import { impactScar } from './impact-art';
import { spray, type ParticleKind } from './particles';
import { addLight, removeLights } from './lights';
import { impactFlash } from './cinematic';
import { cameraKick, cameraPunch } from './hit-feel';
import { surfaceY } from './structures';
import { surfaceGlyphs } from './surface-glyphs';
import { quality } from './quality';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import type { ElementInk } from './melee-elements';
import type { Enemy } from './types';

const PLANE = new THREE.PlaneGeometry(2, 2);
const SPHERE = new THREE.SphereGeometry(1, 36, 22);
const PILLAR = new THREE.CylinderGeometry(0.48, 1, 1, 28, 1, true).translate(0, 0.5, 0);
const _at = new THREE.Vector3();

const SPARK: Record<ElementInk['id'], ParticleKind> = { fuego: 'ember', agua: 'vapor', hielo: 'vapor', viento: 'petal', rayo: 'jinGlyph' };

function palette(ink: ElementInk): Palette {
  return { core: ink.edge, mid: ink.glow, edge: new THREE.Color(ink.glow).multiplyScalar(0.55).getHex(), spark: 'glow' };
}
const chestY = (en: Enemy) => en.g.position.y + Math.min(1.85, en.scale * 0.94);

/** The tell: `progress` runs 0..1 over the gather, `alive` turns false when it bursts or is cut short. */
export function breakerCharge(en: Enemy, ink: ElementInk, radius: number, progress: () => number, alive: () => boolean) {
  const sc = Math.min(en.scale, 2.6), low = quality === 'baja';
  shidenWindupFx(palette(ink), {
    at: () => en.g.position, yaw: () => en.g.rotation.y, scale: sc, progress, alive,
    ring: Math.min(4.8, radius * 0.8), motes: low ? 50 : 150, glintAt: 1, glint: 0
  });

  // The full reach gradually fills beneath the gathering light.
  const warn = warningDisc(ink.glow);
  warn.scale.setScalar(radius);
  addVfxProp(warn, [warn.material], 4, p => {
    if (!alive()) { p.life = p.t; return; }
    const k = Math.min(1, progress()), at = en.g.position;
    warn.position.set(at.x, surfaceY(at.x, at.z) + 0.12, at.z);
    warn.material.opacity = .06 + .10 * THREE.MathUtils.smoothstep(k, 0, 1);
  });

  // a shell of its power collapsing onto its chest
  const shellMat = makeFresnelShellMat(ink.edge, ink.glow, 0.2, 1.7);
  const shell = markCombatFx(new THREE.Mesh(SPHERE, shellMat));
  addVfxProp(shell, [shellMat], 4, p => {
    if (!alive()) { p.life = p.t; return; }
    const k = Math.min(1, progress()), at = en.g.position;
    shell.position.set(at.x, chestY(en), at.z);
    shell.scale.setScalar(Math.max(0.5 * sc, radius * 0.85 * (1 - 0.82 * k * k)));
    shell.rotation.y += 0.04;
    shellMat.uniforms.uOpacity.value = 0.15 + 0.85 * k * k;
  });

  const light = addLight({ x: 0, y: 0, z: 0, color: ink.glow, intensity: 0, distance: radius * 2.4, decay: 1.5, owner: shell, flicker: 0.4 });
  const glowProp = addVfxProp(new THREE.Object3D(), [], 4, p => {
    if (!alive()) { p.life = p.t; return; }
    const k = Math.min(1, progress()), at = en.g.position;
    light.x = at.x; light.y = chestY(en); light.z = at.z;
    light.intensity = 45 * k * k;
    // the ground under it starts to give: grit thrown up at the edge of the circle
    if (!low && Math.random() < 0.5 + k) {
      const a = Math.random() * Math.PI * 2;
      _at.set(at.x + Math.sin(a) * radius * 0.9, 0, at.z + Math.cos(a) * radius * 0.9);
      _at.y = surfaceY(_at.x, _at.z) + 0.05;
      spray('streak', _at, ink.edge, 1, 2.2 + 3 * k, 0.03, { gravity: 9, life: 0.4, lift: 1.4, color2: ink.glow });
    }
  });
  glowProp.cleanup = () => removeLights(shell);
  sfx.orbCharge(ink.id === 'hielo' || ink.id === 'agua' ? 'agua' : ink.id === 'rayo' ? 'rayo' : ink.id === 'viento' ? 'viento' : 'fuego');
}

/** The burst itself, at its feet, reaching `radius`. */
export function breakerBurst(en: Enemy, ink: ElementInk, radius: number) {
  const at = en.g.position, gy = surfaceY(at.x, at.z), cy = chestY(en), sc = Math.min(en.scale, 2.6);
  const low = quality === 'baja';

  const elemental = hasElementalCounter(en.kind);
  const hybrid = () => elemental && surfaceGlyphs.uActorAscii.value > .5;
  if (elemental) elementalFront(en, ink, radius);

  // 1. the flash: a white-hot anamorphic flare on its chest and the screen washed in its colour
  const flareMat = tagMat(new THREE.SpriteMaterial({ map: anamorphicFlareTex, color: ink.edge, transparent: true,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }), CLS.fx);
  const flare = markCombatFx(new THREE.Sprite(flareMat));
  flare.position.set(at.x, cy, at.z);
  addVfxProp(flare, [flareMat], 0.34, p => {
    const u = p.t / p.life;
    flare.scale.set((7 + 9 * u) * sc, (3.2 + 2 * u) * sc, 1);
    flareMat.opacity = (1 - u) ** 1.6 * (hybrid() ? .28 : 1);
  });

  // 2. a dome of its power thrown out to the edge of the burst
  const domeMat = makeFresnelShellMat(ink.edge, ink.glow, 0.95, 1.5);
  const dome = markCombatFx(new THREE.Mesh(SPHERE, domeMat));
  dome.position.set(at.x, gy, at.z);
  addVfxProp(dome, [domeMat], 0.44, p => {
    const u = p.t / p.life, e = 1 - (1 - u) ** 3;
    dome.scale.set(radius * (0.25 + 0.85 * e), radius * (0.2 + 0.55 * e), radius * (0.25 + 0.85 * e));
    domeMat.uniforms.uOpacity.value = (hybrid() ? .08 : elemental ? .38 : .95) * (1 - u) ** 1.5;
  });

  // 3. two shock fronts on the ground: a fast white one and a wide one in its colour
  const ring = (core: number, outer: number, o: number, reach: number, life: number) => {
    const mat = makeShockRingMat(core, outer, o);
    const m = markCombatFx(new THREE.Mesh(PLANE, mat));
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, gy + 0.14, at.z);
    addVfxProp(m, [mat], life, p => {
      const u = p.t / p.life;
      m.scale.setScalar(0.5 + (reach / 0.89) * shockFront(u));
      const gain = hybrid() ? .114 : 1.2;
      mat.uniforms.uOpacity.value = o * gain * (1 - u * u);
    });
  };
  ring(0xffffff, ink.edge, 1, radius * 1.08, FRONT_TIME);
  if (!elemental) ring(ink.edge, ink.glow, 0.8, radius * 1.75, 0.78);

  // 4. a column of light out of it, squeezing thin as it fades
  const pillarMat = makeEnergyPillarMat(ink.edge, ink.glow, 0.95);
  const pillar = markCombatFx(new THREE.Mesh(PILLAR, pillarMat));
  pillar.position.set(at.x, gy, at.z);
  addVfxProp(pillar, [pillarMat], 0.55, p => {
    const u = p.t / p.life, w = (1.5 - 1.2 * u) * sc;
    pillar.scale.set(w, (4 + 8 * Math.min(1, u * 4)) * sc, w);
    pillarMat.uniforms.uOpacity.value = (hybrid() ? .2 : .95) * (1 - u) ** 1.2;
  });

  // 5. the ground broken under it, lit from inside while it cools
  const scar = impactScar(new THREE.Vector3(at.x, gy + 0.12, at.z), radius * 0.62, ink.id === 'rayo', ink);
  const light = addLight({ x: at.x, y: gy + 1.4, z: at.z, color: ink.glow, intensity: 0, distance: radius * 3, decay: 1.5, owner: scar });
  addVfxProp(scar, [scar.material], 1.7, p => {
    scar.material.uniforms.progress.value = p.t / p.life;
    light.intensity = 95 * Math.exp(-6 * p.t);
  }, [scar.geometry]).cleanup = () => removeLights(scar);

  // 6. sparks, its element's own particles, and dust rolling out along the ground
  _at.set(at.x, gy + 0.6, at.z);
  spray('streak', _at, ink.edge, low ? 60 : 170, 19, 0.04, { gravity: 14, drag: 0.974, life: 0.95, color2: ink.glow, jitter: 0.5, lift: 0.5 });
  spray('glow', _at.setY(cy), ink.glow, low ? 18 : 46, 9, 0.12, { gravity: 2, drag: 0.95, life: 0.7, color2: ink.edge, jitter: 0.4 });
  spray(SPARK[ink.id], _at, ink.glow, low ? 20 : 60, 8, ink.id === 'rayo' ? 0.16 : 0.12,
    { gravity: ink.id === 'fuego' ? -1.5 : 3, life: 1.6, drag: 0.94, flutter: 0.8, color2: ink.edge, jitter: 0.8 });
  if (!low && (!elemental || ink.id === 'fuego')) for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    _at.set(at.x + Math.sin(a) * radius * 0.35, gy + 0.15, at.z + Math.cos(a) * radius * 0.35);
    spray('smoke', _at, 0x8a7a6c, 1, 0.5, 0.55, { gravity: -0.4, life: 1.5, grow: 1.6, drag: 0.93,
      drift: new THREE.Vector3(Math.sin(a) * 7, 0.6, Math.cos(a) * 7) });
  }
  if (ink.id === 'rayo') spawnGroundTendrils(new THREE.Vector3(at.x, gy, at.z), 0xffffff, ink.glow, low ? 3 : 7, radius);

  // 7. the weight of it: a freeze, the camera thrown back from it, drums and a roar
  impactFlash(ink.glow, 0.42);
  state.hitStop = Math.max(state.hitStop, 0.11);
  state.shake = Math.max(state.shake, 0.85);
  cameraPunch(-6);
  cameraKick(player.pos.x - at.x, player.pos.z - at.z, 7);
  const pan = panOf(at.x, at.z);
  sfx.taiko(1.5);
  sfx.roar({ big: true, pan });
  if (!elemental || ink.id === 'hielo') sfx.crystalShatter(pan);
  else sfx.orbHit(ink.id, pan);
}

/** While its armour holds after a Ruptura: motes of its colour slide off it, so you can read it. */
export function breakerArmor(en: Enemy, ink: ElementInk) {
  const sc = Math.min(en.scale, 2.6), a = Math.random() * Math.PI * 2, at = en.g.position;
  _at.set(at.x + Math.sin(a) * 0.55 * sc, at.y + (0.4 + Math.random() * 1.6) * sc, at.z + Math.cos(a) * 0.55 * sc);
  spray('glow', _at, ink.edge, 1, 0.6, 0.07, { gravity: -1.2, life: 0.45, drag: 0.95, color2: ink.glow, noFloor: true });
}
