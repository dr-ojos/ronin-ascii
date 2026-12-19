// A second, independent instance of the fallen boss. Never tint the costume cache or register
// the ally with the hostile AI, warning circles, lights or reward system.
import * as THREE from 'three';
import { rigGltf } from './assets';
import { KINDS, proceduralOni } from './enemies';
import { createOniWarrior } from './rig';
import { lycaonRig } from './lycaon-art';
import { predatorMotion } from './lycaon';
import { createIron, isIron } from './iron';
import { createHunterModel } from './hunter-model';
import { finalizeCompanionRoot, type CompanionModel } from './companion-models';
import { glyphShader } from './surface-glyphs';
import { eligibleShadow, shadowColor } from './shadow-bonds';
import { shidenShadowTone } from './shadow-shiden-palette';
import { shadowShells, addShadowShells, shadowPlumes } from './shadow-fire';
import { summonSeal } from './summon-seal';
import { companionMist } from './companion-shadow';
import { state } from './state';
import { spray } from './particles';
import type { EnemyKind, EnemyAnimStyle } from './types';

/** fingers, toes and twist helpers would crowd the embers into the hands and feet */
const SMALL_BONE = /finger|thumb|index|middle|ring|pinky|toe|twist|end|_ik|ik_/i;

export function createShadowModel(kind: EnemyKind): CompanionModel {
  if (kind === 'lycaon') return lunarShadow();
  const def = KINDS[kind];
  if (!def.look || !eligibleShadow(kind, def)) throw new Error('Jefe sin sombra');
  const glow = shadowColor(kind);
  const crimson = kind === 'shidenCarmesi';
  const edge = crimson ? shidenShadowTone(kind).core : kind === 'ironMaldito' ? 0xffca6c : 0xb8ffff;
  const look = { ...def.look, big: def.heavy, tint: 0x03060c, mask: 0x081426, eye: glow, neonTrim: glow, shadowBond: true };
  const bespoke = !!def.human?.shiden || isIron(kind);
  const human = def.human?.shiden
    ? { ...def.human, shiden: { ribbon: crimson ? def.human.shiden.ribbon : 0x00a6cd, crimson } }
    : def.human;
  const actor = isIron(kind) ? createIron(kind) : !rigGltf ? null : human
    ? createHunterModel(rigGltf, human, look, glow)
    : createOniWarrior(rigGltf, look);
  const root = (actor?.root as THREE.Group | undefined) ?? proceduralOni({ ...def, look, maskC: look.mask }).g;
  if (actor) actor.ring.visible = false;
  root.name = 'Sombra · ' + def.name;

  const light = { value: 1 }, flash = { value: 0 };
  const trim = new THREE.MeshBasicMaterial({ color: glow, toneMapped: false, side: THREE.DoubleSide });
  const ink = new Map<string, THREE.MeshStandardMaterial>();
  // A view-dependent edge runs over the animated normals, including skin and cloth.
  // Iron and Shiden keep their etched plate surfaces in both views.
  const darkened = new Set<THREE.Material>();
  function surface(m: THREE.Material) {
    if (!bespoke && (m instanceof THREE.MeshBasicMaterial ||
      (m instanceof THREE.MeshStandardMaterial && m.emissive.g * m.emissiveIntensity > .38))) return trim;
    if (bespoke) {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;
      if (darkened.has(m)) return m;
      darkened.add(m);
      m.color.multiplyScalar(.65);
      return m;
    }
    const yUp = !!m.userData.glyphYUp;
    const key = m.side + '/' + yUp;
    let mat = ink.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: 0x111d30, roughness: .88, side: m.side });
      mat.customProgramCacheKey = () => 'umbra|' + key + '|' + !!def.human;
      mat.onBeforeCompile = sh => {
        sh.uniforms.uShadowPulse = light;
        sh.uniforms.uShadowFlash = flash;
        sh.fragmentShader = 'uniform float uShadowPulse, uShadowFlash;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
          float facing = abs(dot(normal, normalize(vViewPosition)));
          float edge = 1.0 - smoothstep(.04, .35, facing);
          vec3 midnight = vec3(.001,.002,.005) + min(outgoingLight, vec3(.008,.018,.036)) * .5;
          outgoingLight = midnight + vec3(0.,.82,1.) * uShadowPulse * (edge + .055 * pow(1.0-facing, 2.0));
          outgoingLight += vec3(.12,.46,.64) * uShadowFlash;
          #include <opaque_fragment>`);
        glyphShader(sh, 1, { rest: false, in3d: !!def.human, yUp, fine: false, luminous: false });
      };
      ink.set(key, mat);
    }
    return mat;
  }
  const palette = { glow: new THREE.Color(glow), edge: new THREE.Color(edge) };
  const { outline, fire, fireTime, fireGain } = shadowShells(false, crimson || kind === 'ironMaldito' ? palette : undefined);
  const shells: THREE.Mesh[] = [];
  root.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh) || o === actor?.ring || o.material instanceof THREE.ShaderMaterial) return;
    if (o.material.transparent && o.material.alphaMap) return;
    o.material = Array.isArray(o.material) ? o.material.map(surface) : surface(o.material);
    if (o.material !== trim && o.material.side !== THREE.DoubleSide && o.geometry.attributes.normal && (o instanceof THREE.SkinnedMesh || o.geometry.attributes.position.count > 350))
      shells.push(o);
  });
  const hpBarY = isIron(kind) ? 2.72 : 2.43;
  const ui = finalizeCompanionRoot(root, glow, hpBarY, .98);
  addShadowShells(shells, outline, fire);
  // The fire sheds ASCII embers from the limbs (or, on a procedural body, from its silhouette).
  const bones: THREE.Bone[] = [];
  root.traverse(o => { if ((o as THREE.Bone).isBone && !SMALL_BONE.test(o.name)) bones.push(o as THREE.Bone); });
  // The bespoke models already carry their own flames.
  const plumes = bespoke && actor ? undefined : shadowPlumes(root, bones, fireTime, fireGain, crimson ? 'crimson' : 'cyan');
  const mist = companionMist(root, .58, 2.05);
  let embers = 0;
  const at = new THREE.Vector3();
  function shedEmbers(dt: number, rate: number) {
    if (!root.parent || !root.visible) return;
    embers += dt * rate;
    const s = root.scale.y;
    while (embers >= 1) {
      embers--;
      const a = Math.random() * Math.PI * 2;
      if (bones.length) {
        // a bone sits inside the body: push the ember out past the silhouette so it is not hidden
        bones[Math.floor(Math.random() * bones.length)].getWorldPosition(at);
        const out = (.2 + Math.random() * .14) * s;
        at.x += Math.sin(a) * out;
        at.z += Math.cos(a) * out;
      } else at.set(Math.sin(a) * .42 * s, (.15 + Math.random() * 1.9) * s, Math.cos(a) * .42 * s).add(root.position);
      const glyph = Math.random() < .72 ? 'flame' : 'vapor';
      spray(bespoke ? 'plasma' : glyph, at, glow, 1, .55, (glyph === 'flame' ? .16 : .12) * Math.min(1.25, s), {
        gravity: -3.4, life: 1.05, drag: .93, flutter: .45, jitter: .16 * s, lift: 1.4, color2: edge, noFloor: true
      });
    }
  }
  const seal = summonSeal(root, ui.ring, 1.65, 1);
  let age = 0, motion = 0;

  const w = look.weapon;
  const style: EnemyAnimStyle = w === 'staff' || w === 'bow' ? 'cast'
    : w === 'scythe' || w === 'sword' || w === 'spear' ? 'sweep' : 'overhead';
  return {
    root, ...ui, hpBarY,
    setFlash(v) { flash.value = v; actor?.setFlash(v); },
    update(dt, o) {
      age += dt;
      const wind = o.state === 'windup', strike = o.state === 'strike';
      const surge = seal.update(age, wind);
      light.value = 1 + .16 * Math.sin(age * 3) + surge * 2 + (wind || strike ? .9 : 0);
      fireTime.value = age % 1000;
      fireGain.value = .9 + .12 * Math.sin(age * 5.3) + surge * 1.1 + (wind ? .35 : strike ? .55 : 0);
      mist.update(o, age, palette, fireGain.value);
      if (state.viewMode !== 'hybrid') shedEmbers(dt, 55 + surge * 70 + (wind || strike ? 30 : 0) + o.moving * 10);
      motion = THREE.MathUtils.damp(motion, o.moving, 10, dt);
      root.updateMatrixWorld(true);
      if (actor) actor.update(dt, {
        moving: motion, speed: motion * o.speed, state: wind ? 'windup' : strike ? 'strike' : 'idle',
        progress: o.attackProg, style: o.technique?.style ?? style, move: o.technique?.move, fighting: wind || strike, air: o.air, look: THREE.MathUtils.clamp((o.turnRate ?? 0) * .04, -.4, .4)
      });
      else root.rotation.x = wind ? -.28 : strike ? .35 : 0;
      plumes?.update();
    },
    dispose() {
      actor?.dispose?.();
      ui.disposeUi();
      seal.dispose();
      plumes?.dispose();
      mist.dispose();
      trim.dispose();
      outline.dispose();
      fire.dispose();
      ink.forEach(m => m.dispose());
    }
  };
}


// Keep the king's crown, fur and articulated gait. His hostile AI and veil never join the party.
function lunarShadow(): CompanionModel {
  const rig = lycaonRig(), actor = predatorMotion(rig), { root } = actor;
  const glow = shadowColor('lycaon'), palette = { glow: new THREE.Color(glow), edge: new THREE.Color(0xbeffff) };
  root.name = 'Sombra · Lycaon';
  rig.coat.mat.color.setHex(0x597291);
  rig.steel.color.setHex(0x7393ab);
  rig.corona.color.copy(palette.glow);
  rig.fire.vertexColors = false;
  const hpBarY = 2.68, ui = finalizeCompanionRoot(root, glow, hpBarY, 1.15);
  const mist = companionMist(root, .87, 1.62);
  const seal = summonSeal(root, ui.ring, 1.65, 1);
  let age = 0;
  return {
    ...ui, root, hpBarY, setFlash: actor.setFlash,
    update(dt, o) {
      age += dt;
      const wind = o.state === 'windup';
      actor.update(dt, {
        state: o.state === 'dive' ? 'idle' : o.state, moving: o.moving, speed: o.speed,
        progress: o.attackProg, move: o.technique?.move,
        look: THREE.MathUtils.clamp((o.turnRate ?? 0) * .03, -.3, .3)
      });
      const energy = .8 + seal.update(age, wind) + (wind ? .7 : .12 * Math.sin(4 * age));
      rig.coat.rim.value.copy(palette.glow).multiplyScalar(energy);
      rig.fire.color.copy(palette.glow).multiplyScalar(1.1 + energy);
      mist.update(o, age, palette, energy);
    },
    dispose() {
      seal.dispose();
      mist.dispose();
      ui.disposeUi();
      root.remove(ui.hpBarGroup, ui.ring);
      actor.dispose();
    }
  };
}
