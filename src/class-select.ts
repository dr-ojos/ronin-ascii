// The class picker on the title (and death) screen: one card per class. Picking one re-arms and re-dresses the
// avatar at once, so the figure behind the title shows who you are about to play; the run itself starts
// with the usual reset (input.ts).
import { CLASSES, CLASS_IDS, cls, loadClass, storeClass, type ClassId } from './classes';
import { loadLook } from './look';
import { startingTechniques, TECHNIQUES, SLOT_KEY } from './techniques';
import { state } from './state';
import { level, loadProgress, xpFrac } from './progression';
import { readVault } from './vault';
import { restoreElement, equippedElementId } from './melee-elements';
import { refreshElementPicker } from './element-picker';

const pick = document.getElementById('class-pick')!;
const desc = document.getElementById('class-desc')!;
const customBtn = document.getElementById('custom-btn')!;

/** the level each class has reached (progression.ts keeps one profile per class) */
function classLevel(id: ClassId) {
  if (id === state.cls) return level();
  try { return Math.max(1, Math.floor(Number(JSON.parse(localStorage.getItem(`ronin-ascii.progress.${id}`) || 'null')?.level) || 1)); } catch { return 1; }
}

function render() {
  refreshElementPicker();
  pick.innerHTML = CLASS_IDS.map(id => {
    const c = CLASSES[id], on = id === state.cls;
    return `<button type="button" class="cls${on ? ' on' : ''}" data-cls="${id}" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}">` +
      `<span class="portrait" aria-hidden="true"></span><span class="nm">${c.name}</span><span class="lv">Nv. ${classLevel(id)}</span></button>`;
  }).join('');
  desc.innerHTML = `<div>${cls().desc}</div><div class="loadout"><span>EXP ${Math.floor(xpFrac() * 100)} %</span>` +
    `<b><kbd>${SLOT_KEY[1]}</kbd> ${TECHNIQUES[state.technique].name}</b>` +
    `<b><kbd>${SLOT_KEY[2]}</kbd> ${TECHNIQUES[state.technique2].name}</b></div>`;
  customBtn.textContent = cls().fixedArmor ? `Renombrar a ${cls().name}` : `Personalizar a ${cls().name}`;
  dispatchEvent(new Event('ronin:class'));   // title.ts names the warrior beside the figure
}

// The initial selection is interactive before the 3D scene exists. Attach it
// once, without replacing the focused card or resetting a pending element.
let outfit: (() => void) | undefined;
export function connectAvatar(prepare: () => void) {
  outfit = prepare;
  outfit();
}

function previewClass(keepPendingElement = false) {
  const vault = readVault();
  if (!keepPendingElement || vault.meleeElement || equippedElementId) restoreElement(vault.meleeElement);
  if (outfit) outfit();
  else {
    const { technique, technique2 } = startingTechniques(cls(), vault);
    state.technique = technique;
    state.technique2 = technique2;
  }
  render();
}

let picked = false;
export const hasLocalSelection = () => picked || document.getElementById('overlay')?.dataset.step === 'pick';

/** Re-read the merged profile without navigating away or losing keyboard focus. */
export function refreshSavedClasses() {
  const before = state.cls, focused = pick.contains(document.activeElement);
  loadClass();
  loadProgress();
  loadLook();
  previewClass(before === state.cls);
  if (focused) pick.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
}

export function chooseClass(id: ClassId) {
  if (state.playing && !state.dead) return;     // only between runs
  picked = true;
  if (id === state.cls) return;
  storeClass(id);
  loadProgress();
  loadLook();
  previewClass();
}

pick.addEventListener('keydown', e => {
  const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1
    : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
  if (!dir) return;
  e.preventDefault();
  const i = CLASS_IDS.indexOf(state.cls);
  chooseClass(CLASS_IDS[(i + dir + CLASS_IDS.length) % CLASS_IDS.length]);
  pick.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
});
pick.addEventListener('click', e => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-cls]')?.dataset.cls;
  if (!id || !(id in CLASSES)) return;
  chooseClass(id as ClassId);
  pick.querySelector<HTMLElement>('.on')?.focus();   // the cards are drawn again: keep the keyboard on the chosen one
});
previewClass();
// the death screen shows again: the level may have grown during the run
addEventListener('ronin:overlay', render);
