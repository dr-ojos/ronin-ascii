// The heroes' blade film, fracture maps and techniques in each boss's colours.
// Nothing here chooses targets, applies damage or changes the player's cut.
import { shedQuill } from './griffin-art';
import { spokeYaws } from './dungeon-bosses';
import { isLycaon, isWezaemon } from './event-balance';
import * as THREE from 'three';
import { chargeStorm, stormRelease } from './wezaemon-storm';
import { legion, type LegionKind } from './legion';
import { KINDS } from './enemies';
import { CLS, markCombatFx, tagMat } from './materials';
import { strikeMaterials } from './strike-materials';
import { spiritCut, spiritImpact } from './eteru-combat';
import { bladeFlecks, elementalImpact, styles as themes } from './melee-fx';
import type { ElementInk } from './melee-elements';
import { impactScar } from './impact-art';
import { dashStrokes, impactStroke } from './combat-strokes';
import { spray } from './particles';
import { surfaceY } from './structures';
import { quality } from './quality';
import { addVfxProp, bellSealTex, fireSealTex, frostTex, mandalaTex, sakuraSealTex, tideSealTex,
  makeCrescentSlashMat, makeEnergyPillarMat, makeShockRingMat, spawnCinematicBolt, spawnGroundSeal, spawnMiniArc } from './vfx-art';
import type { EnemyAttack } from './enemy-moves';
import { shidenGlint, shidenWindupFx, type Palette } from './shiden-fx';
import { state } from './state';
import type { Enemy, EnemyKind } from './types';

const styles: Partial<Record<EnemyKind, ElementInk['id']>> = {
  veyrak: 'rayo', neruma: 'agua', sarghel: 'fuego',
  kharven: 'fuego', naevira: 'hielo',
  velaria: 'hielo', ormun: 'fuego', saurel: 'rayo',
  mordrath: 'fuego', dargoth: 'fuego', ossyra: 'hielo',
  karvax: 'fuego', selyth: 'viento', morveth: 'fuego', nayra: 'rayo',
  noctiluma: 'viento', vorag: 'fuego', ulkra: 'viento', grathul: 'fuego', hielmora: 'hielo', azhrak: 'rayo',
  guardianViento: 'viento', tenguMayor: 'viento', tengu: 'viento', senorBosque: 'viento',
  orochiVeneno: 'viento', yamauba: 'viento', daimyoHueso: 'viento', hannya: 'viento',
  guardianAgua: 'agua', kuroOnmyoji: 'agua', kuroSombra: 'agua', taikoDemonio: 'agua',
  shidenHielo: 'hielo', yukiOnna: 'hielo', tsukuyomiHielo: 'hielo', kensei: 'hielo',
  iron: 'rayo', shidenNeon: 'rayo', guardianRayo: 'rayo', raijin: 'rayo', raijinMayor: 'rayo',
  wezaemon: 'rayo', wezaemonOscuro: 'rayo', susanooTempestad: 'rayo', kuroganeVacio: 'rayo', senorCripta: 'rayo', bishamontenOro: 'rayo'
};
const inks = new Map<EnemyKind, ElementInk>();
const galeInk: ElementInk = { id: 'viento', glow: 0xf4bc63, edge: 0xfff8de };
const tempestInk: ElementInk = { id: 'rayo', glow: 0xb887ff, edge: 0xf0ebff };
const frostInk: ElementInk = { id: 'hielo', glow: 0x6bdfff, edge: 0xf1fcff };
const bloodInk: ElementInk = { id: 'hielo', glow: 0xff2046, edge: 0xffdadd };
const judgmentInk: ElementInk = { id: 'rayo', glow: 0xff492b, edge: 0xffe3d9 };
import {isRegional,lookOf} from './realms';
export function bossInk(kind: EnemyKind, phase = 1) {
  if (kind === 'grifo') return phase > 1 ? tempestInk : galeInk;
  if (isLycaon(kind)) return phase > 1 ? bloodInk : frostInk;
  if (kind === 'wezaemon' && phase === 3) return judgmentInk;
  const known = inks.get(kind);
  if (known) return known;
  const def = KINDS[kind];
  const glow = def.boss?.aura ?? def.elite?.aura ?? (def.clone ? def.look?.eye : undefined);
  if (!glow) return;
  const id = isRegional(kind)?lookOf(kind).realm.element:styles[kind] ?? 'fuego';
  const edge = new THREE.Color(glow).lerp(new THREE.Color(id === 'fuego' ? 0xffdb84 : 0xffffff), .52).getHex();
  const ink = { id, glow, edge };
  inks.set(kind, ink);
  return ink;
}

const seals = { fuego: fireSealTex, agua: tideSealTex, viento: sakuraSealTex, rayo: bellSealTex, hielo: mandalaTex };
const plane = new THREE.PlaneGeometry(2, 2);
const pillar = new THREE.CylinderGeometry(.48, 1, 1, 24, 1, true).translate(0, .5, 0);
const dir = new THREE.Vector3(), point = new THREE.Vector3();

// Reuse the same procedural edge as the player, in the boss's own palette.
function sweep(at: THREE.Vector3, yaw: number, radius: number, span: number, ink: ElementInk,
  sign: number, echo: boolean, inner = 0) {
  spiritCut(at,yaw,ink,{radius,span:sign*span,inner,echo,tilt:sign*Math.min(.98,radius*.23)});
}

// A broken vertical crest follows the shock front after the hit. It stays
// inside the affected annulus, even for attacks with a safe centre.
const crests = strikeMaterials(4);
const crestStrip = new THREE.PlaneGeometry(1, 1, 144, 6);
function breakingCrest(at: THREE.Vector3, radius: number, inner: number, ink: ElementInk) {
  const uniforms = {
    age: { value: 0 }, radius: { value: radius }, inner: { value: inner },
    theme: { value: themes[ink.id] }, gain: { value: 1 },
    baseInk: { value: new THREE.Color(ink.glow) }, glint: { value: new THREE.Color(ink.edge) }
  };
  const material = crests.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      uniform float age,radius,inner,theme;
      varying vec2 st;
      void main(){
        st=uv;
        float a=uv.x*6.283185, v=uv.y;
        float front=1.-pow(1.-age,3.);
        float rise=sin(3.14159*pow(age,.78));
        float fin=.52+.25*sin(7.*a+3.)+.23*cos(13.*a-1.);
        float tip=.42+.9*fin;
        float twist=.15;
        if(theme==0.) tip+=.38*sin(18.*a+age*14.);
        if(theme==1.) tip*=.48+1.15*abs(2.*fract(18.*uv.x)-1.);
        if(theme==2.) tip+=.32*sin(28.*a+floor(age*12.));
        if(theme==3.) tip=.72+.24*sin(5.*a-8.*age);
        if(theme==4.) twist=.78;
        float h=rise*v*min(radius*.37,1.86)*tip;
        a+=twist*v*rise;
        float r=mix(inner,radius,front*(1.-.11*v+.05*sin(v*3.14159)));
        r=clamp(r,inner,radius);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(r*sin(a),h,r*cos(a),1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 baseInk,glint;
      uniform float age,gain,theme;
      varying vec2 st;
      void main(){
        float a=6.283185*st.x,v=st.y;
        float stream=sin(11.*a+2.6*v+6.*age)+.57*cos(23.*a-3.*v-5.*age);
        float broken=smoothstep(-.46,.48,stream-v*.61);
        float y=v-.35-.15*stream;
        if(theme==2.) y+=.15*sin(35.*a+floor(age*12.));
        if(theme==4.) y+=.19*cos(4.*a-11.*age);
        float seam=1.-smoothstep(.0,max(.042,fwidth(y)),abs(y));
        float lip=1.-smoothstep(.0,.065,abs(v-.92));
        float veil=(1.-v)*broken;
        float alpha=(.66*veil+.84*seam*(.22+broken)+lip*broken)*
          smoothstep(.0,.10,age)*(1.-smoothstep(.36,.98,age))*gain;
        if(alpha<.016) discard;
        gl_FragColor=vec4(mix(baseInk,glint,.78*max(seam,lip)),min(.9,alpha));
        #include <colorspace_fragment>
      }`
  }), CLS.fx));
  const mesh = markCombatFx(new THREE.Mesh(crestStrip, material));
  mesh.name = 'boss-crest-' + ink.id;
  mesh.position.copy(at);
  mesh.frustumCulled = false;
  addVfxProp(mesh, [], .48, p => {
    uniforms.age.value = p.t / p.life;
    uniforms.gain.value = state.viewMode === 'hybrid' ? .52 : 1;
  }).cleanup = () => crests.release(material);
}

function shock(at: THREE.Vector3, radius: number, ink: ElementInk, inner = 0, primary = true) {
  const mat = makeShockRingMat(ink.edge, ink.glow);
  const ring = markCombatFx(new THREE.Mesh(plane, mat));
  ring.position.copy(at);
  ring.position.y = surfaceY(at.x, at.z) + .15;
  if (primary && radius > inner + .35) breakingCrest(ring.position, radius, inner, ink);
  ring.rotation.x = -Math.PI / 2;
  addVfxProp(ring, [mat], .48, p => {
    const t = p.t / p.life;
    ring.scale.setScalar((radius - (radius-inner) * (1-t)**3) / .89);
    mat.uniforms.uOpacity.value = 1.18 * (1 - t*t);
  });
}

// Smaller, short-lived fractures for the rank and file. Keep the colour
// of their weapon even when the player has a different element equipped.
export function legionInk(kind:LegionKind):ElementInk {
  const {cold,aura}=legion[kind];
  return {id:cold?'viento':'fuego',glow:aura,edge:cold?0xe4ffff:0xffdf9c};
}
export function legionImpact(at:THREE.Vector3,kind:LegionKind,radius:number,yaw?:number){
  const ink=legionInk(kind),cold=legion[kind].cold;
  const ground=point.copy(at);
  ground.y=surfaceY(at.x,at.z)+.12;
  const drift=yaw===undefined?undefined:dir.set(Math.sin(yaw)*2,.34,Math.cos(yaw)*2);
  spray(cold?'glow':'streak',ground,ink.glow,cold?15:11,3.1,.104,
    {life:.34,lift:1.3,gravity:cold?-1:5,color2:ink.edge,drift});
  if(kind!=='segadorAscua')fracture(ground,radius,ink,.62);
}

function fracture(at: THREE.Vector3, radius: number, ink: ElementInk, life=1.48) {
  const scar = impactScar(at, radius, false, ink);
  addVfxProp(scar, [scar.material], life, p => {
    scar.material.uniforms.progress.value = p.t / p.life;
  }, [scar.geometry]);
}

function scatter(at: THREE.Vector3, radius: number, yaw: number, span: number, ink: ElementInk) {
  const n = quality === 'baja' ? 5 : 11;
  for (let i = 0; i < n; i++) {
    const a = yaw + span * (2 * (i + .5) / n - 1);
    dir.set(Math.sin(a), .18, Math.cos(a));
    point.copy(at).addScaledVector(dir, radius * .87);
    point.y = at.y + .12;
    bladeFlecks(point, dir, ink);
  }
}

// Leave a strip of hoarfrost up to the actual position reached, including
// when a stagger or a wall cuts the rush short. The mark itself is harmless.
function frozenTrack(en: Enemy, attack: EnemyAttack, width: number, ink: ElementInk) {
  if (attack.length < .1) return;
  const { origin, length, yaw } = attack;
  const geo = new THREE.PlaneGeometry(width*2, length, 5, Math.ceil(length*2));
  geo.rotateX(-Math.PI/2).translate(0,0,length/2).rotateY(yaw);
  const pos = geo.attributes.position;
  for (let i=0;i<pos.count;i++) pos.setY(i,surfaceY(origin.x+pos.getX(i),origin.z+pos.getZ(i))+.085);
  const mat = new THREE.ShaderMaterial({
    uniforms: { frost:{value:frostTex}, tint:{value:new THREE.Color(ink.glow)}, end:{value:0}, fade:{value:1} },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D frost;
      uniform float end, fade;
      uniform vec3 tint;
      varying vec2 vUv;
      void main(){
        float d=1.-vUv.y;
        float ice=texture2D(frost,vUv*vec2(1.,4.)).a;
        float mask=1.-smoothstep(.26,.51,abs(vUv.x-.5)-ice*.07);
        mask*=smoothstep(.0,.065,d)*(1.-smoothstep(end-.055,end,d));
        gl_FragColor=vec4(tint+ice*.53,mask*fade*(.15+.82*ice));
      }`,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  });
  const mesh=markCombatFx(new THREE.Mesh(geo,mat));
  mesh.position.set(origin.x,0,origin.z);
  addVfxProp(mesh,[mat],2.35,p=>{
    if (en.attack===attack && en.state==='charge') {
      const at=en.g.position;
      mat.uniforms.end.value=Math.min(1,Math.hypot(at.x-origin.x,at.z-origin.z)/length+.04);
    }
    mat.uniforms.fade.value=1-THREE.MathUtils.smoothstep(p.t,.71,p.life);
  },[geo]);
}

// Release in world space. The updraft lingers behind the diving griffin.
function scatterQuills(at: THREE.Vector3, yaw: number, gust: boolean) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:.85 });
  const geo = shedQuill(), count = gust ? 42 : 15;
  const quills = markCombatFx(new THREE.InstancedMesh(geo,mat,count));
  const bone = new THREE.Object3D();
  quills.position.copy(at);
  quills.rotation.y = yaw;
  quills.frustumCulled = false;
  quills.count = 0;
  addVfxProp(quills,[mat],1.62,p=>{
    const t = p.t/p.life, drift = 1-(1-t)**3;
    quills.count = count;
    for (let i=0; i<count; i++) {
      const a=i*2.4, s=Math.sin(a), v=Math.cos(a*3), turn=a+8*t;
      const side=s*(gust ? 4.2 : 1.3);
      bone.position.set(side*(1+.72*drift)+.42*Math.sin(turn),
        Math.max(.11, 2.8+.98*v+t*(2.2+s)-5.94*t*t+.21*Math.cos(turn)),
        (gust?6.3:3.1)*drift+1.71*Math.cos(a)+.23*Math.cos(turn));
      bone.rotation.set(a+6*t,turn,1.8*Math.sin(turn));
      bone.scale.setScalar((.32+.14*v)*(1-THREE.MathUtils.smoothstep(t,.64,1)));
      bone.updateMatrix();
      quills.setMatrixAt(i,bone.matrix);
    }
    quills.instanceMatrix.needsUpdate=true;
  },[geo]);
}

export function bossStrike(en: Enemy, attack: EnemyAttack, ink: ElementInk) {
  const { origin, yaw, move } = attack;
  if (en.kind === 'grifo') scatterQuills(origin,yaw,move.shape !== 'arc');
  if (isWezaemon(en.kind)) stormRelease(en.g, move.shape, en.phase === 3, move.shape === 'arc' && move.angle === Math.PI, move.shape === 'charge' ? move.duration : undefined, en.kind === 'wezaemonOscuro');
  if (isLycaon(en.kind)) {
    if (move.shape === 'charge') frozenTrack(en,attack,move.width,ink);
    if (move.shape === 'wave' || (move.shape === 'arc' && move.innerRadius === undefined)) {
      const socket = en.g.getObjectByName(move.shape === 'arc' && move.parry ? 'raking-paw' : 'jaw')!;
      socket.getWorldPosition(point);
      const drift = new THREE.Vector3(Math.sin(yaw),-.28,Math.cos(yaw)).multiplyScalar(6);
      spray('smoke',point,ink.glow,10,2,.62,{drift,life:.56,gravity:1,grow:1.4,color2:ink.edge});
      spray('streak',point,ink.edge,36,6,.17,{drift,life:.45,gravity:6,color2:ink.glow});
    }
  }
  weaponStrike(en, attack, ink, false, !!en.camp.trial && move.motion === 'crush');
}

// Recruited shadows use the same weapon geometry without the enemy AI, camera or hit stop.
export function weaponStrike(en: Pick<Enemy, 'kind' | 'scale' | 'swings'>,
  { origin, yaw, move }: Pick<EnemyAttack, 'origin' | 'yaw' | 'move'>, ink: ElementInk, ally = false, crushing = false) {
  const height = Math.min(1.85, en.scale * .94);
  const chest = origin.clone().setY(origin.y + height);
  if (move.shape === 'charge') {
    dashStrokes(origin, yaw, 1.6, ink.glow);
    shock(origin, 1.55, ink);
  } else if (move.shape === 'arc') {
    const { angle, radius, innerRadius = 0 } = move;
    if (move.heal) {
      spawnGroundSeal(origin, bellSealTex, ink.edge, { size: radius * 2, spin: -.8, life: .88 });
      return;
    }
    if (move.spokes) {
      // Each blade travels along a marked sector, leaving the gaps clear.
      spawnGroundSeal(origin, seals[ink.id], ink.glow, { size: innerRadius * 1.8, life: .63, spin: 2 });
      const sign = move.turn ? -1 : 1;
      for (const axis of spokeYaws(yaw, move.spokes)) {
        sweep(chest, axis, radius, angle, ink, sign, false, innerRadius);
        dir.set(Math.sin(axis), 0, Math.cos(axis));
        const end = origin.clone().addScaledVector(dir, radius * .84);
        end.y = surfaceY(end.x, end.z) + .21;
        impactStroke(end, axis, sign * .67, ink.edge, 1.24, false, false);
        spray('streak', end, ink.glow, 12, 4, .14, { lift: 1, gravity: 4, life: .53, color2: ink.edge });
      }
      return;
    }
    const full = angle === Math.PI, heavy = full || move.power > 1.25;
    const weapon = KINDS[en.kind].look?.weapon;
    const blunt = crushing || en.kind === 'mordrath' || en.kind === 'dargoth' || isLycaon(en.kind) || weapon === 'club' || weapon === 'bigclub' || weapon === 'drum';
    const sign = en.swings % 2 ? 1 : -1;
    if (!blunt) sweep(chest, yaw, radius, angle, ink, sign, !!(KINDS[en.kind].human?.shiden),innerRadius);
    if (full) shock(origin, radius, ink, innerRadius);
    const hit = origin.clone().addScaledVector(dir.set(Math.sin(yaw), 0, Math.cos(yaw)), full ? 0 : radius * .71);
    hit.y = surfaceY(hit.x, hit.z) + .14;
    if (!innerRadius && (blunt || full)) fracture(hit, full ? radius : radius * .57, ink);
    if (blunt && !full) shock(hit, radius * .46, ink);
    if (!full) {
      if (!blunt) hit.y += height * .68;
      impactStroke(hit, yaw, sign * .47, ink.edge, heavy ? 1.46 : 1, false, false);
    }
    if (!innerRadius) {
      elementalImpact(hit, heavy, ink);
      if (blunt || full) spiritImpact(hit,yaw,ink,Math.min(1.95,radius*.37));
    }
    // the heaviest blows hang for an instant where they land
    if (!ally && move.power >= 1.3) {
      state.hitStop = Math.max(state.hitStop, .045);
      state.shake = Math.max(state.shake, .5);
      if (!blunt && !full) shidenGlint(point.copy(hit).setY(hit.y + .2), toneOf(ink), 2.2);
    }
    scatter(blunt ? origin : chest, radius, yaw, angle, ink);
  } else if (move.shape === 'wave' || move.shape === 'volley') {
    spawnGroundSeal(origin, seals[ink.id], ink.glow, { size: 4.4, life: .78, spin: -1.8 });
    if (move.shape === 'volley') sweep(chest, yaw, 2.5, move.angle * 1.5, ink, 1, false);
  }
}

const tones = new Map<ElementInk, Palette>();
/** a boss's ink as the palette of the wind-up art shared with Shiden (shiden-fx.ts) */
function toneOf(ink: ElementInk): Palette {
  let tone = tones.get(ink);
  if (!tone) {
    const deep = new THREE.Color(ink.glow).multiplyScalar(0.55).getHex();
    tone = { core: ink.edge, mid: ink.glow, edge: deep, spark: 'glow' };
    tones.set(ink, tone);
  }
  return tone;
}

/**
 * The wind-up of a boss's move (enemy-ai.ts beginMove), so every blow is read before the ground mark
 * fills: its colour drawn into it, a ring closing on its feet for the heavy blows, a stream along the
 * line of a rush, and the glint on a blade at the beat to dodge on. Shiden has his own (shiden-boss.ts).
 */
export function bossWindup(en: Enemy, attack: EnemyAttack, ink: ElementInk) {
  const def = KINDS[en.kind];
  if (def.human?.shiden) return;
  if (isWezaemon(en.kind)) chargeStorm(en.g, attack.windup, en.phase === 3, en.kind === 'wezaemonOscuro');
  const { move } = attack;
  if (move.shape === 'zones' && move.layout === 'jaws') {
    const teeth = attack.zones.map(({x,z}) => new THREE.Vector3(x, surfaceY(x,z) + .12, z));
    let pair = 0;
    attack.animateWarning = progress => {
      while (pair * 2 < teeth.length && progress >= .08 + pair * .2) {
        for (const at of teeth.slice(pair * 2, pair * 2 + 2)) {
          spray('streak', at, move.color, 12, 1.3, .15, { lift: 4, gravity: 4, life: .4, color2: 0xf0ffff });
        }
        pair++;
      }
    };
  }
  if (move.shape === 'zones' && move.layout === 'wake') {
    // Trace the scar backwards during the warning. No delayed strikes survive a stun.
    const sites = attack.zones.map(({x,z}) => new THREE.Vector3(x, surfaceY(x,z) + .24, z));
    let lit = 0;
    attack.animateWarning = progress => {
      while (lit < sites.length && progress >= .06 + .72 * lit / sites.length) {
        const site = sites[lit];
        if (lit) spawnMiniArc(sites[lit-1], site, 0xffdded, move.color,
          { radius: .047, spread: .25, life: .22 });
        spray('streak', site, move.color, 9, 1.4, .12, { lift: 2.6, gravity: 3, life: .32, color2: 0xe095ff });
        lit++;
      }
    };
  }
  if (move.shape === 'zones' && (en.kind === 'karvax' || en.kind === 'selyth' || move.layout === 'silk')) {
    // Emit from the animated sockets towards the same locked sites that deal damage.
    const sockets = move.layout === 'silk' ? ['silk-fang', 'silk-fang-right']
      : en.kind === 'karvax' ? ['venom0'] : ['venom-1', 'venom1'];
    const tips = sockets.map(name => en.g.getObjectByName(name)!);
    const targets = attack.zones.map(({x,z}) => new THREE.Vector3(x, surfaceY(x,z) + .12, z));
    let last = -1;
    attack.animateWarning = progress => {
      const t = (progress - .58) / .42;
      if (t < 0 || Math.floor(t*30) === last) return;
      last = Math.floor(t*30);
      tips.forEach((tip, i) => {
        const from = tip.getWorldPosition(new THREE.Vector3());
        targets.forEach((to, j) => {
          if (move.layout === 'pincers' && Math.floor(j/3) !== i) return;
          if (move.layout !== 'pincers' && targets.length > 1 && j % tips.length !== i) return;
          point.lerpVectors(from,to,t);
          point.y += t*(1-t)*4;
          spray('glow',point,move.color,1,.26,.39,{life:.16,gravity:0,color2:ink.edge});
          spray('streak',point,move.color,2,1.3,.08,{life:.23,gravity:5,color2:ink.edge});
        });
      });
    };
  }
  if (move.shape === 'arc' && move.heal) return;
  const weapon = def.look?.weapon;
  const bladed = en.camp.trial ? en.camp.technique === 'viento' || en.camp.technique === 'hielo'
    : weapon === 'sword' || weapon === 'scythe' || weapon === 'spear' || !!def.human;
  const heavy = move.shape === 'arc' && (!!move.spokes || move.angle >= Math.PI * 0.95 || move.power >= 1.15);
  const sc = Math.min(en.scale, 2.6);
  shidenWindupFx(toneOf(ink), {
    at: () => en.g.position, yaw: () => attack.yaw, scale: sc,
    progress: () => attack.age / Math.max(0.01, attack.windup),
    alive: () => en.attack === attack && en.state === 'windup' && en.hp > 0 && !!en.g.parent,
    ring: heavy ? Math.min(4.5, (move.shape === 'arc' ? move.radius : 3) * 0.55) : move.shape === 'charge' ? 1.3 * sc : 0,
    motes: quality === 'baja' ? 24 : heavy ? 80 : 50,
    lane: move.shape === 'charge' ? attack.length : undefined,
    glintAt: 0.8,
    glint: bladed && move.shape !== 'zones' ? 1.5 + 0.4 * sc : 0
  });
}

/** A rush ends: it digs in where it stops, in its element. */
export function bossRushEnd(en: Enemy, attack: EnemyAttack, ink: ElementInk) {
  const at = en.g.position, yaw = attack.yaw, sc = Math.min(en.scale, 2.6);
  shock(at, 1.6 * sc, ink);
  point.set(at.x + Math.sin(yaw) * 0.6 * sc, at.y + Math.min(1.85, en.scale * .94) * .7, at.z + Math.cos(yaw) * 0.6 * sc);
  impactStroke(point, yaw, (en.swings % 2 ? 1 : -1) * .47, ink.edge, 1.1, false, false);
  point.y = surfaceY(point.x, point.z) + .14;
  elementalImpact(point, false, ink);
  state.shake = Math.max(state.shake, 0.28);
}

export function bossZone(at: THREE.Vector3, move: Extract<EnemyAttack['move'], {shape:'zones'}>, ink: ElementInk, primary: boolean, ally = false) {
  const { radius, effect } = move;
  const fire = effect === 'fire';
  if (effect === 'thunder') {
    spawnCinematicBolt(at, { coreColor: ink.edge, glowColor: ink.glow, outerColor: ink.glow,
      radius: primary ? .12 : .075, branches: primary ? 3 : 1, skyPortal: primary && !ally, groundImpact: false });
  } else {
    const mat = makeEnergyPillarMat(ink.edge, ink.glow);
    const plume = markCombatFx(new THREE.Mesh(pillar, mat));
    plume.position.copy(at);
    addVfxProp(plume, [mat], fire ? .83 : .48, p => {
      const t = p.t / p.life, r = radius * (.2 + .76 * t);
      plume.scale.set(r, (effect === 'blades' ? 5 : 3) * Math.sin(Math.sqrt(t) * Math.PI), r);
      mat.uniforms.uOpacity.value = .8 * (1 - t);
    });
  }
  shock(at, radius, ink, 0, primary);
  if (primary) {
    if (fire || effect === 'blades' || effect === 'thunder') fracture(at, radius, ink);
    else spawnGroundSeal(at, seals[ink.id], ink.edge, { size: radius*2, life: .82, spin: 1.7 });
    scatter(at, radius, 0, Math.PI, ink);
  }
  elementalImpact(at, true, ink);
  if (primary && !ally) state.shake = Math.max(state.shake, effect === 'curse' || effect === 'web' ? .14 : .26);
}

// The leading edge, not the centre of the texture, travels on the hit line.
const wavePlane = new THREE.PlaneGeometry(2, 2).translate(0, -.84, 0);
const waveMats = new Map<number, THREE.ShaderMaterial>();
export function bossWave(ink: ElementInk, width: number) {
  let mat = waveMats.get(ink.glow);
  if (!mat) {
    mat = makeCrescentSlashMat(ink.edge, ink.glow);
    waveMats.set(ink.glow, mat);
  }
  const mesh = new THREE.Mesh(wavePlane, mat);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.x = Math.PI/2 - .35;
  mesh.scale.set(width * 1.12, .8, 1);
  const crest = new THREE.Mesh(wavePlane, mat);
  crest.position.set(0, -.2, -.25);
  crest.rotation.x = .32;
  crest.scale.set(.74, .85, 1);
  mesh.add(crest);
  return mesh;
}

export function bossRushTrail(at: THREE.Vector3, yaw: number, ink: ElementInk) {
  dashStrokes(at, yaw, 1.35, ink.glow);
  const x = Math.sin(yaw), z = Math.cos(yaw);
  for (const sign of [-1, 1]) {
    dir.set(z*sign - x, .3, -x*sign - z);
    point.set(at.x + z*sign*.55, surfaceY(at.x, at.z) + .42, at.z - x*sign*.55);
    bladeFlecks(point, dir, ink);
  }
}

export function projectileFlecks(at: THREE.Vector3, velocity: THREE.Vector3, ink: ElementInk, width: number) {
  dir.copy(velocity).normalize().multiplyScalar(-1);
  const side = (Math.random() * 2 - 1) * width;
  point.set(at.x + dir.z*side, at.y, at.z - dir.x*side);
  if (width) bladeFlecks(point, dir, ink);
  else spray('streak', point, ink.edge, 2, .65, .036, { life: .18, drift: dir, gravity: 0, color2: ink.glow });
}
