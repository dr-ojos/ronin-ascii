// Lycaon stays in the fight but leaves the list used by hits, auto-aim and companions.
import { despawn, enemies } from './enemies';
import { chargeBlocked } from './enemy-moves';
import { LYCAON_SCALE } from './lycaon';
import { teleportSite, VEIL_WARNING } from './lycaon-teleport';
import { veilMark, veilMist, veilTrail } from './lycaon-veil-fx';
import { collide, isFree } from './physics';
import { panOf, sfx } from './sfx';
import { player, state } from './state';
import { surfaceY, wadeDepth } from './structures';
import type { Enemy } from './types';
import { rnd } from './utils';

export let veiled: Enemy | undefined;
export const combatRoster = () => veiled ? enemies.concat(veiled) : enemies;
let remaining = 0;
let marked = false;
let light = 0;

/** 1 for Lycaon, 2 for his supreme form: the mist, the mark and the landing follow the body. */
const sizeOf = (en: Enemy) => en.scale / LYCAON_SCALE;

function clearLanding(x: number, z: number, room: number) {
  if (!isFree(x, z, room) || wadeDepth(x, z) > .1 || Math.abs(surfaceY(x, z) - player.pos.y) > 2) return false;
  const probe = { x, z };
  collide(probe, room);
  return probe.x === x && probe.z === z;
}

export function veilLycaon(en: Enemy, index: number) {
  if (veiled || en.cd > 0 || en.state !== 'chase' || en.attack || en.strikeT > 0 || (en.dazedT ?? 0) > 0) return false;
  const { position, rotation } = en.g;
  const size = sizeOf(en), room = 1.6 + .8 * size;
  const site = teleportSite(position, player.pos, en.camp, (x, z) => clearLanding(x, z, room), Math.random,
    (x, z) => chargeBlocked(en, x, z), 3 * (size - 1));
  if (!site) {
    en.cd = 1.2;
    return false;
  }
  veiled = en;
  enemies.splice(index, 1);
  remaining = rnd(1.35, 1.8);
  marked = false;
  light = en.aura?.intensity ?? 0;
  if (en.aura) en.aura.intensity = 0;
  en.g.visible = false;
  en.knock.set(0, 0, 0);
  const origin = position.clone();
  veilMist(origin, rotation.y, false, size);
  sfx.howl(panOf(origin.x, origin.z));
  // Keep the destination fixed even if the player dodges during the warning.
  position.set(site.x, surfaceY(site.x, site.z), site.z);
  veilTrail(origin, position, remaining - VEIL_WARNING, size);
  return true;
}

export function updateVeil(dt: number) {
  const en = veiled;
  if (!en) return;
  remaining -= dt;
  const retreat = state.dead || Math.hypot(player.pos.x - en.camp.x, player.pos.z - en.camp.z) > en.camp.leash + 4;
  if (!retreat && !marked && remaining <= VEIL_WARNING) {
    veilMark(en.g.position, sizeOf(en));
    sfx.warn(panOf(en.g.position.x, en.g.position.z));
    marked = true;
    remaining = VEIL_WARNING;
  }
  if (!retreat && remaining > 0) return;
  veiled = undefined;
  const p = en.g.position;
  en.g.visible = true;
  en.g.rotation.y = Math.atan2(player.pos.x - p.x, player.pos.z - p.z);
  if (en.aura) en.aura.intensity = light;
  en.state = retreat ? 'return' : 'chase';
  en.t = 0;
  en.cd = en.enraged ? rnd(6, 9) : rnd(9, 13);
  enemies.push(en);
  veilMist(p, en.g.rotation.y, true, sizeOf(en));
  if (!retreat && en.hp > 0) return en;
}

export function clearVeil() {
  if (!veiled) return;
  veiled.camp.active = false;
  despawn(veiled);
  veiled = undefined;
}
