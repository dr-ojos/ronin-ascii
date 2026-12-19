// The newer techniques, staged like film shots. Every class has a second one of its own, in the second slot from the first run:
//   Iaijutsu del Relámpago  three passes over the same line, one discharge on sheathing
//   Rueda del Dharma (sōhei)        a golden dharma wheel rises behind him, the staff spins and drags the onis in
//   Palma del Buda (xiákè)          a mandala opens in the sky and a golden palm crashes down through it
//   Lluvia de Flechas (hwarang)     a fan of arrows goes up, a ring opens above the onis and the sky rains arrows
// More are taught at the temples for jade seals, including
//   Ojo del Tifón (Viento)          a tornado full of stones and leaves walks ahead and bursts at the end
//   Lluvia de Meteoros (Brasas)     a burning rift opens above you and stones of fire fall from it
//   Aliento Glacial (Marea)         a freezing breath: ice spikes rise, the onis are locked in crystal, then it shatters
//   Grieta del Trueno (Rayo)        a glowing crack races over the ground, fangs of rock and sparks burst from it
// The gathering before each one (chargeAura) is in special.ts, the flashes in cinematic.ts, the title card in announce.ts.
// Damage and follow-up hits retain the technique's rank.
import * as THREE from 'three';
import { corolla, cutWake, cyclone, faultRocks, quills, thunderSeam, thunderMark } from './technique-shapes';
import { gilded, preserveInk, strokeMaterial } from './technique-finish';
import { camera, scene } from './renderer';
import { frostCluster, frostMaterial, frozenGround } from './impact-art';
import { sam } from './avatar';
import { canTargetEnemy, enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { spiritCut, spiritImpact } from './eteru-combat';
import { fragments, gathering } from './technique-art';
import { burst, dashGhost, dashRing } from './fx';
import { flare } from './flare';
import { sparkBurst } from './katana-fx';
import { CLS, markCombatFx, tagMat } from './materials';
import { advanceIai, iaiContact, iaiPass, IAI_DURATION, IAI_TIME } from './iai-motion';
import { collide, roofBelow } from './physics';
import { panOf, sfx } from './sfx';
import { ribbons } from './special-ribbons';
import { specialDamage } from './special-damage';
import { player, state } from './state';
import { surfaceY } from './structures';
import { TECHNIQUES, type TechniqueId } from './techniques';
import type { Enemy } from './types';
import { dmgMult } from './upgrades';
import { rnd } from './utils';
import { impactFlash, screenSlash } from './cinematic';
import {
  makeCrescentSlashMat, makeEnergyPillarMat, makeFireBladeMat, makeFresnelShellMat,
  makeShockRingMat, makeStormPortalMat, makeVolumetricBeamMat, makeVortexFunnelMat,
  fissureTex, frostTex, mandalaTex, scorchTex, spawnGroundSeal, spawnMiniArc, spawnCinematicBolt,
} from './vfx-art';
import { spray } from './particles';

const arts = {
  iai: startIai, rueda: startRueda, palma: startPalma, flechas: startFlechas,
  tornado: startTornado, meteoro: startMeteoro, hielo: startHielo, tierra: startTierra,
  guadanas: startScythes, aliento: startBreath, geiser: startGeysers, cadena: startChain, prision: startPrison
};
export type ArtId = keyof typeof arts;
export const isArt = (id: TechniqueId): id is ArtId => Object.hasOwn(arts,id);
const color = (id: ArtId) => TECHNIQUES[id].color;
type V3 = THREE.Vector3;

// ------------------------------------------------------------ shared pieces
const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE_2 = new THREE.PlaneGeometry(2, 2);
const TORUS = new THREE.TorusGeometry(1, 0.07, 8, 36);
const ROCK = new THREE.IcosahedronGeometry(1, 0);
const ICE = new THREE.OctahedronGeometry(1, 0);
const FANG = faultRocks();
const strata = preserveInk(tagMat(new THREE.MeshBasicMaterial({
  vertexColors: true, side: THREE.DoubleSide, toneMapped: false
}), CLS.fx), .106);
const DRAW = cutWake(true), SEAM = thunderSeam(), MARK = thunderMark();
// Narrow the lightning at both endpoints so the sheath leaves a tapered edge.
const IAI_BEAM = new THREE.LatheGeometry(Array.from({length:25}, (_,i) =>
  new THREE.Vector2(.5*Math.sin(i*Math.PI/24)**.68, i/24-.5)), 10).rotateX(Math.PI/2);
const IAI_INK = {id:'rayo', glow:0x297aff, edge:0xffecad} as const;
const VORTEX = cyclone();
const LOTUS = corolla(8, 0xff6f13, 0xffbc35, 0xfff6af);
const DHARMA = corolla(8, 0x7e220b, 0xe56a0b, 0xffe499).rotateX(Math.PI / 2);
const FLETCHING = quills();
const ARROW_BLOOM = corolla(5, 0xde1260, 0xff78a2, 0xffd0e3);
const ARROWHEAD = new THREE.OctahedronGeometry(1);
const DOME = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
const COLUMN = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
const BEAM_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true).rotateX(Math.PI / 2);
const FUNNEL = new THREE.CylinderGeometry(2.6, 0.45, 5.8, 28, 1, true);
const METEOR_TRAILS = (() => {
  const shards: number[] = [];
  const v = new THREE.Vector3(), p = ROCK.attributes.position;
  for (let i = 0; i < 18; i++) {
    const r = .86+.54*Math.sin(i*4.1)**2;
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p,j);
      shards.push(v.x*.075 + r*Math.sin(i*2.4),v.y*.054 + r*Math.cos(i*2.4),v.z*(.17+.46*Math.sin(i)**2)-i*.36);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(shards,3));
})();
const REENTRY_CONE = new THREE.ConeGeometry(1.4, 3.6, 20, 1, true).rotateX(Math.PI / 2);
const CAPSULE = new THREE.CapsuleGeometry(0.5, 1.0, 6, 12);
const SPHERE_HI = new THREE.SphereGeometry(1, 16, 12);
const stone = tagMat(new THREE.MeshStandardMaterial({ color: 0x80705c, roughness: 0.95, flatShading: true }), CLS.ground);
const glow = (c: THREE.ColorRepresentation, opacity = 1) => tagMat(new THREE.MeshBasicMaterial({
  color: c, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), CLS.fx);
/** glow materials that never fade (debris, trails, arrows): shared, faded by scale instead */
const sharedGlow = new Map<string, THREE.MeshBasicMaterial>();
const fixedGlow = (c: number, opacity = 1) => {
  const key = `${c}:${opacity}`;
  let m = sharedGlow.get(key);
  if (!m) { m = glow(c, opacity); sharedGlow.set(key, m); }
  return m;
};

// one light for the big moments, always in the scene (adding lights later would recompile every shader)
const light = new THREE.PointLight(0xffffff, 0, 34, 1.6);
scene.add(light);
let lightT = 0, lightMax = 1, lightI = 0;
function impactLight(at: V3, c: number, intensity = 90, life = 0.4) {
  light.position.set(at.x, at.y + 2.5, at.z); light.color.set(c);
  lightI = intensity; lightT = lightMax = life;
}

/** something seen for a while: `mats` / `geo` are its own (disposed with it), `tick` animates it, `end` runs as it goes */
interface Prop { obj: THREE.Object3D; mats: THREE.Material[]; geo?: THREE.BufferGeometry; t: number; life: number; tick?: (p: Prop, dt: number) => void; end?: () => void }
const props: Prop[] = [];
/** a cast still at work: false when it is over */
const actives: ((dt: number) => boolean)[] = [];
const later: { t: number; fn: () => void }[] = [];
const burning = new Map<Enemy, { ticks: number; t: number }>();

function addProp(obj: THREE.Object3D, mats: THREE.Material[], life: number, tick?: Prop['tick'], end?: () => void, geo?: THREE.BufferGeometry) {
  scene.add(markCombatFx(obj));
  const p: Prop = { obj, mats, t: 0, life, tick, end, geo };
  props.push(p);
  return p;
}
function removeProp(p: Prop) { scene.remove(p.obj); for (const m of p.mats) m.dispose(); p.geo?.dispose(); }
const after = (t: number, fn: () => void) => later.push({ t, fn });

const alive = (e: Enemy) => canTargetEnemy(e) && enemies.includes(e);
const flatDist = (e: Enemy, x: number, z: number) => Math.hypot(e.g.position.x - x, e.g.position.z - z);
const near = (x: number, z: number, r: number) => enemies.filter(e => canTargetEnemy(e) && flatDist(e, x, z) < r + 0.4 * e.scale);
const nearest = (r: number, n: number) => enemies.filter(e => canTargetEnemy(e) && flatDist(e, player.pos.x, player.pos.z) < r)
  .sort((a, b) => flatDist(a, player.pos.x, player.pos.z) - flatDist(b, player.pos.x, player.pos.z)).slice(0, n);
const chest = (e: Enemy) => new THREE.Vector3(e.g.position.x, e.g.position.y + 1.1 * e.scale, e.g.position.z);
const ahead = () => new THREE.Vector3(Math.sin(player.face), 0, Math.cos(player.face));
// The locked target often stands exactly at the epicentre. Send it away from the caster.
function blastDirection(e: Enemy, at: V3) {
  const dir = e.g.position.clone().sub(at);
  if (Math.hypot(dir.x,dir.z) < .05) dir.copy(at).sub(player.pos);
  return Math.hypot(dir.x,dir.z) < .05 ? ahead() : dir;
}
const ground = (x: number, z: number) => new THREE.Vector3(x, surfaceY(x, z), z);
const lift = (v: V3, y: number) => v.clone().setY(v.y + y);
const tmp = new THREE.Vector3();

/** one blow of a technique: wounds (capped), dazes (less the heavy ones) and pushes along `push` */
function strike(id: ArtId, e: Enemy, dmg: number, stagger: number, push?: V3, force = 0) {
  specialDamage(e, dmg * dmgMult(), id); e.flash = 1; provoke(e);
  if (e.state !== 'return' && stagger > 0) staggerEnemy(e, e.big ? stagger * 0.45 : stagger);
  if (push && force) e.knock.set(push.x, 0, push.z).normalize().multiplyScalar(force / (e.big ? 2.6 : 1));
}

// ------------------------------------------------------------ the film's vocabulary
/** stretch a box from a to b */
function orient(m: THREE.Object3D, a: V3, b: V3, w: number, h = w) {
  const len = Math.max(0.01, a.distanceTo(b));
  m.position.copy(a).lerp(b, 0.5); m.lookAt(b); m.scale.set(w, h, len);
}
/** a volumetric bar of light from a to b that fades softly at its edges */
function beam(a: V3, b: V3, c: number, w = 0.06, life = 0.25, opacity = 1) {
  const mat = makeVolumetricBeamMat(0xffffff, c, opacity), m = new THREE.Mesh(BEAM_CYL, mat);
  orient(m, a, b, w * 2.2);
  addProp(m, [mat], life, p => { mat.uniforms.uOpacity.value = opacity * (1 - p.t / p.life); });
}
/** a smooth radial shockwave ring on the ground that opens out to `r` and fades */
function groundRing(at: V3, c: THREE.ColorRepresentation, r: number, life = 0.5, opacity = 0.85) {
  const mat = makeShockRingMat(0xffffff, c, opacity), m = new THREE.Mesh(PLANE_2, mat);
  m.rotation.x = -Math.PI / 2; m.position.set(at.x, surfaceY(at.x, at.z) + 0.1, at.z);
  addProp(m, [mat], life, p => {
    const k = p.t / p.life;
    m.scale.setScalar(0.25 + r * (1 - (1 - k) ** 3));
    mat.uniforms.uOpacity.value = opacity * (1 - k);
  });
}
/** a luminous Fresnel half-sphere shockwave swelling out of the ground */
function dome(at: V3, c: number, r: number, life = 0.45, opacity = 0.65) {
  const mat = makeFresnelShellMat(0xffffff, c, opacity, 2.0), m = new THREE.Mesh(DOME, mat);
  m.position.set(at.x, surfaceY(at.x, at.z), at.z);
  addProp(m, [mat], life, p => {
    const k = p.t / p.life, e = 1 - (1 - k) ** 3;
    m.scale.set(r * e + 0.01, (r * e + 0.01) * (0.75 - 0.35 * k), r * e + 0.01);
    mat.uniforms.uOpacity.value = opacity * (1 - k) ** 1.5;
  });
}
/** a volumetric column of scrolling energy standing on `at` that thins out */
function pillar(at: V3, c: number, h: number, w = 1, life = 0.6, opacity = 0.78) {
  const mat = makeEnergyPillarMat(0xffffff, c, opacity), m = new THREE.Mesh(COLUMN, mat);
  m.position.set(at.x, at.y + h / 2, at.z);
  m.scale.set(w, 0.01, w);
  addProp(m, [mat], life, p => {
    const k = p.t / p.life;
    m.scale.set(w * (1 - k * 0.75), h * Math.min(1, p.t / 0.06 + 0.01), w * (1 - k * 0.75));
    mat.uniforms.uOpacity.value = opacity * (1 - k);
  });
}
/** the trace of a sweeping cut: a razor-edged cinematic crescent slash at `at` */
function crescent(at: V3, c: number, r: number, yaw: number, roll: number, life = 0.35, opacity = 0.95) {
  const mat = preserveInk(makeCrescentSlashMat(0xffffff, c, opacity), .045), m = new THREE.Mesh(PLANE_2, mat), g = new THREE.Group();
  m.rotation.x = -Math.PI / 2; g.add(m);
  g.position.copy(at); g.rotation.set(0, yaw, roll); g.scale.setScalar(r * 0.82);
  addProp(g, [mat], life, p => {
    const k = p.t / p.life;
    g.scale.setScalar(r * (0.82 + 0.38 * k));
    mat.uniforms.uOpacity.value = opacity * (1 - k * k);
  });
}
/** an ornate double-layered calligraphic mandala magic circle that opens at `at` */
function runeCircle(at: V3, c: number, r: number, life: number, opacity = 0.82, turn = 1.5, follow?: () => V3) {
  const outerMat = tagMat(new THREE.MeshBasicMaterial({
    map: mandalaTex, color: c, transparent: true, opacity, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
  const innerMat = tagMat(new THREE.MeshBasicMaterial({
    map: mandalaTex, color: 0xffffff, transparent: true, opacity: opacity * 0.55, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
  const outer = new THREE.Group();
  const layerA = new THREE.Mesh(PLANE_2, outerMat);
  layerA.rotation.x = -Math.PI / 2;
  layerA.scale.setScalar(r);
  const layerB = new THREE.Mesh(PLANE_2, innerMat);
  layerB.rotation.x = -Math.PI / 2;
  layerB.position.y = 0.02;
  layerB.scale.setScalar(r * 0.62);
  outer.add(layerA, layerB);
  outer.position.copy(at); outer.scale.setScalar(0.35);
  addProp(outer, [outerMat, innerMat], life, (p, dt) => {
    if (follow) outer.position.copy(follow());
    layerA.rotation.z += dt * turn;
    layerB.rotation.z -= dt * turn * 1.45;
    const open = Math.min(1, p.t / 0.15), close = Math.min(1, (p.life - p.t) / 0.25);
    outer.scale.setScalar(0.35 + 0.65 * (1 - (1 - open) ** 3));
    const pulse = Math.min(open, close) * (0.85 + 0.15 * Math.sin(p.t * 28));
    outerMat.opacity = opacity * pulse;
    innerMat.opacity = opacity * 0.55 * pulse;
  });
}
/** chunks thrown into the air that fall, bounce once and crumble */
function debris(at: V3, n: number, speed: number, mat: THREE.Material = stone, size = 0.22, geo: THREE.BufferGeometry = ROCK) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat), s = size * rnd(0.5, 1.3);
    m.scale.setScalar(s); m.position.copy(at).add(new THREE.Vector3(rnd(-0.4, 0.4), rnd(0.1, 0.6), rnd(-0.4, 0.4)));
    const v = new THREE.Vector3(rnd(-1, 1), rnd(0.8, 1.8), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.5, 1));
    const spin = new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12));
    let bounced = false;
    addProp(m, [], rnd(1, 1.5), (p, dt) => {
      v.y -= 24 * dt;
      m.position.addScaledVector(v, dt);
      m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt;
      const gy = surfaceY(m.position.x, m.position.z) + s * 0.5;
      if (m.position.y < gy) {
        m.position.y = gy;
        if (!bounced) { bounced = true; v.multiplyScalar(0.35); v.y = Math.abs(v.y); } else v.set(0, 0, 0);
        spin.multiplyScalar(0.5);
      }
      m.scale.setScalar(s * Math.min(1, (p.life - p.t) / 0.3));
    });
  }
}
/** a flat ring of dust kicked up round a blow */
function dust(at: V3, n = 40, speed = 5) {
  burst(lift(at, 0.25), 0x8a7a62, Math.round(n * 0.4), speed, 0.18);
  // billowing clouds that roll outward low over the ground and slowly settle
  const puffs = Math.max(2, Math.round(n / 6));
  for (let i = 0; i < puffs; i++) {
    const a = rnd(0, Math.PI * 2), v = speed * rnd(0.35, 0.8);
    _drift.set(Math.cos(a) * v, rnd(0.2, 1), Math.sin(a) * v);
    spray('smoke', _sp.set(at.x + Math.cos(a) * 0.4, at.y + 0.35, at.z + Math.sin(a) * 0.4), 0x9a8a70, 1, 0.4, rnd(0.8, 1.3),
      { gravity: -0.25, life: rnd(1.4, 2.2), drag: 0.92, grow: 1.1, drift: _drift, color2: 0x655a48 });
  }
  // grit and pebbles flung out and falling back
  spray('ember', lift(at, 0.3), 0x8a7a62, Math.round(n * 0.4), speed * 1.1, 0.06, { gravity: 16, life: 0.9, drag: 0.98, color2: 0x5a4e3e });
}
const _sp = new THREE.Vector3(), _drift = new THREE.Vector3();
/** where on the screen a line on the ground runs (degrees), for screenSlash */
function screenAngle(a: V3, b: V3) {
  const p = tmp.set(a.x, a.y + 1, a.z).project(camera), x0 = p.x * innerWidth, y0 = -p.y * innerHeight;
  const q = tmp.set(b.x, b.y + 1, b.z).project(camera), x1 = q.x * innerWidth, y1 = -q.y * innerHeight;
  return Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
}

// ------------------------------------------------------------ the gathering (special.ts, every technique)
/** The ribbons converge during the windup and shed their tails as the cast opens. */
export function chargeAura(id: TechniqueId, time: number) {
  const c = TECHNIQUES[id].color;
  runeCircle(lift(player.pos, .08), c, 2.25, time + .25, .65, 3, () => lift(player.pos, .08));
  impactLight(player.pos, c, 28, time + .16);
  const ribbons = gathering(id);
  ribbons.position.copy(player.pos);
  addProp(ribbons, [ribbons.material], time * 1.48, p => {
    ribbons.position.copy(player.pos);
    const progress = p.t / time;
    ribbons.material.uniforms.travel.value = 1.2 * progress;
    ribbons.rotation.y = player.face + .48 * progress;
  }, undefined, ribbons.geometry);
  fragments(id, lift(player.pos, .32), c, 32, 3.2, .13);
}

/** O or P with one of these equipped (special.ts) */
export function startArt(id: ArtId) {
  // the body's motion: a cut, a thrust or the heavy blow (the blade itself does no harm: hitDone)
  const combo = { iai: 2, rueda: 0, palma: 2, flechas: 1, tornado: 0, meteoro: 2, hielo: 1, tierra: 3,
    guadanas: 0, aliento: 2, geiser: 1, cadena: 2, prision: 3 }[id];
  Object.assign(player, { combo, attackT: 0, attackDur: id === 'iai' ? 0.3 : 0.55, hitDone: true, invuln: Math.max(player.invuln, 0.5) });
  state.hitStop = Math.max(state.hitStop, 0.06);
  arts[id]();
}

// ------------------------------------------------------------ Iaijutsu del Relámpago
const IAI_LEN = 12, IAI_SHEATH = 0.42;
const RETURN_INK = {id:'rayo', glow:0xffa22f, edge:0xffffdc} as const;

function iaiFloor(p: V3, before: V3) {
  const floor = collide(p, .45, before.y);
  return Math.max(floor, roofBelow(p,before.y,before.x,before.z), surfaceY(p.x,p.z));
}

// Leave knockback for the final lightning strike so the return can connect.
function cutIaiTargets(a: V3, b: V3, pass: number, hits: Map<Enemy, number>, yaw: number) {
  const ink = pass === 1 ? RETURN_INK : IAI_INK;
  let contacts = 0;
  for (const e of enemies) {
    if (!canTargetEnemy(e) || !iaiContact(hits, e, pass, a, b, e.g.position, 2+.4*e.scale)) continue;
    strike('iai', e, 3, 0);
    if (++contacts <= 4) {
      const at = chest(e);
      spiritImpact(at, yaw, ink, .78);
      _drift.set(Math.sin(yaw), .32, Math.cos(yaw)).multiplyScalar(6);
      fragments('iai', at, ink.glow, 12, 4, .09, _drift);
    }
  }
  if (contacts) sfx.technique('iai', 'strike', panOf(b.x,b.z), .6);
}

function startIai() {
  const c = color('iai'), from = player.pos.clone(), dir = ahead();
  // the nearest oni more or less ahead decides the line; the flash goes on a couple of metres past it
  let target: Enemy | null = null, best = IAI_LEN + 2;
  for (const e of enemies) {
    if (!canTargetEnemy(e)) continue;
    const dx = e.g.position.x - from.x, dz = e.g.position.z - from.z, d = Math.hypot(dx, dz);
    if (d > 0.4 && d < best && (dx * dir.x + dz * dir.z) / d > 0.3) { best = d; target = e; }
  }
  if (target) dir.set(target.g.position.x - from.x, 0, target.g.position.z - from.z).normalize();
  const to = from.clone().addScaledVector(dir, target ? Math.min(IAI_LEN, best + 2.2) : IAI_LEN);
  const yaw = Math.atan2(dir.x, dir.z);
  const marked = new Map<Enemy, number>();
  const before = new THREE.Vector3(), sample = new THREE.Vector3(), start = from.clone();
  let elapsed = 0, pass = -1, ghost = 0, stopped = false;
  player.dancing = true;
  player.invuln = Math.max(player.invuln, IAI_DURATION + IAI_SHEATH + .3);
  actives.push(dt => {
    if (dt <= 0) return true;
    elapsed += dt;
    const { index, t, travel, returning, arrived } = iaiPass(elapsed);
    const ink = returning ? RETURN_INK : IAI_INK;
    const facing = returning ? yaw + Math.PI : yaw;
    if (index !== pass) {
      pass = index;
      start.copy(player.pos);
      stopped = false;
      ghost = 0;
      // Alternate the slashes and finish with the full draw.
      Object.assign(player, { face:facing, combo:index, attackT:t, attackDur:IAI_TIME, hitDone:true });
      spiritCut(lift(start, returning ? 1.28 : .91), facing, ink, {
        span:returning ? 1.87 : -1.87, radius:index === 2 ? 2.85 : 2.25, tilt:returning ? -.74 : .58
      });
      groundRing(start, ink.glow, 2.6, .34, .55);
      dashRing(start); dust(start, 14, 4);
      sfx.technique('iai', 'cast', 0, index === 2 ? 1 : .75);
    }
    if (!stopped) {
      before.copy(player.pos);
      const clear = advanceIai(player.pos,start,returning ? from : to,travel,sample,iaiFloor);
      const distance = before.distanceTo(player.pos);
      for (; ghost < distance; ghost += .82) {
        tmp.lerpVectors(before,player.pos,ghost/distance);
        dashGhost(tmp,facing,1.12,ink.glow);
      }
      ghost -= distance;
      cutIaiTargets(before,player.pos,index,marked,facing);
      fragments('iai',lift(player.pos,rnd(.3,1.6)),ink.edge,2,2,.1);
      spray('ember',lift(player.pos,1),ink.edge,4,2.5,.07,{gravity:4,life:.64,drag:.93,color2:ink.glow});
      if (!clear || arrived) {
        stopped = true;
        if (index === 0) to.copy(player.pos);
        if (index < 2 && start.distanceToSquared(player.pos) > .01) {
          const low = lift(start,returning ? 1.48 : .65), high = lift(player.pos,returning ? .65 : 1.48);
          spawnMiniArc(low,high,ink.edge,ink.glow,{steps:15,spread:.39,radius:.039,life:.33,fork:true});
          beam(low,high,ink.glow,.044,.24,.62);
          flare(high,c,{size:.63,life:.22});
        }
      }
    }
    // Keep the silhouette visible between passes while the invulnerability timer runs.
    sam.root.visible = true;
    sam.root.position.copy(player.pos);
    sam.root.rotation.y = player.face = facing;
    if (index < 2 || !arrived) return true;
    player.dancing = false;
    // End the borrowed attack pose before normal movement can add a melee lunge.
    player.attackT = -1;
    sheath(start,player.pos.clone(),[...marked.keys()].filter(alive));
    return false;
  });
}

function sheath(a: V3, b: V3, victims: Enemy[]) {
  const c = color('iai'), dx = b.x - a.x, dz = b.z - a.z, len = Math.max(0.1, Math.hypot(dx, dz)), yaw = Math.atan2(dx, dz);
  // the path stays drawn in the air: a white-hot core in a volumetric halo + crackling lightning arcs along the cut
  const coreMat = makeVolumetricBeamMat(0xffffff, c, 1), haloMat = makeVolumetricBeamMat(c, 0x88b8ff, 0.55), g = new THREE.Group();
  preserveInk(coreMat, .05); preserveInk(haloMat);
  const core = new THREE.Mesh(IAI_BEAM, coreMat), halo = new THREE.Mesh(IAI_BEAM, haloMat);
  core.scale.set(.055, .055, 1); halo.scale.set(.42, .18, 1); g.add(core, halo);
  const silk = preserveInk(strokeMaterial(.85), .028), sweep = new THREE.Mesh(DRAW, silk);
  const charge = preserveInk(strokeMaterial(), .048), seam = new THREE.Mesh(SEAM, charge);
  g.name = 'iai-thunder-seam';
  g.add(seam, sweep);
  g.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 1.1, (a.z + b.z) / 2); g.rotation.y = yaw;
  g.rotateX(-Math.atan2(b.y-a.y,len));
  const length = Math.max(.1, a.distanceTo(b));
  sweep.scale.z = seam.scale.z = core.scale.z = halo.scale.z = length;
  addProp(g, [coreMat, haloMat, silk, charge], IAI_SHEATH + .82, p => {
    const hold = Math.min(1, p.t / IAI_SHEATH);
    const burst = Math.max(0, (p.t - IAI_SHEATH)/(p.life - IAI_SHEATH));
    const split = 1 - (1-burst)**4;
    const size = Math.min(1, len/4);
    seam.scale.x = size * (1.62 - 1.49*hold + 2.35*split);
    seam.scale.y = size * (1.4 - 1.22*hold + 2.5*split);
    seam.rotation.z = -.65 + .86*hold + .58*split;
    charge.opacity = (.68 + .32*hold) * (1-burst)**1.5;
    sweep.rotation.z = hold*2.1 + burst*1.7;
    sweep.scale.x = sweep.scale.y = size * (1.32 - .99*hold + 2.6*split);
    silk.opacity = .78*(1-burst)**2;
    if (p.t < IAI_SHEATH) { haloMat.uniforms.uOpacity.value = .34 * (.7 + .3 * Math.sin(p.t * 60)); return; }
    const k = (p.t - IAI_SHEATH) / (p.life - IAI_SHEATH);
    core.scale.y = .055 + k*.16; halo.scale.y = .18 + k*.84;
    coreMat.uniforms.uOpacity.value = (1-k)**2; haloMat.uniforms.uOpacity.value = .32 * (1-k)**2;
  });
  // Crackling electric filament along the Iaijutsu dash line
  spawnMiniArc(lift(a, 1.1), lift(b, 1.1), 0xffffff, 0x5adfff, { steps: 19, spread: .48, radius: .037, life: IAI_SHEATH + .2, fork: true });
  for (const e of victims.slice(0, 6)) flare(e.g.position, c, { pre: IAI_SHEATH, life: 0, lift: 1.1 * e.scale, follow: true });
  sfx.technique('iai', 'cast', 0, .65);
  // the stillness before the click
  after(IAI_SHEATH, () => {
    // the click of the guard against the scabbard: everyone in the way is cut at once, and the screen with them
    screenSlash(screenAngle(a, b), c);
    impactFlash(0xcdeeff, victims.length ? .29 : .15);
    // A single branching return stroke, even when the line crosses a crowd.
    const focus = victims.find(alive);
    const contact = focus ? chest(focus) : lift(b, .85);
    spawnCinematicBolt(contact, { skyHeight: 12, skyPortal: false, groundImpact: false,
      glowColor: 0x53dfff, outerColor: 0x343dff, radius: .043, life: .7, leaders: true, branches: 4 });
    spawnMiniArc(lift(b, 1.2), lift(a, .9), 0xfff2b5, 0x54dfff,
      { steps: 22, spread: .85, radius: .061, life: .65, fork: true });
    groundRing(contact, 0x5adfff, 3.3, .65, .72);
    spiritCut(lift(b,1.12), yaw + Math.PI, IAI_INK, {span:1.78, radius:3.18, tilt:-.82});
    impactLight(a.clone().lerp(b, 0.5), 0xffffff, 110, 0.35);
    // the whole line bursts into motes of light that drift up and fade
    for (let i = 0; i <= 12; i++) spray('glow', lift(a.clone().lerp(b, i / 12), 1.1), i % 2 ? c : 0xffffff, 4, 1.5, 0.1,
      { gravity: -0.6, life: 1.4, drag: 0.93, flutter: 0.5, jitter: 0.2, color2: 0x9fd0ff });
    crescent(lift(a.clone().lerp(b, 0.5), 1.2), c, len * 0.55, yaw + Math.PI / 2, 0.15, 0.4, 0.9);
    let hits = 0;
    for (const e of victims) {
      if (!alive(e)) continue;
      const p = e.g.position, side = Math.sign((p.x - a.x) * dz - (p.z - a.z) * dx) || 1;
      strike('iai', e, 11, 1.7, new THREE.Vector3(dz * side, 0, -dx * side), 4);
      const at = chest(e);
      if (hits < 6) {
        const ink = preserveInk(strokeMaterial(), .06), mark = new THREE.Mesh(MARK, ink);
        mark.position.copy(at);
        mark.quaternion.copy(camera.quaternion);
        mark.rotateZ(side * .73);
        addProp(mark, [ink], .57, p => {
          const u = p.t/p.life;
          mark.scale.setScalar(Math.min(e.scale, 1.6)*(.5+.66*(1-(1-u)**5)));
          ink.opacity = (1-u)**1.65;
        });
        ribbons('iai',p,.72,(mesh,t) => {
          mesh.rotation.y = yaw;
          mesh.scale.setScalar((1-(1-t)**8)*Math.min(e.scale,1.6));
        });
        spiritImpact(at, yaw, IAI_INK, 1.42);
      }
      fragments('iai', at, 0xffffff, 17, 6, .14);
      sparkBurst(at, 11, 7);
      // the cut sprays a fan of sparks along the blade's line, and blue sparks hang in its wake
      _drift.set(dz, 0, -dx).normalize().multiplyScalar(6 * side);
      spray('ember', at, 0xffffff, 40, 7, 0.07, { gravity: 10, life: 1, drag: 0.96, drift: _drift, color2: 0xfff4d6 });
      spray('glow', at, 0x61faff, 14, 2, 0.14, { gravity: 2, life: 0.8, drag: 0.92, jitter: 0.3, color2: 0x354dff });
      flare(at, c, { size: 1, life: 0.5 });
      hits++;
    }
    if (hits) { sfx.technique('iai', 'finish'); state.hitStop = Math.max(state.hitStop, 0.16); state.shake = Math.max(state.shake, 0.6); }
    else sfx.technique('iai', 'cast');
  });
}

// ------------------------------------------------------------ Rueda del Dharma
const WHEEL_TIME = 3, WHEEL_PULSE = 0.3, WHEEL_PULL = 8, WHEEL_HIT = 2.8;

/** the dharmachakra: a rim, eight spokes and a hub, standing upright */
function dharmaWheel(mat: THREE.Material, hub: THREE.Material) {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(TORUS, mat); rim.scale.setScalar(1.5); g.add(rim);
  const inner = new THREE.Mesh(TORUS, mat); inner.scale.setScalar(0.45); g.add(inner);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, s = new THREE.Mesh(BOX, mat);
    s.position.set(Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0); s.rotation.z = a; s.scale.set(1.05, 0.09, 0.09); g.add(s);
    const knob = new THREE.Mesh(ROCK, hub); knob.position.set(Math.cos(a) * 1.68, Math.sin(a) * 1.68, 0); knob.scale.setScalar(0.13); g.add(knob);
  }
  const centre = new THREE.Mesh(ROCK, hub); centre.scale.setScalar(0.22); g.add(centre);
  return g;
}

function startRueda() {
  const c = color('rueda');
  // the great wheel rises behind his back
  const wMat = glow(0xff9520, .72), hubMat = glow(0xffeda0, .78), wheelBack = dharmaWheel(wMat, hubMat), spinner = new THREE.Group();
  const inlay = preserveInk(strokeMaterial(.92, false)), petals = new THREE.Mesh(DHARMA, inlay);
  petals.scale.setScalar(1.46);
  preserveInk(wMat); preserveInk(hubMat);
  spinner.add(wheelBack, petals); spinner.scale.setScalar(0.01);
  addProp(spinner, [wMat, hubMat, inlay], WHEEL_TIME + 0.2, (p, dt) => {
    const back = ahead().multiplyScalar(-0.9);
    spinner.position.set(player.pos.x + back.x, player.pos.y + 2.5 + Math.sin(p.t * 3) * 0.08, player.pos.z + back.z);
    spinner.rotation.y = player.face;
    wheelBack.rotation.z -= dt * 3.6; petals.rotation.z += dt * 1.65;
    const open = Math.min(1, p.t / 0.25), close = p.t > WHEEL_TIME ? 1 - (p.t - WHEEL_TIME) / 0.2 : 1;
    spinner.scale.setScalar(1.3 * (1 - (1 - open) ** 3) * (0.6 + 0.4 * close) + (p.t > WHEEL_TIME ? (p.t - WHEEL_TIME) * 6 : 0) + 0.01);
    wMat.opacity = .64 * close; hubMat.opacity = .78 * close;
    inlay.opacity = .91 * close;
    petals.scale.setScalar(1.38 + .12*Math.cos(p.t*2*Math.PI/WHEEL_PULSE));
  });
  ribbons('rueda', player.pos, WHEEL_TIME + .35, (mesh, t, age) => {
    mesh.position.copy(player.pos);
    const burst = Math.max(0, age-WHEEL_TIME)/.35;
    const r = WHEEL_PULL * Math.min(1, age*4) * (.91 + .09*Math.cos(age*7) + burst*.48);
    mesh.scale.set(r, 1-burst*.85, r);
    mesh.rotation.y = age*(2.8+2*t);
  });
  // the reach, drawn on the ground as a turning mandala
  runeCircle(lift(player.pos, 0.08), c, WHEEL_PULL, WHEEL_TIME, 0.4, -1.4, () => lift(player.pos, 0.08));
  impactLight(player.pos, c, 60, WHEEL_TIME);
  spawnGroundSeal(player.pos, mandalaTex, 0xffd28a, { life: WHEEL_TIME + 0.4, size: 4.2, spin: 3, opacity: 0.6, follow: player.pos });
  sfx.technique('rueda', 'cast');
  let t = 0, next = 0, swing = 0;
  actives.push(dt => {
    t += dt;
    light.position.set(player.pos.x, player.pos.y + 2.5, player.pos.z);
    if ((swing -= dt) <= 0 && t < WHEEL_TIME) {
      swing = 0.45;
      Object.assign(player, { combo: Math.floor(Math.random() * 3), attackT: 0, attackDur: 0.45, hitDone: true });
      sfx.technique('rueda', 'cast', rnd(-.3, .3), .48);
    }
    while (t >= next && next < WHEEL_TIME) { next += WHEEL_PULSE; wheelPulse(c); }
    // golden motes and dust spiral in from the edge of the wheel's reach
    for (let k = 0; k < 3; k++) {
      const a = rnd(0, Math.PI * 2), r = rnd(4, WHEEL_PULL), x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
      _drift.set(-Math.cos(a) * r * 1.1 - Math.sin(a) * 4, 0.4, -Math.sin(a) * r * 1.1 + Math.cos(a) * 4);
      spray('glow', _sp.set(x, surfaceY(x, z) + rnd(0.3, 2), z), k ? c : 0xfff0c0, 1, 0.3, 0.1, { gravity: 0, life: 0.85, drag: 0.99, drift: _drift, color2: 0xffd28a });
      if (k === 0 && Math.random() < 0.4) spray('smoke', _sp.set(x, surfaceY(x, z) + 0.2, z), 0x9a8a70, 1, 0.3, 0.8,
        { gravity: -0.1, life: 1.1, drag: 0.95, grow: 0.8, drift: _drift.multiplyScalar(0.5), color2: 0x655a48 });
    }
    if (t < WHEEL_TIME) return true;
    // the last turn: the wheel slams into the ground and throws them all back
    let hits = 0;
    for (const e of near(player.pos.x, player.pos.z, WHEEL_PULL)) {
      strike('rueda', e, 3.5, 1.6, new THREE.Vector3(e.g.position.x - player.pos.x, 0, e.g.position.z - player.pos.z), 12);
      fragments('rueda', chest(e), c, 18, 5, 0.14); hits++;
    }
    const at = player.pos.clone();
    dome(at, c, WHEEL_PULL + 1, 0.5); groundRing(at, c, WHEEL_PULL + 2, 0.55); groundRing(at, 0xffffff, WHEEL_PULL * 0.6, 0.35);
    pillar(at, c, 14, 1.6, 0.5, 0.6);
    debris(at, 10, 9); dust(at, 60, 8);
    fragments('rueda', lift(at, 1), c, 80, 8, 0.17);
    spray('ember', lift(at, 1), 0xfff0c0, 160, 12, 0.08, { gravity: 6, life: 1.6, drag: 0.96, color2: c });
    spray('glow', lift(at, 1.5), c, 60, 5, 0.14, { gravity: -0.5, life: 1.8, drag: 0.94, flutter: 0.8, jitter: 1.5, color2: 0xffffff });
    flare(lift(at, 2.3), c, { size: 1.3, life: 0.6 });
    impactLight(at, c, 120, 0.45); impactFlash(c, 0.55);
    sfx.technique('rueda', 'finish', 0, hits ? 1 : .7);
    state.shake = Math.max(state.shake, 0.7); state.hitStop = Math.max(state.hitStop, 0.08);
    return false;
  });
}

function wheelPulse(c: number) {
  let hits = 0, pan = 0;
  const me = lift(player.pos, 1.1);
  for (const e of near(player.pos.x, player.pos.z, WHEEL_PULL)) {
    const p = e.g.position, d = flatDist(e, player.pos.x, player.pos.z);
    if (d > 1.6) {
      e.knock.set(player.pos.x - p.x, 0, player.pos.z - p.z).normalize().multiplyScalar(e.big ? 3 : 7.5);
      beam(chest(e), me, c, 0.05, 0.18, 0.7);   // a golden tether drags it in
    }
    provoke(e);
    if (d < WHEEL_HIT + 0.4 * e.scale) {
      strike('rueda', e, 1.3, 0.45);
      fragments('rueda', chest(e), c, 10, 4, 0.12); sparkBurst(chest(e), 6, 4);
      hits++; pan += panOf(p.x, p.z);
    }
  }
  if (hits) { sfx.technique('rueda', 'strike', pan / hits); state.shake = Math.max(state.shake, 0.15); }
}

// ------------------------------------------------------------ Palma del Buda
const PALM_BEAT = .95, PALM_BEATS = 4, PALM_HOLD = PALM_BEAT*PALM_BEATS, PALM_FADE = .7;
const PALM_AHEAD = 6, PALM_REACH = 10, PALM_R = 5.5, PALM_FALL = 0.5, PALM_SKY = 18;

function palmMesh(mat: THREE.Material, sealMat?: THREE.Material) {
  const g = new THREE.Group();
  // Sculpted rounded palm using spheres & capsules instead of flat boxes
  const palmCore = new THREE.Mesh(SPHERE_HI, mat);
  palmCore.scale.set(1.85, 0.44, 1.9);
  g.add(palmCore);
  const heel = new THREE.Mesh(SPHERE_HI, mat);
  heel.scale.set(1.45, 0.42, 0.95); heel.position.set(0, 0.02, -1.7);
  g.add(heel);
  // Four articulated rounded fingers (proximal + distal phalanx)
  [-1.22, -0.41, 0.41, 1.22].forEach((x, i) => {
    const long = i === 1 || i === 2 ? 2.85 : 2.35;
    const f1 = new THREE.Mesh(CAPSULE, mat);
    f1.rotation.x = Math.PI / 2;
    f1.scale.set(0.62, long * 0.34, 0.48);
    f1.position.set(x, 0, 1.6 + long * 0.25);
    const f2 = new THREE.Mesh(CAPSULE, mat);
    f2.rotation.x = Math.PI / 2 + 0.12;
    f2.scale.set(0.54, long * 0.28, 0.42);
    f2.position.set(x, -0.08, 1.6 + long * 0.56 + long * 0.18);
    g.add(f1, f2);
  });
  // Sculpted thumb
  const thumb = new THREE.Mesh(CAPSULE, mat);
  thumb.rotation.set(Math.PI / 2, 0, 0.58);
  thumb.scale.set(0.7, 0.95, 0.5);
  thumb.position.set(2.05, -0.02, 0.72);
  g.add(thumb);
  // Glowing lotus dharma seal embossed on the back of the hand
  if (sealMat) {
    const seal = new THREE.Mesh(PLANE_2, sealMat);
    seal.rotation.x = -Math.PI / 2;
    seal.position.set(0, .46, .1);
    seal.scale.setScalar(1.35);
    g.add(seal);
  }
  const band = new THREE.Mesh(TORUS, mat);                            // a sutra band round the wrist
  band.scale.set(1.5, 0.48, 1); band.position.z = -2.75; g.add(band);
  return g;
}

function startPalma() {
  const c = color('palma'), facing = ahead(), dir = facing.clone();
  // it falls on the nearest oni ahead (up to 10 m), or 6 m in front with nobody there
  let reach = PALM_AHEAD, best = PALM_REACH;
  for (const e of enemies) {
    if (!canTargetEnemy(e)) continue;
    const dx = e.g.position.x - player.pos.x, dz = e.g.position.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.5 && d < best && (dx * facing.x + dz * facing.z) / d > 0.5) { best = d; reach = Math.max(3, d); dir.set(dx / d, 0, dz / d); }
  }
  player.face = Math.atan2(dir.x, dir.z);
  const at = ground(player.pos.x + dir.x * reach, player.pos.z + dir.z * reach);
  // a mandala opens in the sky above the mark, a thread of light drops from it, the circle below answers
  runeCircle(lift(at, PALM_SKY + 1), c, 4.8, PALM_FALL + 0.45, 0.88, 2.2);
  runeCircle(lift(at, 0.08), c, PALM_R, PALM_FALL + 0.1, 0.55, -2.5);
  pillar(at, c, PALM_SKY, 0.25, PALM_FALL, 0.8);
  flare(at, c, { pre: PALM_FALL, life: 0, lift: 0.3 });
  const mat = gilded(false);
  const halo = makeFresnelShellMat(0xffbb39, c, .19, 3.6);
  const sealMat = tagMat(new THREE.MeshBasicMaterial({
    map: mandalaTex, color: 0xffffff, transparent: true, opacity: 0.95,
    depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
  const palm = palmMesh(mat, sealMat), shine = palmMesh(halo);
  palm.name = 'palma-dorada';
  shine.scale.setScalar(1.055); palm.add(shine);
  palm.rotation.y = player.face;
  palm.position.set(at.x, at.y + PALM_SKY, at.z); palm.scale.setScalar(0.6);
  let trail = 0;
  addProp(palm, [mat, halo, sealMat], PALM_FALL + PALM_HOLD + PALM_FADE, (p, dt) => {
    if (p.t < PALM_FALL) {
      const k = p.t / PALM_FALL;
      palm.position.y = at.y + .4 + PALM_SKY * (1 - k)**1.65;
      palm.rotation.order = 'YXZ';
      palm.rotation.x = -.76 * (1 - k*k);
      palm.scale.setScalar(0.6 + 0.42 * k);
      if ((trail -= dt) <= 0) {   // streaks of speed above it
        trail = 0.03;
        const x = at.x + rnd(-1.7, 1.7), z = at.z + rnd(-1.7, 1.7), y = palm.position.y + 0.6;
        beam(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + rnd(3, 6), z), c, 0.06, 0.15, 0.7);
      }
      return;
    }
    // Lift slowly, drive down on the beat, then leave the seal in a shower of gold.
    const age = p.t - PALM_FALL, fade = Math.max(0,(age-PALM_HOLD)/PALM_FADE);
    const phase = (age/PALM_BEAT)%1;
    const lift = age < PALM_HOLD ? Math.sin(Math.PI*phase**2)**2 : 0;
    const last = age > PALM_HOLD-PALM_BEAT;
    palm.position.y = at.y + .4 + lift*(last ? 3.1 : 1.38) + 4*fade*fade;
    palm.rotation.x = -.36*lift;
    palm.scale.setScalar(1.02 + lift*(last ? .27 : .08));
    mat.uniforms.uOpacity.value = (.8+.12*lift)*(1-fade);
    halo.uniforms.uOpacity.value = (.16+.19*lift)*(1-fade);
    sealMat.opacity = (.94-.22*lift)*(1-fade);
    if ((trail -= dt) <= 0) {
      trail = .06;
      spray('glow', _sp.set(at.x+rnd(-2,2),palm.position.y+.4,at.z+rnd(-2,2)),c,2,.65,.1,
        { gravity:-1.2,life:1.2,drag:.95,flutter:.5,color2:0xffffff });
    }
  });
  for (let beat=1; beat<=PALM_BEATS; beat++) after(PALM_FALL+beat*PALM_BEAT, () => {
    const final = beat === PALM_BEATS;
    for (const e of near(at.x,at.z,PALM_R)) {
      strike('palma',e,final ? 5 : 1.6,final ? 1.1 : 0,final ? blastDirection(e,at) : undefined,12);
      fragments('palma',chest(e),c,final ? 22 : 8,4,.11);
    }
    groundRing(at,c,PALM_R, .58);
    fragments('palma',lift(at,.52),c,final ? 78 : 28,8,.16);
    if (final) {
      dome(at,c,PALM_R+1,.56,.32);
      debris(at,12,9);
      pillar(at,c,12,1.1,.56,.58);
      spray('petal',lift(at,3),c,64,6,.18,{gravity:2,life:2,flutter:1.6,spin:6});
    }
    impactLight(at,c,final ? 86 : 32,.3);
    state.shake = Math.max(state.shake,final ? .56 : .17);
    sfx.technique('palma',final ? 'finish' : 'strike',panOf(at.x,at.z),final ? 1 : .68);
  });
  sfx.technique('palma', 'cast');
  after(PALM_FALL, () => {
    let hits = 0;
    for (const e of near(at.x, at.z, PALM_R)) {
      strike('palma', e, 9, 2);
      fragments('palma', chest(e), c, 22, 5, 0.14); hits++;
    }
    ribbons('palma', at, PALM_HOLD+1, (mesh, t, age) => {
      const pulse = Math.max(0,Math.cos(age*2*Math.PI/PALM_BEAT))**4;
      const r = PALM_R * Math.min(1,age*4)*(.86+.14*pulse);
      mesh.scale.set(r,.35+.66*pulse,r);
      mesh.rotation.y = t*1.58;
    });
    const gold = preserveInk(strokeMaterial(.82,false)), bloom = new THREE.Mesh(LOTUS, gold);
    bloom.position.copy(lift(at,.1));
    addProp(bloom, [gold], 1.26, p => {
      const t = p.t/p.life, r = PALM_R * (1 - (1-t)**5);
      bloom.scale.set(r, r*(1-t)*.76, r);
      bloom.rotation.y = t*.58;
      gold.opacity = .82*(1-t*t);
    });
    dome(at, c, PALM_R + 1.5, .55, .28); groundRing(at, c, PALM_R + 2.5, 0.6); groundRing(at, 0xffffff, PALM_R, 0.35);
    // the earth cracks out from under the palm
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + rnd(-0.15, 0.15), r = rnd(3, PALM_R + 1.5);
      const p0 = ground(at.x + Math.sin(a) * 1.6, at.z + Math.cos(a) * 1.6), p1 = ground(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r);
      beam(lift(p0, 0.06), lift(p1, 0.06), c, .037, .6, .63);
    }
    debris(at, 16, 11); dust(at, 80, 9);
    fragments('palma', lift(at, 0.5), c, 120, 9, 0.18);
    // the handprint stays burnt into the ground as a dharma seal, and golden lotus petals drift down on it
    spawnGroundSeal(at, mandalaTex, c, { life: PALM_HOLD+1, size: PALM_R * 2, spin: 0.25, opacity: 0.8 });
    spray('petal', lift(at, 6), 0xffe08a, 90, 4, 0.18, { gravity: 0.9, life: 3.2, drag: 0.93, flutter: 1.3, spin: 5, jitter: 3, color2: 0xfff6d8 });
    spray('ember', lift(at, 0.6), 0xfff0c0, 120, 13, 0.08, { gravity: 10, life: 1.3, drag: 0.97, color2: c });
    flare(lift(at, 1), c, { size: .8, life: .28 });
    impactLight(at, c, 82, .39); impactFlash(c, .36);
    sfx.technique('palma', 'strike', panOf(at.x, at.z), hits ? 1 : .8);
    state.shake = Math.max(state.shake, 1); state.hitStop = Math.max(state.hitStop, 0.1);
  });
}

// ------------------------------------------------------------ Lluvia de Flechas
const VOLLEY_TIME = 4.4, VOLLEY_EVERY = 0.055, VOLLEY_R = 4.5, VOLLEY_SKY = 14;
const arrowMat = fixedGlow(0xfff0f6, 0.95), arrowHeadMat = fixedGlow(TECHNIQUES.flechas.color, 1), arrowTrailMat = strokeMaterial(.94);

function startFlechas() {
  const c = color('flechas'), centre = player.pos.clone().addScaledVector(ahead(), 8);
  const aim = () => {
    const ts = nearest(16, 4);
    if (!ts.length) return;
    centre.set(0, 0, 0);
    for (const e of ts) centre.add(e.g.position);
    centre.divideScalar(ts.length);
  };
  aim();
  const yaw = player.face;
  ribbons('flechas', player.pos, VOLLEY_TIME+.4, (mesh, t, age) => {
    mesh.position.copy(player.pos);
    mesh.rotation.set(.24*Math.sin(age*5), yaw, 0, 'YXZ');
    const spread = Math.min(1, age*3, (1-t)*6);
    mesh.scale.set(spread, .86+.14*Math.sin(age*5), spread);
  });
  // the volley goes up first: a fan of arrows of light into the sky
  for (let i = 0; i < 9; i++) {
    const a = player.face + (i / 8 - 0.5) * 1.2, from = lift(player.pos, 1.5);
    const to = from.clone().add(new THREE.Vector3(Math.sin(a) * 3, 16, Math.cos(a) * 3));
    after(i * 0.025, () => beam(from, to, i % 2 ? c : 0xffffff, 0.05, 0.3, 0.9));
  }
  sfx.technique('flechas', 'cast');
  // a ring opens over the onis, the arrows come out of it
  const sky = () => ground(centre.x, centre.z).setY(surfaceY(centre.x, centre.z) + VOLLEY_SKY);
  const floor = () => ground(centre.x, centre.z).setY(surfaceY(centre.x, centre.z) + 0.08);
  runeCircle(sky(), c, VOLLEY_R + 0.6, VOLLEY_TIME + 0.4, 0.7, 2.6, sky);
  runeCircle(floor(), c, VOLLEY_R, VOLLEY_TIME + 0.4, 0.3, -2, floor);
  const slant = ahead().multiplyScalar(-4);
  let t = 0, spawn = 0.2, retarget = 0.5, n = 0;
  actives.push(dt => {
    t += dt;
    if ((retarget -= dt) <= 0) { retarget = 0.5; aim(); }
    spawn -= dt;
    while (spawn <= 0 && t < VOLLEY_TIME) {
      spawn += VOLLEY_EVERY;
      const a = rnd(0, Math.PI * 2), r = VOLLEY_R * Math.sqrt(Math.random());
      // Alternate aimed arrows between living targets. Keep the rest as area denial.
      const targets = n % 6 === 0 ? nearest(16, 4) : [];
      const p = targets.length ? targets[(n/6) % targets.length].g.position : null;
      arrow(p ? ground(p.x,p.z) : ground(centre.x + Math.sin(a)*r, centre.z + Math.cos(a)*r), slant, !!p, 1);
      n++;
    }
    if (t < VOLLEY_TIME) return true;
    const last = nearest(16, 1)[0]?.g.position ?? centre;
    arrow(ground(last.x, last.z), slant, true, 4);
    return false;
  });
}

function arrow(to: V3, slant: V3, loud: boolean, size: number) {
  const big = size > 1, c = color('flechas');
  const start = to.clone().add(slant).setY(to.y + VOLLEY_SKY), fall = big ? 0.42 : 0.3;
  const g = new THREE.Group(), shaft = new THREE.Mesh(BOX, arrowMat), head = new THREE.Mesh(ARROWHEAD, arrowHeadMat), trail = new THREE.Mesh(FLETCHING, arrowTrailMat);
  shaft.scale.set(.045, .045, 1.05); head.scale.set(.137, .137, .28); head.position.z = 0.55;
  trail.rotation.z = to.x + to.z;
  g.add(shaft, head, trail);
  g.scale.setScalar(size);
  g.position.copy(start); g.lookAt(to);
  const flight = to.clone().sub(start);
  addProp(g, [], fall + (big ? 1.8 : 1.3), p => {
    if (p.t < fall) {
      g.position.copy(start).addScaledVector(flight, p.t / fall);
      if (big || Math.random() < 0.3) spray('glow', g.position, c, big ? 3 : 1, 0.3, big ? 0.16 : 0.08, { gravity: -0.2, life: 0.5, color2: 0xffffff });
      return;
    }
    // The light recedes toward the nock on contact.
    trail.scale.z = Math.max(.01,1-(p.t-fall)*7);
    trail.visible = trail.scale.z > .01;
    g.position.copy(to).addScaledVector(flight, -0.28 * size / flight.length());   // stuck in the ground
    g.scale.setScalar(size * Math.max(0.01, 1 - Math.max(0, p.t - fall - (big ? 1.5 : 1)) / 0.3));
  });
  if (loud) sfx.technique('flechas', 'cast', panOf(to.x, to.z));
  after(fall, () => {
    if (!big) {
      fragments('flechas', lift(to, 0.15), Math.random() < 0.5 ? 0xffb0d0 : 0xd8c8b0, 3, 2, 0.1);
      // Petal-shaped marks briefly pinpoint the falling volley.
      if (loud) {
        const ink = strokeMaterial(), petals = new THREE.Mesh(ARROW_BLOOM, ink);
        petals.position.copy(lift(to,.11));
        addProp(petals, [ink], .56, p => {
          const u = p.t/p.life;
          petals.scale.setScalar(1.24*(1-(1-u)**4));
          petals.rotation.y = u*1.46;
          ink.opacity = 1-u;
        });
      }
      // each arrow kicks up a little dust and a sprinkle of blossom light
      spray('ember', lift(to, 0.15), 0x9a8a70, 6, 3, 0.05, { gravity: 14, life: 0.6, color2: 0x655a48 });
      if (Math.random() < 0.4) spray('smoke', lift(to, 0.2), 0x9a8a70, 1, 0.5, 0.6, { gravity: -0.2, life: 1, drag: 0.93, grow: 1, color2: 0x655a48 });
      spray('petal', lift(to, 0.4), 0xffc2da, 2, 2.5, 0.11, { gravity: 2, life: 1.2, flutter: 0.9, spin: 6, color2: 0xffffff });
      let hits = 0;
      for (const e of near(to.x, to.z, 1.25)) { strike('flechas', e, 1.15, 0.35, flight, 2.5); fragments('flechas', chest(e), c, 8, 3, 0.12); hits++; }
      if (hits) sfx.technique('flechas', 'strike', panOf(to.x, to.z));
      return;
    }
    let hits = 0;
    for (const e of near(to.x, to.z, 3.5)) {
      strike('flechas', e, 3, 1.2, new THREE.Vector3(e.g.position.x - to.x, 0, e.g.position.z - to.z), 9);
      hits++;
    }
    dome(to, c, 4.5, 0.45); groundRing(to, c, 5.5, 0.5); pillar(to, 0xffffff, 10, 0.6, 0.35, 0.7);
    debris(to, 8, 8); dust(to, 50, 7);
    fragments('flechas', lift(to, 0.6), 0xffb0d0, 90, 8, 0.16);
    spray('petal', lift(to, 1), 0xffc2da, 80, 7, 0.16, { gravity: 1.4, life: 2.6, drag: 0.94, flutter: 1.4, spin: 7, color2: 0xffffff });
    flare(lift(to, 1), c, { size: 1.3, life: 0.55 });
    impactLight(to, c, 110, 0.4); impactFlash(c, 0.5);
    sfx.technique('flechas', 'finish', panOf(to.x, to.z), hits ? 1 : .8);
    state.shake = Math.max(state.shake, 0.7);
  });
}

// ------------------------------------------------------------ Ojo del Tifón
const TWISTER_TIME = 6, TWISTER_SPEED = 5, TWISTER_PULL = 6.5, TWISTER_HIT = 2.4, TWISTER_EVERY = 0.25;

function startTornado() {
  const c = color('tornado'), dir = ahead(), pos = player.pos.clone().addScaledVector(dir, 2);
  const g = new THREE.Group();
  ribbons('tornado', pos, TWISTER_TIME+.25, (mesh, t, age) => {
    mesh.position.set(pos.x, surfaceY(pos.x,pos.z), pos.z);
    const r = TWISTER_PULL * Math.min(1, age*4) * (1+.06*Math.sin(age*7));
    mesh.scale.set(r, 1-t**10, r);
    mesh.rotation.y = age*3.8;
  });
  const funnelMat = makeVortexFunnelMat(0x94ffea, 0x00729b, .56);
  const innerFunnelMat = makeVortexFunnelMat(c, 0x06625b, .48);
  const baseMat = makeShockRingMat(0xffffff, c, 0.72);
  const threads = preserveInk(strokeMaterial(.95, false));
  preserveInk(funnelMat);
  preserveInk(innerFunnelMat);
  const mats = [funnelMat, innerFunnelMat, baseMat, threads];
  // Smooth volumetric helical wind funnels (outer + counter-spinning inner core)
  const funnel = new THREE.Mesh(FUNNEL, funnelMat);
  funnel.position.y = 2.9;
  g.add(funnel);
  const innerFunnel = new THREE.Mesh(FUNNEL, innerFunnelMat);
  innerFunnel.position.y = 2.75;
  innerFunnel.scale.set(0.6, 0.95, 0.6);
  g.add(innerFunnel);
  const gusts = new THREE.Mesh(VORTEX, threads);
  g.add(gusts);
  // what it has swallowed: stones and leaves whirling round it
  const leafMat = fixedGlow(0x9dffb0, 0.9);
  const caught: { m: THREE.Mesh; a: number; h: number; w: number }[] = [];
  for (let i = 0; i < 34; i++) {
    const leaf = i % 3 === 0, m = new THREE.Mesh(leaf ? BOX : ROCK, leaf ? leafMat : stone);
    if (leaf) m.scale.set(0.22, 0.02, 0.12); else m.scale.setScalar(rnd(0.12, 0.26));
    g.add(m); caught.push({ m, a: rnd(0, Math.PI * 2), h: rnd(0.2, 5.4), w: rnd(5, 9.5) });
  }
  const base = new THREE.Mesh(PLANE_2, baseMat); base.rotation.x = -Math.PI / 2; base.scale.setScalar(2.9); base.position.y = 0.1; g.add(base);
  g.position.set(pos.x, surfaceY(pos.x, pos.z), pos.z); g.scale.set(1, 0.3, 1);
  addProp(g, mats, TWISTER_TIME + 0.35, (p, dt) => {
    g.position.set(pos.x, surfaceY(pos.x, pos.z), pos.z);
    g.rotation.y += dt * 9;
    innerFunnel.rotation.y -= dt * 15;
    gusts.rotation.y = -p.t*3.8;
    gusts.scale.x = 1 + .09*Math.sin(p.t*8);
    for (const s of caught) {
      s.a += dt * s.w; s.h = (s.h + dt * 1.7) % 5.4;
      const r = 0.55 + s.h * 0.36;
      s.m.position.set(Math.sin(s.a) * r, s.h, Math.cos(s.a) * r); s.m.rotation.x += dt * 8; s.m.rotation.z += dt * 6;
    }
    const k = p.t > TWISTER_TIME ? 1 - (p.t - TWISTER_TIME) / 0.35 : Math.min(1, p.t / 0.2), wide = p.t > TWISTER_TIME ? 2 - k : 1;
    funnelMat.uniforms.uOpacity.value = .56 * k;
    innerFunnelMat.uniforms.uOpacity.value = 0.48 * k;
    baseMat.uniforms.uOpacity.value = 0.72 * k;
    threads.opacity = .95 * k;
    g.scale.set(wide, 0.3 + 0.7 * k, wide);
  });
  flare(lift(pos, 2.5), c, { size: 1.1, life: 0.5 });
  sfx.technique('tornado', 'cast');
  let t = 0, next = 0, whoosh = 0;
  actives.push(dt => {
    t += dt;
    // it drifts towards the nearest oni in its path
    const prey = enemies.filter(e => canTargetEnemy(e) && flatDist(e, pos.x, pos.z) < 9)
      .sort((a, b) => flatDist(a, pos.x, pos.z) - flatDist(b, pos.x, pos.z))[0];
    if (prey) dir.lerp(new THREE.Vector3(prey.g.position.x - pos.x, 0, prey.g.position.z - pos.z).normalize(), Math.min(1, dt * 2)).normalize();
    pos.addScaledVector(dir, TWISTER_SPEED * (prey && flatDist(prey, pos.x, pos.z) < 1.5 ? 0.3 : 1) * dt);
    const gy = surfaceY(pos.x, pos.z);
    for (let k = 0; k < 4; k++) {
      // whirled round the funnel: wind motes, and leaves torn off and flung out of its top
      const a = rnd(0, Math.PI * 2), h = rnd(0, 5.4), r = 0.5 + h * 0.36;
      _drift.set(Math.cos(a) * 9, 2.5, -Math.sin(a) * 9);
      spray('glow', _sp.set(pos.x + Math.sin(a) * r, gy + h, pos.z + Math.cos(a) * r), k ? c : 0xffffff, 1, 0.5, 0.09, { gravity: -1, life: 0.6, drift: _drift, color2: 0xffffff });
      if (k < 2) spray('petal', _sp.set(pos.x + Math.sin(a) * r, gy + h, pos.z + Math.cos(a) * r), 0x9dffb0, 1, 1, 0.13,
        { gravity: 1.5, life: 1.8, drag: 0.95, flutter: 1.4, spin: 12, drift: _drift, color2: 0x4fae5c });
    }
    // a skirt of dust churning round its foot
    if (Math.random() < 0.7) {
      const a = rnd(0, Math.PI * 2);
      _drift.set(Math.cos(a) * 3 - Math.sin(a) * 5, 0.8, Math.sin(a) * 3 + Math.cos(a) * 5);
      spray('smoke', _sp.set(pos.x + Math.cos(a) * 1.2, gy + 0.3, pos.z + Math.sin(a) * 1.2), 0x9a8a70, 1, 0.4, 1,
        { gravity: -0.4, life: 1.4, drag: 0.93, grow: 1.2, drift: _drift, color2: 0x655a48 });
    }
    if ((whoosh -= dt) <= 0) { whoosh = 0.5; sfx.technique('tornado', 'cast', panOf(pos.x, pos.z), .7); }
    while (t >= next && next < TWISTER_TIME) {
      next += TWISTER_EVERY;
      let hits = 0;
      for (const e of near(pos.x, pos.z, TWISTER_PULL)) {
        const d = flatDist(e, pos.x, pos.z);
        provoke(e);
        if (d > 1) e.knock.set(pos.x - e.g.position.x, 0, pos.z - e.g.position.z).normalize().multiplyScalar(e.big ? 3 : 8);
        if (d < TWISTER_HIT + 0.4 * e.scale) { strike('tornado', e, 1.2, 0.5); fragments('tornado', chest(e), c, 8, 3, 0.12); hits++; }
      }
      if (hits) sfx.technique('tornado', 'strike', panOf(pos.x, pos.z));
    }
    if (t < TWISTER_TIME) return true;
    // it bursts: everything it carried flies out
    const at = ground(pos.x, pos.z);
    let hits = 0;
    for (const e of near(at.x, at.z, 4)) {
      strike('tornado', e, 2, 0.8, new THREE.Vector3(e.g.position.x - at.x, 0, e.g.position.z - at.z), 11); hits++;
    }
    dome(at, c, 5.5, 0.4); groundRing(at, c, 6.5, 0.5);
    debris(lift(at, 2), 12, 10); debris(lift(at, 2), 8, 9, leafMat, 0.14, BOX);
    fragments('tornado', lift(at, 2), c, 90, 9, 0.15);
    spray('petal', lift(at, 2.5), 0x9dffb0, 120, 11, 0.14, { gravity: 1.5, life: 2.6, drag: 0.94, flutter: 1.4, spin: 10, color2: 0x4fae5c });
    dust(at, 70, 9);
    impactLight(at, c, 90, 0.35); impactFlash(c, 0.35);
    sfx.technique('tornado', 'finish', panOf(at.x, at.z), hits ? 1 : .75);
    state.shake = Math.max(state.shake, 0.45);
    return false;
  });
}

// ------------------------------------------------------------ Lluvia de Meteoros
const METEORS = 10, METEOR_RANGE = 16, METEOR_R = 3.5, METEOR_FALL = 0.5, BURN_TICKS = 3, BURN_EVERY = 0.6, RIFT_H = 30;
const scorchMat = tagMat(new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, opacity: 0.78, depthWrite: false }), CLS.ground);

function startMeteoro() {
  const c = color('meteoro'), ts = nearest(METEOR_RANGE, METEORS), sky = lift(player.pos, RIFT_H);
  // a burning swirling rift opens high above, a wide glow hanging under it
  const time = 0.12 + METEORS * 0.24 + 0.35;
  const riftMat = makeStormPortalMat(0xfff0c0, c, 0.9);
  const rift = new THREE.Mesh(PLANE_2, riftMat);
  rift.rotation.x = Math.PI / 2; rift.position.copy(sky); rift.scale.setScalar(11);
  addProp(rift, [riftMat], time, (p, dt) => {
    rift.rotation.z += dt * 1.8;
    const open = Math.min(1, p.t / 0.18), close = Math.min(1, (p.life - p.t) / 0.4);
    riftMat.uniforms.uOpacity.value = 0.9 * Math.min(open, close);
  });
  runeCircle(lift(sky, -0.5), 0xffd089, 6.2, time, 0.65, -2);
  pillar(lift(sky, -9), c, 9, 6.5, time, 0.2);
  for (let i = 0; i < METEORS; i++) {
    const e = ts.length ? ts[i % ts.length] : null;
    after(0.12 + i * 0.24, () => {
      let at: V3;
      const victim = e && alive(e) ? e : nearest(METEOR_RANGE, 1)[0];
      if (victim) at = ground(victim.g.position.x + rnd(-0.7, 0.7), victim.g.position.z + rnd(-0.7, 0.7));
      else { const a = rnd(0, Math.PI * 2), r = rnd(4, 10); at = ground(player.pos.x + Math.sin(a) * r, player.pos.z + Math.cos(a) * r); }
      meteor(at, sky, i === 0);
    });
  }
  sfx.technique('meteoro', 'cast');
  state.shake = Math.max(state.shake, 0.3);
}

function meteor(at: V3, sky: V3, first: boolean) {
  const c = color('meteoro');
  flare(at, c, { pre: METEOR_FALL, life: 0, lift: 0.3 });
  runeCircle(lift(at, 0.08), c, METEOR_R, METEOR_FALL, 0.52, 3);
  const core = tagMat(new THREE.MeshStandardMaterial({
    color: 0x331722, emissive: 0x440e03, flatShading: true, roughness: .8
  }), CLS.fx);
  const fire = preserveInk(makeFireBladeMat(0xffc339, 0xff4104, 0x9b0700, .72));
  const g = new THREE.Group();
  const rock = new THREE.Mesh(ROCK, core); rock.scale.setScalar(.95);
  const magma = new THREE.Mesh(ROCK, fixedGlow(0xff4506,.67));
  magma.scale.setScalar(.92);
  magma.rotation.set(.31,.78,.94);
  rock.add(magma);
  const cone = new THREE.Mesh(REENTRY_CONE, fire);
  cone.rotation.y = Math.PI; cone.position.z = -2.36; cone.scale.set(.76,.76,1);
  const tail = new THREE.Mesh(REENTRY_CONE, fire);
  tail.rotation.y = Math.PI; tail.scale.set(.53, .53, 2.2); tail.position.z = -4.2;
  g.add(rock, cone, tail);
  const cinders = new THREE.Mesh(METEOR_TRAILS, fixedGlow(0xff6510,.86));
  g.add(cinders);
  const start = sky.clone().add(new THREE.Vector3(rnd(-6, 6), 0, rnd(-6, 6)));
  g.position.copy(start); g.lookAt(at);
  addProp(g, [core, fire], METEOR_FALL, (p, dt) => {
    const k = p.t / p.life;
    // Atmospheric braking gives the low-altitude trail time to read before impact.
    g.position.lerpVectors(start, at, k + .48*k*(1-k));
    cinders.rotation.z += dt*4;
    rock.rotation.x += dt * 9; cone.rotation.z += dt * 11;
    tail.scale.z = 1.6 + 1.2 * k; tail.position.z = -.85 - 1.8*tail.scale.z;
    fragments('meteoro', g.position.clone(), Math.random() < 0.5 ? c : 0xffd089, 3, 2.5, 0.22);
    // it sheds burning fragments and leaves a long trail of smoke across the sky
    spray('ember', g.position, 0xffe08a, 5, 3, 0.1, { gravity: 3, life: 0.9, drag: 0.95, jitter: 0.5, color2: 0xff3c00 });
    spray('smoke', g.position, 0x3a2e28, 1, 0.5, 1.4, { gravity: -0.3, life: 2, drag: 0.95, grow: 1, jitter: 0.4, noFloor: true, color2: 0x5a4a40 });
  });
  after(METEOR_FALL, () => {
    const yaw = rnd(0, Math.PI*2);
    ribbons('meteoro', at, .81, (mesh, t) => {
      const r = METEOR_R * (1-(1-t)**3);
      mesh.scale.set(r, 4*t*(1-t), r);
      mesh.rotation.y = yaw;
    });
    let hits = 0;
    for (const e of near(at.x, at.z, METEOR_R)) {
      strike('meteoro', e, 6, 1, new THREE.Vector3(e.g.position.x - at.x, 0, e.g.position.z - at.z), 9);
      if (canTargetEnemy(e)) burning.set(e, { ticks: BURN_TICKS, t: BURN_EVERY });
      hits++;
    }
    pillar(at, 0xff4708, 7, .87, .32, .51);
    dome(at, 0xff571c, METEOR_R + 1.2, .45, .46); groundRing(at, c, METEOR_R + 1.8, 0.55);
    // the crater: a charred cracked decal with a cooling ring of embers
    const scorch = new THREE.Mesh(PLANE_2, scorchMat);
    scorch.rotation.x = -Math.PI / 2; scorch.rotation.z = rnd(0, Math.PI * 2);
    scorch.position.set(at.x, at.y + 0.05, at.z); scorch.scale.setScalar(METEOR_R * 0.85);
    addProp(scorch, [], 3.5, p => scorch.scale.setScalar(METEOR_R * 0.85 * Math.min(1, (p.life - p.t) / 0.8 + 0.2)));
    const emberMat = makeShockRingMat(0xffd089, c, 0.82), ember = new THREE.Mesh(PLANE_2, emberMat);
    ember.rotation.x = -Math.PI / 2; ember.position.set(at.x, at.y + 0.08, at.z); ember.scale.setScalar(METEOR_R * 0.82);
    addProp(ember, [emberMat], 3.2, p => { emberMat.uniforms.uOpacity.value = 0.82 * (1 - p.t / p.life) * (0.75 + 0.25 * Math.sin(p.t * 17)); });
    debris(at, 9, 10); dust(at, 40, 7);
    fragments('meteoro', lift(at, 0.5), c, 90, 9, 0.2);
    fragments('meteoro', lift(at, 0.4), 0xffd089, 40, 6, 0.16);
    spray('ember', lift(at, 0.5), 0xffe08a, 120, 12, 0.09, { gravity: 9, life: 1.5, drag: 0.97, color2: 0xff3c00 });
    // the crater keeps smoking and spitting embers for a while
    for (let k = 0; k < 10; k++) after(0.15 + k * 0.25, () => {
      spray('smoke', _sp.set(at.x + rnd(-1, 1), at.y + 0.4, at.z + rnd(-1, 1)), 0x2e2622, 2, 0.6, 1.2,
        { gravity: -1.4, life: 2.4, drag: 0.94, grow: 1, jitter: 0.5, color2: 0x4d4038 });
      spray('ember', _sp.set(at.x, at.y + 0.3, at.z), 0xffd089, 6, 2, 0.08, { gravity: -2.5, life: 1.4, drag: 0.95, flutter: 0.8, jitter: 1, color2: 0xff3c00 });
    });
    flare(lift(at, 0.6), c, { size: 1.2, life: 0.5 });
    impactLight(at, c, 130, 0.4); impactFlash(c, first ? 0.5 : 0.22);
    sfx.technique('meteoro', first ? 'finish' : 'strike', panOf(at.x, at.z), hits ? 1 : .85);
    state.shake = Math.max(state.shake, 0.65);
  });
}

// ------------------------------------------------------------ Aliento Glacial
const FROST_RANGE = 11, FROST_HALF = 0.9, FROST_TIME = 0.6, FROZEN = 3, FROZEN_BIG = 1.3;
const iceMat = makeFresnelShellMat(0xffffff, TECHNIQUES.hielo.color, 0.72, 1.7);
const iceShards = frostCluster(), glacial = preserveInk(frostMaterial(false)), iceWhite = preserveInk(frostMaterial(true));

function startHielo() {
  const c = color('hielo'), origin = player.pos.clone(), dir = ahead(), face = player.face, cos = Math.cos(FROST_HALF);
  const hit = new Set<Enemy>();
  const mouth = lift(origin.clone().addScaledVector(dir, 0.8), 1.4);
  fragments('hielo', mouth, c, 50, 6, 0.15);
  flare(lift(origin.clone().addScaledVector(dir, 2), 1.6), c, { size: 1.1, life: 0.5 });
  ribbons('hielo', origin, 1.35, (mesh, t, age) => {
    const r = FROST_RANGE * Math.min(1, age/FROST_TIME);
    mesh.rotation.y = face;
    mesh.scale.set(r, 1-.94*t**3, r);
  });
  const frost = frozenGround(origin,face,FROST_RANGE,FROST_HALF,frostTex);
  preserveInk(frost.material);
  addProp(frost, [frost.material], 3.6, p => {
    frost.material.uniforms.reach.value = .14 + .92*Math.min(1,p.t/FROST_TIME);
    frost.material.uniforms.fade.value = Math.min(1,p.life-p.t);
  }, undefined, frost.geometry);
  impactLight(mouth, c, 70, 0.6);
  sfx.technique('hielo', 'cast');
  let t = 0, nextSpike = 1.4;
  actives.push(dt => {
    const mist = state.viewMode === 'hybrid' ? .57 : 1;
    const before = Math.min(1, t / FROST_TIME) * FROST_RANGE;
    t += dt;
    const r = Math.min(1, t / FROST_TIME) * FROST_RANGE;
    // streaks of icy wind shooting ahead, and snow on the front
    for (let k = 0; k < 3; k++) {
      const a = face + rnd(-FROST_HALF, FROST_HALF) * 0.85, len = rnd(2, 4);
      const tip = new THREE.Vector3(origin.x + Math.sin(a) * r, origin.y + rnd(0.3, 1.6), origin.z + Math.cos(a) * r);
      beam(tip.clone().lerp(mouth, Math.min(0.9, len / Math.max(1, r))), tip, k ? c : 0xffffff, 0.04, 0.12, 0.8);
    }
    for (let k = 0; k < 6; k++) {
      const a = face + rnd(-FROST_HALF, FROST_HALF), x = origin.x + Math.sin(a) * r, z = origin.z + Math.cos(a) * r, gy = surfaceY(x, z);
      _drift.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(4);
      // snow flurrying off the front, and an icy mist rolling low behind it
      spray('glow', _sp.set(x, gy + rnd(0.2, 1.8), z), k % 3 ? 0xffffff : c, 3, 1.5, 0.08, { gravity: 0.8, life: 2.2, drag: 0.94, flutter: 0.9, drift: _drift, color2: 0xd8f6ff });
      if (k < 2) spray('smoke', _sp.set(x, gy + 0.3, z), 0xe2f6ff, 1, 0.5, 1.2*mist, { gravity: -0.1, life: 2.4, drag: 0.92, grow: .9*mist, drift: _drift.multiplyScalar(0.4), color2: 0xb0e4ff });
    }
    // spikes of ice rise behind the front
    while (nextSpike < r) {
      for (let s = 0; s < 3; s++) {
        const a = face + rnd(-FROST_HALF, FROST_HALF) * 0.9;
        iceSpike(ground(origin.x + Math.sin(a) * nextSpike, origin.z + Math.cos(a) * nextSpike), 0.6 + nextSpike / FROST_RANGE);
      }
      nextSpike += 1.5;
    }
    for (const e of enemies) {
      if (!canTargetEnemy(e) || hit.has(e)) continue;
      const dx = e.g.position.x - origin.x, dz = e.g.position.z - origin.z, d = Math.hypot(dx, dz), pad = 0.45 * e.scale;
      if (d < before - pad || d > r + pad) continue;
      if (d > 1.2 && (dx * dir.x + dz * dir.z) / d < cos) continue;
      hit.add(e); freeze(e);
    }
    if (t < FROST_TIME) return true;
    if (hit.size) { sfx.technique('hielo', 'strike'); impactFlash(c, 0.35); }
    return false;
  });
}

function iceSpike(at: V3, size: number, life = 2.8) {
  const m = new THREE.Mesh(iceShards, Math.random() < 0.3 ? iceWhite : glacial), h = rnd(.76,1.72) * size;
  spray('streak', lift(at,.28), 0xaaecff, 12, 7, .023, { gravity: 17, life: .76, lift: .7, color2: 0xffffff });
  m.rotation.set(rnd(-0.35, 0.35), rnd(0, Math.PI), rnd(-0.35, 0.35));
  m.position.copy(at); m.scale.setScalar(0.001);
  addProp(m, [], life, p => {
    const k = Math.max(.001,Math.min(1,p.t/.1,(life-p.t)/.4));
    m.scale.set(.28 * size * k, h * k, .28 * size * k);
    m.position.y = at.y + h * 0.4 * k;
  });
}

function freeze(e: Enemy) {
  const c = color('hielo');
  const hold = e.big ? FROZEN_BIG : FROZEN;
  strike('hielo', e, 3, hold / (e.big ? 0.45 : 1));
  e.knock.set(0, 0, 0);
  // a cluster of Fresnel-glowing crystals locks it in
  const mat = makeFresnelShellMat(0x249bd2, 0x93fcff, .5, 1.7), edge = makeFresnelShellMat(0x3cacfc, 0x9be8ff, .32, 2.4), g = new THREE.Group();
  preserveInk(mat); preserveInk(edge);
  const shell = new THREE.Mesh(ICE, mat), rime = new THREE.Mesh(ICE, edge);
  shell.scale.set(0.8, 1.3, 0.8); rime.scale.set(0.88, 1.42, 0.88); rime.rotation.y = 0.5; g.add(shell, rime);
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(iceShards, glacial), a = i / 5 * Math.PI * 2;
    s.position.set(Math.sin(a) * 0.55, rnd(-0.6, 0.4), Math.cos(a) * 0.55);
    s.rotation.set(Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7); s.scale.set(.22, rnd(.61, .96), .22); g.add(s);
  }
  g.position.copy(chest(e)); g.scale.setScalar(0.01);
  fragments('hielo', chest(e), 0xffffff, 20, 4, 0.12);
  addProp(g, [mat, edge], hold, p => {
    if (!alive(e)) { p.t = p.life; return; }
    // a faint cold vapour curls off the crystal while it holds
    if (Math.random() < 0.12) spray('smoke', g.position, 0xe2f6ff, 1, 0.3, 0.7 * e.scale, { gravity: 0.3, life: 1.4, drag: 0.94, grow: 0.8, jitter: 0.4 * e.scale, color2: 0xb0e4ff });
    if (Math.random() < 0.2) spray('glow', g.position, 0xffffff, 1, 0.4, 0.07, { gravity: 0.4, life: 0.8, jitter: 0.6 * e.scale, color2: c });
    g.position.set(e.g.position.x, e.g.position.y + 1.05 * e.scale, e.g.position.z);
    g.scale.setScalar(e.scale * Math.min(1, p.t / 0.12 + 0.01));
    // The edges brighten in the last quarter-second before the shell fractures.
    mat.uniforms.uOpacity.value = .4 + .09*Math.sin(p.t*9) + .34*THREE.MathUtils.smoothstep(p.t,hold-.25,hold);
  }, () => {
    // the ice shatters and cuts once more
    const at = g.position.clone();
    fragments('hielo', at, 0xffffff, 40, 6, 0.14); fragments('hielo', at, c, 30, 5, 0.12);
    debris(at, 8, 7, iceMat, 0.16, ICE);
    // glittering ice dust and a puff of cold vapour
    spray('ember', at, 0xffffff, 60, 7, 0.06, { gravity: 9, life: 1.3, drag: 0.96, color2: c });
    spray('smoke', at, 0xe2f6ff, 4, 1.5, 1, { gravity: -0.3, life: 1.6, drag: 0.92, grow: 1.1, jitter: 0.4, color2: 0xb0e4ff });
    if (alive(e)) { strike('hielo', e, 3, 0.3); sfx.technique('hielo', 'finish', panOf(e.g.position.x, e.g.position.z)); }
  });
}

// ------------------------------------------------------------ Grieta del Trueno
const CRACK_LEN = 18, CRACK_SPEED = 30, CRACK_STEP = 1.1, CRACK_W = 2.3;

function startTierra() {
  const c = color('tierra'), origin = player.pos.clone(), dir = ahead();
  const hit = new Set<Enemy>();
  dust(origin, 50, 6);
  groundRing(origin, c, 3, 0.4); dome(origin, c, 2.5, 0.3);
  debris(origin, 6, 7);
  impactLight(origin, c, 80, 0.4);
  sfx.technique('tierra', 'cast');
  state.shake = Math.max(state.shake, 0.5);
  let front = 0, nextFang = 1, crackAt = lift(origin, 0.06), along = 0, zig = 0, sparkT = 0;
  actives.push(dt => {
    const before = front;
    front = Math.min(CRACK_LEN, front + CRACK_SPEED * dt);
    // the glowing crack itself, a zigzag of magma-light over the ground
    while (along < front - 0.6) {
      along += rnd(0.6, 1);
      zig = THREE.MathUtils.clamp(zig + rnd(-0.6, 0.6), -0.8, 0.8);
      const next = ground(origin.x + dir.x * along + dir.z * zig, origin.z + dir.z * along - dir.x * zig);
      next.y += 0.06;
      crackLine(crackAt, next, c);
      crackAt = next;
    }
    while (nextFang <= front) {
      const side = rnd(-0.6, 0.6);
      const point = ground(origin.x + dir.x * nextFang, origin.z + dir.z * nextFang);
      fang(ground(point.x + dir.z * side, point.z - dir.x * side), c, 1);
      if (Math.round((nextFang-1)/CRACK_STEP) % 2 === 0) {
        ribbons('tierra', point, .92, (mesh, t) => {
          mesh.rotation.y = Math.atan2(dir.x,dir.z) + side*.31;
          mesh.scale.set(CRACK_W*(1-(1-t)**8), (1+.5*side)*Math.sin(Math.PI*t)**.6, 1);
        });
      }
      nextFang += CRACK_STEP;
    }
    // volumetric lightning crackles out of the fissure
    if ((sparkT -= dt) <= 0) {
      sparkT = 0.055;
      const base = lift(crackAt, 0.12);
      const top = base.clone().add(new THREE.Vector3(rnd(-1.2, 1.2), rnd(1.8, 3.6), rnd(-1.2, 1.2)));
      spawnMiniArc(base, top, 0xffffff, 0x9fd0ff, { steps: 5, spread: 0.42, radius: 0.04, life: 0.18, fork: true });
    }
    impactLight(crackAt, c, 60, 0.15);
    // molten sparks spit out of the fresh fissure, and grit sprays up beside it
    spray('ember', lift(crackAt, 0.1), 0xffd089, 6, 4, 0.08, { gravity: 9, life: 1, drag: 0.96, lift: 1.2, jitter: 0.4, color2: 0xff5a10 });
    if (Math.random() < 0.5) dust(crackAt, 10, 4);
    let hits = 0;
    for (const e of enemies) {
      if (!canTargetEnemy(e) || hit.has(e)) continue;
      const dx = e.g.position.x - origin.x, dz = e.g.position.z - origin.z, pad = 0.45 * e.scale;
      const ahead2 = dx * dir.x + dz * dir.z, side = dx * dir.z - dz * dir.x;
      if (ahead2 < before - pad || ahead2 > front + pad || ahead2 < -0.5 || Math.abs(side) > CRACK_W + pad) continue;
      hit.add(e);
      const s = Math.sign(side) || 1;
      strike('tierra', e, 7, 1.4, new THREE.Vector3(dir.z * s + dir.x * 0.4, 0, -dir.x * s + dir.z * 0.4), 8);
      const at = chest(e);
      fragments('tierra', at, c, 20, 6, 0.15); sparkBurst(at, 14, 6);
      flare(at, 0xffe2a0, { size: 0.8, life: 0.4 });
      hits++;
    }
    if (hits) { sfx.technique('tierra', 'strike'); state.shake = Math.max(state.shake, 0.35); }
    if (front < CRACK_LEN) return true;
    // the end of the crack: one great fang bursts out
    const end = ground(origin.x + dir.x * CRACK_LEN, origin.z + dir.z * CRACK_LEN);
    fang(end, c, 2.6);
    dome(end, c, 4.5, 0.4); groundRing(end, c, 5, 0.5);
    debris(end, 12, 11); dust(end, 60, 8);
    spray('ember', lift(end, 1), 0xffd089, 140, 13, 0.09, { gravity: 10, life: 1.4, drag: 0.97, color2: 0xff5a10 });
    spray('glow', lift(end, 1.5), 0xbfe0ff, 40, 6, 0.12, { gravity: 2, life: 0.9, drag: 0.93, color2: 0x7ab0ff });
    impactLight(end, c, 120, 0.4); impactFlash(c, 0.45);
    for (const e of near(end.x, end.z, 3.5)) if (!hit.has(e)) strike('tierra', e, 7, 1.4, new THREE.Vector3(e.g.position.x - end.x, 0, e.g.position.z - end.z), 9);
    sfx.technique('tierra', 'finish');
    state.shake = Math.max(state.shake, 0.8);
    return false;
  });
}

function crackLine(a: V3, b: V3, c: number) {
  const coreMat = glow(0xfff0c8, 1), haloMat = glow(c, 0.45), g = new THREE.Group();
  const core = new THREE.Mesh(BOX, coreMat), halo = new THREE.Mesh(BOX, haloMat);
  g.add(core, halo);
  const len = Math.max(0.01, a.distanceTo(b));
  g.position.copy(a).lerp(b, 0.5); g.lookAt(b);
  core.scale.set(0.12, 0.04, len); halo.scale.set(0.6, 0.03, len * 1.1);
  // a branching magma fissure burnt into the ground under the line, cooling from white-gold to ember red
  const scarMat = tagMat(new THREE.MeshBasicMaterial({
    map: fissureTex, color: 0xffe0a0, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }), CLS.fx);
  const scar = new THREE.Mesh(PLANE_2, scarMat);
  // the texture's fissure runs along its width: turned a quarter so it follows the crack (the group looks along it)
  scar.rotation.set(-Math.PI / 2, 0, Math.PI / 2); scar.scale.set(len * 0.6, 0.9, 1);
  g.add(scar);
  addProp(g, [coreMat, haloMat, scarMat], 2.6, p => {
    const k = p.t / p.life, flick = 0.8 + 0.2 * Math.sin(p.t * 40 + a.x);
    coreMat.opacity = Math.max(0, 1 - k * 1.6) * flick; haloMat.opacity = 0.45 * (1 - k) * flick;
    scarMat.color.setRGB(1, 0.88 - 0.5 * k, 0.62 - 0.5 * k);
    scarMat.opacity = 0.95 * (1 - k * k) * flick;
  });
}

function fang(at: V3, c: number, size: number) {
  const m = new THREE.Mesh(FANG, strata), s = rnd(0.8, 1.35) * size;
  m.scale.set(.86*s, s, .86*s); m.rotation.set(rnd(-.45, .45), rnd(0, Math.PI), rnd(-.45, .45));
  const top = at.y + .63 * s, low = at.y - 1.2 * s;
  m.position.set(at.x, low, at.z);
  addProp(m, [], 1.1 + (size > 1 ? 0.6 : 0), p => {
    const end = p.life - 0.3, k = p.t < 0.08 ? p.t / 0.08 : p.t > end ? 1 - (p.t - end) / 0.3 : 1;
    m.position.y = low + (top - low) * k;
  });
  dust(at, 8 * size, 4);
  fragments('tierra', lift(at, 0.6), c, Math.round(6 * size), 5, 0.1);
  if (Math.random() < 0.5 || size > 1) debris(lift(at, 0.4), Math.round(2 * size), 6 * Math.sqrt(size), stone, 0.15 * size);
}

// ------------------------------------------------------------ temple techniques
function nearestGround(range: number) {
  const p = nearest(range,1)[0]?.g.position ?? player.pos.clone().addScaledVector(ahead(),6);
  return ground(p.x,p.z);
}

function startScythes() {
  const c = color('guadanas'), pass = .72, duration = pass*6;
  const radius = (t: number) => 4.25-3.75*Math.cos(Math.PI*t/pass);
  ribbons('guadanas',player.pos,duration+.28,(m,t,age) => {
    m.position.copy(player.pos);
    m.rotation.y = age*9;
    const r = radius(Math.min(duration,age));
    m.scale.set(r,1-.65*t**10,r);
  });
  // Sweep the full interval and split at each reversal so a dropped frame cannot skip a cut.
  const hit = new Set<Enemy>();
  let time = 0, leg = 0;
  sfx.technique('guadanas','cast');
  actives.push(dt => {
    const end = Math.min(duration,time+dt);
    while (time < end) {
      const turn = (leg+1)*pass;
      const from = radius(time);
      time = Math.min(end,turn);
      const to = radius(time);
      for (const e of near(player.pos.x,player.pos.z,8)) {
        if (hit.has(e)) continue;
        const d = flatDist(e,player.pos.x,player.pos.z), pad = .46*e.scale;
        if (d < Math.min(from,to)-pad || d > Math.max(from,to)+pad) continue;
        hit.add(e);
        strike('guadanas',e,leg===5 ? 6 : 3.6,leg===5 ? .8 : 0);
        fragments('guadanas',chest(e),c,12,5,.13);
      }
      if (time === turn) {
        sfx.technique('guadanas',leg===5 ? 'finish' : 'swing',0,.62);
        hit.clear();
        leg++;
      }
    }
    return time < duration;
  });
}

function startBreath() {
  const c = color('aliento'), reach = 12;
  sfx.technique('aliento','cast');
  ribbons('aliento',player.pos,4.32,(m,_t,age) => {
    m.position.copy(player.pos);
    m.rotation.y = player.face;
    const r = reach*Math.min(1,age*5);
    m.scale.set(r,1+.13*Math.sin(23*age),r);
  });
  // Sample the current facing on each breath. The player can sweep the cone across a crowd.
  for (let i=0;i<10;i++) after(.22+i*.42,() => {
    const dir = ahead(), last = i===9;
    for (const e of near(player.pos.x,player.pos.z,reach)) {
      const dx = e.g.position.x-player.pos.x, dz = e.g.position.z-player.pos.z;
      const forward = dx*dir.x+dz*dir.z;
      if (forward<0 || Math.abs(dx*dir.z-dz*dir.x) > forward*.58+.4*e.scale) continue;
      strike('aliento',e,last ? 5 : 2.35,last ? 1 : 0,dir,last ? 12 : 0);
      fragments('aliento',chest(e),c,11,4,.13);
    }
    const mouth = lift(player.pos,1.24).addScaledVector(dir,.72);
    spray('ember',mouth,0xfff99a,48,6,.14,{drift:dir.multiplyScalar(22),gravity:-1,life:.76,drag:.98,color2:0xff3600});
    impactLight(mouth,c,32,.41);
    sfx.technique('aliento',last ? 'finish' : 'strike',0,last ? .92 : .44);
  });
}

function startGeysers() {
  const c = color('geiser');
  sfx.technique('geiser','cast');
  for (let i=0;i<4;i++) after(.04+i*1.03,() => {
    const at = nearestGround(15);
    runeCircle(lift(at,.09),c,4,.48,.64,2);
    after(.38,() => {
      const targets = near(at.x,at.z,4);
      for (const e of targets) {
        strike('geiser',e,5.5,.62);
        fragments('geiser',chest(e),c,18,5,.15);
      }
      if (targets.length && player.hp > 0 && player.hp < player.maxHp) {
        player.hp = Math.min(player.maxHp,player.hp+4);
        fragments('geiser',lift(player.pos,1),0x9fffd9,14,3,.12);
      }
      ribbons('geiser',at,1.16,(m,t) => {
        const r = .3+.8*Math.sin(Math.PI*t);
        m.scale.set(r,Math.sin(Math.PI*Math.sqrt(t)),r);
        m.rotation.y = t*2;
      });
      pillar(at,c,6.6,.72,.65,.55);
      groundRing(at,c,4);
      spray('glow',lift(at,.35),0xf2ffff,68,6,.1,{gravity:18,life:1.15,lift:1.4,color2:c});
      sfx.technique('geiser',i===3 ? 'finish' : 'strike',panOf(at.x,at.z));
    });
  });
}

function startChain() {
  const c = color('cadena');
  sfx.technique('cadena','cast');
  for (let round=0;round<3;round++) after(.11+round*1.26,() => {
    const used = new Set<Enemy>();
    function arc(from: V3) {
      let target: Enemy | undefined, best = used.size ? 7 : 14;
      for (const e of enemies) {
        if (!canTargetEnemy(e) || used.has(e)) continue;
        const d = flatDist(e,from.x,from.z);
        if (d <= best) { target = e; best = d; }
      }
      if (!target) {
        if (!used.size) spawnMiniArc(from,from.clone().addScaledVector(ahead(),9),0xffffff,c,{fork:true});
        return;
      }
      const to = chest(target), scale = Math.min(1.5,target.scale);
      used.add(target);
      spawnMiniArc(from,to,0xffffff,c,{fork:true,steps:16,spread:.61,radius:.094,life:.46});
      ribbons('cadena',to,.68,(m,t) => {
        m.rotation.y = 6*t;
        m.scale.setScalar((.9+.38*Math.sin(Math.PI*t))*scale);
      });
      strike('cadena',target,round===2 ? 9 : 6.5,round===2 ? 1.3 : .35);
      fragments('cadena',to,c,20,6,.13);
      sfx.technique('cadena',round===2 && used.size===1 ? 'finish' : 'strike',panOf(to.x,to.z),.7);
      if (used.size<5) after(.16,() => arc(to));
    }
    arc(lift(player.pos,1.35));
  });
}

function startPrison() {
  const at = nearestGround(14), c = color('prision'), radius = 5;
  sfx.technique('prision','cast');
  spawnGroundSeal(at,mandalaTex,c,{life:4.45,size:10,spin:.42,opacity:.68});
  ribbons('prision',at,4.44,(m,t,age) => {
    const open = Math.min(1,age*3), burst = Math.max(0,age-4)/.44;
    const r = radius*(1+.62*burst);
    m.scale.set(r,open*(1-burst),r);
    m.rotation.y = .55*t;
  });
  for (let i=0;i<3;i++) after(.3+i*1.28,() => {
    for (const e of near(at.x,at.z,radius)) {
      strike('prision',e,4,.84,at.clone().sub(e.g.position),8);
      fragments('prision',chest(e),c,16,5,.12);
    }
    for (let j=0;j<6;j++) {
      const a = (j+i*.5)*Math.PI/3;
      iceSpike(ground(at.x+4.5*Math.sin(a),at.z+4.5*Math.cos(a)),1.24,4.4-(.3+i*1.28));
    }
    groundRing(at,c,radius,.69);
    sfx.technique('prision','strike',panOf(at.x,at.z));
  });
  after(4,() => {
    for (const e of near(at.x,at.z,radius)) strike('prision',e,12,1.4,blastDirection(e,at),11);
    dome(at,c,radius,.56,.5);
    debris(at,24,10,iceMat,.21,ICE);
    fragments('prision',lift(at,1.2),c,90,9,.18);
    state.shake = Math.max(state.shake,.46);
    sfx.technique('prision','finish',panOf(at.x,at.z));
  });
}

// ------------------------------------------------------------ every frame
export function updateArts(dt: number) {
  for (let i = later.length - 1; i >= 0; i--) { const l = later[i]; if ((l.t -= dt) <= 0) { later.splice(i, 1); l.fn(); } }
  for (let i = actives.length - 1; i >= 0; i--) if (!actives[i](dt)) actives.splice(i, 1);
  for (let i = props.length - 1; i >= 0; i--) {
    const p = props[i];
    p.t += dt;
    if (p.t < p.life) p.tick?.(p, dt);
    if (p.t >= p.life) { props.splice(i, 1); p.end?.(); removeProp(p); }
  }
  for (const [e, b] of burning) {
    if (!alive(e)) { burning.delete(e); continue; }
    if ((b.t -= dt) > 0) continue;
    b.t += BURN_EVERY; b.ticks--;
    specialDamage(e, 1 * dmgMult(), 'meteoro'); e.flash = 0.6;
    fragments('meteoro', chest(e), color('meteoro'), 8, 2.5, 0.14);
    if (b.ticks <= 0) burning.delete(e);
  }
  lightT = Math.max(0, lightT - dt);
  light.intensity = lightT > 0 ? lightI * (lightT / lightMax) * (0.85 + 0.15 * Math.random()) : 0;
}

export function clearArts() {
  for (const p of props) removeProp(p);
  props.length = actives.length = later.length = 0;
  burning.clear();
  lightT = 0; light.intensity = 0;
}
