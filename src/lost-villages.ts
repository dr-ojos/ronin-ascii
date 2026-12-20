// The ruined houses face the through road. A broken portico, a well and
// the remains of a watchtower mark where each village square used to be.
import { Group, TorusGeometry, LatheGeometry, Vector2 } from 'three';
import { add, box, post } from './building-parts';
import { finish } from './courtyard-art';
import { lostVillages, pavedDisc, seeded } from './map';
import type { RoadsideLot } from './roadside-layout';
import { ruinPillar } from './ruin-pillar';
import { solidBox, toWorld } from './structures';
import { groundY } from './terrain';
import { village } from './village-art';

const limestone = finish(0xa09a86, 'ruinStone');
const basalt = finish(0x534e50, 'ruinStone');
const moss = finish(0x61603e, 'ruinStone');
const bronze = finish(0xb88b49, 'agedMetal');
const { oak, iron } = village;

export function villageRemains(group: Group, index: number, settlement?: typeof lostVillages[number]) {
  const { id, x, z, yaw } = settlement ?? lostVillages[index];
  const y = groundY(x,z), random = seeded(8072 + index);
  const local = new Group();
  local.position.set(x,y,z); local.rotation.y = yaw;
  group.add(local);
  const world = (u:number,v:number) => toWorld(x,z,yaw,u,v);
  const block = (u:number,v:number,w:number,h:number) => solidBox(...world(u,v),w,w,yaw,true,y+h);
  const rock = () => random() < .19 ? moss : random() < .55 ? limestone : basalt;
  const side = index % 2 ? -1 : 1;
  const lots: RoadsideLot[] = [];
  for (const s of [-1,1]) {
    const rows = settlement ? [-3,-2,-1,1,2,3] : [-2,-1,1,2];
    for (const row of rows) {
      if (!settlement && row === -2 && s === side && index % 2) continue;
      const u = s*((settlement ? 13 : 9)+random()*3);
      const v = (settlement ? row*11 + Math.sign(row)*2.2 : row*10) + (random()-.5)*1.4;
      const [hx,hz] = world(u,v);
      // Three roofs are still open to the sky. The remaining families
      // have rebuilt around the old stone chimneys.
      const ruined = !settlement || (lots.length + index) % 4 === 0;
      lots.push({ x:hx, z:hz, yaw:yaw-s*Math.PI/2+(random()-.5)*.19,
        gap:Math.abs(u), kind:ruined ? (random() < .4 ? 'shell' : 'ruin') : (random() < .35 ? 'hall' : 'cottage') });
    }
  }

  // A row of dressed arch stones. The outer moulding follows the same curve.
  const variant = index % 4;
  const gate = settlement ? 19 : index === 2 ? -15 : 15, height = 3.5 + .32*variant;
  for (const s of [-1,1]) {
    ruinPillar(local,s*3.8,0,gate,height,.65,false,index+2);
    block(s*3.8,gate,1.68,height);
    const h = 1.3+random()*1.8;
    ruinPillar(local,s*5.7,0,gate,h,.43,true,index);
    block(s*5.7,gate,1.08,h);
  }
  if (id === 'salobre' || (settlement && variant === 2)) {
    // The old harbour bell hangs from the last truss of the toll house.
    box(local,10,.48,.61,oak,0,height,gate);
    for (const s of [-1,1]) {
      box(local,5.06,.32,.44,oak,2.05*s,height+1.05,gate).rotation.z=-s*.36;
      box(local,3.2,.31,.39,oak,2.59*s,height-.46,gate).rotation.z=-s*.57;
      for (const dx of [-.33,.33]) box(local,.15,.65,.74,iron,s*3.8+dx,height-.08,gate);
    }
    post(local,.13,2.1,oak,0,height+.15,gate);
    post(local,.09,.68,iron,0,height-.64,gate);
    const bell = new LatheGeometry([[.73,0],[.74,.12],[.63,.18],[.5,.57],[.44,.95],[.34,1.08],[0,1.15]]
      .map(([r,h])=>new Vector2(r,h)),24);
    add(local,bell,bronze,0,height-1.6,gate,1,1,1);
    post(local,.14,.38,iron,0,height-1.78,gate);
  } else if (id === 'bruma' || (settlement && variant === 3)) {
    // Two rows of broken columns continue up the pilgrim road.
    const colonnade = settlement ? [34,29,24,-18,-25,-32] : [9,4,-4,-9,-15];
    for (const s of [-1,1]) for (const v of colonnade) {
      const h=1.3+random()*3.6;
      ruinPillar(local,s*3.8,0,v,h,.46,h<4,index);
      block(s*3.8,v,1.16,h);
    }
  } else for (let i=0;i<23;i++) {
    if ((id === 'umbria' || (settlement && variant === 1)) && i>6 && i<17) continue;
    const angle = Math.PI*(i+.5)/23;
    const key = i===11, c = Math.cos(angle), s = Math.sin(angle);
    const arch = new Group();
    local.add(arch); arch.position.set(3.8*c,height+3.8*s,gate); arch.rotation.z = angle;
    box(arch,key?1.23:.92,.535,1.21,key?limestone:rock(),0,-.267,0);
    box(arch,.16,.61,1.37,limestone,.49,-.305,0);
    box(arch,.13,.46,1.34,basalt,-.46,-.23,0);
    if (key) {
      const ring = new TorusGeometry(.31,.054,6,24);
      for (const sign of [-1,1]) add(arch,ring,bronze,0,0,.64*sign,1,1,1);
    }
  }

  // The well has a dark shaft, a snapped winch and an uneven coping.
  const well = -side*(settlement ? 10.6 : id==='bruma'?8.5:6.8);
  block(well,0,2.37,1.02);
  pavedDisc(...world(well,0),2.7,2.8);
  post(local,1.08,.1,basalt,well,0,0);
  for (let j=0;j<4;j++) for (let i=0;i<14;i++) {
    const a=(i+j*.5)*Math.PI/7;
    if(j===3 && i<3)continue;
    box(local,.49,.27,j===3?.55:.44,rock(),well+1.11*Math.sin(a),j*.26-.06,1.11*Math.cos(a),a);
  }
  for(const s of [-1,1]) {
    box(local,.19,s===side?2.68:1.52,.22,oak,well+1.41*s,0,0);
    box(local,.23,.12,.27,iron,well+1.41*s,1.3,0);
  }
  box(local,3.46,.2,.23,oak,well,1.94,0).rotation.z=.38*side;

  // The tower's entrance has fallen away. Stagger each course of masonry
  // around an open interior and leave narrow slits in the surviving wall.
  const tower=side*(settlement || index===1 ? 15 : 11), courses=[14,21,9,17][variant];
  for(let i=0;i<18;i++) {
    const a=i*Math.PI/9, h=Math.round(courses*(.66+.34*Math.sin(a+index))+random()*2);
    const u=tower+2.65*Math.sin(a), v=2.65*Math.cos(a);
    if (i===0 || i===1 || i===17) continue;
    block(u,v,.98,h*.47);
    for(let j=0;j<h;j++) {
      if (i%4===2 && (j===5 || j===6)) continue;
      const b=a+(j%2)*.11, rim=j===2||j===9;
      const m=box(local,.93,.47,rim?1.16:.88,rim?limestone:rock(),
        tower+2.65*Math.sin(b),j*.47-.08,2.65*Math.cos(b),b);
      if(j===h-1)m.rotation.x=(random()-.5)*.35;
    }
  }
  for (let i=0;i<60;i++) {
    const a=random()*Math.PI*2, r=3.1+random()*2.1;
    const chip=box(local,.26+random()*.59,.25+random()*.3,.49,rock(),
      tower+Math.sin(a)*r,-.14,Math.cos(a)*r,a);
    chip.rotation.z=random()*.7;
  }
  return lots;
}
