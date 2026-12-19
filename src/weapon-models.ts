import type { Weapon } from './weapons';
import { holdTempleRelic } from './temple-relic-model';
import type { TempleElement } from './temple-trials';
import { sculptStock } from './arsenal-art';
import { shidenSword } from './shiden-costume';
import { shidenBlade } from './shiden-relics';
import { wetzermonSword } from './wezaemon-art';
import { dawnModel, disposeDawn } from './dawn-art';
import type { Design } from './dawn-catalogue';
import * as THREE from 'three';
import { BLADE_PROFILE, CLEAVER_PROFILE, DUAL_PROFILE, MAT, ODACHI_PROFILE, RAPIER_PROFILE, bladeGeometry, grp, mesh, type BladeProfile } from './samurai';
import type { Avatar, WeaponForm } from './types';
import { createBladeLooks, type BladeLook } from './blade-looks';
import { createMangaSwords, type MangaBlade } from './manga-swords';
import { heroBladeModel } from './hero-blade-art';
import type { Sigil } from './hero-blades';
import { legendModel } from './legendary-art';
import type { Legend } from './legendary';
import { ACTOR_LAYER } from './ascii';
import { createJinBlades } from './jin-blades';
import { FORGE, grip, habaki, koshirae, tsuba, turned, type KoshiraeOpts } from './weapon-forge';

export const BLADE_LAYOUT: Record<WeaponForm, { base: number; width: number; profile: BladeProfile }> = {
  katana: { base: BLADE_PROFILE.base, width: 1, profile: BLADE_PROFILE },
  spear: { base: 0.91, width: 2.3, profile: BLADE_PROFILE },
  broad: { base: 0.19, width: 4.25, profile: BLADE_PROFILE },
  // the twin blades carry their own curved, broad-bellied shape (DUAL_PROFILE) at full size
  dual: { base: 0.113, width: 1, profile: DUAL_PROFILE },
  // the staff has no blade: its upper half (the striking end, with the bronze cap) carries the trail and sparks
  staff: { base: 0.3, width: 1, profile: BLADE_PROFILE },
  // great odachi: long sweeping curved blade, medium-wide
  odachi: { base: 0.19, width: 1.95, profile: ODACHI_PROFILE },
  // fencing rapier: ultra-slim straight needle blade
  rapier: { base: 0.145, width: 0.72, profile: RAPIER_PROFILE },
  // colossal zanbato / cleaver: massive wide heavy slab blade, wider than the mandoble
  cleaver: { base: 0.20, width: 3.1, profile: CLEAVER_PROFILE }
};

export function createWeaponModels(sam: Pick<Avatar, 'katana' | 'offhand'>, steel: THREE.MeshStandardMaterial) {
  const katanaParts = [...sam.katana.children];
  const katana = grp(sam.katana);
  katana.name = 'katana-model';
  katana.add(...katanaParts);
  const katanaBlade = katana.children.find(o => (o as THREE.Mesh).geometry?.attributes.forge) as THREE.Mesh;
  katanaBlade.material = steel;
  katanaBlade.name = 'katana-blade';
  // the rig's plain hilt gives way to a full koshirae: indigo ito over rayskin, a mokkō tsuba pierced
  // with a crescent moon, shakudō fittings with gilt bands and menuki, a filed brass habaki
  for (const part of katanaParts) if (part !== katanaBlade) part.visible = false;
  const half = (p: BladeProfile, k: number) => p.width * k / 2;
  // habaki per form, scaled with the weapon's own width (BLADE_LAYOUT × widthMult)
  const habakis: Partial<Record<WeaponForm, THREE.Object3D[]>> = {};
  const fit = (form: WeaponForm, group: THREE.Group, o: KoshiraeOpts) => {
    const k = koshirae(group, o);
    (habakis[form] ??= []).push(k.getObjectByName('habaki')!);
    return k;
  };
  fit('katana', katana, {
    grip: [-0.136, 0.127], r: 0.0165, ito: 0x1c2442,
    tsuba: { z: 0.137, r: 0.043, style: 'mokko', oval: 0.9, openwork: 'moon' },
    blade: { halfW: half(BLADE_PROFILE, 1), halfT: 0.0042, habakiEnd: BLADE_PROFILE.base + 0.021 }
  });

  /** a turned rod along z from a to b; its texture repeats every `tile` metres along it */
  function cylinder(group: THREE.Group, a: number, b: number, front: number, rear: number, material: THREE.Material, sides = 18, tile = 0.12) {
    const g = new THREE.CylinderGeometry(front, rear, b - a, sides);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * (b - a) / tile);
    mesh(g, material, group, 0, 0, (a + b) / 2).rotation.x = Math.PI / 2;
  }
  const iron = FORGE.iron(), brass = FORGE.brass(), gold = FORGE.gold();
  const leather = FORGE.spiral(0x4a2c1c);
  const spear = grp(sam.katana);
  spear.name = 'spear-model';
  // lacquered ash shaft, an indigo wrap where the hands go, brass bands, a patinated iron butt and collar
  cylinder(spear, -1.05, 0.92, 0.019, 0.025, FORGE.wood(0x5a2a1c), 18, 0.3);
  cylinder(spear, -1.06, -0.975, 0.024, 0.018, iron, 18, 0.05);
  grip(spear, -0.13, 0.46, 0.0262, FORGE.ito(0x1c2442), 1, 14);
  for (const z of [-0.13, 0.47, 0.72, 0.79, 0.87]) cylinder(spear, z, z + 0.023, 0.028, 0.028, brass, 18, 0.03);
  cylinder(spear, 0.885, 0.935, 0.022, 0.034, iron, 12, 0.05);
  habaki(spear, 0.928, 0.935 + 0.024, 0.031 * 2.3 * 0.21 + 0.004, 0.0068, 0);
  (habakis.spear ??= []).push(spear.children[spear.children.length - 1]);
  const spearBlade = mesh(bladeGeometry('spear'), steel, spear);
  spearBlade.name = 'spearhead';

  const broad = grp(sam.katana);
  broad.name = 'broad-model';
  // leather-wrapped grip under silk cord bindings, an iron pommel with a gilt band, a heavy square guard
  grip(broad, -0.186, 0.15, 0.024, leather, 1, 9);
  turned(broad, -0.212, -0.177, [[0.0001, 0], [0.02, 0.05], [0.031, 0.35], [0.033, 0.75], [0.027, 1]], iron, 1);
  turned(broad, -0.2, -0.193, [[0.0335, 0], [0.034, 0.5], [0.0335, 1]], gold, 1);
  for (const z of [-0.142, -0.075, -0.008, 0.059, 0.126]) {
    const bind = mesh(new THREE.TorusGeometry(0.0235, 0.0045, 6, 16), MAT.cord, broad, 0, 0, z);
    bind.rotation.y = 0.25;
  }
  tsuba(broad, { z: 0.157, r: 0.088, style: 'kaku', oval: 0.58, thick: 0.011, openwork: 'none', blade: [half(BLADE_PROFILE, 4.25), 0.0042 * 1.9] });
  habaki(broad, 0.165, 0.215, half(BLADE_PROFILE, 4.25) * 1.06, 0.0042 * 1.9 * 1.5 + 0.0012);
  (habakis.broad ??= []).push(broad.children[broad.children.length - 1]);
  const broadBlade = mesh(bladeGeometry('broad'), steel, broad);
  broadBlade.name = 'broad-blade';

  function shortSword(parent: THREE.Object3D, name: string) {
    const group = grp(parent);
    group.name = name;
    // a wakizashi's koshirae, matched to the long sword's
    fit('dual', group, {
      grip: [-0.097, 0.078], r: 0.0158, ito: 0x1c2442,
      tsuba: { z: 0.0865, r: 0.037, style: 'maru', oval: 0.9, openwork: 'petals' },
      blade: { halfW: half(DUAL_PROFILE, 1), halfT: 0.0042, habakiEnd: BLADE_LAYOUT.dual.base + 0.017 }
    });
    const blade = mesh(bladeGeometry('dual'), steel, group);
    blade.name = 'short-blade';
    return { group, blade };
  }
  // the sōhei's staff, held in the middle: the right hand at z = 0, the left hand further up the shaft.
  // Oak with bronze caps and bindings; the upper cap (in the glowing steel material) is the striking end,
  // crowned by the shakujō's ring and its six loose rings.
  const staff = grp(sam.katana);
  staff.name = 'staff-model';
  cylinder(staff, -0.78, 0.9, 0.021, 0.021, FORGE.wood(0x7a4c2c, false), 18, 0.32);
  for (const z of [-0.1, 0.33]) grip(staff, z, z + 0.11, 0.0235, leather, 1, 4);
  for (const z of [-0.12, 0.0, 0.43]) cylinder(staff, z, z + 0.012, 0.025, 0.025, MAT.cord);
  cylinder(staff, -0.83, -0.76, 0.024, 0.026, steel, 10);                         // ferrule at the butt
  cylinder(staff, 0.86, 0.95, 0.026, 0.024, steel, 10);                           // cap at the head
  const head = grp(staff, 0, 0, 1.03);
  const loop = mesh(new THREE.TorusGeometry(0.075, 0.009, 8, 32), steel, head);
  loop.rotation.y = Math.PI / 2; loop.scale.y = 1.25;
  mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.19, 8), steel, head).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1, k = i % 3;
    const ring = mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 16), steel, head, 0, side * (0.083 - k * 0.006), -0.035 + k * 0.035);
    ring.rotation.set(0.4 * side, 0, 0.2 * k);
  }
  head.name = 'staff-head';

  const shortR = shortSword(sam.katana, 'short-sword-right');
  const shortL = shortSword(sam.offhand, 'short-sword-left');

  // ---- odachi: a long two-handed tsuka, a large aoi tsuba pierced with petals, a sweeping grooved blade
  const odachi = grp(sam.katana);
  odachi.name = 'odachi-model';
  fit('odachi', odachi, {
    grip: [-0.272, 0.147], r: 0.0195, ito: 0x16161c,
    tsuba: { z: 0.158, r: 0.058, style: 'aoi', oval: 0.88, thick: 0.007, openwork: 'petals' },
    blade: { halfW: half(ODACHI_PROFILE, BLADE_LAYOUT.odachi.width), halfT: 0.0042 * 1.35, habakiEnd: BLADE_LAYOUT.odachi.base + 0.026 }
  });
  const odachiBlade = mesh(bladeGeometry('odachi'), steel, odachi);
  odachiBlade.name = 'odachi-blade';

  // ---- rapier: silver-wire grip, gilt pommel, swept cup and knuckle bow, razor-slim needle blade
  const rapier = grp(sam.katana);
  rapier.name = 'rapier-model';
  grip(rapier, -0.125, 0.105, 0.0145, FORGE.spiral(0xc9d2de, true), 1, 12);
  for (const z of [-0.125, 0.098]) cylinder(rapier, z, z + 0.007, 0.0165, 0.0165, gold, 16, 0.02);
  turned(rapier, -0.162, -0.124, [[0.0001, 0], [0.012, 0.06], [0.021, 0.4], [0.02, 0.7], [0.009, 0.92], [0.011, 1]], gold, 1);
  const rapierCup = mesh(new THREE.SphereGeometry(0.052, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), gold, rapier, 0, 0, 0.132);
  rapierCup.rotation.x = -Math.PI / 2;
  const rapierBar = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.19, 10), gold, rapier, 0, 0, 0.122);
  rapierBar.rotation.z = 0;
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.0075, 12, 8), gold, rapier, 0, s * 0.095, 0.122);
  const rapierBow = mesh(new THREE.TorusGeometry(0.088, 0.0045, 8, 28, Math.PI), gold, rapier, 0, -0.022, -0.015);
  rapierBow.rotation.set(0, Math.PI / 2, Math.PI / 2);
  habaki(rapier, 0.128, 0.152, half(RAPIER_PROFILE, BLADE_LAYOUT.rapier.width) * 1.3, 0.0042 * 0.85 * 1.6 + 0.001);
  (habakis.rapier ??= []).push(rapier.children[rapier.children.length - 1]);
  const rapierBlade = mesh(bladeGeometry('rapier'), steel, rapier);
  rapierBlade.name = 'rapier-blade';

  // ---- cleaver (zanbato): massive leather-and-cord handle, pommel ring, heavy iron collar, colossal wide blade
  const cleaver = grp(sam.katana);
  cleaver.name = 'cleaver-model';
  grip(cleaver, -0.23, 0.155, 0.026, leather, 1, 10);
  const cleaverRing = mesh(new THREE.TorusGeometry(0.032, 0.0075, 10, 24), iron, cleaver, 0, 0, -0.258);
  cleaverRing.rotation.y = Math.PI / 2;
  turned(cleaver, -0.245, -0.205, [[0.031, 0], [0.034, 0.3], [0.034, 0.7], [0.029, 1]], iron, 1);
  for (const z of [-0.18, -0.11, -0.04, 0.03, 0.10]) {
    const bind = mesh(new THREE.TorusGeometry(0.026, 0.0055, 6, 16), MAT.cord, cleaver, 0, 0, z);
    bind.rotation.y = 0.3;
  }
  const collar = new THREE.BoxGeometry(0.056, 0.16, 0.036, 1, 1, 1);
  mesh(collar, iron, cleaver, 0, 0, 0.165);
  for (const y of [-0.068, 0.068]) mesh(new THREE.SphereGeometry(0.006, 10, 8), gold, cleaver, 0.029, y, 0.165).scale.x = 0.5;
  habaki(cleaver, 0.183, 0.228, half(CLEAVER_PROFILE, BLADE_LAYOUT.cleaver.width) * 1.04, 0.0042 * 2.35 * 1.5 + 0.0012);
  (habakis.cleaver ??= []).push(cleaver.children[cleaver.children.length - 1]);
  const cleaverBlade = mesh(bladeGeometry('cleaver'), steel, cleaver);
  cleaverBlade.name = 'cleaver-blade';

  const rose = steel.clone();
  rose.color.set(0xff76c0);
  rose.emissive.set(0xff1877);
  const models = { katana, spear, broad, dual: shortR.group, staff, odachi, rapier, cleaver };
  const blades: Record<WeaponForm, THREE.Object3D[]> = {
    katana: [katanaBlade], spear: [spearBlade], broad: [broadBlade], dual: [shortR.blade, shortL.blade], staff: [],
    odachi: [odachiBlade], rapier: [rapierBlade], cleaver: [cleaverBlade]
  };
  for (const model of [spear, broad, shortR.group, shortL.group, staff, odachi, rapier, cleaver]) model.traverse(o => {
    if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  // the jian, the dao and the hwandu ride in the katana's slot (blade-looks.ts);
  // bespoke Japanese manga broadswords ride in broad / cleaver slots (manga-swords.ts)
  const showLook = createBladeLooks(sam.katana, steel);
  const showManga = createMangaSwords(sam.katana, steel);
  const showJin = createJinBlades(sam.katana, sam.offhand, ACTOR_LAYER);
  const thickness: Partial<Record<WeaponForm, number>> = { broad: 1.9, odachi: 1.35, rapier: 0.85, cleaver: 2.35 };
  const right = grp(sam.katana), left = grp(sam.offhand);
  let current: Legend | Sigil | undefined;
  function showSpecial(legend?: Legend, sigil?: Sigil, dual = false) {
    if (current === (legend ?? sigil)) return;
    current = legend ?? sigil;
    right.clear();
    left.clear();
    if (!current) return;
    const attach = (parent: THREE.Object3D, model: THREE.Group) => {
      model.traverse(o => { if (!o.userData.bladeAura) o.layers.enable(ACTOR_LAYER); });
      parent.add(model);
    };
    if (sigil) {
      attach(right, heroBladeModel(sigil));
      if (dual) attach(left, heroBladeModel(sigil, true));
    } else if (legend) {
      const model = legendModel(legend);
      attach(right, model);
      if (dual) attach(left, model.clone());
    }
  }
  let crafted: THREE.Group | undefined, twin: THREE.Group | undefined, selected = '';
  function showCrafted(d?: Design) {
    const key = d ? [d.family.id,d.core.id,d.rune].join('.') : '';
    if (selected === key) return;
    if (crafted) { crafted.removeFromParent(); disposeDawn(crafted); crafted = undefined; }
    twin?.removeFromParent(); twin = undefined;
    selected = key;
    sam.katana.userData.dawnFamily = d?.family.id;
    if (!d) return;
    crafted = dawnModel(d);
    crafted.traverse(o => o.layers.enable(ACTOR_LAYER));
    sam.katana.add(crafted);
    crafted.userData.dawn = true;
    if (d.family.form === 'dual') {
      twin = crafted.clone();
      sam.offhand.add(twin);
    }
  }
  // Only the equipped pair owns geometry. The texture dies are shared across the catalogue.
  let stock: Weapon | undefined;
  const equipped: THREE.Group[] = [];
  function showStock(w?: Weapon) {
    if (stock === w) return;
    for (const model of equipped) {
      model.removeFromParent();
      const materials = new Set<THREE.Material>();
      for (const part of model.children as THREE.Mesh[]) {
        part.geometry.dispose();
        materials.add(part.material as THREE.Material);
      }
      for (const m of materials) m.dispose();
    }
    equipped.length = 0;
    stock = w;
    // Xiákè's single swords carry a matching second blade, hidden until J/L.
    const sidearm = w?.cls === 'xia' && (!w.form || w.form === 'katana' || w.form === 'odachi');
    sam.offhand.userData.xiaSidearm = sidearm;
    if (!w) return;
    for (const hand of w.form === 'dual' || sidearm ? [sam.katana, sam.offhand] : [sam.katana]) {
      const model = sculptStock(w, hand === sam.offhand);
      model.traverse(o => o.layers.enable(ACTOR_LAYER));
      hand.add(model);
      equipped.push(model);
    }
  }
  const guardianBlades: Partial<Record<'thunder' | 'eclipse' | 'shiden', THREE.Group>> = {};
  return (form: WeaponForm, length: number, look?: BladeLook, widthMult = 1, manga?: MangaBlade, jinBlade = false, legend?: Legend, aurora = false, sigil?: Sigil, design?: Design, wetzermon?: 'thunder' | 'eclipse' | 'shiden', stockWeapon?: Weapon, temple?: TempleElement) => {
    holdTempleRelic(sam.katana, temple);
    showStock(stockWeapon);
    if (wetzermon && !guardianBlades[wetzermon]) {
      const model = wetzermon === 'shiden' ? katana.clone() : wetzermonSword(wetzermon === 'eclipse');
      if (wetzermon === 'shiden') {
        const blade = model.getObjectByName('katana-blade')!;
        blade.scale.set(1, 1, length);
        blade.position.z = BLADE_PROFILE.base * (1 - length);
        shidenSword(model, new THREE.MeshStandardMaterial({ metalness: .6, emissive: shidenBlade.glow }), shidenBlade.glow);
        model.name = shidenBlade.id;
        model.visible = true;
      }
      model.traverse(o => o.layers.enable(ACTOR_LAYER));
      sam.katana.add(model);
      guardianBlades[wetzermon] = model;
    }
    for (const key of ['thunder', 'eclipse', 'shiden'] as const) {
      const blade = guardianBlades[key];
      if (blade) blade.visible = key === wetzermon;
    }
    showCrafted(design);
    showSpecial(legend, sigil, form === 'dual');
    shortL.blade.material = aurora ? rose : steel;
    for (const key of Object.keys(models) as WeaponForm[]) {
      models[key].visible = !temple && !stockWeapon && !wetzermon && !design && key === form && !(form === 'katana' && look) && !manga && !jinBlade && !legend && !sigil;
    }
    showLook(!stockWeapon && form === 'katana' && !manga ? look : undefined, length);
    showManga(manga, length, widthMult);
    showJin(jinBlade && !sigil, form === 'dual', length, widthMult);
    // a longer staff: the shaft and its head stretch with the weapon's length
    if (form === 'staff') staff.scale.set(1, 1, length / 0.9);
    sam.offhand.visible = form === 'dual';
    shortL.group.visible = !stockWeapon && !design && form === 'dual' && !jinBlade && !legend && !sigil;
    if (temple || stockWeapon || wetzermon || design || manga || jinBlade || legend || sigil) return;
    const layout = BLADE_LAYOUT[form];
    const tx = thickness[form] ?? 1;
    for (const blade of blades[form]) {
      const span = aurora && blade === shortL.blade ? length * 0.56 : length;
      blade.scale.set(tx, layout.width * widthMult, span);
      blade.position.z = layout.base - BLADE_PROFILE.base * span;
    }
    for (const collar of habakis[form] ?? []) collar.scale.y = widthMult;
  };
}
