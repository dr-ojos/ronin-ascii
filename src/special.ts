// Two technique slots, each with its own charge: O spends the first, P the second. Raijin's bolts also serve
// the thunder oni. Every class starts with two techniques of its own (classes.ts); the lightning is won at the
// Templo del Rayo, the rest are taught at the temples for jade seals. The newer ones live in arts.ts.
import * as THREE from 'three';
import { scene } from './renderer';
import { canTargetEnemy, enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { sfx, panOf } from './sfx';
import { showMsg } from './hud';
import { dmgMult } from './upgrades';
import { clearFusions, startFusion, updateFusions } from './fusion-combat';
import { isFusion } from './fusion-techniques';
import { ribbons } from './special-ribbons';
import { specialDamage } from './special-damage';
import { releaseFlourish } from './technique-art';
import { spiritImpact } from './eteru-combat';
import { player, state } from './state';
import { clearBladeDance, startBladeDance, updateBladeDance } from './blade-dance';
import { clearFourFlames, startFourFlames, updateFourFlames } from './four-flames';
import { clearTechniqueWaves, startTechniqueWave, updateTechniqueWaves } from './technique-waves';
import { startingTechniques, SLOT_KEY, slotTechnique, TECHNIQUES, type Slot, type TechniqueId } from './techniques';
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
const STORM = 4.6;          // seconds the storm keeps rolling over you
const AFTERSHOCK = 1.3;     // when the second volley starts falling
const AFTER_BOLTS = 5;      // onis the second volley can strike
const FINALE = 3.75;        // the last, heaviest bolt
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
    outerColor: star ? 0x563aff : 0x3b6dff,
    skyHeight: 32,
    life: star ? .46 : .29,
    radius: star ? .026 + .008 * star : .021,
    branches: star ? 5 : 2,
    leaders: star > 0,
    groundImpact: true,
    skyPortal: star >= 1,
  });
  if (star) {
    spiritImpact(to,0,{id:'rayo',glow:0x5387ff,edge:0xeaffff},Math.min(1.45,star));
    flare(to, TECHNIQUES.rayo.color, { size: .62 * star, life: .32 });
    spray('streak', to, 0xeaffff, Math.round(18 * star), 9, .018,
      { gravity: 16, life: .58, drag: .97, color2: 0x60aaff });
    spray('glow', to, 0xbdefff, 15, 3.8, .09,
      { gravity: -1, life: .85, drag: .93, flutter: .85, color2: 0x5366f5 });
    const ground = new THREE.Vector3(to.x, surfaceY(to.x,to.z) + .3, to.z);
    spray('smoke', ground, 0x546784, 3, .85, .58,
      { gravity: -1.2, life: 1.55, drag: .95, grow: 1.3, jitter: .4, color2: 0x272b42 });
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
  sfx.technique(id, 'gather');
  pending.push({ t: GATHER, fn: () => {
    player.dancing = false;
    cast(id);
  } });
}

function cast(id: TechniqueId) {
  releaseFlourish(id,player.pos,player.face);
  if (id === 'tajos') { startBladeDance(); return; }
  if (isArt(id)) { startArt(id); return; }
  Object.assign(player, { combo: id === 'viento' || id === 'sutras' ? 0 : id === 'agua' ? 1 : 2, attackT: 0, attackDur: id === 'campana' ? 0.62 : 0.55,
    hitDone: true, invuln: Math.max(player.invuln, id === 'rayo' ? 0.8 : 0.48) });
  if (isFusion(id)) { startFusion(id); return; }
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
  .filter(t => canTargetEnemy(t.e) && t.d < RANGE).sort((a, b) => a.d - b.d).slice(0, max);

/** aviso then thunderbolt on one oni, `t` seconds from now */
function strikeOni(e: Enemy, t: number, o: { damage: number; stagger: number; knock: number; star: number; first?: boolean; finale?: boolean }) {
  // aviso: pulsing electric targeting seal + ionization beam on the oni, then the thunderbolt
  flare(e.g.position, TECHNIQUES.rayo.color, { pre: t, life: 0, size: .55, lift: 1.1 * e.scale, follow: true });
  spawnLightningTelegraph(e.g.position, t, TECHNIQUES.rayo.color);
  pending.push({ t, fn: () => {
    if (!enemies.includes(e) || !canTargetEnemy(e)) return;
    const p = e.g.position;
    ribbons('rayo', p, o.finale ? .93 : .54, (mesh, t) => {
      const r = (o.finale ? 1.6 : 1) * (1-(1-t)**7);
      mesh.scale.set(r, .3+1.4*(1-t), r);
      mesh.rotation.y = 2.7*t;
    });
    bolt(new THREE.Vector3(p.x, p.y + 1.1 * e.scale, p.z), o.star);
    if (o.finale) {
      // the last bolt is twin-forked: a second trunk lands beside the first
      bolt(new THREE.Vector3(p.x + rnd(-0.6, 0.6), p.y + 0.9 * e.scale, p.z + rnd(-0.6, 0.6)), 0.8);
      state.shake = Math.max(state.shake, 0.8);
    }
    specialDamage(e, o.damage * dmgMult(), 'rayo'); e.flash = 1; provoke(e);
    e.knock.set(p.x - player.pos.x, 0, p.z - player.pos.z).normalize().multiplyScalar((e.big ? 5 : 12) * o.knock);
    if (e.state !== 'return') staggerEnemy(e, o.stagger);
    crackle(e, o.finale ? 6 : 4);
    sfx.thunder(panOf(p.x, p.z), !!(o.first || o.finale));
    flashT = Math.max(flashT, o.first || o.finale ? 0.36 : 0.16);
    if (o.first) impactFlash(TECHNIQUES.rayo.color, .31);
    else if (o.finale) impactFlash(TECHNIQUES.rayo.color, .32);
    else impactFlash(TECHNIQUES.rayo.color, .095);
  } });
}

function castLightning() {
  state.hitStop = 0.12; state.shake = .38; flashT = .26;
  spawnStormCanopy(player.pos.clone(), STORM, TECHNIQUES.rayo.color);
  // Raijin's seal turns under your feet while the storm lasts
  spawnGroundSeal(player.pos, mandalaTex, TECHNIQUES.rayo.color, { life: STORM, size: 5.6, spin: .82, opacity: .49, follow: player.pos });
  spray('glow', player.pos.clone().setY(player.pos.y + 1), 0xdff0ff, 38, 5, .075, { gravity: 2, life: 1, drag: 0.94, color2: 0x6a9cff });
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
  // Return stroke. Pick fresh targets so reinforcements can be struck too.
  pending.push({ t: 2.18, fn: () => {
    inReach(3).forEach(({ e }, i) => strikeOni(e, .32 + i * .18,
      { damage: 3, stagger: .65, knock: .45, star: 1.1 }));
  } });
  // the finale: one heavy twin bolt on the nearest oni
  pending.push({ t: FINALE - 0.45, fn: () => {
    const near = inReach(1)[0];
    if (near) strikeOni(near.e, 0.45, { damage: 4, stagger: 1.6, knock: 1.3, star: 1.7, finale: true });
  } });
  // Ground bolts can also catch enemies entering the storm.
  const ambient = Math.max(3, 8 - targets.length);
  for (let i = 0; i < ambient; i++) pending.push({ t: i === 0 ? 0.08 : rnd(0.1, STORM - 0.5), fn: () => {
    const a = rnd(0, Math.PI * 2), r = rnd(3.5, 12), x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
    bolt(new THREE.Vector3(x, surfaceY(x, z), z), i === 0 && !targets.length ? 1.05 : Math.random() < 0.4 ? 0.7 : 0);
    for (const e of enemies) {
      const p = e.g.position;
      if (!canTargetEnemy(e) || Math.hypot(p.x-x,p.z-z) > 1.25+.4*e.scale) continue;
      specialDamage(e, 1.5*dmgMult(), 'rayo');
      e.flash = 1;
      provoke(e);
    }
    flashT = Math.max(flashT, 0.18);
    if (i === 0 && !targets.length) { sfx.thunder(0, true); impactFlash(TECHNIQUES.rayo.color, 0.42); }
    else sfx.technique('rayo', 'strike', panOf(x, z), .46);
  } });
  if (!targets.length) showMsg('el rayo cae sobre la tierra vacía', 1.2);
}

export function updateSpecial(dt: number) {
  if (state.playing && !state.dead) charge(dt / CHARGE_TIME);
  updateFusions(dt);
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
  flash.intensity = flashT > 0 ? 120 * flashT * (.9 + .1 * Math.cos(60 * flashT)) : 0;
}

export function resetSpecial() {
  const v = readVault();
  const { technique, technique2, learned } = startingTechniques(cls(), v);
  const learnedOrbs = (v.orbs ?? []).filter(o => ORB_ELEMENTS.includes(o));
  const rangedElement = v.rangedElement && learnedOrbs.includes(v.rangedElement) ? v.rangedElement : (learnedOrbs[0] ?? null);
  Object.assign(state, {
    special: 0, special2: 0,
    learnedOrbs, rangedElement, rangedCharges: rangedElement ? MAX_RANGED_CHARGES : 0, rangedCharge: 0,
    jade: v.jade ?? 0, technique, technique2, learnedTechniques: learned
  });
  clearSpecialEffects();
}

export function clearSpecialEffects() {
  clearFusions();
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
