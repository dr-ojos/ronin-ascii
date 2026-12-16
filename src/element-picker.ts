import { elements, selectedElement, previewStartingElement, equippedElementId, ELEMENT_PRICE } from './melee-elements';

const picker = document.getElementById('element-pick')!;
const hint = document.getElementById('element-hint')!;
const buttons = elements.map(element => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.setProperty('--ink', element.ink);
  b.innerHTML = `<span aria-hidden="true">${element.glyph}</span>${element.label}`;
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
