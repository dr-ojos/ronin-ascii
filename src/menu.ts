// The keyboard and pointer menus drawn in HTML on top of the game.
// While one is open the fight is paused (game.ts) and input.ts sends the keys here first.
import { state, keys, type MenuId } from './state';

export interface MenuRow {
  label: string;
  /** a section title: drawn apart and skipped by the cursor */
  head?: boolean;
  /** right-hand value; with left/right it is drawn as ‹ value › */
  value?: string;
  /** a second, dimmer line under the row */
  note?: string;
  /** inventory thumbnail; the row's label already names the item */
  image?: string;
  /** css class for the value: y (gold), r (red), d (dim), b (blue) */
  cls?: string;
  sparkColors?: readonly number[];
  /** a text field instead of a value (the ronin's name) */
  input?: { value: string; max: number; secret?: boolean; set(v: string): void };
  act?(): void;
  preview?(): void;
  left?(): void;
  right?(): void;
  // ---- catalogue list and detail (shop and inventory)
  cost?: number;
  /** jade seals asked on top of the mon (Masa's supreme commissions) */
  jade?: number;
  /** forge parts asked on top of the mon (awakening a blade past +10, forge-parts.ts) */
  parts?: string;
  choices?: { label: string; values: string[]; selected: number; choose(i: number): void }[];
  balance?: string;
  disabled?: boolean;
  /** heads: the tab's emblem · items: the glyph drawn when there is no picture */
  kanji?: string;
  /** a short second line under the label in the inventory list (heads: an info line over the list) */
  sub?: string;
  /** the detail panel's description */
  desc?: string;
  /** bars in the detail panel */
  stats?: StatBar[];
  /** small tags in the detail panel (traits) */
  chips?: string[];
  /** a ribbon over the picture: "RELIQUIA DE JEFE" */
  tag?: string;
  equipped?: boolean;
  fresh?: boolean;
  /** the detail panel's main button (defaults to the value) */
  cta?: string;
  /** Expensive inventory actions require a second activation on the same item. */
  confirmCta?: string;
  /** optional secondary action in the detail panel (e.g. upgrading a technique rank) */
  altAct?(): void;
  altCta?: string;
  altDisabled?: boolean;
  /** optional accent hex color (e.g. weapon glow or companion aura) for the detail artwork */
  accent?: string;
}
export interface StatBar {
  label: string;
  /** 0..1 */
  value: number;
  text: string;
  /** compared with what is equipped: >0 better, <0 worse */
  delta?: number;
  deltaText?: string;
}
export interface MenuDef {
  id: MenuId;
  title: string;
  /** line under the title (the purse, for the shop) */
  sub?(): string;
  rows(): MenuRow[];
  foot: string;
  /** optional action that stays visible while scrolling */
  pinnedAction?: { label: string; key?: string; act(): void };
  /** key hints drawn as [key, what it does] (inventory) */
  hints?: [string, string][];
  /** draws the whole menu itself (the level screen). Selectable rows are `.mr[data-i]`; a `[data-act]` inside
   *  one acts, a click elsewhere on it only selects it; `.mrows` is the part that scrolls */
  view?(rows: MenuRow[], sel: number, status: string): string;
  onClose?(): void;
}

const el = document.getElementById('menu')!;
let cur: MenuDef | null = null, sel = 0, status = '', statusT = 0;
let confirmRow: number | undefined;

const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const catalogue = (id: MenuId) => id === 'shop' || id === 'inventory';
const scrolls = (id: MenuId) => catalogue(id) || id === 'level';
/** a custom view only moves the highlight on hover, without drawing the menu again */
function markSel() { el.querySelectorAll<HTMLElement>('.mr[data-i]').forEach(n => n.classList.toggle('on', Number(n.dataset.i) === sel)); }

export function openMenu(def: MenuDef, at = 0) {
  confirmRow = undefined;
  cur = def; sel = at; status = ''; statusT = 0; state.menu = def.id;
  el.dataset.menu = def.id;
  document.body.dataset.menu = def.id;
  for (const k in keys) keys[k] = false;   // nobody keeps walking while the menu is open
  el.style.display = scrolls(def.id) ? 'flex' : 'block';
  if (catalogue(def.id) || def.view) {
    tabPick = [];
    delete el.dataset.tab;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', `${def.id}-title`);
  } else {
    clearDialog();
  }
  render(true);
}
function clearDialog() {
  delete el.dataset.tab;
  el.removeAttribute('role');
  el.removeAttribute('aria-modal');
  el.removeAttribute('aria-labelledby');
}
export function closeMenu() {
  if (!cur) return;
  const d = cur; cur = null; state.menu = null; el.style.display = 'none';
  delete document.body.dataset.menu;
  clearDialog();
  (document.activeElement as HTMLElement | null)?.blur?.();
  d.onClose?.();
}
/** a short line at the bottom of the menu ("te faltan 300 mon") */
export function menuStatus(t: string) { status = t; statusT = 2.5; render(); }
export function updateMenu(dt: number) {
  if (statusT <= 0 || (statusT -= dt) > 0) return;
  status = '';
  // Dismissing a message must not scroll the catalogue or reapply the preview.
  if (cur?.id === 'shop') el.querySelector('.shop-status')!.textContent = '';
  else render();
}

export function render(revealSelection = false) {
  if (!cur) return;
  if (catalogue(cur.id)) return renderCatalogue(cur, revealSelection);
  const scroll = el.querySelector<HTMLElement>('.mrows')?.scrollTop ?? 0;
  const rows = cur.rows();
  sel = Math.max(0, Math.min(rows.length - 1, sel));
  rows[sel]?.preview?.();
  if (cur.view) {
    el.innerHTML = cur.view(rows, sel, status);
    const list = el.querySelector<HTMLElement>('.mrows');
    if (list) list.scrollTop = scroll;
    if (revealSelection) el.querySelector('.mr.on')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  el.innerHTML =
    `<div class="mt">${esc(cur.title)}</div>` +
    (cur.sub ? `<div class="ms">${cur.sub()}</div>` : '') +
    '<div class="mrows">' + rows.map((r, i) => {
      if (r.head) return `<div class="mh">${esc(r.label)}</div>`;
      const val = r.input
        ? `<input class="mi" maxlength="${r.input.max}" value="${esc(r.input.value)}" spellcheck="false"${r.input.secret ? ' type="password" autocomplete="current-password"' : ''} aria-label="${esc(r.label)}">`
        : r.value !== undefined
          ? (r.left ? `<span class="ma" data-d="-1">‹</span> ` : '') + `<span class="${r.cls || ''}">${esc(r.value)}</span>` + (r.right ? ` <span class="ma" data-d="1">›</span>` : '')
          : '';
      const value = `<span class="mv">${val}</span>`;
      return `<div class="mr${i === sel ? ' on' : ''}" data-i="${i}">${value}<span class="ml">${i === sel ? '›' : ' '} ${esc(r.label)}${sparksOf(r)}</span>` +
        (r.note ? `<div class="mn">${esc(r.note)}</div>` : '') + `</div>`;
    }).join('') + '</div>' +
    (cur.pinnedAction
      ? `<div class="mpinned"><button class="mpin-btn" type="button"><span>${esc(cur.pinnedAction.label)}</span>${cur.pinnedAction.key ? `<kbd>${esc(cur.pinnedAction.key)}</kbd>` : ''}</button></div>`
      : '') +
    `<div class="mst">${esc(status)}</div><div class="mf">${esc(cur.foot)}</div>`;
  if (scrolls(cur.id)) {
    const list = el.querySelector<HTMLElement>('.mrows')!;
    list.scrollTop = scroll;
    if (revealSelection) list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  // a text field (the ronin's name, the account's email) keeps focus while you type
  for (const input of el.querySelectorAll<HTMLInputElement>('.mi')) {
    const i = Number(input.closest<HTMLElement>('[data-i]')?.dataset.i), row = rows[i];
    if (!row?.input) continue;
    input.addEventListener('input', () => row.input!.set(input.value));
    input.addEventListener('focus', () => { sel = i; el.querySelectorAll<HTMLElement>('.mr').forEach(n => n.classList.toggle('on', Number(n.dataset.i) === sel)); });
    if (sel === i) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
}

const sparksOf = (r: MenuRow) => r.sparkColors
  ? `<span class="msparks" aria-hidden="true">${r.sparkColors.map(color => `<i style="color:#${color.toString(16).padStart(6, '0')}"></i>`).join('')}</span>`
  : '';

// ------------------------------------------------------------------ inventory: tabs · list · detail panel
// The rows' section heads become tabs; the list shows the current tab's items and the panel beside it the
// selected one in full (picture, bars compared with what you wear, traits and the main action).
interface Section { label: string; kanji: string; sub?: string; start: number; items: number[] }
/** the row each tab had selected last, so coming back to a tab lands where you left it */
let tabPick: number[] = [];

function sections(rows: MenuRow[]): Section[] {
  const out: Section[] = [];
  rows.forEach((r, i) => {
    if (r.head) out.push({ label: r.label, kanji: r.kanji ?? '', sub: r.sub, start: i, items: [] });
    else {
      if (!out.length) out.push({ label: '', kanji: '', start: -1, items: [] });
      out[out.length - 1].items.push(i);
    }
  });
  return out;
}
function tabOf(secs: Section[], i: number) {
  let t = 0;
  secs.forEach((s, k) => { if (s.start <= i) t = k; });
  return t;
}
const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10}%`;

function picture(r: MenuRow, big: boolean) {
  const size = big ? 144 : 64;
  return r.image
    ? `<img src="${esc(r.image)}" alt="" width="${size}" height="${size}" ${big ? '' : 'loading="lazy" '}decoding="async">`
    : `<span class="inv-glyph" aria-hidden="true"${r.accent ? ` style="color:${esc(r.accent)}"` : ''}>${esc(r.kanji ?? r.label.replace(/^✦\s*/, '').charAt(0))}</span>`;
}

function statHtml(s: StatBar) {
  const delta = s.delta && s.deltaText
    ? `<em class="${s.delta > 0 ? 'up' : 'down'}">${s.delta > 0 ? '▲' : '▼'} ${esc(s.deltaText)}</em>` : '';
  return `<div class="inv-stat"><span class="k">${esc(s.label)}</span>` +
    `<span class="bar" aria-hidden="true"><i style="width:${pct(s.value)}"></i></span>` +
    `<span class="v">${esc(s.text)}${delta}</span></div>`;
}

function detailHtml(r: MenuRow | undefined, sec: Section) {
  if (!r || r.head) {
    return `<aside class="inv-detail inv-empty-detail" aria-label="Detalle"><span class="inv-glyph big" aria-hidden="true">${esc(sec.kanji || sec.label.charAt(0))}</span>` +
      `<p>Aún no tienes nada en <b>${esc(sec.label.toLowerCase())}</b>.</p><p class="inv-note">Explora, vence a los guardianes o visita a Masa.</p></aside>`;
  }
  const name = r.label.replace(/^✦\s*/, '');
  const label = (confirmRow === sel && r.confirmCta) || r.cta || r.value || (r.equipped ? 'Equipado' : 'Usar');
  const cta = r.act
    ? `<button class="inv-cta${r.equipped || r.disabled ? ' done' : ''}" type="button" data-f="cta"${r.disabled ? ' disabled' : r.equipped ? ' aria-disabled="true"' : ''}>` +
      `<span>${esc(label)}</span>${r.equipped || r.disabled ? '' : '<kbd>E</kbd>'}</button>`
    : '';
  const altCta = r.altAct
    ? `<button class="inv-cta-alt${r.altDisabled ? ' dim' : ''}" type="button" data-f="alt"${r.altDisabled ? ' aria-disabled="true"' : ''}>` +
      `<span>${esc(r.altCta ?? 'Mejorar')}</span>${r.altDisabled ? '' : '<kbd>R</kbd>'}</button>`
    : '';
  const actions = cta || altCta ? `<div class="inv-actions">${cta}${altCta}</div>` : '';
  const accentStyle = r.accent ? ` style="--item-accent:${esc(r.accent)}"` : '';
  return `<aside class="inv-detail" aria-label="Detalle de ${esc(name)}"${accentStyle}>` +
    `<div class="inv-hero${r.equipped ? ' eq' : ''}${r.tag ? ' relic' : ''}">${picture(r, true)}${r.tag ? `<span class="inv-tag">${esc(r.tag)}</span>` : ''}` +
      `${r.equipped ? '<span class="inv-eqmark">EQUIPADO</span>' : ''}</div>` +
    `<h3 class="inv-name">${esc(name)}${r.fresh ? '<span class="inv-new">Nueva</span>' : ''}${sparksOf(r)}</h3>` +
    (r.sub ? `<p class="inv-dsub">${esc(r.sub)}</p>` : '') +
    (r.desc ? `<p class="inv-desc">${esc(r.desc)}</p>` : '') +
    (r.stats?.length ? `<div class="inv-stats">${r.stats.map(statHtml).join('')}</div>` : '') +
    (r.chips?.length ? `<ul class="inv-chips">${r.chips.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '') +
    (r.note ? `<p class="inv-note">${esc(r.note)}</p>` : '') +
    `<div class="inv-spacer"></div>${actions}</aside>`;
}

function shopDetail(r: MenuRow, sec: Section) {
  const balance = r.balance ? `<span>Saldo restante <b>${esc(r.balance)}</b></span>` : '';
  const price = r.cost !== undefined
    ? `<div class="shop-price"><span>Precio <b>${esc(r.cost.toLocaleString('es-CL'))} mon</b>${r.jade ? ` + <b>${r.jade} ${r.jade === 1 ? 'sello' : 'sellos'} de jade</b>` : ''}${r.parts ? ` + <b>${esc(r.parts)}</b>` : ''}</span>${balance}</div>` : '';
  const options = r.choices?.map((group,g) =>
    `<div class="dawn-choices" role="group" aria-label="${esc(group.label)}"><span>${esc(group.label)}</span>` +
    group.values.map((v,i) => `<button type="button" data-choice="${g}" data-value="${i}" data-f="option-${g}-${i}" aria-pressed="${group.selected === i}">${esc(v)}</button>`).join('') + '</div>'
  ).join('') ?? '';
  const comparison = sec.sub && !r.equipped ? `Frente a ${sec.sub}` : 'Atributos';
  return `<aside class="shop-detail${options ? ' dawn-detail' : ''}" aria-label="Detalle de ${esc(r.label)}" style="--accent:${esc(r.accent ?? '#ffd27a')}">` +
    `<div class="shop-info" tabindex="0" data-f="info">` +
      `<div class="shop-art">${picture(r, true)}</div>` +
      `<div class="shop-kind">${esc(r.tag ?? sec.label)}${sparksOf(r)}</div>` +
      options +
      `<h3>${esc(r.label)}</h3><p>${esc(r.desc ?? '')}</p>` +
      (r.chips?.length ? `<div class="shop-traits">${esc(r.chips.join('  ·  '))}</div>` : '') +
      (r.note ? `<p class="shop-note">${esc(r.note)}</p>` : '') +
      (r.stats?.length ? `<div class="shop-compare">${esc(comparison)}</div>${r.stats.map(statHtml).join('')}` : '') +
    `</div><div class="shop-action">${price}` +
      `<button type="button" class="inv-cta" data-f="cta" ${r.disabled ? 'disabled' : ''}>` +
        `${esc((confirmRow === sel && r.confirmCta) || r.cta || '')}${r.disabled ? '' : '<kbd>E</kbd>'}</button></div></aside>`;
}

function renderCatalogue(def: MenuDef, revealSelection: boolean) {
  const shop = def.id === 'shop';
  const active = document.activeElement as HTMLElement | null;
  const focusKey = !revealSelection && active && el.contains(active) ? active.closest<HTMLElement>('[data-f]')?.dataset.f : undefined;
  const rows = def.rows(), secs = sections(rows);
  sel = Math.max(0, Math.min(rows.length - 1, sel));
  const t = tabOf(secs, sel), sec = secs[t];
  if ((rows[sel]?.head || !sec.items.includes(sel)) && sec.items.length) sel = sec.items[0];
  if (!sec.items.length) sel = Math.max(0, sec.start);
  tabPick[t] = sec.items.indexOf(sel);
  if (confirmRow !== sel) confirmRow = undefined;
  const r = rows[sel];
  if (shop && revealSelection) { status = ''; statusT = 0; }
  r.preview?.();
  const tabChanged = el.dataset.tab !== String(t);
  el.dataset.tab = String(t);
  const oldList = el.querySelector<HTMLElement>('.inv-list');
  const scroll = tabChanged ? 0 : oldList?.scrollTop ?? 0;
  const left = tabChanged ? 0 : oldList?.scrollLeft ?? 0;
  const infoScroll = !revealSelection && oldList?.querySelector('.on')?.getAttribute('data-i') === String(sel)
    ? el.querySelector('.shop-info')?.scrollTop ?? 0 : 0;

  const tabs = secs.map((s, k) =>
    `<button class="inv-tab${k === t ? ' on' : ''}" type="button" role="tab" id="inv-tab-${k}" aria-selected="${k === t}" aria-controls="inv-list" ` +
    `tabindex="${k === t ? 0 : -1}" data-t="${k}" data-f="tab-${k}"><span class="k" aria-hidden="true">${esc(s.kanji)}</span>` +
    `<span class="l">${esc(s.label)}</span><span class="n" aria-label="${s.items.length} objetos">${s.items.length}</span></button>`).join('');

  const items = sec.items.map(i => {
    const it = rows[i];
    const state = !shop && it.equipped
      ? `<span class="inv-state eq">● ${esc(it.value ?? 'equipado')}</span>`
      : it.value !== undefined ? `<span class="inv-state ${it.cls || ''}">${esc(it.value)}</span>` : '';
    return `<button class="mr inv-item${i === sel ? ' on' : ''}${it.equipped ? ' eq' : ''}${it.tag ? ' relic' : ''}${it.fresh ? ' fresh' : ''}" type="button" data-i="${i}" data-f="row-${i}"${shop && i !== sel ? ' tabindex="-1"' : ''}` +
      `${i === sel ? ' aria-current="true"' : ''}><span class="inv-thumb">${picture(it, false)}${it.fresh ? '<span class="inv-new">Nueva</span>' : ''}</span>` +
      `<span class="inv-txt"><span class="ml">${it.tag ? '<b class="inv-star" aria-hidden="true">✦</b>' : ''}${esc(it.label.replace(/^✦\s*/, ''))}</span>` +
      `${it.sub ? `<span class="inv-sub">${esc(it.sub)}</span>` : ''}</span>${state}</button>`;
  }).join('');

  const hints = (def.hints ?? []).map(([k, what]) => `<span><kbd>${esc(k)}</kbd>${esc(what)}</span>`).join('');

  const pin = def.pinnedAction
    ? `<button class="mpin-btn inv-pin" type="button" data-f="pin"><span>${esc(def.pinnedAction.label)}</span>${def.pinnedAction.key ? `<kbd>${esc(def.pinnedAction.key)}</kbd>` : ''}</button>`
    : '';

  if (shop) {
    el.innerHTML =
      `<header class="shop-head"><div class="shop-brand"><span aria-hidden="true">T</span><h2 id="shop-title">${esc(def.title)}</h2></div>` +
        `<nav class="inv-tabs" role="tablist" aria-label="Categorías de la tienda">${tabs}</nav>` +
        `<div class="shop-purse">${def.sub?.() ?? ''}</div>` +
        `<div class="shop-exits">${pin}<button type="button" class="mclose" data-f="close" aria-label="Salir de la tienda"><kbd>Esc</kbd> Salir</button></div></header>` +
      `<div class="shop-body"><section class="shop-catalog">` +
        `<div class="shop-count">${r.choices ? sec.items.length * r.choices[0].values.length + ' armas · ' + esc(r.choices[0].values[r.choices[0].selected]) : 'Catálogo'} <span>${sec.items.indexOf(sel) + 1} / ${sec.items.length}</span></div>` +
        `<div class="mrows inv-list" id="inv-list" role="tabpanel" aria-labelledby="inv-tab-${t}">${items}</div></section>` +
        shopDetail(r, sec) + `</div>` +
      `<footer class="shop-foot"><div class="shop-keys">${hints}</div><span>${esc(def.foot)}</span></footer>` +
      `<div class="shop-status" role="status">${esc(status)}</div>`;
    el.querySelector('.shop-info')!.scrollTop = infoScroll;
    el.querySelector('.inv-tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else el.innerHTML =
    `<header class="inv-head">` +
      `<div class="inv-brand"><span class="inv-seal" aria-hidden="true">I</span><div>` +
        `<h2 class="mt" id="inventory-title">${esc(def.title)}</h2><p class="inv-kicker">Equipo y saber del ronin</p></div></div>` +
      (def.sub ? `<div class="inv-purse">${def.sub()}</div>` : '') +
      `<div class="inv-head-act">${pin}<button class="mclose" type="button" data-f="close" aria-label="Cerrar inventario"><span aria-hidden="true">✕</span></button></div>` +
    `</header>` +
    `<nav class="inv-tabs" role="tablist" aria-label="Categorías del inventario">${tabs}</nav>` +
    `<div class="inv-body">` +
      `<div class="inv-col">` +
        (sec.sub ? `<p class="inv-secinfo">${esc(sec.sub)}</p>` : '') +
        `<div class="mrows inv-list" id="inv-list" role="tabpanel" aria-labelledby="inv-tab-${t}">` +
          (items || `<p class="inv-empty">Nada por aquí todavía.</p>`) +
        `</div>` +
      `</div>` +
      detailHtml(r, sec) +
    `</div>` +
    `<footer class="inv-foot"><div class="mst" role="status">${esc(status)}</div><div class="inv-keys">${hints}</div></footer>`;

  const list = el.querySelector<HTMLElement>('.inv-list')!;
  list.scrollTop = scroll;
  list.scrollLeft = left;
  if (revealSelection || tabChanged || shop) list.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const target = (focusKey && el.querySelector<HTMLElement>(`[data-f="${focusKey}"]:not(:disabled)`))
    || el.querySelector<HTMLElement>('.inv-item.on')
    || el.querySelector<HTMLElement>('.inv-tab.on');
  target?.focus({ preventScroll: true });
  if (!shop && tabChanged) el.querySelector('.inv-tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function switchTab(d: number, absolute = false) {
  if (!cur) return;
  const rows = cur.rows(), secs = sections(rows);
  if (!secs.length) return;
  const t = tabOf(secs, sel);
  const to = absolute ? d : (t + d + secs.length) % secs.length;
  if (to < 0 || to >= secs.length || to === t) return;
  const s = secs[to];
  sel = s.items[tabPick[to]] ?? s.items[0] ?? Math.max(0, s.start);
  render(true);
}
function moveInTab(d: number) {
  if (!cur) return;
  const rows = cur.rows(), secs = sections(rows), s = secs[tabOf(secs, sel)];
  if (!s?.items.length) return;
  const k = s.items.indexOf(sel);
  sel = s.items[k < 0 ? 0 : (k + d + s.items.length) % s.items.length];
  render(true);
}

function move(d: number) {
  if (!cur) return;
  const rows = cur.rows(), n = rows.length;
  for (let k = 0; k < n; k++) { sel = (sel + d + n) % n; if (!rows[sel].head) break; }
  render(true);
}
function act(i = sel) {
  const def = cur, r = def?.rows()[i];
  if (!r || r.head || r.disabled) return;
  sel = i;
  if (r.confirmCta && confirmRow !== i) {
    confirmRow = i;
    return render();
  }
  confirmRow = undefined;
  if (r.act) r.act(); else r.right?.();
  // Shop actions render via menuStatus or open another menu.
  if (def?.id !== 'shop') render();
}
function altAct(i = sel) { const r = cur?.rows()[i]; if (!r || r.head || !r.altAct) return; sel = i; confirmRow = undefined; r.altAct(); render(); }
function side(d: number) { const r = cur?.rows()[sel]; if (!r) return; (d < 0 ? r.left : r.right)?.(); render(); }

/** input.ts asks first: true when the menu used the key */
export function menuKey(e: KeyboardEvent) {
  if (!cur) return false;
  const typing = (e.target as HTMLElement)?.tagName === 'INPUT';
  const c = e.code;
  if (c === 'Escape') { closeMenu(); e.preventDefault(); return true; }
  if (catalogue(cur.id)) {
    const focused = document.activeElement;
    if (c === 'ArrowUp' || c === 'KeyW') { moveInTab(-1); e.preventDefault(); }
    else if (c === 'ArrowDown' || c === 'KeyS') { moveInTab(1); e.preventDefault(); }
    else if (c === 'ArrowLeft' || c === 'KeyA') { if (!e.repeat || c.startsWith('Arrow')) switchTab(-1); e.preventDefault(); }
    else if (c === 'ArrowRight' || c === 'KeyD') { if (!e.repeat || c.startsWith('Arrow')) switchTab(1); e.preventDefault(); }
    else if (/^Digit[1-9]$/.test(c)) { switchTab(Number(c.slice(5)) - 1, true); e.preventDefault(); }
    else if (c === 'Home' || c === 'End') {
      const rows = cur.rows(), secs = sections(rows), s = secs[tabOf(secs, sel)];
      if (s?.items.length) { sel = c === 'Home' ? s.items[0] : s.items[s.items.length - 1]; render(true); }
      e.preventDefault();
    } else if (c === 'Tab') {
      // focus stays inside the dialog
      const buttons = [...el.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]):not(:disabled), .shop-info, .shop-stock summary')];
      const i = buttons.indexOf(focused as HTMLButtonElement);
      buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      e.preventDefault();
    } else if (c === 'KeyE' || (cur.id === 'shop' && (c === 'Enter' || c === 'Space') && focused?.closest('.inv-item'))) {
      if (!e.repeat) act();
      e.preventDefault();
    } else if (c === 'KeyR') {
      if (!e.repeat) altAct();
      e.preventDefault();
    } else if (cur.pinnedAction?.key && c === 'Key' + cur.pinnedAction.key) {
      if (!e.repeat) cur.pinnedAction.act();
      e.preventDefault();
    } else if (e.repeat && (c === 'Enter' || c === 'Space')) e.preventDefault();
    return true;
  }
  if (c === 'ArrowUp' || (!typing && c === 'KeyW')) { move(-1); e.preventDefault(); return true; }
  if (c === 'ArrowDown' || (!typing && c === 'KeyS') || c === 'Tab') { move(e.shiftKey && c === 'Tab' ? -1 : 1); e.preventDefault(); return true; }
  if (typing) { if (c === 'Enter') move(1); return true; }
  if (c === 'ArrowLeft' || c === 'KeyA') { side(-1); return true; }
  if (c === 'ArrowRight' || c === 'KeyD') { side(1); return true; }
  if (c === 'Enter' || c === 'Space' || c === 'KeyE') { if (!e.repeat) act(); e.preventDefault(); return true; }
  return true;   // swallow everything else while a menu is open
}

el.addEventListener('mousedown', e => e.stopPropagation());
addEventListener('resize', () => {
  if (cur && scrolls(cur.id)) el.querySelector('.mr.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
el.addEventListener('click', e => {
  e.stopPropagation();
  const t = e.target as HTMLElement;
  if (t.closest('.mclose')) return closeMenu();
  if (t.closest('.mpin-btn')) { cur?.pinnedAction?.act(); return; }
  if (cur && catalogue(cur.id)) {
    const tab = t.closest<HTMLElement>('.inv-tab');
    if (tab) return switchTab(Number(tab.dataset.t), true);
    const choice = t.closest<HTMLElement>('[data-choice]');
    if (choice) {
      confirmRow = undefined;
      cur.rows()[sel]?.choices?.[Number(choice.dataset.choice)]?.choose(Number(choice.dataset.value));
      status = '';
      return render();
    }
    if (t.closest('.inv-cta')) return act();
    if (t.closest('.inv-cta-alt')) return altAct();
    const item = t.closest<HTMLElement>('.inv-item');
    if (!item) return;
    const i = Number(item.dataset.i);
    // Pointer clicks on catalogue items only preview. Inventory keeps its double-click shortcut.
    if (cur.id === 'inventory' && (e.detail === 0 || (i === sel && e.detail >= 2))) return act(i);
    if (i !== sel) { sel = i; render(cur.id === 'shop'); }
    return;
  }
  if (t.tagName === 'INPUT') return;
  const rowEl = t.closest<HTMLElement>('.mr[data-i]'); if (!rowEl) return;
  if (cur?.view) {
    const i = Number(rowEl.dataset.i);
    if (t.closest('[data-act]')) return act(i);
    if (i !== sel) { sel = i; markSel(); }
    return;
  }
  const i = Number(rowEl.dataset.i);
  if (t.classList.contains('ma')) { sel = i; side(Number(t.dataset.d)); return; }
  act(i);
});
el.addEventListener('mousemove', e => {
  if (cur && catalogue(cur.id)) return;
  const rowEl = (e.target as HTMLElement).closest<HTMLElement>('.mr'); if (!rowEl) return;
  const i = Number(rowEl.dataset.i);
  if (cur?.view) { if (i !== sel) { sel = i; markSel(); } return; }
  if (i !== sel && (document.activeElement as HTMLElement)?.tagName !== 'INPUT') { sel = i; render(); }
});
