// Ki: inner energy that builds up as you fight (every cut you land, every blow you take) or as you focus it
// by holding Z while standing still. Once the bar is full, press Z (or let go of it) to unleash it:
// for KI_BURST seconds every attack hits KI_POWER times harder (upgrades.ts dmgMult) and a golden aura burns around you.
import * as THREE from 'three';
import { burst, impactRing } from './fx';
import { showMsg } from './hud';
import { sfx } from './sfx';
import { skyFlash } from './special';
import { enemies } from './enemies';
import { scene } from './renderer';
import { CLS, markCombatFx, tagMat } from './materials';
import { makeEnergyPillarMat, softGlowTex } from './vfx-art';
import { KI_POWER } from './upgrades';
import { keys, player, state } from './state';

export const KI_BURST = 6;            // seconds of power
const FOCUS_RATE = 1 / 5;             // holding Z fills an empty bar in 5 s
const PER_HIT = 0.025;                // each oni you cut
const PER_HURT = 0.6;                 // ...times the share of your life a blow takes
const PUSH_R = 6;                     // unleashing throws back every oni this close

const CHARGE_CORE = 0x9fe8ff, CHARGE_OUTER = 0x3d8bff;
const BURST_CORE = 0xfff4c2, BURST_OUTER = 0xffa020;

let aura: { group: THREE.Group; shell: THREE.Mesh; mat: THREE.ShaderMaterial; glow: THREE.Sprite; glowMat: THREE.SpriteMaterial } | null = null;
let auraK = 0, sparkT = 0, toldFull = false;
const tmp = new THREE.Vector3();

export const kiFull = () => state.ki >= 1 && state.kiT <= 0;
/** Preserve the final second's flicker on the fine particles too. */
export const kiAuraLight = () => aura?.group.visible ? aura.mat.uniforms.uOpacity.value as number : 0;
export const kiActive = () => state.kiT > 0;

/** combat feeds the bar (nothing while the power is already burning) */
export function addKi(n: number) {
  if (state.kiT > 0 || state.dead || n <= 0) return;
  state.ki = Math.min(1, state.ki + n);
  if (state.ki >= 1 && !toldFull) {
    toldFull = true;
    showMsg('Ki al máximo · Z para liberarlo', 1.8);
    sfx.chime(false);
  }
}
export const kiFromHit = (crit: boolean) => addKi(PER_HIT * (crit ? 2 : 1));
export const kiFromHurt = (dmg: number) => addKi(PER_HURT * dmg / Math.max(1, player.maxHp));

/** Z pressed: unleash a full bar right away; otherwise holding it focuses (updateKi) */
export function pressKi() {
  if (!state.playing || state.dead || state.menu || state.photo) return;
  if (kiFull()) unleash();
}
/** Z let go: a bar you have just focused to the top bursts out */
export function releaseKi() {
  const was = state.kiCharging;
  state.kiCharging = false;
  if (was && kiFull()) unleash();
}

function unleash() {
  state.ki = 0; state.kiT = KI_BURST; state.kiCharging = false; toldFull = false;
  tmp.set(player.pos.x, player.pos.y + 1.1, player.pos.z);
  burst(tmp, BURST_OUTER, 140, 9, 0.18); burst(tmp, 0xffffff, 60, 5, 0.12);
  impactRing(player.pos, BURST_OUTER, 8); impactRing(player.pos, 0xffffff, 4.5);
  skyFlash(0.4); state.shake = Math.max(state.shake, 0.8); state.hitStop = 0.12;
  sfx.thunder(0, false); sfx.taiko(1.2);
  // the release itself throws the oni around you back
  for (const en of enemies) {
    if (en.hp <= 0) continue;
    tmp.subVectors(en.g.position, player.pos); tmp.y = 0;
    const d = tmp.length();
    if (d > PUSH_R || d < 0.01) continue;
    en.knock.copy(tmp.normalize()).multiplyScalar((en.big ? 5 : 14) * (1 - d / PUSH_R * 0.5));
    en.flash = 1;
  }
  showMsg(`Ki activo · Poder ×${KI_POWER} durante ${KI_BURST} s`, 2);
}

/** can the ronin focus right now? (still, on the ground, not cutting, dodging or dancing) */
function canFocus() {
  return state.playing && !state.dead && !state.menu && !state.photo && state.kiT <= 0
    && player.stunT <= 0 && player.attackT < 0 && player.dashT <= 0 && !player.dancing && player.jumpY <= 0.02;
}

function buildAura() {
  const group = new THREE.Group();
  const mat = makeEnergyPillarMat(CHARGE_CORE, CHARGE_OUTER, 0);
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 2.8, 24, 1, true), mat);
  shell.position.y = 1.25; group.add(shell);
  const glowMat = tagMat(new THREE.SpriteMaterial({
    map: softGlowTex, color: CHARGE_OUTER, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  }), CLS.fx);
  const glow = new THREE.Sprite(glowMat); glow.position.y = 1.1; glow.scale.setScalar(3.2); group.add(glow);
  group.visible = false;
  scene.add(markCombatFx(group));
  return { group, shell, mat, glow, glowMat };
}

export function kiPrograms() {
  aura ??= buildAura();
  return [aura.shell, aura.glow];
}

export function updateKi(dt: number) {
  // focusing: hold Z, stand still and the bar climbs
  state.kiCharging = !!keys.KeyZ && canFocus();
  if (state.kiCharging && state.ki < 1) addKi(FOCUS_RATE * dt);
  if (state.kiT > 0) state.kiT = Math.max(0, state.kiT - dt);

  // the aura: blue and growing while you focus, gold and roaring while the power burns
  if (!aura) aura = buildAura();
  const burning = state.kiT > 0;
  const want = burning ? 1 : state.kiCharging ? 0.35 + 0.5 * state.ki : state.ki >= 1 ? 0.22 : 0;
  auraK += (want - auraK) * Math.min(1, dt * 8);
  aura.group.visible = auraK > 0.01 && !state.dead;
  if (!aura.group.visible) return;
  // In Mixto the fine glyphs on the avatar carry this colour and its wake.
  aura.shell.visible = state.viewMode !== 'hybrid';
  const pulse = 0.85 + 0.15 * Math.sin(state.time * (burning ? 14 : 8));
  // the last second flickers: the power is about to fade
  const fading = burning && state.kiT < 1 ? (Math.floor(state.time * 16) % 2 ? 0.45 : 1) : 1;
  aura.mat.uniforms.uCore.value.set(burning ? BURST_CORE : CHARGE_CORE);
  aura.mat.uniforms.uOuter.value.set(burning ? BURST_OUTER : CHARGE_OUTER);
  aura.mat.uniforms.uOpacity.value = 0.85 * auraK * pulse * fading;
  aura.glowMat.color.set(burning ? BURST_OUTER : CHARGE_OUTER);
  aura.glowMat.opacity = (state.viewMode === 'hybrid' ? .075 : .55) * auraK * pulse * fading;
  aura.group.position.copy(player.pos);
  aura.shell.scale.set(1 + 0.08 * Math.sin(state.time * 11), 1, 1 + 0.08 * Math.cos(state.time * 11));
  aura.shell.rotation.y += dt * 3;
  aura.glow.scale.setScalar((burning ? 3.8 : 2.8) * (0.9 + 0.2 * auraK) * pulse);
  // embers rising off the warrior
  if (state.viewMode !== 'hybrid' && (sparkT -= dt) <= 0 && (burning || state.kiCharging)) {
    sparkT = burning ? 0.06 : 0.1;
    const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.4;
    tmp.set(player.pos.x + Math.cos(a) * r, player.pos.y + 0.2 + Math.random() * 1.4, player.pos.z + Math.sin(a) * r);
    burst(tmp, burning ? BURST_OUTER : CHARGE_OUTER, burning ? 4 : 3, 1.8, 0.1);
  }
}

export function resetKi() {
  state.ki = 0; state.kiT = 0; state.kiCharging = false; toldFull = false; auraK = 0;
  if (aura) aura.group.visible = false;
}
