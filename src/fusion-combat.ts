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
import { addVfxProp, fireSealTex, mandalaTex, spawnGroundSeal, spawnMiniArc } from './vfx-art';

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

const casts = { fenix: phoenix, caldera: volcano, corona: tempest, solNegro: eclipse };
export function startFusion(id: FusionId) {
  active.push(casts[id]());
  sfx.technique(id,'cast');
}
export function updateFusions(dt: number) {
  if (!dt) return;
  for (let i=active.length-1;i>=0;i--) if (!active[i](dt)) active.splice(i,1);
}
export function clearFusions() { active.length = 0; }
