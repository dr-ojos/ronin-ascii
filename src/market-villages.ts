// World origins of the two smiths' courts. All coordinates of the shops,
// counters and their cameras are relative to one of these level clearings.
export const SANCTUARY = { id: 'claro', x: 0, y: 0, z: 0 };
export const SOUTH = { id: 'alba', x: 534, y: 6, z: 2011 };
export const MARKETS = [SANCTUARY, SOUTH];
export const START_POINT = { x: SOUTH.x, y: SOUTH.y, z: SOUTH.z + 4 };

export function nearestMarket(x: number, z: number) {
  return (x - SOUTH.x / 2) * SOUTH.x + (z - SOUTH.z / 2) * SOUTH.z > 0 ? SOUTH : SANCTUARY;
}

export function marketDistance(x: number, z: number) {
  const m = nearestMarket(x,z);
  return Math.hypot(x-m.x,z-m.z);
}
