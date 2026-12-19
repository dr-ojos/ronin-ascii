import type { TechniqueId } from './techniques';

type Window = { start: number; full: number; bonus: number };
type Target = { hp: number; maxHp: number; big: boolean };
const windows = new WeakMap<Target, Partial<Record<TechniqueId, Window>>>();
const WINDOW_SECONDS = 4;

// Keep the existing single-hit ceiling. Once a technique spends its full-power
// allowance, its remaining hits still wound. Other techniques have their own
// allowance, even while an earlier storm or burn is ticking.
export function techniqueDamage(target: Target, id: TechniqueId, raw: number, time: number, fusion = false) {
  if (raw <= 0 || target.hp <= 0) return 0;
  let table = windows.get(target);
  if (!table) { table = {}; windows.set(target, table); }
  let entry = table[id];
  if (!entry || time < entry.start || time - entry.start >= WINDOW_SECONDS) {
    entry = { start: time, full: 0, bonus: 0 };
    table[id] = entry;
  }
  const limit = target.maxHp * (target.big ? .25 : .55);
  const hit = Math.min(raw, limit);
  const full = Math.min(hit, Math.max(0, limit - entry.full));
  entry.full += full;
  const remaining = (hit - full) * (target.big ? .1 : .2);
  // Rare recipes retain more of their later blows. Limit the extra damage
  // per window so even a fully fused weapon cannot bypass the boss ceiling.
  const bonus = fusion ? Math.min((hit-full)*.24, Math.max(0,target.maxHp*.09-entry.bonus)) : 0;
  entry.bonus += bonus;
  return Math.min(target.hp, full + remaining + bonus);
}
