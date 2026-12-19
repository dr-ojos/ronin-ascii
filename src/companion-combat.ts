import * as THREE from 'three';
import { announce } from './announce';
import { shieldRadius } from './calamity-ward';
import { chooseCompanionArt, companionArts, inCompanionBlow, type CompanionArt, type CompanionBlow } from './companion-arts';
import type { CompanionKind } from './companion-models';
import type { CompanionDef } from './companions';
import { canTargetHostile, enemies } from './enemies';
import { spiritCut } from './eteru-combat';
import { flare } from './flare';
import { burst, impactRing } from './fx';
import { impactScar } from './impact-art';
import { selectedElement } from './melee-elements';
import { panOf, sfx } from './sfx';
import { clearCut, freeLane } from './shadow-ronin';
import type { ArtHit } from './shadow-shiden';
import { shidenDash, shidenSlash } from './shiden-fx';
import { state } from './state';
import type { Enemy } from './types';
import { addVfxProp } from './vfx-art';

export interface CompanionTraining {
  used: number;
  readyAt: number;
  sequence?: CompanionArt;
  index: number;
  dx: number;
  dz: number;
}

interface Fighter {
  def: CompanionDef;
  pos: THREE.Vector3;
  member: number;
  face: number;
  training: CompanionTraining;
}

export const activeBlow = (c: Fighter) => c.training.sequence?.blows[c.training.index];

export function beginTechnique(c: Fighter, prey: Enemy, distance: number, leader: boolean) {
  const t = c.training, d = c.def;
  if (d.shadow || t.readyAt > state.time) return false;
  const book = companionArts[d.id as CompanionKind];
  const gap = distance - (shieldRadius(prey) || .35 * prey.scale);
  if (gap > 9.2) return false;
  const far = gap > (d.flying ? 4.8 : d.reach + .5);
  const group = !far && enemies.some(e => e !== prey && canTargetHostile(e) && e.state !== 'return' &&
    e.g.position.distanceToSquared(prey.g.position) < 3.6 ** 2);
  // One wolf calls the hunt. Its pack mates close from the flanks while the call holds the prey.
  const flank = d.id === 'lobo' && !leader && group && !(t.used & 1);
  const choice = chooseCompanionArt(t.used, far || flank, group, prey.hp <= prey.maxHp * .4);
  const art = book[choice], b = art.blows[0];
  const frontReach = Math.sqrt(b.reach ** 2 - (b.flank ?? 0) ** 2);
  if (gap > (d.flying ? 9 : frontReach + (b.step ?? 0) - .2) || !clearCut(c.pos, prey.g.position)) return false;
  t.sequence = art;
  t.index = 0;
  t.used |= 1 << choice;
  if (t.used === 7) t.used = 1 << choice;
  t.readyAt = state.time + (d.id === 'batallon' ? 5.6 : d.flying ? 3.1 : d.attackCd * 3.2) + .11 * (c.member % 3);
  if (leader) announce({ kind: 'ally', eyebrow: d.name, title: art.title, color: d.color, hold: .9 });
  return true;
}

// Commit to a short, collision-clipped path. Opposite ranks peel off to opposite sides.
export function prepareBlow(c: Fighter, prey: Enemy) {
  const b = activeBlow(c)!, t = c.training;
  const dx = prey.g.position.x - c.pos.x, dz = prey.g.position.z - c.pos.z;
  const dist = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
  const stop = (shieldRadius(prey) || .35 * prey.scale) + Math.min(1.6, b.reach * .46);
  const advance = Math.min(b.step ?? 0, Math.max(0, dist - stop));
  const side = (c.member % 2 ? -1 : 1) * (b.flank ?? 0) * Math.min(1, dist / 3);
  const angle = yaw + Math.atan2(side, advance);
  const length = freeLane(c.pos, angle, Math.hypot(advance, side), c.def.radius);
  t.dx = Math.sin(angle) * length;
  t.dz = Math.cos(angle) * length;
  if (length > 1.5 && (c.def.id === 'soldado' || c.def.id === 'batallon'))
    shidenDash('neon', c.pos, angle, length, b.wind, c.def.scale);
  if (b.block) impactRing(c.pos, c.def.color, 1.8);
  return b.wind;
}

export function advanceBlow(c: Fighter, b: CompanionBlow, timeLeft: number, dt: number) {
  const ease = (left: number) => THREE.MathUtils.smoothstep(1 - left / b.wind, b.leap ? .32 : .1, 1);
  const fraction = ease(timeLeft) - ease(timeLeft + dt);
  c.pos.x += c.training.dx * fraction;
  c.pos.z += c.training.dz * fraction;
}

function stoneCrack(at: THREE.Vector3, size: number) {
  const scar = impactScar(at, size, false, selectedElement);
  addVfxProp(scar, [scar.material], .95, p => {
    scar.material.uniforms.progress.value = p.t / p.life;
  }, [scar.geometry]);
}

function showBlow(c: Fighter, b: CompanionBlow) {
  const d = c.def, pan = panOf(c.pos.x, c.pos.z), dir = b.style % 2 ? -1 : 1;
  const at = c.pos.clone();
  at.y += d.flying ? 0 : .94 * d.scale;
  const span = b.arc ?? Math.PI;
  if (d.id === 'golem') {
    const ray = new THREE.Vector3(Math.sin(c.face), 0, Math.cos(c.face));
    const reach = b.lane ? freeLane(c.pos, c.face, b.reach, .12) : 0;
    const count = b.lane ? 4 : 1;
    for (let i = 1; i <= count; i++) {
      const p = c.pos.clone().addScaledVector(ray, reach * i / count);
      stoneCrack(p, b.lane ? 1.75 : b.reach);
      burst(p, d.color, b.lane ? 16 : 54, 7, .17);
    }
    impactRing(c.pos, d.color, b.lane ? 2.4 : b.reach);
    sfx.taiko(.85);
    state.shake = Math.max(state.shake, b.style === 3 ? .42 : .21);
  } else if (d.id === 'batallon' || d.id === 'soldado') {
    if (b.lane) shidenDash('neon', c.pos, c.face, b.reach, .2, .75);
    shidenSlash('neon', c.pos, c.face, b.reach, b.lane ? .48 : span, d.scale, false,
      { dir, roll: dir * (b.lane ? .85 : .32), life: .28, sparks: 7 });
    sfx.swing({ pan, power: .78 });
  } else if (b.motion === 'howl') {
    impactRing(c.pos, d.color, b.reach);
    spiritCut(at, c.face, selectedElement, { radius: b.reach, span: Math.PI, tilt: 0, echo: true });
    sfx.growl(pan, d.id === 'leon');
  } else {
    const claws = b.motion === 'claw' || b.motion === 'talon';
    const count = claws ? 3 : b.motion === 'gust' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const origin = at.clone();
      origin.y += i * (claws ? .21 : .72);
      spiritCut(origin, c.face, selectedElement, { radius: b.reach - i * .12, span: dir * (b.lane ? .5 : span),
        tilt: dir * (claws ? .63 : .28), thrust: !!b.lane, compact: !!d.packSize, echo: i > 0 });
    }
    if (b.leap || b.motion === 'gust') impactRing(c.pos, d.color, b.reach);
    flare(at, selectedElement.edge, { size: .52 * d.scale, life: .19 });
    sfx.swing({ pan, power: d.scale });
  }
}

export function releaseBlow(c: Fighter, prey: Enemy, hit: ArtHit) {
  const b = activeBlow(c)!;
  showBlow(c, b);
  const fx = Math.sin(c.face), fz = Math.cos(c.face);
  let hits = 0;
  function strike(e: Enemy) {
    if (e.state === 'return' || !canTargetHostile(e)) return;
    const dx = e.g.position.x - c.pos.x, dz = e.g.position.z - c.pos.z;
    if (!inCompanionBlow(b, dx * fx + dz * fz, dx * fz - dz * fx, shieldRadius(e) || .45 * e.scale)) return;
    if (!clearCut(c.pos, e.g.position)) return;
    const power = b.power * (b.execute && e.hp <= .4 * e.maxHp ? 1.4 : 1);
    if (hit(e, power, c.pos, { knock: b.knock ?? 3.4, stun: b.stun })) hits++;
  }
  strike(prey);
  for (const e of enemies) {
    if (hits >= (b.limit ?? Infinity)) break;
    if (e !== prey) strike(e);
  }
  if (hits) sfx.hit({ heavy: c.def.id === 'golem' || c.def.id === 'leon', pan: panOf(c.pos.x, c.pos.z), count: hits });
}
