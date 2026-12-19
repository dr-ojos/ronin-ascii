// Road traders follow the same splines as patrols. Keep only the actors near the player in the scene.
import * as T from 'three';
import { ACTOR_LAYER } from './ascii';
import { battle } from './battle';
import { damageTaken } from './boss-mechanics';
import { clearLane } from './companion-path';
import { canTargetEnemy, enemies, isBoss } from './enemies';
import { provoke } from './enemy-ai';
import { addPart, PARTS, partCount, type PartId } from './forge-parts';
import { inNorth } from './frontier';
import { burst } from './fx';
import { ROADS, TRAILS, TEMPLE_PATHS, TORII_PATH } from './map';
import { CLS, shadowTree, tagTree } from './materials';
import { closeMenu, menuStatus, openMenu } from './menu';
import { patrolPath } from './path-queries';
import { collide, obstacleTop } from './physics';
import { statDmg } from './progression';
import { scene } from './renderer';
import { bladeGeometry, MAT } from './samurai';
import { sfx } from './sfx';
import { player, state } from './state';
import { surfaceY } from './structures';
import type { Enemy, XZ } from './types';
import { saveVault } from './vault';
import { villagerArt } from './villager-art';
import { koshirae } from './weapon-forge';

const trades = [
  { weapon: 'Espada', style: 0, blade: 'rapier', speed: 1.46, reach: 1.92, interval: 1.18, damage: 2.2,
    goods: [['hierro', 650], ['caparazon', 1800], ['obsidiana', 2400]] },
  { weapon: 'Dagas', style: 3, blade: 'dual', speed: 1.7, reach: 1.42, interval: .68, damage: 1.25,
    goods: [['seda', 900], ['aguijon', 1500], ['caparazon', 1800]] },
  { weapon: 'Katana', style: 7, blade: 'katana', speed: 1.58, reach: 2.02, interval: 1.36, damage: 2.6,
    goods: [['resina', 700], ['cuerno', 1300], ['alma', 7500]] }
] as const;
const names = ['Kael', 'Mira', 'Ren', 'Aldo', 'Lía', 'Soren', 'Orin', 'Nara', 'Akio', 'Borin', 'Vera', 'Rin'];
type Trade = typeof trades[number];
type Traveler = {
  trade: Trade; name: string; route: ReturnType<typeof patrolPath>; start: number; travel: number;
  home: XZ; art?: ReturnType<typeof travelerArt>; stride: number; swing: number; cooldown: number;
  target?: Enemy; hand: number;
};
const roads: Traveler[] = [];
const distance = (a: XZ, b: XZ) => Math.hypot(a.x-b.x, a.z-b.z);
const terrain = { top: obstacleTop, ground: surfaceY };

function planRoutes() {
  for (const road of [...ROADS, ...TRAILS]) {
    if (road === TORII_PATH || TEMPLE_PATHS.includes(road)) continue;
    const route = patrolPath(road.pts);
    if (route.length < 75) continue;
    const count = Math.ceil(route.length / 420);
    for (let i=0; i<count; i++) {
      const n = roads.length;
      // The first merchant leaves Alba along the road towards the pass.
      const alba = road === TRAILS[6] && i === count-1;
      const start = alba ? route.length + 16 : (i + .32 + .32 * (n * .618 % 1)) * route.length / count;
      roads.push({ trade: trades[n%3], name: names[n%names.length], route, start, travel: start,
        home: {x:0,z:0}, stride:n, swing:0, cooldown:0, hand:1 });
    }
  }
}

// Gilt coin with a square hole, visible above traders while their wares are available.
let token: T.SpriteMaterial | undefined;
function tradeSign() {
  if (!token) {
    const c=document.createElement('canvas');
    c.width=c.height=128;
    const ctx=c.getContext('2d')!;
    ctx.translate(64,64);
    ctx.lineWidth=7;
    ctx.fillStyle='#351b07';
    ctx.strokeStyle='#ffdf88';
    ctx.beginPath(); ctx.arc(0,-9,43,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#f5be50';
    ctx.beginPath(); ctx.arc(0,-9,33,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#442006'; ctx.fillRect(-13,-22,26,26);
    ctx.fillStyle='#ffdf88';
    ctx.beginPath(); ctx.moveTo(-13,43); ctx.lineTo(13,43); ctx.lineTo(0,60); ctx.fill();
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    token=new T.SpriteMaterial({map,depthWrite:false,toneMapped:false});
  }
  const sign=new T.Sprite(token);
  sign.scale.setScalar(.39);
  return sign;
}

const pool = new Map<Trade, ReturnType<typeof travelerArt>[]>();
const blades = new Map<Trade, T.Group>();
function travelerArt(trade: Trade) {
  const art = villagerArt(trade.style), sign = tradeSign();
  art.root.add(sign);
  let sword = blades.get(trade);
  const dual = trade.blade === 'dual';
  if (!sword) {
    sword = new T.Group();
    const blade = new T.Mesh(bladeGeometry(trade.blade), MAT.steel.clone());
    blade.material.emissiveIntensity = .92;
    blade.scale.set(1.6, trade.blade === 'rapier' ? 3 : 1.7, dual ? .55 : 1.16);
    blade.position.z = .162 * (1-blade.scale.z);
    sword.add(blade);
    koshirae(sword, { grip: [dual ? -.09 : -.15,.127], r:.021, ito:[0x123653,0x662237,0x12403b][trades.indexOf(trade)],
      tsuba: { z:.137, r:dual ? .06 : .085, style:dual ? 'maru' : 'mokko', openwork:'moon' },
      blade: { halfW:.034, halfT:.007, habakiEnd:.19 } });
    shadowTree(tagTree(sword, CLS.actor));
    sword.traverse(o=>o.layers.enable(ACTOR_LAYER));
    blades.set(trade,sword);
  }
  for (const limb of art.limbs) {
    if (!dual && limb.side < 0) continue;
    const weapon = sword.clone();
    weapon.position.y = -.292;
    weapon.rotation.set(.92, limb.side * .68, limb.side * .72);
    limb.elbow.add(weapon);
  }
  return {...art, sign};
}

function release(v: Traveler) {
  if (!v.art) return;
  scene.remove(v.art.root);
  if (!pool.has(v.trade)) pool.set(v.trade, []);
  pool.get(v.trade)!.push(v.art);
  v.art = v.target = undefined;
  v.swing = v.cooldown = 0;
}

export function resetTravelers() {
  merchant=undefined;
  for (const v of roads) {
    release(v);
    v.travel = v.start;
  }
}

function animate(v: Traveler, art: ReturnType<typeof travelerArt>, speed: number, dt: number) {
  const { hips, body, head, limbs } = art;
  v.stride += speed * dt * 3.6;
  const step = speed ? Math.sin(v.stride) : 0, run = speed > 2;
  const attack = Math.sin(v.swing * Math.PI);
  const cut = Math.sin(v.swing * 2*Math.PI) * attack;
  hips.position.y = .86 - (run ? .055 : .026) * step**2 - .09*attack;
  body.rotation.set((run ? .28 : .04) + .16*attack + .02*Math.sin(state.time*2), step*.13 + v.hand*cut*.86, 0);
  head.rotation.set(-body.rotation.x*.65, -body.rotation.y*.62, 0);
  for (const {side, arm, elbow, leg, knee} of limbs) {
    leg.rotation.x = side * step * (run ? .74 : .35) - .06;
    knee.rotation.x = .12 + (speed ? Math.max(0,side*Math.cos(v.stride))*(run ? 1 : .41) : 0);
    const slash = side === v.hand ? attack : 0;
    arm.rotation.set(-side*step*.24 - 1.23*slash, side*cut, side*(.19+.42*slash));
    elbow.rotation.x = -.39 - .35*slash - (v.target ? .26 : 0);
  }
}

function chooseTarget(v: Traveler, p: T.Vector3) {
  let best: Enemy | undefined, range = 9;
  for (const e of enemies) {
    const pos=e.g.position;
    if (!canTargetEnemy(e) || e.state === 'return' || e.camp.worldEvent || e.camp.eclipseGuard ||
        (e.state === 'idle' && isBoss(e.kind)) || distance(pos,player.pos)>16 || distance(pos,v.home)>11) continue;
    const d = distance(p,pos);
    if (d >= range || Math.abs(p.y-pos.y)>2 || !clearLane(terrain,p,pos,.22,false,.4)) continue;
    best=e; range=d;
  }
  return best;
}

function walk(v: Traveler, art: ReturnType<typeof travelerArt>, dt: number) {
  const {root} = art, p=root.position, {trade}=v;
  const near = distance(p,player.pos) < 3.4;
  v.cooldown = Math.max(0,v.cooldown-dt);
  if (!v.swing) v.target = chooseTarget(v,p);
  const target = v.target, goal = target ? target.g.position : near ? player.pos : v.home;
  const d=distance(goal,p), reach=trade.reach, stop=target ? reach*.84 : near ? Infinity : 0;
  const speed = v.swing || d<=stop ? 0 : target || d>1 ? 4.6 : trade.speed;
  if (d>.001) {
    const turn = Math.atan2(goal.x-p.x,goal.z-p.z)-root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*14);
    const k = Math.min(speed*dt, Math.max(0,d-stop))/d;
    p.x += (goal.x-p.x)*k; p.z += (goal.z-p.z)*k;
    collide(p,.31);
  }
  p.y=surfaceY(p.x,p.z);
  if (target && !v.cooldown && d<=reach) {
    v.swing=1; v.cooldown=trade.interval;
    if (trade.blade==='dual') v.hand*=-1;
  }
  if (v.swing) {
    const before=v.swing;
    v.swing=Math.max(0,before-dt/Math.min(.64,trade.interval*.78));
    if (before>.5 && v.swing<=.5 && target && enemies.includes(target) && canTargetEnemy(target)
        && target.state!=='return' && d<=reach+.25 && clearLane(terrain,p,goal,.16,false,.3)) {
      target.hp -= trade.damage * statDmg() * damageTaken(target);
      if (target.hp<=0) target.killedByCompanion=true;
      target.flash=.8;
      provoke(target);
      burst(target.g.position.clone().add(new T.Vector3(0,.96,0)),0xffd583,10,3.8,.08);
    }
  }
  animate(v,art,speed,dt);
  const dist=distance(p,player.pos);
  art.sign.visible=!target && !battle.active && dist<24;
  art.sign.position.y=2.25+.042*Math.sin(state.time*3);
  art.setFaceDetail(dist<14);
}

let merchant: Traveler | undefined;
export function updateTravelers(dt:number) {
  merchant=undefined;
  if (!roads.length) planRoutes();
  const north=inNorth(player.pos.x,player.pos.z);
  for (const v of roads) {
    if (!v.target && (!v.art || distance(v.art.root.position,player.pos)>=3.4)) v.travel+=dt*v.trade.speed;
    v.route.sample(v.travel,v.home);
    if (state.inDungeon || Math.abs(v.home.z-player.pos.z)>66 || distance(v.home,player.pos)>66 ||
        north!==inNorth(v.home.x,v.home.z)) {
      release(v);
      continue;
    }
    if (!v.art) {
      v.art=pool.get(v.trade)?.pop() ?? travelerArt(v.trade);
      const {root}=v.art;
      root.name='Viajero · '+v.name;
      root.position.set(v.home.x,surfaceY(v.home.x,v.home.z),v.home.z);
      scene.add(root);
    }
    walk(v,v.art,dt);
    const d=v.art.root.position.distanceTo(player.pos);
    if (!v.target && d<3.2 && (!merchant || d<merchant.art!.root.position.distanceTo(player.pos))) merchant=v;
  }
  if (merchant && !battle.active && !state.indoors && !state.bigMap && !state.prompt)
    state.prompt=tradePrompt(merchant);
}

const tradePrompt = (v: Traveler) => `[ E ] ${v.name} · Comprar objetos raros`;
const mon = (n:number) => n.toLocaleString('es-CL')+' mon';
export function tryTrade() {
  const v=merchant;
  if (!v?.art || state.prompt!==tradePrompt(v) || !state.playing || state.dead || state.photo || state.inDungeon
      || battle.active || v.target || v.art.root.position.distanceTo(player.pos)>=3.2) return false;
  function buy(id:PartId,price:number) {
    if (state.mon<price) return menuStatus('Te faltan '+mon(price-state.mon));
    state.mon-=price;
    addPart(id);
    saveVault();
    sfx.chime(true);
    menuStatus('Has comprado '+PARTS[id].name+' · −'+mon(price));
  }
  openMenu({
    id:'traveler', title:v.name+' · Mercader itinerante',
    sub:()=>v.trade.weapon+' · Materiales raros de forja · '+mon(state.mon),
    rows:()=>[...v.trade.goods.map(([id,price])=>({
      label:PARTS[id].name.replace(/^./,c=>c.toUpperCase()), value:mon(price),
      note:'En tu inventario · '+partCount(id), cls:state.mon>=price?'y':'r',
      act:()=>buy(id,price)
    })),{label:'Despedirse',act:closeMenu}],
    foot:'↑ ↓ Elegir · E Comprar una unidad · Esc Salir'
  });
  return true;
}
