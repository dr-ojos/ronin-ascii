// Development-only test bench for the character art direction (docs/PLAN-ARTE-PERSONAJES-CLAUDE.md).
// Loaded from main.ts only under `import.meta.env.DEV`, so none of this reaches the production build.
//
// From the console (or the preview tools):
//   const c = __ronin.cap;
//   await c.scene({ view: 'game', armor: 'kimono', oni: true });   // repeatable shot on the shrine path
//   await c.shot('antes/juego-kimono');                             // PNG of the composited canvas → docs/arte/capturas
//   await c.attack(); await c.step(12); await c.shot(...);          // frame-by-frame combat
//   await c.perf(30, 'base-alta');                                  // per-frame renderer.info + timings
import * as THREE from 'three';
import { devHooks } from './dev-hooks';
import { renderer, camera, scene as world } from './renderer';
import { player, state, keys, type ViewMode } from './state';
import { sam } from './avatar';
import { dressUp } from './outfit';
import { enterKuroCastle, exitDungeon } from './dungeon';
// the art pilot's posture switch, when the tree has it (the "before" copy of a delivery may not)
const roninArt = import.meta.glob('./ronin-art.ts');
type PostureFX = { on: number; err: number[]; run: (w?: number) => void };
const postureFX: PostureFX = { on: 1, err: [], run: () => {} };
for (const load of Object.values(roninArt)) void load().then(m => {
  const fx = (m as { postureFX?: PostureFX }).postureFX;
  if (!fx) return;
  Object.defineProperty(postureFX, 'on', { get: () => fx.on, set: v => { fx.on = v; } });
  Object.defineProperty(postureFX, 'err', { get: () => fx.err });
  postureFX.run = w => fx.run(w);
});
import { wearArmor } from './armor';
import { enemies, spawnEnemy, despawn } from './enemies';
import { surfaceY } from './structures';
import { setQuality } from './apply-quality';
import { snapCamera } from './camera';
import type { Quality } from './quality';
import type { Camp, Enemy, EnemyKind } from './types';
import { counterStrike } from './enemy-ai';
import type { EnemyMove } from './enemy-moves';

type View = 'game' | 'portrait' | 'front' | 'profile' | 'back' | 'top' | 'pair' | 'pairWide' | 'boss';
interface SceneOpts {
  view?: View; armor?: string; mode?: ViewMode; time?: number; hud?: boolean;
  /** an oni in front of the ronin: true = common oni at 2.4 m, or a kind and a distance */
  oni?: boolean | EnemyKind; oniDist?: number; oniFace?: number;
  /** turn the ronin relative to the view's own facing (radians): π/2 = side-on, the oni beside him */
  turn?: number;
  /** the player at (x, z); the plan's reference is (0, 4) on the shrine path */
  at?: [number, number];
  /** turn the ronin to this angle from the camera (0 = facing it) instead of the view's own */
  face?: number;
  /** rain falling at full strength (it is off otherwise) */
  rain?: boolean;
  /** inside the Kuro castle, where the interior session puts the player */
  kuro?: boolean;
  /** fixed steps to settle (default 60): more after a long jump, while the terrain streams in */
  settle?: number;
  /** a boss 4.5 m beyond the (hidden) ronin, facing him; the camera frames the boss whole from `bossFace`
   *  radians round its front (0 = straight on), at `bossZoom` × the distance that fits it */
  boss?: EnemyKind; bossFace?: number; bossZoom?: number; bossLift?: number;
}

// Camera as the plan fixes it: game view (distance 21, tilt 0.92, turn 0) and the close portrait
// (4.85, 0.19, −0.52). `face` turns the ronin relative to the camera: 0 = towards it.
const VIEWS: Record<View, { dist: number; pitch: number; yaw: number; face: number }> = {
  game:     { dist: 21,   pitch: 0.92, yaw: 0,     face: Math.PI },          // the starting shot: seen from behind
  top:      { dist: 21,   pitch: 1.35, yaw: 0,     face: Math.PI },
  portrait: { dist: 4.85, pitch: 0.19, yaw: -0.52, face: 0.52 },             // three-quarter front
  front:    { dist: 4.85, pitch: 0.19, yaw: -0.52, face: 0 },
  profile:  { dist: 4.85, pitch: 0.19, yaw: -0.52, face: Math.PI / 2 },
  back:     { dist: 4.85, pitch: 0.19, yaw: -0.52, face: Math.PI },
  pair:     { dist: 7.5,  pitch: 0.24, yaw: -0.52, face: Math.PI / 2 },       // side-on, room for the oni beside him
  pairWide: { dist: 12.5, pitch: 0.24, yaw: -0.52, face: Math.PI / 2 },      // the same, wide enough for an oni at 7 m
  boss:     { dist: 10.5, pitch: 0.1, yaw: -0.52, face: Math.PI }            // a colossal boss whole, 4.5 m past the ronin
};

let frozen = false, pending = 0, stepDt = 1 / 60;
const waiters: { n: number; done: () => void }[] = [];
const pinned = new Set<Enemy>();
let shotReq: { name: string; grey: boolean; done: (p: string) => void } | null = null;
let perfRec: { frames: number[]; cpu: number[]; calls: number[]; tris: number[]; t0: number; last: number; start: number } | null = null;
let frameStart = 0;

devHooks.dt = dt => {
  frameStart = performance.now();
  if (perfRec) renderer.info.reset();
  for (const en of pinned) { en.speed = 0; en.reach = 0; en.cd = 1e9; }
  if (!frozen) return dt;
  if (pending > 0) { pending--; return stepDt; }
  return 0;
};
devHooks.after = () => {
  const now = performance.now();
  if (perfRec) {
    if (perfRec.last) perfRec.frames.push(now - perfRec.last);
    perfRec.last = now;
    perfRec.cpu.push(now - frameStart);
    perfRec.calls.push(renderer.info.render.calls);
    perfRec.tris.push(renderer.info.render.triangles);
  }
  for (let i = waiters.length - 1; i >= 0; i--) if (--waiters[i].n <= 0) { waiters[i].done(); waiters.splice(i, 1); }
  if (shotReq) {
    const req = shotReq; shotReq = null;
    const src = renderer.domElement;
    // the WebGL canvas keeps an alpha channel (the ASCII pass reads it): composite it over the page's
    // background the way the browser does, so the file matches what the player sees
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d')!;
    x.fillStyle = getComputedStyle(document.body).backgroundColor || '#05060a'; x.fillRect(0, 0, c.width, c.height);
    if (req.grey) x.filter = 'grayscale(1)';
    x.drawImage(src, 0, 0);
    const url = c.toDataURL('image/png');
    void fetch('/__capture?name=' + encodeURIComponent(req.name), { method: 'POST', body: url })
      .then(r => r.text()).then(req.done);
  }
};

const frames = (n = 1) => new Promise<void>(done => waiters.push({ n, done }));
/** advance n fixed steps of 1/60 s (frozen mode) or simply wait n frames */
async function step(n = 1, dt = 1 / 60) { stepDt = dt; if (frozen) pending += n; await frames(n + 1); }
function freeze(on = true) { frozen = on; pending = 0; }

function hud(show: boolean) {
  for (const el of Array.from(document.body.children) as HTMLElement[]) {
    if (el === renderer.domElement || el.tagName === 'SCRIPT') continue;
    el.style.visibility = show ? '' : 'hidden';
  }
}

function clearEnemies() {
  for (const en of [...enemies]) despawn(en);
  enemies.length = 0;                               // despawn() only takes them out of the scene
  pinned.clear();
}

// The game camera aims 1.5 m up the ronin; a colossal boss needs its own framing. The frame's view is replaced
// just before the scene draws (dev only): around the boss, at the height and distance that fit it whole.
let bossCam: { en: Enemy; face: number; zoom: number; lift: number; lo: number; h: number } | null = null;
const _bc = new THREE.Vector3();
const prepareWorld = world.onBeforeRender;
function frameBoss(cam: THREE.Camera) {
  if (!bossCam || cam !== camera) return;
  const { en, face, zoom, lift, lo, h } = bossCam, g = en.g;
  const yaw = g.rotation.y + face, half = THREE.MathUtils.degToRad(camera.fov / 2);
  const d = zoom * (h * 0.6) / Math.tan(half), y = lo + h * lift;
  _bc.set(g.position.x + Math.sin(yaw) * d, y + h * 0.06, g.position.z + Math.cos(yaw) * d);
  camera.position.copy(_bc);
  camera.lookAt(g.position.x, y, g.position.z);
  camera.updateMatrixWorld();
}
world.onBeforeRender = function (...args) {
  frameBoss(args[2]);
  prepareWorld.apply(this, args);
};
const roninHidden: THREE.Object3D[] = [];
function hideRonin(on: boolean) {
  for (const o of roninHidden.splice(0)) o.visible = true;
  if (on) sam.root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) { o.visible = false; roninHidden.push(o); } });
}

const testCamp = (x: number, z: number, kind: EnemyKind, leash = 40): Camp => ({
  x, z, r: 8, leash, size: 1, kinds: [kind], roster: [kind], tier: 0, active: true, clearedAt: -1, temp: true
});

/** one oni (or any kind) standing still at distance `dist` in front of the ronin, facing him */
function placeOni(kind: EnemyKind, dist: number, faceOff = 0, calm = false) {
  const fx = Math.sin(player.face), fz = Math.cos(player.face);
  const x = player.pos.x + fx * dist, z = player.pos.z + fz * dist;
  // calm: a camp with no leash never notices the ronin, and a long rest keeps it from wandering off
  spawnEnemy(testCamp(x, z, kind, calm ? 0 : 40), kind, x, z);
  const en = enemies[enemies.length - 1];
  en.g.rotation.y = Math.atan2(player.pos.x - x, player.pos.z - z) + faceOff;
  en.hp = en.maxHp = 1e6;
  if (calm) { en.state = 'idle'; en.t = 1e9; }
  pinned.add(en);
  return en;
}

async function scene(o: SceneOpts = {}) {
  const v = VIEWS[o.view ?? 'game'];
  if (!state.playing) { (document.getElementById('go') as HTMLButtonElement | null)?.click(); await frames(10); }
  freeze(true);
  for (const k of Object.keys(keys)) keys[k] = false;
  clearEnemies();
  const armorId = o.armor ?? 'kimono';
  if (!state.ownedArmor.includes(armorId)) state.ownedArmor.push(armorId);
  if (state.armor !== armorId) { if (armorId === 'kimono') state.armor = 'kimono'; else wearArmor(armorId); dressUp(); }
  if (o.kuro && !state.inKuroCastle) { if (state.inDungeon) exitDungeon(true); enterKuroCastle(); await frames(10); }
  else if (!o.kuro && state.inDungeon) { exitDungeon(true); await frames(10); }
  if (!o.kuro) {
    const [px, pz] = o.at ?? [0, 4];
    player.pos.set(px, surfaceY(px, pz), pz);
  }
  player.attackT = -1; player.dashT = 0; player.moving = 0; player.walk = 0; player.jumpY = 0; player.vy = 0; player.landT = 0;
  player.hp = player.maxHp; player.invuln = 0;
  state.yaw = v.yaw; state.pitch = v.pitch; state.camDistUser = v.dist;
  player.face = v.yaw + (o.face ?? v.face) + (o.turn ?? 0);
  state.raining = !!o.rain; state.rainAmt = o.rain ? 1 : 0; state.rainT = 1e9;
  state.time = o.time ?? 40; state.shake = 0; state.hitStop = 0;
  state.viewMode = o.mode === 'hybrid' ? 'hybrid' : '3d';
  dispatchEvent(new Event('resize'));   // main.ts resizes the ASCII buffers for the new mode
  if (o.oni) placeOni(o.oni === true ? 'oni' : o.oni, o.oniDist ?? 2.4, o.oniFace ?? 0);
  bossCam = null;
  if (o.boss) {
    const en = placeOni(o.boss, 4.5, 0, true);
    bossCam = { en, face: o.bossFace ?? 0, zoom: o.bossZoom ?? 1, lift: o.bossLift ?? 0.5, lo: en.g.position.y, h: 1.85 * en.scale };
  }
  hideRonin(!!o.boss);
  hud(o.hud ?? false);
  snapCamera();
  // let the cloth, the camera and the mocap settle at rest for one second of game time
  await step(o.settle ?? 60);
  // the boss as it stands, crown, banners and weapon included (its ground ring is not part of it)
  if (bossCam) {
    const ring = bossCam.en.ring, was = ring.visible;
    ring.visible = false;
    const box = new THREE.Box3().setFromObject(bossCam.en.g, true);
    ring.visible = was;
    bossCam.lo = Math.max(bossCam.en.g.position.y, box.min.y); bossCam.h = box.max.y - bossCam.lo;
    await step(1);
  }
  // camps near the spot spawn their own while the terrain streams in: only the test oni stays
  const strays = enemies.filter(en => !pinned.has(en));
  if (strays.length) {
    for (const en of strays) { despawn(en); enemies.splice(enemies.indexOf(en), 1); }
    await step(2);
  }
  return { pos: player.pos.toArray(), face: player.face, dpr: renderer.getPixelRatio(), size: [renderer.domElement.width, renderer.domElement.height], camera: camera.position.toArray() };
}

/** PNG of the canvas (the whole composited 3D/ASCII frame, no DOM interface) saved under docs/arte/capturas */
function shot(name: string, grey = false) {
  return new Promise<string>(done => { shotReq = { name, grey, done }; });
}

/** press a key for `hold` fixed steps (K light, L heavy, J sweep, V dodge, W/A/S/D move) */
async function press(code: string, hold = 1) {
  dispatchEvent(new KeyboardEvent('keydown', { code, key: code.replace('Key', '').toLowerCase() }));
  keys[code] = true;
  await step(hold);
  keys[code] = false;
  dispatchEvent(new KeyboardEvent('keyup', { code, key: code.replace('Key', '').toLowerCase() }));
}
const attack = (heavy = false) => press(heavy ? 'KeyL' : 'KeyK');

/** silhouette pass: every actor mesh drawn flat black (no light, no colour, no effects) */
const silSaved = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
const silMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
function silhouette() {
  const roots = [sam.root, ...enemies.map(e => e.g)];
  for (const r of roots) r.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || silSaved.has(m)) return;
    silSaved.set(m, m.material);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    // glows, halos and trails are not part of the silhouette
    if (mats.some(x => x.transparent || x.blending === THREE.AdditiveBlending)) m.visible = false;
    else m.material = silMat;
  });
}
function unsilhouette() {
  for (const [m, mat] of silSaved) { m.material = mat; m.visible = true; }
  silSaved.clear();
}

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };
/** live frame statistics over `seconds` (unfrozen): frame interval, CPU time of the frame and draw calls */
async function perf(seconds = 30, label = 'perf', warm = 3) {
  freeze(false);
  await new Promise(r => setTimeout(r, warm * 1000));
  renderer.info.autoReset = false;
  perfRec = { frames: [], cpu: [], calls: [], tris: [], t0: performance.now(), last: 0, start: performance.now() };
  await new Promise(r => setTimeout(r, seconds * 1000));
  const rec = perfRec; perfRec = null;
  renderer.info.autoReset = true;
  const res = {
    label, quality: localStorage.getItem('ronin-quality') ?? 'alta', dpr: renderer.getPixelRatio(), frames: rec.frames.length,
    frameMs: { median: +pct(rec.frames, 0.5).toFixed(2), p95: +pct(rec.frames, 0.95).toFixed(2) },
    cpuMs: { median: +pct(rec.cpu, 0.5).toFixed(2), p95: +pct(rec.cpu, 0.95).toFixed(2) },
    calls: { median: pct(rec.calls, 0.5), max: Math.max(...rec.calls) },
    triangles: { median: pct(rec.tris, 0.5), max: Math.max(...rec.tris) },
    textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length ?? 0
  };
  void fetch('/__capture?name=' + encodeURIComponent('perf/' + label + '.json'), { method: 'POST', body: JSON.stringify(res, null, 2) });
  return res;
}

function quality(q: Quality) { setQuality(q); }

let frameCount = 0;
const _after = devHooks.after;
devHooks.after = () => { frameCount++; _after(); };
/** what the bench is waiting for (tools/capture.mjs prints it when a run times out) */
const debug = () => ({
  frozen, pending, waiters: waiters.length, shotPending: !!shotReq, frames: frameCount, time: state.time,
  menu: state.menu, dead: state.dead, playing: state.playing, mode: state.viewMode, hidden: document.hidden
});

/** a boss wakes and attacks the (hidden) ronin: frames from the wind-up through the strike and the recovery,
 *  every `every` fixed steps, under docs/arte/capturas/<label>/ataque-<kind>-NN.png */
async function bossAttack(label: string, kind: EnemyKind, every = 3, max = 240, face = 1.1) {
  await scene({ view: 'boss', boss: kind, bossFace: face });
  const en = bossCam!.en;
  en.camp.leash = 40; en.state = 'chase'; en.t = 0;
  let n = 0, seen = 0, after = 0;
  for (let f = 0; f < max; f++) {
    await step(1);
    const st = en.state as string, busy = st === 'windup' || st === 'strike' || en.strikeT > 0;
    if (busy) seen++;
    else if (seen) after++;
    if (seen && f % every === 0) await shot(`${label}/ataque-${kind}-${String(n++).padStart(2, '0')}`);
    if (after > 18) break;
  }
  return { frames: n, state: en.state };
}

/** one chosen move of a boss (`id`, enemy-moves.ts) thrown at the hidden ronin: a PNG at each of the
 *  steps in `at` (counted from the start of the wind-up), so before and after shots line up frame for frame */
async function bossMove(label: string, kind: EnemyKind, id: EnemyMove, at: number[] = [], o: { face?: number; zoom?: number; lift?: number; mode?: ViewMode; game?: number } = {}) {
  // `game`: the player's own camera, the boss that many metres in front of the ronin
  if (o.game) await scene({ view: 'game', oni: kind, oniDist: o.game, mode: o.mode });
  else await scene({ view: 'boss', boss: kind, bossFace: o.face ?? 1.1, bossZoom: o.zoom ?? 2.2, bossLift: o.lift ?? 0.35, mode: o.mode });
  const en = o.game ? enemies.find(e => e.kind === kind)! : bossCam!.en;
  en.camp.leash = 40; en.state = 'chase'; en.t = 0;
  counterStrike(en, id);
  const last = Math.max(90, ...at), log: [number, string][] = [];
  for (let f = 0; f <= last; f++) {
    if (at.includes(f)) await shot(`${label}/${kind}-${id}-${String(f).padStart(3, '0')}.png`);
    if (log[log.length - 1]?.[1] !== en.state) log.push([f, en.state]);
    player.hp = player.maxHp;
    await step(1);
  }
  return log;   // the frames where its state changed: wind-up, charge, recover...
}

/** how smoothly a boss moves in a fight: `seconds` of fixed 60 Hz steps against the (hidden, unkillable) ronin,
 *  recording the chest's orientation and the weapon hand's position. Lower acceleration peaks and jerk = smoother. */
async function bossMotion(kind: EnemyKind, seconds = 20, label = 'mov') {
  await scene({ view: 'boss', boss: kind });
  const en = bossCam!.en;
  en.camp.leash = 40; en.state = 'chase'; en.t = 0;
  let chest: THREE.Object3D | undefined, hand: THREE.Object3D | undefined;
  en.g.traverse(o => {
    if ((o as THREE.Bone).isBone && /Spine2$/.test(o.name)) chest = o;
    if ((o as THREE.Bone).isBone && /RightHand$/.test(o.name)) hand = o;
  });
  const qs: THREE.Quaternion[] = [], ps: THREE.Vector3[] = [], sc = en.scale;
  for (let f = 0; f < seconds * 60; f++) {
    player.hp = player.maxHp;
    await step(1);
    qs.push(chest!.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -en.g.rotation.y, 0))));
    ps.push(hand!.getWorldPosition(new THREE.Vector3()).sub(en.g.position).divideScalar(sc));
  }
  const H = 60, inv = new THREE.Quaternion();
  // angular velocity of the chest relative to the root (rad/s), then its acceleration and jerk
  const w = qs.slice(1).map((q, i) => {
    const d = q.clone().multiply(inv.copy(qs[i]).invert());
    if (d.w < 0) { d.x = -d.x; d.y = -d.y; d.z = -d.z; d.w = -d.w; }
    const ang = 2 * Math.acos(Math.min(1, d.w)), s = Math.sqrt(1 - d.w * d.w) || 1;
    return new THREE.Vector3(d.x / s, d.y / s, d.z / s).multiplyScalar(ang * H);
  });
  const dif = (a: THREE.Vector3[]) => a.slice(1).map((v, i) => v.clone().sub(a[i]).multiplyScalar(H));
  const wa = dif(w), wj = dif(wa);
  const hv = dif(ps), ha = dif(hv), hj = dif(ha);
  const st = (a: THREE.Vector3[]) => { const m = a.map(v => v.length()); return { median: +pct(m, 0.5).toFixed(1), p95: +pct(m, 0.95).toFixed(1), p99: +pct(m, 0.99).toFixed(1) }; };
  const res = { kind, seconds, chestAcc: st(wa), chestJerk: st(wj), handAcc: st(ha), handJerk: st(hj) };
  void fetch('/__capture?name=' + encodeURIComponent(`${label}/mov-${kind}.json`), { method: 'POST', body: JSON.stringify(res, null, 2) });
  return res;
}

/** a light cut from rest, captured every `every` fixed steps: the hit (oni in reach) or the miss (out of reach) */
async function strike(prefix: string, oniDist: number, every = 3, steps = 30, heavy = false, view: View = 'pair', turn = Math.PI / 2) {
  await scene({ view, oni: true, oniDist });
  player.face = state.yaw + turn;                   // side-on to the camera (π/2): blade, contact and reaction all visible
  const en = enemies[enemies.length - 1];
  const fx = Math.sin(player.face), fz = Math.cos(player.face);
  en.g.position.set(player.pos.x + fx * oniDist, en.g.position.y, player.pos.z + fz * oniDist);
  en.g.rotation.y = player.face + Math.PI;
  await step(20);
  const hp0 = en.hp, log: { f: number; hp: number; flash: number; hitStop: number; attackT: number }[] = [];
  await attack(heavy);
  for (let f = 1; f <= steps; f++) {
    await step(1);
    log.push({ f, hp: +(hp0 - en.hp).toFixed(2), flash: +((en as { flash?: number }).flash ?? 0).toFixed(2), hitStop: +state.hitStop.toFixed(3), attackT: +player.attackT.toFixed(3) });
    if (f % every === 0) await shot(`${prefix}-f${String(f).padStart(2, '0')}`);
  }
  return log;
}

/** the same set of shots for the "before" and the "after" of each delivery */
/** the colossal bosses of the calamity events (world-events.ts) */
const BOSSES: EnemyKind[] = ['gashadokuro', 'susanooTempestad', 'amaterasuCeniza', 'tsukuyomiHielo', 'orochiVeneno', 'bishamontenOro', 'kuroganeVacio', 'monarcaAbismo'];
/** each boss whole (three-quarter, grey, back, silhouette) and from the game camera with the ronin for scale */
async function bosses(label: string, kinds: readonly EnemyKind[] = BOSSES) {
  for (const k of kinds) {
    const p = (n: string) => `${label}/jefe-${k}${n}`;
    await scene({ view: 'boss', boss: k, bossFace: 0.6 });
    await shot(p('')); await shot(p('-gris'), true);
    await scene({ view: 'boss', boss: k });
    await shot(p('-frente'));
    silhouette(); await step(1); await shot(p('-silueta')); unsilhouette();
    await scene({ view: 'boss', boss: k, bossFace: Math.PI - 0.6 });
    await shot(p('-espalda'));
    await scene({ view: 'boss', boss: k, bossFace: 0.45, bossZoom: 0.36, bossLift: 0.74 });
    await shot(p('-cabeza'));
    await scene({ view: 'game', oni: k, oniDist: 6 });
    await shot(p('-juego'));
  }
  await scene({ view: 'game' });
}

const SECTIONS = ['vistas', 'siluetas', 'mov', 'modos', 'golpe', 'golpeancho', 'orient', 'entornos'] as const;
async function suite(label: string, armor = 'kimono', parts: readonly string[] = SECTIONS) {
  const out: Record<string, unknown> = {};
  const p = (n: string) => `${label}/${armor}-${n}`;
  const has = (s: string) => parts.includes(s);
  if (has('vistas')) for (const view of ['game', 'top', 'portrait', 'front', 'profile', 'back'] as View[]) {
    await scene({ view, armor, oni: view === 'game' || view === 'top' });
    await shot(p(view));
    if (view !== 'game' && view !== 'top') await shot(p(view + '-gris'), true);
  }
  // silhouettes (flat black, no glows): front, back and from above
  if (has('siluetas')) for (const view of ['game', 'front', 'back', 'profile'] as View[]) {
    await scene({ view, armor, oni: view === 'game' });
    silhouette(); await step(1); await shot(p('silueta-' + view)); unsilhouette();
  }
  // the oni close up beside the ronin
  if (has('vistas')) {
  await scene({ view: 'pair', armor, oni: true, oniDist: 2.3 });
  await shot(p('pareja'));
  }
  // locomotion: running away from the camera, the dodge and a jump
  if (has('mov')) {
  await scene({ view: 'game', armor });
  keys.KeyW = true; await step(36); await shot(p('carrera')); keys.KeyW = false;
  await scene({ view: 'portrait', armor });
  keys.KeyD = true; await step(20); await shot(p('carrera-cerca')); await press('KeyV'); await step(3); await shot(p('esquiva')); keys.KeyD = false;
  await step(30); await shot(p('recuperacion'));
  }
  // the view modes
  if (has('modos')) for (const mode of ['3d', 'hybrid'] as const) {
    await scene({ view: 'game', armor, mode, oni: true }); await shot(p('modo-' + mode));
    await scene({ view: 'portrait', armor, mode }); await shot(p('modo-' + mode + '-cerca'));
  }
  // a hit and a miss, every 3 fixed frames of 1/60 s
  if (has('golpe')) {
    out.hit = await strike(p('golpe'), 1.9);
    out.miss = await strike(p('fallo'), 7);   // beyond the lunge and the aim assist: a true miss

    await fetch('/__capture?name=' + encodeURIComponent(`${label}/${armor}-registro.json`), { method: 'POST', body: JSON.stringify(out, null, 2) });
  }
  // the same two framed wide and cut on a diagonal away from the camera, so an oni out of reach stays in the picture
  if (has('golpeancho')) {
    out.hitWide = await strike(p('golpe-ancho'), 1.9, 3, 30, false, 'pairWide', 2.3);
    out.missWide = await strike(p('fallo-ancho'), 7, 3, 30, false, 'pairWide', 2.3);
    await fetch('/__capture?name=' + encodeURIComponent(`${label}/${armor}-registro-ancho.json`), { method: 'POST', body: JSON.stringify(out, null, 2) });
  }
  // eight orientations at the portrait distance, every 45°
  if (has('orient')) for (let k = 0; k < 8; k++) {
    await scene({ view: 'portrait', armor, face: k * Math.PI / 4 });
    await shot(p(`orient-${k * 45}`));
  }
  // environments: rain on the shrine path, the pine forest, inside the Kuro castle
  if (has('entornos')) {
    for (const view of ['game', 'portrait'] as View[]) { await scene({ view, armor, rain: true, oni: view === 'game', settle: 120 }); await shot(p('lluvia-' + view)); }
    for (const view of ['game', 'portrait'] as View[]) { await scene({ view, armor, at: [-372, -318], oni: view === 'game', settle: 240 }); await shot(p('bosque-' + view)); }
    for (const view of ['game', 'portrait'] as View[]) { await scene({ view, armor, kuro: true, settle: 120 }); await shot(p('kuro-' + view)); }
    await scene({ view: 'game', armor });
  }
  await scene({ view: 'game', armor });
  return out;
}

Object.assign((window as unknown as { __ronin: object }).__ronin, {
  cap: { keys, postureFX, debug, scene, shot, step, freeze, press, attack, strike, suite, bosses, bossAttack, bossMove, bossMotion, BOSSES, silhouette, unsilhouette, hud, perf, quality, placeOni, clearEnemies, VIEWS, sam }
});
