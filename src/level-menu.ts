// U: the level menu. Spend the attribute points each level gives, see the skills the road has opened (and the
// ones still ahead), and the legendary gear Masa keeps for the seasoned. A button by the inventory's opens it
// too, and glows while there are points to spend.
import { closeMenu, menuStatus, openMenu, render, type MenuRow } from './menu';
import { hex, itemImage } from './equipment-ui';
import { sfx } from './sfx';
import { state } from './state';
import { WEAPONS } from './weapons';
import { ARMORS } from './armor';
import { canWield } from './classes';
import { COMPANIONS, trainableShadows } from './companions';
import { TECHNIQUES, type TechniqueId } from './techniques';
import {
  freePoints, LEVEL_REQ, level, MAX_LEVEL, PERKS, respec, respecCost, spendPoint, stat, STAT_CAP, STAT_IDS, STATS, type StatId,
  totalXp, xp, xpFrac, xpNeed, hasPerk, critChance, secondWindIn,
  MAX_RANK, rank, rankCost, rankCharge, rankPower, ROMAN, upgradeTechnique, levelHp, foeHp, foeDmg, foeXp,
  isRankedShadow, type ShadowId, upgradeShadow
} from './progression';
import { techniqueImage } from './skill-icons';

const btn = document.createElement('button');
btn.type = 'button'; btn.id = 'level-btn';
btn.setAttribute('aria-keyshortcuts', 'U'); btn.hidden = true;
document.getElementById('inventory-btn')!.after(btn);

const num = (n: number) => n.toLocaleString('es-ES');
const dec = (n: number) => n.toFixed(2).replace('.', ',');
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
let confirmRespec = false;
const pctUp = (k: number) => `+${Math.round((k - 1) * 100)} %`;

/** one row per technique you know: its rank, what it gives, and the price of the next (also in the inventory) */
export function techniqueRows(image?: (id: TechniqueId) => string): MenuRow[] {
  const free = freePoints();
  const r: MenuRow[] = [{ label: `MEJORAR TÉCNICAS · ${free} ${free === 1 ? 'PUNTO' : 'PUNTOS'}`, head: true }];
  for (const id of state.learnedTechniques) r.push(techniqueRow(id, image));
  return r;
}
export function upgradeAction(id: TechniqueId | ShadowId) {
  return () => {
    const shadow = isRankedShadow(id);
    const t = shadow ? COMPANIONS[id] : TECHNIQUES[id];
    const cost = rankCost(rank(id)), res = shadow ? upgradeShadow(id) : upgradeTechnique(id);
    if (res === 'missing') return menuStatus('Primero debes reclutar esta sombra.');
    if (res === 'max') return menuStatus(`${t.name} ya está en el rango ${ROMAN[MAX_RANK]}.`);
    if (res === 'none') { sfx.warn(); return menuStatus(`Necesitas ${cost} puntos (tienes ${freePoints()}). Sube de nivel.`); }
    sfx.chime(false); menuStatus(`${t.name} · rango ${ROMAN[rank(id)]}`);
  };
}
function techniqueRow(id: TechniqueId, image?: (id: TechniqueId) => string): MenuRow {
  const t = TECHNIQUES[id], k = rank(id), top = k >= MAX_RANK, cost = rankCost(k), free = freePoints();
  const now = k > 1 ? `daño ${pctUp(rankPower(k))} · carga ${pctUp(rankCharge(k))}` : 'rango base';
  const next = top ? 'rango máximo' : `siguiente (${ROMAN[k + 1]}): daño ${pctUp(rankPower(k + 1))} · carga ${pctUp(rankCharge(k + 1))}`;
  const upgrade = upgradeAction(id);
  return {
    label: `${t.name} · ${ROMAN[k]}`, image: image?.(id),
    value: top ? 'máximo' : `mejorar · ${cost} pts`, cls: top ? 'y' : free >= cost ? 'y' : 'd',
    note: `${'◆'.repeat(k)}${'◇'.repeat(MAX_RANK - k)} ${now} · ${next}${state.technique === id ? ' · en P' : state.technique2 === id ? ' · en J' : ''}`,
    act: upgrade, right: upgrade
  };
}

// ------------------------------------------------------------------ the level screen
// Cursor order: the six attributes, known techniques, recruited shadows and respec.
// Level skills and Masa's legendary gear are drawn beside them but cannot be chosen, so ↑ ↓ never wades through them.
function statAction(id: StatId) {
  return () => {
    const s = STATS[id], res = spendPoint(id);
    if (res === 'none') { sfx.warn(); return menuStatus('Sin puntos libres: sube de nivel para ganar más.'); }
    if (res === 'max') { sfx.warn(); return menuStatus(`${s.name} ya está al máximo (${STAT_CAP}).`); }
    sfx.coin(); menuStatus(`${s.name} ${stat(id)} · ${s.effect(stat(id))}`);
  };
}
function respecAction() {
  if (!confirmRespec) { confirmRespec = true; sfx.warn(); return menuStatus('¿Seguro? Pulsa otra vez para redistribuir.'); }
  confirmRespec = false;
  const res = respec();
  if (res === 'empty') return menuStatus('No has repartido ningún punto todavía.');
  if (res === 'poor') { sfx.warn(); return menuStatus(`Te faltan ${num(respecCost() - state.mon)} mon.`); }
  sfx.chime(true); menuStatus('Puntos devueltos: repártelos de nuevo.');
}
function rows(): MenuRow[] {
  const r: MenuRow[] = STAT_IDS.map(id => { const add = statAction(id); return { label: STATS[id].name, act: add, right: add }; });
  for (const id of state.learnedTechniques) r.push(techniqueRow(id));
  for (const id of trainableShadows()) {
    const add = upgradeAction(id);
    r.push({ label: COMPANIONS[id].name, act: add, right: add });
  }
  r.push({ label: 'Redistribuir los puntos', act: respecAction });
  return r;
}

/** each attribute's colour and a small line icon (24×24, drawn with currentColor) */
const STAT_LOOK: Record<StatId, { color: string; icon: string }> = {
  vigor: { color: '#ff6b6b', icon: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M8 11h2l1.2-2 1.6 4 1.2-2H16"/>' },
  fuerza: { color: '#ff9f43', icon: '<path d="M5 19 16 8"/><path d="m14 4 6 6-3 1-4-4z"/><path d="m4 16 4 4"/><path d="M3 21l2-2"/>' },
  agilidad: { color: '#5eead4', icon: '<path d="M4 7h9"/><path d="M2 12h9"/><path d="M5 17h7"/><path d="m14 5 7 7-7 7"/>' },
  temple: { color: '#8fb4ff', icon: '<path d="M12 3 5 6v5c0 4.6 3 8.3 7 10 4-1.7 7-5.4 7-10V6z"/><path d="M12 8v8"/><path d="M9 11h6"/>' },
  espiritu: { color: '#c39bff', icon: '<path d="M12 21c-4 0-6-2.6-6-5.6 0-3.4 3-5 3-8.4 2 1 3 2.6 3 4.6 1-1 1.6-2.6 1.4-4.6 3 2 4.6 5 4.6 8.4 0 3-2 5.6-6 5.6z"/><path d="M12 21c-1.6 0-2.6-1-2.6-2.4 0-1.6 1.4-2.4 2.6-4 1.2 1.6 2.6 2.4 2.6 4 0 1.4-1 2.4-2.6 2.4z"/>' },
  fortuna: { color: '#ffd27a', icon: '<circle cx="12" cy="12" r="8"/><rect x="10" y="10" width="4" height="4"/><path d="M12 4v2M12 18v2"/>' }
};
const svg = (paths: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const LOCK = svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
const CHECK = svg('<path d="m5 12 5 5 9-10"/>');

function view(list: MenuRow[], sel: number, status: string) {
  const lv = level(), free = freePoints(), legend = lv >= MAX_LEVEL;
  const frac = legend ? 1 : xpFrac(), techs = state.learnedTechniques;
  const on = (i: number) => (i === sel ? ' on' : '');
  const nextPerk = PERKS.find(p => p.level > lv);

  // ---- head: the seal, the title, the points and the purse
  const head =
    `<header class="lv-head"><div class="lv-brand"><span class="lv-seal" aria-hidden="true">U</span><div>` +
    `<h2 class="mt" id="level-title">Camino del guerrero</h2><p class="lv-kicker">Atributos, técnicas y sombras</p></div></div>` +
    `<div class="lv-purse"><span class="lv-pill pts${free ? ' has' : ''}"><b>${free}</b> ${free === 1 ? 'punto libre' : 'puntos libres'}</span>` +
    `<span class="lv-pill mon"><b>${num(state.mon)}</b> mon</span></div>` +
    `<button class="mclose" type="button" aria-label="Cerrar (U)">✕</button></header>`;

  // ---- the level and the road to the next one
  const facts: [string, string][] = [
    ['Vida por nivel', `+${levelHp(lv)}`], ['Crítico', `${Math.round(critChance() * 100)} %`], ['XP total', num(totalXp())]
  ];
  if (lv > 1) facts.push(['Oni comunes', `vida ×${dec(foeHp())} · daño ×${dec(foeDmg())} · XP ×${dec(foeXp())}`]);
  const road = legend ? 'Has llegado al final del camino'
    : nextPerk ? `Próxima habilidad: <b>${esc(nextPerk.name)}</b> en el nivel ${nextPerk.level}`
    : 'Todas las habilidades desbloqueadas';
  const band =
    `<section class="lv-band"><div class="lv-badge"><small>Nivel</small><b>${lv}</b></div><div class="lv-xp">` +
    `<div class="lv-xp-top"><span>${legend ? 'LEYENDA' : `${num(xp())} / ${num(xpNeed())} XP`}</span><span>${legend ? '' : `${Math.floor(frac * 100)} % · faltan ${num(Math.max(0, xpNeed() - xp()))}`}</span></div>` +
    `<div class="lv-xp-bar" role="progressbar" aria-label="Experiencia" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(frac * 100)}"><i style="width:${(frac * 100).toFixed(1)}%"></i></div>` +
    `<p class="lv-xp-sub">${road}</p></div>` +
    `<ul class="lv-facts">${facts.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('')}</ul></section>`;

  // ---- attributes
  const stats = STAT_IDS.map((id, i) => {
    const s = STATS[id], n = stat(id), full = n >= STAT_CAP, look = STAT_LOOK[id], can = free > 0 && !full;
    return `<div class="mr lv-stat${on(i)}${full ? ' full' : ''}" data-i="${i}" style="--c:${look.color}">` +
      `<span class="lv-ico">${svg(look.icon)}</span><div class="lv-main">` +
      `<div class="lv-top"><b>${s.name}</b><span class="lv-num">${n}<small>/${STAT_CAP}</small></span></div>` +
      `<div class="lv-meter" aria-hidden="true"><i style="width:${(n / STAT_CAP * 100).toFixed(1)}%"></i></div>` +
      `<p class="lv-eff">${n ? esc(s.effect(n)) : 'Sin entrenar'}</p>` +
      `<p class="lv-next">${full ? 'Al máximo' : `Cada punto: ${esc(s.per)}`}</p></div>` +
      `<button class="lv-plus${can ? '' : ' dim'}" type="button" data-act aria-label="Subir ${s.name}"${can ? '' : ' aria-disabled="true"'}>${full ? CHECK : '+'}</button></div>`;
  }).join('');

  // ---- techniques and shadows
  function rankCard(id: TechniqueId | ShadowId, i: number) {
    const shadow = isRankedShadow(id);
    const t = shadow ? COMPANIONS[id] : TECHNIQUES[id];
    const pic = !shadow ? techniqueImage(id) : COMPANIONS[id].shadow
      ? itemImage('sombras', COMPANIONS[id].shadow!) : itemImage('companeros', id);
    const r = rank(id), top = r >= MAX_RANK, cost = rankCost(r), can = !top && free >= cost;
    const slot = state.technique === id ? 'O' : state.technique2 === id ? 'P' : '';
    const pips = Array.from({ length: MAX_RANK }, (_, n) => `<i${n < r ? ' class="f"' : ''}></i>`).join('');
    const effect = (n: number) => `Daño ${pctUp(rankPower(n))}` + (shadow ? '' : ` · carga ${pctUp(rankCharge(n))}`);
    const now = r > 1 ? effect(r) : 'Rango base';
    const next = top ? 'Rango máximo' : `Rango ${ROMAN[r + 1]} · ${effect(r + 1)}`;
    return `<div class="mr lv-tech${on(i)}${top ? ' full' : ''}" data-i="${i}" style="--c:${hex(t.color)}">` +
      `<span class="lv-art"><img src="${pic}" alt="" width="44" height="44" decoding="async" draggable="false"></span>` +
      `<div class="lv-main"><div class="lv-top"><b>${esc(t.name)}</b>${slot ? `<kbd title="Equipada en ${slot}">${slot}</kbd>` : ''}</div>` +
      `<div class="lv-rank" aria-label="Rango ${ROMAN[r]} de ${ROMAN[MAX_RANK]}">${pips}<span>${ROMAN[r]}</span></div>` +
      `<p class="lv-eff">${now}</p><p class="lv-next">${next}</p></div>` +
      `<button class="lv-up${can ? '' : ' dim'}${top ? ' done' : ''}" type="button" data-act${can ? '' : ' aria-disabled="true"'}>` +
      (top ? 'Máximo' : `Mejorar<small>${cost} ${cost === 1 ? 'punto' : 'puntos'}</small>`) + `</button></div>`;
  }
  const techHtml = techs.length ? techs.map((id, k) => rankCard(id, STAT_IDS.length + k)).join('')
    : '<p class="lv-empty">Aprende técnicas en los templos del mundo.</p>';
  const shadows = trainableShadows();
  const shadowHtml = shadows.length ? '<h3 class="lv-h">Sombras<em>Ataques y técnicas</em></h3><div class="lv-techs">' +
    shadows.map((id, k) => rankCard(id, STAT_IDS.length + techs.length + k)).join('') + '</div>' : '';

  // ---- level skills: a road of milestones
  const perks = PERKS.map(p => {
    const got = hasPerk(p.id), next = p === nextPerk;
    let desc = p.desc;
    if (got && p.id === 'aliento') desc += secondWindIn() > 0 ? ` · listo en ${Math.ceil(secondWindIn())} s` : ' · listo';
    return `<li class="${got ? 'got' : next ? 'next' : ''}"><span class="lv-node">${got ? CHECK : p.level}</span>` +
      `<div><b>${esc(p.name)}</b><span class="lv-when">${got ? 'Activa' : `Nivel ${p.level}${next ? ` · faltan ${p.level - lv}` : ''}`}</span><p>${esc(desc)}</p></div></li>`;
  }).join('');

  // ---- Masa's legendary arsenal
  const gear = Object.entries(LEVEL_REQ)
    .map(([id, need]) => ({ id, need, w: WEAPONS.find(w => w.id === id), a: ARMORS.find(a => a.id === id) }))
    .filter(g => g.a || (g.w && canWield(g.w)))
    .sort((a, b) => a.need - b.need)
    .map(g => {
      const open = lv >= g.need, item = (g.w ?? g.a)!, pic = itemImage(g.w ? 'armas' : 'armaduras', g.id);
      return `<li class="${open ? 'open' : ''}${g.need >= 40 ? ' myth' : ''}" title="${esc(item.desc)}">` +
        `<span class="lv-gpic"><img src="${pic}" alt="" width="56" height="56" loading="lazy" decoding="async" draggable="false">${open ? '' : `<span class="lv-lock">${LOCK}</span>`}</span>` +
        `<b>${esc(item.name)}</b><span>${g.w ? 'Arma' : 'Armadura'} · ${open ? `${num(item.price)} mon` : `nivel ${g.need}`}</span></li>`;
    }).join('');

  const ri = list.length - 1;
  const foot =
    `<footer class="lv-foot"><div class="mr lv-respec${on(ri)}" data-i="${ri}">` +
    `<button type="button" data-act class="${confirmRespec ? 'warn' : ''}">${confirmRespec ? 'Pulsa otra vez para confirmar' : 'Redistribuir puntos'}<small>${num(respecCost())} mon</small></button></div>` +
    `<p class="mst" role="status">${esc(status)}</p>` +
    `<div class="lv-keys"><span><kbd>↑</kbd><kbd>↓</kbd> Elegir</span><span><kbd>→</kbd><kbd>E</kbd> Mejorar</span><span><kbd>U</kbd><kbd>Esc</kbd> Cerrar</span></div></footer>`;

  return head + band +
    `<div class="mrows lv-body">` +
    `<section class="lv-col"><h3 class="lv-h">Atributos<em>${free ? `${free} ${free === 1 ? 'punto' : 'puntos'} por repartir` : 'Ganas puntos al subir de nivel'}</em></h3><div class="lv-stats">${stats}</div></section>` +
    `<section class="lv-col"><h3 class="lv-h">Técnicas<em>Cuestan puntos de nivel</em></h3><div class="lv-techs">${techHtml}</div>` +
    shadowHtml + `<h3 class="lv-h">Habilidades de nivel<em>Se desbloquean solas</em></h3><ol class="lv-road">${perks}</ol></section>` +
    `<section class="lv-wide"><h3 class="lv-h">Arsenal de leyenda<em>Masa lo vende a quien tenga el nivel</em></h3><ul class="lv-gear">${gear}</ul></section>` +
    `</div>` + foot;
}

export function toggleLevelMenu() {
  if (state.menu === 'level') return closeMenu();
  if (!state.playing || state.dead || state.photo || state.menu) return;
  confirmRespec = false;
  btn.setAttribute('aria-expanded', 'true');
  openMenu({
    id: 'level', title: 'Camino del guerrero', rows, view,
    foot: '↑ ↓ elegir · E / ENTER / → mejorar · U / ESC cerrar',
    onClose() { btn.setAttribute('aria-expanded', 'false'); }
  }, 0);
}

// the button: shown while playing, with the free points as a glowing badge
let shown = '';
function updateButton() {
  requestAnimationFrame(updateButton);
  const hidden = !state.playing || state.dead || state.photo;
  if (btn.hidden !== hidden) btn.hidden = hidden;
  const free = freePoints(), key = `${level()}|${free}`;
  if (key === shown) return;
  shown = key;
  btn.innerHTML = `<kbd aria-hidden="true">U</kbd> Nivel ${level()}${free ? ` <b>+${free}</b>` : ''}`;
  btn.classList.toggle('ready', free > 0);
  btn.setAttribute('aria-label', `Nivel ${level()}${free ? `, ${free} puntos sin asignar` : ''}`);
  if (state.menu === 'level') render();
}
updateButton();
btn.addEventListener('mousedown', e => e.stopPropagation());
btn.addEventListener('click', e => { e.stopPropagation(); toggleLevelMenu(); });
