/** Each visit rolls only once. Longer duels should not make escape inevitable. */
export interface WezaemonVisit {
  remaining: number;
  warned: boolean;
}

export function duelKind(roll: number, eclipseOpen: boolean) {
  return eclipseOpen && roll < .25 ? 'wezaemonOscuro' : 'wezaemon';
}

export function planVisit(roll: number, duration: number, dark = false): WezaemonVisit {
  return { remaining: !dark && roll < 1 / 3 ? 25 + duration * 20 : Infinity, warned: false };
}

/** A lethal hit always wins. Finish the current combo and any earned stagger window. */
export function advanceVisit(visit: WezaemonVisit, dt: number, hp: number, busy: boolean) {
  if (hp <= 0) return;
  visit.remaining -= dt;
  if (!visit.warned && visit.remaining <= 3) {
    visit.warned = true;
    visit.remaining = 3;
    return 'warn';
  }
  if (visit.remaining <= 0 && !busy) return 'depart';
}
