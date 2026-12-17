import type { MeleeElement } from './melee-elements';
import type { EnemyKind } from './types';

// Small, bright pixels wash out to white if every spark starts at the edge colour.
// Use a saturated base for the body and keep pale highlights on the ray tips.
export const deathElements = {
  fuego:  { base: 0xff0800, mid: 0xff2403, bright: 0xff8104, tip: 0xffca53, light: 0xff580d, fall: 7.5, driftGravity: -1.4, flutter: 1.1 },
  hielo:  { base: 0x079cff, mid: 0x29dfff, bright: 0x85faff, tip: 0xf0ffff, light: 0x60e5ff, fall: 12, driftGravity: 3, flutter: .2 },
  rayo:   { base: 0x5c0aff, mid: 0x8a23ff, bright: 0xb377ff, tip: 0xe8deff, light: 0x913cff, fall: 5, driftGravity: 0, flutter: .35 },
  agua:   { base: 0x0015ff, mid: 0x064aff, bright: 0x009dff, tip: 0x2af6ff, light: 0x086aff, fall: 14, driftGravity: 6, flutter: .7 },
  viento: { base: 0x00b646, mid: 0x04ec70, bright: 0x67ff99, tip: 0xd6ffb0, light: 0x28e878, fall: 3, driftGravity: -4, flutter: 2.4 },
} satisfies Record<MeleeElement['id'], object>;

export type DeathElement = keyof typeof deathElements;

// Ordinary foes don't have bossInk. Match their signature attack when present.
const affinities: Partial<Record<EnemyKind, DeathElement>> = {
  piromante: 'fuego', brasero: 'fuego', desollado: 'fuego', arieteBasalto: 'fuego',
  verdugoInfernal: 'fuego', golemBrasa: 'fuego', canPira: 'fuego',
  raiju: 'rayo', golemAnima: 'hielo', escorpion: 'hielo', polillaSepulcral: 'hielo',
  acolitoVelo: 'viento', chamanGoblin: 'viento',
};

export function deathElement(kind: EnemyKind, power: DeathElement | undefined, equipped: DeathElement) {
  return power ?? affinities[kind] ?? equipped;
}
