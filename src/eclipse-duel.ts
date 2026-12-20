import type { Enemy, XZ } from './types';

export const eclipseBosses = ['enma', 'yukiOnna'] as const;

// After armour, before difficulty and barriers. The two guards can hit in succession.
export function eclipseHit(attacker: Pick<Enemy, 'kind' | 'eclipseMaster' | 'eventPower' | 'phase'> | undefined, damage: number, maxHp: number) {
  // The Errant fights alone. Both light and capped hits should threaten the player
  // without changing his shared health and speed scaling or the gate encounter.
  if (attacker?.kind === 'xiakeMaldito') return Math.min(damage * .56, maxHp * .20);
  if (attacker?.kind === 'lycaonSupremo') return Math.min(damage, maxHp * .26);
  const level = attacker?.eventPower?.lv ?? 0;
  if (attacker?.kind === 'wezaemon' && level > 70) {
    // Pressure through late armour without adding a lethal spike to unarmoured hits.
    const mastery = Math.min(1, (level - 71) / 34);
    return damage + Math.min(damage * (.25 + .3 * mastery), maxHp * .06);
  }
  if (attacker?.kind === 'wezaemonOscuro') {
    // Keep early encounters forgiving. Scale with the player up to level 105,
    // independently of the boss's fixed level, weapon and summoned pair.
    if (level <= 70) return Math.min(damage * .25, maxHp * .08);
    const mastery = Math.min(1, (level - 71) / 34);
    const phase = (attacker.phase ?? 1) - 1;
    const power = .6 + mastery * .2 + phase * .05;
    const cap = .14 + mastery * .06 + phase * .02;
    return Math.min(damage * power, maxHp * cap);
  }
  if (attacker?.eclipseMaster) return Math.min(damage * .25, maxHp * .05);
  return damage;
}

// Resolve before death so even a lethal opening hit must pass the two sentries.
export function eclipseAction(boss: Enemy, leaving: boolean) {
  if (boss.kind !== 'wezaemonOscuro') return;
  if (boss.eclipseGuards) {
    if (leaving) return 'reset';
    return boss.eclipseGuards.some(guard => guard.hp > 0) ? 'hold' : 'release';
  }
  if ((boss.phase ?? 1) === 1 && boss.hp <= boss.maxHp * .5) {
    return leaving || boss.state === 'return' ? 'reset' : 'summon';
  }
}

// Prefer opposite flanks on the player's side of the gate. Search inward if
// the duel has moved up against a wall or the edge of the camp.
export function guardSpot(boss: Enemy, player: XZ, side: number, collide: (p: XZ, r: number) => unknown, other?: XZ) {
  const b = boss.g.position, camp = boss.camp;
  const facing = Math.atan2(player.x - b.x, player.z - b.z);
  let best = { x: b.x, z: b.z }, score = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = facing + side * (1.05 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 12);
    const p = { x: b.x + 6 * Math.sin(a), z: b.z + 6 * Math.cos(a) };
    collide(p, 1);
    const clearance = Math.min(Math.hypot(p.x - b.x, p.z - b.z) - 5,
      camp.leash - 1 - Math.hypot(p.x - camp.x, p.z - camp.z),
      Math.hypot(p.x - player.x, p.z - player.z) - 3,
      other ? Math.hypot(p.x - other.x, p.z - other.z) - 5 : Infinity);
    if (clearance >= 0) return p;
    if (clearance > score) { best = p; score = clearance; }
  }
  return best;
}
