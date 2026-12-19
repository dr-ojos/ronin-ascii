// Surveyed lots along the stone highway. Keep them tied to the bends, outside
// the ramparts, camp clearings and the narrow rock walls of the southern pass.
import { MARKETS, SOUTH } from './market-villages';
import { KURO_ROADS, ROADS, TRAILS, type Line } from './map';

type House = 'cottage' | 'hall' | 'ruin' | 'shell';
type Lot = [sample: number, setback: number, kind: House];

function row(road: Line, lots: Lot[]) {
  return lots.map(([i, setback, kind]) => {
    const [a,b] = road.pts[i], [x0,z0] = road.pts[i-2], [x1,z1] = road.pts[i+2];
    const yaw = Math.atan2((z1-z0)*setback, (x0-x1)*setback);
    const gap = Math.abs(setback);
    const x = a - Math.sin(yaw)*gap, z = b - Math.cos(yaw)*gap;
    return { x, z, yaw, gap, kind };
  });
}
export type RoadsideLot = ReturnType<typeof row>[number];

export const hamlets = [
  // The two approaches to Kuro, then both forks below the Eclipse.
  row(ROADS[2], [[69,-9.5,'hall'], [73,9.5,'cottage'], [77,-9.5,'ruin'], [85,-9.5,'cottage']]),
  row(ROADS[2], [[196,9.5,'ruin'], [198,-9.5,'cottage'], [203,9.5,'hall'], [205,-9.5,'shell'], [210,9.5,'cottage']]),
  row(KURO_ROADS[0], [[70,13,'ruin'], [80,-13,'hall'], [96,-13,'shell'], [103,9.5,'cottage']]),
  row(KURO_ROADS[1], [[134,-9.5,'cottage'], [136,9.5,'shell'], [149,11,'cottage'], [162,9.5,'ruin']]),
  row(KURO_ROADS[0], [[264,-9.5,'shell'], [273,-9.5,'hall'], [274,9.5,'ruin'], [282,-13,'cottage'], [292,9.5,'ruin']]),
  row(KURO_ROADS[2], [[128,-9.5,'ruin'], [141,-9.5,'cottage'], [142,9.5,'hall'], [154,-9.5,'shell']]),
  row(KURO_ROADS[0], [[566,-9.5,'shell'], [566,9.5,'cottage'], [579,13,'ruin']]),
  // Cherry valley, the plains, then the high country beyond the canyon.
  row(ROADS[0], [[61,-9.5,'ruin'], [70,9.5,'cottage'], [75,-9.5,'hall'], [82,-9.5,'cottage']]),
  row(ROADS[0], [[167,9.5,'hall'], [169,-9.5,'shell'], [174,9.5,'cottage']]),
  row(ROADS[13], [[705,-9.5,'cottage'], [711,9.5,'shell'], [712,-9.5,'hall'], [719,-9.5,'ruin'], [724,9.5,'cottage']]),
  row(TRAILS[6], [[76,-9.5,'hall'], [77,9.5,'ruin'], [84,-9.5,'cottage'], [86,9.5,'shell']]),
  row(TRAILS[6], [[181,-9.5,'cottage'], [188,-9.5,'ruin'], [194,9.5,'shell'], [201,9.5,'cottage']]),
  row(TRAILS[6], [[396,13,'ruin'], [404,9.5,'cottage'], [416,9.5,'shell']])
];

// Occupied homes face the pedestrian ring. Leave the eastern verge of Alba
// open for the main highway, and the western edge of the sanctuary for its pond.
export const marketHomes = MARKETS.map(m => {
  function home(x:number,z:number,doorX:number,doorZ:number,kind:'hall'|'cottage'): RoadsideLot {
    return {x:m.x+x,z:m.z+z,kind,yaw:Math.atan2(doorX-x,doorZ-z),gap:Math.hypot(doorX-x,doorZ-z)};
  }
  const homes = [
    home(-9,.35,0,1,'cottage'), home(10,.8,0,1.9,'hall'),
    home(-22,-13,-14,-14,'hall'), home(-23,-26,-15,-25,'cottage'),
    home(-16,-40,-10,-34,'cottage'), home(-3,-43,-3,-35,'hall'),
    home(11,-43,10,-35,'cottage')
  ];
  if (m===SOUTH) homes.push(home(-23,1,-15,-5,'cottage'),home(37,-26,27,-26,'hall'));
  else homes.push(home(29,-24,21,-24,'hall'),home(26,-11,18,-12,'cottage'));
  return homes;
});
