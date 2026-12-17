// The class picker on the title (and death) screen: one card per class. Picking one re-arms and re-dresses the
// avatar at once, so the figure behind the title shows who you are about to play; the run itself starts
// with the usual reset (input.ts).
import { CLASSES, CLASS_IDS, cls, storeClass, type ClassId } from './classes';
import { loadLook } from './look';
import { resetWeapons } from './weapons';
import { resetArmor } from './armor';
import { dressUp } from './outfit';
import { resetSpecial } from './special';
import { resetCompanions } from './companions';
import { TECHNIQUES, SLOT_KEY } from './techniques';
import { player, state } from './state';
import { baseHp, ensureMinMaxHp, level, loadProgress, xpFrac } from './progression';
import { readVault, saveVault } from './vault';
import { restoreElement } from './melee-elements';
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

const RONIN_RESTORE_KEY = 'ronin-ascii.restore.ronin-420-jade17';
/** one-time restore of the ronin's 420 max HP and 17 jade seals lost before jade was persisted in the vault */
function restoreRoninOnce() {
  if (state.cls !== 'ronin') return;
  try {
    if (localStorage.getItem(RONIN_RESTORE_KEY) === '1') return;
    ensureMinMaxHp(420);
    if (state.jade < 17) { state.jade = 17; saveVault(); }
    localStorage.setItem(RONIN_RESTORE_KEY, '1');
  } catch { /* no storage */ }
}

/** arm and dress the avatar as the stored class (on load, and after a pick) */
function outfitClass() {
  restoreElement(readVault().meleeElement);
  loadProgress();
  loadLook();
  resetWeapons();
  resetSpecial();
  resetCompanions();
  player.maxHp = player.hp = baseHp();
  resetArmor();
  restoreRoninOnce();
  dressUp();
  render();
}

export function chooseClass(id: ClassId) {
  if (state.playing && !state.dead) return;     // only between runs
  if (id === state.cls) return;
  storeClass(id);
  outfitClass();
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
outfitClass();
// the death screen shows again: the level may have grown during the run
addEventListener('ronin:overlay', render);
