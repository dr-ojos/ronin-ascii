import type { EnemyKind } from './types';

export type EnemyCue = 'alert' | 'attack' | 'fall';
const families = ['oni', 'goblin', 'feral', 'chitin', 'spirit', 'titan'] as const;
type Family = typeof families[number];
type VoiceSlot = `${Family}-${EnemyCue}`;

// Keep the short wind-up dry enough to locate, even under the boss drums.
export const enemySlots = Object.fromEntries(families.flatMap(family => [
  [`${family}-attack`, { wet: .19, gain: .39, pitch: .065 }],
  [`${family}-alert`,  { wet: .36, gain: .48, pitch: .05 }],
  [`${family}-fall`,   { wet: .29, gain: .41, pitch: .06 }],
])) as Record<VoiceSlot, { wet: number; gain: number; pitch: number }>;

// The species stays recognizable when promoted. Leaders without a specific
// family use the deeper, longer calls, even if their model is lightweight.
const voices: Partial<Record<EnemyKind, [Family, number]>> = {
  segadorAscua: ['feral', 1.11], lanceroFosa: ['oni', .86], arpiaHumo: ['feral', 1.34],
  lamiaLuto: ['spirit', 1.11], kharven: ['titan', .59], naevira: ['spirit', .68],
  velaria: ['spirit', .72], polillaSepulcral: ['chitin', 1.29], ormun: ['titan', .62],
  canPira: ['feral', .95], saurel: ['spirit', .56], penitente: ['oni', .78],
  ashigaru: ['oni', 1.14], arquero: ['oni', 1.08], escudero: ['oni', .91],
  bruto: ['oni', .76], coloso: ['titan', 1.08], verdugo: ['oni', .81],
  goblin: ['goblin', 1], chamanGoblin: ['goblin', .84],
  desollado: ['feral', 1.08], acechador: ['feral', 1.16], brasero: ['feral', 1.23],
  grifo: ['feral', .79], lycaon: ['feral', .64], lycaonSupremo: ['feral', .55], raiju: ['feral', .93], ulkra: ['feral', .74], verdugoInfernal: ['feral', .83],
  kabuto: ['chitin', 1], arana: ['chitin', 1.16], escorpion: ['chitin', 1.06],
  morveth: ['chitin', .67], nayra: ['chitin', .78], karvax: ['chitin', .62], selyth: ['chitin', .74],
  mordrath: ['titan', .55], dargoth: ['titan', .71], ossyra: ['spirit', .65], golemBrasa: ['titan', 1.12], golemAnima: ['spirit', .94],
  arieteBasalto: ['titan', 1.15], grathul: ['titan', .8], goriki: ['titan', .86],
  shuten: ['titan', .89], raijin: ['titan', 1.09], vorag: ['titan', .93],
  espectro: ['spirit', .95], hechicero: ['spirit', 1.08], sombra: ['spirit', .89],
  acolitoVelo: ['spirit', 1.12], tejedorGrieta: ['spirit', .93], noctiluma: ['spirit', .8],
  hielmora: ['spirit', 1.03], azhrak: ['spirit', .74], yukiOnna: ['spirit', 1.08],
  hannya: ['spirit', .91], yamauba: ['spirit', .82], tengu: ['spirit', 1.14],
  kuroSombra: ['spirit', .92], kuroOnmyoji: ['spirit', .77], daimyoHueso: ['spirit', .7],
};

export function enemyVoice(kind: EnemyKind, cue: EnemyCue, leader: boolean) {
  const [family, rate] = voices[kind] ?? [leader ? 'titan' : 'oni', 1];
  const slot: VoiceSlot = `${family}-${cue}`;
  return { slot, rate, gain: leader ? 1.24 : family === 'spirit' ? .8 : 1 };
}
