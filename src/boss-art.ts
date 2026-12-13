// Art direction of the colossal calamity bosses (world-events.ts): a dark value base (charred skin,
// blackened iron, heavy cloth), aged metal for the accents and light kept for the eyes, the cracks and
// the runes. Each boss has one signature silhouette that reads from the game camera:
//   eclipse  (Gashadokuro)  a skull sovereign: black sun crowned with bone, a spine of bone and a ribcage
//   tempest  (Susanoo)      a storm warlord: forked iron horns, a lightning crest, iron-bound war drums
//   solar    (Kijin Kōtei)  the forge emperor: a crown of furnace chimneys, molten cracks, a cauldron arch
//   glacial  (Tsukuyomi)    the winter empress: a diadem and a fan of solid ice behind the shoulders
//   serpent  (Orochi)       the swamp lord: four serpent necks rising from the back over the shoulders
//   warlord  (Bishamonten)  the war god: gilded kuwagata blades and a mandorla of flame
//   voidNeon (Kurogane)     the void sovereign: obsidian horns and a ring of floating shards
//   monarch  (Azrakh)       the violet monarch: crescent horns, a mane of violet fire, wing-blade pauldrons
// Everything is generated in code; no external asset.
import * as THREE from 'three';
import { mesh, grp } from './samurai';

type Crown = 'eclipse' | 'solar' | 'tempest' | 'glacial' | 'serpent' | 'warlord' | 'voidNeon' | 'monarch';
type XYZ = [number, number, number];
const TAU = Math.PI * 2;

export interface BossPalette {
  /** bare skin of arms and chest */ skin: number;
  /** lacquered armour plates */ armor: number;
  /** the accent metal: bronze, gold, pewter, silver */ metal: number;
  /** heavy cloth: cape, sleeves */ cloth: number;
  /** the carved mask */ mask: number;
  /** leather and bindings */ leather: number;
  /** bone (horns, spikes, ribs) */ bone: number;
  /** what shows where the armour is worn through */ edge: number;
}

const PALETTES: Record<Crown, BossPalette> = {
  eclipse:  { skin: 0x2b1719, armor: 0x1d1416, metal: 0x6e5a44, cloth: 0x150c0f, mask: 0xcfc2a6, leather: 0x2a1c18, bone: 0xc9bb9c, edge: 0x7a6e66 },
  tempest:  { skin: 0x1f2734, armor: 0x1a2438, metal: 0x7a7668, cloth: 0x101828, mask: 0x2c3c58, leather: 0x231f22, bone: 0xbfb6a0, edge: 0x8a909a },
  solar:    { skin: 0x1c1310, armor: 0x261b16, metal: 0x86592e, cloth: 0x2a140b, mask: 0x3a2119, leather: 0x2b1b12, bone: 0xb8a98c, edge: 0xa06a3a },
  glacial:  { skin: 0x4e5d6e, armor: 0x263850, metal: 0x9fb0bf, cloth: 0x182740, mask: 0xc3d3e2, leather: 0x262a34, bone: 0xd6dde4, edge: 0xc8d4e0 },
  serpent:  { skin: 0x1f2b1d, armor: 0x18261b, metal: 0x5e5b3c, cloth: 0x101b13, mask: 0x2e4a32, leather: 0x24221a, bone: 0xb9b392, edge: 0x7f8466 },
  warlord:  { skin: 0x3b1f17, armor: 0x2c1012, metal: 0xa9843c, cloth: 0x3a0f12, mask: 0x8c6c2c, leather: 0x2e1a12, bone: 0xd8c9a2, edge: 0xd9b46a },
  voidNeon: { skin: 0x0c0e13, armor: 0x0e1016, metal: 0x3c4452, cloth: 0x08090d, mask: 0x12151b, leather: 0x101216, bone: 0x8d96a4, edge: 0x5c6878 },
  monarch:  { skin: 0x2a1640, armor: 0x0c0912, metal: 0x2e2340, cloth: 0x0b0810, mask: 0x100b17, leather: 0x150f1d, bone: 0x1a1324, edge: 0x7a5aa6 }
};

/** the palette of a colossal boss (by its crown); undefined for every other kind */
export function bossPalette(look: { colossal?: boolean; crown?: string }): BossPalette | undefined {
  return look.colossal && look.crown ? PALETTES[look.crown as Crown] : undefined;
}

/** the materials the regalia are built from (made by oni-costume.ts, which owns the procedural maps) */
export interface BossKit {
  armor: THREE.Material; metal: THREE.Material; bone: THREE.Material; cloth: THREE.Material;
  leather: THREE.Material; glow: THREE.Material; ice?: THREE.Material;
  /** scaled plates (the lamellar of the skirt): the serpents' hide */
  lames?: THREE.Material;
}
type Taper = (points: XYZ[], radius: number, endRadius: number) => THREE.BufferGeometry;

/** mark a floating piece to be drawn as a cloud of glyphs (oni-costume.ts packs it through boss-fx.ts glyphHalo) */
function halo<T extends THREE.Object3D>(o: T, k: BossKit, size: number, drift: number, density?: number): T {
  o.userData.glyphHalo = { glow: (k.glow as THREE.MeshBasicMaterial).color.getHex(), size, drift, density };
  return o;
}

/** flat light for the monarch's fire: deep violet outside, lilac, a pale pink core (cel-shaded tongues) */
const fireMats = new Map<number, THREE.MeshBasicMaterial>();
function fire(color: number) {
  let m = fireMats.get(color);
  if (!m) fireMats.set(color, m = new THREE.MeshBasicMaterial({ color }));
  return m;
}

/** one tongue of fire, h tall and w wide at the root, its tip thrown `lean` to the side, with a second lick */
function tongue(h: number, w: number, lean: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.bezierCurveTo(-w * 0.72, h * 0.32, -w * 0.18 + lean * 0.25, h * 0.52, lean * 0.62 - w * 0.12, h * 0.8);
  s.quadraticCurveTo(lean * 0.9, h * 0.93, lean, h);
  s.quadraticCurveTo(lean * 0.55 + w * 0.22, h * 0.72, w * 0.2 + lean * 0.22, h * 0.52);
  s.quadraticCurveTo(w * 0.5 + lean * 0.12, h * 0.5, w * 0.62 + lean * 0.1, h * 0.62);
  s.quadraticCurveTo(w * 0.66, h * 0.3, w / 2, 0);
  s.closePath();
  return extrude(s, 0.01, 0.003);
}

/** a cone standing on (x, y, z), pointing along angle `a` in the xy plane (0 = up) */
function spike(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, a: number, len: number, r: number, sides = 6) {
  const m = mesh(new THREE.ConeGeometry(r, len, sides), mat, parent, x + Math.sin(a) * len / 2, y + Math.cos(a) * len / 2, z);
  m.rotation.z = -a;
  return m;
}

function extrude(shape: THREE.Shape, depth: number, bevel = 0.004) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 });
}

/** a chain of links along a curve (one geometry per link, merged later by the costume) */
function chain(parent: THREE.Object3D, mat: THREE.Material, pts: XYZ[], link: number) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const n = Math.max(2, Math.round(curve.getLength() / (link * 1.55)));
  const geo = new THREE.TorusGeometry(link * 0.5, link * 0.16, 4, 8);
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), d = curve.getTangentAt(t);
    const m = mesh(geo, mat, parent, p.x, p.y, p.z);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d);
    m.rotateX(i % 2 ? Math.PI / 2 : 0);
    m.scale.set(1.35, 1, 1);
  }
}

// ---------------------------------------------------------------------------- the head (mask space)

/** the crown and horns of a colossal boss, in the space of the carved head (skull ≈ 0.11 radius) */
export function bossCrown(look: { crown?: string }, g: THREE.Group, k: BossKit, taper: Taper) {
  switch (look.crown as Crown) {
    case 'eclipse': {
      // heavy bone horns sweeping back, a black iron sun behind the head, a corona of bone spikes round it,
      // and a thin red crescent of light on one side: the eclipse
      for (const s of [-1, 1]) {
        g.add(mesh(taper([[s * 0.08, 0.07, -0.01], [s * 0.2, 0.12, -0.05], [s * 0.28, 0.24, -0.13], [s * 0.24, 0.4, -0.22]], 0.052, 0.004), k.bone));
        mesh(new THREE.TorusGeometry(0.05, 0.013, 6, 14), k.metal, g, s * 0.12, 0.095, -0.03).rotation.y = Math.PI / 2;
      }
      const sun = halo(grp(g, 0, 0.21, -0.24), k, 0.042, 0.05, 6000);
      mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 40), k.armor, sun).rotation.x = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.27, 0.018, 6, 40), k.metal, sun);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU, len = 0.07 + 0.08 * ((i * 5) % 4) / 3;
        spike(sun, k.bone, Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0, a, len, 0.02, 5);
      }
      const rim = mesh(new THREE.TorusGeometry(0.255, 0.009, 6, 40, Math.PI * 0.9), k.glow, sun, 0, 0, 0.024);
      rim.rotation.z = Math.PI * 0.62;
      break;
    }
    case 'tempest': {
      // forked iron horns with glowing tips, a lightning-bolt crest on the brow and a mane of swept blades
      for (const s of [-1, 1]) {
        g.add(mesh(taper([[s * 0.07, 0.08, 0.02], [s * 0.17, 0.17, 0.0], [s * 0.2, 0.3, -0.04], [s * 0.3, 0.46, -0.06]], 0.04, 0.003), k.armor));
        g.add(mesh(taper([[s * 0.17, 0.17, 0.0], [s * 0.27, 0.2, -0.02], [s * 0.36, 0.28, -0.03]], 0.026, 0.002), k.armor));
        mesh(new THREE.OctahedronGeometry(0.018), k.glow, g, s * 0.3, 0.46, -0.06).scale.set(0.7, 1.6, 0.7);
        mesh(new THREE.OctahedronGeometry(0.014), k.glow, g, s * 0.36, 0.28, -0.03).scale.set(0.7, 1.5, 0.7);
      }
      const bolt = new THREE.Shape();
      bolt.moveTo(0.012, 0); bolt.lineTo(-0.04, 0.09); bolt.lineTo(0.0, 0.085); bolt.lineTo(-0.03, 0.19);
      bolt.lineTo(0.05, 0.07); bolt.lineTo(0.012, 0.075); bolt.lineTo(0.045, 0); bolt.closePath();
      mesh(extrude(bolt, 0.014), k.metal, g, -0.004, 0.07, 0.112);
      for (let i = 0; i < 6; i++) {
        const z = 0.04 - i * 0.05, h = 0.2 - i * 0.022;
        g.add(mesh(taper([[0, 0.1 - i * 0.006, z], [0, 0.1 + h * 0.6, z - 0.04], [0, 0.1 + h, z - 0.11]], 0.022, 0.001), i % 2 ? k.metal : k.armor));
      }
      break;
    }
    case 'solar': {
      // the forge emperor: a heavy iron band crowned with furnace chimneys, each lit inside, blackened bronze
      // horns curling forward and a molten core set on the brow
      mesh(new THREE.TorusGeometry(0.128, 0.024, 8, 28), k.metal, g, 0, 0.085, -0.012).rotation.x = Math.PI / 2;
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.42, x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12 - 0.012, h = 0.1 + 0.07 * (1 - Math.abs(i - 3) / 3);
        const stack = mesh(new THREE.CylinderGeometry(0.019, 0.027, h, 8), k.armor, g, x, 0.1 + h / 2, z);
        stack.rotation.set(Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.22);   // leaning outwards, as a crown
        mesh(new THREE.TorusGeometry(0.02, 0.005, 4, 10), k.metal, stack, 0, h / 2 - 0.004, 0).rotation.x = Math.PI / 2;
        mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 8), k.glow, stack, 0, h / 2 - 0.002, 0);
      }
      for (const s of [-1, 1]) {
        g.add(mesh(taper([[s * 0.09, 0.06, 0.0], [s * 0.22, 0.1, 0.01], [s * 0.29, 0.22, 0.06], [s * 0.23, 0.31, 0.13]], 0.05, 0.004), k.metal));
      }
      mesh(new THREE.TorusGeometry(0.026, 0.009, 6, 16), k.metal, g, 0, 0.074, 0.118);
      mesh(new THREE.OctahedronGeometry(0.022), k.glow, g, 0, 0.074, 0.122).scale.set(0.8, 1.2, 0.5);
      break;
    }
    case 'glacial': {
      // a diadem of solid ice: spires of uneven height behind the brow, swept ice horns and a pale silver band
      const ice = k.ice ?? k.metal;
      mesh(new THREE.TorusGeometry(0.124, 0.012, 6, 28), k.metal, g, 0, 0.09, -0.012).rotation.x = Math.PI / 2;
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.3, h = 0.13 + 0.17 * Math.pow(1 - Math.abs(i - 4) / 4, 1.4) + 0.03 * (i % 2);
        const sp = mesh(new THREE.OctahedronGeometry(1, 0), ice, g, Math.sin(a) * 0.12, 0.1 + h * 0.5, Math.cos(a) * 0.1 - 0.04);
        sp.scale.set(0.024, h * 0.55, 0.02);
        sp.rotation.z = -a * 0.45;
      }
      for (const s of [-1, 1]) g.add(mesh(taper([[s * 0.08, 0.07, 0.0], [s * 0.19, 0.16, -0.04], [s * 0.25, 0.3, -0.09], [s * 0.21, 0.44, -0.14]], 0.036, 0.002), ice));
      mesh(new THREE.OctahedronGeometry(0.02), k.glow, g, 0, 0.085, 0.118).scale.set(0.7, 1.4, 0.4);
      break;
    }
    case 'serpent': {
      // dragon horns of green bronze, ridged; a crest of fins down the middle of the skull
      for (const s of [-1, 1]) {
        g.add(mesh(taper([[s * 0.075, 0.07, 0.02], [s * 0.18, 0.14, -0.03], [s * 0.2, 0.27, -0.1], [s * 0.15, 0.38, -0.2]], 0.042, 0.003), k.metal));
        for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.036 - i * 0.006, 0.006, 4, 12), k.armor, g, s * (0.14 + i * 0.03), 0.12 + i * 0.05, -0.01 - i * 0.03).rotation.y = Math.PI / 2;
      }
      for (let i = 0; i < 5; i++) {
        const fin = new THREE.Shape(), h = 0.1 - i * 0.012;
        fin.moveTo(0, 0); fin.lineTo(0.03, 0); fin.quadraticCurveTo(0.01, h * 0.6, -0.035, h); fin.closePath();
        const f = mesh(extrude(fin, 0.008, 0.002), k.armor, g, -0.004, 0.1 - i * 0.012, 0.06 - i * 0.055);
        f.rotation.y = Math.PI / 2;
      }
      break;
    }
    case 'warlord': {
      // gilded kuwagata: two tall flat blades rising from the brow, a flame-shaped maedate between them
      for (const s of [-1, 1]) {
        const blade = mesh(taper([[s * 0.04, 0.1, 0.11], [s * 0.16, 0.2, 0.12], [s * 0.21, 0.36, 0.11], [s * 0.17, 0.52, 0.09]], 0.034, 0.004), k.metal, g);
        blade.scale.z = 0.4;
      }
      const flame = new THREE.Shape();
      flame.moveTo(0, 0); flame.bezierCurveTo(0.06, 0.03, 0.05, 0.08, 0.02, 0.12);
      flame.bezierCurveTo(0.035, 0.09, 0.02, 0.07, 0.0, 0.2);
      flame.bezierCurveTo(-0.02, 0.07, -0.035, 0.09, -0.02, 0.12);
      flame.bezierCurveTo(-0.05, 0.08, -0.06, 0.03, 0, 0);
      mesh(extrude(flame, 0.014), k.metal, g, 0, 0.09, 0.11);
      mesh(new THREE.OctahedronGeometry(0.02), k.glow, g, 0, 0.13, 0.13).scale.set(0.8, 1.2, 0.5);
      break;
    }
    case 'monarch': {
      // black crescent horns rising from the temples and closing over the head, lit along their inner edge, and
      // a towering mane of violet fire swept back and to the side: deep violet outside, lilac, a pale core
      // (the plated titan's skull is small: the horns keep to it, only the blaze towers over it)
      for (const s of [-1, 1]) {
        const horn: XYZ[] = [[s * 0.075, 0.06, 0.0], [s * 0.17, 0.11, -0.03], [s * 0.23, 0.23, -0.05], [s * 0.21, 0.36, -0.06], [s * 0.12, 0.45, -0.05]];
        g.add(mesh(taper(horn, 0.042, 0.003), k.armor));
        g.add(mesh(taper(horn.map(([x, y, z]) => [x - s * 0.015, y, z + 0.01] as XYZ), 0.01, 0.001), k.glow));
      }
      const mane = grp(g, 0, 0.06, -0.06);
      mane.scale.setScalar(1.3);
      // the tongues rise together (a blaze, not a halo), tallest above the crown, their tips thrown back and to one side
      const layers: [number, number, number][] = [[0x6a1fd6, 1, -0.05], [0xb06cff, 0.76, -0.02], [0xf1d6ff, 0.46, 0.005]];
      for (const [color, k2, dz] of layers) {
        for (let i = -4; i <= 4; i++) {
          const jit = Math.sin(i * 7.3 + k2 * 3) * 0.05;
          const h = (0.66 - Math.abs(i) * 0.065 + jit) * k2, w = (0.21 - Math.abs(i) * 0.012) * k2;
          const t = mesh(tongue(h, w, (0.09 + i * 0.035) * k2), fire(color), mane, i * 0.048 * (0.6 + 0.4 * k2), 0.02 - Math.abs(i) * 0.008, dz);
          t.rotation.set(-0.36 - Math.abs(i) * 0.025, 0, -i * 0.11 - 0.05);
        }
        // tongues set edge-on, so the mane has depth from the side and from behind
        for (let i = 0; i < 4; i++) {
          const t = mesh(tongue((0.46 - i * 0.06) * k2, 0.13 * k2, -0.12 * k2), fire(color), mane, (i % 2 ? 0.03 : -0.03), 0.04, -0.02 - i * 0.05 + dz);
          t.rotation.set(-0.5 - i * 0.18, Math.PI / 2, 0);
        }
      }
      break;
    }
    case 'voidNeon': {
      // jagged obsidian horns, a thin visor of light and an arc of shards hanging over the crown
      for (const s of [-1, 1]) {
        g.add(mesh(taper([[s * 0.075, 0.07, 0.01], [s * 0.22, 0.15, 0.03], [s * 0.19, 0.3, 0.0], [s * 0.33, 0.5, 0.03]], 0.048, 0.003), k.armor));
        mesh(new THREE.TorusGeometry(0.03, 0.005, 4, 12), k.glow, g, s * 0.2, 0.23, 0.015).rotation.y = Math.PI / 2;
      }
      const arc = halo(grp(g), k, 0.036, 0.045, 16000);
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.34, r = 0.27, h = 0.09 - Math.abs(i - 3) * 0.012;
        const sh = mesh(new THREE.OctahedronGeometry(1, 0), k.armor, arc, Math.sin(a) * r, 0.14 + Math.cos(a) * r * 0.9, -0.12);
        sh.scale.set(0.022, h, 0.016); sh.rotation.z = -a;
      }
      break;
    }
  }
}

// ---------------------------------------------------------------------------- the body (chest space)

/** static regalia on the torso (merged with the cuirass): ribs, spine, chains, chimneys, fans */
export function bossTorso(look: { crown?: string }, chest: THREE.Group, k: BossKit, taper: Taper) {
  const crown = look.crown as Crown;
  // every titan carries a heavy chain across the chest, left shoulder to right hip (the monarch goes bare-chested
  // in its light)
  if (crown !== 'monarch') chain(chest, k.metal, [[0.2, -0.04, 0.17], [0.08, -0.17, 0.27], [-0.08, -0.29, 0.27], [-0.2, -0.38, 0.19]], 0.04);
  if (crown === 'monarch') {
    // pauldrons of jagged black blades fanning up and out from each shoulder like torn wings, each split by a
    // line of light down its spine
    for (const s of [-1, 1]) {
      const wing = grp(chest, s * 0.25, 0.0, -0.02);
      for (let i = 0; i < 5; i++) {
        const len = 0.3 - i * 0.04, w = 0.07 - i * 0.008, blade = new THREE.Shape();
        blade.moveTo(0, -w / 2); blade.quadraticCurveTo(len * 0.55, -w * 0.7, len, -w * 0.05);
        blade.lineTo(len * 0.78, w * 0.12); blade.quadraticCurveTo(len * 0.5, w * 0.55, 0, w / 2); blade.closePath();
        const b = mesh(extrude(blade, 0.022), k.armor, wing, 0, 0, -0.01 - i * 0.012);
        b.rotation.z = s > 0 ? 1.25 - i * 0.36 : Math.PI - 1.25 + i * 0.36;
        b.rotation.x = -0.25;
        const spine = mesh(new THREE.BoxGeometry(len * 0.7, 0.006, 0.03), k.glow, b, len * 0.42, -w * 0.06, 0.011);
        spine.rotation.z = 0.02;
      }
      mesh(new THREE.SphereGeometry(0.09, 12, 8), k.armor, wing, 0, 0.0, 0.0).scale.set(1.1, 0.8, 1.0);
      mesh(new THREE.TorusGeometry(0.075, 0.008, 5, 16), k.glow, wing, 0, -0.02, 0.01).rotation.x = Math.PI / 2;
    }
  } else if (crown === 'eclipse') {
    // a ribcage of bone strapped over the cuirass, a spine of bone spikes down the back
    for (let i = 0; i < 5; i++) {
      const y = -0.1 - i * 0.055, w = 0.2 - i * 0.012;
      for (const s of [-1, 1]) chest.add(mesh(taper([[s * 0.02, y, 0.262], [s * w * 0.6, y - 0.012, 0.25], [s * w, y - 0.04, 0.17], [s * (w + 0.02), y - 0.07, 0.05]], 0.014, 0.008), k.bone));
    }
    mesh(new THREE.BoxGeometry(0.03, 0.31, 0.02), k.bone, chest, 0, -0.2, 0.262);
    for (let i = 0; i < 7; i++) spike(chest, k.bone, 0, -0.02 - i * 0.055, -0.23, Math.PI * 0.8, 0.12 - i * 0.008, 0.022, 5).rotation.x = -0.35;
  } else if (crown === 'solar') {
    // two furnace chimneys rising behind the shoulders, lit at the mouth
    for (const s of [-1, 1]) {
      const pipe = mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.42, 10), k.armor, chest, s * 0.13, 0.1, -0.25);
      pipe.rotation.set(-0.22, 0, -s * 0.12);
      mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), k.metal, chest, s * 0.155, 0.3, -0.3).rotation.x = Math.PI / 2 - 0.22;
      mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 10), k.glow, chest, s * 0.157, 0.31, -0.302).rotation.x = -0.22;
    }
  } else if (crown === 'glacial') {
    // a fan of ice blades behind the shoulders, the tallest in the middle
    const ice = k.ice ?? k.metal, fan = halo(grp(chest), k, 0.044, 0.06, 7000);
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.27, h = 0.3 + 0.24 * (1 - Math.abs(i - 4) / 4);
      const b = mesh(new THREE.OctahedronGeometry(1, 0), ice, fan, Math.sin(a) * 0.18, 0.02 + Math.cos(a) * h * 0.55, -0.27);
      b.scale.set(0.035, h * 0.5, 0.014); b.rotation.z = -a;
    }
  } else if (crown === 'warlord') {
    // a mandorla of flame: a gilded flame-edged plate standing behind the shoulders, its inner edge lit
    const kaen = new THREE.Shape(), n = 13;
    kaen.moveTo(0.16, -0.06);
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (0.06 + 0.88 * i / n), r = 0.34 + (i % 2 ? 0.07 : -0.01);
      kaen.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.15);
    }
    kaen.lineTo(-0.16, -0.06);
    const hole = new THREE.Path();
    hole.absarc(0, 0.1, 0.17, 0, TAU, true);
    kaen.holes.push(hole);
    const mandorla = halo(grp(chest), k, 0.044, 0.06, 6000);
    mesh(extrude(kaen, 0.018), k.metal, mandorla, 0, 0.02, -0.31);
    mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 36), k.glow, mandorla, 0, 0.12, -0.3);
  }
}

/** regalia that float and breathe behind the shoulders (rig.ts animates this group): the war drums of the storm
 *  and the forge, the serpent necks of the swamp, the shard ring of the void; null for the others */
export function bossBackRing(look: { crown?: string }, k: BossKit, taper: Taper): THREE.Group | null {
  const crown = look.crown as Crown, g = new THREE.Group();
  if (crown !== 'serpent') halo(g, k, 0.044, 0.06, 3200);   // the drums and the shards float: glyphs, not solids
  if (crown === 'tempest' || crown === 'solar') {
    // iron-bound drums on a heavy arch: dark lacquer, hide heads, iron rims and studs, a tomoe of light
    const archR = 0.46;
    mesh(new THREE.TorusGeometry(archR, 0.024, 8, 36, Math.PI * 1.18), k.metal, g, 0, 0.06, -0.25).rotation.z = -Math.PI * 0.09;
    for (let i = 0; i < 6; i++) {
      const a = -0.14 + (i / 5) * (Math.PI + 0.28);
      const d = grp(g, Math.cos(a) * archR, 0.06 + Math.sin(a) * archR, -0.25);
      d.rotation.z = a - Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.086, 0.09, 0.08, 16), k.armor, d).rotation.x = Math.PI / 2;
      for (const z of [0.041, -0.041]) {
        mesh(new THREE.CircleGeometry(0.078, 16), k.leather, d, 0, 0, z).rotation.y = z < 0 ? Math.PI : 0;
        mesh(new THREE.TorusGeometry(0.086, 0.011, 5, 16), k.metal, d, 0, 0, z);
      }
      for (let j = 0; j < 8; j++) {
        const b = j / 8 * TAU;
        mesh(new THREE.SphereGeometry(0.008, 5, 4), k.metal, d, Math.cos(b) * 0.09, Math.sin(b) * 0.09, 0);
      }
      mesh(new THREE.RingGeometry(0.022, 0.03, 12, 1, 0, Math.PI * 1.4), k.glow, d, 0, 0, 0.043);
    }
    return g;
  }
  if (crown === 'serpent') {
    // four serpent necks rising from the back and over the shoulders, each with a wedge head and lit eyes
    const necks: [number, number][] = [[-0.16, 0.9], [-0.06, 1.05], [0.06, 1.05], [0.16, 0.9]];
    for (const [x, h] of necks) {
      const s = Math.sign(x), end: XYZ = [x * 2.3, 0.38 * h, 0.06];
      const neck: XYZ[] = [[x * 0.6, -0.1, -0.2], [x * 1.3, 0.12 * h, -0.36], [x * 2.0, 0.34 * h, -0.24], end];
      g.add(mesh(taper(neck, 0.055, 0.032), k.lames ?? k.armor));
      // a ridge of small fins down each neck
      const spineCurve = new THREE.CatmullRomCurve3(neck.map(q => new THREE.Vector3(...q)));
      for (let i = 1; i < 5; i++) {
        const t = i / 5, p = spineCurve.getPointAt(t);
        spike(g, k.metal, p.x, p.y + 0.04 - t * 0.008, p.z - 0.03, 0, 0.05 - t * 0.012, 0.012, 4).rotation.x = -0.6;
      }
      const head = grp(g, end[0], end[1], end[2] + 0.02);
      head.rotation.set(0.35, s * 0.25, 0);
      mesh(new THREE.SphereGeometry(1, 10, 7), k.armor, head, 0, 0, 0.03).scale.set(0.04, 0.03, 0.07);
      mesh(new THREE.ConeGeometry(0.03, 0.09, 6), k.metal, head, 0, -0.012, 0.09).rotation.x = Math.PI / 2;
      for (const e of [-1, 1]) {
        mesh(new THREE.SphereGeometry(0.008, 6, 4), k.glow, head, e * 0.028, 0.012, 0.06);
        spike(head, k.bone, e * 0.022, 0.02, 0.0, -e * 0.5, 0.05, 0.008, 4).rotation.x = -0.9;
      }
    }
    return g;
  }
  if (crown === 'voidNeon') {
    // a ring of obsidian shards hanging behind the shoulders, each with a sliver of light in its core
    for (let i = 0; i < 11; i++) {
      const a = -0.25 + (i / 10) * (Math.PI + 0.5), r = 0.44 + (i % 2) * 0.05;
      const sh = grp(g, Math.cos(a) * r, 0.06 + Math.sin(a) * r, -0.26);
      sh.rotation.z = a - Math.PI / 2;
      mesh(new THREE.OctahedronGeometry(1, 0), k.armor, sh).scale.set(0.035, 0.11 + (i % 3) * 0.02, 0.022);
      mesh(new THREE.BoxGeometry(0.004, 0.12, 0.004), k.glow, sh, 0, 0, 0.012);
    }
    return g;
  }
  return null;
}
