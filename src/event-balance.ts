import type { Camp, Enemy, EnemyKind } from './types';

export function isWezaemon(kind: EnemyKind) {
  return kind === 'wezaemon' || kind === 'wezaemonOscuro';
}

/** Lycaon and his supreme form share the model, the veil and the duel scaling. */
export function isLycaon(kind: EnemyKind) {
  return kind === 'lycaon' || kind === 'lycaonSupremo';
}

export function eventRole(kind: EnemyKind, camp: Camp) {
  if (isWezaemon(kind) || kind === 'xiakeMaldito') return 'wezaemon';
  if (isLycaon(kind)) return 'lycaon';
  if (camp.boss !== kind && camp.villageRaid?.second !== kind) return;
  if (camp.northernWave) return 'northern';
  if (camp.worldEvent) return 'calamity';
  if (camp.massAttack) return 'horde';
}
type Role = NonNullable<ReturnType<typeof eventRole>>;

// Applied on top of regional danger and ordinary foe scaling. Solo duels
// start at their fixed boss level, even against a low-level player.
export function calamityPowerAt(lv: number) {
  const n = Math.max(0, Math.min(lv, 100) - 1), past = Math.max(0, lv - 100);
  return {
    hp: (1 + 0.03 * n + 0.0002 * n * n) * (1 + 0.006 * past),
    dmg: (1 + 0.004 * n) * (1 + 0.004 * past),
  };
}

export function eventPower(role: Role, lv: number, blade: number, kind?: EnemyKind) {
  const n = lv - 1;
  // Both village commanders and roaming horde lords harden after level 60.
  // Keep this in the rescalable power so a mid-fight level-up applies it once.
  const horde = role === 'horde';
  const veteran = horde && lv > 60;
  const ramp = veteran ? Math.min(1, (lv - 61) / 44) : 0;
  const base = role === 'calamity' ? calamityPowerAt(lv)
    : role === 'northern' ? { hp: 1.45 + .004 * Math.min(n, 150), dmg: 1.09 + .0006 * n }
    : horde ? {
      hp: (1.1 + .008 * n) * (veteran ? 1.5 + .2 * ramp : 1.25),
      dmg: (1 + .001 * n) * (veteran ? 1.2 + .05 * ramp : 1.1)
    }
    : role === 'lycaon' ? { hp: 2.5 + .027 * n, dmg: 1.42 + .002 * n }
    : { hp: 1.35 + .012 * n, dmg: 1 + .0006 * n };
  // A stronger blade still shortens the duel. Keep incoming damage and
  // reaction times bounded even with a fully awakened, refined relic.
  const edge = Math.max(0, blade - 1);
  const duel = role === 'wezaemon' || role === 'lycaon';
  const pace = Math.min(1, n / 210 + edge / 36);
  return {
    role, lv, blade, duel,
    hp: base.hp * (1 + .085 * edge) * (kind === 'wezaemon' && lv > 70 ? 1.25 : 1),
    dmg: base.dmg * (1 + Math.min(.12, .007 * edge)),
    speed: (duel ? 1.15 : veteran ? 1.22 : horde ? 1.17 : 1.12) + .1 * pace,
    tempo: (duel ? .8 : veteran ? .79 : horde ? .84 : .88) - .08 * pace,
  };
}

export type EventPower = ReturnType<typeof eventPower>;

// The Errant uses the same rounded baseline as dark Wetzermon. Recover that
// integer before each rescale to avoid accumulating rounding errors on swaps.
export const ERRANT_POWER = 1.1;
export function rescaleStat(kind: EnemyKind, value: number, factor: number, previous = 1) {
  if (kind !== 'xiakeMaldito') return Math.round(value * factor / previous);
  const reference = Math.round(value / ERRANT_POWER);
  return Math.round(Math.round(reference * factor / previous) * ERRANT_POWER);
}

// Keep the strongest weapon seen since aggro. Swapping equipment cannot
// erase damage, refill a stagger bar or multiply modifiers on every frame.
export function refreshEventPower(en: Enemy, lv: number, blade: number) {
  const old = en.eventPower;
  if (!old || en.hp <= 0) return;
  if (en.state !== 'idle') blade = Math.max(old.blade, blade);
  if (old.lv === lv && old.blade === blade) return;
  const next = eventPower(old.role, lv, blade, en.kind);
  const max = rescaleStat(en.kind, en.maxHp, next.hp, old.hp);
  const ratio = max / en.maxHp;
  en.hp *= ratio;
  en.maxHp = max;
  if (en.staggerNeed) en.staggerNeed *= ratio;
  if (en.stagger) en.stagger *= ratio;
  en.dmg = rescaleStat(en.kind, en.dmg, next.dmg, old.dmg);
  en.speed *= next.speed / old.speed;
  en.tempo = (en.tempo ?? 1) * next.tempo / old.tempo;
  en.eventPower = next;
}
