// Timings are fractions of the motion. Damage is per contact and independent of the player.
export const trades = [
  { weapon:'Espada', blade:'rapier', style:0, speed:1.46, reach:1.92, interval:1.42, color:0x7cd5ff,
    skill:'Estocada aturdidora', normal:{duration:.64, hits:[.48], damage:1.22},
    special:{duration:.79, hits:[.54], damage:1.34} },
  { weapon:'Dagas', blade:'dual', style:3, speed:1.7, reach:1.42, interval:1.08, color:0xff966b,
    skill:'Ráfaga de cuatro cortes', normal:{duration:.73, hits:[.3,.68], damage:.44},
    special:{duration:.97, hits:[.18,.39,.6,.81], damage:.27} },
  { weapon:'Katana', blade:'katana', style:7, speed:1.58, reach:2.02, interval:1.62, color:0x86ffcf,
    skill:'Media luna', normal:{duration:.73, hits:[.52], damage:1.43},
    special:{duration:.89, hits:[.57], damage:1.43} }
] as const;

export type Trade = typeof trades[number];
export const strikeHand = (i:number) => i%2 ? -1 : 1;

// Drive each wrist and the corresponding contact from the same clock.
export function armStroke(trade:Trade, special:boolean, side:number, t:number) {
  const {hits} = special ? trade.special : trade.normal;
  const span = hits.length===1 ? .42 : special ? .18 : .29;
  for (let i=0; i<hits.length; i++) {
    if (strikeHand(i)!==side) continue;
    const u=(t-hits[i])/span;
    if (Math.abs(u)>=1) continue;
    const power=Math.cos(u*Math.PI*.5)**2;
    return {power, arc:-Math.sin(u*Math.PI)*power};
  }
  return {power:0,arc:0};
}
