import type { Move } from './enemy-moves';
import type { ElementInk } from './melee-elements';
import type { EnemyKind } from './types';

// Ordered beats, not full moves: no inherited combos, lingering hazards or forced pulls.
// Open at range, then close the gap before a contact strike. Each beat takes a fresh aim.
type Beat = 'fan' | 'split' | 'blade' | 'rush' | 'leap' | 'flank' | 'cut' | 'slam' | 'mark' | 'cross' | 'line' | 'ring' | 'arrows';
type Pattern = readonly [string, Beat, Beat, Beat, Beat];
const patterns = {
  veyrak:['Cólera del cielo','line','leap','slam','cross'],
  neruma:['Canto de las profundidades','ring','split','line','fan'],
  sarghel:['Diezmo de sangre','blade','flank','cut','ring'],
  hrim:['Alud','leap','cut','flank','line'],
  aurion:['Juicio del mediodía','split','line','rush','cross'],
  cerniel:['Raíces cautivas','mark','ring','fan','blade'],
  thalassa:['Marea viva','line','flank','cut','fan'],
  varkun:['Falla magmática','rush','slam','leap','cross'],
  silene:['Vuelo del loto','fan','flank','ring','mark'],
  gorath:['Roca partida','cross','rush','slam','split'],
  nymera:['Luna menguante','ring','line','split','flank'],
  kharven: ['Precio del diezmo', 'blade', 'leap', 'cut', 'cross'],
  naevira: ['Trono de espinas', 'ring', 'flank', 'split', 'line'],
  saurel: ['Liturgia del ocaso', 'fan', 'rush', 'cut', 'ring'],
  mordrath: ['Crisol de ánimas', 'split', 'leap', 'slam', 'cross'],
  vorag: ['Fauces de la caldera', 'leap', 'cut', 'fan', 'mark'],
  noctiluma: ['Lunas del velo', 'ring', 'flank', 'fan', 'line'],
  ulkra: ['Caza de la jauría', 'leap', 'cut', 'flank', 'blade'],
  grathul: ['Falla de basalto', 'line', 'split', 'leap', 'slam'],
  hielmora: ['Corona de escarcha', 'ring', 'blade', 'cross', 'fan'],
  azhrak: ['Tridente de la tormenta', 'line', 'rush', 'cut', 'cross'],
  jefe: ['Tumba ardiente', 'leap', 'slam', 'line', 'blade'],
  kuro: ['Edicto carmesí', 'rush', 'cut', 'split', 'cross'],
  kuroCapitan: ['Guardia escarlata', 'blade', 'rush', 'cut', 'fan'],
  kuroOnmyoji: ['Sello de sangre', 'cross', 'ring', 'blade', 'mark'],
  kuroJuggernaut: ['Yunque de hierro', 'rush', 'slam', 'line', 'split'],
  kuroSombra: ['Reflejo de medianoche', 'flank', 'blade', 'rush', 'cut'],
  tenguMayor: ['Cinco vientos', 'arrows', 'line', 'flank', 'arrows'],
  raijinMayor: ['Trueno de la cumbre', 'mark', 'leap', 'slam', 'line'],
  guardianViento: ['Vendaval de Fūjin', 'fan', 'flank', 'line', 'split'],
  guardianFuego: ['Aliento del volcán', 'split', 'leap', 'cut', 'cross'],
  guardianAgua: ['Resaca lunar', 'blade', 'line', 'flank', 'fan'],
  guardianRayo: ['Relámpago bifurcado', 'cross', 'rush', 'cut', 'line'],
  shuten: ['Pisada del rey oni', 'leap', 'slam', 'split', 'mark'],
  enma: ['Veredicto infernal', 'rush', 'cut', 'mark', 'blade'],
  senorBosque: ['Espinas del bosque', 'ring', 'line', 'leap', 'cut'],
  yukiOnna: ['Danza de nieve', 'fan', 'ring', 'flank', 'blade'],
  kagutsuchi: ['Lluvia de ceniza', 'mark', 'split', 'leap', 'slam'],
  daimyoHueso: ['Marcha espectral', 'flank', 'line', 'rush', 'cut'],
  taikoDemonio: ['Redoble de mareas', 'line', 'mark', 'cross', 'fan'],
  lycaon: ['Colmillo boreal', 'leap', 'cut', 'blade', 'fan'],
  lycaonSupremo: ['Colmillo supremo', 'leap', 'cut', 'blade', 'fan'],
  wezaemon: ['Juicio del cielo', 'rush', 'cut', 'cross', 'fan'],
  wezaemonOscuro: ['Filo del eclipse', 'split', 'rush', 'cut', 'ring'],
  gashadokuro: ['Corona del eclipse', 'fan', 'leap', 'slam', 'ring'],
  susanooTempestad: ['Tempestad partida', 'cross', 'fan', 'rush', 'cut'],
  amaterasuCeniza: ['Fragua solar', 'line', 'leap', 'slam', 'split'],
  tsukuyomiHielo: ['Espejo de invierno', 'ring', 'fan', 'line', 'cross'],
  orochiVeneno: ['Miasma de ocho cabezas', 'ring', 'split', 'flank', 'cross'],
  bishamontenOro: ['Lanzas de conquista', 'split', 'line', 'rush', 'slam'],
  kuroganeVacio: ['Corte de singularidad', 'blade', 'flank', 'split', 'cross'],
  monarcaAbismo: ['Abismo violeta', 'cross', 'split', 'ring', 'blade'],
  senorCripta: ['Réquiem de la cripta', 'mark', 'fan', 'rush', 'cut'],
  ironMaldito: ['Sentencia de ceniza', 'split', 'leap', 'slam', 'blade'],
  iron: ['Yunque espectral', 'line', 'rush', 'slam', 'ring'],
  shidenCarmesi: ['Destello carmesí', 'flank', 'fan', 'rush', 'cut']
} as const satisfies Partial<Record<EnemyKind, Pattern>>;

export type CounterBoss = keyof typeof patterns;
export const hasElementalCounter = (kind: string): kind is CounterBoss => Object.hasOwn(patterns, kind);
export const counterName = (kind: CounterBoss, phase: number) =>
  kind === 'lycaon' && phase > 1 ? 'Colmillo de sangre'
    : kind === 'lycaonSupremo' && phase > 1 ? 'Colmillo de luna roja' : patterns[kind][0];

function strike(beat: Beat, ink: ElementInk, title: string, windup: number, next?: Move): Move {
  const base = { title, next, color: ink.glow, range: 15, windup, minWindup: windup,
    recovery: 2.65, power: next ? .4 : .55 };
  switch (beat) {
    case 'rush': case 'leap': case 'flank':
      return { ...base, shape: 'charge', width: .96, duration: beat === 'leap' ? .38 : .32,
        length: beat === 'flank' ? 7 : beat === 'rush' ? 10 : 14,
        motion: beat === 'leap' ? 'vault' : beat === 'flank' ? 'flank' : undefined };
    case 'cut': case 'slam':
      return { ...base, shape: 'arc', radius: 4.8, angle: beat === 'slam' ? Math.PI : 1.14,
        motion: beat === 'slam' ? 'crush' : undefined };
    case 'arrows':
      return { ...base, shape: 'volley', arrows: 5, angle: .62 };
    case 'fan': case 'blade': case 'split':
      return { ...base, shape: 'wave', length: 16, width: beat === 'blade' ? .85 : .51,
        fan: beat === 'blade' ? 1 : beat === 'fan' ? 3 : 5, spread: beat === 'split' ? .31 : .44 };
    default:
      return { ...base, shape: 'zones', radius: beat === 'mark' ? 1.62 : 1.28,
        layout: beat === 'mark' ? 'single' : beat,
        effect: ink.id === 'rayo' ? 'thunder' : ink.id === 'viento' ? 'wind' : 'curse' };
  }
}

export function elementalCounter(kind: CounterBoss, phase: number, ink: ElementInk): Move {
  const [, first, second, third, fourth] = patterns[kind];
  const title = counterName(kind, phase);
  const end = phase >= 3 ? strike(fourth, ink, title, .5) : undefined;
  const middle = phase >= 2 ? strike(third, ink, title, end ? .42 : .5, end) : undefined;
  const follow = strike(second, ink, title, middle ? .42 : .5, middle);
  return strike(first, ink, title, .56, follow);
}
