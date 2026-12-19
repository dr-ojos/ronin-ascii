import * as THREE from 'three';
import { canTargetEnemy, enemies } from './enemies';
import { provoke, staggerEnemy } from './enemy-ai';
import { impactRing } from './fx';
import type { FusionId } from './fusion-techniques';
import { CLS, markCombatFx, tagMat } from './materials';
import { spray } from './particles';
import { panOf, sfx } from './sfx';
import { specialDamage } from './special-damage';
import { ribbons } from './special-ribbons';
import { player, state } from './state';
import { surfaceY } from './structures';
import { fragments } from './technique-art';
import { techniqueFlash } from './technique-flash';
import { TECHNIQUES } from './techniques';
import type { Enemy } from './types';
import { dmgMult } from './upgrades';
import { addVfxProp, fireSealTex, mandalaTex, tideSealTex, spawnGroundSeal, spawnMiniArc } from './vfx-art';

type Point = THREE.Vector3;
type Cast = (dt: number) => boolean;
const active: Cast[] = [];
const distance = (p: Point, q: Point) => Math.hypot(p.x-q.x,p.z-q.z);
const near = (p: Point, radius: number) => enemies.filter(e =>
  canTargetEnemy(e) && distance(e.g.position,p) <= radius + .4*e.scale);
const closest = (range: number) => near(player.pos,range).sort((a,b) =>
  distance(player.pos,a.g.position) - distance(player.pos,b.g.position));
const raised = (p: Point, h: number) => p.clone().setY(p.y+h);

function wound(id: FusionId, e: Enemy, power: number, centre: Point, push = 0) {
  if (!specialDamage(e, power*dmgMult(), id)) return;
  e.flash = 1;
  provoke(e);
  if (push) {
    e.knock.subVectors(e.g.position, centre).setY(0).normalize().multiplyScalar(push*(e.big ? .38 : 1));
    if (e.state !== 'return') staggerEnemy(e, 1.3);
  }
}

function erupt(id: FusionId, at: Point, radius: number, final: boolean) {
  const color = TECHNIQUES[id].color;
  impactRing(at,color,radius*2);
  const focus = raised(at,1.1);
  techniqueFlash(focus,color,radius);
  fragments(id,focus,color,final ? 80 : 34,9,.17);
  spray('streak',focus,0xfff3c7,final ? 54 : 23,13,.033,{gravity:15,life:.88,color2:color});
  state.shake = Math.max(state.shake, final ? .62 : .24);
  sfx.technique(id,final ? 'finish' : 'strike',panOf(at.x,at.z));
}

function aim() {
  return closest(16)[0]?.g.position.clone() ??
    player.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(player.face),0,Math.cos(player.face)),7);
}

// Sweep both passes independently, even if a frame straddles the reversal.
function phoenix(): Cast {
  const origin = player.pos.clone(), yaw = player.face, dx = Math.sin(yaw), dz = Math.cos(yaw);
  const point = origin.clone(), victims = [new Set<Enemy>(), new Set<Enemy>()];
  const leg = 1.25, reach = 18;
  let time = 0;
  ribbons('fenix',origin,leg*2+.36,(m,t,age) => {
    m.position.copy(point).y += 1.06+.55*Math.sin(age*4);
    m.rotation.y = yaw + Math.PI*THREE.MathUtils.smoothstep(age,leg-.16,leg+.16);
    const k = Math.min(1,age*5,(1-t)*7);
    m.scale.setScalar(k);
  });
  return dt => {
    const before = time;
    time += dt;
    for (let pass=0; pass<2; pass++) {
      const a = Math.max(0,before/leg-pass), b = Math.min(1,time/leg-pass);
      if (b <= a) continue;
      const low = reach*(pass ? 1-b : a), high = reach*(pass ? 1-a : b);
      for (const e of enemies) {
        if (!canTargetEnemy(e) || victims[pass].has(e)) continue;
        const x = e.g.position.x-origin.x, z = e.g.position.z-origin.z, d = x*dx+z*dz;
        const pad = .42*e.scale;
        if (d < low-pad || d > high+pad || Math.abs(x*dz-z*dx)>4.8+pad) continue;
        victims[pass].add(e);
        wound('fenix',e,pass ? 17 : 14,origin);
      }
      const dist = pass ? low : high;
      point.set(origin.x+dx*dist,0,origin.z+dz*dist);
      point.y = surfaceY(point.x,point.z);
      if (!pass && b === 1) erupt('fenix',point,3,false);
    }
    spray('ember',raised(point,1),0xffed89,4,4,.13,{gravity:-2,life:.8,color2:0xff2400});
    if (time < 2*leg) return true;
    for (const e of near(origin,5)) wound('fenix',e,9,origin,9);
    erupt('fenix',origin,5,true);
    return false;
  };
}

function volcano(): Cast {
  let time = 0, count = 0, target: Point | undefined;
  return dt => {
    time += dt;
    const last = count === 4, radius = last ? 6 : 3.7;
    if (!target && time >= 0) {
      target = aim();
      target.y = surfaceY(target.x,target.z);
      spawnGroundSeal(target,fireSealTex,0xff7321,{life:.63,size:radius*2,spin:2.7,opacity:.76});
    }
    if (time < .5 || !target) return true;
    const at = target;
    spray('ember',raised(at,.2),0xffbe4f,52,6,.14,{life:1.4,lift:1.2,gravity:4,color2:0xff2609});
    ribbons('caldera',at,1.04,(m,t) => {
      const r = radius*(1-.76*t*t);
      m.scale.set(r, Math.sin(Math.PI*Math.sqrt(t))*(last ? 1.6 : 1), r);
      m.rotation.y = .55*t;
    });
    for (const e of near(at,radius)) wound('caldera',e,last ? 16 : 8,at,last ? 14 : 0);
    erupt('caldera',at,radius,last);
    target = undefined;
    time -= .87;
    return ++count < 5;
  };
}

function tempest(): Cast {
  let time = 0, pulse = 0;
  ribbons('corona',player.pos,5.5,(m,t,age) => {
    m.position.copy(player.pos).y += .32;
    m.rotation.y = age*2;
    const k = Math.min(1,age*4,(1-t)*10);
    m.scale.set(3*k,k*(.9+.19*Math.sin(age*6.28)),3*k);
  });
  spawnGroundSeal(player.pos,mandalaTex,0x4dffdf,{life:5.4,size:7,follow:player.pos,spin:-1});
  return dt => {
    time += dt;
    if (time < .25+.95*pulse) return true;
    const last = pulse === 5;
    const from = raised(player.pos,3.1);
    for (let i=0;i<3;i++) {
      const a = time*2+2*i*Math.PI/3;
      const tip = raised(player.pos,2.6).add(new THREE.Vector3(3*Math.sin(a),0,3*Math.cos(a)));
      spawnMiniArc(raised(tip,6),tip,0xeeffff,0x24e3cf,{steps:12,radius:.044,spread:.58,life:.31});
    }
    for (const e of closest(10).slice(0,6)) {
      const to = raised(e.g.position,1.1*e.scale);
      spawnMiniArc(from,to,0xffffff,0x22ffdb,{steps:16,spread:.58,radius:last ? .105 : .07,life:.42,fork:true});
      wound('corona',e,last ? 12 : 6,player.pos,last ? 8 : 0);
    }
    erupt('corona',player.pos,last ? 6 : 3,last);
    return ++pulse < 6;
  };
}

const core = new THREE.SphereGeometry(1,40,24);
function eclipse(): Cast {
  const at = aim();
  at.y = surfaceY(at.x,at.z);
  const centre = raised(at,2.85);
  const mat = tagMat(new THREE.ShaderMaterial({
    vertexShader: `varying float rim;
      void main() {
        vec4 p = modelViewMatrix*vec4(position,1.);
        rim = 1.-clamp(dot(normalize(normalMatrix*normal),normalize(-p.xyz)),0.,1.);
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `varying float rim;
      void main() {
        vec3 c = vec3(.012,.001,.032) + vec3(.72,.08,1.)*pow(rim,2.) + vec3(1.,.85,.42)*pow(rim,5.);
        gl_FragColor = vec4(c,1.);
      }`
  }), CLS.fx);
  const m = markCombatFx(new THREE.Mesh(core,mat));
  m.position.copy(centre);
  addVfxProp(m,[mat],5,p => m.scale.setScalar(1.42*Math.min(1,p.t*2,(5-p.t)*3)));
  ribbons('solNegro',centre,5.18,(disc,t,age) => {
    disc.rotation.y = age*(1.4+t);
    disc.scale.setScalar(Math.min(1,age*2,Math.max(.02,(5-age)*2))*(1+.08*Math.sin(age*9)));
  });
  spawnGroundSeal(at,mandalaTex,0x9b42ff,{life:5.2,size:17,spin:-.74,opacity:.57});
  let time = 0, pulse = 0;
  return dt => {
    time += dt;
    const last = time >= 5, hit = pulse < 7 && time >= .42+.66*pulse;
    for (const e of near(at,9)) {
      if (last) wound('solNegro',e,30,at,16);
      else {
        if (distance(at,e.g.position)>1.15)
          e.knock.subVectors(at,e.g.position).setY(0).normalize().multiplyScalar(e.big ? 2 : 6);
        if (hit) wound('solNegro',e,8,at);
      }
    }
    if (last) {
      erupt('solNegro',at,9,true);
      ribbons('solNegro',centre,1.15,(disc,t) => {
        disc.rotation.y = -t*3;
        disc.scale.setScalar(.05+1.8*(1-(1-t)**4));
      });
      return false;
    }
    if (hit) {
      pulse++;
      sfx.technique('solNegro','strike',panOf(at.x,at.z));
      for (let i=0;i<4;i++) {
        const a = time*3+i*Math.PI/2;
        spawnMiniArc(centre,raised(at,.2).add(new THREE.Vector3(6*Math.sin(a),0,6*Math.cos(a))),
          0xffdbfe,0xb644ff,{steps:14,radius:.045,spread:.7,life:.32});
      }
    }
    return true;
  };
}


// Use game time for every impact so pausing and clearing a cast also stops its finale.
function beats(count: number, first: number, step: number, hit: (i: number, last: boolean) => void): Cast {
  let time = 0, next = 0;
  return dt => {
    time += dt;
    while (next < count && time >= first+step*next) {
      hit(next, next === count-1);
      next++;
    }
    return next < count;
  };
}

function drawIn(e: Enemy, centre: Point, speed: number) {
  if (distance(e.g.position,centre) > 1)
    e.knock.subVectors(centre,e.g.position).setY(0).normalize().multiplyScalar(speed*(e.big ? .38 : 1));
}

function harvest(): Cast {
  const life = 5.7;
  for (const side of [-1,1]) ribbons('siega',player.pos,life,(m,t,age) => {
    const end = THREE.MathUtils.smoothstep(age,5.26,life);
    const r = (side>0 ? 8.5 : 5.4)*Math.min(1,age*4)*(1+.09*Math.sin(age*10)+end*.46);
    m.position.copy(player.pos).y += .9+end*2;
    m.rotation.set(.13*Math.cos(4*age),side*age*(3.3+t*2),.14*side,'YXZ');
    m.scale.set(r,side*(1-end),r);
  });
  spawnGroundSeal(player.pos,mandalaTex,0x41f1a2,{size:12,life,spin:-1.4,follow:player.pos,opacity:.44});
  return beats(9,.3,.62,(_,last) => {
    const centre = player.pos;
    for (const e of near(centre,9)) {
      wound('siega',e,last ? 24 : 7,centre,last ? 18 : 0);
      if (!last) drawIn(e,centre,7);
      fragments('siega',raised(e.g.position,1),0xaffff2,9,6,.13);
    }
    if (last) erupt('siega',centre,9,true);
    else {
      impactRing(centre,0x64ffba,17);
      sfx.technique('siega','swing',0,.72);
    }
  });
}

function twinDragons(): Cast {
  // Each current curls around the other, then the pair closes into a single flare.
  for (const side of [-1,1]) ribbons('gemelos',player.pos,5.82,(m,_t,age) => {
    const close = THREE.MathUtils.smoothstep(age,4.85,5.34);
    m.position.copy(player.pos).y += 1.28;
    m.rotation.set(0,player.face,side*.17*Math.sin(age*5),'YXZ');
    m.scale.set(side*(1-.8*close),1+.14*Math.sin(age*8),Math.min(1,age*4)*(1+.12*close));
    if (side < 0 && age === 0) {
      m.material.uniforms.shade.value.setHex(0x150487);
      m.material.uniforms.body.value.setHex(0x107aff);
      m.material.uniforms.light.value.setHex(0x92faff);
    }
  });
  return beats(13,.24,.42,(_,last) => {
    const at = player.pos, dir = new THREE.Vector3(Math.sin(player.face),0,Math.cos(player.face));
    for (const e of near(at,last ? 18 : 16)) {
      const dx = e.g.position.x-at.x, dz = e.g.position.z-at.z;
      const d = dx*dir.x+dz*dir.z;
      if (d<0 || Math.abs(dx*dir.z-dz*dir.x)>d*.65+1) continue;
      wound('gemelos',e,last ? 28 : 5,at,last ? 18 : 0);
      fragments('gemelos',raised(e.g.position,1),0xffdc77,9,6,.14);
    }
    if (last) {
      for (const d of [4,9,14]) {
        const p = at.clone().addScaledVector(dir,d);
        p.y = surfaceY(p.x,p.z);
        const r = 2+d*.38;
        ribbons('caldera',p,.92,(m,t) => m.scale.set(r*t,1.16*Math.sin(Math.PI*t),r*t));
        impactRing(p,0xff8633,r*2);
      }
      erupt('gemelos',at.clone().addScaledVector(dir,9),7,true);
    } else {
      spray('ember',raised(at,1.3),0xfff2a2,32,6,.17,{gravity:-1,life:.84,drift:dir.multiplyScalar(24),color2:0xff3405});
      sfx.technique('gemelos','strike',0,.66);
    }
  });
}

function leviathan(): Cast {
  let at = aim();
  return beats(7,.3,.92,(_,last) => {
    if (!last) at = aim();
    at.y = surfaceY(at.x,at.z);
    const r = last ? 9 : 5.5;
    spawnGroundSeal(at,tideSealTex,0x26e6ff,{size:r*2,life:1.32,spin:1.8});
    ribbons('leviatan',at,1.38,(m,t) => {
      const width = r*(.16+.84*(1-(1-t)**4));
      m.scale.set(width,(last ? .62 : 1)*Math.sin(Math.PI*Math.sqrt(t)),width);
      m.rotation.y = 1.9*t;
    });
    const targets = near(at,r);
    for (const e of targets) wound('leviatan',e,last ? 24 : 8,at,last ? 15 : 0);
    if (!last && targets.length && player.hp>0 && player.hp<player.maxHp) {
      player.hp = Math.min(player.maxHp,player.hp+6);
      fragments('leviatan',raised(player.pos,1),0x96ffe1,22,4,.14);
    }
    spray('glow',raised(at,1),0xcfffff,58,9,.13,{gravity:20,lift:1.22,life:1.35,color2:0x1485ff});
    erupt('leviatan',at,r,last);
  });
}

function judgement(): Cast {
  // A suspended seal over the caster feeds the first hop of each chain.
  const halo = raised(player.pos,3.65);
  ribbons('juicio',halo,6.25,(m,t,age) => {
    m.position.copy(player.pos).y += 3.65+.23*Math.sin(4*age);
    m.rotation.y = age*.93;
    const r = Math.min(1,age*3,(1-t)*9)*(1.6+.18*Math.cos((age-.25)*Math.PI*2/1.16));
    m.scale.set(r,.24,r);
  });
  let time = 0, round = 0, next = .25, returning = false;
  const chain: Enemy[] = [];
  let from = raised(player.pos,1.5);
  return dt => {
    time += dt;
    while (time >= next) {
      const first = !chain.length;
      if (first && !returning) from = raised(player.pos,3.65);
      const target = returning ? chain.pop() : near(from,first ? 18 : 9)
        .filter(e => !chain.includes(e))
        .sort((a,b) => distance(a.g.position,from)-distance(b.g.position,from))[0];
      if (!target || (!returning && chain.length===8)) {
        if (returning) return false;
        if (first) {
          const point = aim();
          spawnMiniArc(raised(point,10),point,0xffffff,0xf346ff,{fork:true,life:.5});
          erupt('juicio',point,3,false);
        }
        round++;
        if (round===5) { returning = true; next = 5.85; }
        else { chain.length = 0; next = .25+round*1.16; }
        continue;
      }
      const p = raised(target.g.position,1.26*target.scale);
      if (!returning) chain.push(target);
      if (canTargetEnemy(target)) {
        const sky = raised(p,returning ? 17 : 6);
        spawnMiniArc(returning ? sky : from,p,0xfff7ef,0xd551ff,
          {steps:19,spread:.88,radius:returning ? .18 : .104,life:.53,fork:true});
        if (!returning && first) {
          spawnMiniArc(sky,p,0xffefff,0xff3bde,{fork:true,life:.61,steps:13,radius:.14});
          techniqueFlash(p,0xff6dfe,3.7);
        }
        ribbons('juicio',target.g.position,.83,(m,t) => {
          m.rotation.y = t*2.6;
          m.scale.setScalar((returning ? 1.46 : 1.03)*Math.sin(Math.PI*Math.sqrt(t)));
        });
        wound('juicio',target,returning ? 32 : 11,player.pos,returning ? 13 : 0);
        fragments('juicio',p,0xffddff,18,6,.11);
        if (returning && !chain.length) erupt('juicio',target.g.position,5,true);
        else sfx.technique('juicio','strike',panOf(p.x,p.z),first ? .9 : .48);
        from = p;
      }
      next += returning ? .12 : .108;
    }
    return true;
  };
}

function cathedral(): Cast {
  const at = aim();
  at.y = surfaceY(at.x,at.z);
  spawnGroundSeal(at,mandalaTex,0x539cff,{size:16,life:6.5,spin:.35,opacity:.57});
  ribbons('catedral',at,6.62,(m,_t,age) => {
    const collapse = THREE.MathUtils.smoothstep(age,5.3,6);
    const h = Math.min(1,age*1.6)*(1-.84*collapse);
    const r = 7.6*(1-.76*collapse)+10*THREE.MathUtils.smoothstep(age,6,6.58);
    m.scale.set(r,h,r);
    m.rotation.y = .42*age+collapse;
  });
  return beats(7,.36,.94,(i,last) => {
    const r = last ? 11 : 8;
    for (const e of near(at,r)) {
      wound('catedral',e,last ? 36 : 9,at);
      if (last) {
        const origin = distance(e.g.position,at)<.1 ? player.pos : at;
        e.knock.subVectors(e.g.position,origin).setY(0).normalize().multiplyScalar(e.big ? 7 : 19);
      } else drawIn(e,at,10);
      if (e.state !== 'return') staggerEnemy(e,last ? 1.6 : e.big ? .32 : .92);
    }
    if (last) {
      ribbons('prision',at,.94,(m,t) => {
        const r = 11*(1-(1-t)**4);
        m.scale.set(r,1.6*Math.sin(Math.PI*t),r);
      });
      erupt('catedral',at,11,true);
    } else {
      const a = Math.PI*i/3;
      for (const sign of [-1,1]) {
        const p = raised(at,6).add(new THREE.Vector3(Math.sin(a)*sign*6,0,Math.cos(a)*sign*6));
        spawnMiniArc(p,at,0xf6ffff,0x4aabff,{steps:12,radius:.09,life:.52});
      }
      impactRing(at,0x87f2ff,14);
      sfx.technique('catedral','strike',panOf(at.x,at.z));
    }
  });
}
const casts = {
  fenix: phoenix, caldera: volcano, corona: tempest, solNegro: eclipse,
  siega: harvest, gemelos: twinDragons, leviatan: leviathan, juicio: judgement, catedral: cathedral
} satisfies Record<FusionId, () => Cast>;
export function startFusion(id: FusionId) {
  active.push(casts[id]());
  sfx.technique(id,'cast');
}
export function updateFusions(dt: number) {
  if (!dt) return;
  for (let i=active.length-1;i>=0;i--) if (!active[i](dt)) active.splice(i,1);
}
export function clearFusions() { active.length = 0; }
