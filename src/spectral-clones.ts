// Clones Espectrales (分身): summons eight translucent spectral copies of the player character
// that autonomously hunt, flank, and slash enemies for 8 seconds before dissolving into spirit embers.
import * as THREE from 'three';
import { rigGltf } from './assets';
import { createRealSamurai } from './rig';
import { BLADE_PROFILE, createSamurai } from './samurai';
import { scene } from './renderer';
import { canTargetHostile, enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { fragments } from './technique-art';
import { dashRing, impactRing } from './fx';
import { spray } from './particles';
import { flare } from './flare';
import { dashStrokes, impactStroke } from './combat-strokes';
import { spiritCut } from './eteru-combat';
import { spectralTrail } from './spectral-trail';
import { spectralAngle, spectralCount, spectralDelay, spectralDuration, spectralTints,
  spectralCut, spectralMoves, spectralPose, type SpectralCut } from './spectral-motion';
import { CLS, markCombatFx, tagMat } from './materials';
import { collide } from './physics';
import { panOf, sfx } from './sfx';
import { specialDamage } from './special-damage';
import { player, state } from './state';
import { surfaceY } from './structures';
import { TECHNIQUES } from './techniques';
import { dmgMult } from './upgrades';
import { weapon } from './weapons';
import { weaponDmg } from './weapon-upgrades';
import { impactFlash } from './cinematic';
import { angDiff, rnd } from './utils';
import { mandalaTex, vfxTime } from './vfx-art';
import type { Avatar, Enemy } from './types';

const SEEK_RANGE = 18;
const RUN_SPEED = 11.5;
const a = new THREE.Vector3(), b = new THREE.Vector3(), drift = new THREE.Vector3();
const { smoothstep } = THREE.MathUtils;
const HIT_DAMAGE = 2.0;
const COLOR = TECHNIQUES.espectros.color;
const PLANE_2 = new THREE.PlaneGeometry(2, 2);

// ------------------------------------------------------------ spectral Fresnel shader (supports SkinnedMesh + rigid meshes)
const glyphs = { value: false };
function makeSpectralBodyMat(fadeUniform: { value: number }, pulse: { value: number }, tint: number) {
  const mat = new THREE.MeshBasicMaterial({
    color: COLOR,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  });
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uTime = vfxTime;
    sh.uniforms.uFade = fadeUniform;
    sh.uniforms.uPulse = pulse;
    sh.uniforms.uGlyphs = glyphs;
    sh.uniforms.uCoreCol = { value: new THREE.Color(0x101555) };
    sh.uniforms.uRimCol = { value: new THREE.Color(tint) };
    sh.vertexShader = /* glsl */`
      varying vec3 vSpecNormal;
      varying vec3 vSpecViewDir;
      varying float vSpecWorldY;
    ` + sh.vertexShader
      .replace('#include <project_vertex>', /* glsl */`
        #include <project_vertex>
        // MeshBasicMaterial already skins the normal, including both bind transforms.
        #if defined(USE_SKINNING) || defined(USE_ENVMAP)
          vSpecNormal = normalize(transformedNormal);
        #else
          vSpecNormal = normalize(normalMatrix * normal);
        #endif
        vSpecViewDir = normalize(-mvPosition.xyz);
        vSpecWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
      `);
    sh.fragmentShader = /* glsl */`
      uniform float uTime;
      uniform float uFade;
      uniform vec3 uCoreCol;
      uniform vec3 uRimCol;
      uniform float uPulse;
      uniform bool uGlyphs;
      varying vec3 vSpecNormal;
      varying vec3 vSpecViewDir;
      varying float vSpecWorldY;
    ` + sh.fragmentShader.replace('#include <dithering_fragment>', /* glsl */`
      float ndv = abs(dot(normalize(vSpecNormal), normalize(vSpecViewDir)));
      float fresnel = pow(1.-clamp(ndv,0.,1.), 1.6);
      float wave = .5 + .5*sin(vSpecWorldY*8. - uTime*6.);
      float band = pow(wave, 8.);
      float light = .075 + .17*wave + fresnel*(1.1 + .65*uPulse) + .21*band*uPulse;
      vec3 col = mix(uCoreCol, uRimCol, light) + vec3(.6,.9,1.)*pow(fresnel,4.);
      float alpha = (.74 + .21*fresnel) * uFade;
      if(alpha < .04) discard;
      // Mixto adds bloom to each bright letter. Keep the darker interior of the silhouette.
      if (uGlyphs) col *= .38;
      gl_FragColor = vec4(col, alpha);
      #include <dithering_fragment>
    `);
  };
  mat.customProgramCacheKey = () => key() + '|spectral-clone';
  return tagMat(mat, CLS.fx);
}

function makeSpectralBladeMat(fadeUniform: { value: number }) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uFade = fadeUniform;
    sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      'gl_FragColor.rgb *= 1.5 * uFade; gl_FragColor.a *= uFade;\n#include <dithering_fragment>',
    );
  };
  mat.customProgramCacheKey = () => key() + '|spectral-blade';
  return tagMat(mat, CLS.fx);
}

// ------------------------------------------------------------ reusable pool of spectral clones
interface CloneSlot {
  avatar: Avatar;
  fade: { value: number };
  ringMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  pos: THREE.Vector3;
  face: number;
  walk: number;
  slot: number;
  tint: number;
  pulse: { value: number };
  edge: ReturnType<typeof spectralTrail>;
  wake: ReturnType<typeof spectralTrail>;
  cut: SpectralCut;
  beat: number;
  drive: number;
  forward: number;
  side: number;
  attackT: number;
  hitDone: boolean;
  cooldown: number;
  wispT: number;
  orbitAngle: number;
  target: Enemy | null;
}

const claimed = new Map<Enemy, number>();
let pool: CloneSlot[] | null = null;
let activeTime = 0;
let formationYaw = 0;

function buildPool(): CloneSlot[] {
  return Array.from({ length: spectralCount }, (_, i) => {
    const avatar = rigGltf ? createRealSamurai(rigGltf) : createSamurai();
    const fade = { value: 1 };
    const tint = spectralTints[i], pulse = { value: 0 };
    const bodyMat = makeSpectralBodyMat(fade, pulse, tint);
    const bladeMat = makeSpectralBladeMat(fade);

    // Strip contact shadow blobs and replace every mesh material with spectral ethereal shader
    avatar.root.traverse(obj => {
      // The world-space scarf whips across the whole figure on a rapid turn. Use the wake instead.
      if (obj.userData.equipmentLayer === 'scarf') obj.visible = false;
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.receiveShadow = false;
      // Hide ground shadow disc if present (flat dark plane near y=0)
      const mat = m.material as THREE.MeshBasicMaterial;
      if (mat && mat.color && mat.color.r === 0 && mat.color.g === 0 && mat.color.b === 0 && mat.transparent) {
        m.visible = false;
        return;
      }
      m.material = bodyMat;
    });
    // Brighten weapon meshes so the spectral katana stands out sharply during slashes
    for (const grp of [avatar.katana, avatar.offhand]) {
      grp.traverse(obj => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) m.material = bladeMat;
      });
    }

    // All copies carry the same spectral sword, even with a different player loadout.
    avatar.katana.scale.z *= 1.42;
    avatar.root.name = 'spectral-clone';

    // Subtle glowing spirit seal ring gliding beneath the clone's feet
    const ringMat = tagMat(new THREE.MeshBasicMaterial({
      map: mandalaTex, color: tint, transparent: true, opacity: 0.55,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    }), CLS.fx);
    const ring = new THREE.Mesh(PLANE_2, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    ring.scale.setScalar(0.82);
    avatar.root.add(ring);

    avatar.root.visible = false;
    scene.add(markCombatFx(avatar.root));

    return {
      avatar, fade, ringMat, ring,
      pos: new THREE.Vector3(),
      face: 0,
      walk: i * 2.1,
      slot: i, tint, pulse, edge: spectralTrail(tint), wake: spectralTrail(tint, true),
      beat: 0, cut: spectralCut(i, 0), drive: 0, forward: 0, side: 0,
      attackT: -1,
      hitDone: false,
      cooldown: 0.1 + i * 0.08,
      wispT: 0,
      orbitAngle: (i / spectralCount) * Math.PI * 2,
      target: null,
    };
  });
}

const alive = (e: Enemy | null): e is Enemy => !!e && canTargetHostile(e) && enemies.includes(e);

// Split evenly when the pack outnumbers nearby enemies. Break ties by distance.
function pickTarget(c: CloneSlot): Enemy | null {
  let chosen: Enemy | null = null, fewest = Infinity, closest = SEEK_RANGE ** 2;
  for (const e of enemies) {
    if (!canTargetHostile(e)) continue;
    const p = e.g.position;
    const d = (p.x - c.pos.x)**2 + (p.z - c.pos.z)**2;
    if (d >= SEEK_RANGE ** 2) continue;
    const n = claimed.get(e) ?? 0;
    if (n < fewest || (n === fewest && d < closest)) {
      chosen = e; fewest = n; closest = d;
    }
  }
  if (chosen) claimed.set(chosen, fewest + 1);
  return chosen;
}

function performCloneHit(c: CloneSlot) {
  const reach = 2.35;
  const fx = Math.sin(c.face), fz = Math.cos(c.face);
  const dmg = HIT_DAMAGE * dmgMult() * (0.7 + 0.3 * weaponDmg(weapon()));
  const accent = spectralMoves[c.cut].combo >= 2;
  const slope = spectralMoves[c.cut].slope;
  const tip = c.pos.clone().setY(c.pos.y+1.05);
  spiritCut(tip,c.face,{id:'rayo',glow:c.tint,edge:0xbfffff},{
    radius:reach,span:slope<0 ? -1.69 : 1.69,tilt:THREE.MathUtils.clamp(slope,-.85,.85),
    thrust:c.cut==='drop',echo:true,compact:true
  });
  if (c.cut === 'drop') {
    const landing = a.copy(c.pos).addScaledVector(drift.set(fx, 0, fz), 1.24);
    landing.y = surfaceY(landing.x, landing.z) + .09;
    impactRing(landing, c.tint, 1.7);
    spray('streak', landing, c.tint, 22, 7, .023, { gravity: 14, life: .46, color2: 0xffffff });
  }

  let hits = 0;
  for (const e of enemies) {
    if (!canTargetHostile(e)) continue;
    const dx = e.g.position.x - c.pos.x, dz = e.g.position.z - c.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > reach + 0.45 * e.scale) continue;
    if (d > 0.4 && (dx * fx + dz * fz) / d < -0.15) continue;
    specialDamage(e, dmg, 'espectros');
    e.flash = 0.85;
    provoke(e);
    if (e.state !== 'return') staggerEnemy(e, e.big ? 0.25 : 0.65);
    if (d > 0.05) e.knock.set(dx / d, 0, dz / d).multiplyScalar(e.big ? 1.6 : 4.2);
    const hitPos = new THREE.Vector3(e.g.position.x, e.g.position.y + 1.15 * e.scale, e.g.position.z);
    impactStroke(hitPos, c.face, slope, c.tint, c.cut === 'drop' ? .47 : accent ? 1.22 : .9, false, false);
    const hand = c.cut === 'rising' || c.cut === 'draw' ? -1 : 1;
    drift.set(fz, slope, -fx).normalize().multiplyScalar(hand * 4.2);
    spray('streak', hitPos, c.tint, accent ? 12 : 7, 4, .019,
      { gravity: 7, life: .42, color2: 0xcaffff, drift });
    fragments('espectros', hitPos, c.tint, 8, 3.2, .1, drift);
    hits++;
  }
  if (hits) {
    sfx.technique('espectros', accent ? 'finish' : 'strike', panOf(c.pos.x, c.pos.z), accent ? .76 : .82);
    state.shake = Math.max(state.shake, 0.16);
  }
}

// Split out from the same point in opposing pairs.
export function startSpectralClones() {
  pool ??= buildPool();
  formationYaw = player.face + Math.PI;
  activeTime = spectralDuration;
  const origin = player.pos;
  impactRing(origin, COLOR, 3.6);
  a.copy(origin).y += 1.15;
  fragments('espectros', a, COLOR, 38, 5, .13);
  flare(a, COLOR, { size: .75, life: .35 });
  impactFlash(COLOR, .22);
  sfx.technique('espectros', 'cast');

  for (const c of pool) {
    c.pos.copy(origin);
    c.face = c.orbitAngle = player.face + spectralAngle(c.slot);
    c.beat = 0;
    c.attackT = -1;
    c.cooldown = .045 * c.slot;
    c.wispT = 0;
    c.target = null;
    c.walk = c.slot * 2.1;
    c.pulse.value = c.fade.value = 0;
    c.edge.clear(); c.wake.clear();
    c.avatar.root.position.copy(origin);
    c.avatar.root.rotation.y = c.face;
    c.avatar.root.visible = false;
  }
}

function move(c: CloneSlot, dx: number, dz: number) {
  c.pos.x += dx; c.pos.z += dz;
  collide(c.pos, .4);
  c.pos.y = surfaceY(c.pos.x, c.pos.z);
}

function appear(c: CloneSlot, dt: number, t: number) {
  const u = Math.min(1, t / .23), prev = Math.max(0, (t-dt) / .23);
  const step = 2.85 * ((1-prev)**2 - (1-u)**2);
  const yaw = c.orbitAngle + (.5 - u) * .88;
  move(c, Math.sin(yaw)*step, Math.cos(yaw)*step);
  c.face = yaw;
  if (u === 1) {
    dashRing(c.pos, c.tint);
    spray('streak', c.pos, c.tint, 8, 4, .02, { life: .5, lift: .95, color2: 0xdfffff });
  }
}

function approach(c: CloneSlot, dt: number, elapsed: number, shared: boolean) {
  c.cooldown -= dt;
  let x: number, z: number, speed: number;
  const target = c.target?.g.position;
  if (target && c.target) {
    const dx = target.x - c.pos.x, dz = target.z - c.pos.z, distance = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, dz);
    const radius = 1.52 + .32*c.target.scale;
    // When sharing an enemy, take different sides. Avoid walking straight through the centre.
    const sector = formationYaw + spectralAngle(c.slot) + elapsed*.31;
    const angle = shared ? sector : bearing + Math.PI + .42;
    const offset = angDiff(angle, bearing + Math.PI);
    const flank = bearing + Math.PI + THREE.MathUtils.clamp(offset, -1.04, 1.04);
    // Allow a short sidestep to clear a teammate, but never wait indefinitely at a wall.
    const ready = !shared || Math.abs(offset) < .58 || c.cooldown < -.28;
    if (distance <= 2 + .45*c.target.scale && c.cooldown <= 0 && ready) {
      c.cut = spectralCut(c.slot, c.beat++);
      c.attackT = c.forward = c.side = 0;
      c.hitDone = false;
      c.drive = THREE.MathUtils.clamp(distance - 1.06 - .22*c.target.scale, -.45, spectralMoves[c.cut].step);
      return 0;
    }
    x = target.x + Math.sin(flank)*radius;
    z = target.z + Math.cos(flank)*radius;
    speed = distance > 5 ? RUN_SPEED*1.4 : distance > 2.6 ? RUN_SPEED : 5.8;
    if (distance < 2.8) c.face += angDiff(bearing, c.face) * (1 - Math.exp(-dt*22));
    else c.face += angDiff(Math.atan2(x-c.pos.x, z-c.pos.z), c.face) * (1 - Math.exp(-dt*15));
  } else {
    c.orbitAngle += dt * .84;
    x = player.pos.x + Math.sin(c.orbitAngle)*2.65;
    z = player.pos.z + Math.cos(c.orbitAngle)*2.65;
    speed = RUN_SPEED;
    c.face += angDiff(Math.atan2(x-c.pos.x, z-c.pos.z), c.face) * (1 - Math.exp(-dt*10));
  }
  const dx = x-c.pos.x, dz = z-c.pos.z, distance = Math.hypot(dx,dz);
  if (distance < .065) return 0;
  const step = Math.min(distance, speed*dt);
  move(c, dx*step/distance, dz*step/distance);
  return step/dt;
}

function attack(c: CloneSlot, dt: number) {
  const moveSpec = spectralMoves[c.cut];
  const previous = c.attackT / moveSpec.duration;
  c.attackT += dt;
  const p = Math.min(1, c.attackT / moveSpec.duration);
  const pose = spectralPose(c.cut, p);
  if (!c.hitDone && c.target) {
    const pos = c.target.g.position;
    const bearing = Math.atan2(pos.x - c.pos.x, pos.z - c.pos.z);
    c.face += angDiff(bearing, c.face) * (1 - Math.exp(-dt*28));
  }
  const fx = Math.sin(c.face), fz = Math.cos(c.face);
  const forward = pose.forward*c.drive;
  move(c, fx*(forward-c.forward) + fz*(pose.side-c.side), fz*(forward-c.forward) - fx*(pose.side-c.side));
  c.side = pose.side; c.forward = forward;
  if (previous < moveSpec.contact - .18 && p >= moveSpec.contact - .18) {
    sfx.technique('espectros', 'swing', panOf(c.pos.x,c.pos.z), .48);
    if (c.cut === 'draw') dashStrokes(c.pos, c.face, 1.2, c.tint);
  }
  if (!c.hitDone && p >= moveSpec.contact) {
    c.hitDone = true;
    performCloneHit(c);
  }
  if (p === 1) {
    c.cooldown = moveSpec.rest - (c.attackT - moveSpec.duration);
    c.attackT = -1;
  }
  return { ...pose, combo: moveSpec.combo, p, plunge: c.cut === 'drop' };
}

function animate(c: CloneSlot, dt: number, speed: number, strike: ReturnType<typeof attack> | null) {
  const root = c.avatar.root;
  const height = strike?.height ?? 0, pulse = strike?.pulse ?? 0;
  const dashing = speed > 10;
  c.pulse.value = pulse;
  c.walk += dt * speed * 1.12;
  root.visible = true;
  root.position.copy(c.pos).y += height;
  root.rotation.y = c.face;
  c.ring.position.y = .08 - height;
  c.ring.rotation.z += dt * (c.slot % 2 ? 2.4 : -2.4);
  c.ring.scale.setScalar(.66 + pulse*.21);
  c.ringMat.opacity = (.28 + pulse*.32) * c.fade.value;
  c.avatar.update(dt, {
    time: state.time + c.slot * 1.3, moving: Math.min(1, speed/4), walk: c.walk,
    weaponForm: 'katana', dash: dashing, jumpY: height, vy: strike?.vy, land: strike?.land, attack: strike
  });

  const sword = c.avatar.katana;
  sword.updateWorldMatrix(true, false);
  a.set(0, 0, BLADE_PROFILE.base).applyMatrix4(sword.matrixWorld);
  b.set(0, BLADE_PROFILE.curve, BLADE_PROFILE.base + BLADE_PROFILE.length).applyMatrix4(sword.matrixWorld);
  c.edge.update(dt, !!strike?.sweep, a, b, c.fade.value * (glyphs.value ? .54 : 1));
  if (strike?.sweep && dt > 0) {
    spray('glow', b, c.tint, 1, .35, .075, { gravity: -.3, life: .27, color2: 0xedffff });
  }
  a.copy(root.position).y += .42;
  b.copy(root.position).y += 1.56;
  c.wake.update(dt, speed > 4.5 || pulse > .12 || height > .08, a, b, c.fade.value * (glyphs.value ? .5 : 1));

  c.wispT -= dt;
  if (c.wispT <= 0) {
    c.wispT += dashing ? .045 : .095;
    a.copy(root.position).y += rnd(.35,1.45);
    drift.set(-Math.sin(c.face), .55, -Math.cos(c.face)).multiplyScalar(dashing ? 3 : 1);
    spray('glow', a, c.tint, dashing ? 2 : 1, .64, .095,
      { gravity: -.86, life: .72, drag: .94, jitter: .25, drift, color2: 0x344afa });
  }
}

export function updateSpectralClones(dt: number) {
  if (!pool || activeTime <= 0) return;
  glyphs.value = state.viewMode === 'hybrid';
  if (dt <= 0 && !state.dead) return;
  activeTime -= dt;
  if (activeTime <= 0 || state.dead) {
    for (const c of pool) {
      a.copy(c.pos).y += 1;
      fragments('espectros', a, c.tint, 15, 5, .15);
      spray('streak', a, c.tint, 8, 4, .018, { life: .65, gravity: -2, lift: 1.6, jitter: .4 });
      impactRing(c.pos, c.tint, 1.65);
    }
    if (!state.dead) sfx.technique('espectros', 'cast', 0, .65);
    clearSpectralClones();
    return;
  }

  const elapsed = spectralDuration - activeTime;
  // Reserve living targets before replacing any lost ones. A new foe can split a shared pursuit.
  claimed.clear();
  for (const c of pool) {
    if (!alive(c.target) || c.target.g.position.distanceToSquared(c.pos) > (SEEK_RANGE+4)**2) c.target = null;
    else if (claimed.has(c.target) && c.attackT < 0) c.target = null;
    else claimed.set(c.target, (claimed.get(c.target) ?? 0) + 1);
  }
  // Choose from each landing point, not the common origin of the copies.
  for (const c of pool) {
    if (elapsed > .23 + spectralDelay(c.slot) && !c.target && c.attackT < 0) c.target = pickTarget(c);
  }
  for (const c of pool) {
    const age = elapsed - spectralDelay(c.slot);
    if (age <= 0) continue;
    c.fade.value = smoothstep(age, 0, .16) * smoothstep(activeTime, 0, .36);
    if (age - dt < .23) {
      appear(c, dt, age);
      animate(c, dt, 12, null);
      continue;
    }
    const shared = !!c.target && (claimed.get(c.target) ?? 0) > 1;
    const speed = c.attackT < 0 ? approach(c, dt, elapsed, shared) : 0;
    const strike = c.attackT >= 0 ? attack(c, dt) : null;
    animate(c, dt, speed, strike);
  }
}

export function clearSpectralClones() {
  activeTime = 0;
  claimed.clear();
  if (pool) for (const c of pool) {
    c.avatar.root.visible = false;
    c.edge.clear();
    c.wake.clear();
    c.target = null;
  }
}
