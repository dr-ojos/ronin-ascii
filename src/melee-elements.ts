// Independent of the ranged orb, weapon upgrades and the warrior's techniques.
export const elements = [
  { id: 'fuego', label: 'Fuego', glyph: '火', ink: '#ff9966', glow: 0xff4212, edge: 0xffcf61 },
  { id: 'hielo', label: 'Hielo', glyph: '氷', ink: '#aff5ff', glow: 0x64dfff, edge: 0xefffff },
  { id: 'rayo', label: 'Rayo', glyph: '雷', ink: '#ceb1ff', glow: 0x914fff, edge: 0xe4cfff },
  { id: 'agua', label: 'Agua', glyph: '水', ink: '#6baaff', glow: 0x105fff, edge: 0x3dfbff },
  { id: 'viento', label: 'Viento', glyph: '風', ink: '#98f7b2', glow: 0x39ec80, edge: 0xd6ffb0 }
] as const;
export type MeleeElement = typeof elements[number];
/** The same elemental shaders can take a boss's own colours without changing the player's selection. */
export type ElementInk = { id: MeleeElement['id']; glow: number; edge: number };
const storageKey = 'ronin-melee-element';

function load() {
  try {
    const id = localStorage.getItem(storageKey);
    return elements.find(e => e.id === id) ?? elements[0];
  } catch { return elements[0]; }
}

export let selectedElement = load();
export function selectElement(element: MeleeElement) {
  selectedElement = element;
  try { localStorage.setItem(storageKey, element.id); } catch { /* session only */ }
}

// A change during the wind-up or between two hits applies to the next move.
export let cutElement = selectedElement;
export function beginElementalCut() { cutElement = selectedElement; }
