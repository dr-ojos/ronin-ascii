import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CLS, M, tagMat } from './materials';
import { seeded } from './map';
import { surfaceMaterial } from './surfaces';
import { dressedStone, bronzeTrim } from './dungeon-finishes';
import type { courtyardFinishes } from './courtyard-finishes';

export function finish(color: number, kind: keyof typeof courtyardFinishes | 'ruinStone' | 'flagstone') {
  return tagMat(surfaceMaterial(M(color, { roughness: .89 }), kind), kind === 'flagstone' ? CLS.ground : CLS.building);
}

export const wallStone = () => dressedStone('slate', 0xbab1a8);

// Project the scan before batching. The same metre scale covers the chimney, both
// sides of each wall, and the low foundation, without stretching around corners.
export function stoneUV<TGeo extends T.BufferGeometry>(geo: TGeo, x = 0, y = 0, z = 0) {
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > .7, top = Math.abs(n.getY(i)) > .7;
    const u = side ? z + p.getZ(i) : x + p.getX(i);
    const v = top ? z + p.getZ(i) : y + p.getY(i);
    uv.setXY(i, u / 4.5, v / 4.5);
  }
  return geo;
}

// Backlit panes, folds in lantern paper and a soot-black firebox. Use the same dirt
// mask on diffuse and emitted light so it survives the bright pass of the renderer.
export function firelight(kind: 'forge' | 'shoji' | 'lamp' | 'hearth') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!, random = seeded(8852);
  const lamp = kind === 'lamp', forge = kind === 'forge', hearth = kind === 'hearth';
  const y = hearth ? 414 : 284;
  const glow = c.createRadialGradient(256,y,18,256,y,hearth ? 360 : 348);
  glow.addColorStop(0, lamp || hearth ? '#ffb546' : '#ffe9a0');
  glow.addColorStop(.54, kind === 'shoji' ? '#ec9a40' : '#f97322');
  glow.addColorStop(1, hearth ? '#200a08' : '#77301a');
  c.fillStyle = glow; c.fillRect(0,0,512,512);
  for (let i=0; i<3900; i++) {
    c.fillStyle = i%4 ? '#37130a12' : '#ffd68726';
    c.fillRect(random()*512,random()*512,1+random()*4,random()*27);
  }
  if (lamp) {
    for (let i=0; i<=512; i+=16) {
      c.fillStyle = '#480c0988'; c.fillRect(0,i,512,3);
      c.fillStyle = '#ffe5ac55'; c.fillRect(0,i+3,512,2);
    }
    for (let i=0; i<=512; i+=64) { c.fillStyle = '#3b1716'; c.fillRect(i-2,0,4,512); }
  } else if (hearth) {
    for (let i=0; i<180; i++) {
      c.fillStyle = i%5 ? '#36100b' : '#ff8728';
      const x = random()*512;
      c.beginPath(); c.ellipse(x,464+random()*70-Math.abs(x-256)*.22,5+random()*19,5+random()*12,random(),0,Math.PI*2); c.fill();
    }
  } else {
    c.strokeStyle = '#291815'; c.lineWidth = forge ? 5 : 10;
    c.beginPath();
    if (forge) {
      for (let i=-512; i<1024; i+=64) {
        c.moveTo(i,0); c.lineTo(i+384,512); c.moveTo(i,0); c.lineTo(i-384,512);
      }
    } else {
      for (let i=0; i<=512; i+=128) { c.moveTo(i,0); c.lineTo(i,512); }
      for (let i=0; i<=6; i++) { c.moveTo(0,i*512/6); c.lineTo(512,i*512/6); }
    }
    c.stroke();
    if (!forge) {
      // Bronze double lozenge in the centre of the sliding screen.
      c.save(); c.translate(256,256); c.scale(1,.84); c.rotate(Math.PI/4);
      for (const r of [99,76,30]) {
        c.strokeStyle = '#241313'; c.lineWidth = 15; c.strokeRect(-r,-r,2*r,2*r);
        c.strokeStyle = '#af7841'; c.lineWidth = 3; c.strokeRect(-r,-r,2*r,2*r);
      }
      c.restore();
    }
    c.lineWidth = 22; c.strokeStyle = '#251614'; c.strokeRect(0,0,512,512);
  }
  for (let i=0; i<8500; i++) {
    const x = random()*512, v = random()*512;
    const edge = Math.min(x,v,512-x,512-v);
    c.fillStyle = random()*72>edge ? '#1b0b0b55' : '#2e0f0a22';
    c.fillRect(x,v,1+random()*5,1+random()*4);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  return tagMat(M(0x38302b, { map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: hearth ? 2.4 : 1.29,
    side: kind==='shoji' ? T.DoubleSide : T.FrontSide }), CLS.light);
}

// Batch the iron straps, bronze mouldings and nail heads by material, without
// introducing new camera blockers or touching the merchants' cutaway logic.
function metalwork() {
  const iron = finish(0x353039,'agedMetal'), bronze = finish(0xd19a58,'agedMetal');
  const trim = bronzeTrim();
  const groups = new Map<T.Material,T.BufferGeometry[]>();
  function part(m: T.Material, geo: T.BufferGeometry, x: number, y: number, z: number, turn = 0) {
    if (!groups.has(m)) groups.set(m,[]);
    const piece = geo.index ? geo.toNonIndexed() : geo;
    groups.get(m)!.push(piece.rotateZ(turn).translate(x,y,z));
  }
  function plate(m: T.Material,x: number,y: number,z: number,w: number,h: number,d: number,turn = 0) {
    part(m,new RoundedBoxGeometry(w,h,d,1,.018),x,y,z,turn);
  }
  function collar(x: number,y: number,z: number,r: number,h: number) {
    part(iron,new T.CylinderGeometry(r,r,h,16),x,y,z);
    part(trim,new T.CylinderGeometry(r+.004,r+.004,h*.63,16,1,true),x,y,z);
    for (const sign of [-1,1]) part(bronze,new T.CylinderGeometry(r+.012,r+.012,.026,16),x,y+sign*h*.48,z);
  }
  function apply(parent: T.Group) {
    for (const [material,pieces] of groups) {
      const mesh = new T.Mesh(mergeGeometries(pieces),material);
      mesh.raycast = () => {};
      parent.add(mesh);
    }
  }
  return { part, plate, collar, apply, iron, bronze, trim };
}

export function gateHardware(parent: T.Group) {
  const { iron, bronze, trim, part, plate, collar, apply } = metalwork();
  plate(trim,0,4.49,0,6.64,.235,.574);
  const ruby = tagMat(M(0x9c1610,{ emissive:0xff400b, emissiveIntensity:.82 }),CLS.light);
  for (const s of [-1,1]) {
    const x = s*2.3;
    collar(x,.58,0,.294,.39);
    collar(x,3.13,0,.252,.23);
    collar(x,3.89,0,.254,.27);
    plate(iron,s*3.09,4.47,0,.34,.42,.62);
    plate(bronze,s*2.94,4.46,0,.047,.45,.65);
    plate(iron,s*2.63,3.55,0,.146,.27,.35);
    for (const face of [-1,1]) {
      plate(iron,x,3.55,face*.235,.37,.37,.068,Math.PI/4);
      plate(bronze,x,3.55,face*.276,.22,.22,.045,Math.PI/4);
      part(iron,new T.OctahedronGeometry(.097),x,3.55,face*.3);
      for (const y of [1.01,2.88]) {
        const z = face*(y>2 ? .223 : .244);
        plate(iron,x,y,z,.155,.155,.038,Math.PI/4);
        part(bronze,new T.OctahedronGeometry(.059),x,y,z+face*.026);
      }
      part(bronze,new T.OctahedronGeometry(.075),s*3.09,4.47,face*.312);
    }
    // The central seal reads from both sides of the arch.
    plate(iron,0,3.91,s*.246,.69,.69,.094,Math.PI/4);
    plate(bronze,0,3.91,s*.298,.56,.56,.042,Math.PI/4);
    plate(iron,0,3.91,s*.328,.48,.48,.033,Math.PI/4);
    part(bronze,new T.TorusGeometry(.187,.026,6,24),0,3.91,s*.35);
    part(ruby,new T.OctahedronGeometry(.14).scale(.58,1.66,.64),0,3.91,s*.366);
  }
  apply(parent);
}

export function shrineHardware(parent: T.Group) {
  const { iron, bronze, trim, plate, collar, apply } = metalwork();
  for (const x of [-4,-2,2,4]) {
    collar(x,1.19,2.55,.176,.34);
    collar(x,2.96,2.55,.17,.22);
  }
  for (const s of [-1,1]) {
    plate(iron,s*3,.94,2.56,1.76,.18,.17);
    plate(trim,s*3,1.042,2.56,1.75,.114,.18);
    plate(bronze,s*3,.914,2.56,1.76,.035,.195);
    plate(trim,s*3.06,.842,3.95,3.47,.135,.035);
  }
  apply(parent);
}
