// Sculpted in the grip's local frame. The same meshes serve the avatar, ground drops and inventory art.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LEGENDS, type Legend, type LegendaryWeapon } from './legendary';
import { CLS, tagTree } from './materials';
import type { BladeProfile } from './samurai';

// The FX system samples this envelope for the arc, travelling glints and trail tips.
function profile(base: number, width: number, curve = 0, taper = 0, belly = 0): BladeProfile {
  return { base, length: 0.72, width, curve, taper, belly };
}
export const LEGEND_PROFILE: Record<Legend, BladeProfile> = {
  eclipse: profile(.19, .127, .156, .038, .028), storm: profile(.91, .126, 0, .1, .05),
  forge: profile(.2, .206, 0, -.052), winter: profile(.3, .045),
  serpent: profile(.113, .07, .112, .028, .08), war: profile(.19, .178, 0, .06),
  void: profile(.162, .1, 0, .017), lotus: profile(.145, .066, 0, .06),
  crane: profile(.19, .095, .136, .055, .027)
};

const cache = new Map<Legend, THREE.Group>();
export function legendModel(id: Legend) {
  if (!cache.has(id)) cache.set(id, sculpt(LEGENDS.find(w => w.legend === id)!));
  return cache.get(id)!.clone();
}

type Point = [number, number];
function sculpt(w: LegendaryWeapon) {
  const root = new THREE.Group();
  root.name = w.id;
  const id = w.legend, base = LEGEND_PROFILE[id].base * 1000, span = w.len * 720;
  const metal = (color: number, glow = color, intensity = .22) => new THREE.MeshStandardMaterial({
    color, emissive: glow, emissiveIntensity: intensity, metalness: .56, roughness: .29, flatShading: true
  });
  const dark = metal(0x141326), body = metal(w.steel), silver = metal(0xe1efff, 0xadcfff, .44);
  const gold = metal(0xffbc55, 0xff9127, .48), red = metal(0xc31e39, 0xf01a30, .42);
  const light = metal(w.glow, w.glow, 1.36), fire = metal(w.fx.hot, w.fx.hot, 1.85);
  const trim = ['winter','void','storm'].includes(id) ? silver : gold;
  const batches = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  function add(mat: THREE.MeshStandardMaterial, geo: THREE.BufferGeometry) {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat)!.push(geo.index ? geo.toNonIndexed() : geo);
  }
  // Coordinates along the blade run from 0 to 1000, transverse dimensions are in millimetres.
  // Increasing depth lays bilateral marquetry over both faces of the steel.
  const z = (u: number) => base + u * span / 1000;
  function plate(mat: THREE.MeshStandardMaterial, depth: number, pts: Point[], bevel = 1.3) {
    const sh = new THREE.Shape(pts.map(([u,y]) => new THREE.Vector2(z(u), y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
    add(mat, g.rotateY(-Math.PI / 2).translate(depth / 2, 0, 0));
  }
  function rod(mat: THREE.MeshStandardMaterial, a: number, b: number, r: number, tip = r) {
    add(mat, new THREE.CylinderGeometry(tip, r, b - a, 12).rotateX(Math.PI / 2).translate(0, 0, (a + b) / 2));
  }
  function ring(mat: THREE.MeshStandardMaterial, u: number, y: number, r: number, tube: number, x = 0) {
    add(mat, new THREE.TorusGeometry(r, tube, 6, 40).rotateY(Math.PI / 2).translate(x,y,z(u)));
  }
  function jewel(mat: THREE.MeshStandardMaterial, u: number, y: number, r: number, length = r, thick = r) {
    add(mat, new THREE.OctahedronGeometry(1).scale(thick,r,length).translate(0,y,z(u)));
  }
  function mirror(mat: THREE.MeshStandardMaterial, depth: number, pts: Point[]) {
    plate(mat, depth, pts);
    plate(mat, depth, pts.map(([u,y]) => [u,-y]));
  }
  const dual = w.form === 'dual', pole = w.form === 'staff' || w.form === 'spear';
  const rear = pole ? -940 : dual ? -95 : w.form === 'rapier' ? -158 : -238;
  const end = pole ? (id === 'winter' ? z(540) : base) : base - 8, r = dual ? 16 : 21;
  rod(pole ? body : dark, rear, end, r);
  if (pole) {
    for (const side of [-1,1]) {
      add(trim, new THREE.CylinderGeometry(3,3,end-rear,6).rotateX(Math.PI/2)
        .translate(0,side*r,(end+rear)/2));
    }
    rod(dark,-145,458,r+1);
  }
  rod(trim, rear - 8, rear + 20, r + 5, r + 2);
  rod(trim, end - 38, end + 14, r + 2, r + 11);
  rod(light, end - 26, end - 17, r + 7);
  for (let a = rear + 29; a < end - 47; a += pole ? 108 : dual ? 28 : 39) {
    for (const s of [-1,1]) add(trim, new THREE.TorusGeometry(r, 2.5, 4, 10).rotateY(.51*s).translate(0,0,a));
  }
  if (pole) {
    rod(trim, rear - 112, rear - 7, 1, 29);
    for (const a of [-740,-694,556,602]) rod(light, a, a + 14, r+4);
    for (const a of [-801,-644,501,666]) rod(body, a, a+31, r+8, r+3);
    for (const a of [-773,-673,536,629]) rod(trim, a, a + 11, r+5);
  } else {
    ring(trim,(rear - 32 - base)*1000/span,0,r+7,5);
    jewel(light,(rear - 32 - base)*1000/span,0,r*.7);
  }

  switch (id) {
    case 'eclipse': {
      // A flensing crescent with a black sun at the heel and three reversed dorsal horns.
      plate(body,24,[[0,-60],[250,-58],[532,-39],[776,7],[923,69],[1000,156],[869,133],[640,94],[391,60],[0,64]],3);
      plate(light,28,[[0,-60],[250,-58],[532,-39],[776,7],[923,69],[1000,156],[895,76],[760,26],[513,-20],[200,-48],[0,-45]]);
      plate(red,30,[[90,30],[410,4],[680,44],[898,109],[645,59],[420,25]]);
      for (const [u,y] of [[60,48],[235,55],[400,57]]) {
        plate(dark,32,[[u-52,y-27],[u+35,y+89],[u+20,y+39],[u+145,y-17]]);
        plate(gold,36,[[u-44,y-26],[u+35,y+89],[u+7,y+27]]);
      }
      mirror(gold,38,[[-44,41],[53,117],[160,161],[66,90],[57,40]]);
      jewel(dark,36,0,102,105,65);
      for (const s of [-1,1]) {
        ring(light,36,0,68,10,s*40);
        ring(gold,36,0,84,4,s*38);
      }
      break;
    }
    case 'storm': {
      // Forked thunderhead, deep cut-through channels and lightning-shaped side tines.
      mirror(body,26,[[-32,0],[119,96],[295,76],[246,125],[728,63],[1000,0],[574,27],[384,50],[424,15],[189,31]]);
      mirror(light,30,[[39,12],[222,49],[409,25],[369,60],[1000,0],[390,82],[318,88],[351,53],[173,70]]);
      mirror(silver,24,[[0,18],[90,116],[248,175],[203,134],[596,160],[350,110],[404,146],[218,112],[106,65]]);
      mirror(gold,28,[[22,20],[84,103],[226,157],[114,91]]);
      plate(fire,34,[[15,0],[345,16],[267,-10],[870,0],[209,-28],[283,0]]);
      jewel(light,65,0,56,93,49);
      break;
    }
    case 'forge': {
      // An open furnace. Ribs of black iron interrupt the incandescent core.
      plate(dark,38,[[-22,-82],[745,-140],[887,-126],[1000,0],[917,118],[729,98],[654,137],[141,111],[0,69]],4);
      plate(light,44,[[0,-84],[747,-141],[890,-127],[1000,0],[859,-84],[699,-103],[78,-55]]);
      plate(body,48,[[0,-32],[853,-87],[971,0],[868,82],[136,79]]);
      plate(red,52,[[29,-15],[769,-58],[900,0],[773,53],[32,28]]);
      plate(light,56,[[34,-8],[772,-38],[877,0],[772,32],[59,12]]);
      plate(fire,60,[[142,0],[775,-12],[820,0],[775,11]]);
      for (let u = 178; u < 670; u += 142) {
        plate(dark,64,[[u,-79],[u+62,-82],[u+118,136],[u+34,112]],3);
        plate(gold,68,[[u+12,-61],[u+26,-55],[u+61,99],[u+48,88]]);
      }
      mirror(gold,58,[[-45,12],[-79,127],[8,161],[96,76],[2,93]]);
      jewel(dark,37,0,114,120,72);
      jewel(light,37,0,76,76,89);
      break;
    }
    case 'winter': {
      // A suspended snowflake between outward crystal crescents.
      mirror(body,24,[[474,12],[626,112],[752,148],[928,76],[736,197],[568,142]]);
      mirror(silver,28,[[474,12],[568,142],[736,197],[928,76],[740,173],[603,126]]);
      mirror(light,34,[[510,4],[669,206],[646,136],[815,236],[672,109],[606,92]]);
      mirror(silver,22,[[828,87],[928,76],[1000,0],[917,44]]);
      ring(silver,746,0,136,7);
      ring(light,746,0,115,4);
      jewel(body,746,0,73,84,41);
      jewel(fire,746,0,56,69,60);
      jewel(light,935,0,34,55,28);
      break;
    }
    case 'serpent': {
      plate(body,21,[[0,-35],[356,-70],[623,-64],[832,-9],[1000,112],[768,50],[569,41],[317,28],[0,39]],3);
      plate(light,25,[[0,-35],[356,-70],[623,-64],[832,-9],[1000,112],[800,10],[547,-42],[275,-42]]);
      plate(gold,29,[[51,3],[330,-26],[663,0],[886,64],[652,17],[350,-5]]);
      for (let i=0; i<4; i++) {
        const u=124+i*149, y=24+i*4;
        plate(dark,31,[[u-60,y-18],[u+98,y+71],[u+63,y+9],[u+129,y-26]]);
        plate(light,35,[[u+5,y+7],[u+98,y+71],[u+61,y+17]]);
      }
      plate(gold,36,[[-40,-23],[100,-102],[61,-39],[252,0],[50,78],[-32,108],[5,41]]);
      jewel(dark,57,0,57,86,40);
      jewel(fire,57,0,29,53,49);
      break;
    }
    case 'war': {
      // A red lacquer fuller flanked by golden temple roofs and a split spear point.
      mirror(gold,27,[[-24,0],[132,107],[212,76],[588,61],[736,109],[1000,0],[707,32],[247,28]]);
      mirror(silver,31,[[218,78],[588,61],[736,109],[1000,0],[730,80],[586,46]]);
      plate(red,35,[[-22,0],[128,-67],[715,-25],[934,0],[715,25],[128,67]]);
      plate(fire,39,[[173,0],[271,-10],[928,0],[271,10]]);
      for (let i=0; i<3; i++) {
        const u = i*86, h = 231-i*46;
        mirror(gold,42,[[u-73,28],[u-81,h-45],[u-5,h],[u-37,h-64],[u+92,28]]);
        mirror(red,46,[[u-57,59],[u-68,h-61],[u+31,42]]);
      }
      jewel(dark,48,0,112,103,68);
      jewel(light,48,0,84,78,76);
      for (const s of [-1,1]) ring(gold,48,0,80,8,s*40);
      break;
    }
    case 'void': {
      // Broken plates float around a continuous thread of plasma. Gaps are real negative space.
      plate(light,11,[[-40,0],[23,15],[1000,0],[23,-15]]);
      for (let i=0; i<4; i++) {
        const u = i*188, end = u+168;
        plate(dark,28,[[u,-53],[end,-53],[end+44,52],[u+43,52]],2);
        plate(light,32,[[u,-54],[end,-54],[end,-43],[u+18,-41]]);
        plate(body,34,[[u+23,-28],[end-13,-34],[end+27,37],[u+52,33]]);
        plate(light,36,[[u+42,10],[u+79,10],[u+92,-4],[end-9,-4],[u+86,-12],[u+74,3]]);
      }
      plate(dark,28,[[752,-53],[891,-53],[1000,0],[795,52]]);
      plate(light,32,[[752,-53],[891,-53],[1000,0],[880,-36],[767,-41]]);
      plate(light,32,[[782,-2],[935,0],[812,12]]);
      mirror(dark,40,[[-48,7],[21,146],[171,91],[82,88],[132,10]]);
      mirror(light,44,[[-39,25],[21,146],[171,91],[30,124]]);
      jewel(light,29,0,68,82,44);
      jewel(dark,29,0,50,61,58);
      break;
    }
    case 'lotus': {
      mirror(silver,17,[[0,0],[250,37],[1000,0]]);
      plate(body,22,[[0,0],[233,-26],[966,0],[233,26]]);
      plate(light,26,[[0,0],[258,-10],[988,0],[258,10]]);
      for (let i=0; i<4; i++) {
        const u = 33+i*97, h = 186-i*43;
        mirror(gold,26+i*6,[[-49,0],[u-53,h*.7],[u,h],[u+6,h*.55],[u+91,h*.42],[u+64,0]]);
        mirror(i%2 ? body : light,30+i*6,[[-34,0],[u-42,h*.66],[u,h-15],[u-4,h*.41],[u+47,h*.34],[u+14,0]]);
      }
      ring(gold,-33,0,81,5);
      jewel(body,43,0,62,126,45);
      jewel(fire,43,0,34,86,59);
      break;
    }
    case 'crane': {
      plate(silver,22,[[0,-41],[322,-43],[616,-14],[833,40],[1000,136],[773,98],[406,63],[0,47]]);
      plate(gold,26,[[0,-41],[322,-43],[616,-14],[833,40],[1000,136],[816,57],[623,3],[301,-28]]);
      plate(dark,30,[[62,17],[349,-3],[655,33],[919,106],[654,47],[347,18]]);
      plate(red,34,[[92,17],[338,4],[617,34],[351,12]]);
      for (let i=0; i<5; i++) {
        const u = -68+i*63, h = 230-i*39;
        mirror(gold,32+i*4,[[0,4],[u,h],[u+65,h-50],[u+99,27]]);
        mirror(silver,35+i*4,[[4,5],[u+4,h-13],[u+48,h-57],[u+82,26]]);
      }
      jewel(dark,30,0,92,99,61);
      jewel(red,30,0,69,72,77);
      for (const s of [-1,1]) ring(gold,30,0,71,6,s*44);
      break;
    }
  }

  // Batch by finish so filigree, ribs, bindings and bevels cost one draw per metal.
  for (const [mat, parts] of batches) {
    const geometry = mergeGeometries(parts);
    geometry.scale(.001,.001,.001);
    // Faceted polish across the blade and along the shaft. The emissive inlays keep
    // their colour even when the weapon turns away from the sun.
    const pos = geometry.getAttribute('position');
    const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3),3);
    for (let i=0; i<pos.count; i++) {
      const y = pos.getY(i), t = pos.getZ(i) - y * .65;
      const glint = Math.pow(.5 + .5 * Math.cos(t * 23), 5);
      const brightness = .45 + .34 * Math.cos(t * 9) + .94 * glint;
      colors.setXYZ(i, brightness, brightness, brightness * (y > 0 ? 1.13 : .92));
    }
    geometry.setAttribute('color', colors);
    mat.vertexColors = true;
    const m = new THREE.Mesh(geometry, mat);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  // The seal turns independently of the hilt. One die cut into both faces.
  const [u, radius, count, offset] = {
    eclipse:[36,57,9,67], storm:[65,48,4,51], forge:[37,65,8,91],
    winter:[746,121,6,62], serpent:[57,31,4,50], war:[48,64,4,78],
    void:[29,47,4,59], lotus:[43,46,8,62], crane:[30,54,3,79]
  }[id];
  const seal = new THREE.Group();
  seal.name = 'seal';
  seal.position.z = z(u)*.001;
  const rays: THREE.BufferGeometry[] = [];
  for (let i=0; i<count; i++) for (const s of [-1,1]) {
    const a = 2*Math.PI*i/count;
    rays.push(new THREE.OctahedronGeometry(1).scale(5,radius*.13,radius*.4)
      .translate(offset*s,0,radius*.6).rotateX(a));
    if (id === 'winter') for (const j of [-1,1]) rays.push(new THREE.OctahedronGeometry(1)
      .scale(4,7,29).rotateX(j*.85).translate(offset*s,-j*17,78).rotateX(a));
  }
  const inlay = id === 'forge' || id === 'war' || id === 'lotus' ? dark : id === 'void' ? light : fire;
  const enamel = inlay.clone();
  enamel.vertexColors = false;
  seal.add(new THREE.Mesh(mergeGeometries(rays).scale(.001,.001,.001), enamel));
  root.add(seal);
  return tagTree(root, CLS.actor);
}
