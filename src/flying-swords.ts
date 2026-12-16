// Espadas Voladoras (飛劍), the xiákè's technique: six swords of jade light spring up in a ring round the hero and
// whirl round him two full turns (720°) as he spins with them, cutting every oni pressed close once per turn. Then
// they break out of the ring towards the nearest oni (up to six, 15 m), homing on them as they move.
// Each one wounds (special-damage.ts caps it), dazes and throws its oni back. With nobody near they fly out
// ahead in a fan and fade.
import * as THREE from 'three';
import { scene } from './renderer';
import { enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { fragments } from './technique-art';
import { impactRing } from './fx';
import { impactFlash } from './cinematic';
import { spray } from './particles';
import { flare } from './flare';
import { markCombatFx } from './materials';
import { panOf, sfx } from './sfx';
import { specialDamage } from './special-damage';
import { TECHNIQUES } from './techniques';
import { heroSpin } from './hero-spin';
import { dmgMult } from './upgrades';
import { player, state } from './state';
import type { Enemy } from './types';
import { orbitWake } from './technique-shapes';
import { strokeMaterial } from './technique-finish';
import { spiritSword } from './spirit-sword';

const COUNT = 6, RANGE = 15, SPEED = 30, STAGGER = 0.9, DAMAGE = 5.5;
const proto = spiritSword(TECHNIQUES.feijian.color);

const jade = new THREE.Mesh(orbitWake(1.67, .87, 0x006864, 0x39ffaa), strokeMaterial(.96, false));
const stream = new THREE.Mesh(orbitWake(44, .073, 0x00dd8b, 0x56ffd6), strokeMaterial(.92));

interface Sword { g: THREE.Group; trail: THREE.Mesh; slot: number; target?: Enemy; dir: THREE.Vector3; t: number; life: number; flying: boolean }
const swords: Sword[] = [];
const tmp = new THREE.Vector3(), aim = new THREE.Vector3(), look = new THREE.Vector3();

/** the whirl: two full turns (720°) of the six swords round the hero, who turns with them */
const ORBIT = 0.95, TURNS = 2, RING = 1.55, WHIRL_DAMAGE = 2.2, WHIRL_REACH = 1.2;
let whirlT = -1, whirlFace = 0;
/** onis already cut in each turn of the whirl: the turn they were last cut in */
const whirlCuts = new Map<Enemy, number>();
/** how far round the whirl has gone, 0..1: it starts gently and is at full speed when the swords let go */
const whirlEase = (k: number) => 0.35 * k + 0.65 * k * k;


export function startFlyingSwords() {
  clearFlyingSwords();
  whirlT = 0; whirlFace = player.face; whirlCuts.clear();
  for (let i = 0; i < COUNT; i++) {
    const g = proto.clone();
    const trail = jade.clone();
    g.add(trail);
    g.scale.setScalar(0.01);
    scene.add(markCombatFx(g));
    swords.push({ g, trail, slot: i, dir: new THREE.Vector3(), t: 0, life: 1.6, flying: false });
    placeInRing(swords[swords.length - 1], 0);
  }
  player.invuln = Math.max(player.invuln, ORBIT + 0.15);
  const chest = player.pos.clone().setY(player.pos.y + 1.4);
  fragments('feijian', chest, TECHNIQUES.feijian.color, 60, 4.5, 0.15);
  spray('glow', chest, TECHNIQUES.feijian.color, 60, 3, 0.11, { gravity: -1, life: 1.4, drag: 0.94, flutter: 0.7, jitter: 0.8, color2: 0xffffff });
  flare(player.pos.clone().setY(player.pos.y + 2.3), TECHNIQUES.feijian.color, { size: 1.2, life: 0.55 });
  impactRing(player.pos, TECHNIQUES.feijian.color, RING * 2.6);
  sfx.technique('feijian', 'cast');
}

/** the sword's place in the turning ring: tilted so the blades rise on one side and dip on the other, points leading */
function placeInRing(s: Sword, k: number) {
  const turn = whirlEase(k) * TURNS * Math.PI * 2;
  const a = whirlFace + turn + (s.slot / COUNT) * Math.PI * 2;
  const r = RING * (0.75 + 0.25 * Math.min(1, k * 4)) + Math.sin(k * Math.PI) * 0.35;
  const bank = Math.sin(Math.PI*k);
  const y = player.pos.y + 1.25 + Math.sin(a - whirlFace)*.48 + bank*(s.slot%2 ? .72 : -.22);
  s.g.position.set(player.pos.x + Math.sin(a) * r, y, player.pos.z + Math.cos(a) * r);
  // tangent to the ring, in the direction it turns
  look.set(Math.cos(a), Math.cos(a - whirlFace) * 0.18, -Math.sin(a));
  s.g.lookAt(tmp.copy(s.g.position).add(look));
}

/** each turn of the whirl cuts every oni close enough to the ring once */
function whirlCut(k: number) {
  const turn = Math.min(TURNS - 1, Math.floor(whirlEase(k) * TURNS));
  for (const e of enemies) {
    if (e.hp <= 0 || e.state === 'return') continue;
    const p = e.g.position, d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
    if (d > RING + WHIRL_REACH + 0.4 * e.scale) continue;
    const last = whirlCuts.get(e);
    if (last !== undefined && last >= turn) continue;
    whirlCuts.set(e, turn);
    specialDamage(e, WHIRL_DAMAGE * dmgMult()); e.flash = 1; provoke(e);
    staggerEnemy(e, e.big ? 0.25 : 0.5);
    // barely nudged, so the next turn of the ring still catches it
    e.knock.set(p.x - player.pos.x, 0, p.z - player.pos.z).normalize().multiplyScalar(e.big ? 0.4 : 1);
    const at = new THREE.Vector3(p.x, p.y + 1.1 * e.scale, p.z);
    fragments('feijian', at, TECHNIQUES.feijian.color, 14, 4, 0.12);
    spray('ember', at, 0xeafff4, 18, 5, 0.06, { gravity: 6, life: 0.8, drag: 0.95, color2: TECHNIQUES.feijian.color });
    sfx.technique('feijian', 'strike', panOf(p.x, p.z));
    state.shake = Math.max(state.shake, 0.14);
  }
}

/** the whirl ends: the six swords break out of the ring towards the nearest onis (up to six, 15 m) */
function release() {
  const targets = enemies
    .filter(e => e.hp > 0 && e.state !== 'return')
    .map(e => ({ e, d: Math.hypot(e.g.position.x - player.pos.x, e.g.position.z - player.pos.z) }))
    .filter(t => t.d < RANGE).sort((a, b) => a.d - b.d).slice(0, COUNT);
  for (const s of swords) {
    if (s.flying) continue;
    s.flying = true;
    s.trail.geometry = stream.geometry;
    s.trail.material = stream.material;
    s.g.scale.set(1.5, 1.5, 1.32);
    s.target = targets.length ? targets[s.slot % targets.length].e : undefined;
    // with nobody to hunt, each flies straight out of the ring, away from the hero
    s.dir.set(s.g.position.x - player.pos.x, 0.05, s.g.position.z - player.pos.z).normalize();
  }
  const chest = player.pos.clone().setY(player.pos.y + 1.3);
  fragments('feijian', chest, TECHNIQUES.feijian.color, 70, 8, 0.16);
  fragments('feijian', chest, 0xffffff, 30, 6, 0.1);
  spray('glow', chest, TECHNIQUES.feijian.color, 70, 9, 0.1, { gravity: 0, life: 0.8, drag: 0.93, color2: 0xffffff });
  flare(player.pos.clone().setY(player.pos.y + 2.2), TECHNIQUES.feijian.color, { size: .84, life: .34 });
  impactRing(player.pos, TECHNIQUES.feijian.color, RING * 4);
  impactFlash(TECHNIQUES.feijian.color, 0.3);
  state.shake = Math.max(state.shake, 0.4);
  sfx.technique('feijian', 'finish');
}

function strike(s: Sword, e: Enemy) {
  const p = e.g.position;
  specialDamage(e, DAMAGE * dmgMult()); e.flash = 1; provoke(e);
  if (e.state !== 'return') staggerEnemy(e, e.big ? STAGGER * 0.4 : STAGGER);
  e.knock.copy(s.dir).setY(0).normalize().multiplyScalar(e.big ? 3 : 9);
  const at = new THREE.Vector3(p.x, p.y + 1.15 * e.scale, p.z);
  fragments('feijian', at, TECHNIQUES.feijian.color, 20, 5, .14, tmp.copy(s.dir).multiplyScalar(7));
  // the blade shatters into jade sparks and petals of light carried on through the oni
  spray('ember', at, 0xeafff4, 40, 6, 0.07, { gravity: 7, life: 1, drag: 0.95, drift: tmp, color2: TECHNIQUES.feijian.color });
  spray('petal', at, 0xb8ffd8, 14, 4, 0.12, { gravity: 1.5, life: 1.6, drag: 0.94, flutter: 1, spin: 8, drift: tmp.multiplyScalar(0.4), color2: 0xffffff });
  flare(at, TECHNIQUES.feijian.color, { size: 0.75, life: 0.4 });
  sfx.technique('feijian', 'strike', panOf(p.x, p.z));
  state.shake = Math.max(state.shake, 0.18);
}

export function updateFlyingSwords(dt: number) {
  if (whirlT >= 0) {
    const was = whirlT;
    whirlT += dt;
    const k = Math.min(1, whirlT / ORBIT);
    // the hero turns with his swords
    heroSpin.yaw = k < 1 ? whirlEase(k) * TURNS * Math.PI * 2 : 0;
    if (was < ORBIT) {
      // a whoosh each time the ring comes round
      if (Math.floor(whirlEase(was / ORBIT) * TURNS) < Math.floor(whirlEase(k) * TURNS) && k < 1) sfx.technique('feijian', 'cast', 0, .7);
      whirlCut(k);
      // a jade halo spun off the ring
      const a = Math.random() * Math.PI * 2;
      spray('glow', tmp.set(player.pos.x + Math.sin(a) * RING, player.pos.y + 1.2, player.pos.z + Math.cos(a) * RING),
        TECHNIQUES.feijian.color, 4, 2.5, 0.1, { gravity: -0.5, life: 0.6, drag: 0.9, jitter: 0.15, color2: 0xffffff });
      if (whirlT >= ORBIT) release();
    } else if (!swords.length) whirlT = -1;
  }
  for (let i = swords.length - 1; i >= 0; i--) {
    const s = swords[i];
    s.t += dt;
    if (!s.flying) {
      // whirling round the hero, a ribbon of light streaming from each blade
      const open = Math.min(1, s.t / .15);
      s.g.scale.set(open*1.32, open*1.65, open*1.16);
      s.trail.scale.set(1/1.32, 1, 1/1.16);
      placeInRing(s, Math.min(1, s.t / ORBIT));
      spray('glow', s.g.position, TECHNIQUES.feijian.color, 2, 0.3, 0.12, { gravity: -0.2, life: 0.4, drag: 0.9, jitter: 0.05, color2: 0xffffff });
      if (Math.random() < 0.5) spray('ember', s.g.position, 0xeafff4, 1, 1.2, 0.05, { gravity: 2, life: 0.5, color2: TECHNIQUES.feijian.color });
      continue;
    }
    // flying: homing on the oni (or straight on when it has none, or it is gone)
    if (s.target && enemies.includes(s.target) && s.target.hp > 0) {
      aim.copy(s.target.g.position).setY(s.target.g.position.y + 1.1 * s.target.scale);
      s.dir.subVectors(aim, s.g.position);
      const d = s.dir.length();
      s.dir.normalize();
      if (d < SPEED * dt + 0.4) { strike(s, s.target); remove(i); continue; }
    } else s.target = undefined;
    s.g.position.addScaledVector(s.dir, SPEED * dt);
    s.g.lookAt(tmp.copy(s.g.position).add(s.dir));
    // a ribbon of jade light and fine sparks streams off the sword as it flies
    spray('glow', s.g.position, TECHNIQUES.feijian.color, 3, 0.4, 0.12, { gravity: -0.2, life: 0.55, drag: 0.9, jitter: 0.06, color2: 0xffffff });
    if (Math.random() < 0.6) spray('ember', s.g.position, 0xeafff4, 1, 1.2, 0.05, { gravity: 3, life: 0.6, color2: TECHNIQUES.feijian.color });
    s.life -= dt;
    if (s.life <= 0) remove(i);
  }
}

function remove(i: number) {
  const s = swords[i];
  scene.remove(s.g);
  swords.splice(i, 1);
}

export function clearFlyingSwords() {
  for (let i = swords.length - 1; i >= 0; i--) remove(i);
  whirlT = -1; whirlCuts.clear(); heroSpin.yaw = 0;
}
