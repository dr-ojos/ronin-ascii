// Shared village finishes. Build in house space, then batch each settlement by material.
import * as THREE from 'three';
import { G, add, box, post, type Obj } from './building-parts';
import { finish, firelight, stoneUV, wallStone } from './courtyard-art';
import { bronzeTrim } from './dungeon-finishes';
import { CLS, M, tagMat } from './materials';
import { pavedDisc, pavedRect, seeded } from './map';
import { surfaceMaterial } from './surfaces';

const cobbles = tagMat(surfaceMaterial(M(0x867967,{roughness:.92}),'villagePaving'), CLS.ground);

// Distances to the sides and ends survive the settlement's geometry merge.
export function laneBed(w: number, d: number) {
  const geo = new THREE.PlaneGeometry(w,d,2,2);
  const {position,uv} = geo.attributes;
  for (let i=0;i<position.count;i++) {
    uv.setXY(i,w/2-Math.abs(position.getX(i)),d/2-Math.abs(position.getY(i)));
  }
  return geo;
}

// The first UV component carries metres to the ragged outer course, even
// after the town is baked. Keep the centre flat and the well accessible.
export function villagePlaza(parent: Obj, x: number, y: number, z: number, square = false) {
  const segments = 192, geo = new THREE.CircleGeometry(1,segments);
  const {position,uv} = geo.attributes;
  const rand = seeded(Math.abs(x*13+z*7)), phase = rand()*Math.PI*2;
  uv.setX(0,square ? 16 : 15);
  for (let i=0;i<segments;i++) {
    const a = i*Math.PI*2/segments, u = Math.cos(a), v = Math.sin(a);
    const radius = square ? 16/Math.max(Math.abs(u),Math.abs(v)) : 15;
    const r = radius + .9 + .81*Math.sin(5*a+phase) + .46*Math.sin(11*a-phase) + .65*rand();
    position.setXY(i+1,u*r,v*r);
    uv.setX(i+1,0);
  }
  position.setXY(segments+1,position.getX(1),position.getY(1));
  uv.setX(segments+1,0);
  const mesh = new THREE.Mesh(geo,cobbles);
  mesh.rotation.x = -Math.PI/2;
  mesh.position.set(x-parent.position.x,y+.065-parent.position.y,z-parent.position.z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (square) pavedRect([x,z,31,31,0]);
  else pavedDisc(x,z,14.7,14.8);
}

// A pair of pointed lights and a small roundel over the diamond leading.
function casement() {
  const mat = firelight('forge');
  const canvas = mat.map!.image as HTMLCanvasElement;
  const c = canvas.getContext('2d')!;
  const arch = new Path2D();
  for (const x of [132,380]) {
    arch.moveTo(x-114,512); arch.lineTo(x-114,235);
    arch.quadraticCurveTo(x-114,144,x,66);
    arch.quadraticCurveTo(x+114,144,x+114,235);
    arch.lineTo(x+114,512);
  }
  arch.moveTo(307,78); arch.arc(256,78,51,0,2*Math.PI);
  const surround = new Path2D(arch);
  surround.rect(0,0,512,512);
  c.fillStyle = '#1a1211'; c.fill(surround,'evenodd');
  for (const [width,color] of [[17,'#281c19'],[5,'#97724c']] as const) {
    c.lineWidth = width; c.strokeStyle = color; c.stroke(arch);
    c.strokeRect(6,6,500,500);
  }
  c.fillStyle = '#2c201e'; c.fillRect(0,292,512,14);
  mat.emissiveIntensity = 1.08;
  return mat;
}
const glass = casement();
const cold = tagMat(M(0x697b94,{ map: glass.map, emissiveMap: glass.map, emissive: 0x395275,
  emissiveIntensity: .58, roughness: .35 }),CLS.building);
const stone = wallStone(), iron = finish(0x434049,'agedMetal'), copper = finish(0xc18d54,'agedMetal');
const lime = finish(0xc5ad8a,'limewash'), ash = finish(0x968e82,'limewash');
const slate = finish(0x424855,'villageSlate'), straw = finish(0x725232,'rushes');
const weathered = finish(0x534432,'rushes'), cedar = finish(0x895336,'villageBoards');
const trim = bronzeTrim();
const oak = finish(0x583625,'oldOak'), beam = finish(0x533322,'crossbeam');
const splitReeds = finish(0x856740,'rushes'), chippedTiles = finish(0x474c54,'villageSlate');
export const village = { glass, oak, beam, cedar, stone, slate, iron, ash };

function masonry(g: Obj, w: number, h: number, d: number, y: number) {
  const geo = stoneUV(new THREE.BoxGeometry(w,h,d),0,y+h/2,0);
  add(g,geo,stone,0,y+h/2,0,1,1,1);
}

function bar(g: Obj, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, width: number, mat = beam) {
  const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const mid = dir.clone().multiplyScalar(.5).add(new THREE.Vector3(...a));
  const m = add(g,G.box,mat,mid.x,mid.y,mid.z,dir.length(),width,width);
  // Keep square timbers level across their width on both roof slopes.
  m.rotation.set(0,-Math.atan2(dir.z,dir.x),Math.atan2(dir.y,Math.hypot(dir.x,dir.z)),'YZX');
}

function panes(g: Obj, x: number, y: number, z: number, w: number, h: number, count: number, lit: boolean) {
  for (let i=0; i<count; i++) {
    add(g,G.plane,lit ? glass : cold,x+w*((i+.5)/count-.5),y,z+.035,w/count,h,1);
  }
  for (let i=0; i<=count; i++) box(g,.095,h,.14,oak,x+w*(i/count-.5),y-h/2,z+.07);
  for (const s of [-1,1]) box(g,w+.3,.135,.29,beam,x,y+s*h/2-.067,z+.1);
}

function entrance(g: Obj, x: number, y: number, z: number, h: number) {
  box(g,1.19,h,.08,cedar,x,y,z+.05);
  for (const s of [-1,1]) {
    box(g,.18,h+.12,.24,oak,x+s*.66,y,z+.09);
    box(g,.205,.24,.27,iron,x+s*.66,y,z+.095);
    const at = y+h*.5+s*h*.32;
    box(g,1.17,.12,.06,iron,x,at,z+.105);
    for (const dx of [-.47,.47]) box(g,.06,.06,.04,copper,x+dx,at+.03,z+.15);
  }
  box(g,1.7,.16,.28,beam,x,y+h,z+.1);
  box(g,1.61,.095,.03,trim,x,y+h+.03,z+.25);
  box(g,.14,.22,.05,iron,x+.38,y+h*.43,z+.105);
  box(g,.082,.084,.11,copper,x+.38,y+h*.48,z+.15);
}

function framing(g: Obj, w: number, d: number, base: number, top: number) {
  for (const s of [-1,1]) {
    for (const t of [-1,1]) {
      const x = s*w/2, z = t*d/2;
      box(g,.22,top-base,.22,oak,x,base,z);
      bar(g,[x,top-1,z],[x-s*.91,top-.1,z],.145);
      bar(g,[x,top-1,z],[x,top-.1,z-t*.91],.145);
    }
    box(g,w+.34,.19,.23,beam,0,top-.19,s*d/2);
    box(g,.23,.19,d+.34,beam,s*w/2,top-.19,0);
    box(g,.16,top-base,.2,oak,s*w/2,base,0);
  }
}

// Short, overlapping ends hang below the roofline. Each side has its own
// missing tufts or broken slates. Only the silhouette changes, never footing.
function eaves(g: Obj, w: number, d: number, y: number, tiled: boolean) {
  const rand = seeded(Math.round(w*1031+d*727)), runs = tiled ? 2 : 4;
  const vertices: number[] = [];
  for (let side=0;side<runs;side++) {
    const cross = side>=2, sign = side%2 ? -1 : 1;
    const span = cross ? d : w, edge = (cross ? w : d)/2;
    const n = Math.ceil(span/(tiled ? .48 : .29));
    const point = (u:number,v:number,h:number) => cross ? [sign*v,y+h,-sign*u] : [sign*u,y+h,sign*v];
    for (let j=0;j<n;j++) {
      if (rand() < (tiled ? .12 : .055)) continue;
      const left = (j/n-.5)*span, right = left+span/n-.012;
      const over = tiled ? .07+rand()*.15 : .1+rand()*.24;
      const drop = tiled ? .06+rand()*.09 : .12+rand()*.24;
      const a = point(left,edge-.2,.16), b = point(right,edge-.2,.16);
      const c = point(right-.02,edge+over,-drop);
      const f = point(left+.018,edge+over*(.45+.6*rand()),-drop*(.52+.74*rand()));
      vertices.push(...a,...f,...c,...a,...c,...b);
      const lower = point(left+.03,edge-.035,-drop-.07);
      vertices.push(...f,...lower,...c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo,tiled ? chippedTiles : splitReeds));
}

// Hipped roof with a raised ridge and a slight outward sweep at the eaves.
const thatchedHip = (() => {
  const rings = [
    [[-0.50, 0, -0.50], [-0.50, 0, 0.50], [0.50, 0, 0.50], [0.50, 0, -0.50]],
    [[-0.40, 0.28, -0.35], [-0.40, 0.28, 0.35], [0.40, 0.28, 0.35], [0.40, 0.28, -0.35]],
    [[-0.23, 1, 0], [-0.23, 1, 0], [0.23, 1, 0], [0.23, 1, 0]],
  ];
  const vertices: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [a, b] = [rings[0][i], rings[0][j]];
    const [c, d] = [rings[1][i], rings[1][j]];
    const [e, f] = [rings[2][i], rings[2][j]];
    vertices.push(...a, ...b, ...d, ...a, ...d, ...c, ...c, ...d, ...f);
    if (e[0] !== f[0]) vertices.push(...c, ...f, ...e);
  }
  vertices.push(...rings[0][0], ...rings[0][2], ...rings[0][1], ...rings[0][0], ...rings[0][3], ...rings[0][2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
})();
// Bind the hips to the same rings as the walkable surface. The smaller cottages
// come to a point and carry an iron cap instead of a horizontal ridge beam.
function reedRoof(g: Obj, w: number, d: number, kiri: boolean) {
  const y = kiri ? 2.75 : 2.55, h = kiri ? 3.1 : 3, top = y+h;
  add(g,kiri ? thatchedHip : G.pyr,d > 8.05 ? weathered : straw,0,y,0,w,h,d);
  eaves(g,w,d,y,false);
  for (const s of [-1,1]) {
    box(g,w,.21,.21,beam,0,y-.165,s*(d/2-.1));
    box(g,.21,.21,d,beam,s*(w/2-.1),y-.165,0);
    box(g,w-.26,.082,.025,trim,0,y-.112,s*(d/2+.011));
    for (const t of [-1,1]) {
      const foot: THREE.Vector3Tuple = [s*w*.5,y,t*d*.5];
      if (kiri) {
        const joint: THREE.Vector3Tuple = [s*w*.4,y+h*.28,t*d*.35];
        bar(g,foot,joint,.16);
        bar(g,joint,[s*w*.23,top,0],.16);
      } else bar(g,foot,[0,top,0],.16);
      box(g,.25,.28,.25,iron,s*(w/2-.075),y-.185,t*(d/2-.075));
    }
  }
  if (kiri) {
    box(g,w*.51,.31,.42,beam,0,top-.15,0);
    for (const u of [-.235,-.12,0,.12,.235]) box(g,.13,.36,.46,iron,w*u,top-.18,0);
    for (const s of [-1,1]) box(g,w*.46,.112,.03,trim,0,top-.05,s*.217);
  } else {
    post(g,.38,.22,iron,0,top-.24,0);
    post(g,.31,.085,copper,0,top-.038,0);
    add(g,G.pyr,iron,0,top+.04,0,.46,.43,.46);
  }
}

export function ruralHouse(g: Obj, w: number, d: number, lit: boolean, kiri: boolean) {
  const apron = kiri ? .8 : .6, floor = kiri ? .62 : .21, eave = kiri ? 2.75 : 2.55;
  masonry(g,w+apron,floor+.16,d+apron,-.18);
  masonry(g,w+.055,.42,d+.055,floor-.04);
  box(g,w,eave-floor-.30,d,w>6.8 ? lime : ash,0,floor+.3,0);
  framing(g,w,d,floor,eave);
  if (kiri) {
    box(g,w+.6,.12,1.2,cedar,0,.5,d/2+.7);
    box(g,w+.62,.17,.18,beam,0,.33,d/2+1.19);
    for (const s of [-1,1]) {
      box(g,.19,.55,.19,oak,s*1.04,-.08,d/2+1.14);
      box(g,.2,.11,.21,iron,s*1.04,.27,d/2+1.14);
    }
  }
  // The cottages' original windows face the fields. Put the door on the lane.
  const front = new THREE.Group(); front.rotation.y = kiri ? 0 : Math.PI; g.add(front);
  entrance(front,0,floor,d/2,eave-floor-.21);
  for (const s of [-1,1]) {
    panes(front,s*(w/4+.34),floor+1.06,d/2,w*.28,1.15,2,lit);
  }
  const rear = new THREE.Group(); rear.rotation.y = kiri ? Math.PI : 0; g.add(rear);
  panes(rear,0,floor+1.05,d/2,w*.47,1.21,3,lit);
  reedRoof(g,w+apron+1.6,d+apron+1.6,kiri);
}

export function townhouse(g: Obj, w: number, d: number, door: number, lit: boolean, pale: boolean, prism: THREE.BufferGeometry) {
  const front = d/2, upper = front-1.4, side = door < 0 ? 1 : -1;
  masonry(g,w+.3,.42,d+.3,-.15);
  masonry(g,w,2.98,d,.22);
  framing(g,w,d,.24,3.2);
  entrance(g,door,.23,front,2.35);
  const space = w/2+Math.abs(door)-1.58;
  panes(g,door+side*(1+space/2),1.56,front,space,1.6,Math.max(2,Math.round(space/1.15)),lit);
  const ledge = box(g,w+.6,.16,1.5,slate,0,3.13,front+.55); ledge.rotation.x = .32;
  box(g,w+.63,.16,.16,beam,0,2.87,front+1.26);
  box(g,w+.52,.093,.035,trim,0,2.91,front+1.35);
  const storey = new THREE.Group(); storey.position.z = -.7; g.add(storey);
  box(storey,w-.2,2.3,d-1.4,pale ? lime : w < 7.65 ? cedar : ash,0,3.2,0);
  framing(storey,w-.2,d-1.4,3.2,5.45);
  for (const s of [-1,1]) {
    const face = new THREE.Group(); face.rotation.y = s>0 ? 0 : Math.PI; g.add(face);
    const z = s>0 ? upper : front;
    panes(face,0,4.38,z,w*.51,1.18,4,lit && (s>0 || pale));
    if (s<0) panes(face,0,1.64,z,w*.36,1.19,3,false);
    for (const t of [-1,1]) {
      box(face,.16,2.17,.14,oak,t*w*.304,3.2,z+.038);
      bar(face,[t*w*.304,3.3,z+.02],[t*(w/2-.1),4.51,z+.02],.14);
    }
  }
  const span = w+1.1, depth = d+.4;
  add(storey,prism,slate,0,5.45,0,depth,1.9,span,Math.PI/2);
  eaves(storey,span,depth,5.45,true);
  box(storey,span,.24,.38,iron,0,7.22,0);
  for (const s of [-1,1]) {
    box(storey,span,.2,.17,beam,0,5.32,s*(depth/2-.07));
    box(storey,span-.15,.11,.03,trim,0,5.36,s*(depth/2+.027));
    for (const t of [-1,1]) {
      const x = t*(span/2-.1);
      bar(storey,[x,5.45,s*depth/2],[x,7.35,0],.19,iron);
    }
  }
  for (let i=-2; i<=2; i++) box(storey,.106,.28,.42,copper,span*i*.23,7.20,0);
}
