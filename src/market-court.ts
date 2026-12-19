// The courtyards are two kilometres apart. Register permanent physics and
// lights at both sites, but stream just one copy of the detailed art.
import { Group } from 'three';
import { MARKETS, nearestMarket } from './market-villages';
import { addLight, type LightAnchor } from './lights';
import { addCollider, addRoof } from './physics';
import { floors } from './structures';
import type { Collider } from './types';

export const court = new Group();
export function positionCourt(x: number, z: number) {
  const m = nearestMarket(x,z);
  court.visible = Math.hypot(x-m.x,z-m.z) < 260;
  if (court.position.z !== m.z) {
    court.position.set(m.x,m.y,m.z);
    court.updateMatrixWorld(true);
  }
  return m;
}

export function courtLight(a: LightAnchor) {
  for (const m of MARKETS) addLight({...a,x:m.x+a.x,y:m.y+a.y,z:m.z+a.z});
}

type Obstacle = Exclude<Collider,{ lake: unknown }> & { top?: number };
export function courtCollider(c: Obstacle) {
  for (const {x,y,z} of MARKETS) {
    const top = c.top === undefined ? undefined : c.top+y;
    if (c.rect) {
      const [l,r,a,b] = c.rect;
      addCollider({rect:[l+x,r+x,a+z,b+z],top});
    } else if (c.seg) {
      const [a,b,u,v] = c.seg;
      addCollider({seg:[a+x,b+z,u+x,v+z],r:c.r,top});
    } else addCollider({x:c.x+x,z:c.z+z,r:c.r,top});
  }
}

export function courtFloor(sample: (x:number,z:number)=>number|null) {
  floors.push((x,z) => {
    const m = nearestMarket(x,z);
    const h = sample(x-m.x,z-m.z);
    return h === null ? null : h+m.y;
  });
}

export function courtRoof(x:number,z:number,w:number,d:number, height:(u:number,v:number)=>number) {
  for (const m of MARKETS) addRoof(m.x+x,m.z+z,w,d,0,(u,v)=>height(u,v)+m.y);
}
