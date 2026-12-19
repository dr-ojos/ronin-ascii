// The shop's screen: header with grouped tabs, the catalogue with its filters, and the selected item's
// sheet with the bill. menu.ts keeps the selection, the focus and the keys; this file only draws.
import type { MenuDef, MenuRow, StatBar } from './menu';
import { esc, pct, picture, sparksOf, type Section } from './menu-parts';
import { icon } from './shop-icons';
import './shop.css';

const num = (n: number) => n.toLocaleString('es-CL');

// ------------------------------------------------------------ filters
export type ShopFilter = 'all' | 'ready' | 'gain' | 'owned';
const FILTERS: { id: ShopFilter; label(s: Section): string; match(r: MenuRow): boolean }[] = [
  { id: 'all', label: () => 'Todo', match: () => true },
  { id: 'ready', label: () => 'Puedo pagar', match: r => r.status === 'ready' },
  { id: 'gain', label: s => s.gainLabel ?? 'Mejor', match: r => (r.gain ?? 0) > 0 && r.status !== 'owned' },
  { id: 'owned', label: () => 'Tengo', match: r => r.status === 'owned' }
];
/** a short list needs no filters; an empty or useless one is not offered */
function shopFilters(rows: MenuRow[], sec: Section) {
  if (sec.items.length < 6) return [];
  const found = FILTERS.map(f => ({ ...f, count: sec.items.filter(i => f.match(rows[i])).length }))
    .filter(f => f.id === 'all' || (f.count > 0 && f.count < sec.items.length));
  return found.length > 1 ? found : [];
}
/** the filter in use in this tab: one that would leave it empty counts as "all" */
export const activeFilter = (rows: MenuRow[], sec: Section, wanted: ShopFilter): ShopFilter =>
  shopFilters(rows, sec).some(f => f.id === wanted) ? wanted : 'all';
/** the rows to list. `keep` stays until the cursor leaves it, so buying a blade never makes it vanish */
export function filtered(rows: MenuRow[], sec: Section, wanted: ShopFilter, keep = -1) {
  const id = activeFilter(rows, sec, wanted), f = FILTERS.find(o => o.id === id)!;
  return sec.items.filter(i => i === keep || f.match(rows[i]));
}
export function nextFilter(rows: MenuRow[], sec: Section, wanted: ShopFilter): ShopFilter {
  const options = shopFilters(rows, sec), at = options.findIndex(f => f.id === activeFilter(rows, sec, wanted));
  return options.length ? options[(at + 1) % options.length].id : wanted;
}

// ------------------------------------------------------------ catalogue
function stateHtml(r: MenuRow) {
  if (r.status === 'locked') return `<span class="inv-state d">${icon('lock')}${esc(r.value ?? '')}</span>`;
  if (r.equipped) return `<span class="inv-state eq">${icon('check')}${esc(r.value ?? '')}</span>`;
  if (r.cost !== undefined && r.status) {
    return `<span class="inv-state ${r.status === 'ready' ? 'y' : 'r'}"><span class="price">${icon('coin')}${num(r.cost)}<span class="sr"> mon</span></span>` +
      (r.jade ? `<span class="price jade">${icon('jade')}${r.jade}<span class="sr"> de jade</span></span>` : '') + '</span>';
  }
  return r.value !== undefined ? `<span class="inv-state ${r.cls ?? ''}">${esc(r.value)}</span>` : '';
}
function itemHtml(r: MenuRow, i: number, on: boolean, sec: Section) {
  const gain = r.gain && r.status !== 'owned'
    ? `<i class="${r.gain > 0 ? 'up' : 'down'}" title="${r.gain > 0 ? 'Mejor' : 'Peor'} que tu equipo actual">${r.gain > 0 ? '▲' : '▼'}</i>` : '';
  return `<button class="mr inv-item is-${r.status ?? 'free'}${on ? ' on' : ''}${r.rare ? ' rare' : ''}" type="button" data-i="${i}" data-f="row-${i}"${on ? ' aria-current="true"' : ' tabindex="-1"'}>` +
    `<span class="inv-thumb">${picture(r, false)}</span>` +
    `<span class="inv-txt"><span class="ml">${esc(r.label)}</span>` +
    `${r.sub ? `<span class="inv-sub">${sec.gainLabel ? gain : ''}${esc(r.sub)}</span>` : ''}</span>${stateHtml(r)}</button>`;
}

// ------------------------------------------------------------ the selected item
/** the bar of the item, with a notch where your current equipment stands */
function statHtml(s: StatBar) {
  const changed = s.delta && s.deltaText, better = (s.delta ?? 0) > 0;
  const base = s.base ?? s.value, lo = Math.min(base, s.value), hi = Math.max(base, s.value);
  const bar = changed && s.base !== undefined
    ? `<i style="width:${pct(lo)}"></i><i class="${better ? 'up' : 'down'}" style="left:${pct(lo)};width:${pct(hi - lo)}"></i>`
    : `<i style="width:${pct(s.value)}"></i>`;
  return `<div class="inv-stat"><span class="k">${esc(s.label)}</span><span class="bar" aria-hidden="true">${bar}</span>` +
    `<span class="v">${esc(s.text)}</span><span class="dv">${changed ? `<em class="${better ? 'up' : 'down'}">${better ? '▲' : '▼'} ${esc(s.deltaText!)}</em>` : ''}</span></div>`;
}
function billHtml(r: MenuRow) {
  if (r.cost === undefined || r.equipped) return '';
  const extra = (r.jade ? `<b class="jade">${icon('jade')}${r.jade} ${r.jade === 1 ? 'sello' : 'sellos'}</b>` : '')
    + (r.parts ? `<small>+ ${esc(r.parts)}</small>` : '');
  const left = r.balance ? `<div><dt>Te quedan</dt><dd>${esc(r.balance)}</dd></div>` : '';
  const goal = r.goal
    ? `<div class="shop-goal"><span>${esc(r.goal.label)}</span><span>${esc(r.goal.text)}</span><i aria-hidden="true"><b style="width:${pct(r.goal.value)}"></b></i></div>` : '';
  return `<dl class="shop-price"><div><dt>Precio</dt><dd class="cost"><b>${icon('coin')}${num(r.cost)} mon</b>${extra}</dd></div>${left}</dl>${goal}`;
}
function detailHtml(r: MenuRow, sec: Section, confirming: boolean) {
  const options = r.choices?.map((group, g) =>
    `<div class="dawn-choices" role="group" aria-label="${esc(group.label)}"><span>${esc(group.label)}</span>` +
    group.values.map((v, i) => `<button type="button" data-choice="${g}" data-value="${i}" data-f="option-${g}-${i}" aria-pressed="${group.selected === i}">${esc(v)}</button>`).join('') + '</div>'
  ).join('') ?? '';
  const label = (confirming && r.confirmCta) || r.cta || '';
  const alt = r.altAct
    ? `<button type="button" class="inv-cta-alt" data-f="alt"${r.altDisabled ? ' disabled' : ''}>${esc(r.altCta ?? '')}${r.altDisabled ? '' : '<kbd>R</kbd>'}</button>` : '';
  return `<aside class="shop-detail${options ? ' dawn-detail' : ''}${r.rare ? ' rare' : ''}" aria-label="Detalle de ${esc(r.label)}" style="--accent:${esc(r.accent ?? '#deb780')}">` +
    `<div class="shop-info" tabindex="0" data-f="info">` +
      `<div class="shop-art">${picture(r, true)}</div>` +
      `<div class="shop-kind">${esc(r.tag ?? sec.label)}${sparksOf(r)}</div>` +
      `<h3>${esc(r.label)}</h3>` + options +
      (r.desc ? `<p>${esc(r.desc)}</p>` : '') +
      (r.chips?.length ? `<ul class="shop-traits">${r.chips.map(c => `<li${/ ✓$/.test(c) ? ' class="has"' : ''}>${esc(c)}</li>`).join('')}</ul>` : '') +
      (r.stats?.length ? `<section class="shop-compare"><h4>${sec.sub && !r.equipped ? `Frente a <b>${esc(sec.sub)}</b>` : 'Atributos'}</h4>${r.stats.map(statHtml).join('')}</section>` : '') +
      (r.note ? `<p class="shop-note">${esc(r.note)}</p>` : '') +
    `</div><div class="shop-action">${billHtml(r)}` +
      `<button type="button" class="inv-cta${r.equipped ? ' done' : ''}${confirming ? ' sure' : ''}" data-f="cta"${r.disabled ? ' disabled' : ''}>` +
        `${r.equipped && r.disabled ? icon('check') : r.status === 'locked' ? icon('lock') : ''}<span>${esc(label)}</span>${r.disabled ? '' : '<kbd>E</kbd>'}</button>${alt}</div></aside>`;
}

// ------------------------------------------------------------ the whole screen
export function shopHtml(v: {
  def: MenuDef; rows: MenuRow[]; secs: Section[]; tab: number; items: number[]; sel: number;
  filter: ShopFilter; confirming: boolean; status: string;
}) {
  const { def, rows, secs, tab, items, sel } = v, sec = secs[tab], r = rows[sel];
  let group: string | undefined;
  const tabs = secs.map((s, k) => {
    const head = s.group && s.group !== group ? `<span class="shop-group" role="presentation">${esc(s.group)}</span>` : '';
    group = s.group;
    return head + `<button class="inv-tab${k === tab ? ' on' : ''}" type="button" role="tab" id="inv-tab-${k}" aria-selected="${k === tab}" aria-controls="inv-list" ` +
      `tabindex="${k === tab ? 0 : -1}" data-t="${k}" data-f="tab-${k}">${icon(s.icon)}<span class="l">${esc(s.short ?? s.label)}</span></button>`;
  }).join('');
  const options = shopFilters(rows, sec), active = activeFilter(rows, sec, v.filter);
  const filters = options.length
    ? `<div class="shop-filters" role="group" aria-label="Filtrar el catálogo">${options.map(f =>
        `<button type="button" data-filter="${f.id}" data-f="filter-${f.id}" aria-pressed="${f.id === active}">${esc(f.label(sec))}${f.id === 'all' ? '' : `<b>${f.count}</b>`}</button>`).join('')}</div>` : '';
  const pin = def.pinnedAction
    ? `<button class="mpin-btn" type="button" data-f="pin">${def.pinnedAction.key ? `<kbd>${esc(def.pinnedAction.key)}</kbd>` : ''}<span>${esc(def.pinnedAction.label)}</span></button>` : '';
  const hints = [...def.hints ?? [], ...options.length ? [['F', 'Filtrar']] : []].map(([k, what]) => `<span><kbd>${esc(k)}</kbd>${esc(what)}</span>`).join('');

  return `<header class="shop-head"><div class="shop-brand"><span class="seal" aria-hidden="true">${icon('anvil')}</span><h2 id="shop-title">${esc(def.title)}</h2></div>` +
      `<div class="shop-purse">${def.sub?.() ?? ''}</div>` +
      `<div class="shop-exits">${pin}<button type="button" class="mclose" data-f="close" aria-label="Salir de la tienda"><kbd>Esc</kbd><span>Salir</span></button></div></header>` +
    `<nav class="inv-tabs" role="tablist" aria-label="Categorías de la tienda">${tabs}</nav>` +
    `<div class="shop-body"><section class="shop-catalog">` +
      `<div class="shop-count"><h3>${esc(sec.label)}</h3><span>${items.indexOf(sel) + 1} / ${items.length}</span></div>` + filters +
      `<div class="mrows inv-list" id="inv-list" role="tabpanel" aria-labelledby="inv-tab-${tab}">${items.map(i => itemHtml(rows[i], i, i === sel, sec)).join('')}</div></section>` +
      `${detailHtml(r, sec, v.confirming)}</div>` +
    `<footer class="shop-foot"><div class="shop-keys">${hints}</div><span>${esc(def.foot)}</span></footer>` +
    `<div class="shop-status" role="status">${esc(v.status)}</div>`;
}
