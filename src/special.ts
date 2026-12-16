// Two technique slots, each with its own charge: P spends the first, J the second. Raijin's bolts also serve
// the thunder oni. Every class starts with two techniques of its own (classes.ts); the lightning is won at the
// Templo del Rayo, the rest are taught at the temples for jade seals. The newer ones live in arts.ts.
import * as THREE from 'three';
import { scene } from './renderer';
import { enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { burst } from './fx';
import { sfx, panOf } from './sfx';
import { showMsg } from './hud';
import { dmgMult } from './upgrades';
import { specialDamage } from './special-damage';
import { player, state } from './state';
import { clearBladeDance, startBladeDance, updateBladeDance } from './blade-dance';
import { clearFourFlames, startFourFlames, updateFourFlames } from './four-flames';
import { clearTechniqueWaves, startTechniqueWave, updateTechniqueWaves } from './technique-waves';
import { SLOT_KEY, slotTechnique, TECHNIQUES, type Slot, type TechniqueId } from './techniques';
import { chargeAura, clearArts, isArt, startArt, updateArts } from './arts';
import { clearCinematic, impactFlash } from './cinematic';
import { announce, clearAnnouncements } from './announce';
import { rnd } from './utils';
import { clearFlares, flare, updateFlares } from './flare';
import { clearSutras, startSutras, updateSutras } from './sutra-shield';
import { clearFlyingSwords, startFlyingSwords, updateFlyingSwords } from './flying-swords';
import { clearSpectralClones, startSpectralClones, updateSpectralClones } from './spectral-clones';
import { chargeRanged, clearElementalOrbs, MAX_RANGED_CHARGES, ORB_ELEMENTS, updateElementalOrbs } from './elemental-orb';
import { chargeCompanionKill } from './companions';
import { clearVfxArt, mandalaTex, spawnCanopyArc, spawnCinematicBolt, spawnGroundSeal, spawnLightningTelegraph, spawnMiniArc, spawnStormCanopy, updateVfxArt } from './vfx-art';
import { clearParticles, spray, updateParticles } from './particles';
import { surfaceY } from './structures';
import type { Enemy } from './types';
import { cls } from './classes';
import { chargeMult } from './progression';
import { readVault } from './vault';

const CHARGE_TIME = 45;     // seconds to fill the charge from empty
const KILL_BONUS = 0.04;    // each kill fills this much more
const RANGE = 15;           // metres around you the lightning reaches
const MAX_BOLTS = 8;
const STORM = 3.4;          // seconds the storm keeps rolling over you
const AFTERSHOCK = 1.3;     // when the second volley starts falling
const AFTER_BOLTS = 5;      // onis the second volley can strike
const FINALE = 2.55;        // the last, heaviest bolt
const GATHER = 0.24;        // game seconds the power gathers (at full speed: the game never slows)

/** fill both charges (time passing, or a kill); each fills at the pace of its own technique's rank */
export function charge(amount: number) {
  for (const slot of [1, 2] as const) {
    const key = slot === 1 ? 'special' : 'special2';
    if (state[key] >= 1) continue;
    state[key] = Math.min(1, state[key] + amount * chargeMult(slotTechnique(slot)));
    if (state[key] >= 1) { sfx.chime(false); showMsg(`— ${TECHNIQUES[slotTechnique(slot)].name.toUpperCase()} —\nCarga lista · pulsa ${SLOT_KEY[slot]}`, 1.6); }
  }
}
export const chargeKill = () => { charge(KILL_BONUS); chargeRanged(0.12); chargeCompanionKill(); };

// ------------------------------------------------------------ bolts
const pending: { t: number; fn: () => void }[] = [];

/** a cinematic fractal lightning bolt from the sky to `to`, with storm rift, branches, ground shockwave & tendrils
 *  (also used by the thunder oni in enemy-ai.ts). `star`: Raijin's own bolts open a flare where they land. */
export function bolt(to: THREE.Vector3, star = 0) {
  spawnCinematicBolt(to, {
    coreColor: 0xffffff,
    glowColor: 0x8cc4ff,
    outerColor: 0x3b6dff,
    skyHeight: 32,
    life: star > 0 ? 0.78 : 0.58,
    radius: star > 0 ? 0.15 * Math.max(1, star * 0.85) : 0.12,
    branches: star > 0 ? 5 : 3,
    groundImpact: true,
    skyPortal: true,
  });
  burst(to.clone(), 0x9fd0ff, 58, 9.5, 0.22);
  burst(to.clone(), 0xffffff, 28, 6.2, 0.28);
  if (star) {
    flare(to, TECHNIQUES.rayo.color, { size: star, life: 0.55 });
    // white-hot sparks that bounce and skitter, a blue static haze, and smoke rising from the scorched ground
    spray('ember', to, 0xffffff, Math.round(60 * star), 11, 0.07, { gravity: 14, life: 1.1, drag: 0.97, color2: 0x8fc8ff });
    spray('glow', to, 0xbfe0ff, 30, 4, 0.18, { gravity: -0.5, life: 0.9, drag: 0.92, flutter: 1.2, color2: 0x4a7dff });
    const gy = surfaceY(to.x, to.z);
    spray('smoke', new THREE.Vector3(to.x, gy + 0.4, to.z), 0x262a33, 5, 1.2, 1.0, { gravity: -1.4, life: 2.4, drag: 0.94, grow: 1, jitter: 0.5, color2: 0x454b58 });
  }
}

/** electricity still crawling over an oni after the bolt: short arcs jumping across its body */
function crackle(e: Enemy, times = 4) {
  for (let k = 0; k < times; k++) pending.push({ t: 0.08 + k * rnd(0.12, 0.2), fn: () => {
    if (!enemies.includes(e)) return;
    const p = e.g.position, s = e.scale, h = 1.1 * s;
    const a = new THREE.Vector3(p.x + rnd(-0.5, 0.5) * s, p.y + rnd(0.2, 1.8) * s, p.z + rnd(-0.5, 0.5) * s);
    const b = new THREE.Vector3(p.x + rnd(-0.7, 0.7) * s, p.y + rnd(0.1, 2) * s, p.z + rnd(-0.7, 0.7) * s);
    spawnMiniArc(a, b, 0xffffff, 0x9fd0ff, { steps: 5, spread: 0.3 * s, radius: 0.035, life: 0.16, fork: Math.random() < 0.5 });
    spray('glow', new THREE.Vector3(p.x, p.y + h, p.z), 0xdff0ff, 6, 3, 0.09, { gravity: 6, life: 0.5, color2: 0x7ab0ff, jitter: 0.4 * s });
  } });
}

// a light that lights up the whole scene for an instant (always in the scene: no shader recompiles)
const flash = new THREE.PointLight(0xcfe0ff, 0, 60, 1);
scene.add(flash);
let flashT = 0;
/** light the sky for an instant */
export const skyFlash = (k = 0.25) => { flashT = Math.max(flashT, k); };

/** O (slot 1) or P (slot 2) pressed */
export function trySpecial(slot: Slot = 1) {
  if (!state.playing || state.dead || state.photo || state.menu) return;
  const key = slot === 1 ? 'special' : 'special2', id = slotTechnique(slot);
  if (state[key] < 1) { showMsg(`Cargando ${TECHNIQUES[id].name} · ${Math.floor(state[key] * 100)} %`, 1.2); return; }
  if (player.dancing) return;
  state[key] = 0;
  // the power gathers round you for an instant (no slow motion, no camera change), then the technique
  const t = TECHNIQUES[id];
  announce({ kind: 'skill', title: t.name, color: t.color, hold: 1.3 });
  showMsg('', 0.01);
  player.dancing = true;
  player.invuln = Math.max(player.invuln, GATHER + 0.7);
  Object.assign(player, { combo: 3, attackT: 0, attackDur: 1.2, hitDone: true });
  chargeAura(id, GATHER);
  sfx.taiko(0.7);
  pending.push({ t: GATHER, fn: () => {
    player.dancing = false;
    state.casting = id;   // its rank sets the damage (progression.ts)
    cast(id);
  } });
}

function cast(id: TechniqueId) {
  if (id === 'tajos') { startBladeDance(); return; }
  if (isArt(id)) { startArt(id); return; }
  Object.assign(player, { combo: id === 'viento' || id === 'sutras' ? 0 : id === 'agua' ? 1 : 2, attackT: 0, attackDur: id === 'campana' ? 0.62 : 0.55,
    hitDone: true, invuln: Math.max(player.invuln, id === 'rayo' ? 0.8 : 0.48) });
  if (id === 'sutras') { startSutras(); return; }
  if (id === 'espectros') { state.hitStop = 0.06; startSpectralClones(); return; }
  if (id === 'feijian') { state.hitStop = 0.06; startFlyingSwords(); return; }
  if (id !== 'rayo') {
    state.hitStop = 0.07;
    if (id === 'cuatroLlamas') startFourFlames();
    else startTechniqueWave(id);
    return;
  }
  castLightning();
}

/** the onis in reach, nearest first */
const inReach = (max: number) => enemies
  .map(e => ({ e, d: Math.hypot(e.g.position.x - player.pos.x, e.g.position.z - player.pos.z) }))
  .filter(t => t.d < RANGE).sort((a, b) => a.d - b.d).slice(0, max);

/** aviso then thunderbolt on one oni, `t` seconds from now */
function strikeOni(e: Enemy, t: number, o: { damage: number; stagger: number; knock: number; star: number; first?: boolean; finale?: boolean }) {
  // aviso: pulsing electric targeting seal + ionization beam on the oni, then the thunderbolt
  flare(e.g.position, TECHNIQUES.rayo.color, { pre: t, life: 0, lift: 1.1 * e.scale, follow: true });
  spawnLightningTelegraph(e.g.position, t, TECHNIQUES.rayo.color);
  pending.push({ t, fn: () => {
    if (!enemies.includes(e)) return;
    const p = e.g.position;
    bolt(new THREE.Vector3(p.x, p.y + 1.1 * e.scale, p.z), o.star);
    if (o.finale) {
      // the last bolt is twin-forked: a second trunk lands beside the first
      bolt(new THREE.Vector3(p.x + rnd(-0.6, 0.6), p.y + 0.9 * e.scale, p.z + rnd(-0.6, 0.6)), 0.8);
      state.shake = Math.max(state.shake, 0.8);
    }
    specialDamage(e, o.damage * dmgMult()); e.flash = 1; provoke(e);
    e.knock.set(p.x - player.pos.x, 0, p.z - player.pos.z).normalize().multiplyScalar((e.big ? 5 : 12) * o.knock);
    if (e.state !== 'return') staggerEnemy(e, o.stagger);
    crackle(e, o.finale ? 6 : 4);
    sfx.thunder(panOf(p.x, p.z), !!(o.first || o.finale));
    flashT = Math.max(flashT, o.first || o.finale ? 0.55 : 0.3);
    if (o.first) impactFlash(TECHNIQUES.rayo.color, 0.58);
    else if (o.finale) impactFlash(TECHNIQUES.rayo.color, 0.5);
    else impactFlash(TECHNIQUES.rayo.color, 0.22);
  } });
}

function castLightning() {
  state.hitStop = 0.12; state.shake = 0.9; flashT = 0.65;
  spawnStormCanopy(player.pos.clone(), STORM, TECHNIQUES.rayo.color);
  // Raijin's seal turns under your feet while the storm lasts
  spawnGroundSeal(player.pos, mandalaTex, TECHNIQUES.rayo.color, { life: STORM, size: 8, spin: 1.1, opacity: 0.7, follow: player.pos });
  spray('glow', player.pos.clone().setY(player.pos.y + 1), 0xdff0ff, 70, 7, 0.12, { gravity: 2, life: 1, drag: 0.94, color2: 0x6a9cff });
  // sheet lightning crawls across the clouds the whole time
  for (let t = 0.1; t < STORM - 0.4; t += rnd(0.1, 0.22)) pending.push({ t, fn: () => {
    spawnCanopyArc(player.pos, 0x9fd0ff);
    if (Math.random() < 0.35) skyFlash(0.12);
  } });

  // first volley: every oni in reach, one after another
  const targets = inReach(MAX_BOLTS);
  targets.forEach(({ e }, i) => strikeOni(e, 0.22 + i * 0.12, { damage: 6, stagger: 1.4, knock: 1, star: 1.25, first: i === 0 }));
  // aftershock: the storm strikes again whoever is in reach by then
  pending.push({ t: AFTERSHOCK - 0.3, fn: () => {
    inReach(AFTER_BOLTS).forEach(({ e }, i) => strikeOni(e, 0.3 + i * 0.16, { damage: 2.5, stagger: 0.8, knock: 0.5, star: 0.95 }));
  } });
  // the finale: one heavy twin bolt on the nearest oni
  pending.push({ t: FINALE - 0.45, fn: () => {
    const near = inReach(1)[0];
    if (near) strikeOni(near.e, 0.45, { damage: 4, stagger: 1.6, knock: 1.3, star: 1.7, finale: true });
  } });
  // more bolts crash around you all through the storm, for show (more if nobody is near)
  const ambient = Math.max(6, 11 - targets.length);
  for (let i = 0; i < ambient; i++) pending.push({ t: i === 0 ? 0.08 : rnd(0.1, STORM - 0.5), fn: () => {
    const a = rnd(0, Math.PI * 2), r = rnd(3.5, 12), x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
    bolt(new THREE.Vector3(x, surfaceY(x, z), z), i === 0 && !targets.length ? 1.05 : Math.random() < 0.4 ? 0.7 : 0);
    flashT = Math.max(flashT, 0.18);
    if (i === 0 && !targets.length) { sfx.thunder(0, true); impactFlash(TECHNIQUES.rayo.color, 0.42); }
    else if (Math.random() < 0.5) sfx.thunder(panOf(x, z), false);
  } });
  if (!targets.length) showMsg('el rayo cae sobre la tierra vacía', 1.2);
}

export function updateSpecial(dt: number) {
  if (state.playing && !state.dead) charge(dt / CHARGE_TIME);
  updateBladeDance(dt);
  updateTechniqueWaves(dt);
  updateFourFlames(dt);
  updateFlares(dt);
  updateSutras(dt);
  updateFlyingSwords(dt);
  updateSpectralClones(dt);
  updateElementalOrbs(dt);
  updateArts(dt);
  updateVfxArt(dt);
  updateParticles(dt);
  for (let i = pending.length - 1; i >= 0; i--) { const p = pending[i]; if ((p.t -= dt) <= 0) { pending.splice(i, 1); p.fn(); } }
  flashT = Math.max(0, flashT - dt);
  flash.position.set(player.pos.x, player.pos.y + 14, player.pos.z);
  flash.intensity = flashT > 0 ? 150 * flashT * (Math.random() < 0.72 ? 1 : 0.38) : 0;
}

export function resetSpecial() {
  // the class's own two techniques, Clones Espectrales, and every one already learnt (vault.ts)
  const start = cls().technique, start2 = cls().technique2, v = readVault();
  const base: TechniqueId[] = [...new Set<TechniqueId>([start, start2, 'espectros'])];
  const learned = [...base, ...v.techniques.filter(t => !base.includes(t) && t in TECHNIQUES)];
  const technique = v.technique && learned.includes(v.technique) ? v.technique : start;
  let technique2 = v.technique2 && learned.includes(v.technique2) ? v.technique2 : start2;
  if (technique2 === technique) technique2 = technique === start2 ? start : start2;
  const learnedOrbs = (v.orbs ?? []).filter(o => ORB_ELEMENTS.includes(o));
  const rangedElement = v.rangedElement && learnedOrbs.includes(v.rangedElement) ? v.rangedElement : (learnedOrbs[0] ?? null);
  Object.assign(state, {
    special: 0, special2: 0,
    learnedOrbs, rangedElement, rangedCharges: rangedElement ? MAX_RANGED_CHARGES : 0, rangedCharge: 0,
    jade: v.jade ?? 0, technique, technique2, casting: technique, learnedTechniques: learned
  });
  clearArts();
  clearVfxArt();
  clearElementalOrbs();
  clearCinematic(); clearAnnouncements();
  clearSutras();
  clearFlyingSwords();
  clearSpectralClones();
  clearBladeDance();
  clearTechniqueWaves();
  clearFourFlames();
  clearFlares();
  clearParticles();
  pending.length = 0;
  flashT = flash.intensity = 0;
}
