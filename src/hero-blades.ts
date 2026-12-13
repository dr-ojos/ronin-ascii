// Masa's personal commissions. Names are also the stable keys in each class vault.
import type { Weapon } from './weapons';
import type { BladeProfile } from './samurai';

export type Sigil = 'leaf' | 'tide' | 'kite' | 'sun' | 'equinox'
  | 'thorn' | 'wraith' | 'viper' | 'rift' | 'elegy';

export type HeroBlade = Weapon & {
  sigil: Sigil; form: 'katana' | 'dual'; cls: 'lumen' | 'jinwoo';
  accent: number; profile: BladeProfile;
};

interface Design {
  id: string; sigil: Sigil; name: string; desc: string; pair: boolean;
  price: number; lv?: number; tier: number; dmg: number; speed: number; reach: number;
  heal?: number; charge?: number; daze?: number;
  len: number; curve: number; width: number; belly: number;
  steel: number; glow: number; accent: number; extra: Weapon['fx']['extra'];
}

function commission(cls: HeroBlade['cls'], design: Design): HeroBlade {
  const { pair, curve, width, belly, extra, ...w } = design;
  const hot = cls === 'lumen' ? 0xfffbe2 : 0xe8eaff;
  return {
    ...w, cls, form: pair ? 'dual' : 'katana', jinBlade: cls === 'jinwoo',
    profile: { base: pair ? .113 : .162, length: .72, curve, width, belly, taper: width * .38 },
    fx: {
      extra, glow: w.glow, hot, cool: w.accent, sparks: [w.glow, hot, w.accent],
      halo: .92 + .1 * w.tier, trail: 1.34 + .27 * w.tier, gravity: extra === 'blood' ? 9 : -1.4
    }
  };
}

export const HERO_BLADES: HeroBlade[] = [
  commission('lumen', {
    id: 'hojas-rocio', sigil: 'leaf', name: 'Hojas de Rocío', pair: true,
    desc: 'Dos hojas de cristal con nervaduras de oro. Su ligereza permite enlazar tajos rápidos.',
    price: 1200, tier: 1, dmg: 1.14, speed: .71, reach: -.09, len: .73,
    curve: .044, width: .064, belly: .055, steel: 0x136957, glow: 0x44ffba, accent: 0xc1ff48, extra: 'feathers'
  }),
  commission('lumen', {
    id: 'marea-azul', sigil: 'tide', name: 'Marea de Zafiro', pair: false,
    desc: 'Una ola de plata envuelve un núcleo azul. Cada impacto recarga tus técnicas.',
    price: 3200, tier: 1.5, dmg: 1.38, speed: .81, reach: .06, charge: .018, len: .86,
    curve: .115, width: .077, belly: .051, steel: 0x123686, glow: 0x22ceff, accent: 0x9ddfff, extra: 'stars'
  }),
  commission('lumen', {
    id: 'alas-cierzo', sigil: 'kite', name: 'Alas del Cierzo', pair: true,
    desc: 'Plumas de tormenta en dos arcos de marfil. Los golpes fuertes y el remate del combo aturden al rival.',
    price: 6800, tier: 2.2, dmg: 1.52, speed: .74, reach: .13, daze: 1.25, len: .93,
    curve: .152, width: .061, belly: .067, steel: 0x587ab1, glow: 0x76faff, accent: 0xffaf29, extra: 'bolts'
  }),
  commission('lumen', {
    id: 'astro-ambar', sigil: 'sun', name: 'Sol de Ámbar', pair: false,
    desc: 'Un sol cautivo arde en la guarda. Sus llamas devuelven vida al acertar.',
    price: 14000, lv: 20, tier: 2.9, dmg: 2.05, speed: .87, reach: .08, heal: 2, len: .83,
    curve: .012, width: .113, belly: .035, steel: 0x8a3219, glow: 0xff9c17, accent: 0xff412e, extra: 'flames'
  }),
  commission('lumen', {
    id: 'gemelas-equinoccio', sigil: 'equinox', name: 'Día y Noche', pair: true,
    desc: 'El alba y el ocaso giran en órbitas opuestas. El tercer ataque del combo ligero inflige un 30 % más de daño.',
    price: 28500, lv: 45, tier: 3, dmg: 2.32, speed: .77, reach: .24, charge: .022, len: .99,
    curve: .093, width: .081, belly: .053, steel: 0x293965, glow: 0x50faff, accent: 0xff719b, extra: 'stars'
  }),
  commission('jinwoo', {
    id: 'espinas-ocultas', sigil: 'thorn', name: 'Espinas de Sombra', pair: true,
    desc: 'Dos espinas de obsidiana con púas violetas. Sacrifican alcance por velocidad.',
    price: 1200, tier: 1, dmg: 1.19, speed: .72, reach: -.17, len: .69,
    curve: .095, width: .063, belly: .045, steel: 0x271946, glow: 0xa466ff, accent: 0xe331ff, extra: 'stars'
  }),
  commission('jinwoo', {
    id: 'lamento-azul', sigil: 'wraith', name: 'Lamento del Espectro', pair: false,
    desc: 'Una llama azul serpentea entre dos filos de humo. Absorbe vida con cada impacto.',
    price: 3200, tier: 1.5, dmg: 1.42, speed: .82, reach: -.04, heal: 1, len: .8,
    curve: -.075, width: .093, belly: .033, steel: 0x112242, glow: 0x348aff, accent: 0x38ffed, extra: 'flames'
  }),
  commission('jinwoo', {
    id: 'sierpes-rubi', sigil: 'viper', name: 'Sierpes de Rubí', pair: true,
    desc: 'Colmillos curvos de escamas negras. Roban vida y tiñen el aire de rojo.',
    price: 6800, tier: 2.2, dmg: 1.61, speed: .76, reach: .04, heal: 1, len: .82,
    curve: .183, width: .073, belly: .071, steel: 0x3c0d24, glow: 0xff1e49, accent: 0xff8426, extra: 'blood'
  }),
  commission('jinwoo', {
    id: 'grieta-astral', sigil: 'rift', name: 'Grieta Astral', pair: false,
    desc: 'Fragmentos de metal suspendidos sobre un rayo violeta. Los impactos recargan tus técnicas.',
    price: 14000, lv: 20, tier: 2.9, dmg: 2.12, speed: .88, reach: .18, charge: .035, len: .94,
    curve: .014, width: .102, belly: .028, steel: 0x201439, glow: 0x8745ff, accent: 0x4beaff, extra: 'bolts'
  }),
  commission('jinwoo', {
    id: 'coronas-luto', sigil: 'elegy', name: 'Coronas de Luto', pair: true,
    desc: 'Dos coronas rotas custodian fuegos gemelos. Infligen un 25 % más de daño contra enemigos con menos de la mitad de vida.',
    price: 28500, lv: 45, tier: 3, dmg: 2.38, speed: .79, reach: .16, heal: 2, len: .93,
    curve: .127, width: .09, belly: .069, steel: 0x221936, glow: 0x945aff, accent: 0x20cdff, extra: 'stars'
  })
];

export function sigilBonus(mark: Sigil, finisher: boolean, hp: number, maxHp: number) {
  if (mark === 'equinox' && finisher) return 1.3;
  if (mark === 'elegy' && hp * 2 < maxHp) return 1.25;
  return 1;
}
