// Stable vault identifiers. The black cloak is part of the starting outfit.
export const CAPES = [
  { id: 'negra', name: 'Negra', price: 0, top: '#1b202b', hem: '#05060d', thread: '#54c9df' },
  { id: 'sangre', name: 'Rojo sangre', price: 900, top: '#900f19', hem: '#310610', thread: '#e69167' },
  { id: 'marron', name: 'Marrón', price: 900, top: '#613923', hem: '#231410', thread: '#d5a673' },
  { id: 'oro', name: 'Dorado oscuro', price: 1800, top: '#886020', hem: '#352108', thread: '#ffda82' },
  { id: 'vino', name: 'Vino', price: 1200, top: '#601435', hem: '#240b1b', thread: '#e398b2' },
  { id: 'blanca', name: 'Blanca', price: 2400, top: '#fffefa', hem: '#bcc4d1', thread: '#304565' }
];
export const capeById = (id?: string) => CAPES.find(c => c.id === id) ?? CAPES[0];

export const BATTALION = { size: 10, minLevel: 30, price: 30_000 } as const;
export const SOLDIER_PRICES = [1500, 2400, 3500, 4800, 6500, 8500];
export const MAX_SOLDIERS = SOLDIER_PRICES.length;
export const soldierCount = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
  ? Math.min(MAX_SOLDIERS, Math.max(0, Math.floor(n))) : 0;

export const AURA_COLORS = {
  fuego: [0xff4308, 0xffb91e],
  rayo: [0x774cff, 0xc6edff],
  verde: [0x00ee62, 0xbbff35],
  azul: [0x125aff, 0x30ecff]
};
