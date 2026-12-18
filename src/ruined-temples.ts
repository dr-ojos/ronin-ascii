// Abandoned roadside sanctuaries. The same local plan locates the art and the
// walkable masonry, so rotating a ruin never moves a wall away from its stones.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { addLight } from './lights';
import { FOOTPRINTS, seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { addRoof } from './physics';
import { add, box, floors, G, MT, post, pyr, site, solidBox, toWorld } from './structures';
import { surfaceMaterial } from './surfaces';
import { registerRuinedRoof } from './temple-grounds';
import { batchTemple } from './temple-architecture';
import { carvedStone, ruinPillar } from './ruin-pillar';
import { groundY } from './terrain';

const moss = tagMat(surfaceMaterial(M(0x526b32, { roughness: 1 }), 'stone'), CLS.ground);
const bronze = tagMat(M(0xb47b3d, { metalness: .65, roughness: .46 }), CLS.building);
const patina = tagMat(surfaceMaterial(M(0x397064, { metalness: .42 }), 'clay'), CLS.building);
const glaze = tagMat(surfaceMaterial(M(0x35455b, { side: THREE.DoubleSide }), 'sweptTiles'), CLS.building);
const ring = new THREE.TorusGeometry(1, .052, 6, 36);
const chainLink = new THREE.TorusGeometry(1,.151,5,14);
const bell = new THREE.LatheGeometry([[0,1.1],[.28,1.04],[.46,.88],[.51,.2],[.6,.06],[.6,0],[.5,0],[.42,.7],[0,.8]]
  .map(([r,h]) => new THREE.Vector2(r,h)), 24);
const chip = mergeVertices(new THREE.DodecahedronGeometry(.5));
const pi = Math.PI;

type Block = [x: number, z: number, w: number, d: number, top: number, yaw?: number];
type Plan = { art: THREE.Group; blocks: Block[]; lamps: number[][]; tiles?: number[]; roof?: THREE.Group };
const plans = new Map<number, Plan>();
const width = 5.6, depth = 3.55, strips = 28, pitch = width * 2 / strips;
const roofY = (u: number, v: number) => {
  const t = 1 - Math.abs(v) / depth;
  return 3.06 + 2.14 * (.39 * t + .61 * t * t) + .68 * (u / width) ** 6 * (1 - t) ** 2;
};

// The broken edge stops at a different tile course on every rafter.
function canopy(g: THREE.Group, variant: number, rnd: () => number) {
  const lengths: number[] = [];
  for (let i = 0; i < strips; i++) {
    const x = -width + i * pitch, side = variant === 1 ? -1 : 1;
    const missing = Math.max(0, side * (x + .2) - (variant === 2 ? -.4 : 1.4));
    const reach = Math.max(0, depth - Math.round(missing * (.8 + rnd()) * 3) / 3);
    lengths.push(reach);
    for (const sign of [-1, 1]) {
      const span = sign > 0 ? reach : depth;
      const end = sign * span;
      if (span > 0) {
        const tile = new THREE.PlaneGeometry(1, 1, 1, 8), pos = tile.attributes.position;
        for (let j = 0; j < pos.count; j++) {
          const u = x + (j % 2) * pitch, v = end * (sign > 0 ? Math.floor(j / 2) / 8 : 1 - Math.floor(j / 2) / 8);
          pos.setXYZ(j, u, roofY(u, v), v);
        }
        tile.computeVertexNormals();
        add(g, tile, glaze, 0, 0, 0, 1, 1, 1);
        // Rounded cap tiles cast individual shadows along the broken courses.
        for (let k = 0; k < 6; k++) {
          const u = x + .2, a = end * k / 6, b = end * (k + 1) / 6;
          const ya = roofY(u,a), yb = roofY(u,b);
          add(g, G.cyl6, MT.roof, u, (ya + yb) / 2, (a + b) / 2, .112, Math.hypot(b-a,yb-ya) + .03, .112)
            .rotation.x = Math.atan2(b - a, yb - ya);
        }
        const y = roofY(x + .2, end);
        const tilt = Math.atan2(roofY(x + pitch, end) - roofY(x, end), pitch);
        box(g, pitch + .02, .2, .17, MT.roof, x + .2, y - .2, end).rotation.z = tilt;
        box(g, pitch + .01, .035, .19, bronze, x + .2, y - .17, end).rotation.z = tilt;
        add(g, G.cyl, MT.roofL, x + .2, y, end, .17, .28, .17).rotation.x = pi / 2;
        if (sign > 0 && (rnd() < .32 || missing)) {
          add(g, G.sphere, moss, x + .2, y + .025, end - .1, .56, .13, .44);
          for (let j = 0; j < 3; j++) {
            const h = .15 + rnd() ** 2 * .86;
            add(g, G.pyr, moss, x + rnd() * pitch, y, end + .13, .115, h, .09).rotation.z = pi + rnd() * .18;
          }
        }
      }
      if (i % 2 === 0) {
        const length = Math.min(depth, Math.max(.5, span + .45 + rnd() * .65));
        for (let k = 0; k < 4; k++) {
          const a = sign * length * k / 4, b = sign * length * (k + 1) / 4;
          const ya = roofY(x, a), yb = roofY(x, b);
          box(g, .14, .17, Math.hypot(b - a, yb - ya) + .04, MT.woodL, x, (ya + yb) / 2 - .3, (a + b) / 2)
            .rotation.x = -Math.atan((yb - ya) / (b - a));
        }
      }
    }
  }
  box(g, 11.5, .32, .44, MT.roof, 0, 5.09, 0);
  box(g, 11.6, .06, .48, bronze, 0, 5.31, 0);
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
    box(g, .35, .2, .36 - .05 * j, MT.roofL, s * (5.38 + .19 * j), 5.28 + j * j * .058, 0).rotation.z = s * (.17 + .28 * j);
  }
  return lengths;
}

function plan(id: number): Plan {
  const cached = plans.get(id);
  if (cached) return cached;
  const g = new THREE.Group(), rnd = seeded(911 + id), variant = id % 3;
  const blocks: Block[] = [], lamps: number[][] = [];
  function wall(x: number, z: number, rows: number, yaw = 0) {
    const h = rows * .47;
    box(g, 1.66, h + .36, .95, MT.stoneD, x, -.4, z, yaw);
    for (let i = 0; i < rows; i++) {
      const cut = .55 + .54 * rnd();
      for (const [u, w] of [[-.84 + cut / 2, cut], [cut / 2, 1.68 - cut]]) {
        const [a,b] = toWorld(x, z, yaw, u, 0);
        box(g, w - .035, .446, 1.02 + .1 * rnd(), rnd() > .5 ? MT.foundation : MT.stone, a, i * .47, b, yaw + .07 * rnd()).rotation.z = rnd() * .06;
        if (i === rows - 1) add(g, G.sphere, moss, a, h - .025, b, w * 1.13, .18, 1.09, yaw);
      }
    }
    blocks.push([x,z,1.68,1.06,h,yaw]);
  }
  function column(x: number, z: number, h: number) {
    ruinPillar(g,x,0,z,h,.35,h<2.9,id*9 + (x>0 ? 1 : 0) + (z>0 ? 2 : 0));
    blocks.push([x,z,.7,.7,h]);
  }
  function lantern(x: number, z: number) {
    box(g, .69, .61, .69, MT.stoneD, x, -.35, z);
    post(g, .17, .66, MT.stone, x, .26, z);
    for (const y of [.84, 1.39]) box(g, .76, .12, .76, MT.stoneD, x, y, z);
    box(g, .45, .43, .45, MT.fire, x, .96, z);
    for (const s of [-1,1]) for (const t of [-1,1]) post(g, .05, .46, MT.black, x + .24 * s, .95, z + t * .24);
    pyr(g, 1, .33, 1, MT.roof, x, 1.5, z);
    blocks.push([x,z,.69,.69,1.83]); lamps.push([x,1.18,z]);
  }
  function stupa(x: number, z: number, n: number) {
    wall(x,z,2);
    for (let k = 0; k < n; k++) {
      const w = 2.1 - .24 * k, y = .94 + k * .83;
      box(g, w * .51, .45, w * .51, MT.foundation, x, y, z);
      box(g, w, .12, w, MT.stoneD, x, y + .4, z, k * .05);
      pyr(g, w, .47, w, k % 2 ? moss : MT.stone, x, y + .51, z, k * .05);
    }
    blocks.push([x,z,1.55,1.55,1.09 + n * .83]);
  }
  let tiles: number[] | undefined, roof: THREE.Group | undefined;
  if (id < 3) {
    roof = new THREE.Group();
    tiles = canopy(roof, variant, rnd);
    box(g, 9.6, .69, 5.7, MT.foundation, 0, -.51, 0);
    box(g, 9.8, .11, 5.85, MT.pavers, 0, .18, 0);
    for (const s of [-1,1]) {
      for (const z of [-2.27,2.27]) {
        const broken = z > 0 && s === (variant === 1 ? -1 : 1);
        column(4 * s, z, broken ? 1.27 : 3.34);
        if (!broken) for (let k = 0; k < 3; k++)
          box(g, 1 + k * .4, .14, .77 + k * .17, k === 1 ? bronze : carvedStone, 4 * s, 2.87 + k * .14, z);
      }
      box(roof, .31, .31, 5.78, MT.wood, s * 4, 2.91, 0);
      box(roof, .22, .22, 3.12, MT.red, s * 4, 3.72, 1.21).rotation.x = .59;
      box(g, 9.6, .38, .33, MT.wood, 0, 3, 2.21 * s);
      box(g, 8.1, .09, .36, bronze, 0, 3.12, 2.21 * s);
      lantern(2.2 * s, 4.2);
      for (let k = 0; k < 4; k++) wall(s * 6.4, -3 + 1.68 * k, 1 + Math.floor(rnd() * 6), pi / 2);
    }
    for (let i = -2; i <= 2; i++) wall(i * 1.68, -2.35, i === 0 ? 6 : 2 + Math.floor(rnd() * 5));
    box(roof, 8.4, .33, .42, MT.wood, 0, 4.74, 0);
    for (const x of [-2.68, 0, 2.68]) post(roof, .14, 1.57, MT.red, x, 3.22, 0);
    for (let j = -10; j <= 10; j++) {
      const y = 2.48 + j * j * .0049;
      box(g, .42, .074, .09, bronze, j * .37, y, 2.45).rotation.z = .026 * j;
      if (j % 3 === 0) for (let k = 0; k < 3; k++)
        box(g, .11, .19, .025, MT.cloth, j * .37 + (k % 2) * .06, y - .14 * (k + 1), 2.46 + .024 * k).rotation.z = k % 2 ? -.57 : .57;
    }
    if (variant === 0) {
      post(g, .065, 1.7, bronze, 0, 1.56, 0);
      add(g, bell, patina, 0, 1.21, 0, 1.53, 1.5, 1.53);
      for (const y of [1.27,1.47,2.25]) post(g, y < 1.4 ? .91 : .79, .05, bronze, 0, y, 0);
      for (let k = 0; k < 16; k++) add(g, G.sphere, bronze, .76 * Math.cos(k * pi / 8), 2.07, .76 * Math.sin(k * pi / 8), .12, .12, .12);
      blocks.push([0,0,1.7,1.7,2.84]);
    } else if (variant === 1) {
      for (let k = 0; k < 3; k++) stupa((k - 1) * 2.5, -.4, k === 1 ? 2 : 1);
    } else {
      box(g, 3.3, .62, 1.6, MT.stoneD, 0, .29, -.62);
      for (const r of [1.1,1.31]) add(g, ring, bronze, 0, 2.14, -.84, r,r,r);
      for (let k = 0; k < 12; k++) {
        const a = k * pi / 6;
        add(g, G.sphere, patina, .64 * Math.sin(a), 2.14 + .64 * Math.cos(a), -.84,.31,.84,.17).rotation.z = -a;
      }
      add(g, G.sphere, MT.fire, 0,2.14,-.74,.47,.47,.28);
      blocks.push([0,-.62,3.3,1.5,2.98]); lamps.push([0,2.14,.1]);
    }
  } else if (variant === 0) {
    column(-2.2,0,3.95); column(2.2,0,1.35);
    // The lintel snapped just past the keystone. A chain still hangs from its underside.
    const lintel = new THREE.Group(); g.add(lintel);
    lintel.position.set(-2.2,3.91,0); lintel.rotation.z=-.095;
    for (const [i,u] of [-1.32,-.44,.44,1.32,2.2].entries()) {
      box(lintel,.863,.48,.82,carvedStone,u,-.03,0).rotation.z=i===4 ? -.07 : 0;
      box(lintel,.882,.12,.98,MT.stoneD,u,.45,0);
      box(lintel,.82,.041,.85,bronze,u,.052,0);
      for(const s of [-1,1]) {
        box(lintel,.225,.225,.06,MT.stoneD,u,.14,s*.423).rotation.z=pi/4;
        box(lintel,.111,.111,.065,bronze,u,.192,s*.453).rotation.z=pi/4;
      }
    }
    for (let i=0;i<19;i++) {
      const a=i/18, link=add(lintel,chainLink,bronze,.56+a*.71,-.047-a*2.02,.19,.071,.106, .071);
      link.rotation.set(.05,i%2 ? 1.12 : -.31,.27);
    }
    for (let i=0;i<4;i++) {
      const u=(i-1.5)*1.09;
      box(g,1.062,.46,.48,carvedStone,1.6+u*Math.cos(.34),.21-.15*u,1.2-u*Math.sin(.34),.34).rotation.z=-.16;
    }
    blocks.push([1.6,1.2,4.4,.46,.77,.34]); lantern(-3.7,1.75);
  } else if (variant === 1) {
    stupa(-1.8,0,4); stupa(.4,-.77,2); stupa(2.6,.14,1); lantern(-.24,1.7);
  } else {
    for (let j = 0; j < 5; j++) wall((j - 2) * 1.68, -.6, [2,4,7,6,1][j]);
    wall(-3.36,1.08,3); wall(-3.36,2.76,1); lantern(.4,1.1);
  }
  // Stones from the eaves and a path with missing, askew flagstones.
  for (let j = 0; j < 34; j++) {
    const a = rnd() * pi * 2, r = (.56 + .44 * rnd()) * (tiles ? 8 : 5);
    add(g, chip, j % 3 ? MT.stone : moss, Math.cos(a) * r, .04, Math.sin(a) * r, .28 + rnd(), .18 + rnd() * .57, .66, a);
  }
  for (let j = 0; j < (tiles ? 7 : 3); j++) for (const s of [-1,1]) if (rnd() < .84)
    box(g, 1.29, .45, .86, MT.pavers, .68 * s, -.33 + rnd() * .06, (tiles ? 3.38 : 2) + j * .93, .17 * rnd() - .085);
  const result = { art: batchTemple(g), blocks, lamps, tiles, roof: roof && batchTemple(roof) };
  plans.set(id, result);
  return result;
}

export function placeRemains(id: number, x: number, z: number, yaw: number, radius: number, name: string) {
  const { art, blocks, lamps, tiles, roof } = plan(id);
  const y = groundY(x, z), g = art.clone();
  g.name = name; g.position.set(x,y,z); g.rotation.y = yaw;
  for (const [u,v,w,d,h,angle = 0] of blocks) {
    const [a,b] = toWorld(x,z,yaw,u,v);
    solidBox(a,b,w,d,yaw + angle,false,y + h);
  }
  for (const [u,h,v] of lamps) {
    const [a,b] = toWorld(x,z,yaw,u,v);
    addLight({ x:a, y:y+h, z:b, color:0xff9343, intensity:6, distance:9, decay:1.55, flicker:.45 });
  }
  if (tiles && roof) {
    const canopy = roof.clone();
    registerRuinedRoof(g, canopy);
    g.add(canopy);
    FOOTPRINTS.rects.push([x,z,9.8,5.85,yaw]);
    floors.push((wx, wz) => {
      if (Math.abs(wx - x) > 6 || Math.abs(wz - z) > 6) return null;
      const [u,v] = toWorld(0,0,-yaw,wx - x,wz - z);
      return Math.abs(u) <= 4.9 && Math.abs(v) <= 2.925 ? y + .29 : null;
    });
    addRoof(x,z,width * 2,depth * 2,yaw,(u,v) => {
      const i = Math.min(strips - 1, Math.floor((u + width) / pitch));
      return v > tiles[i] ? null : y + (Math.abs(v) < .2 ? 5.37 : roofY(u,v));
    });
  }
  site(g,x,z,radius);
}
