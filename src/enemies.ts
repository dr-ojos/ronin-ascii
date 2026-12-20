// Oni: the kinds there are, the live list and spawning (mocap-rigged or procedural) at a camp.
// Their behaviour is in enemy-ai.ts; where they stand and when they appear, in encounters.ts.
import { isNorthernBoss, northernPalette, type NorthernBoss } from './northern-bosses';
import { createNorthernBoss } from './northern-model';
import { peacefulErrant } from './errant-duel';
import { rules } from './difficulty';
import { ERRANT_POWER, eventPower, eventRole, isLycaon, isWezaemon } from './event-balance';
import { dressLord } from './dungeon-regalia';
import type { Lord } from './dungeon-metal';
import { dungeonFight } from './dungeon-bosses';
import { state } from './state';
import { createBossGuard } from './boss-guard';
import { dressSurfaces } from './lord-materials';
import { styles } from './lord-styles';
import { templeArms } from './temple-trials';
import { createIron, isIron } from './iron';
import { warningDisc } from './ground-warning';
import * as THREE from 'three';
import { rigGltf } from './assets';
import { createOniWarrior, oniDrum, oniScythe, type OniLook } from './rig';
import { createHordeFoe, createSpiderBrood, createYoungScorpion } from './horde-art';
import { MINION_TINT } from './horde-minions';
import { createLairFoe } from './lair-art';
import { createBeast, type BeastLook } from './beasts';
import { createHunterModel, type HumanLook } from './hunter-model';
import { oniCostume, oniMask, oniYumi } from './oni-costume';
import { bladeGeometry } from './samurai';
import { scene } from './renderer';
import { ACTOR_LAYER } from './ascii';
import { M, CLS, COMBAT_FX_LAYER, tagTree } from './materials';
import { surfaceY } from './structures';
import { addLight, removeLights } from './lights';
import { clearEnemyAttack, type EnemyMove } from './enemy-moves';
import { rnd } from './utils';
import { legion } from './legion';
import { createEclipseFoe } from './eclipse-model';
import { eclipseAura, isEclipseFoe, type EclipseKind } from './eclipse-foes';
import { createGolem } from './golems';
import { golems, isGolem, type GolemKind } from './golem-moves';
import { createGriffin } from './griffin';
import { dressLordArt } from './lord-regalia';
import { fitLordMask } from './lord-fit';
import { cutawayBody } from './body-cutaway';
import { createLycaon, LYCAON_LEVEL, LYCAON_SCALE, SUPREME_DMG, SUPREME_HP, SUPREME_LEVEL, SUPREME_SIZE } from './lycaon';
import { createWezaemon } from './wezaemon';
import { ECLIPSE_AURA } from './wezaemon-aura';
import { level, foeDmgAt, foeHpAt, foeSpeedAt, foeWindupAt, onLevelUp } from './progression';
import type { Camp, Enemy, EnemyKind, LairKind, HordeKind, EnemyModel } from './types';

/** every kind of oni: size, toughness, speed, how hard and how far it hits, its look and its worth */
type KindDef = {
  fixedLevel?: number;
  name: string; scale: number; hp: number; speed: [number, number]; dmg: number; reach: number; windup: number;
  heavy: boolean; points: number; glyph: string;
  /** shoots instead of striking (keeps its distance) */
  ranged?: boolean;
  /** a horde caste that borrows another demon's body under its own colour (horde-minions.ts) */
  tint?: number;
  /** a sub-boss: guards a chest, glows with its own colour, its name shows over the life bar;
   *  with `enraged` it switches to a deadlier attack cycle at half health */
  elite?: { aura: number; enraged?: readonly EnemyMove[]; phase3?: readonly EnemyMove[] };
  /** a major boss changes its attack cycle at half health (or across 3 phases when phase3 is set) */
  boss?: { aura: number; enraged: readonly EnemyMove[]; phase3?: readonly EnemyMove[] };
  moves?: readonly EnemyMove[];
  /** built with the player's own body, cloth and attack animations (hunter-model.ts) instead of an oni */
  human?: HumanLook;
  /** wind-up and recovery multiplier of its moves (below 1: faster attacks and quicker counters) */
  tempo?: number;
  /** a conjured copy (shiden-boss.ts): no loot, it shatters into ice */
  clone?: boolean;
} & (
  | { creature: 'guardiaSombra' | 'lanceroSombra' | 'grifo' | LairKind | HordeKind | GolemKind | EclipseKind | RealmKind | NorthernBoss; beast?: never; look?: never }
  | { creature?: never; beast: BeastLook; look?: never }
  | { creature?: never; beast?: never; look: Omit<OniLook, 'big'>; robe: number; maskC: number }
);
import {realms,isRegional,type RealmKind} from './realms';
import {regionalModel} from './realm-model';
const localKinds={} as Record<RealmKind,KindDef>;
for(const [i,r] of realms.entries()){
  const [b,g,s]=r.ids;
  const fang=`${b}_fang` as const,rush=`${b}_rush` as const,rays=`${b}_rays` as const,field=`${b}_field` as const,signature=`${b}_signature` as const;
  const ranged=[2,3,5,7].includes(i);
  localKinds[b]={name:r.names[0],creature:b,scale:[2.12,1.84,1.86,1.73,1.68,1.95,1.83,1.62][i],
    hp:[64,72,62,68,81,63,88,77][i],speed:i===0?[5.1,5.8]:ranged?[3.7,4.4]:[3.1,3.8],
    dmg:25+i%3,reach:ranged?11:4.1,windup:1.2,heavy:!ranged,ranged,points:2600,glyph:r.names[0][0],
    moves:ranged?[rays,field,fang]:[rush,fang,field],
    boss:{aura:r.aura,enraged:[field,signature,fang,rays],phase3:[signature,ranged?rays:rush,field,fang,signature,rays]}};
  localKinds[g]={name:r.names[1],creature:g,scale:i===2?1.21:1.04,hp:i===4?11:7,speed:[4.3,5.1],dmg:16,reach:2.4,windup:.86,
    heavy:i===4||i===6,points:315,glyph:'v',moves:[`${g}_rush`,`${g}_blade`,`${g}_blade`]};
  localKinds[s]={name:r.names[2],creature:s,scale:1.03,hp:5,speed:[3.9,4.7],dmg:14,reach:10,windup:1.1,
    heavy:false,ranged:true,points:325,glyph:'s',moves:[`${s}_spell`,`${s}_rays`]};
}
// Both Shidens wear the same fitted suit, including their recruited copies.
const shidenSuit: HumanLook = {
  form: 'katana', len: 1.37, cloth: 0x413e49, trim: 0x756165, armor: 0x262329,
  hakama: 0x34313c, skin: 0x896563, mask: 0x29262c, steel: 0x39424b
};
const ironFrame = {
  scale: 1.59, speed: [4.15, 4.65] as [number, number], reach: 3.85, windup: .86,
  heavy: true, glyph: 'I', robe: 0x080c1b, maskC: 0x162241
};
// The two duelists share a level and base rolls. Apply the Errant's advantage
// after the boss, region and difficulty multipliers, without granting a boss roster.
const darkDuel = { fixedLevel: 130, hp: 216, speed: [6.4, 6.8] as [number, number], dmg: 43.52 };

export const KINDS: Record<EnemyKind, KindDef> = {
  ...localKinds,
  veyrak: { name:'Veyrak, Dragón de la Tormenta', creature:'veyrak', scale:1.73, hp:89, speed:[4.1,4.8], dmg:27, reach:4.7, windup:1.1, heavy:true, points:3150, glyph:'V',
    moves:['skyBolt','skyDive','skyJaw'], boss:{aura:northernPalette.veyrak.aura,enraged:['skyBreak','skyJaw','skyBolt','skyDive'],
      phase3:['skyTempest','skyJaw','skyBreak','skyBolt','skyDive']} },
  neruma: { name:'Neruma, Oráculo de las Mareas', creature:'neruma', scale:1.78, hp:78, speed:[3.6,4.3], dmg:25, reach:11, windup:1.2, heavy:false, ranged:true, points:2950, glyph:'N',
    moves:['deepFan','deepPool','deepEye'], boss:{aura:northernPalette.neruma.aura,enraged:['deepSink','deepPool','deepFan'],
      phase3:['deepTomb','deepEye','deepFan','deepPool','deepSink']} },
  sarghel: { name:'Sarghel, Segador de las Cuatro Hoces', creature:'sarghel', scale:1.79, hp:84, speed:[3.9,4.5], dmg:26, reach:4.6, windup:1, heavy:true, points:3050, glyph:'S',
    moves:['redHunt','redReap','redCross'], boss:{aura:northernPalette.sarghel.aura,enraged:['redClock','redHunt','redReap','redCross'],
      phase3:['redEclipse','redClock','redHunt','redReap','redCross']} },
  velaria: { name:'Velaria, Madre del Velo', creature:'velaria', scale:1.54, hp:36, speed:[3.9,4.4], dmg:23, reach:12, windup:1.1, heavy:false, points:1320, glyph:'V', ranged:true,
    moves:['veilHymn','veilWake','veilHarvest'], elite:{aura:eclipseAura.velaria,enraged:['veilCircle','veilHarvest','veilHymn','veilWake']} },
  polillaSepulcral: { name:'Polilla sepulcral', creature:'polillaSepulcral', scale:1.02, hp:4, speed:[4.2,4.9], dmg:12, reach:9, windup:1.1, heavy:false, points:225, glyph:'m', ranged:true,
    moves:['graveDust','mothDive'] },
  ormun: { name:'Ormun, Padre de las Piras', creature:'ormun', scale:1.67, hp:44, speed:[3.1,3.6], dmg:26, reach:4.2, windup:1, heavy:true, points:1370, glyph:'U',
    moves:['kilnHorns','kilnFist','kilnRift'], elite:{aura:eclipseAura.ormun,enraged:['kilnBurst','kilnHorns','kilnRift','kilnFist']} },
  canPira: { name:'Mastín de escoria', creature:'canPira', scale:1.08, hp:5, speed:[5.2,5.9], dmg:14, reach:2.3, windup:.64, heavy:false, points:230, glyph:'h',
    moves:['pyreLeap','pyreBite','pyreBite'] },
  saurel: { name:'Saurel, Serafín del Eclipse', creature:'saurel', scale:1.91, hp:74, speed:[3.6,4.1], dmg:27, reach:4.6, windup:1.1, heavy:true, points:2680, glyph:'S',
    moves:['sunFeathers','sunFall','sunClaw'], boss:{aura:eclipseAura.saurel,enraged:['sunPsalm','sunFall','sunClaw','sunFeathers'],
      phase3:['sunCorona','sunClaw','sunFeathers','sunFall','sunPsalm']} },
  penitente: { name:'Penitente del Sol Rojo', creature:'penitente', scale:1.16, hp:7, speed:[3.2,3.8], dmg:16, reach:2.7, windup:.82, heavy:true, points:290, glyph:'p',
    moves:['redMarch','redVow'] },
  mordrath: { name: golems.mordrath.name, creature: 'mordrath', scale: 2.85, hp: 96, speed: [3.1,3.6], dmg: 28, tempo: .96, reach: 5.7, windup: 1.25, heavy: true, points: 3100, glyph: 'M',
              moves: ['titanCrucible','titanHook','titanCleave','titanMarch'],
              boss: { aura: golems.mordrath.aura, enraged: ['titanHarvest','titanCrucible','titanMarch','titanSplinters','titanCleave'],
                      phase3: ['titanEclipse','titanSplinters','titanHarvest','titanCrucible','titanMarch'] } },
  golemBrasa: { name: golems.golemBrasa.name, creature: 'golemBrasa', scale: 1.08, hp: 6, speed: [3.4, 4.1], dmg: 14, reach: 2.6, windup: .86, heavy: true, points: 235, glyph: 'g',
                moves: ['slagRush', 'slagPunch', 'slagPunch'] },
  golemAnima: { name: golems.golemAnima.name, creature: 'golemAnima', scale: .95, hp: 4, speed: [3.6, 4.2], dmg: 12, reach: 9, windup: .99, heavy: false, points: 225, glyph: 'v', ranged: true,
                moves: ['soulSplinter', 'soulClaw'] },
  dargoth: { name: golems.dargoth.name, creature: 'dargoth', scale: 1.59, hp: 43, speed: [3.1, 3.6], dmg: 26, reach: 4.14, windup: 1.05, heavy: true, points: 1220, glyph: 'D',
             moves: ['furnaceVault', 'furnaceFist', 'furnaceFault', 'furnaceFist'],
             elite: { aura: golems.dargoth.aura, enraged: ['furnaceRuin', 'moltenKnell', 'furnaceFist', 'furnaceFault'] } },
  ossyra: { name: golems.ossyra.name, creature: 'ossyra', scale: 1.4, hp: 35, speed: [4.1, 4.7], dmg: 23, reach: 12, windup: 1.12, heavy: false, points: 1260, glyph: 'O', ranged: true,
            moves: ['soulShards', 'soulDrift', 'soulReap', 'soulOrbit'],
            elite: { aura: golems.ossyra.aura, enraged: ['soulTempest', 'soulJudgment', 'soulShards', 'soulOrbit'] } },
  // the club-wielding oni: the common one
  oni:      { name: 'oni', scale: 1, hp: 3, speed: [2.8, 3.6], dmg: 11, reach: 1.55, windup: 0.55, heavy: false, points: 100, glyph: 'o',
              look: { tint: 0x23202a, mask: 0x66301f, weapon: 'club' }, robe: 0x6a2a6a, maskC: 0xe6ddc8 },   // fired-clay skin
  // a quick spearman: weak, fast, strikes from further away with almost no warning
  ashigaru: { name: 'lancero', scale: 0.88, hp: 2, speed: [4.2, 4.8], dmg: 8, reach: 2.3, windup: 0.34, heavy: false, points: 120, glyph: 'y',
              look: { tint: 0x1c2a3a, mask: 0x2f5f8e, eye: 0xbfe8ff, weapon: 'spear' }, robe: 0x2a3a5a, maskC: 0x6a9ac8 },
  // an archer: keeps its distance and shoots arrows you can dodge (SPACE) or outrun
  arquero:  { name: 'arquero', scale: 0.92, hp: 2, speed: [3.2, 3.6], dmg: 9, reach: 13, windup: 0.9, heavy: false, points: 150, glyph: 'a',
              look: { tint: 0x2a2a18, mask: 0xc9a227, eye: 0xff4020, weapon: 'bow' }, robe: 0x5a5a2a, maskC: 0xe8c860 },
  // a brute: slow and tough, slams the ground around it (no facing needed: step back or dodge)
  bruto:    { name: 'bruto', scale: 1.28, hp: 7, speed: [2.0, 2.3], dmg: 20, reach: 2.6, windup: 0.85, heavy: true, points: 300, glyph: 'B',
              look: { tint: 0x1a2a1c, mask: 0x3f7a3a, eye: 0xfff060, weapon: 'bigclub' }, robe: 0x2a4a2a, maskC: 0x6aa860 },
  escudero: { name: 'escudero oni', scale: 1.05, hp: 4, speed: [2.6, 3.0], dmg: 12, reach: 1.7, windup: 0.62, heavy: false, points: 180, glyph: 'E',
              look: { tint: 0x35322a, mask: 0xb99247, eye: 0xffe99c, weapon: 'club', shield: true }, robe: 0x5c4828, maskC: 0xb99247 },
  acechador: { name: 'acechador', scale: 0.85, hp: 3, speed: [4.7, 5.2], dmg: 13, reach: 1.5, windup: 0.55, heavy: false, points: 180, glyph: 'v',
               look: { tint: 0x261b24, mask: 0xcb392f, eye: 0xff7150, weapon: 'sword' }, robe: 0x55243c, maskC: 0xcb392f, moves: ['pounce'] },
  hechicero: { name: 'hechicero oni', scale: 0.98, hp: 3, speed: [2.9, 3.3], dmg: 15, reach: 11, windup: 0.95, heavy: false, points: 220, glyph: 'h', ranged: true,
               look: { tint: 0x372041, mask: 0xb267da, eye: 0xe3a6ff, weapon: 'staff' }, robe: 0x552f69, maskC: 0xb267da, moves: ['curse'] },
  guadanero: { name: 'guadañero', scale: 1.12, hp: 4, speed: [2.9, 3.3], dmg: 14, reach: 3.3, windup: 0.75, heavy: false, points: 220, glyph: 'g',
               look: { tint: 0x28473f, mask: 0x74ad8c, eye: 0xcdffd3, weapon: 'scythe' }, robe: 0x2c4b3e, maskC: 0x74ad8c,
               moves: ['hook', 'staffStrike'] },
  piromante: { name: 'piromante de las brasas', scale: 1.01, hp: 4, speed: [2.8, 3.2], dmg: 15, reach: 12, windup: 1, heavy: false, points: 250, glyph: 'f', ranged: true,
               look: { tint: 0x593221, mask: 0xed672d, eye: 0xffc160, weapon: 'staff', crest: 'halo' }, robe: 0x664129, maskC: 0xea6c2d, moves: ['fire'] },
  duelista: { name: 'duelista de marfil', scale: 1.12, hp: 6, speed: [3.8, 4.2], dmg: 16, reach: 3.2, windup: 0.8, heavy: false, points: 290, glyph: 'd',
              look: { tint: 0x344257, mask: 0xe5d9bf, eye: 0xffd194, weapon: 'sword', crest: 'crescent' }, robe: 0x384963, maskC: 0xe5d9bf,
              moves: ['riposte', 'blade'] },
  tambor: { name: 'tambor de guerra', scale: 1.14, hp: 6, speed: [2.7, 3.1], dmg: 15, reach: 3, windup: 0.8, heavy: false, points: 325, glyph: 'm',
            look: { tint: 0x423a18, mask: 0xd5a84f, eye: 0xccffa0, weapon: 'drum' }, robe: 0x585526, maskC: 0xd5a84f, moves: ['rally', 'staffStrike'] },
  sombra: { name: 'sombra del bambú', scale: 0.96, hp: 6, speed: [4.4, 4.9], dmg: 18, reach: 3, windup: 0.57, heavy: false, points: 340, glyph: 's',
            look: { tint: 0x251e3d, mask: 0x9577d1, eye: 0xe7bcff, weapon: 'sword', crest: 'feathers' }, robe: 0x352245, maskC: 0x9577d1,
            moves: ['shadowCut', 'pounce'] },
  coloso: { name: 'coloso de obsidiana', scale: 1.48, hp: 13, speed: [2.3, 2.6], dmg: 26, reach: 3.5, windup: 1, heavy: true, points: 490, glyph: 'Q',
            look: { tint: 0x22262d, mask: 0x48677d, eye: 0x8be8ff, weapon: 'bigclub', plated: true }, robe: 0x292e3b, maskC: 0x48677d,
            moves: ['shockwave', 'crush'] },
  verdugo: { name: 'Verdugo de las Ánimas', scale: 1.27, hp: 9, speed: [2.85, 3.4], dmg: 19, reach: 3.6, windup: 0.76, heavy: true, points: 420, glyph: '†',
    look: { tint: 0x1a1927, mask: 0x935c32, eye: 0xd8abff, weapon: 'scythe', crest: 'antlers', spikes: true,
      plated: true, cape: true, thirdEye: true, neonTrim: 0x9840ed }, robe: 0x382344, maskC: 0xb47e46, moves: ['hook','shadowCut','curse'] },
  raiju: { name: 'Raijū, lobo del trueno', scale: 1.09, hp: 10, speed: [5.2, 5.9], dmg: 16, reach: 5.5, windup: 0.69, heavy: false, points: 410, glyph: 'R',
    beast: { species: 'wolf', coat: 0x273755, trim: 0x9bdeef, eye: 0x7dffff, saddle: 0x141735, alpha: true, thunder: true },
    moves: ['thunder','alphaPounce','bite'] },
  lobo: { name: 'lobo gris', scale: 0.69, hp: 3, speed: [5.6, 6.2], dmg: 10, reach: 4, windup: 0.56, heavy: false, points: 130, glyph: 'w',
          beast: { species: 'wolf', coat: 0x5f6573, trim: 0x98999d, eye: 0xffd293 }, moves: ['wolfPounce', 'bite'] },
  loboAlfa: { name: 'lobo alfa', scale: 0.86, hp: 7, speed: [6.1, 6.5], dmg: 15, reach: 5, windup: 0.62, heavy: false, points: 250, glyph: 'W',
              beast: { species: 'wolf', coat: 0xbac6d1, trim: 0x657485, eye: 0xffbb66, alpha: true }, moves: ['alphaPounce', 'bite'] },
  oso: { name: 'oso pardo', scale: 1.26, hp: 15, speed: [2.9, 3.2], dmg: 24, reach: 3.3, windup: 0.85, heavy: true, points: 470, glyph: 'U',
         beast: { species: 'bear', coat: 0x594031, trim: 0x997457, eye: 0xcfa974 }, moves: ['bearSwipe', 'bearRush', 'bearSwipe'] },
  jabali: { name: 'jabalí', scale: 1.14, hp: 5, speed: [3.2, 3.8], dmg: 15, reach: 7, windup: 0.75, heavy: true, points: 190, glyph: 'j',
            beast: { species: 'boar', coat: 0x56514a, trim: 0x8d7662, eye: 0xffa873 }, moves: ['boarRush'] },
  segadorAscua: { name:'Segador de ascuas', creature:'segadorAscua', scale:.95, hp:3, speed:[5.1,5.8], dmg:11, reach:2.35, windup:.69, heavy:false, points:135, glyph:'s',
    moves:['coalFlank','coalScythes','coalScythes'] },
  lanceroFosa: { name:'Lancero de la fosa', creature:'lanceroFosa', scale:1.03, hp:5, speed:[3.7,4.2], dmg:13, reach:3.4, windup:.84, heavy:false, points:170, glyph:'l',
    moves:['pitThrust','pitMarch','pitThrust'] },
  lamiaLuto: { name:'Lamia del luto', creature:'lamiaLuto', scale:1.04, hp:4, speed:[3.6,4.1], dmg:12, reach:10, windup:1.1, heavy:false, points:185, glyph:'L', ranged:true,
    moves:['dirge','lament','dirge'] },
  arpiaHumo: { name:'Arpía del humo', creature:'arpiaHumo', scale:.92, hp:3, speed:[4.65,5.2], dmg:11, reach:2, windup:.85, heavy:false, points:155, glyph:'a',
    moves:['duskDive','duskTalon'] },
  kharven: { name:'Kharven, Carnicero de Bronce', creature:'kharven', scale:1.84, hp:79, speed:[3.6,4.2], dmg:27, reach:4.35, windup:1.02, heavy:true, points:2570, glyph:'K',
    moves:['bronzeRush','bronzeChop','bronzeAnvils'], boss:{aura:legion.kharven.aura,enraged:['bronzeWhirl','bronzeAnvils','bronzeRush','bronzeChop'],
      phase3:['bronzeTribute','bronzeWhirl','bronzeRush','bronzeAnvils']} },
  naevira: { name:'Náevira, Reina de las Espinas', creature:'naevira', scale:1.68, hp:69, speed:[4.1,4.7], dmg:25, reach:12, windup:1.1, heavy:false, points:2640, glyph:'N', ranged:true,
    moves:['thornGale','thornBloom','thornRing'], boss:{aura:legion.naevira.aura,enraged:['thornStep','thornStorm','thornBloom','thornGale'],
      phase3:['thornWinter','thornStep','thornBloom','thornStorm']} },
  desollado: { name: 'desollado', scale: .97, hp: 3, speed: [5.2, 5.9], dmg: 10, tempo: .92, reach: 4.4, windup: .71, heavy: false, points: 110, glyph: 'h',
              creature: 'desollado', moves: ['coalLeap', 'coalRend', 'packPounce', 'coalBite'] },
  arieteBasalto: { name: 'ariete de basalto', scale: 1.31, hp: 9, speed: [3.1, 3.6], dmg: 17, tempo: .94, reach: 5.9, windup: 1.08, heavy: true, points: 245, glyph: 'b',
                   creature: 'arieteBasalto', moves: ['faultBreach', 'faultSplit', 'faultRush', 'faultStomp'] },
  acolitoVelo: { name: 'acólito del velo', scale: .95, hp: 5, speed: [3.6, 4.1], dmg: 12, tempo: .94, reach: 10, windup: 1.23, heavy: false, points: 170, glyph: 'v',
             creature: 'acolitoVelo', ranged: true, moves: ['moonDust', 'veilNeedles', 'veilFork'] },
  brasero: { name: 'brasero errante', scale: .84, hp: 2, speed: [5.6, 6.2], dmg: 9, tempo: .9, reach: 4.6, windup: .6, heavy: false, points: 120, glyph: 'e',
             creature: 'desollado', tint: MINION_TINT.brasero, moves: ['emberDash', 'emberBurst', 'emberDash'] },
  heraldo: { name: 'heraldo de la horda', scale: 1.16, hp: 8, speed: [3.2, 3.6], dmg: 14, tempo: .95, reach: 3.4, windup: 1, heavy: true, points: 280, glyph: 'H',
             creature: 'arieteBasalto', tint: MINION_TINT.heraldo, moves: ['bannerSlam', 'bannerSweep'] },
  tejedorGrieta: { name: 'tejedor de grietas', scale: 1.02, hp: 5, speed: [3.4, 3.9], dmg: 12, tempo: .94, reach: 11, windup: 1.2, heavy: false, points: 210, glyph: 't',
                   creature: 'acolitoVelo', tint: MINION_TINT.tejedorGrieta, ranged: true, moves: ['riftPools', 'riftLash', 'riftLash'] },
  verdugoInfernal: { name: 'verdugo infernal', scale: 1.32, hp: 13, speed: [3.8, 4.3], dmg: 19, tempo: .92, reach: 3.6, windup: .9, heavy: true, points: 380, glyph: 'X',
                     creature: 'desollado', tint: MINION_TINT.verdugoInfernal, moves: ['hellGuard', 'executionCleave', 'bloodSweep', 'hellGuard'] },
  vorag: { name: 'Vórag, Señor de la Caldera', scale: 1.77, hp: 72, speed: [4.3, 4.9], dmg: 27, tempo: .84, reach: 4.2, windup: .86, heavy: true, points: 2200, glyph: 'V',
           creature: 'vorag', moves: ['tripleHowl', 'hellPounce', 'hellBite', 'hellRush'],
           boss: { aura: 0xff571c, enraged: ['calderaVault', 'pyre', 'hellPounce', 'hellHunt', 'hellBite'],
                   phase3: ['calderaRupture', 'hellHunt', 'pyre', 'hellPounce', 'calderaVault', 'tripleHowl'] } },
  noctiluma: { name: 'Noctiluma, Oráculo del Velo', scale: 1.57, hp: 64, speed: [4.1, 4.6], dmg: 25, tempo: .85, reach: 12, windup: 1.1, heavy: false, points: 2200, glyph: 'M',
               creature: 'noctiluma', ranged: true, moves: ['moonBloom', 'veilStep', 'wingGale', 'moonDust'],
               boss: { aura: 0x58ffea, enraged: ['veilStep', 'moonHalo', 'veilPrison', 'wingGale', 'moonBloom'],
                       phase3: ['veilPrison', 'moonEclipse', 'veilStep', 'moonHalo', 'wingGale', 'moonBloom'] } },
  ulkra: { name: 'Ulkra, Madre de la Jauría', scale: 1.62, hp: 66, speed: [5, 5.6], dmg: 24, tempo: .83, reach: 5, windup: .8, heavy: false, points: 2300, glyph: 'U',
           creature: 'ulkra', moves: ['motherPounce', 'venomSpit', 'rendFrenzy', 'motherPounce'],
           boss: { aura: 0x9dff3c, enraged: ['huntingCircle', 'venomSpit', 'rendFrenzy', 'webSnare', 'motherPounce'],
                   phase3: ['broodFeast', 'huntingCircle', 'rendFrenzy', 'howlFan', 'webSnare', 'motherPounce'] } },
  grathul: { name: 'Grathul, Coloso de Basalto', scale: 2.02, hp: 84, speed: [3.4, 3.9], dmg: 29, tempo: .88, reach: 5, windup: 1.1, heavy: true, points: 2500, glyph: 'G',
             creature: 'grathul', moves: ['basaltSlam', 'magmaBreach', 'slagLine', 'basaltSlam'],
             boss: { aura: 0xffa22a, enraged: ['quakeVault', 'magmaBreach', 'slagCross', 'faultFan', 'basaltSlam'],
                     phase3: ['mountainFall', 'quakeVault', 'slagCross', 'cinderNova', 'magmaBreach', 'faultFan'] } },
  hielmora: { name: 'Hielmora, Reina de la Escarcha', scale: 1.6, hp: 62, speed: [4, 4.5], dmg: 24, tempo: .85, reach: 12, windup: 1.12, heavy: false, points: 2500, glyph: 'H',
              creature: 'hielmora', ranged: true, moves: ['frostSpikes', 'rimeStep', 'glacialFan', 'frostSpikes'],
              boss: { aura: 0x9fe6ff, enraged: ['rimeStep', 'icicleCross', 'frostRing', 'glacialFan', 'snowCrown'],
                      phase3: ['whiteCage', 'frozenEye', 'rimeStep', 'icicleCross', 'snowCrown', 'glacialFan'] } },
  azhrak: { name: 'Azhrak, Heraldo de la Tormenta', scale: 1.8, hp: 70, speed: [4.6, 5.2], dmg: 26, tempo: .84, reach: 6, windup: .9, heavy: true, points: 2700, glyph: 'A',
            creature: 'azhrak', moves: ['stormLunge', 'boltLine', 'thunderFan', 'stormLunge'],
            boss: { aura: 0xa78bff, enraged: ['skyStep', 'boltLine', 'stormLunge', 'thunderFan', 'stormCross'],
                    phase3: ['heavenSplit', 'skyStep', 'stormCross', 'thunderCrown', 'stormLunge', 'boltLine'] } },
  karvax: { name: 'Kárvax, Aguijón de la Caldera', scale: 1.8, hp: 68, speed: [3.6, 4.3], dmg: 23, tempo: 1.04, reach: 4.4, windup: 1, heavy: true, points: 2450, glyph: 'K',
            creature: 'karvax', moves: ['carapaceRush', 'ironPincer', 'cinderSting', 'faultTeeth'],
            boss: { aura: 0xff5016, enraged: ['burningClasp', 'faultTeeth', 'carapaceRush', 'cinderSting'],
                    phase3: ['calderaMaul', 'faultTeeth', 'burningClasp', 'cinderSting'] } },
  selyth: { name: 'Sélyth, Reina de las Dos Colas', scale: 1.67, hp: 59, speed: [4.4, 5.1], dmg: 20, tempo: 1.02, reach: 12, windup: 1.12, heavy: false, points: 2550, glyph: 'Y',
            creature: 'selyth', ranged: true, moves: ['jadeSpines', 'queenKiss', 'queenScissors'],
            boss: { aura: 0x48ffea, enraged: ['twinStings', 'broodDance', 'queenScissors', 'queenKiss'],
                    phase3: ['hiveSentence', 'jadeSpines', 'twinStings', 'broodDance', 'queenScissors'] } },
  morveth: { name: 'Mórveth, Viuda del Osario', scale: 1.76, hp: 76, speed: [4.1, 4.7], dmg: 26, tempo: .9, reach: 4.1, windup: 1.08, heavy: true, points: 2450, glyph: 'M',
             creature: 'morveth', moves: ['widowLeap', 'widowBite', 'bloodShroud', 'widowBite'],
             boss: { aura: 0xff293d, enraged: ['widowHunt', 'bloodShroud', 'widowLeap', 'widowBite'],
                     phase3: ['widowFeast', 'bloodShroud', 'widowHunt', 'widowBite'] } },
  nayra: { name: 'Náyra, Hilandera del Vacío', scale: 1.64, hp: 69, speed: [4.5, 5.3], dmg: 24, tempo: .88, reach: 13, windup: 1.12, heavy: false, points: 2550, glyph: 'N',
           creature: 'nayra', ranged: true, moves: ['voidCocoon', 'silkStep', 'silkFan', 'abyssKnots'],
           boss: { aura: 0xb178ff, enraged: ['silkDance', 'abyssKnots', 'voidCocoon', 'silkFan'],
                   phase3: ['voidLoom', 'voidCocoon', 'silkDance', 'abyssKnots'] } },
  goblin: { name: 'goblin de zarzas', scale: 0.91, hp: 2, speed: [4.2, 4.8], dmg: 8, reach: 4.2, windup: 0.61, heavy: false, points: 125, glyph: 'z',
            creature: 'goblin', moves: ['thornLeap', 'thornClaw'] },
  chamanGoblin: { name: 'chamán goblin', scale: 1, hp: 3, speed: [3, 3.4], dmg: 10, reach: 10, windup: 1.14, heavy: false, points: 190, glyph: 'u', ranged: true,
                  creature: 'chamanGoblin', moves: ['wisp', 'mistLine'] },
  kabuto: { name: 'escarabajo de ónice', scale: 1.1, hp: 5, speed: [2.6, 3.2], dmg: 13, reach: 5.6, windup: 0.92, heavy: true, points: 240, glyph: 'k',
            creature: 'kabuto', moves: ['hornRush', 'hornLift'] },
  arana: { name: 'araña de seda', scale: 1.08, hp: 4, speed: [3.5, 4.0], dmg: 11, reach: 9, windup: 0.82, heavy: false, points: 205, glyph: '8', ranged: true,
           beast: { species: 'spider', coat: 0x382c43, trim: 0x946d74, eye: 0xffb05c }, moves: ['web', 'bite'] },
  escorpion: { name: 'escorpión de cristal', scale: 1.12, hp: 6, speed: [4.0, 4.5], dmg: 16, reach: 9.5, windup: 0.72, heavy: false, points: 270, glyph: 'c',
               beast: { species: 'scorpion', coat: 0x4fd2f5, trim: 0xc8f8ff, eye: 0xffffff }, moves: ['scorpionSting', 'crystalShard'] },
  espectro: { name: 'samurái espectral', scale: 1.11, hp: 7, speed: [3.3, 3.7], dmg: 16, reach: 10, windup: 0.9, heavy: false, points: 315, glyph: 'S',
              look: { tint: 0x314861, mask: 0xa1c9d8, eye: 0xbbfcff, weapon: 'sword', crest: 'halo' }, robe: 0x3d6079, maskC: 0xa1c9d8,
              moves: ['crescent', 'shadowCut'] },
  // major bosses, with separate attack cycles for each phase
  jefe:     { name: 'oni sepulcral', scale: 1.58, hp: 21, speed: [2.4, 2.6], dmg: 25, reach: 3.3, windup: 0.67, heavy: true, points: 720, glyph: 'O',
              look: { tint: 0x3d1e12, mask: 0xad6037, eye: 0xffb353, weapon: 'bigclub' }, robe: 0x8a1a14, maskC: 0xc06038,
              moves: ['crush', 'slam'], boss: { aura: 0xff8a44, enraged: ['quake', 'crush', 'slam'] } },
  kuro:     { name: 'Señor Kuro, Shōgun Carmesí', scale: 1.78, hp: 56, speed: [3.7, 4.0], dmg: 34, reach: 4.1, windup: 0.60, heavy: true, points: 2600, glyph: 'D',
              look: { tint: 0x201218, mask: 0xb82430, eye: 0xff453c, weapon: 'sword', crest: 'crescent', plated: true, spikes: true, thirdEye: true, cape: true }, robe: 0x2e121b, maskC: 0xc22b36,
              moves: ['bladeRush', 'blade', 'eclipseSlash', 'fire'],
              boss: { aura: 0xff3038, enraged: ['whirlwind', 'bladeRush', 'eclipseSlash', 'blade'], phase3: ['cataclysm', 'eclipseSlash', 'bladeRush', 'whirlwind', 'fire'] } },
  // --- Castle Kuro fortress bosses (kuro-castle.ts & encounters.ts) ---
  kuroCapitan: { name: 'Capitán Kagemaru, Guardia de Kuro', scale: 1.54, hp: 30, speed: [3.6, 3.9], dmg: 26, reach: 3.6, windup: 0.64, heavy: true, points: 1200, glyph: 'G',
                 look: { tint: 0x1c141a, mask: 0xa6262e, eye: 0xff8040, weapon: 'spear', crest: 'horns', plated: true, spikes: true }, robe: 0x2d1620, maskC: 0xa6262e,
                 moves: ['bladeRush', 'riposte', 'shockwave'], boss: { aura: 0xff5a36, enraged: ['bladeRush', 'whirlwind', 'shockwave', 'riposte'] } },
  kuroOnmyoji: { name: 'Maestro Kurama, Onmyōji de la Sangre', scale: 1.58, hp: 36, speed: [3.5, 3.8], dmg: 29, reach: 12.5, windup: 0.66, heavy: false, points: 1550, glyph: 'M', ranged: true,
                 look: { tint: 0x240e1c, mask: 0xd63652, eye: 0xffc864, weapon: 'staff', crest: 'flames', thirdEye: true, cape: true }, robe: 0x3b1224, maskC: 0xd63652,
                 moves: ['fire', 'curse', 'crescent', 'gust'], boss: { aura: 0xff4a6a, enraged: ['storm', 'fire', 'curse', 'eclipseSlash'] } },
  kuroJuggernaut: { name: 'Tetsujin, Verdugo de Hierro', scale: 1.84, hp: 44, speed: [2.7, 3.0], dmg: 34, reach: 4.0, windup: 0.74, heavy: true, points: 1800, glyph: 'T',
                    look: { tint: 0x18181f, mask: 0xb8522a, eye: 0xffb84a, weapon: 'bigclub', crest: 'horns', plated: true, spikes: true }, robe: 0x242028, maskC: 0xb8522a,
                    moves: ['crush', 'quake', 'slam', 'shockwave'], boss: { aura: 0xff7b28, enraged: ['cataclysm', 'quake', 'crush', 'shockwave'] } },
  kuroSombra: { name: 'Kage-Hime, Dama de las Sombras', scale: 1.56, hp: 38, speed: [4.2, 4.5], dmg: 30, reach: 3.8, windup: 0.56, heavy: true, points: 1650, glyph: 'K',
                look: { tint: 0x12101a, mask: 0xe03248, eye: 0xff92a8, weapon: 'scythe', crest: 'feathers', cape: true }, robe: 0x1e1428, maskC: 0xe03248,
                moves: ['shadowCut', 'bladeRush', 'hook', 'crescent'], boss: { aura: 0xe63868, enraged: ['eclipseSlash', 'shadowCut', 'bladeRush', 'whirlwind'] } },
  tenguMayor: { name: 'tengu de los Cinco Vientos', scale: 1.42, hp: 42, speed: [3.9, 4.2], dmg: 30, reach: 15, windup: 0.68, heavy: false, points: 1500, glyph: 'V', ranged: true,
                look: { tint: 0x193f39, mask: 0x57bba5, eye: 0xc0ffbe, weapon: 'bow', tengu: true, crest: 'feathers' }, robe: 0x1d5447, maskC: 0x70cdad,
                moves: ['arrowStorm', 'gust', 'arrows'], boss: { aura: 0x74ffd1, enraged: ['arrowStorm', 'gust', 'arrowStorm', 'storm'] } },
  raijinMayor: { name: 'Raijin de la Cumbre', scale: 1.66, hp: 48, speed: [3.1, 3.4], dmg: 38, reach: 3.9, windup: 0.72, heavy: true, points: 1700, glyph: 'J',
                 look: { tint: 0x222f6c, mask: 0x6876d8, eye: 0xd0eaff, weapon: 'bigclub', crest: 'halo' }, robe: 0x222f6c, maskC: 0x8695df,
                 moves: ['thunder', 'quake', 'slam', 'crush'], boss: { aura: 0x8ca9ff, enraged: ['storm', 'shockwave', 'quake', 'thunder'] } },
  // the elemental temple guardians: 3-phase mythic bosses who defend each temple courtyard with their guard squad
  guardianViento: { name: 'Fūjin, guardián del viento', scale: 1.72, hp: 54, speed: [4.2, 4.6], dmg: 35, reach: 4.0, windup: 0.54, heavy: true, points: 2200, glyph: 'W',
                    look: { tint: 0x163832, mask: 0x9cf2d4, eye: 0x81ffcc, weapon: 'sword', crest: 'feathers', plated: true, cape: true }, robe: 0x204f46, maskC: 0x81ffcc,
                    moves: ['bladeRush', 'gust', 'shadowCut', 'whirlwind'],
                    boss: { aura: templeArms.viento.neon, enraged: ['gust', 'whirlwind', 'bladeRush', 'eclipseSlash', 'shadowCut'], phase3: ['cataclysm', 'bladeRush', 'gust', 'eclipseSlash', 'whirlwind'] } },
  guardianFuego: { name: 'Homura, guardián de las brasas', scale: 1.80, hp: 60, speed: [3.7, 4.0], dmg: 40, reach: 4.2, windup: 0.58, heavy: true, points: 2400, glyph: 'F',
                   look: { tint: 0x3b120e, mask: 0xff8a3d, eye: 0xffd166, weapon: 'scythe', crest: 'flames', plated: true, spikes: true, cape: true }, robe: 0x5c1c14, maskC: 0xff993f,
                   moves: ['fire', 'hook', 'quake', 'eclipseSlash'],
                   boss: { aura: templeArms.fuego.neon, enraged: ['fire', 'whirlwind', 'quake', 'eclipseSlash', 'cataclysm'], phase3: ['cataclysm', 'fire', 'eclipseSlash', 'quake', 'whirlwind'] } },
  guardianAgua: { name: 'Suijin, guardián de la marea', scale: 1.76, hp: 56, speed: [3.9, 4.3], dmg: 37, reach: 4.1, windup: 0.56, heavy: true, points: 2300, glyph: 'A',
                  look: { tint: 0x132642, mask: 0x9fd8ff, eye: 0x76c5ff, weapon: 'spear', crest: 'crescent', plated: true, thirdEye: true, cape: true }, robe: 0x1c3a63, maskC: 0x8fd2ff,
                  moves: ['crescent', 'bladeRush', 'riposte', 'shockwave'],
                  boss: { aura: templeArms.agua.neon, enraged: ['crescent', 'shockwave', 'bladeRush', 'curse', 'eclipseSlash'], phase3: ['cataclysm', 'crescent', 'shockwave', 'bladeRush', 'eclipseSlash'] } },
  guardianRayo: { name: 'Ikazuchi, guardián del rayo', scale: 1.78, hp: 58, speed: [4.0, 4.4], dmg: 39, reach: 4.1, windup: 0.55, heavy: true, points: 2400, glyph: 'Z',
                  look: { tint: 0x1a2250, mask: 0xd7e3ff, eye: 0x9fdcff, weapon: 'sword', crest: 'halo', plated: true, spikes: true, cape: true }, robe: 0x24306e, maskC: 0xc4d6ff,
                  moves: ['bladeRush', 'thunder', 'storm', 'eclipseSlash'],
                  boss: { aura: templeArms.rayo.neon, enraged: ['storm', 'whirlwind', 'bladeRush', 'thunder', 'eclipseSlash'], phase3: ['cataclysm', 'storm', 'bladeRush', 'eclipseSlash', 'thunder'] } },
  // --- the great bosses of the wilds (encounters.ts WILD_BOSSES): each with its own look and attack cycle ---
  // the oni king: a mountain of red muscle with great ox horns and a spiked iron club; shakes the earth
  shuten: { name: 'Shuten, rey de los oni', scale: 1.8, hp: 34, speed: [2.6, 2.8], dmg: 30, reach: 3.7, windup: 0.8, heavy: true, points: 1300, glyph: 'H',
            look: { tint: 0x4a0d0d, mask: 0xd23a24, eye: 0xffe14a, weapon: 'bigclub', crest: 'horns', spikes: true }, robe: 0x5a1010, maskC: 0xd23a24,
            moves: ['crush', 'quake', 'slam'], boss: { aura: 0xff3a20, enraged: ['shockwave', 'quake', 'crush', 'quake'] } },
  // the judge of the underworld: dark crimson, a crown of flames and a third eye; cuts and sets the ground alight
  enma: { name: 'Enma, juez del infierno', scale: 1.6, hp: 32, speed: [3.4, 3.6], dmg: 27, reach: 3.6, windup: 0.7, heavy: true, points: 1250, glyph: 'N',
          look: { tint: 0x2a0a12, mask: 0x7a0f1e, eye: 0xffb020, weapon: 'sword', crest: 'flames', thirdEye: true, spikes: true }, robe: 0x3a0a14, maskC: 0x7a0f1e,
          moves: ['blade', 'fire', 'bladeRush'], boss: { aura: 0xff6a1a, enraged: ['whirlwind', 'fire', 'bladeRush', 'fire'] } },
  // the lord of the dark forest: mossy green, great antlers, a scythe that hooks you in and webs of roots
  senorBosque: { name: 'Señor del Bosque Sombrío', scale: 1.66, hp: 30, speed: [3.0, 3.3], dmg: 24, reach: 3.6, windup: 0.78, heavy: true, points: 1150, glyph: 'Y',
                 look: { tint: 0x16301c, mask: 0x5c8a3c, eye: 0xd6ff6a, weapon: 'scythe', crest: 'antlers', spikes: true }, robe: 0x1d3a22, maskC: 0x5c8a3c,
                 moves: ['hook', 'web', 'staffStrike'], boss: { aura: 0x9cff5a, enraged: ['curse', 'hook', 'web', 'shockwave'] } },
  // the lady of the snow: pale, a crown of icicles, keeps her distance and throws cutting waves of frost
  yukiOnna: { name: 'Yuki, dama de la nieve', scale: 1.50, hp: 44, speed: [4.0, 4.3], dmg: 34, reach: 12, windup: 0.68, heavy: false, points: 1650, glyph: 'I', ranged: true,
              look: { tint: 0x8aa7c4, mask: 0xf1f6ff, eye: 0x6ad8ff, weapon: 'staff', crest: 'flames', thirdEye: true }, robe: 0xb9d4ea, maskC: 0xf1f6ff,
              moves: ['crescent', 'curse', 'gust', 'crescent'], boss: { aura: 0x7fe0ff, enraged: ['crescent', 'gust', 'storm', 'curse', 'crescent'] } },
  // --- the new warlords occupying the towns (and roaming the wilds) ---
  // the ash lord of Asagiri: charred armour, crown of embers and a great scythe; drags you in and burns the square
  kagutsuchi: { name: 'Kagutsuchi, señor de la ceniza', scale: 1.62, hp: 28, speed: [3.1, 3.4], dmg: 25, reach: 3.6, windup: 0.74, heavy: true, points: 1150, glyph: 'F',
                look: { tint: 0x2e120e, mask: 0xf05020, eye: 0xffd966, weapon: 'scythe', crest: 'flames', plated: true, spikes: true }, robe: 0x4a1912, maskC: 0xf05020,
                moves: ['hook', 'fire', 'slam'], boss: { aura: 0xff5522, enraged: ['fire', 'whirlwind', 'hook', 'quake'] } },
  // the bone warlord of Aldea de Kiri: pale lacquered mask, ox horns and a long spear; dashes, counters and cuts from afar
  daimyoHueso: { name: 'Daimyō de los Huesos', scale: 1.48, hp: 22, speed: [3.5, 3.8], dmg: 21, reach: 3.5, windup: 0.66, heavy: true, points: 950, glyph: 'M',
                 look: { tint: 0x26262e, mask: 0xe6dec8, eye: 0x7effb2, weapon: 'spear', crest: 'horns', plated: true, spikes: true, thirdEye: true }, robe: 0x353542, maskC: 0xe6dec8,
                 moves: ['bladeRush', 'riposte', 'crescent'], boss: { aura: 0x8ff5c8, enraged: ['bladeRush', 'shockwave', 'crescent', 'riposte'] } },
  // the crimson war-drum overlord: rallies its oni, shakes the earth with shockwaves and calls thunder
  taikoDemonio: { name: 'Oni del Tambor Carmesí', scale: 1.68, hp: 30, speed: [2.8, 3.1], dmg: 24, reach: 3.7, windup: 0.78, heavy: true, points: 1200, glyph: 'G',
                  look: { tint: 0x3b1520, mask: 0xd9a036, eye: 0xff5a36, weapon: 'drum', crest: 'halo', plated: true, spikes: true }, robe: 0x5c1a24, maskC: 0xd9a036,
                  moves: ['rally', 'shockwave', 'slam'], boss: { aura: 0xffb840, enraged: ['rally', 'quake', 'storm', 'shockwave'] } },
  grifo: {
    creature: 'grifo', name: 'Aural, grifo de las cumbres', scale: 2.82, hp: 51, speed: [4.6, 5], dmg: 19, tempo: .89,
    reach: 3.15, windup: .88, heavy: true, points: 2400, glyph: 'G',
    moves: ['grifoPicado', 'grifoGarra', 'grifoVendaval', 'grifoGarra'],
    boss: { aura: 0xffbb51, enraged: ['grifoRayo', 'grifoPicado', 'grifoGarra', 'grifoVendaval', 'grifoPicado'] }
  },
  lycaon: {
    name: 'Lycaon, rey del eclipse', fixedLevel: LYCAON_LEVEL, scale: LYCAON_SCALE, hp: 45, speed: [5.3, 5.6], dmg: 21.6, tempo: 1,
    reach: 2.45, windup: .78, heavy: true, points: 2700, glyph: 'L',
    beast: { species: 'wolf', alpha: true, coat: 0x222435, trim: 0x838cb0, eye: 0x00faff },
    moves: ['lycaonHunt', 'lycaonHowl', 'lycaonFang', 'lycaonClaw', 'lycaonEclipse'],
    boss: { aura: 0xff2547, enraged: ['lycaonReturn', 'lycaonMoon', 'lycaonClaw', 'lycaonFang', 'lycaonHunt', 'lycaonEclipse'] }
  },
  lycaonSupremo: {
    name: 'Lycaon Supremo, rey del eclipse', fixedLevel: SUPREME_LEVEL, scale: LYCAON_SCALE * SUPREME_SIZE,
    hp: 45 * SUPREME_HP * foeHpAt(LYCAON_LEVEL, true) / foeHpAt(SUPREME_LEVEL, true), speed: [5.3, 5.6],
    dmg: 21.6 * SUPREME_DMG * foeDmgAt(LYCAON_LEVEL, true) / foeDmgAt(SUPREME_LEVEL, true), tempo: .86,
    reach: 2.45, windup: .78, heavy: true, points: 3240, glyph: 'L',
    beast: { species: 'wolf', alpha: true, coat: 0x222435, trim: 0x838cb0, eye: 0x00faff },
    moves: ['supremoJaws', 'supremoFlank', 'supremoReturn', 'supremoClaw'],
    boss: { aura: 0xff2547,
      enraged: ['supremoQuake', 'supremoPack', 'supremoJaws', 'supremoMoon'],
      phase3: ['supremoFinale', 'supremoPack', 'supremoQuake', 'supremoFlank'] }
  },
  wezaemon: {
    name: 'Wetzermon, Guardián del Trueno', fixedLevel: 105, scale: 2.01, hp: 112, speed: [5, 5.4], dmg: 36, tempo: 1.1,
    reach: 4.95, windup: .8, heavy: true, points: 6800, glyph: 'W',
    look: { tint: 0x171a21, mask: 0xe8f1ff, eye: 0x75faff, weapon: 'sword', plated: true, colossal: true },
    robe: 0xf4f4f4, maskC: 0xe8f1ff,
    moves: ['wezaSky', 'wezaDraw', 'wezaCut', 'wezaFan', 'wezaDouble'],
    boss: { aura: 0x65eaff, enraged: ['wezaDouble', 'wezaSky', 'wezaHalo', 'wezaFan'],
      phase3: ['wezaJudgment', 'wezaFan', 'wezaDouble', 'wezaSky', 'wezaHalo'] }
  },
  wezaemonOscuro: {
    name: 'Wetzermon Oscuro, Señor del Eclipse', ...darkDuel, scale: 2.412, tempo: .72,
    reach: 5.1, windup: .68, heavy: true, points: 12500, glyph: 'W',
    look: { tint: 0x080610, mask: 0x181222, eye: 0xde89ff, weapon: 'sword', plated: true, colossal: true },
    robe: 0x090710, maskC: 0x181222,
    moves: ['umbraScar', 'umbraFan', 'umbraHunt', 'umbraScissors'],
    boss: { aura: ECLIPSE_AURA,
      enraged: ['umbraVortex', 'umbraReturn', 'umbraScissors', 'umbraScar', 'umbraSentence'],
      phase3: ['umbraTotality', 'umbraFan', 'umbraReturn', 'umbraVortex', 'umbraScar', 'umbraSentence'] }
  },
  // --- colossal calamity event bosses (world-events.ts): towering 3-phase mythic titans with bespoke 3D regalia ---
  gashadokuro: { name: 'Gashadokuro, Soberano del Eclipse', scale: 2.45, hp: 60, speed: [3.3, 3.6], dmg: 36, reach: 4.6, windup: 0.74, heavy: true, points: 3200, glyph: 'Ω',
                 look: { tint: 0x160a12, mask: 0xb81d2c, eye: 0xff3b58, weapon: 'sword', plated: true, spikes: true, thirdEye: true, colossal: true, crown: 'eclipse', cape: true },
                 robe: 0x240b14, maskC: 0xb81d2c,
                 moves: ['bladeRush', 'eclipseSlash', 'fire', 'quake'],
                 boss: { aura: 0xff2848, enraged: ['cataclysm', 'bladeRush', 'eclipseSlash', 'storm'], phase3: ['cataclysm', 'eclipseSlash', 'bladeRush', 'storm', 'eclipseSlash'] } },
  susanooTempestad: { name: 'Susanoo, Titán de la Tempestad', scale: 2.35, hp: 56, speed: [3.4, 3.7], dmg: 34, reach: 4.5, windup: 0.76, heavy: true, points: 3100, glyph: 'Ψ',
                      look: { tint: 0x101c3a, mask: 0xd6e6ff, eye: 0x5ce1ff, weapon: 'scythe', plated: true, spikes: true, thirdEye: true, colossal: true, crown: 'tempest', drums: true, cape: true },
                      robe: 0x182a54, maskC: 0xd6e6ff,
                      moves: ['storm', 'hook', 'shockwave', 'crescent'],
                      boss: { aura: 0x5ce1ff, enraged: ['cataclysm', 'storm', 'whirlwind', 'thunder'], phase3: ['cataclysm', 'storm', 'whirlwind', 'eclipseSlash', 'thunder'] } },
  amaterasuCeniza: { name: 'Kijin Kōtei, Emperador de la Forja', scale: 2.55, hp: 66, speed: [2.9, 3.2], dmg: 39, reach: 4.7, windup: 0.80, heavy: true, points: 3600, glyph: 'Φ',
                     look: { tint: 0x241008, mask: 0xe68422, eye: 0xffe26a, weapon: 'bigclub', plated: true, spikes: true, thirdEye: true, colossal: true, crown: 'solar', drums: true, cape: true },
                     robe: 0x3b170a, maskC: 0xe68422,
                     moves: ['quake', 'fire', 'crush', 'slam'],
                     boss: { aura: 0xff9828, enraged: ['cataclysm', 'quake', 'shockwave', 'fire'], phase3: ['cataclysm', 'quake', 'shockwave', 'fire', 'eclipseSlash'] } },
  tsukuyomiHielo: { name: 'Tsukuyomi, Emperatriz del Invierno', scale: 2.38, hp: 58, speed: [3.4, 3.7], dmg: 35, reach: 12.5, windup: 0.78, heavy: true, points: 3300, glyph: '❄', ranged: true,
                    look: { tint: 0x16263d, mask: 0xdff2ff, eye: 0x7fe6ff, weapon: 'staff', plated: true, thirdEye: true, colossal: true, crown: 'glacial', cape: true },
                    robe: 0x1e3858, maskC: 0xdff2ff,
                    moves: ['crescent', 'gust', 'curse', 'shockwave'],
                    boss: { aura: 0x7fe6ff, enraged: ['cataclysm', 'crescent', 'gust', 'storm'], phase3: ['cataclysm', 'crescent', 'storm', 'eclipseSlash', 'gust'] } },
  orochiVeneno: { name: 'Yamata-no-Orochi, Señor del Pantano', scale: 2.48, hp: 64, speed: [3.2, 3.5], dmg: 37, reach: 4.6, windup: 0.76, heavy: true, points: 3500, glyph: '🐍',
                  look: { tint: 0x0e2418, mask: 0x38b86a, eye: 0x4eff8a, weapon: 'spear', plated: true, spikes: true, thirdEye: true, colossal: true, crown: 'serpent', drums: true, cape: true },
                  robe: 0x123420, maskC: 0x38b86a,
                  moves: ['hook', 'web', 'bladeRush', 'slam'],
                  boss: { aura: 0x4eff8a, enraged: ['cataclysm', 'web', 'bladeRush', 'whirlwind'], phase3: ['cataclysm', 'bladeRush', 'eclipseSlash', 'web', 'quake'] } },
  bishamontenOro: { name: 'Bishamonten, Dios de la Guerra', scale: 2.52, hp: 68, speed: [3.1, 3.4], dmg: 39, reach: 4.6, windup: 0.75, heavy: true, points: 3700, glyph: 'B',
                    look: { tint: 0x3a0f12, mask: 0xe6b84c, eye: 0xfff099, weapon: 'spear', shield: true, plated: true, spikes: true, thirdEye: true, colossal: true, crown: 'warlord', cape: true },
                    robe: 0x54161a, maskC: 0xe6b84c,
                    moves: ['bladeRush', 'riposte', 'quake', 'rally'],
                    boss: { aura: 0xffd24a, enraged: ['cataclysm', 'bladeRush', 'shockwave', 'riposte'], phase3: ['cataclysm', 'bladeRush', 'eclipseSlash', 'quake', 'shockwave'] } },
  // --- EXTRA APEX BOSS: pitch-black obsidian armor with electric neon-cyan glowing parts ---
  kuroganeVacio: { name: 'Kurogane Zero, Soberano del Vacío', scale: 2.68, hp: 82, speed: [3.6, 3.9], dmg: 46, reach: 5.0, windup: 0.68, heavy: true, points: 5000, glyph: 'K',
                   look: { tint: 0x05060a, mask: 0x0b0e14, eye: 0x00f5ff, weapon: 'sword', plated: true, spikes: true, thirdEye: true, colossal: true, crown: 'voidNeon', drums: true, cape: true, neonTrim: 0x00f5ff },
                   robe: 0x05060a, maskC: 0x0b0e14,
                   moves: ['bladeRush', 'eclipseSlash', 'storm', 'crescent'],
                   boss: { aura: 0x00f5ff, enraged: ['cataclysm', 'bladeRush', 'eclipseSlash', 'whirlwind', 'storm'], phase3: ['cataclysm', 'eclipseSlash', 'bladeRush', 'whirlwind', 'storm', 'crescent'] } },
  // --- the violet monarch: black plate veined with violet light, muscle of light through the chest, a mane of violet
  // fire between crescent horns and a great crescent axe; hooks you in, cuts in arcs and splits the ground ---
  monarcaAbismo: { name: 'Azrakh, Monarca de la Llama Violeta', scale: 2.64, hp: 78, speed: [3.4, 3.7], dmg: 44, reach: 4.9, windup: 0.72, heavy: true, points: 4700, glyph: 'A',
                   look: { tint: 0x0a0710, mask: 0x100b17, eye: 0xd9a6ff, weapon: 'scythe', plated: true, spikes: true, colossal: true, crown: 'monarch' },
                   robe: 0x0b0810, maskC: 0x100b17,
                   moves: ['hook', 'eclipseSlash', 'bladeRush', 'quake'],
                   boss: { aura: 0xb45cff, enraged: ['cataclysm', 'eclipseSlash', 'hook', 'whirlwind', 'shadowCut'], phase3: ['cataclysm', 'eclipseSlash', 'bladeRush', 'whirlwind', 'quake', 'shadowCut'] } },
  // --- final dungeon boss of La Fortaleza Abismal (dungeon.ts) ---
  senorCripta: { name: 'Shōgun de la Cripta', scale: 1.92, hp: 46, speed: [3.3, 3.6], dmg: 31, reach: 4.0, windup: 0.68, heavy: true, points: 2200, glyph: '♛',
                 look: { tint: 0x161224, mask: 0x9b3dff, eye: 0x62f2ff, weapon: 'sword', crest: 'horns', plated: true, spikes: true, thirdEye: true, cape: true },
                 robe: 0x24183a, maskC: 0x9b3dff,
                 moves: ['bladeRush', 'eclipseSlash', 'quake', 'fire'],
                 boss: { aura: 0xa45eff, enraged: ['whirlwind', 'eclipseSlash', 'storm', 'bladeRush', 'quake'] } },
  // --- the sub-bosses that guard chests (encounters.ts / dungeon.ts): formidable mini-bosses ---
  // a spear master: relentless lunges, ripostes and sweeping arcs
  kensei:   { name: 'kensei de la lanza', scale: 1.24, hp: 20, speed: [4.8, 5.1], dmg: 21, reach: 2.8, windup: 0.38, heavy: true, points: 750, glyph: 'K',
              look: { tint: 0x101018, mask: 0xe8e0d0, eye: 0xff2040, weapon: 'spear', plated: true, crest: 'crescent' }, robe: 0x1a1a2a, maskC: 0xe8e0d0,
              moves: ['bladeRush', 'riposte', 'blade'], elite: { aura: 0xbfe8ff } },
  // a tengu: fires sweeping arrow storms and wind gusts, blinking away if cornered
  tengu:    { name: 'tengu de la niebla', scale: 1.18, hp: 17, speed: [4.3, 4.6], dmg: 18, reach: 15, windup: 0.62, heavy: false, points: 750, glyph: 'T', ranged: true,
              look: { tint: 0x1a1a22, mask: 0xc8201a, eye: 0xfff0a0, weapon: 'bow', tengu: true, crest: 'feathers' }, robe: 0x6a1a14, maskC: 0xc8201a,
              moves: ['arrowStorm', 'gust', 'arrows'], elite: { aura: 0xff6a40 } },
  // the thunder oni: calls lightning strikes, shockwaves and crushing slams
  raijin:   { name: 'oni del trueno', scale: 1.48, hp: 26, speed: [2.9, 3.2], dmg: 26, reach: 2.8, windup: 0.68, heavy: true, points: 850, glyph: 'R',
              look: { tint: 0x141a2e, mask: 0x2a4aa8, eye: 0xcfe0ff, weapon: 'bigclub', plated: true, spikes: true, crest: 'halo' }, robe: 0x1a2a5a, maskC: 0x4a6ad8,
              moves: ['thunder', 'shockwave', 'slam', 'crush'], elite: { aura: 0x7fa8ff } },
  guardiaSombra: { name: 'Guardia de sombra', creature: 'guardiaSombra', scale: .98, hp: 6, speed: [4.2, 4.8],
    dmg: 14, reach: 2.6, windup: .8, heavy: false, points: 225, glyph: 'G', moves: ['blade', 'riposte', 'blade'] },
  lanceroSombra: { name: 'Lancero de sombra', creature: 'lanceroSombra', scale: 1.02, hp: 5, speed: [3.7, 4.2],
    dmg: 14, reach: 3.4, windup: .84, heavy: false, points: 210, glyph: 'L', moves: ['pitThrust', 'pitMarch', 'pitThrust'] },
  iron: { ...ironFrame, name: 'Iron, el Baluarte del Abismo', hp: 150, dmg: 36, tempo: .89, points: 3200,
    look: { tint: 0x0b1021, mask: 0x101932, eye: 0x80ffff, weapon: 'bigclub', shield: true },
    moves: ['ironCharge', 'ironChop', 'ironGuard', 'ironSweep'],
    boss: { aura: 0x36f7ff, enraged: ['ironGuard', 'ironCharge', 'ironSweep', 'ironChop'],
      phase3: ['ironCharge', 'ironSweep', 'ironChop', 'ironGuard', 'ironChop'] } },
  ironMaldito: { ...ironFrame, name: 'Iron Maldito, el Baluarte de las Cenizas', hp: 166, dmg: 38, tempo: .82, points: 3600,
    look: { tint: 0x1c0d0b, mask: 0x231212, eye: 0xff721b, weapon: 'bigclub', shield: true },
    moves: ['cursedCharge', 'cursedChop', 'cursedGuard', 'cursedSweep'],
    boss: { aura: 0xff4812, enraged: ['cursedGuard', 'cursedCharge', 'cursedSweep', 'cursedChop'],
      phase3: ['cursedCharge', 'cursedSweep', 'cursedChop', 'cursedGuard', 'cursedChop'] } },
  // --- the wandering sub-bosses (encounters.ts HUNTERS): they come looking for you on their own ---
  xiakeMaldito: {
    name: 'Xiákè, el Errante Maldito', ...darkDuel, scale: 1.19,
    reach: 3.5, windup: .48, tempo: .78, heavy: true, points: 2100, glyph: 'X',
    look: { tint: 0x07080b, mask: 0x09090a, eye: 0xffffff, weapon: 'sword' }, robe: 0x08090c, maskC: 0x08090c,
    moves: ['pasoBlanco', 'filoErrante', 'lunaBlanca', 'filoErrante'],
    elite: { aura: 0xffffff, enraged: ['pasoBlanco', 'lunaBlanca', 'filoErrante', 'pasoBlanco'] },
    human: { xia: true, form: 'katana', len: 1.32, cloth: 0x0b0c10, trim: 0x737983, armor: 0x121319,
      hakama: 0x08090c, skin: 0x08090a, mask: 0x08090a, steel: 0x454750 }
  },
  // a cursed masterless swordsman who duels (ronin-maldito.ts): measures your power, reads and turns aside
  // your cuts, answers when struck; his own chained techniques (ronin-techniques.ts) in three phases
  roninMaldito: { name: 'Rōnin Maldito', scale: 1.3, hp: 55, speed: [5.4, 5.8], dmg: 30, reach: 3.2, windup: 0.42, heavy: true, points: 1500, glyph: 'X', tempo: 0.84,
                  look: { tint: 0x14101a, mask: 0x2b1c24, eye: 0xff2a3c, weapon: 'sword', crest: 'crescent', plated: true, cape: true }, robe: 0x241620, maskC: 0x3a222c,
                  moves: ['iaiMaldito', 'shadowCut', 'blade', 'riposte', 'lunaSangrienta', 'bladeRush', 'shadowCut'],
                  elite: { aura: 0xff2a3c,
                           enraged: ['lunaSangrienta', 'iaiMaldito', 'eclipseSlash', 'shadowCut', 'riposte', 'whirlwind', 'iaiMaldito'],
                           phase3: ['juicioMaldito', 'iaiMaldito', 'lunaSangrienta', 'eclipseSlash', 'iaiMaldito', 'whirlwind'] },
                  human: { form: 'odachi', len: 1.6, width: 1.05, cloth: 0x2a1a22, trim: 0x8a1020, armor: 0x1c1418, hakama: 0x120e12, mask: 0x1a1416, steel: 0x2a2228, skin: 0x3a1a20 } },
  // the jealous demoness: a hooked scythe drags you in, curses burn the ground under you
  hannya: { name: 'Hannya, la de los celos', scale: 1.34, hp: 32, speed: [4.3, 4.7], dmg: 24, reach: 3.5, windup: 0.56, heavy: true, points: 1000, glyph: 'H',
            look: { tint: 0x2a0f22, mask: 0xf0e2c8, eye: 0xff4fa8, weapon: 'scythe', crest: 'horns', thirdEye: true, cape: true }, robe: 0x4a1636, maskC: 0xf0e2c8,
            moves: ['hook', 'curse', 'shadowCut', 'hook'],
            elite: { aura: 0xff5aa8, enraged: ['whirlwind', 'curse', 'hook', 'eclipseSlash'] },
            human: { form: 'dual', len: 0.7, cloth: 0x5a1a48, trim: 0xf0e2c8, armor: 0x7a1030, hakama: 0x2a0f22, skin: 0xc8506a, mask: 0xf0e2c8, steel: 0x7b5a79 } },
  // the mountain witch: keeps her distance, burns and freezes; at half health she calls the storm
  yamauba: { name: 'Yama-uba, bruja de la montaña', scale: 1.22, hp: 26, speed: [3.8, 4.2], dmg: 24, reach: 12.5, windup: 0.72, heavy: false, points: 1000, glyph: 'Y', ranged: true,
             look: { tint: 0x2c3a22, mask: 0xcfd6b0, eye: 0xc4ff5a, weapon: 'staff', crest: 'flames', thirdEye: true, cape: true }, robe: 0x3a4a2a, maskC: 0xcfd6b0,
             moves: ['fire', 'crescent', 'curse', 'gust'],
             elite: { aura: 0xb6ff5a, enraged: ['storm', 'fire', 'crescent', 'thunder'] },
             human: { form: 'staff', len: 1.05, cloth: 0x3e4a2a, trim: 0xcfd6b0, armor: 0x4a3a20, hakama: 0x22281a, skin: 0x6a7a4a, mask: 0x9aa080, steel: 0xd8ffa0 } },
  // the mountain-breaker: an armoured giant whose iron club cracks the earth in rings
  goriki: { name: 'Gōriki, rompemontañas', scale: 1.62, hp: 40, speed: [2.9, 3.2], dmg: 30, reach: 3.6, windup: 0.78, heavy: true, points: 1100, glyph: 'R',
            look: { tint: 0x2a1c12, mask: 0x8a5a2a, eye: 0xffc040, weapon: 'bigclub', crest: 'horns', plated: true, spikes: true }, robe: 0x3a2414, maskC: 0x9a6430,
            moves: ['crush', 'slam', 'quake', 'crush'],
            elite: { aura: 0xffa030, enraged: ['shockwave', 'quake', 'crush', 'cataclysm'] },
            human: { form: 'cleaver', len: 1.3, width: 1.05, cloth: 0x3a2414, trim: 0x9a6430, armor: 0x2a2a2e, hakama: 0x1e140c, skin: 0xa0402a, mask: 0x8a2a1a, steel: 0x383336 } },
  // the neon blade: black woven armour, a crimson head tie and an electric blade. The fastest and
  // deadliest of the wanderers: lightning steps through you, fans of crescents, reads your cuts (he
  // sidesteps or deflects them and answers), counters when struck,
  // and fire and ice reflections of himself (shiden-boss.ts); at half health eclipse cuts and storms
  shidenNeon: { name: 'Shiden, el Filo de Neón', scale: 1.32, hp: 80, speed: [6.7, 7.1], dmg: 35, reach: 3.5, windup: 0.36, heavy: true, points: 1700, glyph: 'N',
                look: { tint: 0x030305, mask: 0x060608, eye: 0x57cecf, weapon: 'sword' }, robe: 0x030305, maskC: 0x060608, tempo: 0.76,
                moves: ['twinStep', 'neonFan', 'shadowCut', 'bladeRain', 'flashStep', 'riposte'],
                elite: { aura: 0x00f5ff, enraged: ['eightMoons', 'twinStep', 'hollowMoon', 'bladeRain', 'eclipseSlash', 'flashStep', 'storm', 'riposte'] },
                human: { ...shidenSuit, shiden: { ribbon: 0xff142b } } },
  // the final boss of the red portals: the same blade, burning. More life and more weight in every cut,
  // quicker wind-ups and recoveries, counters when struck and conjures ice reflections of itself
  // (shiden-boss.ts). Three phases: at 66 % and 33 % it grows faster and calls more reflections.
  shidenCarmesi: { name: 'Shiden, el Filo Carmesí', scale: 1.38, hp: 98, speed: [6.5, 6.9], dmg: 37, reach: 3.5, windup: 0.32, heavy: true, points: 2600, glyph: 'S',
                   look: { tint: 0x030305, mask: 0x060608, eye: 0xff8a3a, weapon: 'sword' }, robe: 0x030305, maskC: 0x060608, tempo: 0.72,
                   moves: ['bladeRush', 'bladeRain', 'shadowCut', 'twinStep', 'crescent', 'riposte'],
                   boss: { aura: 0xff0738,
                           enraged: ['hollowMoon', 'twinStep', 'eclipseSlash', 'bladeRain', 'storm', 'riposte', 'neonFan'],
                           phase3: ['eightMoons', 'twinStep', 'hollowMoon', 'fire', 'bladeRain', 'eclipseSlash', 'twinStep', 'storm'] },
                   human: { ...shidenSuit, shiden: { ribbon: 0xd50026, crimson: true } } },
  // Shiden's ice reflection: fights beside him and bursts into frost when cut down. Its life and damage
  // are set when conjured to 60 % of Shiden's (shiden-boss.ts); the table values only stand in until then
  shidenHielo: { name: 'Reflejo de hielo', scale: 1.32, hp: 9, speed: [5.3, 5.7], dmg: 20, reach: 3.3, windup: 0.44, heavy: false, points: 150, glyph: 'n',
                 look: { tint: 0xbfe8ff, mask: 0xdff6ff, eye: 0x8fe6ff, weapon: 'sword' }, robe: 0xbfe8ff, maskC: 0xdff6ff, tempo: 0.9, clone: true,
                 moves: ['shadowCut', 'bladeRush', 'blade'],
                 human: { form: 'katana', len: 1.37, cloth: 0x9fc8de, trim: 0xe6f8ff, armor: 0x7fb4d0, hakama: 0x8fbad2, skin: 0xbfe2f2, mask: 0xd8f2ff, steel: 0xcff4ff,
                          shiden: { ribbon: 0xd8f6ff, ice: true } } },
  // the wandering Shiden's fire reflection: charred iron veined with embers, a burning plume; it cuts
  // and sets the ground alight. Same 60 % of its maker as the ice one (shiden-boss.ts)
  shidenFuego: { name: 'Reflejo de fuego', scale: 1.32, hp: 9, speed: [5.3, 5.7], dmg: 20, reach: 3.3, windup: 0.44, heavy: false, points: 150, glyph: 'n',
                 look: { tint: 0x2a0c06, mask: 0x3a1208, eye: 0xff8a3a, weapon: 'sword' }, robe: 0x2a0c06, maskC: 0x3a1208, tempo: 0.9, clone: true,
                 moves: ['bladeRush', 'blade', 'fire', 'shadowCut'],
                 human: { form: 'katana', len: 1.37, cloth: 0x3a1a12, trim: 0xff8a3a, armor: 0x2a1410, hakama: 0x2e1610, skin: 0x7a3a22, mask: 0x3a1208, steel: 0x5a2a1a,
                          shiden: { ribbon: 0xff6a20, ember: true } } }
};
export const ELITES: EnemyKind[] = ['kensei', 'tengu', 'raijin'];
/** the sub-bosses that roam the wilds and come for you on their own, and how far out (tier) they start to appear */
export const HUNTERS: [EnemyKind, number][] = [['roninMaldito', 0], ['hannya', 0.2], ['yamauba', 0.3], ['shidenNeon', 0.32], ['goriki', 0.4], ['dargoth', .26], ['ossyra', .36]];
/** the bosses that can lead a camp or a patrol of the wilds, and how far out (tier) they start to appear */
export const WILD_BOSSES: [EnemyKind, number][] = [
  ['vorag', .28], ['noctiluma', .33], ['ulkra', .36], ['grathul', .42], ['hielmora', .47], ['azhrak', .53], ['jefe', 0], ['daimyoHueso', 0.25], ['senorBosque', 0.3], ['yukiOnna', 0.35],
  ['taikoDemonio', 0.4], ['enma', 0.45], ['shuten', 0.5], ['kagutsuchi', 0.55]
];
export const isElite = (k: EnemyKind) => !!KINDS[k].elite;
export const isBoss = (k: EnemyKind) => !!KINDS[k].boss;

const oniGeo = {
  robe: new THREE.CylinderGeometry(0.247, 0.221, 0.59, 14), neck: new THREE.CylinderGeometry(0.063, 0.086, 0.16, 10),
  arm: new THREE.CapsuleGeometry(0.075, 0.47, 4, 9), leg: new THREE.CylinderGeometry(0.105, 0.075, 0.79, 10),
  sandal: new THREE.SphereGeometry(1, 10, 7),
  shield: new THREE.CylinderGeometry(0.39, 0.37, 0.078, 10).rotateX(Math.PI / 2),
  staff: new THREE.CylinderGeometry(0.04, 0.04, 1.95, 6), crystal: new THREE.OctahedronGeometry(0.19),
  blade: bladeGeometry(), hilt: new THREE.CylinderGeometry(0.024, 0.021, 0.27, 10).rotateX(Math.PI / 2),
  guard: new THREE.CylinderGeometry(0.06, 0.06, 0.012, 10).rotateX(Math.PI / 2),
  yari: new THREE.CylinderGeometry(0.018, 0.022, 1.78, 9), point: new THREE.ConeGeometry(0.054, 0.26, 4),
  club: new THREE.CylinderGeometry(0.062, 0.025, 0.91, 10),
  clubRing: new THREE.TorusGeometry(0.05, 0.012, 5, 10).rotateX(Math.PI / 2)
};
const hornMat = M(0xdccca2), bladeMat = M(0xdbe4ed, { metalness: 0.7 }), bootMat = M(0x2e2426);
export const enemies: Enemy[] = [];
/** A bound shield can only be removed by defeating its keepers. */
export const canTargetEnemy = (en: Enemy) => en.hp > 0 && !en.eclipseGuards;
/** Allies and automatic retaliation must never start a duel for the player. */
export const canTargetHostile = (en: Enemy) => canTargetEnemy(en) && !peacefulErrant(en);

/** every enemy is tougher, hits harder and strikes sooner than its table numbers; temple guards even more.
 *  Bosses are long fights, not deadly ones: lots of life, readable wind-ups and blows that hurt without
 *  killing in two hits (the stagger bar and the phase breaks in boss-mechanics.ts give the openings). */
const HP_MULT = 1.5, DMG_MULT = 1.3, WINDUP_MULT = 0.88, SPEED_MULT = 1.08;
const BOSS_HP = 2.25, BOSS_DMG = 1.28, BOSS_WINDUP = 0.98, BOSS_SPEED = 1.05;
const GUARDIAN_HP = 1.32, GUARDIAN_DMG = 1.24, GUARDIAN_WINDUP = 0.88, GUARDIAN_SPEED = 1.08;
const TEMPLE_HP = 1.65, TEMPLE_DMG = 1.45, TEMPLE_WINDUP = 0.82, TEMPLE_SPEED = 1.15;
/** Only event leaders also respond to the equipped blade. */
function stats(camp: Camp, kind: EnemyKind, x: number, z: number) {
  const k = KINDS[kind], t = camp.tier, tg = !!camp.templeGuard;
  const boss = !!k.boss || kind === 'xiakeMaldito';
  const strength = kind === 'xiakeMaldito' ? ERRANT_POWER : 1;
  const cg = !boss && (!!k.elite || camp.chest?.kind === 'guardian');
  const dungeonScorpion = kind === 'escorpion' && !!camp.dungeonRoom;
  const bh = HP_MULT * (boss ? BOSS_HP : 1) * (cg ? GUARDIAN_HP : 1) * (tg ? TEMPLE_HP : 1) * (dungeonScorpion ? 1.35 : 1);
  const bd = DMG_MULT * (boss ? BOSS_DMG : 1) * (cg ? GUARDIAN_DMG : 1) * (tg ? TEMPLE_DMG : 1) * (dungeonScorpion ? 1.25 : 1);
  // the common oni follow your level closely; elites, guardians and bosses keep their own curve (progression.ts)
  const elite = boss || cg, lv = k.fixedLevel ?? level();
  const role = eventRole(kind, camp);
  const power = role && eventPower(role, level(), 1, kind);
  const baseHp = Math.round(k.hp * bh * (1 + t * 0.8) * foeHpAt(lv, elite) * (camp.combatScale?.hp ?? 1) * (power?.hp ?? 1));
  const referenceHp = boss ? Math.max(1, Math.round(baseHp * rules().bossHp)) : baseHp;
  const referenceDmg = Math.round(k.dmg * bd * (1 + t * 0.3) * foeDmgAt(lv, elite) * (camp.combatScale?.damage ?? 1) * (power?.dmg ?? 1));
  const hp = Math.round(referenceHp * strength), dmg = Math.round(referenceDmg * strength);
  const bw = (boss ? BOSS_WINDUP : 1) * (cg ? GUARDIAN_WINDUP : 1);
  const bs = (boss ? BOSS_SPEED : 1) * (cg ? GUARDIAN_SPEED : 1) * (dungeonScorpion ? 1.12 : 1);
  return {
    errant: kind === 'xiakeMaldito' && camp.hunter ? 'approach' as const : undefined,
    kind, eventPower: power, fixedLevel: k.fixedLevel, hp, maxHp: hp, dmg, reach: k.reach, windup: k.windup * WINDUP_MULT * bw * (tg ? TEMPLE_WINDUP : 1) * foeWindupAt(lv), swings: 0, strikeT: 0, cd: 0,
    big: k.heavy || !!k.elite || boss, tempo: (k.tempo ?? 1) * (power?.tempo ?? 1), enraged: false, phase: 1, speed: rnd(k.speed[0], k.speed[1]) * SPEED_MULT * bs * (tg ? TEMPLE_SPEED : 1) * foeSpeedAt(lv) * (power?.speed ?? 1) * strength, camp, wander: { x, z }
  };
}
/** a common oni (not a boss, an elite or a chest's guardian): the ones that follow the steeper level curve */
export const isCommonFoe = (en: Pick<Enemy, 'kind' | 'camp'>) => {
  const k = KINDS[en.kind];
  return !k.boss && !k.elite && en.camp.chest?.kind !== 'guardian';
};
onLevelUp(({ from, to }) => {
  const spdK = foeSpeedAt(to) / foeSpeedAt(from);
  const wndK = foeWindupAt(to) / foeWindupAt(from);
  for (const en of enemies) {
    if (en.hp <= 0 || en.fixedLevel != null) continue;
    const elite = !isCommonFoe(en);
    const hpK = foeHpAt(to, elite) / foeHpAt(from, elite);
    const dmgK = foeDmgAt(to, elite) / foeDmgAt(from, elite);
    const ratio = en.maxHp > 0 ? en.hp / en.maxHp : 1;
    en.maxHp = Math.max(1, Math.round(en.maxHp * hpK));
    en.hp = Math.max(1, Math.round(en.maxHp * ratio));
    en.dmg = Math.max(1, Math.round(en.dmg * dmgK));
    en.speed *= spdK;
    en.windup *= wndK;
    if (en.staggerNeed) en.staggerNeed *= hpK;
    if (en.eventPower && en.stagger) en.stagger *= hpK;
  }
});
function place(g: THREE.Object3D, x: number, z: number, skip?: THREE.Object3D) {
  g.position.set(x, surfaceY(x, z), z); g.rotation.y = Math.random() * Math.PI * 2;
  g.traverse(o => { if ((o as THREE.Mesh).isMesh && o !== skip && !o.layers.isEnabled(COMBAT_FX_LAYER)) { o.castShadow = true; if (!g.userData.solidHunter) o.layers.enable(ACTOR_LAYER); } });
  tagTree(g, CLS.actor);
  scene.add(g);
}
export function spawnEnemy(camp: Camp, kind: EnemyKind, x: number, z: number) {
  const def = KINDS[kind];
  if (camp.trial && kind === camp.boss) {
    const model = createIron('iron', templeArms[camp.trial.place.technique]);
    model.root.name = def.name;
    return spawnAnimated(model, camp, kind, x, z);
  }
  if (isIron(kind)) return spawnAnimated(createIron(kind), camp, kind, x, z);
  if (isLycaon(kind)) return spawnAnimated(createLycaon(), camp, kind, x, z);
  if (isWezaemon(kind)) return spawnAnimated(createWezaemon(kind === 'wezaemonOscuro'), camp, kind, x, z);
  if (def.creature) {
    const k = def.creature;
    if (k === 'guardiaSombra' || k === 'lanceroSombra') return spawnAnimated(createBossGuard(k, camp), camp, kind, x, z);
    if (k === 'grifo') return spawnAnimated(createGriffin(), camp, kind, x, z);
    if (isNorthernBoss(k)) return spawnAnimated(createNorthernBoss(k), camp, kind, x, z);
    if (isRegional(k)) return spawnAnimated(regionalModel(k),camp,kind,x,z);
    if (isEclipseFoe(k)) return spawnAnimated(createEclipseFoe(k), camp, kind, x, z);
    if (isGolem(k)) return spawnAnimated(createGolem(k), camp, kind, x, z);
    const model = k === 'goblin' || k === 'chamanGoblin' || k === 'kabuto' ? createLairFoe(k) : createHordeFoe(k);
    if (def.tint) model.root.traverse(o => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.color.setHex(def.tint!); });
    return spawnAnimated(model, camp, kind, x, z);
  }
  if (def.beast) {
    // Only the lords' broods inherit their appearance, including waves before the boss arrives.
    const lord = camp.massAttack?.boss ?? camp.boss;
    if (kind === 'arana' && (lord === 'morveth' || lord === 'nayra')) {
      return spawnAnimated(createSpiderBrood(lord === 'nayra', true), camp, kind, x, z);
    }
    if (kind === 'escorpion' && (lord === 'karvax' || lord === 'selyth')) {
      return spawnAnimated(createYoungScorpion(lord === 'selyth'), camp, kind, x, z);
    }
    return spawnAnimated(createBeast(def.beast), camp, kind, x, z);
  }
  if (def.human && rigGltf) return spawnAnimated(createHunterModel(rigGltf, def.human, { ...def.look, mask: def.maskC }, def.elite?.aura ?? def.boss?.aura ?? (def.clone ? def.look?.eye ?? 0x8fe6ff : 0xff3020), !!def.boss), camp, kind, x, z);
  if (rigGltf) return spawnAnimated(createOniWarrior(rigGltf, { ...def.look, big: def.heavy }, !!def.boss, !!def.elite), camp, kind, x, z);
  const { g, robeMat, maskMat } = proceduralOni(def);
  const ring = warningDisc(0xff3020);
  ring.position.y = 0.05; g.add(ring);
  const k = def.scale * rnd(0.95, 1.05); g.scale.setScalar(k);
  place(g, x, z, ring);
  enemies.push({ g, robeMat, maskMat, ring, scale: k, ...stats(camp, kind, x, z), state: 'idle', t: 0, knock: new THREE.Vector3(), flash: 0, seed: Math.random() * 10 });
  glow(enemies[enemies.length - 1]);
}

/** The same costume is available to allies when the motion-capture asset fails to load. */
export function proceduralOni(def: Extract<KindDef, { robe: number }>) {
  const g = new THREE.Group();
  const robeMat = M(def.robe, { roughness: 0.8, emissive: 0x000000 });
  const look = { ...def.look, big: def.heavy, mask: def.maskC };
  const baseMask = oniMask(look.mask), maskMat = baseMask.clone();
  const fitted = !!(def.boss || def.elite) && !look.shadowBond;
  const { head, chest, belt } = oniCostume(look, fitted);
  head.traverse(o => { const part = o as THREE.Mesh; if (part.material === baseMask) part.material = maskMat; });
  if (fitted) fitLordMask(head, new THREE.Vector3(0, 1.56, .007), .256, .42,
    look.colossal ? 'titan' : def.human ? 'hunter' : 'warrior');
  else head.position.set(0, 1.665, 0.015);
  chest.position.y = 1.48;
  belt.position.y = 0.93;
  const robe = new THREE.Mesh(oniGeo.robe, robeMat); robe.position.y = 1.19; robe.scale.z = 0.72;
  const neck = new THREE.Mesh(oniGeo.neck, robeMat); neck.position.y = 1.52;
  g.add(robe, neck, head, chest, belt);
  for (const s of [1, -1]) {
    const a = new THREE.Mesh(oniGeo.arm, robeMat); a.position.set(0.29 * s, 1.165, 0.08); a.rotation.set(-0.35, 0, 0.12 * s);
    const leg = new THREE.Mesh(oniGeo.leg, robeMat); leg.position.set(0.118 * s, 0.48, 0.04 * s); leg.rotation.z = 0.08 * s;
    const foot = new THREE.Mesh(oniGeo.sandal, bootMat); foot.position.set(0.149 * s, 0.052, 0.065 + 0.04 * s); foot.scale.set(0.071, 0.052, 0.122);
    g.add(a, leg, foot);
  }
  if (def.look.shield) {
    const shield = new THREE.Mesh(oniGeo.shield, maskMat); shield.position.set(0.37, 1.015, 0.28); g.add(shield);
  }
  if (def.look.weapon === 'staff') {
    const staff = new THREE.Mesh(oniGeo.staff, bootMat); staff.position.set(-0.34, 1.05, 0.212); g.add(staff);
    const gem = new THREE.Mesh(oniGeo.crystal, maskMat); gem.position.set(-0.34, 2.13, 0.212); g.add(gem);
  } else if (def.look.weapon === 'sword') {
    const sword = new THREE.Group();
    const guard = new THREE.Mesh(oniGeo.guard, hornMat); guard.position.z = 0.14;
    sword.add(new THREE.Mesh(oniGeo.blade, bladeMat), new THREE.Mesh(oniGeo.hilt, bootMat), guard);
    sword.position.set(-0.328, 0.92, 0.187); sword.rotation.set(-0.9, -0.35, 0.14); g.add(sword);
  } else if (def.look.weapon === 'scythe') {
    const scythe = oniScythe(); scythe.position.set(-0.334, 0.934, 0.194); scythe.rotation.z = 0.22; g.add(scythe);
  } else if (def.look.weapon === 'drum') {
    const drum = oniDrum(maskMat); drum.position.set(0, 1.05, 0.4); g.add(drum);
  } else if (def.look.weapon === 'bow') {
    const bow = oniYumi(); bow.position.set(0.33, 0.931, 0.188); bow.rotation.set(-0.18, 0.66, -0.17); g.add(bow);
  } else if (def.look.weapon === 'spear') {
    const yari = new THREE.Group();
    const shaft = new THREE.Mesh(oniGeo.yari, bootMat); shaft.position.y = 0.32;
    const tip = new THREE.Mesh(oniGeo.point, bladeMat); tip.position.y = 1.306; tip.scale.z = 0.48;
    yari.add(shaft, tip); yari.position.set(-0.333, 0.927, 0.191); yari.rotation.z = 0.24; g.add(yari);
  } else {
    const club = new THREE.Group(), shaft = new THREE.Mesh(oniGeo.club, bootMat);
    shaft.position.y = 0.331; club.add(shaft);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(oniGeo.clubRing, bladeMat);
      ring.position.y = 0.42 + i * 0.102; ring.scale.setScalar(0.9 + i * 0.083); club.add(ring);
    }
    club.position.set(-0.337, 0.925, 0.193); club.rotation.set(-0.33, -0.26, 0.43);
    if (def.look.weapon === 'bigclub') club.scale.set(1.38, 1.34, 1.38);
    g.add(club);
  }
  return { g, robeMat, maskMat };
}
/** bosses and guardians carry their own light */
function glow(en: Enemy) {
  const def = KINDS[en.kind], e = def.boss ?? def.elite;
  const colossal = !!def.look?.colossal || en.kind === 'lycaonSupremo';
  if (e) en.aura = addLight({
    x: en.g.position.x, y: en.g.position.y + 2 * en.scale, z: en.g.position.z,
    color: e.aura, intensity: colossal ? 3.4 : 2.6, distance: colossal ? 18 : 9, decay: 1.4, flicker: 0.6, owner: en
  });
}
/** take an oni out of the world (killed, or its camp left behind) */
export function despawn(en: Enemy, keepFallingBody = false) {
  clearEnemyAttack(en);
  removeLights(en);
  if (!keepFallingBody) { scene.remove(en.g); en.model?.dispose?.(); }
}

function spawnAnimated(model: EnemyModel, camp: Camp, kind: EnemyKind, x: number, z: number) {
  // The throne's crown, mantle and wings would overlap Shiden's own helmet and cuirass.
  if (!isIron(kind) && !KINDS[kind].human?.shiden && dungeonFight(kind, camp.dungeonRoom, camp.boss, state.inKuroCastle)) {
    model = dressLord(model, kind as Lord);
  }
  const heraldry = KINDS[kind].boss ?? KINDS[kind].elite;
  // Iron has a complete animated mask and cuirass, with his own engraved finish.
  if (heraldry && !camp.trial && kind !== 'xiakeMaldito' && !isIron(kind) && !isNorthernBoss(kind)) dressLordArt(model, kind, heraldry.aura);
  if (camp.trial && kind !== camp.boss) {
    const style = styles[camp.trial.place.guardian];
    if (style) dressSurfaces(model, style, 1);
  }
  if (kind === 'lycaonSupremo') cutawayBody(model.root);
  const { root: g, ring } = model, k = (camp.trial && kind === camp.boss ? ironFrame.scale : KINDS[kind].scale) * (isWezaemon(kind) || isLycaon(kind) ? 1 : rnd(0.97, 1.03));
  g.scale.setScalar(k);
  place(g, x, z, ring);
  enemies.push({ g, model, ring, scale: k, move: 0, ...stats(camp, kind, x, z), state: 'idle', t: 0, knock: new THREE.Vector3(), flash: 0, seed: Math.random() * 10 });
  glow(enemies[enemies.length - 1]);
}
