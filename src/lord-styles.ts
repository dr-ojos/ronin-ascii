import type { EnemyKind } from './types';

// Surface names are in reading order within each sheet.
export const sheets = {
  armory: ['steel', 'gilt', 'lamellar', 'damask'],
  wild: ['fur', 'ivory', 'scale', 'hide'],
  sanctum: ['basalt', 'moss', 'ice', 'tracery'],
  relics: ['porcelain','oak','rime','jackal'],
  visages: ['knight', 'lion', 'skull', 'dragon'],
} as const;
export type Sheet = keyof typeof sheets;
export type Finish = typeof sheets[Sheet][number];
export type Visor = typeof sheets.visages[number] | typeof sheets.relics[number];
export type Site = 'glacier'|'foundry'|'grove'|'tidal'|'royal'|'grave'|'astral'|'web'|'tempest'|'solar'|'hunt'|'thorn';
export interface Style {
  site: Site;
  body: Finish;
  trim: number;
  mask?: Visor;
  relief: number;
}
const silver = 0xd3e1ed, gold = 0xffc374, brass = 0xc89766, bone = 0xe4d0ae, jade = 0x78bdab;
function design(site: Site, body: Finish, trim: number, relief: number, mask?: Visor): Style {
  return {site, body, trim, relief, mask};
}

// Relief selects the profile of the crest and the spacing of the ruins.
// Keep the same language in a throne room, a horde or a wandering encounter.
const shidenArmor = design('tempest','lamellar',jade,6);
export const styles: Partial<Record<EnemyKind, Style>> = {
  veyrak: design('tempest','scale',gold,9),
  neruma: design('tidal','ivory',jade,6),
  sarghel: design('grave','damask',brass,4),
  hrim: design('glacier','fur',silver,3),
  aurion: design('solar','gilt',gold,8),
  cerniel: design('grove','ivory',bone,5),
  thalassa: design('tidal','scale',jade,7),
  varkun: design('foundry','lamellar',brass,6),
  silene: design('grove','damask',jade,4),
  gorath: design('grave','basalt',brass,8),
  nymera: design('astral','steel',silver,5),
  velaria: design('astral','damask',bone,7),
  ormun: design('foundry','hide',gold,3),
  saurel: design('solar','lamellar',gold,9),
  mordrath: design('foundry','basalt',brass,9),
  dargoth: design('foundry','steel',brass,4),
  ossyra: design('grave','ivory',jade,6),
  kharven: design('royal','gilt',brass,5),
  naevira: design('thorn','scale',gold,7),
  vorag: design('foundry','hide',bone,5),
  noctiluma: design('astral','scale',jade,8),
  ulkra: design('hunt','fur',bone,5),
  grathul: design('foundry','basalt',gold,7),
  hielmora: design('glacier','ice',silver,8),
  azhrak: design('tempest','steel',gold,7),
  karvax: design('foundry','scale',brass,8),
  selyth: design('web','scale',jade,7),
  morveth: design('web','hide',bone,5),
  nayra: design('web','fur',silver,8),
  jefe: design('grave','ivory',bone,3,'skull'),
  kuro: design('royal','damask',gold,8,'dragon'),
  kuroCapitan: design('royal','lamellar',brass,4,'knight'),
  kuroOnmyoji: design('royal','damask',bone,5,'porcelain'),
  kuroJuggernaut: design('royal','steel',brass,7,'lion'),
  kuroSombra: design('astral','lamellar',silver,6,'jackal'),
  tenguMayor: design('grove','lamellar',jade,5,'oak'),
  raijinMayor: design('tempest','steel',gold,5,'lion'),
  guardianViento: design('grove','steel',jade,7,'oak'),
  guardianFuego: design('foundry','hide',gold,6,'dragon'),
  guardianAgua: design('tidal','scale',silver,5,'rime'),
  guardianRayo: design('tempest','lamellar',gold,8,'lion'),
  shuten: design('royal','hide',gold,6,'jackal'),
  enma: design('grave','damask',gold,7,'dragon'),
  senorBosque: design('thorn','moss',bone,8,'oak'),
  yukiOnna: design('glacier','damask',silver,5,'porcelain'),
  kagutsuchi: design('foundry','lamellar',brass,4,'dragon'),
  daimyoHueso: design('grave','lamellar',bone,6,'skull'),
  taikoDemonio: design('royal','damask',brass,3,'lion'),
  lycaon: design('hunt','fur',silver,9),
  lycaonSupremo: design('hunt','fur',silver,9),
  wezaemon: design('tempest','steel',silver,4),
  wezaemonOscuro: design('astral','lamellar',0xbb93dc,9),
  gashadokuro: design('grave','ivory',bone,9,'skull'),
  susanooTempestad: design('tempest','scale',silver,9,'knight'),
  amaterasuCeniza: design('foundry','gilt',gold,8,'dragon'),
  tsukuyomiHielo: design('glacier','steel',silver,9,'rime'),
  orochiVeneno: design('thorn','scale',jade,9,'oak'),
  bishamontenOro: design('solar','gilt',gold,7,'lion'),
  kuroganeVacio: design('astral','steel',jade,6,'knight'),
  monarcaAbismo: design('astral','scale',0xcea8fc,8,'skull'),
  senorCripta: design('grave','steel',silver,5,'skull'),
  kensei: design('royal','steel',gold,3,'knight'),
  tengu: design('grove','damask',jade,3,'oak'),
  raijin: design('tempest','gilt',brass,3,'lion'),
  xiakeMaldito: design('astral','damask',0xffffff,6),
  roninMaldito: design('hunt','lamellar',bone,4,'jackal'),
  hannya: design('thorn','damask',gold,5,'porcelain'),
  yamauba: design('grove','fur',bone,6,'oak'),
  goriki: design('grave','hide',brass,4,'lion'),
  ironMaldito: design('foundry','steel',0xff5312,4),
  iron: design('astral','steel',0x42f6ff,4),
  shidenNeon: shidenArmor,
  shidenCarmesi: { ...shidenArmor, site: 'foundry' },
};
