// Only inhabited squares can call for help. The liberation missions keep
// ownership of Kiri and Asagiri until the last occupation squad is gone.
import { clearLane } from './companion-path';
import { isTownLiberated } from './liberation';
import { northernVillages, place, roadVillages, type P2 } from './map';
import { MARKETS, REFUGE } from './market-villages';
import { obstacleTop } from './physics';
import { player, state } from './state';
import { surfaceY } from './structures';

export const RAID_WARNING = 30;
export const RAID_RESPONSE = 90;
export const RAID_JOIN = 40;

export function raidTargets() {
  const sites: { id: string; x: number; z: number }[] =
    MARKETS.filter(m => m !== REFUGE || (state.eclipseOpen && state.refugeFound));
  sites.push(...roadVillages);
  if (state.eclipseOpen) sites.push(...northernVillages);
  for (const id of ['aldea', 'pueblo'] as const) if (isTownLiberated(id)) sites.push(place(id));
  // The torii and wells stand off centre. Leave room for the defender to land.
  return sites.map(({id,x,z}) => ({ id, x, z: z + 4, name: place(id).name }));
}

export function pickRaidTarget(last?: string) {
  const away = raidTargets().filter(t => Math.hypot(t.x-player.pos.x, t.z-player.pos.z) > 75);
  const fresh = away.filter(t => t.id !== last);
  const pool = fresh.length ? fresh : away;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Keep a direct path from each approach to the plaza. Check segments as
 * well as houses so the back line never appears behind a garden fence. */
export function raidApproaches(center: { x: number; z: number }, count: number) {
  const spots: P2[] = [];
  const terrain = { top: obstacleTop, ground: surfaceY };
  const angle = Math.random() * Math.PI * 2;
  for (const r of [21, 26, 17, 14, 30, 11, 23.5]) {
    for (let i = 0; i < 40; i++) {
      const a = angle + i * Math.PI * 2 * 13 / 40;
      const x = center.x + Math.sin(a) * r, z = center.z + Math.cos(a) * r;
      if (spots.some(([u,v]) => Math.hypot(x-u,z-v) < 2.65)) continue;
      if (obstacleTop(x,z,1.1) > -Infinity || !clearLane(terrain, center, {x,z}, .65)) continue;
      spots.push([x,z]);
      if (spots.length >= count) return spots;
    }
  }
  return spots;
}
