import * as T from 'three';
import { add, bake, box, post } from './building-parts';
import { finish, stoneUV } from './courtyard-art';
import { addLight } from './lights';
import { menuSlice } from './loading';
import { villageRemains } from './lost-villages';
import { FOOTPRINTS, lostVillages, northernVillages, pavedRect, seeded } from './map';
import { addRoof } from './physics';
import { hamlets, marketHomes, type RoadsideLot } from './roadside-layout';
import { MARKETS } from './market-villages';
import { cottageShell, townShell, marketStall } from './settlements';
import { floors, hangingLantern, site, solidBox, toWorld, villageDoors } from './structures';
import { groundY } from './terrain';
import { village, villagePlaza } from './village-art';

const { stone, oak, cedar, iron, slate, ash } = village;
const burnt = finish(0x302621, 'crossbeam'), rubble = finish(0x817b69, 'ruinStone');

function buildLot(group: T.Group, lot: RoadsideLot, inhabited = false) {
  const { x, z, yaw, gap, kind } = lot;
  const random = seeded(Math.round(x*947 + z*37));
  const world = (u: number, v: number) => toWorld(x,z,yaw,u,v);
  const terrain = (u: number, v: number) => groundY(...world(u,v));
  const w = (kind === 'hall' ? 7.4 : 6.2) + random() * 1.15, d = 5 + random();
  const side = random() < .5 ? -1 : 1, front = d/2;
  const base = Math.max(...[-1,1].flatMap(s => [-1,1].map(t => terrain(s*w/2,t*front))));
  const g = new T.Group();
  group.add(g); g.position.set(x,base,z); g.rotation.y = yaw;
  const ground = (u: number, v: number) => terrain(u,v) - base;
  const block = (u: number, v: number, width: number, depth: number, top: number) => {
    solidBox(...world(u,v), width, depth, yaw, true, base+top);
  };
  function masonry(u: number, v: number, y: number, width: number, depth: number, h: number) {
    const geo = stoneUV(new T.BoxGeometry(width,h,depth),u,y+h/2,v);
    return add(g,geo,stone,u,y+h/2,v,1,1,1);
  }
  function chimney(u: number, v: number, h: number) {
    block(u,v,.94,.9,h+.08);
    masonry(u,v,-1,.94,.9,h+1);
    masonry(u,v,h-.62,1.03,1,.16);
    masonry(u,v,h-.15,1.18,1.09,.2);
    box(g,.7,.06,.64,burnt,u,h+.02,v);
  }
  // A narrow worn approach. Each flag follows the hillside independently.
  const length = gap-front-2;
  pavedRect([...world(0,front+length/2),1.65,length,yaw]);
  for (let i=0; i<Math.floor(length/.65); i++) {
    const v = front+.46+i*.65, u = .15*Math.sin(i);
    if (kind === 'ruin' && i%3 === 1) continue;
    box(g,1.04+random()*.57,.19,.52+random()*.12,rubble,u,ground(u,v)-.14,v,(random()-.5)*.26);
  }

  if (kind === 'hall' || kind === 'cottage') {
    const tall = kind === 'hall', lit = tall || random() < .74;
    if (inhabited) villageDoors.push(world(tall ? side*.52 : 0,front+1.48));
    masonry(0,0,-1,w+.24,d+.24,.93);
    if (tall) {
      townShell(g,w,d,side*.52,lit,random()<.55,x,z,yaw,base);
      chimney(-side*w*.34,-1.6,7.7);
    } else {
      // The back-lane cottage has its front on local -Z.
      const hut = new T.Group(); g.add(hut); hut.rotation.y = Math.PI;
      cottageShell(hut,w,d,lit,x,z,yaw+Math.PI,base);
      if (random()<.65) chimney(side*w*.32,-.7,5.2);
    }
    const rise = .18-ground(0,front+.6), n = Math.max(1, Math.ceil(rise/.22));
    for (let i=0;i<n;i++) masonry(0,front+.47+i*.34,-1,2.35,.46,1.18-i*rise/n);
    const [sx,sz] = world(0,front+.47), sn = Math.sin(yaw), cs = Math.cos(yaw);
    floors.push((px,pz) => {
      const dx = px-sx, dz = pz-sz;
      if (Math.abs(dx)>3 || Math.abs(dz)>3 || Math.abs(dx*cs-dz*sn)>1.175) return null;
      const v = dx*sn+dz*cs, step = Math.max(0,Math.ceil((v-.23)/.34));
      return v < -.23 || step >= n ? null : base+.18-step*rise/n;
    });
    // Lantern brackets and a stack of split firewood under the opposite eave.
    const hook = -side*(tall ? .64 : 1.03);
    box(g,.09,.11,.94,iron,hook,2.21,front+.39);
    if (lit) {
      hangingLantern(g,hook,1.91,front+.77,.56);
      const [lx,lz] = world(hook,front+1.12);
      addLight({ x:lx, z:lz, y:base+1.9, color:0xff9f47, intensity:6, distance:10, decay:1.45, flicker:.24 });
    }
    const pile = side*(w/2-.94), y = ground(pile,front+.65);
    for (let j=0;j<3;j++) for (let i=0;i<5-j;i++) {
      const log = post(g,.117,.82+random()*.19,random()<.5 ? oak : cedar,
        pile+(i-2+j*.5)*.24,y+j*.21-.31,front+.65);
      log.rotation.x = Math.PI/2;
    }
    block(pile,front+.65,1.24,.94,y+.65);
    return;
  }

  // Only the surviving walls are solid. Leave the door and the breach in
  // the low side open, and retain grass in the exposed part of the floor.
  FOOTPRINTS.clearings.push([x,z,7.2]);
  pavedRect([...world(0,front*.35),2.3,front*1.4,yaw]);
  const shell = kind === 'shell', eave = shell ? 3.08 : 2.46;
  const end = side*w/2, ridge = eave+1.84;
  function wall(u: number, v: number, span: number, alongZ: boolean, h: number) {
    const width = alongZ ? .52 : span, depth = alongZ ? span : .52;
    masonry(u,v,-1,width,depth,1+h);
    block(u,v,width,depth,h);
    for (let i=0;i<span-.15;i+=.47) {
      const shift = i-span/2+.21;
      box(g,alongZ ? .55 : .45,.06+random()*.26,alongZ ? .45 : .55,rubble,
        u+(alongZ?0:shift),h-.06,v+(alongZ?shift:0),random()*.18).rotation.z = (random()-.5)*.32;
    }
  }
  // Fallen courses step down from the remaining gable to the collapsed corner.
  for (let i=0;i<5;i++) {
    const u = end-side*(i+.5)*w/5;
    wall(u,-front,w/5,false,Math.max(.22,eave*(1-i*.24)-random()*.28));
  }
  wall(end,0,d,true,eave-.17);
  wall(-end,-front+.73,1.46,true,.75);
  wall(-end,front-.83,1.66,true,.41);
  const flank = w/2-1.16;
  wall(-side*(1.16+flank/2),front,flank,false,.32+random()*.48);
  wall(side*(1.16+flank/2),front,flank,false,.88);
  // An empty window, the door jambs and the last scraps of limewash.
  for (const u of [side*1.17,end]) box(g,.22,eave,.26,burnt,u,0,front);
  box(g,flank+.31,.21,.32,oak,side*(1.16+flank/2),eave-.2,front);
  if (shell) {
    box(g,flank-.18,.56,.36,ash,side*(1.16+flank/2),eave-.76,front);
    box(g,.21,3.15,.26,burnt,-side*1.17,-.15,front);
    box(g,2.56,.24,.31,burnt,0,2.36,front);
  }
  const hearth = side*(w/2-.84);
  chimney(hearth,-front+.81,ridge+random()*.83);
  masonry(hearth,-front+1.11,-.63,1.48,1.08,1.85);
  block(hearth,-front+1.11,1.48,1.08,1.22);
  box(g,.91,.92,.1,burnt,hearth,.02,-front+1.65);
  box(g,1.68,.18,1.22,rubble,hearth,1.21,-front+1.13);
  // A skewed shutter hangs from its surviving hinge.
  const shutter = new T.Group(); g.add(shutter);
  shutter.position.set(side*1.24,eave-.38,front+.34);
  shutter.rotation.set(.19,-side*.51,side*(shell ? .23 : .52));
  for (let i=0;i<4;i++) {
    const h = .71+random()*.54;
    box(shutter,.18,h,.071,i%2 ? oak : cedar,side*(i+.5)*.19,-h,0);
  }
  for (const y of [-.14,-.62]) box(shutter,.86,.092,.054,iron,side*.35,y,.055);
  // Trusses survive in pairs. The remaining slate hangs in uneven strips.
  const depth = front+.49, slope = Math.atan2(ridge-eave,depth);
  const run = Math.hypot(depth,ridge-eave);
  for (const u of [end,end-side*1.9]) for (const s of [-1,1]) {
    const len = shell || u===end ? run : run*.54;
    const timber = box(g,.2,.22,len,burnt,u,ridge-.11-len*.5*Math.sin(slope),s*len*.5*Math.cos(slope));
    timber.rotation.x = s*slope;
  }
  box(g,2.76,.24,.29,burnt,end-side*.95,ridge-.1,0);
  box(g,.24,1.91,.27,burnt,end,eave-.06,0);
  if (shell) for (let i=0;i<6;i++) for (const s of [-1,1]) {
    const len = run*(1-i*.087*random());
    const sheet = box(g,.48,.115,len,slate,end+side*(.48-i*.467),
      ridge+.05-len*.5*Math.sin(slope),s*len*.5*Math.cos(slope));
    sheet.rotation.x = s*slope;
  }
  if (shell) {
    addRoof(...world(end-side*.69,0),2.8,depth*2,yaw,(_,v) => base+ridge+.11-Math.abs(v)*Math.tan(slope));
  }
  for (let i=0;i<3;i++) {
    const u = -side*(w/2-.54+i*.25);
    box(g,.19,.18,d*.68,burnt,u,ground(u,0)+.07,0,(random()-.5)*.32).rotation.x = .1*i;
  }
  for (let i=0;i<56;i++) {
    const u = (random()-.5)*(w+2.2), v = (random()-.5)*(d+2.3);
    if (Math.abs(u)<1.15 && v> -front+.5) continue;
    const size = .14+random()**2*.52;
    const chip = box(g,size,size*.61,size*.8,i%3 ? rubble : slate,u,ground(u,v)-.04,v,random()*Math.PI);
    chip.rotation.x = random()*.63; chip.rotation.z = random()*.54;
  }
}

export async function buildRoadsideHouses() {
  const pause = menuSlice();
  for (const m of MARKETS) {
    const group = new T.Group();
    for (const [i,dz] of [-26,-20].entries()) {
      const x=m.x-9.5, z=m.z+dz;
      marketStall(group,x,m.y+.02,z,Math.PI/2,x,z,i,true);
    }
    site(bake(group),m.x-9.5,m.z-23,6);
  }
  function buildRow(group: T.Group, lots: RoadsideLot[], name: string) {
    for (const lot of lots) buildLot(group,lot);
    const houses = bake(group);
    houses.name = name;
    const { center, radius } = new T.Box3().setFromObject(houses).getBoundingSphere(new T.Sphere());
    site(houses,center.x,center.z,radius);
  }
  for (const lots of [...hamlets,...marketHomes]) {
    buildRow(new T.Group(),lots,marketHomes.includes(lots) ? 'market-homes' : 'roadside-hamlet');
    const wait = pause(); if (wait) await wait;
  }
  for (const [i,place] of lostVillages.entries()) {
    const group = new T.Group();
    buildRow(group,villageRemains(group,i),place.id);
    const wait = pause(); if (wait) await wait;
  }
}

// Added after the original settlements so their doors, market signs and
// random streams remain stable. All buildings face the through road.
export async function buildNorthernVillages() {
  const pause = menuSlice();
  for (const [i,town] of northernVillages.entries()) {
    const { x,z,yaw,id } = town, y = groundY(x,z);
    const square = new T.Group(), buildings = new T.Group();
    villagePlaza(square,x,y,z);
    const lots = villageRemains(buildings,lostVillages.length+i,town);
    for (const lot of lots) buildLot(buildings,lot,true);
    for (const s of [-1,1]) for (const t of [-1,1]) {
      const [u,v] = toWorld(x,z,yaw,s*9.7,t*5.3);
      marketStall(buildings,u,y+.06,v,yaw-s*Math.PI/2,u,v,(i+2*s+t+7)%7,true);
    }
    square.name = id;
    square.add(bake(buildings));
    site(square,x,z,town.r);
    const wait = pause(); if (wait) await wait;
  }
}
