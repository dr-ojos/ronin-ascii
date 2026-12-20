import { REFUGE, SOUTH, START_POINT, MARKETS } from './market-villages';
import {ascent,localPoint,START,RUN,type Ridge} from './highland';
// The open world's layout: size, named places, roads, lakes, the river and its bridges, forest
// biomes, and the rasterised masks (no grass on roads / water / plazas, no trees near them).
// Pure data + a few lookups: terrain.ts, structures.ts, chunks.ts and the minimap all read from here.
import { GATE_Z, northRoad, sideRoad } from './eclipse-valley';
import * as THREE from 'three';
import type { JadeTechniqueId } from './techniques';
import type { OrbElement } from './elemental-orb';
import type { EnemyKind } from './types';

import { northernSites } from './northern-bosses';
import { realms } from './realms';
import { FRONTIER, HALF, SIZE, inland, alpine, provinces, southernRegions, TOP, DEPTH } from './frontier';
export { HALF, SIZE, inland };
/** Reference distance for difficulty and the original encounter rolls. */
export const WORLD_R = 1250;

export type P2 = [number, number];

/** places with their own name (HUD + minimap). flat: radius of the levelled ground around it */
export interface Place { id: string; name: string; x: number; z: number; r: number; flat: number; blend: number; level?: number; glyph: string }
export interface TemplePlace extends Place {
  technique: OrbElement | 'hielo'; lessons?: JadeTechniqueId[]; master: string; facing: number;
  /** elemental ranged orb (Ñ) sold at this temple */
  orb?: OrbElement;
  /** a technique this master only teaches to the sōhei (classes.ts) */
  monkLesson?: JadeTechniqueId;
  /** a temple whose technique is won, not bought: this guardian waits in its courtyard */
  guardian: EnemyKind;
}
export const TEMPLE_GLYPH = '◆';
export const TEMPLES: TemplePlace[] = [
  { id: 'templo-viento', name: 'TEMPLO DEL VIENTO', x: -2200, z: 416, r: 29, flat: 32, blend: 26, glyph: TEMPLE_GLYPH,
    technique: 'viento', orb: 'viento', lessons: ['tornado', 'guadanas'], monkLesson: 'sutras', master: 'Haru', facing: 0, guardian: 'guardianViento' },
  { id: 'templo-brasas', name: 'TEMPLO DE LAS BRASAS', x: 2200, z: -165, r: 29, flat: 32, blend: 26, glyph: TEMPLE_GLYPH,
    technique: 'fuego', orb: 'fuego', lessons: ['cuatroLlamas', 'meteoro', 'aliento'], master: 'Enji', facing: -Math.PI / 2, guardian: 'guardianFuego' },
  { id: 'templo-marea', name: 'TEMPLO DE LA MAREA', x: -1878, z: 1804, r: 29, flat: 32, blend: 26, glyph: TEMPLE_GLYPH,
    technique: 'agua', orb: 'agua', lessons: ['espectros', 'geiser'], master: 'Nami', facing: Math.PI / 2, guardian: 'guardianAgua' },
  { id: 'templo-rayo', name: 'TEMPLO DEL RAYO', x: 1340, z: -1880, r: 29, flat: 32, blend: 26, glyph: TEMPLE_GLYPH,
    technique: 'rayo', orb: 'rayo', lessons: ['tierra', 'cadena'], master: 'Shiden', facing: 0, guardian: 'guardianRayo' },
  { id: 'templo-hielo', name: 'TEMPLO DEL HIELO', x: -1116, z: -1940, r: 29, flat: 32, blend: 26, glyph: TEMPLE_GLYPH,
    technique: 'hielo', lessons: ['prision'], master: 'Fuyuki', facing: 0, guardian: 'yukiOnna' },
];
// Main streets follow the local tangent of each northern trail.
export const lostVillages = [
  { id: 'ceniza', name: 'RUINAS DE CENIZA', x: -64, z: -2160, yaw: .29 },
  { id: 'umbria', name: 'VILLA UMBRÍA', x: -1280, z: -3162, yaw: -1.17 },
  { id: 'salobre', name: 'RUINAS DE SALOBRE', x: 1300, z: -4286, yaw: 1.16 },
  { id: 'bruma', name: 'ALDEA DE LA BRUMA', x: 446, z: -5357, yaw: -.4 }
].map(p => ({ ...p, r: 34, flat: 31, blend: 33, glyph: 'R' }));

export const PLACES: Place[] = [
  { id: 'claro', name: 'EL CLARO DEL SANTUARIO', x: 0, z: -8, r: 50, flat: 62, blend: 55, level: 0, glyph: 'H' },
  { id: 'aldea', name: 'ALDEA DE KIRI', x: 240, z: -130, r: 60, flat: 62, blend: 60, glyph: 'A' },
  { id: 'castillo', name: 'CASTILLO KURO', x: 60, z: -540, r: 70, flat: 78, blend: 50, glyph: 'C' },
  { id: 'pagoda', name: 'PAGODA DE LOS CINCO VIENTOS', x: -250, z: -270, r: 36, flat: 36, blend: 60, glyph: 'P' },
  { id: 'lago', name: 'LAGO ESPEJO', x: -310, z: 175, r: 85, flat: 92, blend: 45, glyph: '~' },
  { id: 'inari', name: 'SANTUARIO DE LA CUMBRE', x: 470, z: 390, r: 28, flat: 26, blend: 18, glyph: 'S' },
  { id: 'torii', name: 'SENDA DE LOS MIL TORII', x: 425, z: 300, r: 40, flat: 0, blend: 0, glyph: 'n' },
  { id: 'campamento', name: 'CAMPAMENTO RONIN', x: -520, z: 60, r: 40, flat: 42, blend: 55, glyph: 'X' },
  { id: 'cementerio', name: 'CEMENTERIO DE LAS LINTERNAS', x: 110, z: 490, r: 38, flat: 40, blend: 55, glyph: '+' },
  { id: 'cerezos', name: 'VALLE DE LOS CEREZOS', x: 150, z: 250, r: 120, flat: 0, blend: 0, glyph: '*' },
  { id: 'bambu', name: 'BOSQUE DE BAMBU', x: 390, z: 110, r: 120, flat: 0, blend: 0, glyph: '|' },
  { id: 'pinos', name: 'ALTOS DE LOS PINOS', x: -380, z: -330, r: 180, flat: 0, blend: 0, glyph: 'T' },
  { id: 'pueblo', name: 'PUEBLO DE ASAGIRI', x: 820, z: -260, r: 125, flat: 135, blend: 75, glyph: 'V' },
  { id: 'ruinas', name: 'RUINAS DEL CASTILLO TAKAMORI', x: -560, z: -880, r: 140, flat: 150, blend: 85, glyph: 'R' },
  { id: 'bosquenegro', name: 'BOSQUE NEGRO', x: -900, z: -470, r: 240, flat: 0, blend: 0, glyph: '!' },
  { id: 'llanura', name: 'LLANURA DE LOS SUSURROS', x: 620, z: 700, r: 260, flat: 0, blend: 0, glyph: '"' },
  // rocky country: boulders, needles of rock, crags and bare stone; each hides a maze of canyons
  { id: 'pedregal', name: 'PEDREGAL DE LOS CUERVOS', x: 380, z: 1000, r: 230, flat: 0, blend: 0, glyph: '%' },
  { id: 'riscos', name: 'RISCOS DEL VIENTO', x: -960, z: 180, r: 220, flat: 0, blend: 0, glyph: '%' },
  { id: 'canchal', name: 'CANCHAL DEL NORTE', x: 300, z: -960, r: 220, flat: 0, blend: 0, glyph: '%' },
  // winding canyon paths through the rock, with side trails that end in hidden nooks (canyons.ts)
  { id: 'desfiladero-cuervo', name: 'DESFILADERO DEL CUERVO', x: 380, z: 990, r: 120, flat: 0, blend: 0, glyph: 'D' },
  { id: 'desfiladero-viento', name: 'DESFILADERO DEL VIENTO', x: -960, z: 180, r: 120, flat: 0, blend: 0, glyph: 'D' },
  { id: 'desfiladero-ecos', name: 'DESFILADERO DE LOS ECOS', x: 300, z: -960, r: 120, flat: 0, blend: 0, glyph: 'D' },
  { id: 'desfiladero-zorros', name: 'SENDA DE LOS ZORROS', x: -430, z: 430, r: 95, flat: 0, blend: 0, glyph: 'D' },
  // broken country of plateaus: cliffs you have to walk round, and a few stone ramps up to the top (mesas.ts)
  { id: 'mesetas-ceniza', name: 'MESETAS DE CENIZA', x: 660, z: 330, r: 170, flat: 0, blend: 0, glyph: 'M' },
  { id: 'mesetas-escalones', name: 'ESCALONES DEL SUR', x: -260, z: 860, r: 170, flat: 0, blend: 0, glyph: 'M' },
  { id: 'mesetas-bruma', name: 'TERRAZAS DE BRUMA', x: -700, z: -160, r: 160, flat: 0, blend: 0, glyph: 'M' },
  { id: 'mesetas-halcon', name: 'ALTIPLANO DEL HALCON', x: -170, z: -800, r: 160, flat: 0, blend: 0, glyph: 'M' },
  { id: 'eclipse', name: 'PASO DEL ECLIPSE', x: 0, z: GATE_Z + 10, r: 30, flat: 0, blend: 0, glyph: '☾' },
  { id: 'abadia', name: 'ABADÍA DE LA CENIZA', x: 0, z: -1347, r: 56, flat: 0, blend: 0, glyph: '♜' },
  { id: 'osario', name: 'NECRÓPOLIS DEL VELO', x: -84, z: -1331, r: 44, flat: 0, blend: 0, glyph: '†' },
  { id: 'hoguera', name: 'PATIO DE LAS PIRAS', x: 84, z: -1331, r: 44, flat: 0, blend: 0, glyph: '♨' },
  { id: 'aerie', name: 'NIDO DE LAS CUMBRES', x: 650, z: -650, r: 67, flat: 0, blend: 0, glyph: 'G' },
  ...TEMPLES,
  { id: SOUTH.id, name: 'ALDEA DEL ALBA', x: SOUTH.x, z: SOUTH.z-11, r: 50, flat: 0, blend: 0, glyph: 'H' },
  ...lostVillages,
  { id: REFUGE.id, name: 'REFUGIO DE SAMA', x: REFUGE.x, z: REFUGE.z-11, level: REFUGE.y, r: 44, flat: 49, blend: 34, glyph: '⚒' },
  ...southernRegions.concat(provinces).map(([id,name,x,z,r])=>({id,name,x,z,r,flat:0,blend:0,glyph:'◇'}))
];
export const place = (id: string) => PLACES.find(p => p.id === id)!;

/** the lakes: wobbly circles (same formula everywhere, so the shore, collision and masks agree) */
export interface Lake { x: number; z: number; R: number; ph: number }
export const LAKES: Lake[] = [{ x: -320, z: 180, R: 62, ph: 0.7 },
  {x:-1130,z:-3894,R:122,ph:1.28},{x:960,z:-4893,R:96,ph:2.41},{x:130,z:-3572,R:154,ph:3.15}
];
export const lakeRadius = (l: Lake, a: number) => l.R * (1 + Math.sin(a * 3 + l.ph) * 0.09 + Math.sin(a * 7 + 1 + l.ph) * 0.05 + Math.sin(a * 13) * 0.02);

// ------------------------------------------------------------ polylines (roads, river)
/** smooth a few control points into an evenly spaced polyline (step metres apart) */
function smoothLine(ctrl: P2[], step: number): P2[] {
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(2, Math.ceil(curve.getLength() / step));
  return curve.getSpacedPoints(n).map(v => [v.x, v.z] as P2);
}
export interface Line { pts: P2[]; width: number }

export const RIVER: Line = {
  width: 9,
  pts: smoothLine([[-1420, -900], [-1150, -820], [-960, -700], [-820, -560], [-700, -420], [-600, -300], [-500, -170], [-440, -40], [-400, 70], [-365, 140], [-340, 165]], 4)
    .concat(smoothLine([[-292, 236], [-275, 300], [-240, 380], [-180, 470], [-120, 570], [-70, 720], [-20, 900], [60, 1100], [120, 1450]], 4))
    // Keep the established banks and bridge coordinates up to the old edge.
    .concat(smoothLine([[120,1450],[165,1560],[68,1700],[27,1820],[116,1960],[120,2050]], 4).slice(1))
};
/** Extra half-width of the river ribbon mesh so irregular banks never clip on the polygon edge. */
export const RIVER_BANK_PAD = 2.6;
/** Organic bank offset (metres, positive = wider) at distance `along` on `side` (-1 left, +1 right). */
export function riverBankOffset(along: number, side: number): number {
  const seed = side < 0 ? 1.7 : 4.9;
  const o = Math.sin(along * 0.051 + seed) * 1.05
    + Math.sin(along * 0.117 + seed * 1.7 + 1.3) * 0.72
    + Math.sin(along * 0.273 + seed * 2.3 + 2.7) * 0.42
    + Math.sin(along * 0.59 + seed * 3.1 + 0.9) * 0.20;
  return THREE.MathUtils.clamp(o, -2.0, 2.0);
}

// Anchor the eastern spur and the pavilion to the same irregular shoreline.
const lake = LAKES[0];
const shoreAngle = Math.atan2(140 - lake.z, -245 - lake.x);
const shoreRadius = lakeRadius(lake, shoreAngle) + 6;
export const PAVILION = {
  x: lake.x + Math.cos(shoreAngle) * shoreRadius, z: lake.z + Math.sin(shoreAngle) * shoreRadius,
  facing: -shoreAngle - Math.PI / 2
};

const ROAD_CTRL: P2[][] = [
  [[0, 9], [1, 24], [-1, 46], [22, 110], [85, 195], [150, 255], [175, 350], [138, 455], [135, 480], [132, 506], [122, 513], [110, 513]],  // sur: cerezos y cementerio
  [[0, 9], [25, 14], [48, 10], [70, 5], [150, -60], [215, -110], [230, -121]],                      // este: aldea
  [[70, 5], [95, -90], [80, -260], [62, -420], [60, -499]],                                         // norte: castillo
  [[0, 9], [-7, 8], [-15, 5], [-23, 8], [-33, 16], [-80, 25], [-170, 70], [-245, 140], [PAVILION.x, PAVILION.z]],  // oeste: lago
  [[-80, 25], [-120, -60], [-190, -170], [-240, -238], [-250, -248], [-250, -260]],                 // pagoda
  [[-258, -282], [-262, -298], [-200, -420], [-60, -505], [2, -530]],                               // pagoda - castillo
  [[250, -121], [262, -110], [320, 0], [360, 150], [392, 238]],                                     // aldea - bambú - torii
  [[150, 255], [260, 260], [330, 210], [360, 150]],                                                 // cerezos - bambú
  [[-300, 108], [-370, 85], [-440, 75], [-492, 64]],                                                // lago - campamento
  [[-240, -238], [-330, -170], [-420, -110], [-480, -20], [-515, 30]],                              // pagoda - campamento
  [[-262, 232], [-160, 330], [0, 420], [85, 478], [84, 500], [95, 512], [110, 513]],                // lago - cementerio
  [[253, -131], [290, -140], [420, -190], [560, -235], [680, -255], [715, -260]],                   // aldea - pueblo (puerta oeste)
  [[392, 238], [520, 120], [650, -30], [790, -120], [820, -155]],                                   // torii - pueblo (puerta sur)
  [[925, -260], [938, -258], [1010, -80], [990, 250], [820, 560], [520, 730], [270, 610], [132, 506]],  // pueblo - llanura - cementerio
  [[-200, -420], [-300, -580], [-430, -700], [-525, -738], [-560, -748]]                            // hacia las ruinas de Takamori
];
export const ROADS: Line[] = ROAD_CTRL.map(c => ({ pts: smoothLine(c, 2), width: 3.8 }));
/** the stone stairway of the thousand torii (also a road) */
export const TORII_PATH: Line = { pts: smoothLine([[392, 238], [410, 280], [440, 330], [468, 385]], 1.5), width: 2.8 };
// Keep the old clearings and road samples solely for deterministic placement.
// Camp, discovery and chest indices must survive moving or adding courts.
const originalSites: P2[] = [[-181,-72],[238,-21],[97,272],[345,-305]];
export const originalClearings = originalSites.map(([x,z],i) => ({...TEMPLES[i],x,z}));
const originalPaths: P2[][] = [
  [[-120, -60], [-138, -65], [-159, -72]],
  [[150, -60], [180, -44], [201, -26], [216, -21]],
  [[150, 255], [137, 259], [119, 272]],
  [[352, -165], [348, -225], [345, -283]],
];
// Cardinal last stretches pass through the gate on the courtyard axis.
const templeRoutes: P2[][] = [
  [[-2170,546],[-2192,533],[-2206,501],[-2199,470]],
  [[2110,-120],[2129,-126],[2140,-152],[2154,-165]],
  // Follow the narrow neck of the southwest peninsula, then curve south of the grove.
  [[-792,1360],[-867,1332],[-923,1346],[-967,1290],[-1006,1263],[-1042,1235],[-1085,1240],[-1114,1268],[-1201,1301],
   [-1272,1324],[-1348,1412],[-1423,1441],[-1498,1517],[-1555,1551],[-1636,1593],
   [-1683,1667],[-1740,1704],[-1810,1738],[-1814,1781],[-1833,1804]],
  [[1380,-1810],[1368,-1823],[1348,-1829],[1340,-1840]],
  [[-1090,-1840],[-1078,-1860],[-1089,-1880],[-1110,-1887],[-1116,-1898]]
];
export const TEMPLE_PATHS: Line[] = TEMPLES.map(({x,z,facing},i) => {
  const approach = (d:number):P2 => [x+Math.sin(facing)*d,z+Math.cos(facing)*d];
  return {pts:smoothLine([...templeRoutes[i],approach(32),approach(22)],1.5),width:3.3};
});
ROADS.push(TORII_PATH, ...TEMPLE_PATHS);

// ------------------------------------------------------------ canyon paths (built by canyons.ts)
/** a winding path between rock walls: the main way through, side trails, and the nooks they end in */
export interface Canyon { id: string; approach: Line; main: Line; branches: Line[]; nooks: P2[]; width: number }
export const CANYONS: Canyon[] = [];
{
  const specs: { id: string; from: P2; to: P2; approach: P2[]; seed: number }[] = [
    { id: 'desfiladero-viento', from: [-830, 120], to: [-1100, 250], approach: [[-492, 64], [-620, 85], [-760, 108]], seed: 11 },
    { id: 'desfiladero-ecos', from: [255, -840], to: [355, -1085], approach: [[82, -300], [150, -520], [225, -760]], seed: 22 },
    { id: 'desfiladero-cuervo', from: [455, 875], to: [300, 1105], approach: [[520, 730], [480, 815]], seed: 33 },
    { id: 'desfiladero-zorros', from: [-345, 365], to: [-520, 505], approach: [[-200, 318], [-265, 330]], seed: 44 }
  ];
  const W = 2.6;
  /** a path from a to b that snakes from side to side (two waves, so the bends never repeat) */
  const snake = (a: P2, b: P2, amp: number, waves: number, R: () => number): P2[] => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len, ph = R() * 6.28, ph2 = R() * 6.28;
    const pts: P2[] = [];
    for (let i = 0, n = Math.max(4, Math.round(len / 9)); i <= n; i++) {
      const t = i / n, env = Math.sin(t * Math.PI), o = env * amp * (Math.sin(t * waves * 6.28 + ph) + 0.45 * Math.sin(t * waves * 2.3 * 6.28 + ph2));
      pts.push([a[0] + dx * t + nx * o, a[1] + dz * t + nz * o]);
    }
    return smoothLine(pts, 2);
  };
  const tooClose = (p: P2, lines: P2[][], d: number) => lines.some(l => l.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < d));
  for (const sp of specs) {
    const R = seeded(sp.seed);
    const main = snake(sp.from, sp.to, 22 + R() * 8, 2.6 + R() * 1.2, R);
    const branches: Line[] = [], nooks: P2[] = [];
    for (let k = 0, tries = 0; k < 5 && tries < 40; tries++) {
      const i = Math.floor(main.length * (0.15 + R() * 0.7)), [px, pz] = main[i], [qx, qz] = main[Math.min(main.length - 1, i + 1)];
      const l = Math.hypot(qx - px, qz - pz) || 1, side = R() < 0.5 ? -1 : 1, len = 30 + R() * 40;
      const a: P2 = [px, pz], b: P2 = [px - (qz - pz) / l * side * len, pz + (qx - px) / l * side * len];
      const path = snake(a, b, 6 + R() * 7, 1 + R() * 1.4, R);
      // cut a side trail short where it would run into the main path or another trail
      let cut = path.length;
      for (let j = 6; j < path.length; j++) if (tooClose(path[j], [main.filter((_, m) => Math.abs(m - i) > 6), ...branches.map(br => br.pts)], 13)) { cut = j - 3; break; }
      if (cut < 12) continue;
      const pts = path.slice(0, cut);
      branches.push({ pts, width: W }); nooks.push(pts[pts.length - 1]); k++;
    }
    const approach = { pts: smoothLine([...sp.approach, sp.from], 2), width: 2.8 };
    const through = { pts: main, width: W };
    CANYONS.push({ id: sp.id, approach, main: through, branches, nooks, width: W });
    ROADS.push(approach, through, ...branches);
  }
}

export const layoutRoads = ROADS.flatMap(road => {
  const i = TEMPLE_PATHS.indexOf(road);
  if (i < 0) return [road];
  return originalPaths[i] ? [{pts:smoothLine(originalPaths[i],2),width:road.width}] : [];
});

// Keep the original road list stable for seeded landmarks and old discoveries.
const trails: P2[][] = [
  [[-1100,250],[-1300,166],[-1500,230],[-1680,505],[-1890,620],[-2170,546]],
  [[-1300,166],[-1327,-70],[-1490,-226],[-1710,-510],[-2010,-616]],
  [[-560,-1018],[-660,-1160],[-891,-1330],[-1110,-1680],[-1090,-1840]],
  [[355,-1085],[516,-1128],[760,-1040],[958,-1218],[1080,-1500],[1270,-1620],[1380,-1810]],
  [[1010,-80],[1220,-242],[1420,-526],[1580,-417],[1890,-365],[2110,-120]],
  [[820,560],[1120,693],[1380,670],[1420,1120],[1450,1430],[1720,1490]],
  [[300,1105],[476,1250],[580,1460],[650,1780],[545,2020]],
  [[-520,505],[-703,856],[-659,1170],[-792,1360],[-800,1630],[-948,1840]],
  [[-659,1170],[-374,1255],[-91,1190],[162,1255],[476,1250]],
  [[1420,-526],[1253,-645],[1000,-821],[760,-1040]]
];
const roadsNorth:P2[][]=[
  [[-51,GATE_Z-sideRoad(-51)],[-52,-1373],[-28,-1430],[-52,-1540],[0,-1660]],
  [[51,GATE_Z-sideRoad(51)],[52,-1378],[32,-1430],[46,-1544],[0,-1660]],
  [[0,-1660],[-28,-1780],[35,-1960],[-64,-2160],[-80,-2370],[0,-2733]],
  [[0,-2733],[-384,-3322],[-820,-3626],[-1280,-3162],[-1720,-3198],[-1714,-3751],[-1590,-4447],[-1820,-5054]],
  [[-1820,-5054],[-1440,-5322],[-866,-6071],[-522,-5607],[-480,-4893],[21,-4626]],
  [[0,-2733],[335,-3010],[826,-3233],[1150,-3769],[1590,-3447],[1850,-3501],[1650,-4197],[1640,-5161]],
  [[1640,-5161],[1220,-5072],[604,-5822],[446,-5357],[21,-4626]],
  [[-384,-3322],[-270,-4019],[21,-4626],[430,-4304],[826,-3233]],
  [[-1590,-4447],[-1090,-4643],[-785,-4394],[-480,-4893]],
  [[430,-4304],[1030,-4465],[1300,-4286],[1650,-4197]],
  [[-1440,-5322],[-1306,-5518],[-1190,-5900],[-1300,-6242],[-1198,-6540]],
  [[-1720,-3198],[-1845,-2930],[-1758,-2700],[-1830,-2465]],
  [[-820,-3626],[-836,-3900],[-953,-4142],[-785,-4394]],
  [[-1090,-4643],[-920,-4970],[-1130,-5195],[-1440,-5322]],
  [[604,-5822],[434,-6018],[567,-6260],[479,-6410]],
  [[1220,-5072],[1304,-5515],[1580,-5846],[1495,-6200],[1630,-6430]],
  [[1150,-3769],[1163,-4014],[1030,-4465]],
  [[1590,-3447],[1680,-3244],[1572,-3110],[1700,-2815]],
  [[-270,-4019],[60,-4085],[260,-3960],[430,-4304]]
];
export const TRAILS:Line[]=trails.concat(roadsNorth).map(points=>({pts:smoothLine(points,2),width:3}));
export const northTrails=TRAILS.slice(trails.length);

// Build along the existing trails. The street, gate and houses share the
// tangent at a straight section clear of the shrines and their climbs.
function northernVillage(id: string, title: string, trail: number, sample: number) {
  const road = northTrails[trail], [x,z] = road.pts[sample];
  const [a,b] = road.pts[sample-5], [u,v] = road.pts[sample+5];
  return { id, title, name:'ALDEA DE '+title.toUpperCase(), x,z, yaw:Math.atan2(u-a,v-b),
    r:43, flat:46, blend:34, glyph:'⌂', road };
}
export const northernVillages = [
  northernVillage('cantorisco','Cantorisco',3,1539),
  northernVillage('juncal','Juncal',7,255),
  northernVillage('hierrogris','Hierrogris',5,327),
  northernVillage('salmuera','Salmuera',5,1443),
  northernVillage('velanoche','Velanoche',4,141),
  northernVillage('valdeluna','Valdeluna',6,1155),
  northernVillage('ambaralto','Ámbar Alto',15,153),
  northernVillage('nieveralta','Nieve Alta',4,831),
  northernVillage('piedrahonda','Piedrahonda',8,381),
  northernVillage('vado-azul','Vado Azul',9,153)
];
export const sanctums:Ridge[]=provinces.map(([, ,px,pz],i)=>{
  const levels=[5,4,3,3,4,2,5,4][i],rise=[11,12,8,10,11,8,10,9][i],width=[37,30,33,27,34,29,32,39][i];
  const foot=START+levels*RUN,d=foot+120;
  let x=px,z=pz,best=-Infinity;
  // Sample the entire ridge, avoiding coast, through roads and lake basins.
  for(let j=0;j<48;j++){
    const a=j*Math.PI/24,dx=Math.cos(a),dz=Math.sin(a);
    let score=Infinity;
    for(const f of [1+50/d,1,.76,.54,120/d]){
      const u=px+d*f*dx,v=pz+d*f*dz;
      score=Math.min(score,inland(u,v),...LAKES.map(l=>Math.hypot(l.x-u,l.z-v)-l.R*1.2),
        ...northTrails.map(l=>lineDist(u,v,l)));
    }
    if(score>best){best=score;x=px+d*dx;z=pz+d*dz;}
  }
  const ry=Math.atan2(px-x,pz-z);
  PLACES.push({id:realms[i].ids[0],name:realms[i].temple.toUpperCase(),x,z,r:31,flat:32,blend:22,glyph:'♜'});
  return {x,z,ry,i,levels,rise,width,foot,sign:i%2?-1:1};
});
export function nearAscent(x:number,z:number,pad=0){
  if(z> -2280)return false;
  return sanctums.some(s=>{
    if(Math.abs(x-s.x)>360+pad||Math.abs(z-s.z)>360+pad)return false;
    const [u,v]=localPoint(s,x,z);
    return Math.abs(u)<s.width+36+pad&&v> -68-pad&&v<s.foot+30+pad;
  });
}
export const approaches:Line[]=sanctums.map(s=>({pts:smoothLine(ascent(s),1.25),width:4.6}));
// Outward normals, in the same order as the gatehouses around the keep.
export const KURO = {
  site: place('castillo'), half: 50, opening: 6, thickness: 2.2,
  sides: [[0, 1], [1, 0], [0, -1], [-1, 0]] as P2[]
};

// A clear landing on the near side of each arch, looking along the road.
export const MAP_DESTINATIONS = [
  { id: 'eclipse', name: 'Paso del Eclipse', x: northRoad(-134), z: GATE_Z+134, landing: [northRoad(-142),GATE_Z+142] },
  { id: 'kuro', name: 'Castillo Kuro', x: KURO.site.x+.5, z: KURO.site.z+80, landing: [KURO.site.x+.6,KURO.site.z+88] },
  { id: 'sanctuary', name: 'Santuario', x: 0, z: -11, landing: [0,4] },
  { id: 'start', name: 'Punto de partida', x: SOUTH.x, z: SOUTH.z-11, landing: [START_POINT.x,START_POINT.z] }
] as const;

export const TRAVEL_GATES = MAP_DESTINATIONS.filter(d => d.id !== 'sanctuary');

// Leave the original road list and its sampling intact for seeded placements.
// Both halves of the bailey bypass the keep, inside the guardhouses at the back
// and outside them at the front. They meet the existing south road at the flags.
const court = (x: number, z: number): P2 => [KURO.site.x + x, KURO.site.z + z];
const stoneRoad = (width: number, points: P2[]): Line => ({ width, pts: smoothLine(points, 1) });

// Two forks off the same trail make a through route via the village square.
// Use actual trail samples for the junctions, leaving patrol paths unchanged.
function roadsideVillage(id: string, name: string, x: number, z: number, trail: number, first: number, last: number) {
  const roads = [first, last].map((index, side) => {
    const junction = TRAILS[trail].pts[index];
    const angle = Math.atan2(junction[0] - x, junction[1] - z);
    const point = (r: number, offset = 0): P2 => [
      x + Math.sin(angle)*r + Math.cos(angle)*offset,
      z + Math.cos(angle)*r - Math.sin(angle)*offset
    ];
    const length = Math.hypot(junction[0]-x, junction[1]-z);
    return stoneRoad(3.6, [point(12), point(43), point(length*.55, side ? 9 : -9), point(length*.82, side ? -4 : 4), junction]);
  });
  return { id, name, x, z, r: 48, flat: 50, blend: 34, glyph: '⌂', roads };
}
export const roadVillages = [
  roadsideVillage('avellano', 'ALDEA DEL AVELLANO', -1722, 697, 0, 394, 520),
  roadsideVillage('valverde', 'ALDEA DE VALVERDE', -1579, -169, 1, 186, 294),
  roadsideVillage('escarcha', 'ALDEA DE LA ESCARCHA', -981, -1273, 2, 186, 276),
  roadsideVillage('ascuas-altas', 'ALDEA DE ASCUAS ALTAS', 1359, -729, 9, 30, 156),
  roadsideVillage('solana', 'ALDEA DE LA SOLANA', 1133, 589, 5, 90, 234),
  roadsideVillage('sauceda', 'ALDEA DE LA SAUCEDA', -72, 1322, 8, 228, 372)
];
export const villageRoads = roadVillages.flatMap(v => v.roads);
const fork: P2 = [77, -751], ridge: P2 = [44, -854], junction: P2 = [22, -1060];
const passStart = -147;
export const PASS=[
  Array.from({length:262},(_,i):P2=>[northRoad(passStart+i),GATE_Z-(passStart+i)]),
  Array.from({length:179},(_,i):P2=>[i-89,GATE_Z-sideRoad(i-89)])
];
const spine = stoneRoad(4.8, [
  court(0,-38), court(0,-KURO.half), [58,-620], [32,-652], [49,-697], fork,
  [57,-778], [28,-808], [37,-838], ridge, [85,-878], [87,-904], [53,-919],
  [30,-941], [32,-981], [43,-1019], junction, [26,-1080], [4,-1095], [0,-1099], PASS[0][0]
]);
// Follow the sunken bed exactly up to the threshold, leaving the far side intact.
spine.pts.push(...PASS[0].slice(1, 1-passStart));
export const KURO_ROADS = [
  spine,
  // The east fork crosses the old road to the canyon, then rejoins the spine.
  stoneRoad(3.9, [court(31,0), court(KURO.half,0), [134,-541], [160,-558],
    [165,-597], [119,-655], [105,-701], fork]),
  // The western trail winds around the low knoll before the pass.
  stoneRoad(3.6, [ridge, [33,-882], [12,-895], [-24,-910], [-36,-977], [-22,-1019], junction]),
  stoneRoad(3.8, [ROADS[5].pts.at(-1)!, [6,-536], court(-KURO.half,0), court(-31,0)]),
  ...[-1,1].map(s => stoneRoad(3.8, [
    court(0,43), court(16*s,43), court(34*s,34), court(43*s,18), court(42*s,6),
    court(31*s,0), court(28*s,-18), court(21*s,-34), court(0,-38)
  ]))
];
// Pedestrian lanes stay separate from the patrol routes. Both wrap around
// the workshops. The eastern fork in Alba joins the northbound highway.
export const marketRings = MARKETS.map(m => stoneRoad(2.45, [
  [0,-4],[-6,-5],[-13,-10],[-15,-19],[-15,-30],[-10,-34],
  [4,-35],[17,-34],[21,-27],[21,-17],[15,-9],[7,-5],[0,-4]
].map(([x,z]):P2 => [m.x+x,m.z+z])));
const lanes = marketRings.concat(MARKETS.map(m => stoneRoad(2.5, [
  [m.x+11.5,m.z-17.5],[m.x+18,m.z-17.5],[m.x+21,m.z-17]
])));
// A spur off the valley trail brings travellers to the front of the workshops.
const forkApproach = northTrails[2].pts.find(([,z]) => z <= -2615)!;
lanes.push(stoneRoad(3, [forkApproach,[20,-2616],[49,-2630],[93,-2621],[122,-2630],
  [REFUGE.x,REFUGE.z+10],[REFUGE.x,REFUGE.z+4]]));
lanes.push(stoneRoad(2.7, [[-13,-10],[-17,-4],[-15,5]]),
  stoneRoad(3.25, [[SOUTH.x,SOUTH.z+4],[538,2018],[545,2020]]),
  stoneRoad(3.35, [[555,1994],[556,1994],[557.4,1994]]));
export const ALL_ROADS=ROADS.concat(TRAILS,approaches,KURO_ROADS,lanes,villageRoads);

// Reuse the southern trails up to each junction. Splitting the original lines
// would change patrol routes, lantern spacing and seeded landmark placement.
export const stoneSections = new Map<Line, { start: number; end: number }>();
function pave(road: Line, start = 0, end = road.pts.length - 1) {
  stoneSections.set(road, { start, end });
}
// Beyond the pass even the market lanes use the northern dirt surface.
for (const road of KURO_ROADS.concat(lanes)) if (road.pts[0][1] >= GATE_Z) pave(road);
pave(ROADS[2]); // shrine junction to the south gate
pave(ROADS[3],0,ROADS[3].pts.findIndex(([x])=>x<=-15));
pave(ROADS[1], 0, ROADS[1].pts.findIndex(([x]) => x >= 70));
pave(ROADS[0], 0, ROADS[0].pts.findIndex(([,z]) => z >= 506));
pave(ROADS[13], ROADS[13].pts.findIndex(([x]) => x <= 520) - 1); // plains to the cemetery
const raven = CANYONS.find(c => c.id === 'desfiladero-cuervo')!;
pave(raven.approach);
pave(raven.main);
pave(TRAILS[6]); // canyon exit to Páramo de Ascuas

// ------------------------------------------------------------ bridges (where a road crosses the river)
export interface Bridge { x: number; z: number; dir: number; len: number; width: number }
function segHit(a: P2, b: P2, c: P2, d: P2): P2 | null {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
}
export const BRIDGES: Bridge[] = [];
for (const road of ALL_ROADS) for (let i = 0; i < road.pts.length - 1; i++) {
  const a = road.pts[i], b = road.pts[i + 1];
  for (let j = 0; j < RIVER.pts.length - 1; j++) {
    const h = segHit(a, b, RIVER.pts[j], RIVER.pts[j + 1]);
    if (h && !BRIDGES.some(br => Math.hypot(br.x - h[0], br.z - h[1]) < 20)) {
      BRIDGES.push({ x: h[0], z: h[1], dir: Math.atan2(b[0] - a[0], b[1] - a[1]), len: RIVER.width + 7, width: road.width + 0.6 });
    }
  }
}

// ------------------------------------------------------------ distances
export function segDist(px: number, pz: number, a: P2, b: P2) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0;
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
export function lineDist(px: number, pz: number, l: Line) {
  let d = Infinity;
  for (let i = 0; i < l.pts.length - 1; i++) {
    const a = l.pts[i];
    if (Math.abs(a[0] - px) > d + 8 || Math.abs(a[1] - pz) > d + 8) continue;
    d = Math.min(d, segDist(px, pz, a, l.pts[i + 1]));
  }
  return d;
}
export function inLake(x: number, z: number, margin = 0) {
  for (const l of LAKES) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d < l.R * 1.2 + margin && d < lakeRadius(l, Math.atan2(z - l.z, x - l.x)) + margin) return true;
  }
  return false;
}

// ------------------------------------------------------------ noise (shared by terrain and biomes)
function hash2(x: number, z: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, z: number, oct = 4) => {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += vnoise(x * f + i * 17.3, z * f - i * 9.1) * a; a *= 0.5; f *= 2.03; }
  return s / (1 - Math.pow(0.5, oct));
};
/** small seeded PRNG (mulberry32) */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ biomes
export interface Biome { density: number; sakura: number; pine: number; cypress: number; bamboo: number; bush: number; rock: number }
const near = (x: number, z: number, id: string, k = 1) => { const p = place(id); return Math.max(0, 1 - Math.hypot(x - p.x, z - p.z) / (p.r * k)); };
export function biomeAt(x: number, z: number): Biome {
  const rim = 1 - THREE.MathUtils.smoothstep(inland(x,z), 8, 125);
  const highland = rim * alpine(x,z);
  const outer=Math.hypot(x,z)>WORLD_R;
  const sak = near(x, z, 'cerezos', 1.2) + (outer ? near(x,z,'ambar',1.4) : 0), bam = near(x, z, 'bambu', 1.2) + (outer ? near(x,z,'sauces',1.2) : 0), pin = near(x, z, 'pinos', 1.1) + (outer ? near(x,z,'colmillos',1.5) : 0);
  const cem = near(x, z, 'cementerio', 2.5), cas = near(x, z, 'castillo', 2.2);
  const neg = near(x, z, 'bosquenegro', 1.1) + (outer ? near(x,z,'noche',1.3) : 0), lla = near(x, z, 'llanura', 1.1) + (outer ? near(x,z,'sierpe',1.45) : 0), rui = near(x, z, 'ruinas', 1.8);
  const rz = rockZone(x, z);
  // forests vs open meadows: low-frequency noise, denser towards the mountains
  const n = fbm(x * 0.0065 + 3, z * 0.0065 - 7, 3);
  let density = THREE.MathUtils.smoothstep(n, 0.42, 0.72) * 0.8 + 0.06 + highland * .5 - (rim - highland) * .55;
  density = Math.max(density * (1 - lla * 0.85), sak * 0.75, bam * 1.1, pin * 0.9, neg * 1.15) * (1 - rz * 0.6);
  return {
    density: Math.max(0, Math.min(1, density)),
    sakura: 0.25 + sak * 6 + cas * 0.6,
    pine: 0.35 + pin * 5 + neg * 1.5 + rz * 1.5 + highland * 1.2,
    cypress: 0.3 + cem * 3 + cas * 1.5 + pin * 1 + neg * 7 + rui * 2,
    bamboo: 0.12 + bam * 9,
    bush: 0.5 + sak * 0.8 + lla * 1.2,
    rock: 0.25 + pin * 0.8 + rui * 2 + rz * 4 + rim * 1.5
  };
}

// ------------------------------------------------------------ rocky country and small hills
const ROCKY = ['pedregal', 'riscos', 'canchal', 'ascuas', 'umbral', 'cenital'].map(place);
export const layoutFlats = PLACES.filter(p => p.flat>0 && p.glyph!==TEMPLE_GLYPH).concat(originalClearings);
const flats = layoutFlats.concat(TEMPLES);
// Append after the seeded layout snapshot so old landmarks keep their IDs.
for (const {kind:id,name,x,z} of northernSites) {
  PLACES.push({id,name:name.toUpperCase(),x,z,r:29,flat:31,blend:17,glyph:'♛'});
}
PLACES.push(...roadVillages, ...northernVillages);
/** 0..1: how rocky the land is here (the three rocky regions, plus scattered stony patches everywhere) */
export function rockZone(x: number, z: number, clearings = flats) {
  let v = 0;
  for (const p of ROCKY) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.15) v = Math.max(v, 1 - THREE.MathUtils.smoothstep(d, p.r * 0.55, p.r * 1.15)); }
  if (v < 0.75) v = Math.max(v, THREE.MathUtils.smoothstep(fbm(x * 0.0045 + 11, z * 0.0045 - 5, 3), 0.63, 0.73) * 0.75);
  if (v <= 0) return 0;
  // never in the towns, temples and shrines
  for (const p of clearings) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.flat + p.blend) v *= THREE.MathUtils.smoothstep(d, p.flat, p.flat + p.blend); }
  return v;
}
/** bare rock showing through the ground (no grass), in patches across the rocky country */
export function rockyGround(x: number, z: number) {
  const rz = rockZone(x, z);
  return rz > 0.5 && fbm(x * 0.035 + 3, z * 0.035, 2) > 0.64 - (rz - 0.5) * 0.12;
}
/** plateaus with cliffs all round (a mesa): some have a stone ramp up to the top (and the big ones a
 *  second level with its own ramp), the rest can only be walked round. ramp: angle the ramp leaves at */
export interface Mesa { x: number; z: number; R: number; H: number; ph: number; ph2: number; ramp: number | null; L: number; W: number; base: number }
export const MESAS: Mesa[] = [];
export const mesaRadius = (m: Mesa, a: number) => m.R * (1 + 0.16 * Math.sin(3 * a + m.ph) + 0.09 * Math.sin(5 * a + m.ph2));
{
  const R = seeded(7777);
  const fits = (x: number, z: number, reach: number) => {
    const d = Math.hypot(x, z);
    if (d < 150 || d > WORLD_R - 110 || inland(x,z) < reach + 24) return false;
    if (layoutFlats.some(p => Math.hypot(x - p.x, z - p.z) < p.flat + p.blend + reach + 8)) return false;
    if (MESAS.some(m => m.base === 0 && Math.hypot(m.x - x, m.z - z) < m.R * 1.3 + m.L + reach + 10)) return false;
    return !(inLake(x, z, reach + 15) || lineDist(x, z, RIVER) < reach + 16 || layoutRoads.some(rd => lineDist(x, z, rd) < reach + 12));
  };
  const add = (x: number, z: number, big: boolean) => {
    const Rr = big ? 24 + R() * 14 : 12 + R() * 14, H = 4 + R() * (big ? 5 : 4), climb = big || R() < 0.4;
    const L = H * 3.4, W = 6.5;
    if (!fits(x, z, Rr * 1.3 + (climb ? L : 0))) return false;
    const m: Mesa = { x, z, R: Rr, H, ph: R() * 6.28, ph2: R() * 6.28, ramp: climb ? R() * 6.28 : null, L, W, base: 0 };
    MESAS.push(m);
    // a second level on the big ones you can climb, with its own ramp starting on the first
    if (big && Rr > 28 && R() < 0.7) {
      const H2 = 3 + R() * 2.5, R2 = Rr * 0.32, L2 = H2 * 3.2, kid: Mesa = { x, z, R: R2, H: H2, ph: R() * 6.28, ph2: R() * 6.28, ramp: 0, L: L2, W: 5.5, base: H };
      // its ramp must come down onto the first level, well inside that level's rim
      let best = -1, room = -Infinity;
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2 + R() * 0.2, free = mesaRadius(m, ang) - (mesaRadius(kid, ang) + L2 + 5);
        if (free > room) { room = free; best = ang; }
      }
      if (room > 2) { kid.ramp = best; MESAS.push(kid); }
    }
    return true;
  };
  // the four zones of broken country
  for (const id of ['mesetas-ceniza', 'mesetas-escalones', 'mesetas-bruma', 'mesetas-halcon']) {
    const p = place(id);
    for (let t = 0, n = 0; n < 8 && t < 400; t++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * p.r;
      if (add(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, n < 3)) n++;
    }
  }
  // and some lone ones anywhere
  for (let t = 0, n = 0; n < 24 && t < 3000; t++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * WORLD_R;
    if (add(Math.cos(a) * d, Math.sin(a) * d, R() < 0.3)) n++;
  }
}
const MB = 120, mesaBuckets = new Map<number, Mesa[]>();
for (const m of MESAS) {
  const reach = m.R * 1.3 + m.L + 8;
  for (let i = Math.floor((m.x - reach) / MB); i <= Math.floor((m.x + reach) / MB); i++)
    for (let j = Math.floor((m.z - reach) / MB); j <= Math.floor((m.z + reach) / MB); j++) {
      const k = (i + 64) * 128 + (j + 64); let l = mesaBuckets.get(k); if (!l) mesaBuckets.set(k, l = []); l.push(m);
    }
}
const mesasAt = (x: number, z: number) => mesaBuckets.get((Math.floor(x / MB) + 64) * 128 + Math.floor(z / MB) + 64) ?? [];
/** the ramp of a mesa: unit direction out of the mesa, and the point on the rim where it starts */
export function mesaRamp(m: Mesa) {
  const a = m.ramp!, ux = Math.cos(a), uz = Math.sin(a), rim = mesaRadius(m, a);
  return { ux, uz, rim, x0: m.x + ux * rim, z0: m.z + uz * rim };
}
/** height the plateaus add here: a cliff 5 m wide round the rim, and the ramp down from it */
export function mesaHeight(x: number, z: number) {
  let v = 0;
  for (const m of mesasAt(x, z)) {
    const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
    if (d > m.R * 1.3 + m.L + 6) continue;
    const rr = mesaRadius(m, Math.atan2(dz, dx));
    let p = m.H * (1 - THREE.MathUtils.smoothstep(d, rr, rr + 5));
    if (d < rr) p += m.H * 0.1 * (1 - (d / rr) ** 2);                          // a slight dome on top
    if (m.ramp !== null) {
      const { ux, uz, rim } = mesaRamp(m), s = dx * ux + dz * uz - rim, lat = Math.abs(-dx * uz + dz * ux);
      if (s > -4 && s < m.L + 5 && lat < m.W / 2 + 5) {
        const t = Math.min(1, Math.max(0, s / m.L)), fade = 1 - THREE.MathUtils.smoothstep(lat, m.W / 2, m.W / 2 + 4);
        p = Math.max(p, m.H * (1 - t) * fade);
      }
    }
    if (p > 0.001) v = Math.max(v, m.base + p);
  }
  return v;
}
/** on the cliff of a plateau (for the minimap) */
export function onMesaCliff(x: number, z: number) {
  for (const m of mesasAt(x, z)) {
    const d = Math.hypot(x - m.x, z - m.z), rr = mesaRadius(m, Math.atan2(z - m.z, x - m.x));
    if (Math.abs(d - rr - 2.5) < 3.5) return true;
  }
  return false;
}

/** small hills all over the world: gentle knolls, and steep rocky ones with crags on top */
export interface Hill { x: number; z: number; R: number; H: number; rocky: boolean }
export const HILLS: Hill[] = [];
{
  const R = seeded(5151);
  for (let t = 0; HILLS.length < 360 && t < 9000; t++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (WORLD_R - 70), x = Math.cos(a) * d, z = Math.sin(a) * d;
    const rz = rockZone(x, z, layoutFlats), rocky = rz > 0.35 || R() < 0.18;
    const r = rocky ? 16 + R() * 20 : 24 + R() * 34, H = rocky ? 9 + R() * 14 : 5 + R() * 9;
    if (d < 90 || layoutFlats.some(p => Math.hypot(x - p.x, z - p.z) < p.flat + p.blend + r)) continue;
    if (HILLS.some(h => Math.hypot(h.x - x, h.z - z) < (h.R + r) * 0.85)) continue;
    if (MESAS.some(m => Math.hypot(m.x - x, m.z - z) < m.R * 1.3 + m.L + r + 6)) continue;
    if (inLake(x, z, r * 1.4 + 10) || lineDist(x, z, RIVER) < r * 1.4 + 10 || layoutRoads.some(rd => lineDist(x, z, rd) < r * 1.35 + 6)) continue;
    HILLS.push({ x, z, R: r, H, rocky });
  }
}
// A separate seed keeps old hill positions unchanged.
{
  const R=seeded(91234);
  for(let i=0,added=0;i<10000 && added<420;i++){
    const x=R()*SIZE-HALF,z=R()*SIZE-HALF;
    if(sanctums.some(s=>Math.hypot(s.x-x,s.z-z)<105)||Math.hypot(x,z)<1340||inland(x,z)<65)continue;
    const rocky=rockZone(x,z,layoutFlats)>.4||R()<.27,r=rocky?20+R()*18:32+R()*31;
    if(HILLS.some(h=>(h.x-x)**2+(h.z-z)**2<(.82*(r+h.R))**2))continue;
    if(TRAILS.some(l=>lineDist(x,z,l)<r*1.3+9)||lineDist(x,z,RIVER)<r+12)continue;
    HILLS.push({x,z,R:r,H:rocky?14+R()*17:6+R()*13,rocky});
    added++;
  }
}
{
  const R=seeded(89218);
  for(let n=0,tries=0;n<475&&tries<8400;tries++){
    const x=R()*SIZE-HALF,z=-TOP+R()*(TOP-2440),r=25+30*R();
    if(inland(x,z)<80||nearAscent(x,z,r+65)||inLake(x,z,r+19)||
       northTrails.some(l=>lineDist(x,z,l)<r+19)||HILLS.some(h=>Math.hypot(x-h.x,z-h.z)<r+h.R))continue;
    HILLS.push({x,z,R:r,H:9+R()*27,rocky:R()<.48});n++;
  }
}
const HB = 120, hillBuckets = new Map<number, Hill[]>();
for (const h of HILLS) for (let i = Math.floor((h.x - h.R * 2) / HB); i <= Math.floor((h.x + h.R * 2) / HB); i++)
  for (let j = Math.floor((h.z - h.R * 2) / HB); j <= Math.floor((h.z + h.R * 2) / HB); j++) {
    const k = (i + 64) * 128 + (j + 64); let l = hillBuckets.get(k); if (!l) hillBuckets.set(k, l = []); l.push(h);
  }
/** hills whose slopes reach this point */
export const hillsAt = (x: number, z: number) => hillBuckets.get((Math.floor(x / HB) + 64) * 128 + Math.floor(z / HB) + 64) ?? [];

// ------------------------------------------------------------ masks
// ground mask (4096², ~1.27 m / px): R = road, G = water, B = built (plazas, floors). No grass on any of them.
// tree mask (3072², ~1.7 m / px): anything > 0 keeps trees and rocks away (roads, water, places).
export const MASK_RES = 4096, TREE_RES = 3072;
/** footprints added by structures.ts / landmarks.ts before the masks are drawn: [x, z, w, d, rotY] rectangles and [x, z, r] discs
 *  (both bare ground), and clearings [x, z, r] that only keep trees and rocks away */
export const FOOTPRINTS: { rects: [number, number, number, number, number][]; discs: P2[]; discR: number[]; clearings: [number, number, number][] } = { rects: [], discs: [], discR: [], clearings: [] };

// Only walkable surfaces get a trampled shoulder. Walls, rocks, water and
// buildings share the grass exclusion mask but must not acquire a dirt halo.
type PavedRect = [x: number, z: number, width: number, depth: number, yaw: number];
const courts: PavedRect[] = [];
const plazas: [number, number, number][] = [];
export function pavedRect(rect: PavedRect, excludeGrass = true) {
  courts.push(rect);
  if (excludeGrass) FOOTPRINTS.rects.push(rect);
}
export function pavedDisc(x: number, z: number, radius: number, clearance: number) {
  plazas.push([x, z, radius]);
  FOOTPRINTS.discs.push([x, z]);
  FOOTPRINTS.discR.push(clearance);
}

function drawLine(ctx: CanvasRenderingContext2D, pts: P2[], w: number) {
  ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach(([x, z], i) => i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)); ctx.stroke();
}
function drawRiverMask(ctx: CanvasRenderingContext2D, pad: number) {
  const pts = RIVER.pts, n = pts.length, half = RIVER.width / 2;
  let along = 0, left: P2[] = [], right: P2[] = [];
  const flush = () => {
    if (left.length < 2) { left = []; right = []; return; }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let k = 1; k < left.length; k++) ctx.lineTo(left[k][0], left[k][1]);
    for (let k = right.length - 1; k >= 0; k--) ctx.lineTo(right[k][0], right[k][1]);
    ctx.closePath(); ctx.fill();
    left = []; right = [];
  };
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const wl = half + riverBankOffset(along, -1) + pad;
    const wr = half + riverBankOffset(along, 1) + pad;
    left.push([pts[i][0] + dz * wl, pts[i][1] - dx * wl]);
    right.push([pts[i][0] - dz * wr, pts[i][1] + dx * wr]);
    if (i < n - 1) {
      const step = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      along += step;
      if (step > 12) flush();
    }
  }
  flush();
}
function drawLake(ctx: CanvasRenderingContext2D, l: Lake, m: number) {
  ctx.beginPath();
  for (let i = 0; i <= 128; i++) { const a = (i / 128) * Math.PI * 2, r = lakeRadius(l, a) + m; ctx.lineTo(l.x + Math.cos(a) * r, l.z + Math.sin(a) * r); }
  ctx.fill();
}
function canvasFor(res: number) {
  const c = document.createElement('canvas'); c.width = c.height = res;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, res, res);
  const s = res / SIZE,t=res/DEPTH; ctx.setTransform(s, 0, 0, t, HALF * s, TOP * t);   // draw in world metres, +x right, +z down
  return ctx;
}

export let groundMask: Uint8Array<ArrayBuffer> = new Uint8Array(4);
let treeMask: Uint8Array = new Uint8Array(1);
/** draw both masks; call once structures.ts has registered its footprints */
export function buildMasks() {
  // The unpaved fork and the far side of the pass also need clear verges.
  const [trail,fork]=PASS;
  const g = canvasFor(MASK_RES);
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = '#ff0000'; for (const r of ALL_ROADS) drawLine(g, r.pts, r.width - 0.2);
  drawLine(g, trail, 5.8); drawLine(g, fork, 4.5);
  g.strokeStyle = g.fillStyle = '#00ff00';
  drawRiverMask(g, 0.4);
  for (const l of LAKES) drawLake(g, l, 0.8);
  g.fillStyle = '#0000ff';
  for (const [x, z, w, d, ry] of FOOTPRINTS.rects) { g.save(); g.translate(x, z); g.rotate(-ry); g.fillRect(-w / 2, -d / 2, w, d); g.restore(); }
  FOOTPRINTS.discs.forEach(([x, z], i) => { g.beginPath(); g.arc(x, z, FOOTPRINTS.discR[i], 0, Math.PI * 2); g.fill(); });
  // bare rock: looked for on a coarse grid first, then in 4 m steps where the land is rocky enough
  g.fillStyle = '#0000c0';
  for (let bx = -HALF; bx < HALF; bx += 32) for (let bz = -TOP; bz < HALF; bz += 32) {
    if (Math.max(rockZone(bx + 16, bz + 16), rockZone(bx, bz), rockZone(bx + 32, bz + 32)) < 0.45) continue;
    for (let x = bx; x < bx + 32; x += 4) for (let z = bz; z < bz + 32; z += 4) if (rockyGround(x + 2, z + 2)) g.fillRect(x - 0.4, z - 0.4, 4.8, 4.8);
  }
  // Outside the contour the ground is rock or submerged. Use the same blue
  // exclusion channel as the crags for both grass blades and flower shaders.
  g.beginPath(); g.rect(-HALF,-TOP,SIZE,DEPTH);
  g.moveTo(...FRONTIER[0]);
  for (const p of FRONTIER) g.lineTo(...p);
  g.closePath(); g.fill('evenodd');
  g.strokeStyle = '#0000c0'; g.lineJoin = 'round'; g.lineWidth = 7; g.stroke();
  // The high crags have a wider treeless snow line than the sea cliffs.
  g.lineWidth = 39;
  g.beginPath();
  for (const [i,[x,z]] of FRONTIER.entries()) {
    const [u,v] = FRONTIER[(i+1)%FRONTIER.length];
    if (alpine(x,z)>.5 && Math.abs(x)>155) { g.moveTo(x,z); g.lineTo(u,v); }
  }
  g.stroke();
  groundMask = new Uint8Array(g.getImageData(0, 0, MASK_RES, MASK_RES).data);

  // Spare alpha channel: a graduated verge. Keep the walkable road mask intact.
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000'; g.fillRect(-HALF, -TOP, SIZE, DEPTH);
  const nest=place('aerie');
  const scramble:P2[]=Array.from({length:54},(_,i)=>[nest.x+2*Math.sin((i-12)*.4),nest.z+(i-12)*2]);
  // Draw the widest band first across every shape, so junctions blend together.
  for (const [reach, shade] of [[2.6, '#333'], [1.65, '#888'], [0.76, '#ddd'], [0.2, '#fff']] as const) {
    g.strokeStyle = g.fillStyle = shade;
    for (const r of ALL_ROADS) drawLine(g, r.pts, r.width + 2 * reach);
    drawLine(g, scramble, 2.1 + 1.75 * reach);
    drawLine(g, trail, 5.8 + 2 * reach); drawLine(g, fork, 4.5 + 2 * reach);
    for (const [x, z, w, d, yaw] of courts) {
      g.save(); g.translate(x, z); g.rotate(-yaw);
      g.beginPath(); g.roundRect(-w / 2 - reach, -d / 2 - reach, w + 2 * reach, d + 2 * reach, reach);
      g.fill(); g.restore();
    }
    for (const [x, z, radius] of plazas) {
      g.beginPath(); g.arc(x, z, radius + reach, 0, Math.PI * 2); g.fill();
    }
  }
  // Read strips to avoid a second 36 MiB allocation during world creation.
  for (let y = 0; y < MASK_RES; y += 128) {
    const verge = g.getImageData(0, y, MASK_RES, Math.min(128, MASK_RES - y)).data;
    const start = y * MASK_RES * 4;
    for (let i = 0; i < verge.length; i += 4) groundMask[start + i + 3] = verge[i];
  }

  const t = canvasFor(TREE_RES);
  t.strokeStyle = t.fillStyle = '#fff';
  for (const r of ALL_ROADS) drawLine(t, r.pts, r.width + 7);
  drawLine(t, fork, 11); drawLine(t, trail, 15); t.fillRect(-34, -1390, 68, 205);
  drawLine(t, RIVER.pts, RIVER.width + 8); for (const l of LAKES) drawLake(t, l, 6);
  for (const p of PLACES) if ((p.flat > 0 || p.id === 'aerie') && p.id !== 'claro') { t.beginPath(); t.arc(p.x, p.z, p.r, 0, Math.PI * 2); t.fill(); }
  for (const [x, z, w, d, ry] of FOOTPRINTS.rects) { t.save(); t.translate(x, z); t.rotate(-ry); t.fillRect(-w / 2 - 3, -d / 2 - 3, w + 6, d + 6); t.restore(); }
  FOOTPRINTS.discs.forEach(([x, z], i) => { t.beginPath(); t.arc(x, z, FOOTPRINTS.discR[i] + 3, 0, Math.PI * 2); t.fill(); });
  for (const [x, z, r] of FOOTPRINTS.clearings) { t.beginPath(); t.arc(x, z, r, 0, Math.PI * 2); t.fill(); }
  const td = t.getImageData(0, 0, TREE_RES, TREE_RES).data;
  treeMask = new Uint8Array(TREE_RES * TREE_RES);
  for (let i = 0; i < treeMask.length; i++) treeMask[i] = td[i * 4];
}
const px = (v: number, res: number, vertical=false) => Math.max(0, Math.min(res - 1, Math.floor((v + (vertical?TOP:HALF)) / (vertical?DEPTH:SIZE) * res)));
/** ground mask channels at a point: [road, water, built] in 0..255 */
export function groundAt(x: number, z: number): [number, number, number] {
  const i = (px(z, MASK_RES,true) * MASK_RES + px(x, MASK_RES)) * 4;
  return [groundMask[i], groundMask[i + 1], groundMask[i + 2]];
}
/** true where no tree / rock / bush should grow */
export const treeBlocked = (x: number, z: number) => treeMask[px(z, TREE_RES,true) * TREE_RES + px(x, TREE_RES)] > 40;
