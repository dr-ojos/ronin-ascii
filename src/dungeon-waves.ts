import type { DungeonRoomSpec } from './kuro-castle';
import type { EnemyKind, XZ } from './types';

export interface DungeonHorde {
  waves: EnemyKind[][];
  released: number;
  reserves: number;
  countdown: number | null;
}

export const BREATHER = 2.4;

export function shadowGuard(count: number): EnemyKind[] {
  return Array.from({ length: count }, (_, i) => i % 2 ? 'lanceroSombra' : 'guardiaSombra');
}

function withReserves(waves: EnemyKind[][]): DungeonHorde {
  return { waves, released: 1, reserves: waves.slice(1).flat().length, countdown: null };
}

// Reserve the first fight and the last hall before the throne. Scatter the
// other hordes among rooms without a chest guardian or a dedicated boss.
export function hordeRooms(rooms: DungeonRoomSpec[], guardians: ReadonlyMap<string, EnemyKind>, random = Math.random) {
  const candidates = rooms.filter(r => !r.bossRoom && !r.bossKind && !guardians.has(r.id))
    .sort((a,b) => Math.abs(a.lz) - Math.abs(b.lz));
  const count = Math.min(candidates.length, 5, Math.ceil(candidates.length / 2) + 2);
  const result = new Map<string, 2 | 3>();
  if (candidates.length) result.set(candidates.shift()!.id, 2);
  if (candidates.length) result.set(candidates.pop()!.id, 3);
  while (result.size < count) {
    const [room] = candidates.splice(Math.floor(random() * candidates.length), 1);
    result.set(room.id, room.r >= 13 && random() < .5 ? 3 : 2);
  }
  return result;
}

// The first pack is the original garrison. A rush of light foes comes next,
// then a mixed line with a priority target. Keep ranged and heavy units rare.
export function planDungeonHorde(room: DungeonRoomSpec, garrison: EnemyKind[], count: 2 | 3, hard: boolean, random = Math.random): DungeonHorde {
  if (room.bossRoom && garrison[0] === 'shidenCarmesi') {
    return withReserves([shadowGuard(10), shadowGuard(12), garrison]);
  }
  if (room.bossRoom && garrison[0] === 'mordrath') {
    const pack = (size: number, stride: number) =>
      Array.from({length: size}, (_,i): EnemyKind => (i+1)%stride ? 'golemBrasa' : 'golemAnima');
    return withReserves([pack(9,4), pack(12,3), garrison]);
  }
  const beasts = room.kinds.some(k => k === 'arana' || k === 'escorpion');
  const crypt = room.kinds.some(k => k === 'espectro' || k === 'piromante' || k === 'coloso');
  const rush: EnemyKind[] = beasts ? ['desollado','acechador','goblin']
    : crypt ? ['espectro','desollado','oni'] : ['ashigaru','oni','goblin','desollado'];
  const waves = [garrison];
  const lead = garrison[0];
  const brood = (lead === 'arana' || lead === 'escorpion') && garrison.every(k => k === lead);
  const extra = (hard ? 2 : 0) + Number(Math.abs(room.lz) > 120);
  for (let i=1; i<count; i++) {
    const last = i === count-1;
    const size = 6 + extra + Number(last);
    if (brood) {
      waves.push(Array<EnemyKind>(size).fill(lead));
      continue;
    }
    const wave: EnemyKind[] = beasts ? ['arana', last ? 'escorpion' : 'acechador']
      : crypt ? ['acolitoVelo', last ? 'guadanero' : 'sombra']
      : ['escudero', last ? 'arieteBasalto' : 'duelista'];
    if (last) wave.push(random() < .5 ? 'heraldo' : 'tambor');
    while (wave.length < size) wave.push(rush[Math.floor(random()*rush.length)]);
    waves.push(wave);
  }
  return withReserves(waves);
}

// The roster counts reserves as well as live enemies, so a sweeping attack
// cannot clear the room between waves. Backing out restarts the warning.
export function advanceDungeonHorde(h: DungeonHorde, remaining: number, nearby: boolean, dt: number) {
  if (!h.reserves) return;
  const alive = remaining - h.reserves;
  const leader = h.waves[h.released][0];
  const bossNext = leader === 'mordrath' || leader === 'shidenCarmesi';
  if (!nearby || alive > (bossNext ? 0 : 2)) { h.countdown = null; return; }
  if (h.countdown === null) {
    h.countdown = BREATHER;
    return 'warning';
  }
  h.countdown -= dt;
  if (h.countdown > 1e-6) return;
  return 'ready';
}

// Commit only once the whole wave has safe positions.
export function releaseDungeonWave(h: DungeonHorde) {
  const wave = h.waves[h.released++];
  h.reserves -= wave.length;
  h.countdown = null;
  return wave;
}

// Two flanks, rotated between waves. Rank fallback positions on concentric
// rings around the room so the player always has time and space to dodge.
export function reinforcementSpots(home: XZ & {r: number}, player: XZ, occupied: XZ[], count: number,
  angle: number, clear: (x:number,z:number,margin:number) => boolean, titan = false) {
  const chosen: XZ[] = [];
  // Prefer the medallion. If the player stands there, enter opposite them
  // with room for the shoulders and enough distance to see the first blow.
  if (titan) {
    const away = Math.atan2(home.z-player.z, home.x-player.x);
    for (let j=0; j<=24; j++) {
      const d = j === 0 ? 0 : 9, a = away + (j-1)*2.4;
      const x = home.x + Math.cos(a)*d, z = home.z + Math.sin(a)*d;
      if (Math.hypot(x-player.x,z-player.z) < 8 || !clear(x,z,3.8)) continue;
      if (occupied.some(p => Math.hypot(x-p.x,z-p.z) < 4)) continue;
      chosen.push({x,z});
      break;
    }
    if (!chosen.length) return;
  }
  for (let i=chosen.length; i<count; i++) {
    const flank = angle + (i%2)*Math.PI + (Math.floor(i/2)-Math.floor(count/4))*.38;
    let best: XZ | undefined, score = -1;
    for (let j=0; j<48; j++) {
      const a = flank + j*2.4, d = Math.min(10, home.r*.78) - (j%3)*1.35;
      const x = home.x + Math.cos(a)*d, z = home.z + Math.sin(a)*d;
      if (Math.hypot(player.x-x,player.z-z) < 5 || !clear(x,z,1)) continue;
      if (titan && Math.hypot(chosen[0].x-x,chosen[0].z-z) < 4.5) continue;
      let gap = Infinity;
      for (const p of occupied) gap = Math.min(gap,Math.hypot(x-p.x,z-p.z));
      for (const p of chosen) gap = Math.min(gap,Math.hypot(x-p.x,z-p.z));
      if (gap > score) { best = {x,z}; score = gap; }
      if (gap >= 2.2) break;
    }
    if (!best || score < 1.4) return;
    chosen.push(best);
  }
  return chosen;
}
