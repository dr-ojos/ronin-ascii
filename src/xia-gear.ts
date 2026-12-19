import type { Armor } from './armor';

// The cut controls the number of hanging sections, the length and the silk lacing.
export const cuts = {
  'xia-junco': { panels: 8, rows: 4, drop: .31, crest: 3 },
  'xia-arce': { panels: 6, rows: 5, drop: .39, crest: 5 },
  'xia-nieve': { panels: 10, rows: 5, drop: .36, crest: 6 },
  'xia-eclipse': { panels: 8, rows: 7, drop: .46, crest: 8 }
};
export const xiaSuits: Armor[] = [
  { id: 'xia-indigo', name: 'Kimono de medianoche', classes: ['xia'], price: 650, tier: 1,
    desc: 'Añil oscuro y faja de ciruela. El corte suelto facilita la esquiva.',
    hp: 12, guard: .04, dash: .87, robe: { linen: 0x302564, mantle: 0x222039, sash: 0x73253f } },
  { id: 'xia-lino', name: 'Kimono de lino crudo', classes: ['xia'], price: 2050, tier: 1.3,
    desc: 'Lino claro y faja de tinta. Recuperas vida mientras recorres el camino.',
    hp: 22, guard: .08, regen: .28, robe: { linen: 0xc6bca2, mantle: 0x726a5c, sash: 0x172337 } },
  { id: 'xia-brasa', name: 'Kimono de hojas rojas', classes: ['xia'], price: 4900, tier: 2,
    desc: 'Seda granate y faja negra. Corres más rápido y recuperas antes la esquiva.',
    hp: 45, guard: .16, run: 1.12, dash: .79, robe: { linen: 0x7b171f, mantle: 0x994023, sash: 0x141019 } },
  { id: 'xia-junco', name: 'Junco del río', classes: ['xia'], price: 850, tier: 1,
    desc: 'Laca verde y faldón corto de ocho paneles. Ganas velocidad para rodear al enemigo.',
    hp: 16, guard: .07, run: 1.08, look: { lame: 0x123e34, lace: 0x69cca4, metal: 0xc3a96b, sode: .55 } },
  { id: 'xia-arce', name: 'Arce carmesí', classes: ['xia'], price: 3200, tier: 1.65,
    desc: 'Seis faldones anchos y una sola hombrera. La esquiva se recupera antes.',
    hp: 36, guard: .14, dash: .74, look: { lame: 0x83181a, lace: 0xff8b3a, metal: 0xf7c46a, sode: 1.4, shins: true } },
  { id: 'xia-nieve', name: 'Nieve de Iga', classes: ['xia'], price: 7400, tier: 2.5,
    desc: 'Placas de marfil con trenzas de añil. Regeneras vida sin perder agilidad.',
    hp: 62, guard: .23, dash: .84, regen: .62, look: { lame: 0xebe4dc, lace: 0x3155b6, metal: 0xa2ddfa, sode: 1.12, shins: true, aura: 'foxfire' } },
  { id: 'xia-eclipse', name: 'Eclipse del shōgun', classes: ['xia'], price: 15800, tier: 3,
    desc: 'Acero negro, brocado dorado y siete hileras de placas. Resistes los golpes y recuperas vida en combate.',
    hp: 112, guard: .39, regen: .84, run: .97, look: { lame: 0x151123, lace: 0xa157ea, metal: 0xffcd5c, sode: 2.1, shins: true, aura: 'gold', glow: .2 } }
];
