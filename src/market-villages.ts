// The workshops, counters and cameras use coordinates relative to these courts.
export const SANCTUARY = { id: 'claro', x: 0, y: 0, z: 0 };
export const SOUTH = { id: 'alba', x: 534, y: 6, z: 2011 };
export const REFUGE = { id: 'refugio-eclipse', x: 128, y: 5, z: -2650 };
export const MARKETS = [SANCTUARY, SOUTH, REFUGE];
export const START_POINT = { x: SOUTH.x, y: SOUTH.y, z: SOUTH.z + 4 };
export const smithName = (market: typeof SANCTUARY) => market === REFUGE ? 'Sama' : 'Masa';

function valleyMarket(x: number, z: number) {
  return (x - SOUTH.x / 2) * SOUTH.x + (z - SOUTH.z / 2) * SOUTH.z > 0 ? SOUTH : SANCTUARY;
}

export function nearestMarket(x: number, z: number) {
  if ((x - REFUGE.x / 2) * REFUGE.x + (z - REFUGE.z / 2) * REFUGE.z > 0) return REFUGE;
  return valleyMarket(x,z);
}

export function marketDistance(x: number, z: number) {
  const m = nearestMarket(x,z);
  return Math.hypot(x-m.x,z-m.z);
}

// The new safe area must not lower the difficulty of the northern provinces.
export function encounterTier(x: number, z: number, radius: number) {
  const m = valleyMarket(x,z);
  return Math.min(1, Math.hypot(x-m.x,z-m.z) / radius);
}
