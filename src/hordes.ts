import type { HordeKind } from './types';

export type HordeMember = HordeKind | 'iron' | 'guardiaSombra' | 'lanceroSombra' | 'escorpion' | 'arana' | 'golemBrasa' | 'golemAnima';

/** the body plan a horde demon is sculpted from (demon-sculpt.ts) */
export type HordeForm = 'lord' | 'oracle' | 'brute' | 'feral' | 'acolyte' | 'scorpion' | 'spider' | 'golem';
export interface HordeLord {
  /** the escort that marches with it and answers its call */
  own: HordeMember;
  form: HordeForm;
  /** the banner of its host and the colour of its fire, with a paler accent for sparks and petals */
  host: string;
  aura: number;
  accent: number;
  /** how far from the shrine (tier) it starts to lead hordes */
  tier: number;
}

// The two founding hosts can appear near the shrine. Regional lords and
// their broods enter the rotation as the player travels farther out.
export const HORDE_LORDS = {
  vorag:     { own: 'arieteBasalto', form: 'lord',   host: 'HORDA DE LA CALDERA',  aura: 0xff571c, accent: 0xffc562, tier: 0 },
  noctiluma: { own: 'acolitoVelo',   form: 'oracle', host: 'HORDA DEL VELO',       aura: 0x58ffea, accent: 0xbb78ff, tier: 0 },
  ulkra:     { own: 'desollado',     form: 'feral',  host: 'HORDA DE LA JAURÍA',   aura: 0x9dff3c, accent: 0xe6ff9a, tier: .3 },
  grathul:   { own: 'arieteBasalto', form: 'brute',  host: 'HORDA DEL BASALTO',    aura: 0xffa22a, accent: 0xffe0a0, tier: .38 },
  hielmora:  { own: 'acolitoVelo',   form: 'oracle', host: 'HORDA DE LA ESCARCHA', aura: 0x9fe6ff, accent: 0xffffff, tier: .44 },
  karvax:    { own: 'escorpion', form: 'scorpion', host: 'HORDA DEL AGUIJÓN', aura: 0xff5016, accent: 0xffc66b, tier: .16 },
  selyth:    { own: 'escorpion', form: 'scorpion', host: 'HORDA DE LA COLMENA', aura: 0x48ffea, accent: 0xe1ffff, tier: .28 },
  morveth:   { own: 'arana', form: 'spider', host: 'HORDA DEL OSARIO', aura: 0xff293d, accent: 0xffbb84, tier: .16 },
  nayra:     { own: 'arana', form: 'spider', host: 'HORDA DE LA SEDA', aura: 0xb178ff, accent: 0xafffff, tier: .28 },
  mordrath:  { own: 'golemBrasa', form: 'golem', host: 'HORDA DE LA FRAGUA ABISAL', aura: 0xff5214, accent: 0x51ffde, tier: .35 },
  iron:      { own: 'guardiaSombra', form: 'lord', host: 'HORDA DEL BALUARTE', aura: 0x36f7ff, accent: 0xa6ffff, tier: .4 },
  kharven:   { own: 'segadorAscua', form: 'lord',   host: 'HORDA DEL DIEZMO', aura: 0xff781b, accent: 0xffdf91, tier: .26 },
  naevira:   { own: 'arpiaHumo',    form: 'oracle', host: 'HORDA DE LAS ESPINAS', aura: 0x7deaff, accent: 0xd5a1ff, tier: .4 },
  azhrak:    { own: 'acolitoVelo',   form: 'lord',   host: 'HORDA DE LA TORMENTA', aura: 0xa78bff, accent: 0xe4dcff, tier: .5 }
} as const satisfies Record<string, HordeLord>;
export type HordeBoss = keyof typeof HORDE_LORDS;
export const HORDE_BOSSES = Object.keys(HORDE_LORDS) as HordeBoss[];
export const isHordeBoss = (kind: string): kind is HordeBoss => kind in HORDE_LORDS;
export function broodOf(boss: HordeBoss) {
  const own = HORDE_LORDS[boss].own;
  return own === 'arana' || own === 'escorpion' ? own : undefined;
}

const MINION_FORMS: Record<Exclude<HordeKind, HordeBoss>, HordeForm> = {
  segadorAscua: 'feral', lanceroFosa: 'brute', lamiaLuto: 'acolyte', arpiaHumo: 'feral',
  desollado: 'feral', arieteBasalto: 'brute', acolitoVelo: 'acolyte',
  brasero: 'feral', heraldo: 'brute', tejedorGrieta: 'acolyte', verdugoInfernal: 'feral'
};
export const hordeForm = (kind: HordeKind): HordeForm => isHordeBoss(kind) ? HORDE_LORDS[kind].form : MINION_FORMS[kind];
/** casters trail lunar petals and charge orbs rather than growl */
export const hordeSpirit = (kind: string) => kind === 'lamiaLuto' || kind === 'acolitoVelo' || (isHordeBoss(kind) && HORDE_LORDS[kind].form === 'oracle');

/** a lord whose ground the player has reached, never the one that led the last horde */
export function pickHordeBoss(tier: number, last: HordeBoss | undefined, roll: number): HordeBoss {
  const open = HORDE_BOSSES.filter(b => tier >= HORDE_LORDS[b].tier && b !== last);
  // Give each brood lord 2.5 times the weight of a demon without changing
  // the encounter timer or allowing the previous lord to lead twice.
  // Split the demon share with the forge, preserving both brood frequencies.
  const demons = open.filter(b => !broodOf(b) && b !== 'mordrath').length;
  const forge = open.includes('mordrath');
  // Divide the original demon share across more lords. Unlocking a new
  // banner must not quietly push the brood or forge out of the rotation.
  const slots = demons - Number(open.includes('kharven')) - Number(open.includes('naevira')) - Number(open.includes('iron'));
  // Iron takes four tickets within the demon share. Brood and forge odds stay intact.
  const tickets = demons + (open.includes('iron') ? 3 : 0);
  const weight = (b: HordeBoss) => broodOf(b) ? 5 : b === 'mordrath' ? slots * .5
    : (forge ? 1.5 : 2) * slots * (b === 'iron' ? 4 : 1) / tickets;
  let ticket = roll * open.reduce((sum, b) => sum + weight(b), 0);
  for (const boss of open) if ((ticket -= weight(boss)) < 0) return boss;
  return open[open.length - 1];
}
export type LegionLord = 'kharven' | 'naevira' | 'iron';
export function isLegionLord(kind:string):kind is LegionLord {
  return kind==='kharven'||kind==='naevira'||kind==='iron';
}
export function valleyLord(last:HordeBoss|undefined,roll:number):LegionLord {
  if(last==='kharven'||last==='naevira') return last==='kharven'?'naevira':'kharven';
  return roll<.5?'kharven':'naevira';
}
export interface Horde {
  boss: HordeBoss;
  waves: HordeMember[][];
  released: number;
  elapsed: number;
  reserves: number;
  spots: [number, number][];
  /** seconds since the boss last called a pack, and how many bodies it has called in all */
  call: number;
  called: number;
}

/** most horde bodies on the field at once (reserves excluded) */
export const HORDE_CAP = 30;
/** the most a boss calls during the whole fight, so the duel always ends */
export const CALL_LIMIT = 48;
export const SCORPION_ESCORT_CAP = 7;
export const SCORPION_CALL_LIMIT = 18;

export const GOLEM_ESCORT_CAP = 7;
export const GOLEM_CALL_LIMIT = 18;

// Phase transitions, timed calls and the summoner affix draw on one reserve.
export function golemCall(h:Horde, escorts:number, requested:number) {
  const count=Math.max(0,Math.min(requested,GOLEM_ESCORT_CAP-escorts,GOLEM_CALL_LIMIT-h.called));
  if (!count) return [];
  const pack=Array.from({length:count},(_,i):HordeMember=>
    (h.called+i)%3===1 ? 'golemAnima' : 'golemBrasa');
  h.called+=count;
  h.call=0;
  return pack;
}

function forgeWaves(extra:number):HordeMember[][] {
  const wave=(n:number,casters:number)=>Array.from({length:n},(_,i):HordeMember=>
    Math.floor((i+1)*casters/n)>Math.floor(i*casters/n)?'golemAnima':'golemBrasa');
  const add=Math.floor(extra/2);
  return [wave(17+add,3),wave(18+add,5),wave(19+add,4),wave(20+add,6),['mordrath',...wave(4,1)]];
}

export function planHorde(tier: number, rank: number, boss: HordeBoss): Horde {
  const extra = Math.min(8, Math.floor(tier*5) + rank);
  const brood = broodOf(boss);
  const own: HordeMember = HORDE_LORDS[boss].own;
  const swarm = (n: number): HordeMember[] => Array(n).fill(brood ?? 'desollado');
  const stone = tier >= .35;
  // Move most of the brood into the first four waves so the lord's
  // attacks stay visible. Only demon hosts mix castes and siege golems.
  const waves: HordeMember[][] = boss==='mordrath' ? forgeWaves(extra) : brood ? [
    swarm(17+extra), swarm(18+extra), swarm(19+extra), swarm(Math.min(HORDE_CAP-3,20+extra)),
    [boss, ...swarm(brood === 'escorpion' ? SCORPION_ESCORT_CAP - 3 : 6+Math.floor(extra/2))]
  ] : [
    [...swarm(10+extra), 'brasero', 'brasero', 'brasero', 'heraldo', 'tejedorGrieta', own, own],
    [stone ? 'golemBrasa' : 'arieteBasalto', 'acolitoVelo', ...swarm(8+extra), 'tejedorGrieta', 'brasero', 'brasero', 'brasero', 'arieteBasalto', 'heraldo',
      ...(extra >= 3 ? ['tejedorGrieta', 'arieteBasalto'] as const : [])],
    [...swarm(12+extra), 'lanceroFosa', 'lanceroFosa', 'segadorAscua', 'arpiaHumo', 'heraldo', 'lamiaLuto', own],
    ['verdugoInfernal', ...swarm(6+extra), 'arieteBasalto', 'arieteBasalto', stone ? 'golemAnima' : 'acolitoVelo', 'tejedorGrieta', 'heraldo', 'brasero', 'brasero', 'brasero',
      ...(extra >= 3 ? ['verdugoInfernal' as const] : []), ...(own === 'arieteBasalto' ? [own] : [])],
    [boss, ...swarm(5+Math.floor(extra/2)), own, 'verdugoInfernal', 'verdugoInfernal', 'brasero', 'brasero', 'heraldo']
  ];
  if(!brood && boss!=='mordrath'){
    // Substitute only the basic melee slots. No extra bodies or extra
    // simultaneous casters in the first wave of a near-shrine encounter.
    const royal=boss==='naevira', bronze=boss==='kharven';
    const vanguard:HordeMember=royal?'arpiaHumo':'segadorAscua';
    const guard:HordeMember=bronze?'lanceroFosa':royal?'lamiaLuto':'arpiaHumo';
    const ranks:HordeMember[][]=[
      [vanguard,'lanceroFosa',...(royal||bronze?[vanguard,guard]:[])],
      ['segadorAscua','arpiaHumo','lanceroFosa',vanguard],
      [guard,vanguard,guard,'lanceroFosa','segadorAscua'],
      ['lamiaLuto','lanceroFosa','segadorAscua','arpiaHumo',guard],
      [vanguard,guard,royal?'lamiaLuto':'lanceroFosa']
    ];
    waves.forEach((wave,i)=>{
      const slots=ranks[i];
      let slot=0;
      for(let j=0;j<wave.length && slot<slots.length;j++)if(wave[j]==='desollado')wave[j]=slots[slot++];
    });
  }
  if (boss === 'iron') {
    // The first wave scouts for Iron. His spears follow before the full escort.
    waves[1].push('lanceroSombra');
    waves[3].push('guardiaSombra', 'lanceroSombra');
    waves[4] = [boss, 'guardiaSombra', 'lanceroSombra', 'guardiaSombra', 'lanceroSombra',
      'guardiaSombra', 'lanceroSombra', 'heraldo', 'verdugoInfernal'];
  }
  return {boss, waves, released: 0, elapsed: 0, reserves: waves.flat().length, spots: [], call: 0, called: 0};
}

export function nextWave(h: Horde, survivors: number, dt: number) {
  const wave = h.waves[h.released];
  if (!wave) return;
  h.elapsed += dt;
  const alive = survivors - h.reserves;
  if (h.released) {
    // Fast clears get a short breath. The next wave closes in over the last
    // stragglers, never past the cap, and the boss waits for a thin escort.
    if (h.elapsed < 3.5 || alive + wave.length > HORDE_CAP) return;
    if (alive > 3 && (h.released === h.waves.length - 1 || h.elapsed < 14 || alive > 6)) return;
  }
  h.elapsed = 0;
  h.reserves -= wave.length;
  h.released++;
  return wave;
}

// All three ways a legion lord can summon draw from the same finite pool.
export function legionCall(h:Horde,escorts:number,requested:number):HordeMember[]{
  if(!isLegionLord(h.boss)||h.reserves)return [];
  const n=Math.max(0,Math.min(requested,10-escorts,24-h.called));
  const pack:HordeMember[]=[];
  const line:HordeMember[]=h.boss==='iron'?['guardiaSombra','lanceroSombra']
    :h.boss==='kharven'?['segadorAscua','lanceroFosa','segadorAscua','brasero']
    :['arpiaHumo','lamiaLuto','arpiaHumo','segadorAscua'];
  for(let i=0;i<n;i++)pack.push(line[h.called++%line.length]);
  if(n)h.call=0;
  return pack;
}

/** Once the boss is on the field it keeps howling for packs: sooner and
 *  bigger in each phase, while its escort is thin and its call lasts. */
export function bossCall(h: Horde, escorts: number, phase: number, dt: number): HordeMember[] | undefined {
  const brood = broodOf(h.boss);
  const scorpions = brood === 'escorpion';
  const limit = h.boss==='mordrath' ? GOLEM_CALL_LIMIT : scorpions ? SCORPION_CALL_LIMIT : CALL_LIMIT;
  if (h.reserves || h.released < h.waves.length || h.called >= limit) return;
  h.call += dt;
  const every = (phase >= 3 ? 7 : phase === 2 ? 10 : 13) + (scorpions ? 3 : 0);
  if (isLegionLord(h.boss)) {
    if(h.call<every+1)return;
    const pack=legionCall(h,escorts,phase+1);
    return pack.length?pack:undefined;
  }
  if (h.boss==='mordrath') {
    if (h.call < every + 3 || escorts >= GOLEM_ESCORT_CAP-1) return;
    return golemCall(h,escorts,phase+1);
  }
  const room = Math.min((scorpions ? SCORPION_ESCORT_CAP : 5 + phase*4) - escorts, limit - h.called);
  if (h.call < every || room < 2) return;
  h.call = 0;
  const size = Math.min(room, (scorpions ? 2 : 3) + phase);
  const own: HordeMember = HORDE_LORDS[h.boss].own;
  if (brood) {
    h.called += size;
    return Array<HordeMember>(size).fill(brood);
  }
  const pack = Array.from({length: size}, (_, i): HordeMember =>
    phase >= 2 && i === size - 1 ? own : i === 1 ? 'brasero'
      : i === 2 && phase >= 2 ? (phase >= 3 ? 'verdugoInfernal' : 'tejedorGrieta') : i === 3 && phase >= 3 ? 'heraldo' : 'desollado');
  h.called += pack.length;
  return pack;
}

/** Two hosts converge on the square. Keep the last escort small so both
 * bosses can fight together and their attack warnings remain readable. */
export function planVillageHorde(rank: number, roll: number) {
  const pairs = [
    ['vorag', 'noctiluma'], ['ulkra', 'hielmora'], ['grathul', 'azhrak'],
    ['vorag', 'hielmora'], ['ulkra', 'noctiluma'], ['grathul', 'hielmora']
  ] as const;
  const [boss, second] = pairs[Math.floor(roll * pairs.length)];
  const line = (n: number): HordeMember[] => Array(n + rank).fill('desollado');
  const waves: HordeMember[][] = [
    [...line(11), 'segadorAscua', 'segadorAscua', 'lanceroFosa', HORDE_LORDS[boss].own, 'brasero'],
    [...line(10), 'lanceroFosa', 'lanceroFosa', 'arpiaHumo', 'arpiaHumo', 'lamiaLuto', 'segadorAscua', HORDE_LORDS[second].own],
    [...line(10), 'arieteBasalto', 'arieteBasalto', 'heraldo', 'segadorAscua', 'lanceroFosa', 'brasero', 'brasero', 'verdugoInfernal'],
    [...line(9), 'heraldo', 'tejedorGrieta', 'arpiaHumo', 'arpiaHumo', 'lamiaLuto', 'arieteBasalto',
      'verdugoInfernal', 'verdugoInfernal', HORDE_LORDS[boss].own, HORDE_LORDS[second].own],
    [boss, second, 'segadorAscua', 'lanceroFosa', 'lanceroFosa', 'desollado', 'desollado', 'desollado']
  ];
  const horde: Horde = { boss, waves, released: 0, elapsed: 0, reserves: waves.flat().length, spots: [], call: 0, called: 0 };
  return { horde, second };
}
