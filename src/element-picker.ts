import { elements, selectedElement, previewStartingElement, equippedElementId, ELEMENT_PRICE } from './melee-elements';

const picker = document.getElementById('element-pick')!;
const hint = document.getElementById('element-hint')!;
// Engraved elemental emblems, in the same order as the inventory.
const emblems = {
  fuego: 'M13 2c1 7-7 7-4 13-2-1-3-3-3-5C1 18 8 22 12 22s11-5 6-13l-1 4c-2-3 1-6-4-11Z M12 21q-4-2 1-7 4 6-1 7Z',
  hielo: 'M12 1v22M3 6l18 12M3 18 21 6M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1',
  rayo: 'M15 1 4 14h7L9 23l11-14h-7Z',
  agua: 'M12 2C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-13ZM8 15q0 3 3 4',
  viento: 'M3 9h10a3 3 0 1 0-3-3M1 12h18a3 3 0 1 0-2-5M5 15h9a3 3 0 1 1-3 3',
};
const buttons = elements.map(element => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.setProperty('--ink', element.ink);
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${emblems[element.id]}"/></svg>${element.label}`;
  b.onclick = () => {
    previewStartingElement(element);
    refreshElementPicker();
  };
  picker.append(b);
  return b;
});

export function refreshElementPicker() {
  buttons.forEach((button, i) => {
    button.disabled = !!equippedElementId;
    button.setAttribute('aria-pressed', String(elements[i] === selectedElement));
  });
  hint.textContent = equippedElementId
    ? `${selectedElement.label} equipado · Cambia en Inventario → Elementos por ${ELEMENT_PRICE}.`
    : `Primera elección gratis. Cambiar después cuesta ${ELEMENT_PRICE} en el inventario.`;
}
