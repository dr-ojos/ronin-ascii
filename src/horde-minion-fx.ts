// What the lesser horde castes do beyond their attacks (horde-minions.ts):
// the brasero's embers burst a moment after it falls, and the heraldo's
// banner quickens the wind-ups and rests of every demon of its host nearby.
import * as THREE from 'three';
import { enemies, KINDS } from './enemies';
import { hurtPlayer } from './damage';
import { burst, impactRing } from './fx';
import { spray } from './particles';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import { surfaceY } from './structures';
import { BANNER, EMBER_DEATH } from './horde-minions';
import type { Enemy } from './types';

const embers: { at: THREE.Vector3; t: number; dmg: number }[] = [];
const baseTempo = new WeakMap<Enemy, number>();
let bannerScan = 0, bannerPulse = 0;

/** a horde demon fell: a brasero leaves embers that burst where it lay */
export function onMinionDeath(en: Enemy) {
  if (en.kind !== 'brasero') return;
  const p = en.g.position, at = new THREE.Vector3(p.x, surfaceY(p.x, p.z) + .1, p.z);
  embers.push({ at, t: EMBER_DEATH.delay, dmg: Math.round(en.dmg * EMBER_DEATH.power) });
  impactRing(at, 0xff7a1a, EMBER_DEATH.radius * .8);
  spray('ember', at, 0xffa020, 16, 1.6, .12, { life: .8, lift: .6, gravity: -.5, color2: 0xffe08a });
  sfx.warn(panOf(at.x, at.z));
}

export function updateMinionFx(dt: number) {
  for (let i = embers.length - 1; i >= 0; i--) {
    const e = embers[i];
    if ((e.t -= dt) > 0) {
      if (Math.random() < dt * 14) spray('ember', e.at, 0xff8a20, 2, 1.2, .1, { life: .5, lift: 1 });
      continue;
    }
    embers.splice(i, 1);
    burst(e.at.clone().setY(e.at.y + .5), 0xff6a1a, 70, 8, .16);
    impactRing(e.at, 0xffa040, EMBER_DEATH.radius * 1.4);
    spray('ember', e.at, 0xff7a1a, 30, 6, .15, { life: .6, lift: 1.4, gravity: 4, color2: 0xffd070 });
    state.shake = Math.max(state.shake, .3);
    sfx.taiko(.55);
    if (!state.dead && Math.hypot(player.pos.x - e.at.x, player.pos.z - e.at.z) < EMBER_DEATH.radius) hurtPlayer(e.dmg, e.at);
  }

  if ((bannerScan -= dt) > 0) return;
  bannerScan = .25;
  const heralds = enemies.filter(e => e.kind === 'heraldo' && e.hp > 0 && e.state !== 'idle');
  const pulse = (bannerPulse -= .25) <= 0;
  if (pulse) bannerPulse = 2.2;
  for (const h of heralds) if (pulse) {
    const p = h.g.position;
    impactRing(new THREE.Vector3(p.x, surfaceY(p.x, p.z) + .08, p.z), 0xffc847, BANNER.radius * .55);
  }
  for (const en of enemies) {
    if (en.hp <= 0 || en.kind === 'heraldo' || KINDS[en.kind].boss) continue;
    if (!baseTempo.has(en)) baseTempo.set(en, en.tempo ?? 1);
    const p = en.g.position;
    const rallied = heralds.some(h => h.camp === en.camp
      && Math.hypot(h.g.position.x - p.x, h.g.position.z - p.z) < BANNER.radius);
    en.tempo = baseTempo.get(en)! * (rallied ? BANNER.tempo : 1);
    if (rallied && pulse) spray('ember', p.clone().setY(p.y + 1.6 * en.scale), 0xffc847, 3, .8, .09, { life: .6, lift: .8 });
  }
}

export function resetMinionFx() { embers.length = 0; bannerScan = bannerPulse = 0; }
