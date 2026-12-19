// Independent of the ranged orb, weapon upgrades and the warrior's techniques.
export const elements = [
  { id: 'fuego', label: 'Fuego', glyph: 'F', ink: '#ff9966', glow: 0xff4212, edge: 0xffcf61 },
  { id: 'hielo', label: 'Hielo', glyph: 'H', ink: '#aff5ff', glow: 0x64dfff, edge: 0xefffff },
  { id: 'rayo', label: 'Rayo', glyph: 'R', ink: '#ceb1ff', glow: 0x914fff, edge: 0xe4cfff },
  { id: 'agua', label: 'Agua', glyph: 'A', ink: '#6baaff', glow: 0x105fff, edge: 0x3dfbff },
  { id: 'viento', label: 'Viento', glyph: 'V', ink: '#98f7b2', glow: 0x39ec80, edge: 0xd6ffb0 }
] as const;
export type MeleeElement = typeof elements[number];
/** The same elemental shaders can take a boss's own colours without changing the player's selection. */
export type ElementInk = { id: MeleeElement['id']; glow: number; edge: number; smoke?: number };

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
/** Picked on the title screen, not saved until the run starts. */
let pending = false;

/** `keepPending` re-reads the save without undoing a pick the player has just made on the title. */
export function restoreElement(id: MeleeElement['id'] | undefined, keepPending = false) {
  const saved = elementById(id);
  equippedElementId = saved?.id;
  if (keepPending && pending) return;
  pending = false;
  selectedElement = cutElement = saved ?? legacyChoice();
}

export function previewStartingElement(element: MeleeElement) {
  selectedElement = element;
  pending = true;
}

export function commitStartingElement() {
  equippedElementId = selectedElement.id;
  pending = false;
  cutElement = selectedElement;
}

/** Free, as often as the player likes, from the inventory. */
export function changeElement(element: MeleeElement, player: { menu: string | null }) {
  if (player.menu !== 'inventory' || !equippedElementId || element.id === equippedElementId) return false;
  selectedElement = element;
  equippedElementId = element.id;
  return true;
}

// A change during a combo applies to the next move.
export function beginElementalCut(inherent?: MeleeElement['id']) {
  cutElement = inherent ? elementById(inherent)! : selectedElement;
}
