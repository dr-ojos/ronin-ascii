// Sculpted in the grip's local frame. The same meshes serve the avatar, ground drops and inventory art.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LEGENDS, type Legend, type LegendaryWeapon } from './legendary';
import { CLS, tagTree } from './materials';
import { calamityModel } from './calamity-art';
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
  const id = w.legend, base = LEGEND_PROFILE[id].base * 1000, span = w.len * 720;
  if (w.bossDrop) return calamityModel(w, base, span);
  const root = new THREE.Group();
  root.name = w.id;
  const metal = (color: number, glow = color, intensity = .22) => new THREE.MeshStandardMaterial({
    color, emissive: glow, emissiveIntensity: intensity, metalness: .56, roughness: .29, flatShading: true
  });
  const dark = metal(0x141326), body = metal(w.steel), silver = metal(0xe1efff, 0xadcfff, .44);
  const gold = metal(0xffbc55, 0xff9127, .48), red = metal(0xc31e39, 0xf01a30, .42);
  const light = metal(w.glow, w.glow, 1.36), fire = metal(w.fx.hot, w.fx.hot, 1.85);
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
  const rear = id === 'lotus' ? -158 : -238, end = base - 8, r = 21;
  rod(dark, rear, end, r);
  rod(gold, rear - 8, rear + 20, r + 5, r + 2);
  rod(gold, end - 38, end + 14, r + 2, r + 11);
  rod(light, end - 26, end - 17, r + 7);
  for (let a = rear + 29; a < end - 47; a += 39) {
    for (const s of [-1,1]) add(gold, new THREE.TorusGeometry(r, 2.5, 4, 10).rotateY(.51*s).translate(0,0,a));
  }
  ring(gold,(rear - 32 - base)*1000/span,0,r+7,5);
  jewel(light,(rear - 32 - base)*1000/span,0,r*.7);

  switch (id) {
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
  const [u, radius, count, offset] = id === 'lotus' ? [43,46,8,62] : [30,54,3,79];
  const seal = new THREE.Group();
  seal.name = 'seal';
  seal.position.z = z(u)*.001;
  const rays: THREE.BufferGeometry[] = [];
  for (let i=0; i<count; i++) for (const s of [-1,1]) {
    const a = 2*Math.PI*i/count;
    rays.push(new THREE.OctahedronGeometry(1).scale(5,radius*.13,radius*.4)
      .translate(offset*s,0,radius*.6).rotateX(a));
  }
  const inlay = id === 'lotus' ? dark : fire;
  const enamel = inlay.clone();
  enamel.vertexColors = false;
  seal.add(new THREE.Mesh(mergeGeometries(rays).scale(.001,.001,.001), enamel));
  root.add(seal);
  return tagTree(root, CLS.actor);
}
