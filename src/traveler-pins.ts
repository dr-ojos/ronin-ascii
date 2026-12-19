import type { travelerStock } from './traveler-gear';
import type { state } from './state';

// Only outstanding special offers mark the atlas. A manually upgraded item
// in the player's inventory never makes its former seller appear.
export function travelerMarker(stock:ReturnType<typeof travelerStock>,
    inventory:Pick<typeof state,'maxTravelerGear'|'owned'|'ownedArmor'>, big:boolean) {
  const {maxTravelerGear,owned,ownedArmor}=inventory;
  const rare=maxTravelerGear.includes(stock.weapon.id) && !owned.includes(stock.weapon.id)
    || maxTravelerGear.includes(stock.armor.id) && !ownedArmor.includes(stock.armor.id);
  if (big) return rare ? 'traveler-star' : null;
  return rare ? 'traveler-coin max-stock' : 'traveler-coin';
}

// All positions and hit areas use CSS pixels, independent of the canvas pixel ratio.
export type Barrier = {left:number; right:number; top:number; bottom:number};
export type Point = {x:number; y:number};

// Try the true position first. In crowded areas fan coins out with a short leader
// so each merchant can be inspected without covering the player or fast travel.
export function placeCoin(x:number, y:number, width:number, height:number, radius:number,
    blocked:Barrier[], placed:Point[]):Point | undefined {
  const gap=radius+2;
  const fits=(cx:number,cy:number)=>
    !blocked.some(b=>cx+gap>b.left && cx-gap<b.right && cy+gap>b.top && cy-gap<b.bottom) &&
    !placed.some(p=>(p.x-cx)**2+(p.y-cy)**2 < (radius*2+3)**2);
  for (let ring=0;ring<=6;ring++) {
    const count=Math.max(1,ring*8);
    for (let i=0;i<count;i++) {
      const angle=i*Math.PI*2/count, d=ring*gap;
      const cx=Math.min(width-gap,Math.max(gap, x+d*Math.sin(angle)));
      const cy=Math.min(height-gap,Math.max(gap, y-d*Math.cos(angle)));
      if (fits(cx,cy)) return {x:cx,y:cy};
    }
  }
}
