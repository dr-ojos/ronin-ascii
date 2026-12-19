import { ROADS, TRAILS, TEMPLE_PATHS, TORII_PATH } from './map';
import { patrolPath } from './path-queries';
import { travelerStock } from './traveler-gear';

// Register equipment before any vault is restored, including when its seller is offscreen.
function planRoutes() {
  const routes = [];
  for (const road of [...ROADS, ...TRAILS]) {
    if (road === TORII_PATH || TEMPLE_PATHS.includes(road)) continue;
    const route = patrolPath(road.pts);
    if (route.length < 75) continue;
    const count = Math.ceil(route.length / 420);
    for (let i=0; i<count; i++) {
      const n: number = routes.length;
      const alba = road === TRAILS[6] && i === count-1;
      const start = alba ? route.length + 16 : (i + .32 + .32 * (n * .618 % 1)) * route.length / count;
      routes.push({route, start, stock:travelerStock(n)});
    }
  }
  return routes;
}
export const travelerRoutes = planRoutes();
