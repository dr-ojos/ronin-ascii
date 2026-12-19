type Point = { x: number; z: number };

export const VEIL_WARNING = .85;

// Try both flanks first, then sweep the rest of the arena if terrain blocks them.
export function teleportSite(from: Point, player: Point, camp: Point & { leash: number },
  free: (x: number, z: number) => boolean, random = Math.random,
  blocked?: (x: number, z: number) => boolean, margin = 0) {
  let fallback: Point | undefined;
  const bearing = Math.atan2(from.x - player.x, from.z - player.z);
  const side = random() < .5 ? -1 : 1;
  for (const radius of [7 + 2 * random() + margin, 10 + margin, 12 + margin]) {
    const jitter = (random() - .5) * .35;
    for (const step of [5, -5, 4, -4, 6, -6, 7, -7, 8, 3, -3, 2, -2, 1, -1, 0]) {
      const yaw = bearing + side * step * Math.PI / 8 + jitter;
      const x = player.x + radius * Math.sin(yaw), z = player.z + radius * Math.cos(yaw);
      if (Math.hypot(x - from.x, z - from.z) < 8 || Math.hypot(x - camp.x, z - camp.z) > camp.leash - 4) continue;
      if (!free(x, z)) continue;
      // Prefer a clear run at the player. Cover still works if they move during the veil.
      if (blocked) {
        fallback ??= { x, z };
        let clear = true;
        for (let d = .5; d < radius; d += .5) {
          if (blocked(x + (player.x - x) * d / radius, z + (player.z - z) * d / radius)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
      }
      return { x, z };
    }
  }
  return fallback;
}
