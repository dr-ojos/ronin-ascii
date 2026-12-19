import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { module: map } = await runnerImport('./src/map.ts');
const { KURO, KURO_ROADS, ALL_ROADS, stoneSections, lineDist } = map;
const sections = Array.from(stoneSections, ([road, { start, end }]) => {
  assert.ok(ALL_ROADS.includes(road), 'paving must use a rendered road');
  assert.ok(start >= 0 && start < end && end < road.pts.length);
  return { pts: road.pts.slice(start, end + 1) };
});

test('the stone highway and its forks form one network from the southern trail to the Eclipse threshold', () => {
  const touches = (a,b) => [a.pts[0], a.pts.at(-1)].some(([x,z]) => lineDist(x,z,b) < 1.5);
  const connected = new Set(sections.filter(s => lineDist(545,2020,s) < 1));
  for (const a of connected) for (const b of sections) {
    if (!connected.has(b) && (touches(a,b) || touches(b,a))) connected.add(b);
  }
  assert.equal(connected.size, sections.length);
  assert.ok(sections.some(s => lineDist(0,-1250,s) < .01));
  for (const s of sections) for (let i=1; i<s.pts.length; i++) {
    const [x,z] = s.pts[i], [u,v] = s.pts[i-1];
    assert.ok(Math.hypot(x-u,z-v) < 3, 'gap in the road');
    assert.ok(z >= -1250, 'stone must stop at the gate');
  }
});

test('the four entrances line up with roads and none cut through walls or the keep', () => {
  const { site, half, opening, thickness, sides } = KURO;
  assert.equal(sides.length, 4);
  for (const [nx,nz] of sides) {
    const x = site.x + nx*half, z = site.z + nz*half;
    assert.ok(sections.some(s => lineDist(x,z,s) < .5));
  }
  for (const {pts,width} of KURO_ROADS) for (const [x,z] of pts) {
    const u = Math.abs(x-site.x), v = Math.abs(z-site.z), r = width/2;
    assert.ok(u > 19+r || Math.abs(z-site.z+8) > 19+r);
    if (Math.abs(Math.max(u,v)-half) < r + thickness/2) {
      assert.ok(Math.min(u,v) + r < opening, 'paving crosses solid rampart');
    }
  }
});

test('hamlets mix intact houses and ruins and keep every road and junction clear', async () => {
  const { module: { hamlets } } = await runnerImport('./src/roadside-layout.ts');
  const lots = hamlets.flat();
  for (const group of hamlets) {
    assert.ok(group.some(p => p.kind === 'hall' || p.kind === 'cottage'));
    assert.ok(group.some(p => p.kind === 'shell' || p.kind === 'ruin'));
  }
  for (const {x,z,yaw,gap} of lots) {
    const doorX = x + Math.sin(yaw)*gap, doorZ = z + Math.cos(yaw)*gap;
    assert.ok(sections.some(s => lineDist(doorX,doorZ,s) < .1), 'front must face the paved road');
    for (const road of ALL_ROADS) assert.ok(lineDist(x,z,road) > road.width/2+6);
    assert.ok(Math.hypot(x-KURO.site.x,z-KURO.site.z)>98);
    assert.ok(z > -1090);
  }
  for (let i=0;i<lots.length;i++) for (const other of lots.slice(i+1)) {
    assert.ok(Math.hypot(lots[i].x-other.x,lots[i].z-other.z) > 13, 'overlapping lots');
  }
});

test('the southern start and the central sanctuary are distinct stops with inhabited lanes', async () => {
  const { module: { START_POINT, SOUTH, MARKETS, nearestMarket } } = await runnerImport('./src/market-villages.ts');
  const { module: { marketHomes } } = await runnerImport('./src/roadside-layout.ts');
  const { MAP_DESTINATIONS, marketRings, place } = map;
  const start = MAP_DESTINATIONS.find(d=>d.id==='start');
  assert.deepEqual(start.landing,[START_POINT.x, START_POINT.z]);
  assert.ok(start.z > 1900 && start.z < START_POINT.z);
  assert.ok(sections.some(s=>lineDist(...start.landing,s)<.1));
  assert.deepEqual(MAP_DESTINATIONS.find(d=>d.id==='sanctuary').landing,[0,4]);
  assert.equal(nearestMarket(...start.landing),SOUTH);
  for (const [i,m] of MARKETS.entries()) {
    assert.ok(Math.hypot(place(m.id).x-m.x,place(m.id).z-m.z)<15);
    const [x,z]=marketRings[i].pts[0], [u,v]=marketRings[i].pts.at(-1);
    assert.ok(Math.hypot(x-u,z-v)<1e-6);
    assert.ok(marketHomes[i].length>=6);
    for (const lot of marketHomes[i]) {
      assert.equal(nearestMarket(lot.x,lot.z),m);
      assert.ok(['cottage','hall'].includes(lot.kind));
      assert.ok(lineDist(lot.x,lot.z,marketRings[i])>4);
    }
  }
});

test('the five elemental temples face their own approach near the outer shore of the first region', async () => {
  const { module: { inNorth } } = await runnerImport('./src/frontier.ts');
  const { TEMPLES, TEMPLE_PATHS, TRAILS, inland } = map;
  assert.equal(TEMPLES.length,5);
  for (const [i,t] of TEMPLES.entries()) {
    const { x,z,facing } = t;
    for (const other of TEMPLES.slice(0,i)) assert.ok(Math.hypot(x-other.x,z-other.z)>1350);
    assert.ok(!inNorth(x,z) && inland(x,z)>t.flat+t.blend && inland(x,z)<125, t.name);
    const path = TEMPLE_PATHS[i];
    assert.ok(ALL_ROADS.includes(path));
    assert.ok(TRAILS.some(trail=>lineDist(...path.pts[0],trail)<.1));
    for (const [a,b] of path.pts) assert.ok(inland(a,b)>10 && !inNorth(a,b));
    const [u,v] = path.pts.at(-1);
    assert.ok(Math.hypot(u-x-22*Math.sin(facing),v-z-22*Math.cos(facing))<.01);
  }
});

test('Brasas belongs to Ámbar, Marea occupies the southwest tip and Hielo teaches Glacial in winter country', () => {
  const { TEMPLES, place } = map;
  for (const [school,region] of [['brasas','ambar'],['hielo','colmillos']]) {
    const t = place('templo-'+school), forest = place(region);
    assert.ok(Math.hypot(t.x-forest.x,t.z-forest.z) < forest.r, t.name);
  }
  const tide = place('templo-marea');
  assert.ok(tide.x < -1800 && tide.z > 1650 && Math.sin(tide.facing) > .99);
  const teachers = TEMPLES.filter(t => t.technique==='hielo' || t.lessons?.includes('hielo'));
  assert.deepEqual(teachers.map(t => t.id), ['templo-hielo']);
  assert.equal(teachers[0].guardian, 'yukiOnna');
});
