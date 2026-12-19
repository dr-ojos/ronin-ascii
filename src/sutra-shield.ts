// Escudo de Sutras, the sōhei's guard: six lines of scripture circle you for a while. Each one takes a
// blow meant for you (damage.ts asks absorbHit first) and bursts against the oni around you.
import * as THREE from 'three';
import { scene } from './renderer';
import { canTargetHostile, enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { orbitWake } from './technique-shapes';
import { preserveInk, strokeMaterial } from './technique-finish';
import { fragments } from './technique-art';
import { flare } from './flare';
import { CLS, markCombatFx, tagMat } from './materials';
import { sfx } from './sfx';
import { specialDamage } from './special-damage';
import { dmgMult } from './upgrades';
import { TECHNIQUES } from './techniques';
import { player, state } from './state';
import { makeTalismanTex, softGlowTex } from './vfx-art';
import { spray } from './particles';
import { sutraDome } from './sutra-dome';
import { spiritImpact } from './eteru-combat';
import { impactRing } from './fx';
const _mote = new THREE.Vector3();

const COUNT = 6, DURATION = 12, RADIUS = 2.02, BURST_R = 4;

const ring = new THREE.Group();
ring.visible = false;
ring.name = 'sutra-shield';
const dome = sutraDome(COUNT, RADIUS);
ring.add(dome.root);
scene.add(ring);
const color = new THREE.Color(TECHNIQUES.sutras.color);
const thread = new THREE.Mesh(orbitWake(RADIUS, 1.12, 0xff8629, 0xffdb64), strokeMaterial(.86));
const slips = Array.from({ length: COUNT }, (_, i) => {
  // an ornate glowing ofuda talisman with crisp calligraphy, border frame, seal stamp & soft golden aura
  const g = new THREE.Group();
  const fx = (o: THREE.MeshBasicMaterialParameters) => tagMat(new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, ...o }), CLS.fx);
  const tex = makeTalismanTex(i, true);
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.74), fx({ map: softGlowTex, color: 0xffc860, opacity: 0.42 }));
  const core = new THREE.Mesh(new THREE.PlaneGeometry(.61, 1.14), fx({
    map: tex, color, blending: THREE.NormalBlending, forceSinglePass: true
  }));
  preserveInk(core.material, .04);
  preserveInk(aura.material);
  aura.position.z = -0.01;
  const cord = thread.clone();
  cord.rotation.y = Math.PI/2;
  g.add(aura, core, cord);
  ring.add(markCombatFx(g));
  return g;
});

let left = 0, timeLeft = 0;
export const sutrasActive = () => left > 0 && timeLeft > 0;

export function startSutras() {
  left = COUNT; timeLeft = DURATION;
  slips.forEach(s => { s.visible = true; s.scale.setScalar(0.01); });
  ring.position.copy(player.pos);
  dome.reset();
  dome.update(0,0,left,1);
  ring.visible = true;
  fragments('sutras', player.pos.clone().setY(player.pos.y + 1), TECHNIQUES.sutras.color, 50, 4, 0.15);
  flare(player.pos.clone().setY(player.pos.y + 1), TECHNIQUES.sutras.color, { size: 1.1, life: 0.6 });
  spray('glow', player.pos.clone().setY(player.pos.y + 1), 0xfff0b8, 50, 3, 0.1, { gravity: -0.8, life: 1.6, drag: 0.94, flutter: 0.6, jitter: 0.8, color2: 0xffc860 });
  sfx.technique('sutras', 'cast');
}

/** a blow is coming: a sutra takes it instead and bursts against the oni nearby */
export function absorbHit() {
  if (!sutrasActive()) return false;
  left--;
  const slip = slips.find(s => s.visible);
  if (slip) {
    slip.visible = false;
    const at = slip.getWorldPosition(new THREE.Vector3());
    dome.block(slip.position, DURATION-timeLeft);
    impactRing(player.pos, 0xffbf46, BURST_R*2);
    spiritImpact(at, Math.atan2(slip.position.x,slip.position.z),
      {id:'fuego',glow:0xff961b,edge:0xfff7ce},left ? 1.14 : 1.85);
    flare(at, TECHNIQUES.sutras.color, { size: 0.9, life: 0.45 });
    fragments('sutras', at, 0xfff0b8, 16, 5, 0.13);
    // the paper burns away: glowing scraps flutter off and ash drifts up
    spray('petal', at, 0xfff0c8, 26, 4, 0.12, { gravity: 0.6, life: 1.8, drag: 0.93, flutter: 1.2, spin: 9, color2: 0xffc860 });
    spray('ember', at, 0xffd089, 30, 5, 0.07, { gravity: -1, life: 1.4, drag: 0.94, flutter: 0.8, color2: 0xff7a20 });
  }
  for (const en of enemies) {
    if (!canTargetHostile(en)) continue;
    const dx = en.g.position.x - player.pos.x, dz = en.g.position.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > BURST_R + 0.45 * en.scale) continue;
    specialDamage(en, 2.5 * dmgMult(), 'sutras'); en.flash = 1; provoke(en);
    if (en.state !== 'return') staggerEnemy(en, en.big ? 0.4 : 0.9);
    en.knock.set(dx, 0, dz).normalize().multiplyScalar(en.big ? 3 : 9);
  }
  player.invuln = Math.max(player.invuln, 0.45);
  state.shake = Math.max(state.shake, 0.25);
  sfx.technique('sutras', 'strike');
  if (!left) end();
  return true;
}
function end() {
  left = 0; timeLeft = 0; ring.visible = false;
}

export function updateSutras(dt: number) {
  if (!ring.visible) return;
  timeLeft -= dt;
  if (timeLeft <= 0 || state.dead) { fragments('sutras', player.pos.clone().setY(player.pos.y + 1), 0xfff0b8, 20, 3, 0.1); end(); return; }
  const t = DURATION - timeLeft, fade = Math.min(1, timeLeft / 1.2);
  ring.position.copy(player.pos);
  const yaw = t*1.27 + 1.2*Math.min(1,t/.46);
  dome.update(t,yaw,left,fade);
  slips.forEach((s, i) => {
    const a = yaw + (i / COUNT) * Math.PI * 2;
    const grow = THREE.MathUtils.smoothstep(t-i*.026, 0, .26);
    s.position.set(Math.sin(a) * RADIUS, 1.21 + Math.sin(t * 2.2 + i * 1.3) * 0.22, Math.cos(a) * RADIUS);
    // each sutra leaves a faint trail of golden motes as it circles
    if (s.visible && Math.random() < 0.25) spray('glow', _mote.copy(s.position).add(player.pos), 0xffe2a0, 1, 0.2, 0.08,
      { gravity: -0.4, life: 0.9, jitter: 0.1, color2: 0xffffff });
    s.rotation.set(.15*Math.sin(t*4+i),a,.14*Math.cos(t*3+i), 'YXZ');

    s.scale.setScalar(grow * (0.92 + 0.08 * Math.sin(t * 9 + i)) * (0.4 + 0.6 * fade));
  });
}

export function clearSutras() { end(); }
