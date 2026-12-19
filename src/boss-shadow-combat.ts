// Ally execution of the boss repertoire. Geometry and animation are shared with the
// hostile moves. Damage, projectiles and healing never enter the hostile attack lists.
import * as THREE from 'three';
import { bossInk, bossWave, bossZone, projectileFlecks, weaponStrike } from './boss-attack-fx';
import { chooseSequence, type ShadowSchool, type ShadowSequence } from './boss-shadow-arts';
import { shieldRadius } from './calamity-ward';
import { enemies, canTargetHostile } from './enemies';
import { moveDef, type Move, type EnemyMove } from './enemy-moves';
import { markCombatFx, tagMat, CLS } from './materials';
import type { ElementInk } from './melee-elements';
import { panOf, sfx } from './sfx';
import { clearCut, drawThrough, freeLane, roninDistance } from './shadow-ronin';
import type { ArtBody, ArtHit } from './shadow-shiden';
import { shidenShadowTone, shidenShadowInk } from './shadow-shiden-palette';
import type { Palette } from './shiden-fx';
import { surfaceY } from './structures';
import type { Enemy, EnemyKind, EnemyAnimStyle } from './types';
import { addVfxProp, spawnGroundSeal, frostTex } from './vfx-art';

export interface ShadowStep {
  sequence: ShadowSequence;
  index: number;
  move: Move;
  style: EnemyAnimStyle;
  ink: ElementInk;
  tone: Palette;
}
const live = (e: Enemy) => canTargetHostile(e) && e.state !== 'return';
const pad = (e: Enemy) => shieldRadius(e) || .4 * e.scale;
const distance = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const reach = (move: Move) => move.shape === 'charge' ? Math.min(9, move.range)
  : move.shape === 'arc' ? move.radius : Math.min(12, move.range);

function inkOf(kind: EnemyKind, id: EnemyMove): ElementInk {
  if (kind === 'yamauba') {
    if (id === 'crescent') return { id: 'hielo', glow: 0x63daff, edge: 0xf0ffff };
    if (id === 'fire') return { id: 'fuego', glow: 0xff4812, edge: 0xffd780 };
    if (id === 'storm' || id === 'thunder') return { id: 'rayo', glow: 0xba74ff, edge: 0xeffcff };
  }
  return bossInk(kind)!;
}

function step(kind: EnemyKind, sequence: ShadowSequence, index: number): ShadowStep {
  const id = sequence.moves[index], source = moveDef(id);
  const shadowInk = shidenShadowInk(kind, id);
  const ink = shadowInk ?? inkOf(kind, id);
  // Smaller summoned bodies finish their charge closer to their prey. Keep the
  // hollow inside the shock front proportional, without mutating the boss move.
  const sized = source.shape === 'arc' && source.innerRadius ? { ...source, innerRadius: 1.1 } : source;
  const move = shadowInk ? { ...sized, color: ink.glow } : sized;
  const style = move.shape === 'charge' ? 'charge' : move.shape !== 'arc' || move.heal ? 'cast'
    : move.motion === 'crush' || id === 'crush' || id === 'slam' || id === 'quake' || id === 'cataclysm'
      ? 'overhead' : move.angle >= Math.PI ? 'spin' : 'sweep';
  const tone: Palette = shadowInk ? shidenShadowTone(kind) : { core: ink.edge, mid: kind === 'ironMaldito' ? 0xff5012 : 0x00efff, edge: ink.glow, spark: 'plasma' };
  return { sequence, index, move, style, ink, tone };
}

export function openSequence(c: ArtBody, book: ShadowSchool, ready: boolean, dist: number, last?: ShadowSequence, before?: ShadowSequence) {
  const t = c.target;
  if (!t || !c.def.shadow || !live(t) || dist > 13) return;
  const canReach = (id: EnemyMove) => dist <= reach(moveDef(id)) + pad(t);
  let chosen: ShadowSequence | undefined;
  if (ready) {
    const crowded = enemies.some(e => e !== t && live(e) && distance(e.g.position, t.g.position) < 4.6);
    chosen = chooseSequence(book, crowded, t.hp <= .36 * t.maxHp, last, before, seq => {
      // Do not start a distant spell if its next cut needs melee range. A charge closes that gap.
      for (const id of seq.moves) {
        if (!canReach(id)) return false;
        if (moveDef(id).shape === 'charge') break;
      }
      return true;
    });
  }
  if (!chosen && canReach(book.basic.moves[0])) chosen = book.basic;
  return chosen && step(c.def.shadow, chosen, 0);
}

export function linkSequence(c: ArtBody, prev: ShadowStep) {
  const i = prev.index + 1, id = prev.sequence.moves[i];
  if (!id || !c.target || roninDistance(c) > reach(moveDef(id)) + pad(c.target) + .45) return;
  return step(c.def.shadow!, prev.sequence, i);
}

export function guarding(step?: ShadowStep) {
  return !!step && step.move.shape === 'arc' && !!step.move.parry;
}

const shaft = new THREE.CylinderGeometry(.037, .024, 1.3, 5).rotateX(Math.PI / 2);
const tip = new THREE.ConeGeometry(.105, .36, 5).rotateX(Math.PI / 2).translate(0, 0, .68);
let feather: THREE.MeshBasicMaterial | undefined;
function arrow() {
  feather ??= tagMat(new THREE.MeshBasicMaterial({ color: 0x99ffed, toneMapped: false }), CLS.fx);
  const mesh = new THREE.Mesh(shaft, feather);
  mesh.add(new THREE.Mesh(tip, feather));
  return mesh;
}

// One hit per foe across the entire fan, even at point-blank range. Resolve the swept
// segment in the companion tick. Losing the summon also stops every projectile.
function volley(c: ArtBody, move: Extract<Move, {shape: 'wave' | 'volley'}>, ink: ElementInk,
  hit: ArtHit, power: number, duration: number) {
  const origin = c.pos.clone(), wave = move.shape === 'wave';
  const count = wave ? move.fan ?? 1 : move.arrows;
  const spread = wave ? move.spread ?? 0 : 2 * move.angle / (count - 1);
  const width = wave ? move.width : .22, length = wave ? move.length : move.range;
  const struck = new Set<Enemy>();
  const rays = Array.from({ length: count }, (_, i) => {
    const yaw = c.face + (i - (count - 1) / 2) * spread;
    const axis = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const mesh = markCombatFx(wave ? bossWave(ink, width) : arrow());
    mesh.position.copy(origin).y += 1;
    mesh.rotation.y = yaw;
    const prop = addVfxProp(mesh, [], duration + .06, () => {});
    return { axis, mesh, prop, end: freeLane(origin, yaw, length, .14) };
  });
  let front = 0;
  return (dt: number) => {
    const next = Math.min(length, front + length * dt / duration);
    if (next <= front) return;
    for (const ray of rays) {
      const { axis, mesh, end, prop } = ray;
      if (end <= front) { mesh.visible = false; continue; }
      const stop = Math.min(end, next);
      mesh.position.copy(origin).addScaledVector(axis, stop);
      mesh.position.y = surfaceY(mesh.position.x, mesh.position.z) + (wave ? .65 : 1.08);
      if (Math.random() < dt * 22) projectileFlecks(mesh.position, axis, ink, wave ? width : 0);
      for (const e of enemies) {
        if (!live(e) || struck.has(e)) continue;
        const dx = e.g.position.x - origin.x, dz = e.g.position.z - origin.z;
        const along = dx * axis.x + dz * axis.z;
        if (along < front - .1 || along > stop + .15 || Math.abs(dx * axis.z - dz * axis.x) > width + pad(e)) continue;
        if (!clearCut(origin, e.g.position)) continue;
        if (hit(e, power, origin, { knock: 2, stun: ink.id === 'hielo' ? 1.65 : .75 })) {
          struck.add(e);
          sfx.hit({ heavy: false, pan: panOf(mesh.position.x, mesh.position.z) });
        }
        if (!wave) { ray.end = stop; break; }
      }
      if (stop >= ray.end) prop.life = prop.t;
    }
    front = next;
  };
}

function cast(c: ArtBody, move: Extract<Move, {shape:'zones'}>, ink: ElementInk, strike: ArtHit, power: number) {
  if (!c.target || roninDistance(c) > move.range + pad(c.target) || !clearCut(c.pos, c.target.g.position)) return;
  const center = c.target.g.position.clone(), gap = move.radius * 1.65, zones = [center];
  const count = move.layout === 'cross' ? 4 : move.layout === 'line' ? 2 : 0;
  for (let i = 0; i < count; i++) {
    const a = c.face + (i < 2 ? Math.PI / 2 : 0) + (i % 2) * Math.PI;
    const at = center.clone();
    at.x += gap * Math.sin(a); at.z += gap * Math.cos(a);
    at.y = surfaceY(at.x, at.z);
    if (clearCut(center, at)) zones.push(at);
  }
  for (const at of zones) bossZone(at, move, ink, at === center, true);
  if (ink.id === 'hielo') spawnGroundSeal(center, frostTex, ink.edge, { size: move.radius * 2, life: .9, spin: .15 });
  const stun = move.effect === 'web' ? 2.6 : ink.id === 'hielo' ? 2 : move.effect === 'curse' ? 1.45 : 1;
  for (const e of enemies) {
    if (!live(e)) continue;
    const at = zones.find(p => distance(p, e.g.position) <= move.radius + pad(e) && clearCut(p, e.g.position));
    if (at) strike(e, power, move.effect === 'wind' ? c.pos : at, { knock: move.effect === 'wind' ? 6 : 0, stun });
  }
}

export function releaseSequence(c: ArtBody, current: ShadowStep, hit: ArtHit, rally: (radius: number) => void) {
  const { sequence, index, move, ink, tone } = current;
  const kind = c.def.shadow!, origin = c.pos.clone(), yaw = c.face;
  const pan = panOf(origin.x, origin.z);
  const basic = !sequence.title, final = index === sequence.moves.length - 1;
  const power = basic ? 1 : move.power * (final ? 1.23 : sequence.moves.length === 3 ? .72 : .9);
  const recovery = basic ? .94 : final ? 1.09 : .56;
  const strike = move.shape === 'charge' ? (move.duration ?? .28) * .86
    : move.shape === 'volley' || move.shape === 'wave' ? .43 : final ? .3 : .19;
  let pass: ((dt: number) => void) | undefined;
  let hits = 0;
  const land: ArtHit = (e, amount, from, options) => {
    if (!hit(e, amount, from, options)) return false;
    hits++;
    return true;
  };
  weaponStrike({ kind, scale: c.def.scale, swings: index }, { move, origin, yaw }, ink, true);
  if (move.shape === 'charge') {
    const shield = kind === 'iron' || kind === 'ironMaldito';
    pass = drawThrough(c, strike, power, hit, tone, move.width, shield ? -.85 : 1.65);
  } else if (move.shape === 'wave' || move.shape === 'volley') {
    pass = volley(c, move, ink, hit, power, strike);
    if (move.shape === 'volley') sfx.arrow(pan);
    else sfx.swing({ pan, power: .95 });
  } else if (move.shape === 'zones') {
    cast(c, move, ink, land, power);
    sfx.swing({ pan, power: 1.05 });
  } else if (move.heal) {
    rally(move.radius);
    sfx.taiko(.75);
  } else {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const e of enemies) {
      if (!live(e)) continue;
      const dx = e.g.position.x - origin.x, dz = e.g.position.z - origin.z;
      const d = Math.hypot(dx, dz), r = pad(e);
      if (d > move.radius + r || d + r < (move.innerRadius ?? 0)) continue;
      if (d > r && dx * fx + dz * fz < Math.cos(move.angle) * d) continue;
      if (!clearCut(origin, e.g.position)) continue;
      land(e, power, origin, { knock: move.pull ? -10 : final ? 5.4 : 1.2, stun: move.parry ? 1.35 : final ? 1 : .66 });
    }
    sfx.swing({ pan, power: final ? 1.18 : .91 });
    if (move.angle === Math.PI && !basic) sfx.taiko(.46);
  }
  if (hits) sfx.hit({ pan, heavy: final && !basic, count: hits });
  return { strike, recovery, pass, lunge: 0 };
}
