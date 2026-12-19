// Road traders follow the same splines as patrols. Keep only the actors near the player in the scene.
import * as T from 'three';
import { ACTOR_LAYER } from './ascii';
import './travelers.css';
import { MAX_WEAPON_LEVEL, weaponLevel, weaponDmg, weaponHeal } from './weapon-upgrades';
import { armorLevel, armorHp, armorGuardOf, armorRegen, grantArmor, MAX_ARMOR_LEVEL, ownsArmor, type Armor } from './armor';
import { grantWeapon, owns, type Weapon } from './weapons';
import { itemImage } from './equipment-ui';
import { trades, armStroke, type Trade } from './traveler-combat';
import { travelerRoutes } from './traveler-routes';
import { battle } from './battle';
import { damageTaken } from './boss-mechanics';
import { clearLane } from './companion-path';
import { canTargetHostile, enemies, isBoss, isElite } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { addPart, PARTS, partCount, type PartId } from './forge-parts';
import { inNorth } from './frontier';
import { burst } from './fx';
import { spray } from './particles';
import { CLS, shadowTree, tagTree } from './materials';
import { closeMenu, menuStatus, openMenu } from './menu';
import { collide, obstacleTop } from './physics';
import { scene } from './renderer';
import { bladeGeometry, MAT } from './samurai';
import { sfx } from './sfx';
import { player, state } from './state';
import { surfaceY } from './structures';
import type { Enemy, XZ } from './types';
import { saveVault } from './vault';
import { villagerArt } from './villager-art';
import { koshirae } from './weapon-forge';

type Traveler = typeof travelerRoutes[number] & {
  trade: Trade; travel: number; home: XZ; art?: ReturnType<typeof travelerArt>;
  stride: number; swing: number; cooldown: number; combo: number; target?: Enemy;
};
const roads: Traveler[] = travelerRoutes.map((r,n)=>({
  ...r, trade: trades[n%trades.length], travel:r.start, home:{x:0,z:0}, stride:n, swing:0, cooldown:0, combo:0
}));
// Nearby actors can leave the road to fight. Distant traders still advance along their route.
export function forEachTraveler(visit:(pos:XZ, stock:Traveler['stock'], weaponType:string)=>void) {
  for (const v of roads) visit(v.art?.root.position ?? v.home,v.stock,v.trade.weapon);
}

const distance = (a: XZ, b: XZ) => Math.hypot(a.x-b.x, a.z-b.z);
const terrain = { top: obstacleTop, ground: surfaceY };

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
  const hands = new Map<number, T.Group>();
  for (const limb of art.limbs) {
    if (!dual && limb.side < 0) continue;
    const weapon = sword.clone();
    weapon.position.y = -.292;
    weapon.rotation.set(.92, limb.side * .68, limb.side * .72);
    hands.set(limb.side,weapon);
    limb.elbow.add(weapon);
  }
  return {...art, sign, hands};
}

function release(v: Traveler) {
  if (!v.art) return;
  scene.remove(v.art.root);
  if (!pool.has(v.trade)) pool.set(v.trade, []);
  pool.get(v.trade)!.push(v.art);
  v.art = v.target = undefined;
  v.swing = v.cooldown = v.combo = 0;
}

export function resetTravelers() {
  merchant=undefined;
  for (const v of roads) {
    release(v);
    v.travel = v.start;
    v.route.sample(v.start,v.home);
  }
}

function animate(v: Traveler, art: ReturnType<typeof travelerArt>, speed: number, dt: number) {
  const { hips, body, head, limbs } = art;
  v.stride += speed * dt * 3.6;
  const step = speed ? Math.sin(v.stride) : 0, run = speed > 2;
  const special = v.combo===3, t = 1-v.swing;
  const thrust = v.trade.blade==='rapier', dual = v.trade.blade==='dual';
  const right = armStroke(v.trade,special,1,t), left = armStroke(v.trade,special,-1,t);
  const drive = Math.max(right.power,left.power);
  const twist = thrust ? -.3*drive : (right.arc-left.arc)*(dual?.68:special?1.44:1);
  hips.position.y = .86 - (run ? .055 : .026) * step**2 - .09*drive;
  hips.position.z = drive*(thrust?.32:.14);
  body.rotation.set((run ? .28 : .04) + .19*drive + .02*Math.sin(state.time*2), step*.13 + twist, 0);
  head.rotation.set(-body.rotation.x*.65, -body.rotation.y*.62, 0);
  for (const {side, arm, elbow, leg, knee} of limbs) {
    leg.rotation.x = side * (step * (run ? .74 : .35) - .33*drive) - .06;
    knee.rotation.x = .12 + (speed ? Math.max(0,side*Math.cos(v.stride))*(run ? 1 : .41) : .36*drive);
    const {power,arc} = side===1 ? right : left;
    const sweep = thrust ? 0 : side*arc;
    arm.rotation.set(-side*step*.24 - power*(thrust?1.42:1.18) - .34*sweep, sweep, side*.19+.65*sweep);
    elbow.rotation.x = -.39 - (v.target ? .26 : 0) + power*(thrust?.46:.19);
    const blade = art.hands.get(side);
    if (!blade) continue;
    blade.rotation.set(.92+.49*power, side*(.68-.92*power)+sweep, side*.72+.72*sweep);
    if (power>.42) {
      const tip = blade.localToWorld(new T.Vector3(0,0,dual?.55:.98));
      spray('streak',tip,v.trade.color,special?3:1,.65,special?.14:.08,{gravity:0,life:.14,noFloor:true});
    }
  }
}

function eligible(v:Traveler, e:Enemy) {
  return canTargetHostile(e) && e.state!=='return' && !e.camp.worldEvent && !e.camp.eclipseGuard &&
    !(e.state==='idle' && isBoss(e.kind)) && distance(e.g.position,player.pos)<=16 && distance(e.g.position,v.home)<=11;
}

function chooseTarget(v: Traveler, p: T.Vector3) {
  let best: Enemy | undefined, range = 9;
  for (const e of enemies) {
    const pos=e.g.position;
    if (!eligible(v,e)) continue;
    const d = distance(p,pos);
    if (d >= range || Math.abs(p.y-pos.y)>2 || !clearLane(terrain,p,pos,.22,false,.4)) continue;
    best=e; range=d;
  }
  return best;
}

function contact(v:Traveler, root:T.Object3D, target:Enemy, damage:number) {
  const {trade} = v, special=v.combo===3, p=root.position;
  const sweep=special && trade.blade==='katana';
  function inReach(e:Enemy) {
    const q=e.g.position, d=distance(p,q);
    return eligible(v,e) && d<=trade.reach+.16 && Math.abs(q.y-p.y)<1.7 &&
      (q.x-p.x)*Math.sin(root.rotation.y)+(q.z-p.z)*Math.cos(root.rotation.y)>=d*(sweep?.12:.55)
      && clearLane(terrain,p,q,.16,false,.3);
  }
  function hit(e:Enemy, strength:number) {
    const dealt = strength*damageTaken(e);
    if (dealt<=0) return;
    e.hp-=dealt;
    if (e.hp<=0) e.killedByCompanion=true;
    e.flash=.8;
    provoke(e);
    if (special && trade.blade==='rapier' && e.hp>0 && !isBoss(e.kind) && !isElite(e.kind)
        && !(e.state==='recover' && e.t>.45)) staggerEnemy(e,.45);
    burst(e.g.position.clone().add(new T.Vector3(0,.96,0)),trade.color,special?13:6,3.4,.07);
  }
  if (enemies.includes(target) && inReach(target)) hit(target,damage);
  if (sweep) {
    const second=enemies.find(e=>e!==target && inReach(e));
    if (second) hit(second, damage*.6);
  }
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
  if (target && !v.cooldown && !v.swing && d<=reach) {
    v.swing=1; v.cooldown=trade.interval;
    v.combo=v.combo%3+1;
  } else if (!target) v.combo=0;
  if (v.swing && target) {
    const move=v.combo===3 ? trade.special : trade.normal;
    const before=1-v.swing;
    v.swing=Math.max(0,v.swing-dt/move.duration);
    for (const at of move.hits) {
      if (before<at && at<=1-v.swing) contact(v,root,target,move.damage);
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
      root.name='Viajero · '+v.stock.traveler;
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

const tradePrompt = (v: Traveler) => `[ E ] ${v.stock.traveler} · Objetos raros y legendarios`;
const mon = (n:number) => n.toLocaleString('es-CL')+' mon';
// Map and merchant quote the same item. Previewing never mutates mastery or equipped stats.
export function travelerOffer(item:Weapon|Armor) {
  const blade='dmg' in item;
  const owned=blade ? owns(item.id) : ownsArmor(item.id);
  const max=blade ? MAX_WEAPON_LEVEL : MAX_ARMOR_LEVEL;
  const level=owned ? (blade ? weaponLevel(item.id) : armorLevel(item.id))
    : state.maxTravelerGear.includes(item.id) ? max : 0;
  const label=item.name+(level ? ' +'+level : '')+(level===max ? ' MÁX' : '');
  return {owned,level,label};
}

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
  const {weapon,armor,goods,traveler}=v.stock, {trade}=v;
  function gearRow(item:Weapon|Armor) {
    const blade='dmg' in item;
    const {owned,level,label}=travelerOffer(item);
    const stats=blade ? trade.weapon+' · Daño ×'+weaponDmg(item,level).toFixed(2).replace('.',',')
      : 'Armadura · Vida +'+armorHp(item,level)+' · Defensa '+Math.round(armorGuardOf(item,level)*100)+'%';
    const effect=blade && item.heal ? 'cura '+weaponHeal(item,level)+' por golpe'+(item.charge?' y carga la técnica':'')
      : !blade && item.regen ? 'regenera '+armorRegen(item,level).toLocaleString('es-CL')+' de vida/s' : item.desc;
    return {
      label, image:itemImage(blade?'armas':'armaduras',item.id),
      value:owned?'En tu poder':mon(item.price), note:stats+' · '+effect,
      disabled:owned, cls:owned?'b':state.mon>=item.price?'y':'r',
      confirmCta:!owned && state.mon>=item.price ? '¿Comprar por '+mon(item.price)+'?' : undefined,
      act() {
        if (blade ? owns(item.id) : ownsArmor(item.id)) return;
        if (state.mon<item.price) return menuStatus('Te faltan '+mon(item.price-state.mon));
        state.mon-=item.price;
        const acquired=blade ? grantWeapon(item.id,false) : grantArmor(item.id,false);
        if (!acquired) {
          state.mon+=item.price;
          return menuStatus('No se pudo adquirir la pieza.');
        }
        sfx.chime(true);
        menuStatus(label+' · Pulsa I para equipar');
      }
    };
  }
  openMenu({
    id:'traveler', title:traveler,
    sub:()=>trade.weapon+' · '+trade.skill+' · '+mon(state.mon),
    rows:()=>[...goods.map(({id,price})=>({
      label:PARTS[id].name.replace(/^./,c=>c.toUpperCase()), value:mon(price),
      note:'En tu inventario · '+partCount(id), cls:state.mon>=price?'y':'r',
      act:()=>buy(id,price)
    })),{head:true,label:'✦ LEGENDARIAS EXCLUSIVAS'},gearRow(weapon),gearRow(armor),
      {label:'Despedirse',act:closeMenu}],
    foot:'↑ ↓ Elegir · E Comprar o confirmar · Esc Salir'
  });
  return true;
}
