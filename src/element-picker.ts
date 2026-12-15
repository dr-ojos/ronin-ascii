import { elements, selectedElement, selectElement, type MeleeElement } from './melee-elements';
import { state } from './state';

const picker = document.getElementById('element-pick')!;
export const elementButton = document.querySelector<HTMLButtonElement>('#element-btn')!;
const buttons = elements.map(element => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.setProperty('--ink', element.ink);
  b.innerHTML = `<span aria-hidden="true">${element.glyph}</span>${element.label}`;
  b.onclick = () => choose(element);
  picker.append(b);
  return b;
});

function refresh() {
  const { label, glyph, ink } = selectedElement;
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(elements[i] === selectedElement)));
  elementButton.style.setProperty('--ink', ink);
  elementButton.innerHTML = `<kbd aria-hidden="true">Y</kbd> <span aria-hidden="true">${glyph}</span> ${label}`;
  elementButton.setAttribute('aria-label', `Ataques cuerpo a cuerpo · ${label}. Cambiar elemento`);
}
function choose(element: MeleeElement) {
  selectElement(element);
  refresh();
}
export function cycleMeleeElement() {
  if (!state.playing || state.dead || state.menu || state.photo || state.bigMap || state.showcase) return;
  choose(elements[(elements.indexOf(selectedElement) + 1) % elements.length]);
}
export function updateElementButton() {
  const hidden = !state.playing || state.dead || state.photo || state.bigMap || state.showcase;
  if (elementButton.hidden !== hidden) elementButton.hidden = hidden;
}
elementButton.onclick = () => { cycleMeleeElement(); elementButton.blur(); };
refresh();
