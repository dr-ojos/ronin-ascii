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
export const ELEMENT_COST = 50_000;
export const ELEMENT_PRICE = ELEMENT_COST.toLocaleString('es-CL') + ' mon';

export function elementById(id: unknown) {
  return elements.find(e => e.id === id);
}

// Older saves held one preference for the whole browser. Use it only as a
// suggestion for a warrior who has not committed an element yet.
function legacyChoice() {
  try { return elementById(localStorage.getItem('ronin-melee-element')) ?? elements[0]; }
  catch { return elements[0]; }
}

export let selectedElement = legacyChoice();
export let equippedElementId: MeleeElement['id'] | undefined;
export let cutElement = selectedElement;

export function restoreElement(id: MeleeElement['id'] | undefined) {
  const saved = elementById(id);
  equippedElementId = saved?.id;
  selectedElement = cutElement = saved ?? legacyChoice();
}

export function previewStartingElement(element: MeleeElement) {
  if (!equippedElementId) selectedElement = element;
}

export function commitStartingElement() {
  equippedElementId ??= selectedElement.id;
  cutElement = selectedElement;
}

export function buyElement(element: MeleeElement, player: { mon: number; menu: string | null }) {
  if (player.menu !== 'inventory' || !equippedElementId || element.id === equippedElementId) return false;
  if (!Number.isFinite(player.mon) || player.mon < ELEMENT_COST) return false;
  player.mon -= ELEMENT_COST;
  selectedElement = element;
  equippedElementId = element.id;
  return true;
}

// A change during a combo applies to the next move.
export function beginElementalCut() { cutElement = selectedElement; }
