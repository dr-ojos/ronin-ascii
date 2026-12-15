// Bespoke 3D Japanese manga broadsword models (non-katana, non-sabre wide blades):
//   · buster: colossal straight iron slab greatsword with twin gold-lined circular cutouts & a riveted crossguard
//   · executioner: ultra-wide asymmetric manga cleaver with a gold-lined circular hole near the tip & spine notch
//   · fang: serrated sawtooth demon greatsword with jagged fangs along the edge and curling horns on the guard
//   · winged: the seraph's double-edged greatsword: a forged blade with a gilt ridge inlay and a sun medallion,
//     a crossguard of sculpted wings (gilt primaries, mother-of-pearl coverts) round a sun boss, a sun pommel
// Each blade starts at BLADE_PROFILE.base and extends along +z, using the shared steel material so
// blade sheen, travelling sparks and colour glow follow the full silhouette. The slab blades keep their
// cut-outs and are ground to a chamfered edge; the seraph's is lofted with a true diamond section.
import * as THREE from 'three';
import { BLADE_PROFILE, MAT, grp, mesh, type BladeProfile } from './samurai';
import { FORGE, bladeMount, bladeSurface, forgeBlade, forgeCoordinates, grip, habaki, turned, type ForgeOpts, type Section } from './weapon-forge';

export type MangaBlade = 'buster' | 'executioner' | 'fang' | 'winged';

export const MANGA_PROFILE: Record<MangaBlade, BladeProfile> = {
  buster: { base: BLADE_PROFILE.base, length: BLADE_PROFILE.length, curve: 0, width: 0.165, taper: 0.01, belly: 0 },
  executioner: { base: BLADE_PROFILE.base, length: BLADE_PROFILE.length, curve: 0.014, width: 0.175, taper: -0.025, belly: 0.022 },
  fang: { base: BLADE_PROFILE.base, length: BLADE_PROFILE.length, curve: 0.024, width: 0.16, taper: -0.01, belly: 0.018 },
  winged: { base: BLADE_PROFILE.base, length: BLADE_PROFILE.length, curve: 0, width: 0.155, taper: 0.015, belly: 0.026 }
};

/** a slab blade with its cut-outs, ground to a chamfered edge all round (the holes too): `half` is its
 *  half-thickness, `grind` how far the bevel runs out to the edge */
function chamferedBlade(sh: THREE.Shape, half: number, grind: number, section: Section = 'hira') {
  const bevel = half * 0.72, depth = 2 * (half - bevel);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: grind, bevelSegments: 1, curveSegments: 18
  });
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2, 0, BLADE_PROFILE.base);
  g.computeVertexNormals();
  // the slab keeps its manga silhouette; the forged steel paints its hamon and grain (weapon-forge.ts)
  return forgeCoordinates(g, sh, BLADE_PROFILE.base, BLADE_PROFILE.length, section);
}

// shapes drawn in the plane of the guard (y across the edge, z along the sword) and extruded through x
const PLANE_YZ = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
function plateYZ(sh: THREE.Shape, thick: number, bevel: number, uv = 10, segments = 1) {
  const depth = Math.max(0.0002, thick - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segments, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  g.applyMatrix4(PLANE_YZ);
  const t = g.attributes.uv;
  for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * uv, t.getY(i) * uv);
  g.computeVertexNormals();
  return g;
}
function roundedRect(w: number, h: number, r: number, cy = 0, cz = 0) {
  const sh = new THREE.Shape(), x0 = cy - w / 2, y0 = cz - h / 2;
  r = Math.min(r, w / 2, h / 2);
  sh.moveTo(x0 + r, y0);
  sh.lineTo(x0 + w - r, y0); sh.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  sh.lineTo(x0 + w, y0 + h - r); sh.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  sh.lineTo(x0 + r, y0 + h); sh.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  sh.lineTo(x0, y0 + r); sh.quadraticCurveTo(x0, y0, x0 + r, y0);
  return sh;
}
/** a sunburst: `rays` points between radius r0 and r1, centred at (cy, cz) of the guard plane */
function sunShape(rays: number, r0: number, r1: number, cy = 0, cz = 0, turn = 0) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < rays * 2; i++) {
    const a = turn + i / (rays * 2) * Math.PI * 2, r = i % 2 ? r0 : r1;
    pts.push(new THREE.Vector2(cy + Math.cos(a) * r, cz + Math.sin(a) * r));
  }
  return new THREE.Shape(pts);
}
/** a horn: a cone curling forward as it rises (tip at +y before it is placed) */
function hornGeometry(r: number, len: number, curl: number) {
  const g = new THREE.ConeGeometry(r, len, 12, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + len / 2) / len;
    p.setZ(i, p.getZ(i) + curl * len * t * t);
  }
  g.computeVertexNormals();
  return g;
}
/** a feather in its own frame: root at the origin, pointing along +u, the outer vane broader */
function featherShape(len: number, w: number) {
  const sh = new THREE.Shape();
  sh.moveTo(0, -w * 0.18);
  sh.quadraticCurveTo(len * 0.3, -w * 0.62, len * 0.86, -w * 0.4);
  sh.quadraticCurveTo(len * 1.02, -w * 0.3, len, 0);
  // the notch of a flight feather's tip
  sh.lineTo(len * 0.95, w * 0.08);
  sh.quadraticCurveTo(len * 0.62, w * 0.62, 0, w * 0.18);
  sh.closePath();
  return sh;
}
/** a feather plate with feather UVs (u root→tip, v = .5 on the quill), turned to `dir` round (y, z) of the guard plane */
function featherGeometry(len: number, w: number, thick: number, bevel: number, dir: number, y: number, z: number) {
  const depth = Math.max(0.0002, thick - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(featherShape(len, w), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  const p = g.attributes.position, t = g.attributes.uv;
  for (let i = 0; i < t.count; i++) t.setXY(i, p.getX(i) / len, 0.5 + p.getY(i) / (1.3 * Math.abs(w)));
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(dir).setPosition(y, z, 0));
  g.applyMatrix4(PLANE_YZ);
  g.computeVertexNormals();
  return g;
}

export function createMangaSwords(parent: THREE.Object3D, steel: THREE.MeshStandardMaterial) {
  const L = BLADE_PROFILE.length;
  const cloth = new THREE.MeshStandardMaterial({ color: 0x8f1d24, roughness: 0.78, side: THREE.DoubleSide });
  const iron = FORGE.iron(), gold = FORGE.gold(), leather = FORGE.spiral(0x3a2418);
  const rivet = (g: THREE.Object3D, x: number, y: number, z: number, r = 0.0055) =>
    mesh(new THREE.SphereGeometry(r, 12, 8), gold, g, x, y, z).scale.x = 0.55;
  /** fixtures that ride on the blade but must keep their own proportions: placed at `s` along it in show() */
  const riders: { model: MangaBlade; obj: THREE.Object3D; s: number }[] = [];
  /** collars round the blade's root, widened with the weapon like the blade */
  const collars: Partial<Record<MangaBlade, THREE.Object3D[]>> = {};

  // ---- 1. buster: colossal straight slab greatsword with twin gold-lined slots & a riveted crossguard
  const buster = grp(parent); buster.name = 'manga-buster';
  {
    const hw = 0.082;
    const sh = new THREE.Shape();
    sh.moveTo(0, -hw);
    sh.lineTo(L * 0.80, -hw * 0.94);
    sh.lineTo(L, 0);
    sh.lineTo(L * 0.80, hw * 0.94);
    sh.lineTo(0, hw);
    sh.closePath();
    // twin iconic manga circular slots near the guard, each lined with a gilt ring in its bevel
    const grind = 0.009, slots = [L * 0.16, L * 0.29];
    for (const cx of slots) {
      const hole = new THREE.Path();
      hole.absarc(cx, 0.012, 0.022, 0, Math.PI * 2, true);
      sh.holes.push(hole);
    }
    const blade = mesh(chamferedBlade(sh, 0.0078, grind, 'diamond'), steel, buster);
    blade.name = 'buster-blade';
    for (const cx of slots) {
      const ring = mesh(new THREE.TorusGeometry(0.022 - grind * 0.45, grind * 0.42, 10, 40), gold, blade, 0, 0.012, BLADE_PROFILE.base + cx);
      ring.rotation.y = Math.PI / 2;
    }
    // heavy two-handed hilt: leather under silk bindings, an iron ring pommel on a turned cap
    grip(buster, -0.24, 0.14, 0.025, leather, 1, 10);
    for (const z of [-0.19, -0.12, -0.05, 0.02, 0.09]) {
      const band = mesh(new THREE.TorusGeometry(0.0255, 0.005, 8, 20), MAT.cord, buster, 0, 0, z);
      band.rotation.y = 0.25;
    }
    turned(buster, -0.258, -0.236, [[0.02, 0], [0.03, 0.4], [0.03, 0.8], [0.027, 1]], iron, 1);
    const pommel = mesh(new THREE.TorusGeometry(0.032, 0.0085, 12, 32), iron, buster, 0, 0, -0.29);
    pommel.rotation.y = Math.PI / 2;
    // a bevelled iron crossguard with a gilt boss and a row of rivets
    mesh(plateYZ(roundedRect(0.24, 0.038, 0.012), 0.036, 0.004, 12), iron, buster, 0, 0, 0.156);
    mesh(plateYZ(roundedRect(0.064, 0.05, 0.01), 0.044, 0.004, 20), gold, buster, 0, 0, 0.156);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.0145, 18, 12), gold, buster, 0, s * 0.124, 0.156);
      for (const y of [0.05, 0.075, 0.1]) for (const x of [-1, 1]) rivet(buster, x * 0.018, s * y, 0.156);
    }
  }

  // ---- 2. executioner: ultra-wide asymmetric manga cleaver with a giant gold-lined cutout & spine notch
  const executioner = grp(parent); executioner.name = 'manga-executioner';
  {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.068);
    sh.quadraticCurveTo(L * 0.45, -0.102, L * 0.82, -0.096);
    // sweeping razor tip curving up to a brutal point
    sh.quadraticCurveTo(L * 0.97, -0.058, L, 0.072);
    // spine with a sharp manga angular notch mid-blade
    sh.lineTo(L * 0.56, 0.092);
    sh.lineTo(L * 0.50, 0.052);
    sh.lineTo(L * 0.44, 0.088);
    sh.lineTo(0, 0.068);
    sh.closePath();
    const hole = new THREE.Path();
    hole.absarc(L * 0.67, 0.006, 0.040, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    const grind = 0.012;
    const blade = mesh(chamferedBlade(sh, 0.0075, grind), steel, executioner);
    blade.name = 'executioner-blade';
    const ring = mesh(new THREE.TorusGeometry(0.04 - grind * 0.45, grind * 0.4, 10, 48), gold, blade, 0, 0.006, BLADE_PROFILE.base + L * 0.67);
    ring.rotation.y = Math.PI / 2;
    // bandaged handle with trailing crimson cloth ribbon and a heavy bevelled collar
    grip(executioner, -0.25, 0.145, 0.024, leather, 1, 10);
    for (const z of [-0.20, -0.13, -0.06, 0.01, 0.08]) turned(executioner, z, z + 0.018, [[0.0262, 0], [0.0272, 0.5], [0.0262, 1]], MAT.cord, 1);
    turned(executioner, -0.285, -0.24, [[0.012, 0], [0.03, 0.25], [0.033, 0.7], [0.028, 1]], iron, 1);
    const ribbon = mesh(new THREE.PlaneGeometry(0.042, 0.22), cloth, executioner, 0, -0.11, -0.27);
    ribbon.rotation.set(0.35, Math.PI / 2, 0);
    mesh(plateYZ(roundedRect(0.185, 0.038, 0.01), 0.05, 0.004, 12), iron, executioner, 0, 0, 0.16);
    mesh(plateYZ(roundedRect(0.155, 0.03, 0.008), 0.058, 0.003, 20), gold, executioner, 0, 0, 0.184);
    for (const y of [-0.06, -0.03, 0, 0.03, 0.06]) for (const x of [-1, 1]) rivet(executioner, x * 0.026, y, 0.16);
  }

  // ---- 3. fang: serrated sawtooth demon greatsword with jagged fangs and a horned guard
  const fang = grp(parent); fang.name = 'manga-fang';
  {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.072);
    // 5 jagged manga demon teeth along the cutting edge
    const teeth = 5;
    for (let i = 0; i < teeth; i++) {
      const t0 = 0.08 + (i / teeth) * 0.72;
      const tMid = t0 + 0.075;
      const t1 = t0 + 0.135;
      const curve = 0.022 * t0 * t0;
      sh.lineTo(L * t0, curve - 0.076 - 0.018 * Math.sin(Math.PI * t0));
      sh.lineTo(L * tMid, curve - 0.118 - 0.012 * Math.sin(Math.PI * tMid));
      sh.lineTo(L * t1, curve - 0.074 - 0.015 * Math.sin(Math.PI * t1));
    }
    // wicked hooked claw tip
    sh.quadraticCurveTo(L * 0.96, -0.068, L, 0.056);
    // notched demon spine
    sh.lineTo(L * 0.76, 0.098);
    sh.lineTo(L * 0.66, 0.068);
    sh.lineTo(L * 0.36, 0.092);
    sh.lineTo(L * 0.28, 0.064);
    sh.lineTo(0, 0.072);
    sh.closePath();
    mesh(chamferedBlade(sh, 0.008, 0.008), steel, fang).name = 'fang-blade';
    // demon-horned crossguard and a spiked pommel
    grip(fang, -0.24, 0.145, 0.0245, leather, 1, 10);
    for (const z of [-0.18, -0.10, -0.02, 0.06]) {
      const band = mesh(new THREE.TorusGeometry(0.0255, 0.0055, 8, 20), MAT.cord, fang, 0, 0, z);
      band.rotation.y = 0.3;
    }
    turned(fang, -0.262, -0.236, [[0.022, 0], [0.031, 0.5], [0.026, 1]], iron, 1);
    const spike = mesh(new THREE.ConeGeometry(0.026, 0.07, 12, 1), iron, fang, 0, 0, -0.295);
    spike.rotation.x = -Math.PI / 2;
    mesh(plateYZ(roundedRect(0.17, 0.036, 0.012), 0.04, 0.004, 12), iron, fang, 0, 0, 0.158);
    for (const s of [-1, 1]) {
      // horns rising from the guard's ends, curling forward along the blade
      const horn = mesh(hornGeometry(0.019, 0.14, 0.5), gold, fang, 0, s * 0.1, 0.19);
      horn.rotation.set(s * -0.95, 0, 0);
      horn.scale.z = s;
      for (const x of [-1, 1]) rivet(fang, x * 0.02, s * 0.055, 0.158);
    }
  }

  // ---- 4. winged: the seraph's greatsword
  const winged = grp(parent); winged.name = 'manga-winged';
  {
    const gilt = FORGE.gilt();
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.062);
    sh.lineTo(L * 0.16, -0.088);
    sh.lineTo(L * 0.26, -0.064);
    sh.quadraticCurveTo(L * 0.56, -0.106, L * 0.82, -0.076);
    sh.lineTo(L, 0);
    sh.lineTo(L * 0.82, 0.076);
    sh.quadraticCurveTo(L * 0.56, 0.106, L * 0.26, 0.064);
    sh.lineTo(L * 0.16, 0.088);
    sh.lineTo(0, 0.062);
    sh.closePath();
    const forge: ForgeOpts = { section: 'diamond', half: 0.0088, base: BLADE_PROFILE.base, length: L };
    const blade = mesh(forgeBlade(sh, forge), steel, winged);
    blade.name = 'winged-blade';
    const surface = bladeSurface(sh, forge);
    // a gilt inlay running up the ridge, ending in three lozenges
    const inlay = new THREE.Shape([[0.03, -0.0056], [0.36, -0.0018], [0.395, 0], [0.36, 0.0018], [0.03, 0.0056]].map(([a, b]) => new THREE.Vector2(a, b)));
    const lozenges = [0.43, 0.47, 0.505].map((s, i) => {
      const w = 0.0042 - i * 0.0008, l = 0.014 - i * 0.002;
      return new THREE.Shape([[s - l, 0], [s, -w], [s + l, 0], [s, w]].map(([a, b]) => new THREE.Vector2(a, b)));
    });
    for (const side of [-1, 1] as const) {
      for (const shape of [inlay, ...lozenges]) mesh(bladeMount(shape, surface, BLADE_PROFILE.base, side, 0.0012, 0.0005), gilt, blade);
    }
    // the sun medallion set in the blade's root: a gilt sunburst, a pearl ring and the solar gem, both faces.
    // It rides outside the blade's stretch (riders) so it stays round on every length.
    const nominal = { len: 1.47, width: 1.165 }, s0 = 0.062;
    const toBlade = (dz: number, dy: number) => [s0 + dz / nominal.len, dy / nominal.width] as const;
    const medallion = new THREE.Group();
    medallion.name = 'sun-medallion';
    for (const side of [-1, 1] as const) {
      const sun = sunShape(12, 0.019, 0.032, 0, 0, Math.PI / 24);
      const plate = bladeMount(sun, (a, b) => { const [s, y] = toBlade(a, b); return surface(s, y); }, 0, side, 0.0016, 0.0007);
      // bladeMount lays the shape's first axis along z, its second across y: exactly the guard-plane drawing
      mesh(plate, gilt, medallion);
      const top = surface(s0, 0) + 0.0032;
      const ring = mesh(new THREE.TorusGeometry(0.0165, 0.0022, 10, 40), FORGE.pearl(), medallion, side * top, 0, 0);
      ring.rotation.y = Math.PI / 2;
      const gem = mesh(new THREE.IcosahedronGeometry(1, 1), FORGE.gem(0xffb347, 0xff7a10), medallion, side * (top + 0.002), 0, 0);
      gem.scale.set(0.0065, 0.0125, 0.0125);
    }
    winged.add(medallion);
    riders.push({ model: 'winged', obj: medallion, s: s0 });

    // the collar round the blade's root
    const collar = habaki(winged, 0.168, 0.2, 0.066, 0.0145);
    (collars.winged ??= []).push(collar);

    // the crossguard: a sun boss between two wings
    const bossZ = 0.15;
    mesh(plateYZ(sunShape(16, 0.036, 0.05, 0, bossZ), 0.018, 0.0022, 12), gilt, winged);
    mesh(plateYZ(new THREE.Shape(new THREE.Path().absarc(0, bossZ, 0.029, 0, Math.PI * 2, false).getPoints(48)), 0.024, 0.0025, 12, 2), FORGE.pearl(), winged);
    for (const side of [-1, 1]) {
      const ring = mesh(new THREE.TorusGeometry(0.021, 0.0028, 10, 40), gilt, winged, side * 0.0128, 0, bossZ);
      ring.rotation.y = Math.PI / 2;
      const gem = mesh(new THREE.IcosahedronGeometry(1, 1), FORGE.gem(0xffb347, 0xff7a10), winged, side * 0.0135, 0, bossZ);
      gem.scale.set(0.009, 0.0165, 0.0165);
    }
    for (const s of [-1, 1]) {
      // a heraldic wing rising beside the blade: a fan of gilt primaries from a shoulder clear of the steel,
      // each laid a hair proud of the one below (no two faces share a plane), pearl coverts over their roots
      const pivot = new THREE.Vector2(s * 0.066, bossZ + 0.004);
      const arm = new THREE.Shape([[0.026, -0.011], [0.066, -0.01], [0.074, 0], [0.066, 0.012], [0.026, 0.014]]
        .map(([y, z]) => new THREE.Vector2(s * y, bossZ + z)));
      mesh(plateYZ(arm, 0.011, 0.0022, 14, 2), gilt, winged);
      // primaries: chased gold, fanned from below the guard up beside the blade, the outer ones the longest
      const N = 9;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const theta = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(-14, 56, t));
        const len = (0.082 + 0.058 * Math.pow(t, 0.8)) * (1 - 0.12 * THREE.MathUtils.smoothstep(t, 0.75, 1));
        mesh(featherGeometry(len, len * 0.34 * s, 0.0032 + 0.0004 * i, 0.001, s > 0 ? theta : Math.PI - theta, pivot.x, pivot.y), FORGE.plume(), winged);
      }
      // coverts: mother-of-pearl over the primaries' roots, on both faces
      const M = 7;
      for (let i = 0; i < M; i++) {
        const t = i / (M - 1);
        const theta = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(-8, 52, t));
        const len = 0.05 + 0.02 * t;
        const g = featherGeometry(len, len * 0.42 * s, 0.0022, 0.0008, s > 0 ? theta : Math.PI - theta, pivot.x, pivot.y);
        for (const x of [-1, 1]) mesh(g, FORGE.pearlPlume(), winged, x * (0.0039 + 0.00028 * i), 0, 0);
      }
      // the shoulder: a gilt scroll over the roots, a pearl stud at its heart
      mesh(plateYZ(new THREE.Shape(new THREE.Path().absellipse(pivot.x + s * 0.008, pivot.y + 0.006, 0.02, 0.015, 0, Math.PI * 2, false, s * 0.5).getPoints(40)), 0.0128, 0.0024, 14, 2), gilt, winged);
      for (const x of [-1, 1]) {
        const stud = mesh(new THREE.IcosahedronGeometry(1, 1), FORGE.gem(0xffb347, 0xff7a10), winged, x * 0.0066, pivot.x + s * 0.008, pivot.y + 0.006);
        stud.scale.set(0.0026, 0.0075, 0.0075);
      }
    }
    // the grip: pale leather bound with gilt wire, gilt ferrules
    grip(winged, -0.236, 0.12, 0.0215, FORGE.spiral(0xe8dcc4), 1, 12);
    for (const z of [-0.17, -0.09, -0.01, 0.07]) turned(winged, z, z + 0.007, [[0.0228, 0], [0.0236, 0.5], [0.0228, 1]], gilt, 1);
    turned(winged, -0.252, -0.228, [[0.022, 0], [0.026, 0.4], [0.0235, 1]], gilt, 1);
    turned(winged, 0.112, 0.136, [[0.0235, 0], [0.027, 0.6], [0.03, 1]], gilt, 1);
    // the sun pommel and its finial
    const pz = -0.282;
    mesh(plateYZ(sunShape(12, 0.025, 0.037, 0, pz, Math.PI / 24), 0.014, 0.002, 12), gilt, winged);
    for (const side of [-1, 1]) {
      const gem = mesh(new THREE.IcosahedronGeometry(1, 1), FORGE.gem(0xffb347, 0xff7a10), winged, side * 0.009, 0, pz);
      gem.scale.set(0.006, 0.013, 0.013);
    }
    turned(winged, -0.338, -0.316, [[0.0001, 0], [0.006, 0.5], [0.009, 1]], gilt, 1);
  }

  const models: Record<MangaBlade, THREE.Group> = { buster, executioner, fang, winged };
  for (const m of Object.values(models)) {
    m.visible = false;
    m.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  const blades = Object.fromEntries(
    Object.entries(models).map(([k, m]) => [k, m.getObjectByName(`${k}-blade`)!])
  ) as Record<MangaBlade, THREE.Object3D>;

  return (manga: MangaBlade | undefined, length: number, widthMult = 1) => {
    for (const k of Object.keys(models) as MangaBlade[]) models[k].visible = k === manga;
    if (!manga) return;
    blades[manga].scale.set(1, widthMult, length);
    blades[manga].position.z = BLADE_PROFILE.base - BLADE_PROFILE.base * length;
    for (const r of riders) if (r.model === manga) r.obj.position.z = BLADE_PROFILE.base + r.s * length;
    for (const c of collars[manga] ?? []) c.scale.y = widthMult;
  };
}
