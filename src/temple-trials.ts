import type { Move } from './enemy-moves';
import type { TemplePlace } from './map';
import type { Camp, EnemyKind } from './types';

export type TempleElement = TemplePlace['technique'];
export const sealRadius = 4.2;
export const templeArms = {
  viento: { id: 'espadon-fujin', weapon: 'greatsword', neon: 0x36ff83 },
  fuego:  { id: 'maza-homura', weapon: 'mace', neon: 0xff491e },
  agua:   { id: 'cadenas-suijin', weapon: 'flail', neon: 0x397aff },
  rayo:   { id: 'martillo-ikazuchi', weapon: 'hammer', neon: 0xd357ff },
  hielo:  { id: 'lanza-yuki', weapon: 'spear', neon: 0x7fe0ff }
} as const;
export type TempleArm = typeof templeArms[TempleElement];

// Only the actual courtyard duel counts. Yuki can also spawn out in the world.
export const TEMPLE_DROP_CHANCE = .05;
export function templePrize(trial:Camp['trial'], kind:EnemyKind, unavailable:(id:string)=>boolean, roll=Math.random) {
  if (!trial || trial.place.guardian !== kind || trial.wave !== 2) return;
  const arm = templeArms[trial.place.technique];
  if (!unavailable(arm.id) && roll() < TEMPLE_DROP_CHANCE) return arm;
}

const guards: Record<TempleElement, [EnemyKind[], EnemyKind[]]> = {
  viento: [
    ['sombra','escudero','sombra','duelista','ashigaru','ashigaru','arquero'],
    ['duelista','lanceroSombra','duelista','sombra','escudero','sombra','acechador','arquero','hechicero']
  ],
  fuego: [
    ['bruto','escudero','bruto','ashigaru','golemBrasa','ashigaru','piromante'],
    ['coloso','golemBrasa','guadanero','escudero','bruto','golemBrasa','tambor','piromante','piromante']
  ],
  agua: [
    ['espectro','lanceroSombra','espectro','ashigaru','duelista','ashigaru','hechicero'],
    ['guadanero','escudero','guadanero','espectro','duelista','espectro','lanceroSombra','hechicero','arquero']
  ],
  rayo: [
    ['raiju','guardiaSombra','raiju','duelista','ashigaru','duelista','arquero'],
    ['raiju','coloso','raiju','guardiaSombra','lanceroSombra','guardiaSombra','duelista','tambor','hechicero']
  ],
  hielo: [
    ['lanceroSombra','escudero','lanceroSombra','espectro','sombra','espectro','hechicero'],
    ['guardiaSombra','coloso','guardiaSombra','espectro','lanceroSombra','espectro','sombra','arquero','hechicero']
  ]
};

export function templeWaves(place: TemplePlace) {
  return [...guards[place.technique], [place.guardian]];
}

// The roster includes reserves so a retreat, a map count or a simultaneous
// area kill never turns a gap between waves into a victory.
export function templeRoster(c: Camp) {
  const trial = c.trial;
  if (!trial) return c.roster;
  return c.roster.slice(0, c.roster.length - trial.reserves);
}

export function advanceTrial(c: Camp) {
  const trial = c.trial;
  if (!trial || !trial.reserves || c.roster.length !== trial.reserves) return false;
  trial.wave++;
  trial.reserves -= templeWaves(trial.place)[trial.wave].length;
  c.active = false;
  return true;
}

const PI = Math.PI;
function blows(element: TempleElement) {
  const color = templeArms[element].neon;
  const base = { color, windup: 1.12, minWindup: .74, recovery: 1.55, power: .91 };
  return {
    cut: (title:string, radius:number, angle:number, extra:Partial<Extract<Move,{shape:'arc'}>>={}):Move =>
      ({ ...base, title, shape:'arc', radius, angle, range:radius-.7, ...extra }),
    rush: (title:string, motion?:'vault'|'flank'):Move =>
      ({ ...base, title, shape:'charge', motion, length:10, range:9, width:1.08, duration:motion==='vault' ? .56 : .39 }),
    wave: (title:string, fan:number, spread:number):Move =>
      ({ ...base, title, shape:'wave', range:13, width:.63, length:16, fan, spread, power:.78 }),
    field: (title:string, layout:'line'|'ring'|'cross', effect:'fire'|'thunder'|'wind'|'blades', radius:number):Move =>
      ({ ...base, title, shape:'zones', layout, effect, range:14, radius, windup:1.42, minWindup:.97 })
  };
}
function phases(open: Move, close: Move, special: Move, finisher: Move, follow: Move) {
  const combo = { ...finisher, windup:1.48, minWindup:1, next:{...follow, power:.73} };
  return [[open,close,special], [finisher,open,special,close], [combo,special,close,open,combo]];
}

const wind=blows('viento'), fire=blows('fuego'), tide=blows('agua'), storm=blows('rayo'), ice=blows('hielo');
export const templeFights = {
  viento: phases(wind.wave('Tres filos del vendaval',3,.33), wind.cut('Tajo del horizonte',5.5,2.38),
    wind.rush('Paso del ciclón','flank'), wind.cut('Ojo del tifón',7,PI,{innerRadius:2.45}),
    wind.wave('Siete hojas al viento',7,.4)),
  fuego: phases(fire.rush('Salto del crisol','vault'), fire.cut('Maza de lava',4.9,1.14,{motion:'crush',power:1.14}),
    fire.field('Brasas en cadena','line','fire',1.95), fire.cut('Caldera rota',5.8,PI,{motion:'crush'}),
    fire.field('Cerco de ceniza','ring','fire',1.68)),
  agua: phases(tide.cut('Ancla de la sima',7.8,.68,{pull:3.8}), tide.cut('Doble rompiente',5.8,2.62),
    tide.wave('Marea creciente',5,.26), tide.cut('Remolino abisal',8,PI,{innerRadius:2.3,pull:4.4}),
    tide.cut('Peso de las profundidades',4.6,1.37,{motion:'crush'})),
  rayo: phases(storm.field('Cruz de centellas','cross','thunder',1.73), storm.cut('Yunque celeste',4.8,.92,{motion:'crush',power:1.13}),
    storm.rush('Caída del trueno','vault'), storm.cut('Cuatro pararrayos',7.5,.44,{spokes:4,motion:'crush'}),
    storm.cut('Réplica fulminante',7.5,.44,{spokes:4,turn:PI/4,motion:'crush'})),
  hielo: phases(ice.rush('Lanza del glaciar'), ice.cut('Estocada polar',6.3,.43),
    ice.field('Dientes de escarcha','line','blades',1.64), ice.wave('Agujas boreales',5,.19),
    ice.rush('Perforación de invierno'))
} satisfies Record<TempleElement, Move[][]>;
