import * as THREE from 'three';
import { provoke, staggerEnemy } from './enemy-ai';
import { canTargetEnemy, enemies } from './enemies';
import { preserveInk, strokeMaterial } from './technique-finish';
import { corolla } from './technique-shapes';
import { GALE_RANGE, GALE_TIME, galeSurges, galeContact, galeFront, galeWidth } from './gale';
import { fragments } from './technique-art';
import { impactRing } from './fx';
import { CLS, markCombatFx, tagMat } from './materials';
import { scene } from './renderer';
import { addLight, removeLights, type LightAnchor } from './lights';
import { panOf, sfx } from './sfx';
import { player, state } from './state';
import { surfaceY } from './structures';
import { TECHNIQUES, type WaveTechniqueId } from './techniques';
import type { Enemy } from './types';
import { dmgMult } from './upgrades';
import { makeRibbon, releaseRibbon, paintRibbon } from './special-ribbons';
import { specialDamage } from './special-damage';
import { flare } from './flare';
import { impactFlash } from './cinematic';
import { spray } from './particles';
import {
  addVfxProp, bellSealTex, fireSealTex, makeAcousticWaveMat, makeFireRingGroundMat, makeFireRingWallMat, makeFireTongueMat,
  makePetalVortexMat, makeShockRingMat, makeWaterGroundMat, makeWaterSplashPlumeMat,
  makeWaterWaveBodyMat, makeWindGaleMat, petalSkinTex, sakuraSealTex, spawnFireRingIgnition, spawnGroundSeal,
  spawnPhantomBell, spawnWaterSplashCrown, spawnWindGaleBurst, tideSealTex,
} from './vfx-art';

const WAVES = {
  viento: { range: GALE_RANGE, time: GALE_TIME, damage: 7.5, stagger: 0.75, knock: 5, halfArc: 0 },
  fuego: { range: 10, time: 0.85, damage: 8, stagger: 1.15, knock: 11, halfArc: Math.PI },
  agua: { range: 12, time: 0.8, damage: 5, stagger: 1.3, knock: 6, halfArc: Math.PI / 3 },
  // the temple bell: a ring of sound all round you that dazes longer than anything else
  campana: { range: 11, time: 0.7, damage: 4.5, stagger: 2.4, knock: 9, halfArc: Math.PI },
  // the hwarang's storm of petals: a whirling ring that wounds, dazes and heals him for every oni it touches
  petalos: { range: 10, time: 1.05, damage: 6, stagger: 1.1, knock: 7, halfArc: Math.PI },
} as const;
/** the techniques that strike in three surges, each from wherever the hero stands when it breaks:
 *  when each one starts, its share of the damage and how big it looks (the last is the finale) */
const SURGES: Partial<Record<WaveTechniqueId, { delay: number; power: number; scale: number }[]>> = {
  viento: galeSurges,
  fuego: [{ delay: 0, power: 1, scale: 1 }, { delay: 0.62, power: 0.65, scale: 0.9 }, { delay: 1.24, power: 0.8, scale: 1.22 }],
  petalos: [{ delay: 0, power: 1, scale: 1 }, { delay: 0.6, power: 0.65, scale: 0.92 }, { delay: 1.2, power: 0.8, scale: 1.18 }],
};
/** waves that run out all round you, not ahead */
const ROUND = (id: WaveTechniqueId) => id === 'fuego' || id === 'campana' || id === 'petalos';
const FADE = 0.45;
const FIRE_FADE = 0.85;
const FIRE_SEGMENTS = 96;
const FIRE_WALL_ROWS = 6;
const FIRE_GROUND_ROWS = 4;
const FIRE_TONGUES = 48;

const WATER_FADE = 0.7;
const WATER_SEGMENTS = 64;
const WATER_WALL_ROWS = 12;
const WATER_GROUND_ROWS = 5;
const WATER_PLUMES = 22;

const WIND_SEGMENTS = 56;
const WIND_ROWS = 8;
const WIND_SWIRLS = 16;

const BELL_SEGMENTS = 72;
const BELL_ROWS = 5;

const PETAL_FADE = 0.7;
const PETAL_SEGMENTS = 80;
const PETAL_ROWS = 6;
const PETAL_COUNT = 120;
const SAKURA = corolla(5, 0x9a0750, 0xff67aa, 0xffebf1);
/** how often (per second) a living wave throws its embers, smoke or petals into the particle pool */
const EMIT_HZ = 40;

// Sculpted cupped 3D sakura petal geometry (heart-notched blossom silhouette)
const SAKURA_PETAL_GEO = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.18);
  shape.bezierCurveTo(0.16, -0.1, 0.2, 0.09, 0.08, 0.22);
  shape.lineTo(0, 0.14); // signature sakura petal notch
  shape.lineTo(-0.08, 0.22);
  shape.bezierCurveTo(-0.2, 0.09, -0.16, -0.1, 0, -0.18);
  const g = new THREE.ShapeGeometry(shape, 8);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, (x * x + y * y) * 0.45); // gentle natural petal cup
    uv.setXY(i, (x + 0.2) / 0.4, (y + 0.18) / 0.4); // the skin texture's stem sits at the petal's base
  }
  g.computeVertexNormals();
  return g;
})();

// Curved 3D aerodynamic wind ribbon for swirling gale blades
const WIND_RIBBON_GEO = (() => {
  const g = new THREE.PlaneGeometry(0.32, 1.3, 2, 5);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, Math.sin(y * 2.4) * 0.18);
  }
  g.computeVertexNormals();
  return g;
})();

// Sculpted forward-curling sea-foam plume geometry (Hokusai-style breaking wave claws)
const WATER_PLUME_GEO = (() => {
  const geo = new THREE.PlaneGeometry(1.0, 1.0, 3, 6);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    // Sweeps upward then curls forward over the wave lip
    const curlForward = y * y * 0.72;
    const cup = (0.14 - x * x * 0.28) * Math.sin(y * Math.PI);
    pos.setZ(i, curlForward + cup);
  }
  geo.computeVertexNormals();
  return geo;
})();

// Shared sculpted 3D flame tongue geometry (curved vertically + slightly cupped for rich 3D silhouette)
const TONGUE_GEO = (() => {
  const geo = new THREE.PlaneGeometry(1.15, 1.0, 3, 6);
  // Shift base to y = 0 so scaling Y grows cleanly upward from the ground
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    // Gentle outward belly near the bottom & graceful inward curl at the tip
    const cup = (0.14 - x * x * 0.26) * Math.sin(y * Math.PI);
    const curl = -y * y * 0.18;
    pos.setZ(i, cup + curl);
  }
  geo.computeVertexNormals();
  return geo;
})();
const _dummy = new THREE.Object3D();

interface FireRingFx {
  group: THREE.Group;
  outerGeo: THREE.BufferGeometry;
  innerGeo: THREE.BufferGeometry;
  groundGeo: THREE.BufferGeometry;
  outerMat: THREE.ShaderMaterial;
  innerMat: THREE.ShaderMaterial;
  groundMat: THREE.ShaderMaterial;
  tongueMat: THREE.ShaderMaterial;
  tongues: THREE.InstancedMesh;
  tongueSeeds: { angle: number; height: number; width: number; radialOff: number; tilt: number }[];
}

interface WaterWaveFx {
  light: LightAnchor;
  group: THREE.Group;
  crestGeo: THREE.BufferGeometry;
  innerGeo: THREE.BufferGeometry;
  groundGeo: THREE.BufferGeometry;
  crestMat: THREE.ShaderMaterial;
  innerMat: THREE.ShaderMaterial;
  groundMat: THREE.ShaderMaterial;
  plumeMat: THREE.ShaderMaterial;
  plumes: THREE.InstancedMesh;
  plumeSeeds: { t: number; height: number; width: number; rOff: number; pitch: number }[];
}

interface WindSlashFx {
  group: THREE.Group;
  bladeGeo: THREE.BufferGeometry;
  wakeGeo: THREE.BufferGeometry;
  bladeMat: THREE.ShaderMaterial;
  wakeMat: THREE.ShaderMaterial;
  swirlMat: THREE.ShaderMaterial;
  swirls: THREE.InstancedMesh;
  swirlSeeds: { t: number; h: number; back: number; spin: number; scale: number }[];
}

interface BellWaveFx {
  group: THREE.Group;
  wallGeo: THREE.BufferGeometry;
  wallMat: THREE.ShaderMaterial;
  groundMat: THREE.ShaderMaterial;
  groundMesh: THREE.Mesh;
}

interface PetalStormFx {
  group: THREE.Group;
  curtainGeo: THREE.BufferGeometry;
  curtainMat: THREE.ShaderMaterial;
  innerGeo: THREE.BufferGeometry;
  innerMat: THREE.ShaderMaterial;
  petalMat: THREE.MeshBasicMaterial;
  petals: THREE.InstancedMesh;
  petalSeeds: { angle: number; h: number; rOff: number; spinX: number; spinY: number; spinZ: number; scale: number }[];
}

interface Wave {
  trim?: ReturnType<typeof makeRibbon>;
  id: WaveTechniqueId;
  origin: THREE.Vector3;
  forward: THREE.Vector3;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  fire?: FireRingFx;
  water?: WaterWaveFx;
  wind?: WindSlashFx;
  bell?: BellWaveFx;
  petal?: PetalStormFx;
  time: number;
  hits: Set<Enemy>;
  healed: number;
  /** the bell's reverberation: fainter rings with lighter impacts */
  echo?: boolean;
  rear?: boolean;
  /** which surge this is (0: the first) for the three-surge techniques */
  index: number;
  /** share of the damage this surge deals */
  power: number;
  /** how tall / big it looks */
  scale: number;
  /** turning direction of its whirl (the surges alternate) */
  spin: number;
  /** its opening burst has gone off */
  opened: boolean;
  /** particle emission clock */
  emit: number;
}
const waves: Wave[] = [];

function makeDynamicRingGeo(segments: number, rows: number) {
  const verts = (segments + 1) * rows;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const uvs = new Float32Array(verts * 2);
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    for (let r = 0; r < rows; r++) {
      const idx = i * rows + r;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = r / (rows - 1);
    }
    if (i < segments) {
      for (let r = 0; r < rows - 1; r++) {
        const a = i * rows + r;
        const b = (i + 1) * rows + r;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function makeFireRingFx(): FireRingFx {
  const group = new THREE.Group();
  group.name = TECHNIQUES.fuego.name;

  const outerGeo = makeDynamicRingGeo(FIRE_SEGMENTS, FIRE_WALL_ROWS);
  const innerGeo = makeDynamicRingGeo(FIRE_SEGMENTS, FIRE_WALL_ROWS);
  const groundGeo = makeDynamicRingGeo(FIRE_SEGMENTS, FIRE_GROUND_ROWS);

  const outerMat = makeFireRingWallMat({ opacity: 0.96, seed: 0, coreBoost: 1.0, speed: 1.05 });
  const innerMat = makeFireRingWallMat({ opacity: 0.92, seed: 6.7, coreBoost: .85, speed: 1.38 });
  const groundMat = makeFireRingGroundMat(0.92);
  const tongueMat = makeFireTongueMat(0.94);

  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  outerMesh.frustumCulled = innerMesh.frustumCulled = groundMesh.frustumCulled = false;

  // Instanced 3D flame tongues leaping around the ring (1 draw call for all 32 tongues)
  const tongueGeo = TONGUE_GEO.clone();
  const phases = new Float32Array(FIRE_TONGUES);
  const tongueSeeds: FireRingFx['tongueSeeds'] = [];
  for (let i = 0; i < FIRE_TONGUES; i++) {
    phases[i] = i * 2.17 + Math.random() * 6.28;
    tongueSeeds.push({
      angle: (i / FIRE_TONGUES) * Math.PI * 2 + (Math.random() - 0.5) * 0.14,
      height: 1.7 + (i % 3 === 0 ? 1.15 : 0.45) + Math.random() * 0.7,
      width: 0.85 + Math.random() * 0.65,
      radialOff: (i % 2 === 0 ? 0.08 : -0.34) + (Math.random() - 0.5) * 0.18,
      tilt: (i % 2 === 0 ? 1 : -1) * (0.28 + Math.random() * 0.35),
    });
  }
  tongueGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  const tongues = new THREE.InstancedMesh(tongueGeo, tongueMat, FIRE_TONGUES);
  tongues.frustumCulled = false;

  group.add(groundMesh, outerMesh, innerMesh, tongues);
  return { group, outerGeo, innerGeo, groundGeo, outerMat, innerMat, groundMat, tongueMat, tongues, tongueSeeds };
}

function drawFireRing(wave: Wave, radius: number, fade: number) {
  const fire = wave.fire!;
  const { origin, time } = wave;
  const expandK = Math.min(1, radius / WAVES.fuego.range);
  // Flames surge tall quickly on ignition, stay blazing through expansion, then settle down as they fade
  const surge = Math.sin(Math.min(1, expandK * 1.45) * Math.PI * 0.5);
  const settle = 0.48 + 0.52 * fade;
  const outerH = (1.35 + 1.45 * surge) * settle * wave.scale;
  const innerH = (0.9 + 0.82 * surge) * settle * wave.scale;

  const oPos = fire.outerGeo.attributes.position as THREE.BufferAttribute;
  const iPos = fire.innerGeo.attributes.position as THREE.BufferAttribute;
  const gPos = fire.groundGeo.attributes.position as THREE.BufferAttribute;

  const trailWidth = Math.min(radius, 3.35);
  const rInnerGround = Math.max(0.05, radius - trailWidth);
  const rOuterGround = radius + 0.65;

  for (let i = 0; i <= FIRE_SEGMENTS; i++) {
    const u = i / FIRE_SEGMENTS;
    const ang = u * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);

    // Subtle organic radial billow around the circumference so the ring feels alive, not geometrically rigid
    const billow = 0.22 * Math.sin(ang * 7 + time * 14) + 0.14 * Math.cos(ang * 13 - time * 19);
    const rBase = Math.max(0.15, radius + billow * expandK);
    const bx = origin.x + ca * rBase, bz = origin.z + sa * rBase;
    const gy = surfaceY(bx, bz);

    // Outer flame curtain: leans slightly inward at the top (wind shear from outward rush)
    const crestBoost = .76 + .31*Math.sin(ang*7 + time*6*wave.spin)
      + .19*Math.sin(ang*17 - time*12) + .12*Math.cos(ang*25 + time*9);
    for (let row = 0; row < FIRE_WALL_ROWS; row++) {
      const v = row / (FIRE_WALL_ROWS - 1);
      // The crest rises away from the caster.
      const lean = Math.sin(v * Math.PI) * 0.23 + v * v * 0.29 * expandK;
      const r = Math.max(0.08, rBase + lean);
      const x = origin.x + ca * r, z = origin.z + sa * r;
      const y = gy + 0.04 + v * outerH * crestBoost;
      oPos.setXYZ(i * FIRE_WALL_ROWS + row, x, y, z);
    }

    // Inner incandescent core curtain: tighter radius, hotter white-gold core
    const rCoreBase = Math.max(0.08, rBase - 0.42 * expandK);
    const cy = surfaceY(origin.x + ca * rCoreBase, origin.z + sa * rCoreBase);
    for (let row = 0; row < FIRE_WALL_ROWS; row++) {
      const v = row / (FIRE_WALL_ROWS - 1);
      const flareOut = v * 0.24 * expandK;
      const r = Math.max(0.05, rCoreBase + flareOut);
      const x = origin.x + ca * r, z = origin.z + sa * r;
      const y = cy + 0.05 + v * innerH * (0.9 + 0.2 * Math.cos(ang * 11 + time * 22));
      iPos.setXYZ(i * FIRE_WALL_ROWS + row, x, y, z);
    }

    // Molten ember carpet hugging the terrain
    for (let row = 0; row < FIRE_GROUND_ROWS; row++) {
      const v = row / (FIRE_GROUND_ROWS - 1);
      const r = THREE.MathUtils.lerp(rInnerGround, rOuterGround, v);
      const x = origin.x + ca * r, z = origin.z + sa * r;
      gPos.setXYZ(i * FIRE_GROUND_ROWS + row, x, surfaceY(x, z) + 0.08 + (row === 2 ? 0.03 : 0), z);
    }
  }
  oPos.needsUpdate = true;
  iPos.needsUpdate = true;
  gPos.needsUpdate = true;

  // Position all 32 sculpted 3D flame tongues along the expanding perimeter
  const tongueScale = (0.45 + 0.72 * surge) * settle;
  for (let i = 0; i < FIRE_TONGUES; i++) {
    const s = fire.tongueSeeds[i];
    const ang = s.angle + time * .64 * wave.spin; // gentle fire vortex rotation (alternating per surge)
    const r = Math.max(0.2, radius + s.radialOff * expandK);
    const x = origin.x + Math.cos(ang) * r;
    const z = origin.z + Math.sin(ang) * r;
    const y = surfaceY(x, z) + 0.03;
    _dummy.position.set(x, y, z);
    // Face outward radially + staggered yaw tilt so flames look full and volumetric from any viewing angle
    _dummy.rotation.set(0, -ang + Math.PI * 0.5 + s.tilt, 0);
    _dummy.scale.set(s.width * (.36 + .49 * expandK), s.height * tongueScale * wave.scale * (1+.26*Math.sin(time*9+i)), 1);
    _dummy.updateMatrix();
    fire.tongues.setMatrixAt(i, _dummy.matrix);
  }
  fire.tongues.instanceMatrix.needsUpdate = true;

  // Smooth fire opacity fade (wall & tongues fade slightly faster, molten ground coals linger a beat longer)
  fire.outerMat.uniforms.uOpacity.value = .81 * fade;
  fire.innerMat.uniforms.uOpacity.value = .44 * fade * fade;
  fire.tongueMat.uniforms.uOpacity.value = .67 * fade;
  fire.groundMat.uniforms.uOpacity.value = .72 * Math.pow(fade, 0.72);
}

// ------------------------------------------------------------ Marea Lunar: 3D breaking tsunami wave
function makeWaterWaveFx(): WaterWaveFx {
  const group = new THREE.Group();
  group.name = TECHNIQUES.agua.name;

  const crestGeo = makeDynamicRingGeo(WATER_SEGMENTS, WATER_WALL_ROWS);
  const innerGeo = makeDynamicRingGeo(WATER_SEGMENTS, WATER_WALL_ROWS);
  const groundGeo = makeDynamicRingGeo(WATER_SEGMENTS, WATER_GROUND_ROWS);

  const crestMat = makeWaterWaveBodyMat({ opacity: 0.95, seed: 0, fanFade: true });
  const innerMat = makeWaterWaveBodyMat({ opacity: 0.72, seed: 5.3, fanFade: true });
  const groundMat = makeWaterGroundMat(0.88);
  const plumeMat = makeWaterSplashPlumeMat(0.92);

  const crestMesh = new THREE.Mesh(crestGeo, crestMat);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  crestMesh.frustumCulled = innerMesh.frustumCulled = groundMesh.frustumCulled = false;

  // Instanced curling sea-foam plumes leaping off the breaking tsunami crest
  const plumeGeo = WATER_PLUME_GEO.clone();
  const phases = new Float32Array(WATER_PLUMES);
  const plumeSeeds: WaterWaveFx['plumeSeeds'] = [];
  for (let i = 0; i < WATER_PLUMES; i++) {
    phases[i] = i * 2.4 + Math.random() * 6.28;
    const t = ((i + 0.5) / WATER_PLUMES) * 2 - 1; // -1..1 across the fan
    plumeSeeds.push({
      t: t * 0.92 + (Math.random() - 0.5) * 0.05,
      height: .44 + (1 - t * t) * .42 + Math.random() * .95,
      width: 0.75 + Math.random() * 0.55,
      rOff: (Math.random() - 0.5) * 0.3,
      pitch: 0.22 + Math.random() * 0.35,
    });
  }
  plumeGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  const plumes = new THREE.InstancedMesh(plumeGeo, plumeMat, WATER_PLUMES);
  plumes.frustumCulled = false;

  group.add(groundMesh, innerMesh, crestMesh, plumes);
  const light = addLight({ x: 0, y: 0, z: 0, color: 0x3cffe7, distance: 9, decay: 1.5, intensity: 0, owner: group });
  return { light, group, crestGeo, innerGeo, groundGeo, crestMat, innerMat, groundMat, plumeMat, plumes, plumeSeeds };
}

function drawWaterWave(wave: Wave, radius: number, fade: number) {
  const water = wave.water!;
  const { origin, forward, time } = wave;
  const { halfArc, range } = WAVES.agua;
  const expandK = Math.min(1, radius / range);
  const light = water.light;
  light.x = origin.x + forward.x * radius;
  light.z = origin.z + forward.z * radius;
  light.y = surfaceY(light.x,light.z) + 1.5;
  light.intensity = 34 * fade * fade;
  // Wave swells rapidly into a tall tsunami wall, curls forward as it crests, then collapses into surf on fade
  const surge = Math.sin(Math.min(1, expandK * 1.35) * Math.PI * 0.5);
  const collapse = 0.26 + 0.74 * fade * fade;
  const peakH = (1.55 + 1.35 * surge) * collapse;
  // Breaking lip overhang intensifies as the wave advances
  const curlAmt = (.58 + 1.18 * expandK) * (0.4 + 0.6 * fade);

  const cPos = water.crestGeo.attributes.position as THREE.BufferAttribute;
  const iPos = water.innerGeo.attributes.position as THREE.BufferAttribute;
  const gPos = water.groundGeo.attributes.position as THREE.BufferAttribute;

  const trailWidth = Math.min(radius, 4.6);
  const rBack = Math.max(0.15, radius - trailWidth);
  const rLead = radius + 0.85;

  for (let i = 0; i <= WATER_SEGMENTS; i++) {
    const u = i / WATER_SEGMENTS;
    const t = u * 2 - 1;
    const a = t * halfArc;
    const falloff = Math.pow(Math.max(0, 1 - t * t), 0.72);
    const sa = Math.sin(a), ca = Math.cos(a);

    // Travelling oceanic swells undulating across the breaking arc
    const swellWave = .33*Math.sin(a*7 - time*9) + .19*Math.cos(a*13 + time*14);
    const breaking = .5 + .5*Math.sin(a*11 + time*7);
    const height = peakH * (.28 + .72*falloff) * (.82 + .37*breaking);
    const rFront = Math.max(0.25, radius + swellWave * expandK);

    // Main sculpted breaking tsunami profile (concave face rising into a curling forward lip)
    for (let row = 0; row < WATER_WALL_ROWS; row++) {
      const v = row / (WATER_WALL_ROWS - 1); // 0 = base trough, 0.72 = crest apex, 1.0 = curling breaking lip
      // Sweeps smoothly back at the base, rises steeply, then curls FORWARD over the leading edge!
      const backCurve = -Math.pow(1 - v, 1.65) * 1.45 * expandK;
      const forwardCurl = Math.pow(Math.max(0, v - 0.35) / 0.65, 1.8) * curlAmt;
      const r = Math.max(0.1, rFront + backCurve + forwardCurl);
      const side = sa * r, ahead = ca * r;
      const x = origin.x + forward.x * ahead + forward.z * side;
      const z = origin.z + forward.z * ahead - forward.x * side;
      // Height peaks around v = 0.76, then hooks slightly downward at v = 1.0 like a real breaking barrel!
      const yProf = v < 0.76 ? Math.sin((v / 0.76) * Math.PI * 0.5) : 1 - Math.pow((v - .76) / .24, 1.7) * (.21 + .39*breaking);
      const y = surfaceY(x, z) + 0.06 + yProf * height;
      cPos.setXYZ(i * WATER_WALL_ROWS + row, x, y, z);
    }

    // Secondary rolling swell behind the main breaker for layered oceanic depth
    const rSecond = Math.max(0.12, rFront - 1.35 * expandK);
    for (let row = 0; row < WATER_WALL_ROWS; row++) {
      const v = row / (WATER_WALL_ROWS - 1);
      const r = Math.max(0.08, rSecond - (1 - v) * 0.9 * expandK + Math.max(0, v - 0.5) * 0.45);
      const side = sa * r, ahead = ca * r;
      const x = origin.x + forward.x * ahead + forward.z * side;
      const z = origin.z + forward.z * ahead - forward.x * side;
      const yProf = Math.sin(v * Math.PI * 0.58);
      const y = surfaceY(x, z) + 0.05 + yProf * peakH * 0.62 * (0.22 + 0.78 * falloff) * (1 + 0.18 * Math.cos(a * 11 - time * 18));
      iPos.setXYZ(i * WATER_WALL_ROWS + row, x, y, z);
    }

    // Wet caustic tidal wash hugging the terrain
    for (let row = 0; row < WATER_GROUND_ROWS; row++) {
      const v = row / (WATER_GROUND_ROWS - 1);
      const r = THREE.MathUtils.lerp(rBack, rLead, v);
      const side = sa * r, ahead = ca * r;
      const x = origin.x + forward.x * ahead + forward.z * side;
      const z = origin.z + forward.z * ahead - forward.x * side;
      gPos.setXYZ(i * WATER_GROUND_ROWS + row, x, surfaceY(x, z) + 0.08 + (row === WATER_GROUND_ROWS - 2 ? 0.03 : 0), z);
    }
  }
  cPos.needsUpdate = true;
  iPos.needsUpdate = true;
  gPos.needsUpdate = true;
  water.crestGeo.computeVertexNormals();
  water.innerGeo.computeVertexNormals();

  // Position all 22 curling sea-foam spray plumes along the breaking lip
  const baseYaw = Math.atan2(forward.x, forward.z);
  const plumeScale = (0.45 + 0.75 * surge) * collapse;
  for (let i = 0; i < WATER_PLUMES; i++) {
    const s = water.plumeSeeds[i];
    // Attach each jet to the actual breaking lip. The tips peel off, then fall into the surf.
    const column = Math.round((s.t+1)*.5*WATER_SEGMENTS);
    const v = column*WATER_WALL_ROWS + WATER_WALL_ROWS-4;
    const a = baseYaw + s.t*halfArc;
    const phase = (time*2.45 + i*.618) % 1;
    const travel = phase*(.73+s.rOff);
    _dummy.position.set(cPos.getX(v) + Math.sin(a)*travel,
      cPos.getY(v) + (.96*phase - 1.52*phase*phase)*collapse, cPos.getZ(v) + Math.cos(a)*travel);
    _dummy.rotation.set(s.pitch + phase*.95, a, .27*Math.sin(i), 'YXZ');
    _dummy.scale.set(s.width*(.58+.66*phase), s.height*plumeScale*Math.sin(phase*Math.PI), 1);
    _dummy.updateMatrix();
    water.plumes.setMatrixAt(i, _dummy.matrix);
  }
  water.plumes.instanceMatrix.needsUpdate = true;

  water.crestMat.uniforms.uOpacity.value = 0.95 * fade;
  water.innerMat.uniforms.uOpacity.value = .52 * fade * fade;
  water.plumeMat.uniforms.uOpacity.value = 0.92 * fade;
  water.groundMat.uniforms.uOpacity.value = 0.88 * Math.pow(fade, 0.72);
}

// ------------------------------------------------------------ Corte del Vendaval: 3D aerodynamic gale crescent
function makeWindSlashFx(): WindSlashFx {
  const group = new THREE.Group();
  group.name = TECHNIQUES.viento.name;

  const bladeGeo = makeDynamicRingGeo(WIND_SEGMENTS, WIND_ROWS);
  const wakeGeo = makeDynamicRingGeo(WIND_SEGMENTS, WIND_ROWS);
  const bladeMat = makeWindGaleMat({ opacity: 0.96, seed: 0 });
  const wakeMat = makeWindGaleMat({ opacity: 0.65, seed: 4.1 });
  const swirlMat = makeWindGaleMat({ opacity: 0.88, seed: 8.5 });

  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
  bladeMesh.frustumCulled = wakeMesh.frustumCulled = false;

  const swirlGeo = WIND_RIBBON_GEO.clone();
  const swirls = new THREE.InstancedMesh(swirlGeo, swirlMat, WIND_SWIRLS);
  swirls.frustumCulled = false;
  const swirlSeeds = Array.from({ length: WIND_SWIRLS }, (_, i) => ({
    t: ((i + 0.5) / WIND_SWIRLS) * 2 - 1,
    h: 0.45 + Math.random() * 1.45,
    back: 0.25 + Math.random() * 2.4,
    spin: (i % 2 ? 1 : -1) * (5 + Math.random() * 7),
    scale: 0.7 + Math.random() * 0.75,
  }));

  group.add(wakeMesh, bladeMesh, swirls);
  return { group, bladeGeo, wakeGeo, bladeMat, wakeMat, swirlMat, swirls, swirlSeeds };
}

function drawWindSlash(wave: Wave, radius: number, fade: number) {
  const wind = wave.wind!;
  const { origin, forward, time } = wave;
  const bPos = wind.bladeGeo.attributes.position as THREE.BufferAttribute;
  const wPos = wind.wakeGeo.attributes.position as THREE.BufferAttribute;
  const width = galeWidth(radius, wave.scale);

  for (let i = 0; i <= WIND_SEGMENTS; i++) {
    const u = i / WIND_SEGMENTS, t = u * 2 - 1;
    const falloff = Math.max(0, 1 - t * t);
    const flutter = Math.sin(t * 9 - time * 26) * 0.12;
    const side = t * width;
    const leadAhead = galeFront(radius, wave.index, t);
    const tilt = wave.index === 2 ? .68*(1-2*t*t) : t*wave.spin*1.14;

    // Swept forward-leaning aerodynamic crescent blade (from trailing edge to razor front)
    for (let row = 0; row < WIND_ROWS; row++) {
      const v = row / (WIND_ROWS - 1);
      const ahead = leadAhead - (1 - v) * (3.9 * falloff + 0.65);
      const x = origin.x + forward.x * ahead + forward.z * side;
      const z = origin.z + forward.z * ahead - forward.x * side;
      // Tilted aerodynamic wing profile: dips at leading razor, arches over the middle
      const yOff = 1.32 + tilt + Math.sin(v*Math.PI)*.74*falloff + (v-.5)*.23 + flutter;
      bPos.setXYZ(i * WIND_ROWS + row, x, surfaceY(x, z) + yOff, z);
    }

    // Ground slipstream pressure wake skimming the terrain below the blade
    for (let row = 0; row < WIND_ROWS; row++) {
      const v = row / (WIND_ROWS - 1);
      const ahead = leadAhead - 0.4 - (1 - v) * (4.8 * falloff + 0.9);
      const x = origin.x + forward.x * ahead + forward.z * side * 1.1;
      const z = origin.z + forward.z * ahead - forward.x * side * 1.1;
      wPos.setXYZ(i * WIND_ROWS + row, x, surfaceY(x, z) + 0.14 + v * 0.25 * falloff, z);
    }
  }
  bPos.needsUpdate = true;
  wPos.needsUpdate = true;
  wind.bladeGeo.computeVertexNormals();
  wind.wakeGeo.computeVertexNormals();

  // Position 16 swirling emerald wind ribbons whipping in the slipstream
  const yaw = Math.atan2(forward.x, forward.z);
  for (let i = 0; i < WIND_SWIRLS; i++) {
    const s = wind.swirlSeeds[i];
    const side = s.t * width * 0.92;
    const ahead = Math.max(0.2, galeFront(radius, wave.index, s.t * .92) - s.back);
    const x = origin.x + forward.x * ahead + forward.z * side;
    const z = origin.z + forward.z * ahead - forward.x * side;
    _dummy.position.set(x, surfaceY(x, z) + s.h + Math.sin(time * 14 + i) * 0.22, z);
    _dummy.rotation.set(Math.PI * .42, yaw + .6 * s.t, .35 * Math.sin(time * s.spin + i), 'YXZ');
    _dummy.scale.setScalar(s.scale * (0.65 + 0.35 * fade));
    _dummy.updateMatrix();
    wind.swirls.setMatrixAt(i, _dummy.matrix);
  }
  wind.swirls.instanceMatrix.needsUpdate = true;

  wind.bladeMat.uniforms.uOpacity.value = 0.96 * fade;
  wind.wakeMat.uniforms.uOpacity.value = .42 * fade;
  wind.swirlMat.uniforms.uOpacity.value = .65 * fade;
}

// ------------------------------------------------------------ Campana del Templo: bronze acoustic shockwave
const BELL_GROUND_PLANE = new THREE.PlaneGeometry(2, 2);

function makeBellWaveFx(echo: boolean): BellWaveFx {
  const group = new THREE.Group();
  group.name = TECHNIQUES.campana.name;
  const wallGeo = makeDynamicRingGeo(BELL_SEGMENTS, BELL_ROWS);
  const wallMat = makeAcousticWaveMat({ opacity: echo ? 0.52 : 0.92, seed: echo ? 3.5 : 0 });
  const groundMat = makeShockRingMat(0xfff6d2, 0xffb83c, echo ? 0.45 : 0.88);
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.frustumCulled = false;
  const groundMesh = new THREE.Mesh(BELL_GROUND_PLANE, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.frustumCulled = false;
  group.add(groundMesh, wallMesh);
  return { group, wallGeo, wallMat, groundMat, groundMesh };
}

function drawBellWave(wave: Wave, radius: number, fade: number) {
  const bell = wave.bell!;
  const { origin, time, echo } = wave;
  const expandK = Math.min(1, radius / WAVES.campana.range);
  const h = (echo ? 1.05 : 1.75) * (0.45 + 0.55 * Math.sin(Math.min(1, expandK * 1.4) * Math.PI * 0.5)) * (0.5 + 0.5 * fade);
  const pos = bell.wallGeo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i <= BELL_SEGMENTS; i++) {
    const ang = (i / BELL_SEGMENTS) * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const vib = Math.sin(ang * 12 - time * 26) * 0.14 * (1 - expandK * 0.4);
    for (let row = 0; row < BELL_ROWS; row++) {
      const v = row / (BELL_ROWS - 1);
      // Bell-shaped acoustic wavefront bulging slightly outward in the middle
      const bulge = Math.sin(v * Math.PI) * 0.35;
      const r = Math.max(0.15, radius + bulge + vib);
      const x = origin.x + ca * r, z = origin.z + sa * r;
      pos.setXYZ(i * BELL_ROWS + row, x, surfaceY(x, z) + 0.08 + v * h, z);
    }
  }
  pos.needsUpdate = true;
  bell.groundMesh.position.set(origin.x, surfaceY(origin.x, origin.z) + 0.1, origin.z);
  bell.groundMesh.scale.setScalar(Math.max(0.3, radius * 1.1));
  bell.wallMat.uniforms.uOpacity.value = (echo ? 0.52 : 0.92) * fade;
  bell.groundMat.uniforms.uOpacity.value = (echo ? 0.45 : 0.88) * fade;
}

// ------------------------------------------------------------ Tormenta de Pétalos: 3D swirling sakura storm
function makePetalStormFx(): PetalStormFx {
  const group = new THREE.Group();
  group.name = TECHNIQUES.petalos.name;
  const curtainGeo = makeDynamicRingGeo(PETAL_SEGMENTS, PETAL_ROWS);
  const curtainMat = makePetalVortexMat(0.86);
  const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
  // a lower, tighter silk curtain turning the other way inside the first, for depth
  const innerGeo = makeDynamicRingGeo(PETAL_SEGMENTS, PETAL_ROWS);
  const innerMat = makePetalVortexMat(0.6);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  curtainMesh.frustumCulled = innerMesh.frustumCulled = false;

  const petalGeo = SAKURA_PETAL_GEO.clone();
  const petalMat = tagMat(new THREE.MeshBasicMaterial({
    color: 0xffffff, map: petalSkinTex, transparent: true, opacity: 0.95,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }), CLS.fx);
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petals.frustumCulled = false;
  // every blossom its own shade: pale shirozakura, blush someiyoshino, deep yaezakura rose
  const shades = [0xffffff, 0xffe4ef, 0xffc2da, 0xff9cc4, 0xff7fb0];
  const tint = new THREE.Color();
  for (let i = 0; i < PETAL_COUNT; i++) petals.setColorAt(i, tint.set(shades[i % shades.length]).multiplyScalar(1.05 + Math.random() * 0.25));
  const petalSeeds = Array.from({ length: PETAL_COUNT }, (_, i) => ({
    angle: (i / PETAL_COUNT) * Math.PI * 2 + Math.random() * 0.2,
    h: 0.15 + Math.random() * 2.6,
    rOff: (Math.random() - 0.5) * 2.2,
    spinX: (Math.random() - 0.5) * 12,
    spinY: (Math.random() - 0.5) * 12,
    spinZ: (Math.random() - 0.5) * 12,
    scale: 0.55 + Math.random() * 1.0,
  }));

  group.add(innerMesh, curtainMesh, petals);
  return { group, curtainGeo, curtainMat, innerGeo, innerMat, petalMat, petals, petalSeeds };
}

function drawPetalStorm(wave: Wave, radius: number, fade: number) {
  const ps = wave.petal!;
  const { origin, time } = wave;
  const expandK = Math.min(1, radius / WAVES.petalos.range);
  const h = (1.35 + 0.95 * Math.sin(Math.min(1, expandK * 1.35) * Math.PI * 0.5)) * (0.55 + 0.45 * fade) * wave.scale;
  const pos = ps.curtainGeo.attributes.position as THREE.BufferAttribute;
  const ipos = ps.innerGeo.attributes.position as THREE.BufferAttribute;
  const rInner = Math.max(0.2, radius * 0.82 - 0.4);

  for (let i = 0; i <= PETAL_SEGMENTS; i++) {
    const ang = (i / PETAL_SEGMENTS) * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const waveMod = 0.25 * Math.sin(ang * 8 - time * 14 * wave.spin);
    const innerMod = 0.2 * Math.sin(ang * 6 + time * 11 * wave.spin);
    for (let row = 0; row < PETAL_ROWS; row++) {
      const v = row / (PETAL_ROWS - 1);
      // the curtain flares outward as it rises, like a whirlwind's funnel
      const r = Math.max(0.2, radius + v * v * 0.9 - 0.35 + waveMod * v);
      const x = origin.x + ca * r, z = origin.z + sa * r;
      pos.setXYZ(i * PETAL_ROWS + row, x, surfaceY(x, z) + 0.1 + v * h, z);
      const ri = Math.max(0.15, rInner + v * 0.4 + innerMod * v);
      const xi = origin.x + ca * ri, zi = origin.z + sa * ri;
      ipos.setXYZ(i * PETAL_ROWS + row, xi, surfaceY(xi, zi) + 0.08 + v * h * 0.62, zi);
    }
  }
  pos.needsUpdate = true;
  ipos.needsUpdate = true;

  // Whirl the sculpted 3D sakura petals around the expanding tempest, spiralling upward
  for (let i = 0; i < PETAL_COUNT; i++) {
    const s = ps.petalSeeds[i];
    const lane = (i % 5)*2*Math.PI/5;
    const stream = (s.angle/Math.PI - 1);
    const ang = lane + stream*.62 + time*wave.spin*(2.45 + s.h*.33);
    const r = Math.max(.25, radius*(.92 + stream*.17) + s.rOff*expandK);
    const x = origin.x + Math.cos(ang) * r;
    const z = origin.z + Math.sin(ang) * r;
    const y = surfaceY(x,z) + .16 + (s.h + .9*Math.sin(Math.PI*expandK)*(1-stream*stream))
      * wave.scale*(.24+.76*fade) + Math.sin(time*7+i)*.16;
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(time * s.spinX + i, time * s.spinY, time * s.spinZ);
    _dummy.scale.setScalar(s.scale * (0.45 + 0.55 * fade) * wave.scale);
    _dummy.updateMatrix();
    ps.petals.setMatrixAt(i, _dummy.matrix);
  }
  ps.petals.instanceMatrix.needsUpdate = true;
  ps.curtainMat.uniforms.uOpacity.value = 0.86 * fade;
  ps.innerMat.uniforms.uOpacity.value = 0.6 * fade * fade;
  ps.petalMat.opacity = 0.95 * Math.pow(fade, 0.6);
}

function drawWave(wave: Wave, radius: number, fade = 1) {
  if (wave.trim) {
    const mesh = wave.trim, { origin, forward, time, spin, scale, id } = wave;
    mesh.position.copy(origin);
    mesh.scale.set(radius, scale*Math.min(1,radius*.54)*fade, radius);
    mesh.rotation.y = id === 'agua' ? Math.atan2(forward.x,forward.z)
      : time*spin*(id === 'petalos' ? 1.94 : id === 'fuego' ? .64 : .25);
    if (id === 'viento') {
      mesh.rotation.y = Math.atan2(forward.x,forward.z);
      mesh.position.addScaledVector(forward,radius);
      mesh.scale.set(galeWidth(radius,scale),scale*fade,2.35+.55*wave.index);
    }
    paintRibbon(mesh, time, fade*scale);
  }
  if (wave.fire) { drawFireRing(wave, radius, fade); return; }
  if (wave.water) { drawWaterWave(wave, radius, fade); return; }
  if (wave.wind) { drawWindSlash(wave, radius, fade); return; }
  if (wave.bell) { drawBellWave(wave, radius, fade); return; }
  if (wave.petal) { drawPetalStorm(wave, radius, fade); return; }
}

interface WaveOpts { rearOf?: Wave; delay?: number; echo?: boolean; index?: number; power?: number; scale?: number }

function addWave(id: WaveTechniqueId, o: WaveOpts = {}): Wave {
  const delay = o.delay ?? 0, index = o.index ?? 0;
  const origin = player.pos.clone(), forward = new THREE.Vector3(Math.sin(player.face), 0, Math.cos(player.face));
  if (o.rearOf) forward.negate();
  const dummyMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  const wave: Wave = { id, origin, forward, mesh: dummyMesh, time: -delay, rear: !!o.rearOf, hits: o.rearOf?.hits ?? new Set(), healed: 0, echo: o.echo ?? false,
    index, power: o.power ?? 1, scale: o.scale ?? 1, spin: index % 2 ? -1 : 1, opened: delay <= 0, emit: 0 };
  let group: THREE.Group;
  if (id === 'fuego') { wave.fire = makeFireRingFx(); group = wave.fire.group; drawFireRing(wave, 0.3, 1); }
  else if (id === 'agua') { wave.water = makeWaterWaveFx(); group = wave.water.group; drawWaterWave(wave, 0.4, 1); }
  else if (id === 'viento') { wave.wind = makeWindSlashFx(); group = wave.wind.group; drawWindSlash(wave, 0.6, 1); }
  else if (id === 'campana') { wave.bell = makeBellWaveFx(wave.echo ?? false); group = wave.bell.group; drawBellWave(wave, 0.4, 1); }
  else { wave.petal = makePetalStormFx(); group = wave.petal.group; drawPetalStorm(wave, 0.4, 1); }
  group.visible = delay <= 0;
  group.traverse(child => {
    if (child instanceof THREE.Mesh) preserveInk(child.material, id === 'viento' ? .1 : 0);
  });
  if (!wave.echo || id === 'agua') {
    wave.trim = makeRibbon(id);
    group.add(wave.trim);
  }
  waves.push(wave);
  scene.add(markCombatFx(group));
  return wave;
}

const _at = new THREE.Vector3();
const _drift = new THREE.Vector3();

/** Anillo de Brasas: one surge of the fire ring breaking out of the hero */
function openFireSurge(wave: Wave) {
  const { origin, index, scale } = wave;
  spawnFireRingIgnition(origin, WAVES.fuego.range);
  const coreAt = _at.copy(origin).setY(origin.y + 0.7);
  // a white-gold heart, a fountain of embers that rise and drift, a spray of sparks, and a collar of soot
  spray('glow', coreAt, 0xfff2be, 50, 8.5, 0.16, { gravity: 6, life: 0.8, color2: 0xffb050 });
  spray('ember', coreAt, 0xffe08a, Math.round(96 * scale), 9, 0.1, { gravity: -1.5, life: 2.2, drag: 0.95, lift: 0.8, flutter: 1.2, color2: 0xff3c00 });
  spray('streak', coreAt, 0xffbb51, 52, 16, .032, { gravity: 16, life: 1.15, drag: .975, color2: 0xff3608 });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    _drift.set(Math.cos(a) * 4.5, 0.6, Math.sin(a) * 4.5);
    spray('smoke', _at.set(origin.x + Math.cos(a) * 1.2, origin.y + 0.5, origin.z + Math.sin(a) * 1.2), 0x2b211c, 1, 0.6, 1.1,
      { gravity: -1.1, life: 2.4, drag: 0.94, grow: 0.9, drift: _drift, color2: 0x4d3a2e });
  }
  fragments('fuego', _at.copy(origin).setY(origin.y + 0.7), 0xff7a1e, 40, 7.2, 0.19);
  flare(_at.copy(origin).setY(origin.y + 2.25), 0xffaa38, { size: 1.4 * scale, life: 0.62 });
  impactRing(origin, 0xff8a30, WAVES.fuego.range * 0.95 * scale);
  state.shake = Math.max(state.shake, index === 2 ? 0.6 : 0.44);
  sfx.technique('fuego', index === 2 ? 'finish' : 'cast');
}

/** Tormenta de Pétalos: one surge of the whirlwind of blossoms */
function openPetalSurge(wave: Wave) {
  const { origin, index, scale } = wave;
  const silk = strokeMaterial(.96, false), flower = new THREE.Mesh(SAKURA, silk);
  flower.position.copy(origin).y += .13;
  addVfxProp(markCombatFx(flower), [silk], .93, p => {
    const u = p.t/p.life, r = (1-(1-u)**3)*scale;
    flower.rotation.y = wave.spin*u*1.24;
    flower.scale.set(4.7*r, 4.2*r*(1-u), 4.7*r);
    silk.opacity = .95*(1-u*u);
  });
  const at = _at.copy(origin).setY(origin.y + 1);
  spray('petal', at, 0xffc6dc, Math.round(96 * scale), 8, 0.17, { gravity: 1.4, life: 2.6, drag: 0.94, lift: 0.6, flutter: 1.5, spin: 7, color2: 0xffffff });
  spray('glow', at, 0xffd6e8, 60, 7, 0.1, { gravity: 0.5, life: 1.1, drag: 0.95, color2: 0xffffff });
  fragments('petalos', _at.copy(origin).setY(origin.y + 0.6), 0xffb3dd, 30, 5, 0.12);
  flare(_at.copy(origin).setY(origin.y + 2.3), TECHNIQUES.petalos.color, { size: 1.25 * scale, life: 0.6 });
  impactRing(origin, TECHNIQUES.petalos.color, WAVES.petalos.range * 0.95 * scale);
  if (index === 0) player.invuln = Math.max(player.invuln, 1);
  state.shake = Math.max(state.shake, index === 2 ? 0.4 : 0.25);
  sfx.technique('petalos', 'cast', 0, scale);
}

/** Corte del Vendaval: one gale crescent torn loose from the hero's blade (the third is the finale) */
function openWindSurge(wave: Wave) {
  const { origin, forward, index, scale } = wave, finale = index === 2;
  const launch = origin.clone().addScaledVector(forward, 1.2);
  spawnWindGaleBurst(launch, forward, 1.15 * scale);
  fragments('viento', _at.copy(launch).setY(origin.y + 0.8), TECHNIQUES.viento.color, Math.round(42 * scale), 6 * scale, 0.17);
  fragments('viento', _at.copy(launch).setY(origin.y + 1), 0xf0fff8, Math.round(20 * scale), 5, 0.11);
  flare(_at.copy(origin).addScaledVector(forward, 2.4).setY(origin.y + 1.7), TECHNIQUES.viento.color, { size: scale, life: 0.5 });
  if (!wave.rear) impactRing(origin, TECHNIQUES.viento.color, 5.4 * scale);
  // leaves torn off the ground and grit flung down the cut's path
  _drift.copy(forward).multiplyScalar(9 * scale);
  spray('petal', _at.copy(launch).setY(origin.y + 1), 0x9dffb0, Math.round(40 * scale), 5, 0.13,
    { gravity: 0.8, life: 1.8, drag: 0.95, flutter: 1.5, spin: 9, drift: _drift, color2: 0x3fbf6a });
  spray('smoke', _at.copy(launch).setY(origin.y + 0.3), 0xa89a80, Math.round(8 * scale), 3, 1,
    { gravity: -0.3, life: 1.4, drag: 0.92, grow: 1.2, jitter: 0.6, drift: _drift, color2: 0x7a6e5a });
  if (wave.rear) return; // one swing, camera impulse and sound for the pair
  // the hero cuts again for every wave (unless he is already swinging)
  if (index > 0 && player.attackT < 0 && !player.dancing)
    Object.assign(player, { combo: index % 2 ? 1 : 0, attackT: 0, attackDur: 0.45, hitDone: true });
  if (finale) impactFlash(TECHNIQUES.viento.color, 0.28);
  state.shake = Math.max(state.shake, finale ? 0.5 : 0.3);
  sfx.technique('viento', finale ? 'finish' : 'cast');
}

/** the techniques that come in three surges: all three are laid out now, the later two wait their turn */
function startSurges(id: WaveTechniqueId) {
  const surges = SURGES[id]!;
  const surgeWaves = surges.map((s, index) => addWave(id, { delay: s.delay, index, power: s.power, scale: s.scale }));
  if (id === 'viento') {
    // Both sides launch from the same pose and share a single damage allowance.
    surges.forEach((s, index) => {
      const rear = addWave(id, { ...s, index, rearOf: surgeWaves[index] });
      if (!index) openWindSurge(rear);
    });
    openWindSurge(surgeWaves[0]);
    return;
  }
  const last = surges[surges.length - 1];
  const fade = id === 'fuego' ? FIRE_FADE : PETAL_FADE;
  const life = last.delay + WAVES[id].time + fade * 0.6;
  // the elemental seal burns under the hero's feet for the whole technique
  if (id === 'fuego') spawnGroundSeal(player.pos, fireSealTex, 0xff8a2a, { life, size: 7.5, spin: 0.9, opacity: 0.8, follow: player.pos });
  else spawnGroundSeal(player.pos, sakuraSealTex, 0xff9ac4, { life, size: 7, spin: -0.7, opacity: 0.75, follow: player.pos });
  if (id === 'fuego') openFireSurge(surgeWaves[0]); else openPetalSurge(surgeWaves[0]);
}

export function startTechniqueWave(id: WaveTechniqueId) {
  if (SURGES[id]) { startSurges(id); return; }
  const { origin, forward } = addWave(id);
  const round = ROUND(id);
  if (id === 'agua') {
    // A second crest can catch a new target. Echoes neither heal nor stun again.
    addWave('agua', { delay: .97, echo: true, power: .75, scale: 1.18 });
    const launchAt = origin.clone().addScaledVector(forward, 1.4);
    spawnWaterSplashCrown(launchAt, 3.6, true);
    spawnGroundSeal(origin, tideSealTex, TECHNIQUES.agua.color, { life: WAVES.agua.time + WATER_FADE, size: 6.5, spin: 0.8, opacity: 0.7 });
    const up = launchAt.clone().setY(launchAt.y + 0.8);
    _drift.copy(forward).multiplyScalar(5);
    spray('glow', up, 0xf0fcff, 90, 7, 0.11, { gravity: 12, life: 1.2, drag: 0.97, lift: 0.8, drift: _drift, color2: 0x45d8ff });
    spray('smoke', up, 0xd8f4ff, 10, 2, 1.2, { gravity: -0.4, life: 1.8, drag: 0.92, grow: 1.1, jitter: 0.8, drift: _drift, color2: 0x8fd8ff });
    fragments('agua', launchAt.clone().add(new THREE.Vector3(0, 0.9, 0)), 0x45d8ff, 52, 7.2, .16, _drift);
    fragments('agua', launchAt.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xf0fcff, 34, 6.4, .13, _drift);
    const star = origin.clone().addScaledVector(forward, 2.4).add(new THREE.Vector3(0, 1.85, 0));
    flare(star, TECHNIQUES.agua.color, { size: 1.2, life: 0.55 });
    state.shake = Math.max(state.shake, 0.32);
    sfx.technique('agua', 'cast');
    return;
  }
  const at = origin.clone().addScaledVector(forward, round ? 0 : 1.2).add(new THREE.Vector3(0, 0.8, 0));
  fragments(id, at, TECHNIQUES[id].color, round ? 75 : 42, 6, 0.17);
  // the star opens above the ronin's head (ahead of him for the waves that travel), so his own figure never hides its core
  const star = origin.clone().addScaledVector(forward, round ? 0 : 2.4).add(new THREE.Vector3(0, round ? 2.3 : 1.7, 0));
  flare(star, TECHNIQUES[id].color, { size: round ? 1.25 : 1, life: round ? 0.6 : 0.5 });
  impactRing(origin, TECHNIQUES[id].color, round ? WAVES[id].range * 0.95 : 4.5);
  if (id === 'campana') {
    // Each echo has its own front and hits a given target once.
    spawnPhantomBell(origin);
    for (const delay of [.22, .46, .74]) addWave(id, { delay, echo: true, power: .2 });
    spawnGroundSeal(origin, bellSealTex, TECHNIQUES.campana.color, { life: 1.9, size: 7.5, spin: 0.5, opacity: 0.75 });
    fragments(id, origin.clone().setY(origin.y + 0.2), 0xffcf6e, 48, 6, 0.18);
    // the stroke shakes dust from the ground and bronze motes hang in the air, trembling with the note
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      _drift.set(Math.cos(a) * 6, 0.4, Math.sin(a) * 6);
      spray('smoke', _at.set(origin.x + Math.cos(a) * 0.8, origin.y + 0.3, origin.z + Math.sin(a) * 0.8), 0x9a8a6e, 1, 0.5, 1.1,
        { gravity: -0.3, life: 1.8, drag: 0.93, grow: 1.1, drift: _drift, color2: 0x6e624e });
    }
    spray('glow', _at.copy(origin).setY(origin.y + 1.2), 0xffe2a0, 70, 4, 0.09, { gravity: -0.6, life: 2.2, drag: 0.94, flutter: 0.8, jitter: 2.5, color2: 0xffb347 });
    state.shake = Math.max(state.shake, 0.55);
    sfx.technique('campana', 'finish');
    return;
  }
}

/** the wind cut: leaves and grit whipped along in its slipstream */
function emitWind(wave: Wave, radius: number) {
  const { origin, forward } = wave;
  const across = Math.random() * 2 - 1;
  const side = across * galeWidth(radius, wave.scale);
  const ahead = Math.max(.3, galeFront(radius, wave.index, across) - Math.random() * 1.5);
  const x = origin.x + forward.x * ahead + forward.z * side, z = origin.z + forward.z * ahead - forward.x * side, gy = surfaceY(x, z);
  _drift.copy(forward).multiplyScalar(10);
  spray('petal', _at.set(x, gy + 0.3 + Math.random() * 1.4, z), 0x9dffb0, 2, 2, 0.12,
    { gravity: 1.2, life: 1.6, drag: 0.94, flutter: 1.6, spin: 10, drift: _drift, color2: 0x4fae5c });
  spray('glow', _at.set(x, gy + 0.5 + Math.random() * 1.2, z), 0xeafff4, 2, 1, 0.07, { gravity: 0, life: 0.45, drift: _drift, color2: 0x5effbe });
  if (Math.random() < 0.35) spray('smoke', _at.set(x, gy + 0.2, z), 0xa89a80, 1, 0.8, 0.8,
    { gravity: -0.2, life: 1.2, drag: 0.92, grow: 1.4, drift: _drift.multiplyScalar(0.4), color2: 0x7a6e5a });
}

/** the tide: droplets thrown off the crest and a cold mist rolling behind it */
function emitWater(wave: Wave, radius: number) {
  const { origin, forward } = wave, { halfArc } = WAVES.agua;
  const a = (Math.random() * 2 - 1) * halfArc * 0.95, r = Math.max(0.4, radius + (Math.random() - 0.3) * 0.8);
  const x = origin.x + forward.x * Math.cos(a) * r + forward.z * Math.sin(a) * r;
  const z = origin.z + forward.z * Math.cos(a) * r - forward.x * Math.sin(a) * r, gy = surfaceY(x, z);
  _drift.set(forward.x * Math.cos(a) + forward.z * Math.sin(a), 0, forward.z * Math.cos(a) - forward.x * Math.sin(a)).multiplyScalar(4);
  // Shed spray from the breaking lip at a fixed rate, independent of display FPS.
  const crest = wave.water!.crestGeo.attributes.position;
  const column = Math.round((a / halfArc + 1) * WATER_SEGMENTS * .5);
  _at.fromBufferAttribute(crest, column * WATER_WALL_ROWS + Math.round((WATER_WALL_ROWS - 1) * .76));
  spray('streak', _at, 0xbdfff9, 9, 5, .019, { gravity: 17, life: .72, drag: .982, lift: .52, drift: _drift, color2: 0x36c7c8, jitter: .22 });
  spray('glow', _at, 0xeaffff, 6, 3, .085, { gravity: 13, life: .68, drag: .97, drift: _drift, color2: 0x27dbbb });
  if (Math.random() < 0.5) spray('smoke', _at.set(x, gy + 0.4, z), 0xdaf4ff, 1, 0.6, 1.1,
    { gravity: -0.25, life: 1.6, drag: 0.93, grow: 1.2, drift: _drift.multiplyScalar(0.3), color2: 0x9ad8f4 });
}

/** the bell: dust shaken loose where the ring of sound passes, motes trembling in the air */
function emitBell(wave: Wave, radius: number) {
  const { origin } = wave, a = Math.random() * Math.PI * 2;
  const x = origin.x + Math.cos(a) * radius, z = origin.z + Math.sin(a) * radius, gy = surfaceY(x, z);
  _drift.set(Math.cos(a), 0.2, Math.sin(a)).multiplyScalar(2.5);
  spray('smoke', _at.set(x, gy + 0.2, z), 0x9a8a6e, 1, 0.6, 0.9, { gravity: -0.2, life: 1.4, drag: 0.92, grow: 1.2, drift: _drift, color2: 0x6e624e });
  spray('glow', _at.set(x, gy + 0.4 + Math.random() * 1.5, z), 0xffe2a0, 2, 1, 0.07, { gravity: -0.4, life: 1.2, flutter: 0.6, color2: 0xffb347 });
}

/** the living ring throws embers and soot (fire) or blossoms and glints (petals) into the particle pool */
function emitFire(wave: Wave, radius: number, expanding: boolean) {
  const { origin, scale } = wave;
  for (let k = 0; k < (expanding ? 4 : 2); k++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.max(0.3, radius - Math.random() * 0.9);
    const x = origin.x + Math.cos(a) * r, z = origin.z + Math.sin(a) * r, gy = surfaceY(x, z);
    // embers carried up on the heat and outward with the ring's rush
    _drift.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(expanding ? 3 : 0.8);
    spray('ember', _at.set(x, gy + 0.3 + Math.random() * 1.2 * scale, z), 0xffe08a, 5, 2.4, 0.085,
      { gravity: -3.2, life: 1.7, drag: 0.955, lift: 1.4, flutter: 1, jitter: 0.3, drift: _drift, color2: 0xff3a00 });
    if (k === 0) spray('glow', _at.set(x, gy + 0.5, z), 0xffb040, 2, 2, 0.22, { gravity: -1, life: 0.5, color2: 0xff5a10 });
    if (k === 0 && Math.random() < 0.5) spray('smoke', _at.set(x, gy + 1.6 * scale, z), 0x2a201b, 1, 0.5, 1.0,
      { gravity: -1.3, life: 2.2, drag: 0.95, grow: 1, jitter: 0.4, color2: 0x4a3a30 });
  }
}

function emitPetals(wave: Wave, radius: number, expanding: boolean) {
  const { origin, spin, scale } = wave;
  for (let k = 0; k < (expanding ? 3 : 1); k++) {
    const a = Math.random() * Math.PI * 2;
    const x = origin.x + Math.cos(a) * radius, z = origin.z + Math.sin(a) * radius, gy = surfaceY(x, z);
    // flung along the whirl's turning direction, with a little outward rush
    _drift.set(-Math.sin(a) * spin * 5 + Math.cos(a) * 1.5, 0.8, Math.cos(a) * spin * 5 + Math.sin(a) * 1.5);
    spray('petal', _at.set(x, gy + 0.3 + Math.random() * 2 * scale, z), 0xffc2da, 4, 1.6, 0.14,
      { gravity: 1, life: 2.4, drag: 0.95, flutter: 1.4, spin: 6, jitter: 0.4, drift: _drift, color2: 0xffffff });
    if (k === 0) spray('glow', _at.set(x, gy + 0.6 + Math.random() * 1.5, z), 0xffe6f0, 2, 1.5, 0.08, { gravity: 0, life: 0.7, color2: 0xff9ac4 });
  }
  // once the ring has spread, blossoms drift down over the field it swept
  if (!expanding && Math.random() < 0.6) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * radius;
    const x = origin.x + Math.cos(a) * r, z = origin.z + Math.sin(a) * r;
    spray('petal', _at.set(x, surfaceY(x, z) + 3 + Math.random() * 2, z), 0xffd2e4, 2, 0.6, 0.15,
      { gravity: 0.7, life: 3.2, drag: 0.93, flutter: 1.2, spin: 4, jitter: 0.8, color2: 0xffffff });
  }
}

function hitEnemies(wave: Wave, before: number, radius: number) {
  const { id, origin, forward } = wave, effect = WAVES[id];
  const strike = new THREE.Vector3();
  let hits = 0, pan = 0;
  for (const enemy of enemies) {
    if (!canTargetEnemy(enemy) || wave.hits.has(enemy)) continue;
    const p = enemy.g.position, dx = p.x - origin.x, dz = p.z - origin.z;
    const pad = 0.45 * enemy.scale, range = Math.hypot(dx, dz), ahead = dx * forward.x + dz * forward.z;
    const side = dx * forward.z - dz * forward.x;
    if (id === 'viento') {
      if (!galeContact(ahead, side, pad, before, radius, wave.index, wave.scale)) continue;
    } else if (range < before - pad || range > radius + pad) continue;
    if (id === 'agua' && ahead < range * Math.cos(effect.halfArc) - pad) continue;
    wave.hits.add(enemy);
    specialDamage(enemy, effect.damage * wave.power * dmgMult(), id); enemy.flash = 1;
    provoke(enemy);
    if (wave.echo) {
      // Keep the opening blow's longer stun and knockback intact.
      fragments(id, strike.set(p.x,p.y+enemy.scale,p.z), TECHNIQUES[id].color, 8, 3, .1);
      hits++;
      pan += panOf(p.x,p.z);
      continue;
    }
    if (enemy.state !== 'return') staggerEnemy(enemy, effect.stagger);
    if (id === 'viento') enemy.knock.copy(forward);
    else enemy.knock.set(dx, 0, dz).normalize();
    enemy.knock.multiplyScalar(effect.knock / (enemy.big ? 2.6 : 1));
    strike.set(p.x, p.y + 1.1 * enemy.scale, p.z);
    if (id === 'fuego') {
      fragments(id, strike, 0xff6e1a, 22, 6.2, 0.17);
      spray('ember', strike, 0xfff0b0, 34, 6.5, 0.09, { gravity: 1.5, life: 1.4, drag: 0.96, lift: 0.6, flutter: 0.8, color2: 0xff4a00 });
      spray('smoke', strike, 0x2b211c, 3, 1, 0.8, { gravity: -1.2, life: 1.6, drag: 0.94, grow: 1, jitter: 0.3, color2: 0x4d3a2e });
    } else if (id === 'petalos') {
      fragments(id, strike, TECHNIQUES.petalos.color, 18, 5, 0.14);
      spray('petal', strike, 0xffc2da, 26, 5.5, 0.15, { gravity: 1.6, life: 1.9, drag: 0.94, flutter: 1.3, spin: 8, color2: 0xffffff });
    } else if (id === 'agua') {
      fragments(id, strike, 0x3ecfff, 30, 6.4, 0.16);
      fragments(id, strike, 0xf2fcff, 18, 5.2, 0.12);
    } else {
      fragments(id, strike, TECHNIQUES[id].color, 25, 5, 0.14);
    }
    if (id === 'agua' || id === 'petalos') {
      const heal = id === 'agua' ? Math.min(8, 24 - wave.healed, player.maxHp - player.hp) : Math.min(wave.index ? 2 : 4, player.maxHp - player.hp);
      wave.healed += heal; player.hp += heal;
      if (heal > 0) fragments(id, player.pos.clone().setY(player.pos.y + 0.8), 0xa3ffd7, 12, 3, 0.12);
    }
    hits++; pan += panOf(p.x, p.z);
  }
  if (hits) {
    sfx.technique(id, 'strike', pan / hits, .72);
    state.shake = Math.max(state.shake, ROUND(id) ? 0.45 : 0.23);
  }
}

function removeWave(wave: Wave) {
  if (wave.trim) releaseRibbon(wave.trim);
  if (wave.fire) {
    scene.remove(wave.fire.group);
    wave.fire.outerGeo.dispose();
    wave.fire.innerGeo.dispose();
    wave.fire.groundGeo.dispose();
    wave.fire.tongues.dispose();
    wave.fire.tongues.geometry.dispose();
    wave.fire.outerMat.dispose();
    wave.fire.innerMat.dispose();
    wave.fire.groundMat.dispose();
    wave.fire.tongueMat.dispose();
  } else if (wave.water) {
    removeLights(wave.water.group);
    scene.remove(wave.water.group);
    wave.water.crestGeo.dispose();
    wave.water.innerGeo.dispose();
    wave.water.groundGeo.dispose();
    wave.water.plumes.dispose();
    wave.water.plumes.geometry.dispose();
    wave.water.crestMat.dispose();
    wave.water.innerMat.dispose();
    wave.water.groundMat.dispose();
    wave.water.plumeMat.dispose();
  } else if (wave.wind) {
    scene.remove(wave.wind.group);
    wave.wind.bladeGeo.dispose();
    wave.wind.wakeGeo.dispose();
    wave.wind.swirls.geometry.dispose();
    wave.wind.swirls.dispose();
    wave.wind.bladeMat.dispose();
    wave.wind.wakeMat.dispose();
    wave.wind.swirlMat.dispose();
  } else if (wave.bell) {
    scene.remove(wave.bell.group);
    wave.bell.wallGeo.dispose();
    wave.bell.wallMat.dispose();
    wave.bell.groundMat.dispose();
  } else if (wave.petal) {
    scene.remove(wave.petal.group);
    wave.petal.curtainGeo.dispose();
    wave.petal.innerGeo.dispose();
    wave.petal.petals.geometry.dispose();
    wave.petal.petals.dispose();
    wave.petal.curtainMat.dispose();
    wave.petal.innerMat.dispose();
    wave.petal.petalMat.dispose();
  } else {
    scene.remove(wave.mesh);
  }
  wave.mesh.geometry.dispose();
  wave.mesh.material.dispose();
}

export function updateTechniqueWaves(dt: number) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const wave = waves[i], { range, time } = WAVES[wave.id];
    const fadeDur = wave.id === 'fuego' ? FIRE_FADE : wave.id === 'agua' ? WATER_FADE : wave.id === 'petalos' ? PETAL_FADE : FADE;
    const before = Math.min(1, wave.time / time) * range;
    wave.time += dt;
    if (wave.time < 0) continue;                         // an echo (or a later surge) still waiting for its turn
    if (!wave.opened) {
      // a later surge breaks out of wherever the hero stands now
      wave.opened = true;
      wave.origin.copy(player.pos);
      if (wave.id === 'viento') {
        wave.forward.set(Math.sin(player.face), 0, Math.cos(player.face));
        if (wave.rear) wave.forward.negate();
      }
      if (wave.id === 'fuego') openFireSurge(wave);
      else if (wave.id === 'petalos') openPetalSurge(wave);
      else if (wave.id === 'viento') openWindSurge(wave);
      else if (wave.id === 'agua') {
        wave.forward.set(Math.sin(player.face), 0, Math.cos(player.face));
        spawnWaterSplashCrown(wave.origin.clone().addScaledVector(wave.forward, 1.4), 4, true);
        sfx.technique('agua', 'finish');
      }
    }
    const custom = wave.fire?.group ?? wave.water?.group ?? wave.wind?.group ?? wave.bell?.group ?? wave.petal?.group;
    if (custom) custom.visible = true;
    else wave.mesh.visible = true;
    const radius = Math.min(1, wave.time / time) * range;
    if (before < range) hitEnemies(wave, Math.max(0, before), radius);
    if (wave.time >= time + fadeDur) { removeWave(wave); waves.splice(i, 1); continue; }
    const fade = 1 - Math.max(0, wave.time - time) / fadeDur;
    if (!custom) wave.mesh.material.opacity = (wave.echo ? 0.45 : 0.92) * fade;
    drawWave(wave, radius, fade);
    // the cut tears up leaves and grit, the tide throws spray and mist, the bell's ring shakes up dust
    if ((wave.id === 'viento' || wave.id === 'agua' || wave.id === 'campana') && wave.time < time + fadeDur * 0.4) {
      wave.emit += dt * EMIT_HZ * (wave.echo ? 0.4 : 1);
      for (; wave.emit >= 1; wave.emit--) {
        if (wave.id === 'viento') emitWind(wave, radius);
        else if (wave.id === 'agua') emitWater(wave, radius);
        else emitBell(wave, radius);
      }
    }
    // Live emerald wind-shear sparks streaming off Corte del Vendaval
    if (wave.id === 'viento' && wave.time < time) {
      for (let k = 0; k < 2; k++) {
        const across = (Math.random() * 2 - 1) * .9;
        const side = across * galeWidth(radius, wave.scale);
        const ahead = Math.max(.2, galeFront(radius, wave.index, across));
        const x = wave.origin.x + wave.forward.x * ahead + wave.forward.z * side;
        const z = wave.origin.z + wave.forward.z * ahead - wave.forward.x * side;
        fragments('viento', _at.set(x, surfaceY(x, z) + 0.5 + Math.random() * 1.1, z), k === 0 ? 0xf0fff8 : 0x5effbe, 3, 3.2, 0.11);
      }
    }
    // the fire ring throws embers and soot, the petal storm blossoms and glints, at a steady rate
    if ((wave.id === 'fuego' || wave.id === 'petalos') && wave.time < time + fadeDur * 0.7) {
      wave.emit += dt * EMIT_HZ;
      for (; wave.emit >= 1; wave.emit--) {
        if (wave.id === 'fuego') emitFire(wave, radius, wave.time < time);
        else emitPetals(wave, radius, wave.time < time);
      }
    }
  }
}

export function clearTechniqueWaves() {
  for (const wave of waves) removeWave(wave);
  waves.length = 0;
}
