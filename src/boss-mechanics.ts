// What makes each boss and guardian fight differently:
//  - the stagger bar: heavy cuts and techniques fill it; full, the foe is stunned for a few seconds and
//    takes +50 % damage (each stun makes the next one need more)
//  - affixes: one to three random modifiers per boss (one per guardian) that change how the fight goes
import { advancedThunder } from './wezaemon-moves';
import { isIron } from './iron';
import { isLycaon, isWezaemon, rescaleStat } from './event-balance';
import { isLegionLord, legionCall, broodOf, golemCall, isHordeBoss, SCORPION_ESCORT_CAP } from './hordes';
import * as THREE from 'three';
import { enemies, KINDS, spawnEnemy } from './enemies';
import { blink, staggerEnemy } from './enemy-ai';
import { hurtPlayer } from './damage';
import { burst, impactRing } from './fx';
import { showMsg } from './hud';
import { collide, isFree } from './physics';
import { pullOntoDungeonFloor } from './dungeon';
import { sfx, panOf } from './sfx';
import { player, state } from './state';
import { foeRecoveryAt, level } from './progression';
import { dropHealing } from './loot';
import { surfaceY } from './structures';
import { rnd } from './utils';
import { shidenStruck, updateShidenBoss } from './shiden-boss';
import { isRonin, roninStruck, RONIN_DAZE, RONIN_STAGGER, updateRoninMaldito } from './ronin-maldito';
import { spreadSpawn } from './lair-packs';
import { isNorthernBoss } from './northern-bosses';
import { errantPoise, isWarded } from './calamity-ward';
import type { Affix, Enemy, EnemyKind } from './types';

const DAZE = { boss: 3.4, elite: 2.0 };   // seconds stunned when the bar fills
const VULNERABLE = 1.5;                    // damage taken while stunned
const NEED = { boss: 0.24, elite: 0.46 };  // share of its life worth of stagger to fill the bar
const NEED_GROWTH = 1.18;                  // each stun makes the next one a little harder
const DECAY_AFTER = 5.5;                   // seconds without stagger before the bar empties...
const DECAY = 0.06;                        // ...by this share of the bar per second

export const AFFIXES: Record<Affix, { name: string; desc: string }> = {
  acorazado: { name: 'acorazado', desc: 'recibe un 22 % menos de daño hasta que lo aturdes' },
  regenerador: { name: 'regenerador', desc: 'recupera vida poco a poco' },
  furioso: { name: 'furioso', desc: 'más rápido, ataca antes y pega más' },
  gelido: { name: 'gélido', desc: 'hace estallar escarcha donde estás' },
  invocador: { name: 'invocador', desc: 'llama a sus siervos cada poco' },
  errante: { name: 'errante', desc: 'aparece a tu espalda' },
  espinoso: { name: 'espinoso', desc: 'cortarlo te hiere a ti también' }
};
const ALL = Object.keys(AFFIXES) as Affix[];
const MINIONS: EnemyKind[] = ['oni', 'ashigaru', 'acechador', 'escudero'];

const isShiden = (en: Enemy) => en.kind === 'shidenNeon' || en.kind === 'shidenCarmesi';
const strong = (en: Enemy) => KINDS[en.kind].boss || en.kind === 'xiakeMaldito' ? 'boss' : KINDS[en.kind].elite ? 'elite' : null;
const lastStagger = new WeakMap<Enemy, number>();
const summoned = new WeakMap<Enemy, number>();
const reflectT = new WeakMap<Enemy, number>();
const frost: { owner: Enemy; at: THREE.Vector3; t: number; dmg: number }[] = [];

/** the affixes of a boss or guardian, rolled the first time they are asked for */
export function affixesOf(en: Enemy): Affix[] {
  const rank = strong(en);
  if (!rank) return [];
  if (en.affixes) return en.affixes;
  const tier = en.camp.tier, colossal = !!KINDS[en.kind].boss?.phase3, temple = !!en.camp.templeGuard, lv = en.fixedLevel ?? level();
  const n = rank === 'elite'
    ? (lv >= 40 || en.camp.dungeonRoom ? 3 : 2)
    : colossal
      ? Math.min(3, 2 + (lv >= 60 || en.camp.massAttack ? 1 : 0))   // the titans already bring phases and waves; horde lords one trick more
      : Math.min(3, Math.max(temple ? 2 : 1, 1 + (tier > 0.45 ? 1 : 0) + (tier > 0.78 ? 1 : 0) + (lv >= 55 ? 1 : 0)));
  // Solo predators have their own mobility and phase breaks.
  const pool = en.camp.trial || isNorthernBoss(en.kind) || isLycaon(en.kind) || en.kind === 'grifo' ? ALL.filter(a => a !== 'errante' && a !== 'invocador' && a !== 'regenerador')
    : en.eclipseMaster ? ALL.filter(a => a !== 'invocador') : ALL.slice();
  // No summons or reflected damage in scripted duels. Only the wolf adds frost.
  const out: Affix[] = en.kind === 'xiakeMaldito' ? ['furioso', 'acorazado', 'errante']
    : en.kind === 'lycaonSupremo' ? ['acorazado', 'furioso', 'gelido']
    : isWezaemon(en.kind) ? ['acorazado', 'furioso', 'errante'] : [];
  // Iron always wears armour. Count it as one of his rolled traits, never twice.
  if (isIron(en.kind) || en.camp.trial) out.push(...pool.splice(pool.indexOf('acorazado'), 1));
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  en.affixes = out;
  en.stagger = 0; en.staggerNeed = en.maxHp * NEED[rank] * (colossal ? 0.85 : temple || rank === 'elite' ? 1.15 : 1) * (isIron(en.kind) ? 1.45 : isShiden(en) ? 1.35 : isRonin(en) ? RONIN_STAGGER : 1); en.dazedT = 0;
  if (en.eventPower) en.staggerNeed *= en.eventPower.duel ? 1.45 : 1.2;
  en.affixT = state.time + (colossal || temple || rank === 'elite' ? rnd(3.6, 5.6) : rnd(4.6, 7.2)) * foeRecoveryAt(lv);
  if (out.includes('furioso')) { en.speed *= 1.22; en.windup *= 0.88; en.dmg = rescaleStat(en.kind, en.dmg, 1.12); }
  return out;
}
export const affixLabel = (en: Enemy) => affixesOf(en).map(a => AFFIXES[a].name).join(' · ');

/** damage taken: +50 % while stunned, -22 % for an armoured one that is not */
export function damageTaken(en: Enemy) {
  if (en.eclipseGuards) return 0;
  if ((en.dazedT ?? 0) > 0) return VULNERABLE;
  return affixesOf(en).includes('acorazado') ? 0.78 : 1;
}

/** fill the stagger bar of a boss or guardian; full, it is stunned and vulnerable */
export function addStagger(en: Enemy, amount: number) {
  const rank = strong(en);
  if (!rank || en.hp <= 0) return;
  affixesOf(en);
  if ((en.dazedT ?? 0) > 0 || isWarded(en) || errantPoise(en)) return;
  en.stagger = (en.stagger ?? 0) + amount;
  lastStagger.set(en, state.time);
  if (en.stagger < en.staggerNeed!) return;
  en.stagger = 0; en.staggerNeed! *= NEED_GROWTH;
  // Preserve a punish window even when an event boss is preparing a counter.
  en.dazedT = en.eventPower ? (en.eventPower.duel ? 1.45 : 2.1) : isIron(en.kind) ? 2.1 : isShiden(en) ? 1.7 : isRonin(en) ? RONIN_DAZE : KINDS[en.kind].boss?.phase3 ? 3.6 : en.camp.templeGuard ? 3.0 : DAZE[rank];
  staggerEnemy(en, en.dazedT);
  en.knock.set(0, 0, 0);
  const p = en.g.position, at = new THREE.Vector3(p.x, p.y + 2 * en.scale, p.z);
  burst(at, 0xffe07a, 90, 6, 0.16); impactRing(p.clone(), 0xffe07a, 3.5);
  state.hitStop = Math.max(state.hitStop, 0.14); state.shake = Math.max(state.shake, 0.5);
  sfx.taiko(1.2);
  showMsg(`¡ ${KINDS[en.kind].name.toUpperCase()} ATURDIDO !\nvulnerable · +50 % daño`, 1.6);
}

/** Phase changes still drop healing. A broken Calamity shield also stuns the titan. */
export function phaseBreak(en: Enemy) {
  if (isShiden(en)) return;   // Shiden opens each phase with his signature attack instead (shiden-boss.ts)
  const colossal = !!KINDS[en.kind].boss?.phase3;
  // Breaking a titan's ward still earns an opening. Other bosses recover after their chain.
  if (en.camp.worldEvent) {
    const opening = en.eventPower ? 1.5 : colossal ? 2.6 : 2.0;
    en.dazedT = Math.max(en.dazedT ?? 0, opening);
    staggerEnemy(en, en.dazedT);
    en.knock.set(0, 0, 0);
  }
  const p = en.g.position, k = Math.hypot(player.pos.x - p.x, player.pos.z - p.z) || 1;
  // the food lands between you and the beast: you have to step in to take it
  const x = p.x + (player.pos.x - p.x) / k * 3, z = p.z + (player.pos.z - p.z) / k * 3;
  dropHealing(x, z, Math.round(player.maxHp * (colossal ? 0.16 : 0.12)), colossal ? 2 : 1);
}

/** a katana cut landed on this foe (after its damage): stagger, and the thorns of a spiny one */
export function bossHit(en: Enemy, dealt: number, heavy: boolean) {
  if (!strong(en)) return;
  // The guardian braces while preparing a strike. Heavy cuts and hits
  // during recovery still build the full stagger bar.
  const braced = en.state === 'windup' && advancedThunder(en);
  addStagger(en, dealt * (heavy ? 2 : braced ? .3 : 1));
  shidenStruck(en);
  roninStruck(en);
  if (affixesOf(en).includes('espinoso') && (en.dazedT ?? 0) <= 0 && state.time > (reflectT.get(en) ?? 0)) {
    reflectT.set(en, state.time + 1.0);
    burst(player.pos.clone().setY(player.pos.y + 1.2), 0x9cff5a, 20, 4, 0.12);
    hurtPlayer(Math.max(3, Math.round(en.dmg * 0.26)), en.g.position, en);
  }
}

/** call some foes to fight around `around` (also the enraged bosses' reinforcements, battle.ts) */
import {isRegional,lookOf,retinue} from './realms';
export function summon(around: Enemy, kinds: EnemyKind[], n: number) {
  if(isRegional(around.kind))kinds=retinue(lookOf(around.kind).i,2);
  const camp = around.camp, b = around.g.position;
  const northern = !!camp.northernWave && around.kind === camp.boss;
  const placed = northern ? enemies.filter(e => e.camp===camp).map(e => ({x:e.g.position.x,z:e.g.position.z})) : undefined;
  const bearing = northern ? Math.atan2(player.pos.z-b.z,player.pos.x-b.x) : 0;
  if (camp.dungeonRoom && around.kind === 'mordrath') {
    const guards = enemies.filter(e => e.camp === camp && e !== around && e.hp > 0).length;
    n = Math.min(n, 6 - guards);
  }
  if (isHordeBoss(around.kind) && broodOf(around.kind) === 'escorpion') {
    const escorts = enemies.filter(e => e.camp === camp && e !== around && e.hp > 0).length;
    n = Math.min(n, (camp.dungeonRoom ? 4 : SCORPION_ESCORT_CAP) - escorts);
  }
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % kinds.length];
    let p;
    if (placed) {
      // Leave the approach open. Fall back towards the arena if the boss
      // has charged to the leash or a pillar is blocking this lane.
      p = spreadSpawn(placed, attempt => {
        const a = bearing + (i+1)*2*Math.PI/(n+1) + rnd(-.16,.16);
        const center = attempt<10 ? b : camp;
        const r = rnd(6,9);
        const point = {x:center.x+Math.cos(a)*r, z:center.z+Math.sin(a)*r};
        collide(point,.6);
        return point;
      }, (x,z) => Math.hypot(x-camp.x,z-camp.z)<camp.leash-1
        && Math.hypot(x-player.pos.x,z-player.pos.z)>=3 && isFree(x,z,1));
    } else {
      let x = b.x, z = b.z;
      for (let k = 0; k < 10; k++) {
        const a = Math.random() * Math.PI * 2, r = rnd(4, 7);
        x = b.x + Math.cos(a) * r; z = b.z + Math.sin(a) * r;
        if (isFree(x, z, 1)) break;
      }
      p = { x, z };
    }
    if (state.inDungeon) pullOntoDungeonFloor(p, b);   // isFree ignores walls seen from behind
    collide(p, 0.6);
    spawnEnemy(camp, kind, p.x, p.z);
    const e = enemies[enemies.length - 1];
    e.state = 'chase'; e.t = northern ? 1.15 + .19*i : rnd(0.4, 1);
    camp.roster.push(kind);
    const color = northern ? KINDS[around.kind].boss?.aura ?? 0xff4a30 : 0xff4a30;
    burst(new THREE.Vector3(p.x, e.g.position.y + 1, p.z), color, 40, 5, 0.14);
  }
}

/** what the stunned ones and the affixes do, every frame */
export function updateBossMechanics(dt: number) {
  updateShidenBoss();
  updateRoninMaldito();
  for (let i = frost.length - 1; i >= 0; i--) {
    const f = frost[i];
    if ((f.t -= dt) > 0) continue;
    frost.splice(i, 1);
    burst(f.at.clone().setY(f.at.y + 0.4), 0xbff4ff, 70, 7, 0.15); impactRing(f.at, 0xbff4ff, 2.6);
    sfx.taiko(0.5);
    if (Math.hypot(player.pos.x - f.at.x, player.pos.z - f.at.z) < 2.4 && hurtPlayer(f.dmg, f.at, f.owner) && !state.dead) player.snareT = Math.max(player.snareT, 1.3);
  }
  for (const en of enemies) {
    if (!strong(en) || en.hp <= 0 || en.eclipseGuards) continue;
    const affixes = affixesOf(en), p = en.g.position;
    if ((en.dazedT ?? 0) > 0) {
      en.dazedT! -= dt;
      if (Math.floor(state.time * 3) !== Math.floor((state.time - dt) * 3)) burst(new THREE.Vector3(p.x, p.y + 2.2 * en.scale, p.z), 0xffe07a, 10, 2, 0.1);
      continue;
    }
    if (state.time - (lastStagger.get(en) ?? -99) > DECAY_AFTER) en.stagger = Math.max(0, (en.stagger ?? 0) - en.staggerNeed! * DECAY * dt);
    const fighting = en.state !== 'idle' && en.state !== 'return' && !state.dead;
    const apex = !!KINDS[en.kind].boss?.phase3 || !!en.camp.templeGuard;
    // it only knits its wounds while you leave it alone: keep cutting and it cannot outheal you
    if (affixes.includes('regenerador') && fighting && !isWarded(en) && state.time - (lastStagger.get(en) ?? -99) > 3)
      en.hp = Math.min(en.maxHp, en.hp + en.maxHp * (apex ? 0.005 : 0.007) * dt);
    if (!fighting || state.time < (en.affixT ?? 0)) continue;
    // one affix acts at a time, every few seconds
    const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
    // Do not teleport the caster away from the marks during a portal combo.
    if (en.attack && en.camp.dungeonRoom && en.kind === en.camp.boss && !state.inKuroCastle) continue;
    if (isWezaemon(en.kind) && (en.attack || en.camp.wezaemonVisit?.warned)) continue;
    const active = affixes.filter(a => a === 'gelido' || a === 'invocador' || (a === 'errante' && d > 4));
    en.affixT = state.time + (apex ? rnd(4.2, 6.4) : rnd(4.8, 7.4)) * foeRecoveryAt(en.fixedLevel ?? level());
    if (!active.length) continue;
    const a = active[Math.floor(Math.random() * active.length)];
    if (a === 'gelido') {
      const at = new THREE.Vector3(player.pos.x, surfaceY(player.pos.x, player.pos.z) + 0.05, player.pos.z);
      impactRing(at, 0x7fd8ff, 2.5); burst(at.clone().setY(at.y + 0.3), 0x7fd8ff, 24, 2, 0.1);
      frost.push({ owner: en, at, t: 1.05, dmg: Math.round(en.dmg * 0.48) });
    } else if (a === 'invocador' && (summoned.get(en) ?? 0) < (apex ? 3 : 4)) {
      summoned.set(en, (summoned.get(en) ?? 0) + 1);
      if ((en.kind==='mordrath'||isLegionLord(en.kind)) && en.camp.massAttack) {
        const escorts=enemies.filter(e=>e.camp===en.camp && e!==en && e.hp>0).length;
        const pack=(isLegionLord(en.kind)?legionCall:golemCall)(en.camp.massAttack,escorts,1);
        if (pack.length) summon(en,pack,1);
        continue;
      }
      const minion = en.kind==='mordrath' ? 'golemBrasa' : isHordeBoss(en.kind) && en.kind !== 'iron' ? broodOf(en.kind) ?? 'desollado' : MINIONS[Math.floor(Math.random() * MINIONS.length)];
      summon(en, [minion], 1);
      sfx.roar({ big: false, pan: panOf(p.x, p.z) });
    } else if (a === 'errante') blink(en, true);
  }
}

/** the extra lines under a boss's life bar */
export function bossHud(en: Enemy) {
  if (!strong(en)) return '';
  const label = affixLabel(en);
  const daze = (en.dazedT ?? 0) > 0
    ? `  <span class="y">¡ ATURDIDO ! · vulnerable</span>`
    : `  aturdir [<span class="y">${'='.repeat(Math.min(12, Math.floor((en.stagger ?? 0) / en.staggerNeed! * 12)))}</span>${'-'.repeat(12 - Math.min(12, Math.floor((en.stagger ?? 0) / en.staggerNeed! * 12)))}]`;
  return (label ? `  <span class="d">${label}</span>\n` : '') + daze + '\n';
}

export function resetBossMechanics() { frost.length = 0; }
