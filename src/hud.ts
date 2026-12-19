// HUD text, centre-screen messages and the title / death overlay.
import { dungeonFight, phaseNumbers } from './dungeon-bosses';
import { battleStatus } from './battle';
import { killStreak } from './kill-streak';
import './kill-streak.css';
import './hud-messages.css';
import { affixLabel } from './boss-mechanics';
import { wardInfo } from './calamity-ward';
import { liberationStatus, liberatedCount } from './liberation';
import { dungeonStatus } from './dungeon';
import { activeWorldEvent } from './world-events';
import { DEFEAT_MENU_DELAY, player, state } from './state';
import { camps, discovered, placeCount, chestsLeft, villageRaidStatus } from './encounters';
import { upgradeList } from './upgrades';
import { look } from './look';
import { weapon, type Weapon } from './weapons';
import { weaponDisplayName } from './weapon-upgrades';
import { armor, armorDisplayName } from './armor';
import { combatRoster, veiled } from './lycaon-veil';
import { enemies, KINDS } from './enemies';
import { foeLevelBonus } from './ronin-maldito';
import { sfx } from './sfx';
import { TECHNIQUES } from './techniques';
import { MAX_RANGED_CHARGES, ORB_INFO } from './elemental-orb';
import { companionStatuses, shadowStatuses, type CompanionStatus } from './companions';
import { SHADOW_SLOTS } from './companion-movement';
import { cls } from './classes';
import { freePoints, level, MAX_LEVEL, rankAt, type RankId, threatLabel, xp, xpFrac, xpNeed } from './progression';
import { itemImage } from './equipment-ui';
import { DASH_IMAGE, orbImage, POTION_IMAGE, techniqueImage } from './skill-icons';
import { KI_BURST } from './ki';
import { chargingBreaker } from './boss-breaker';
import { KI_POWER } from './upgrades';

const hud = document.getElementById('hud')!, msgEl = document.getElementById('msg')!, promptEl = document.getElementById('prompt')!;
export const overlay = document.getElementById('overlay')!;

const esc = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const fmt = (n: number) => Math.floor(n).toLocaleString('es-ES');
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

const ICON_SCORE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 1.5l1.9 4.2 4.6.5-3.4 3.1.9 4.5L8 11.5 4 13.8l.9-4.5L1.5 6.2l4.6-.5L8 1.5z" fill="#e6ebf5" opacity=".88"/></svg>';
const ICON_MON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="#ffd27a" stroke-width="1.6"/><rect x="6" y="6" width="4" height="4" stroke="#ffd27a" stroke-width="1.3"/></svg>';
const ICON_JADE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 1.5L13.5 8 8 14.5 2.5 8 8 1.5z" stroke="#87efbd" stroke-width="1.5" fill="rgba(135,239,189,.2)"/></svg>';
const ICON_WEAPON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13.5 2.5L6.2 9.8M4.8 8.4l2.8 2.8M3 13l2.2-2.2" stroke="#8fb4ff" stroke-width="1.6" stroke-linecap="round"/></svg>';
// action-bar art for the keys that have no picture in the inventory
const ICON_ARMOR = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2l5 2v4.2c0 2.9-2.1 5-5 5.8-2.9-.8-5-2.9-5-5.8V4l5-2z" stroke="#cfd8ea" stroke-width="1.4" fill="rgba(207,216,234,.12)"/></svg>';

/*
 * Layout, in the manner of action games: the play field stays clear and every piece of information lives in
 * the corner where the eye looks for it.
 *   top left     · vitals: who you are, life, ki, purse
 *   bottom centre · action bar: every key you press in a fight (O P R R2 C X Ñ V) with its cooldown, and XP
 *   top centre   · the boss you are fighting
 *   right        · tracker under the minimap: mission, world event, battle combo
 *   map (N)      · world progress, gear and upgrades: they only matter while you plan, not while you fight
 */
// ---- the hunter rank badge (top left): a manga impact burst with halftone, speed lines and the inked letter
/** a jagged burst of `n` spikes around (50,50), its radii fixed so the shape never flickers */
const burst = (n: number, outer: number, inner: number) => {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, jit = ((i * 37) % 11) / 11;
    const r = i % 2 ? inner + jit * 4 : outer - jit * 5;
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
};
const RANK_RAYS = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.05, r0 = 30 + (i % 4) * 2, r1 = 50;
  const w = i % 2 ? 0.9 : 1.6;
  return `<path d="M${(50 + Math.cos(a - .025) * r0).toFixed(1)} ${(50 + Math.sin(a - .025) * r0).toFixed(1)}L${(50 + Math.cos(a) * r1).toFixed(1)} ${(50 + Math.sin(a) * r1).toFixed(1)}L${(50 + Math.cos(a + .025) * r0).toFixed(1)} ${(50 + Math.sin(a + .025) * r0).toFixed(1)}Z" stroke-width="${w}"/>`;
}).join('');
const RANK_BADGE =
  `<svg class="th-rank-art" viewBox="0 0 100 100" aria-hidden="true">` +
    `<defs>` +
      `<radialGradient id="rk-fill" cx="38%" cy="30%" r="75%"><stop offset="0" style="stop-color:var(--rk-hi)"/><stop offset=".55" style="stop-color:var(--rk)"/><stop offset="1" style="stop-color:var(--rk-dk)"/></radialGradient>` +
      `<pattern id="rk-dots" width="4.2" height="4.2" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="2.1" cy="2.1" r=".95" fill="#000"/></pattern>` +
      `<linearGradient id="rk-tone" x1="0" y1="0" x2="1" y2="1"><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
      `<mask id="rk-mask"><rect width="100" height="100" fill="url(#rk-tone)"/></mask>` +
      `<clipPath id="rk-clip"><polygon points="${burst(14, 44, 34)}"/></clipPath>` +
    `</defs>` +
    `<g class="th-rank-rays">${RANK_RAYS}</g>` +
    `<polygon class="th-rank-back" points="${burst(14, 49, 38)}" transform="rotate(7 50 50)"/>` +
    `<polygon class="th-rank-burst" fill="url(#rk-fill)" points="${burst(14, 44, 34)}"/>` +
    `<rect width="100" height="100" fill="url(#rk-dots)" opacity=".32" mask="url(#rk-mask)" clip-path="url(#rk-clip)"/>` +
    `<path class="th-rank-shine" d="M24 30 Q36 16 56 14" clip-path="url(#rk-clip)"/>` +
    `<polygon class="th-rank-ink" points="${burst(14, 44, 34)}"/>` +
  `</svg>`;
/** each rank's colours: main, highlight, deep shade */
const RANK_COLORS: Record<RankId, [string, string, string]> = {
  'E':   ['#8b93a5', '#d6dbe6', '#3a4050'],
  'D':   ['#3fcf7d', '#b8ffd2', '#0f5a33'],
  'C':   ['#3f9dff', '#bfe2ff', '#123a8a'],
  'B':   ['#a26bff', '#e3d0ff', '#40178f'],
  'A':   ['#ff4b3a', '#ffc2a0', '#86101a'],
  'S':   ['#ffc531', '#fff3b0', '#a45a00'],
  'S+':  ['#22e8d4', '#eafffc', '#0a5560'],
  'S++': ['#ff4fd8', '#ffffff', '#3b1cff']
};
let shownRank: RankId | null = null, rankPopT = 0;

// the vitals panel: a slanted manga frame (black ink, a bronze line inside, rivets) and a brush stroke behind the name
const VITALS_FRAME =
  `<svg class="th-vframe" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">` +
    `<path class="ink" d="M.6 .8H99.4L93.2 99.2H.6Z"/><path class="brz" d="M2.4 6H96.4L91.2 94H2.4Z"/></svg>` +
  `<i class="th-rivet" style="left:2px;top:2px"></i><i class="th-rivet" style="left:2px;bottom:2px"></i>` +
  `<i class="th-rivet" style="right:3px;top:2px"></i>`;
const BRUSH =
  `<svg class="th-brush" viewBox="0 0 200 32" preserveAspectRatio="none" aria-hidden="true">` +
    `<path d="M3 19C14 8 52 5 104 6s82 1 93 6l-4 4c-3 1-2 3 1 4-14 6-60 9-112 8S9 28 5 25c3-1 3-3-2-6z"/>` +
    `<path class="dry" d="M30 9c40-3 90-3 130-1M40 27c40 1 80 0 120-3"/></svg>`;
/** the white chunk of life that lingers after a blow, then drains (0..1 of the bar) */
let hpTrail = 1, hpTrailHold = 0, hpTrailAt = 0;

type Skill = { el: HTMLElement; glyph: HTMLElement; val: HTMLElement; name: HTMLElement };
type THudRefs = {
  rank: HTMLElement; rankL: HTMLElement; rankP: HTMLElement;
  crest: HTMLElement; name: HTMLElement; lv: HTMLElement; lvNum: HTMLElement; pts: HTMLElement;
  vital: HTMLElement; hpNum: HTMLElement; hpBar: HTMLProgressElement; hpTrail: HTMLElement;
  kiRow: HTMLElement; kiBar: HTMLProgressElement; kiVal: HTMLElement;
  snare: HTMLElement; stun: HTMLElement; mute: HTMLElement;
  score: HTMLElement; mult: HTMLElement; mon: HTMLElement; jade: HTMLElement; gain: HTMLElement;
  slot1: Skill; slot2: Skill; comp1: Skill; comp2: Skill; shadows: Skill[]; potion: Skill; orb: Skill; dash: Skill;
  xpBar: HTMLProgressElement; xpTxt: HTMLElement;
  world: HTMLElement; weaponTxt: HTMLElement; armorTxt: HTMLElement; meta: HTMLElement; ups: HTMLElement;
  mission: HTMLElement; mTitle: HTMLElement; mBar: HTMLProgressElement; mSub: HTMLElement;
  eventCard: HTMLElement; evKanji: HTMLElement; evTitle: HTMLElement; evBoss: HTMLElement; evWhere: HTMLElement; evPrize: HTMLElement;
  battleCard: HTMLElement; bCombo: HTMLElement; bSpirit: HTMLElement; bInfo: HTMLElement;
  streak: HTMLElement; streakNum: HTMLElement; streakUnit: HTMLElement; streakGrade: HTMLElement; streakBar: HTMLElement;
  bossCard: HTMLElement; bossName: HTMLElement; bossPhase: HTMLElement; bossAffix: HTMLElement;
  bossHp: HTMLProgressElement; bossRank: HTMLElement; bossRankL: HTMLElement; bossLv: HTMLElement; bossStgRow: HTMLElement; bossStg: HTMLProgressElement; bossDazed: HTMLElement;
  bossWardRow: HTMLElement; bossWard: HTMLProgressElement; bossWardName: HTMLElement;
};

let tRefs: THudRefs | null = null;

// the slot's frame: worn iron with chamfered corners, a bronze line inside and a stud on each corner
const SLOT_FRAME = '<svg class="th-sk-f" viewBox="0 0 72 72" aria-hidden="true"><path class="ink" d="M7 1h58l6 6v58l-6 6H7l-6-6V7z"/><path class="iron" d="M8 3.5h56L68.5 8v56L64 68.5H8L3.5 64V8z"/>' +
  '<path class="lit" d="M3 62V7.5L7.5 3H62"/><path class="rim" d="M6.5 6.5h59v59h-59z"/><path class="stud" d="M6 0l6 6-6 6-6-6zM66 0l6 6-6 6-6-6zM6 60l6 6-6 6-6-6zM66 60l6 6-6 6-6-6z"/></svg>';
const skill = (r: string, key: string, label: string, extra = '') =>
  `<div class="th-sk${extra}" data-r="${r}" role="img" aria-label="${label}"><kbd>${key}</kbd>` +
  `<span class="th-sk-g"></span>${SLOT_FRAME}<span class="th-sk-v"></span><span class="th-sk-n"></span></div>`;

function mountTHud(): THudRefs {
  hud.dataset.mode = 't';
  hud.innerHTML =
    `<section class="th-vitals" aria-label="Estado del guerrero">` +
      `<div class="th-rank" data-r="rank" role="img" aria-label="Rango">` +
      RANK_BADGE +
      `<span class="th-rank-l" data-r="rankL"></span><span class="th-rank-p" data-r="rankP"></span>` +
      `<span class="th-rank-tag">RANGO</span>` +
      `</div>` +
      VITALS_FRAME +
      `<div class="th-lv" data-r="lv" role="img"><b data-r="lvNum"></b><span class="th-lv-tag">NIVEL</span></div>` +
      `<div class="th-id">` +
        `<div class="th-crest" data-r="crest"></div>` +
        `<span class="th-name">${BRUSH}<span data-r="name"></span></span>` +
        `<span class="th-pts-badge" data-r="pts" hidden></span>` +
      `</div>` +
      `<div class="th-hp-wrap" data-r="vital">` +
        `<i class="th-hp-trail" data-r="hpTrail" aria-hidden="true"></i>` +
        `<progress class="th-bar th-hp" data-r="hpBar" max="100" value="100" aria-label="Vida"></progress>` +
        `<span class="th-hp-num" data-r="hpNum"></span>` +
      `</div>` +
      `<div class="th-ki-row" data-r="kiRow"><kbd>Z</kbd><progress class="th-bar th-ki" data-r="kiBar" max="100" value="0" aria-label="Energía Ki"></progress><span class="th-ki-val" data-r="kiVal"></span></div>` +
      `<div class="th-purse">` +
        `<span class="th-coin th-score" title="Puntos">${ICON_SCORE}<b data-r="score">0</b><span class="th-mult" data-r="mult" hidden></span></span>` +
        `<span class="th-coin th-mon" title="Mon">${ICON_MON}<b data-r="mon">0</b></span>` +
        `<span class="th-coin th-jade" title="Jade">${ICON_JADE}<b data-r="jade">0</b></span>` +
        `<span class="th-flag th-snare" data-r="snare" hidden>TELARAÑA</span>` +
        `<span class="th-flag th-stun" data-r="stun" hidden>ATURDIDO</span>` +
        `<span class="th-flag th-mute" data-r="mute" hidden>SIN SONIDO</span>` +
      `</div>` +
      `<div class="th-xp-row"><span class="th-xp-track"><progress class="th-bar th-xp" data-r="xpBar" max="100" value="0" aria-label="Experiencia"></progress></span>` +
        `<span class="th-xp-txt" data-r="xpTxt"></span></div>` +
      `<div class="th-gain" data-r="gain" hidden></div>` +
    `</section>` +
    `<section class="th-streak" data-r="streak" role="status" hidden>` +
      `<b data-r="streakNum"></b> ` +
      `<div><span data-r="streakUnit"></span> <strong data-r="streakGrade"></strong>` +
        `<div class="th-streak-time"><i data-r="streakBar"></i></div></div>` +
    `</section>` +
    `<section class="th-hotbar" aria-label="Habilidades">` +
      `<div class="th-skills">` +
        `<div class="th-grp">${skill('slot1', 'O', 'Técnica O')}${skill('slot2', 'P', 'Técnica P')}</div>` +
        `<div class="th-grp">${skill('comp1', 'R', 'Compañero')}${skill('comp2', 'R2', 'Segundo compañero')}${SHADOW_SLOTS.map(slot => skill('shadow' + slot, 'C', 'Sombra', ' th-sk-shadow')).join('')}</div>` +
        `<div class="th-grp">${skill('potion', 'X', 'Poción')}${skill('orb', 'Ñ', 'Orbe elemental')}${skill('dash', 'V', 'Esquiva')}</div>` +
      `</div>` +
    `</section>` +
    `<section class="th-world" data-r="world" aria-label="Progreso del mundo" hidden>` +
      `<div class="th-world-h">PROGRESO</div>` +
      `<div class="th-gear">` +
        `<span class="th-gear-item">${ICON_WEAPON}<span data-r="weaponTxt"></span></span>` +
        `<span class="th-gear-item">${ICON_ARMOR}<span data-r="armorTxt"></span></span>` +
      `</div>` +
      `<div class="th-meta" data-r="meta"></div>` +
      `<div class="th-ups" data-r="ups" hidden></div>` +
    `</section>` +
    `<section class="th-boss" data-r="bossCard" hidden>` +
      `<div class="th-boss-head"><span class="th-boss-name" data-r="bossName"></span><span class="th-boss-phase" data-r="bossPhase"></span></div>` +
      `<div class="th-bhp-row">` +
        `<span class="th-boss-rank" data-r="bossRank" role="img"><b data-r="bossRankL"></b><i data-r="bossLv"></i></span>` +
        `<progress class="th-bar th-bhp" data-r="bossHp" max="100" value="100" aria-label="Vida del jefe"></progress>` +
      `</div>` +
      `<div class="th-ward-row" data-r="bossWardRow" hidden><span class="th-ward-name" data-r="bossWardName"></span><progress class="th-bar th-bward" data-r="bossWard" max="1" value="1" aria-label="Escudo del enemigo"></progress></div>` +
      `<div class="th-stagger-row" data-r="bossStgRow"><progress class="th-bar th-bstg" data-r="bossStg" max="100" value="0" aria-label="Aturdimiento"></progress></div>` +
      `<div class="th-boss-affix" data-r="bossAffix"></div>` +
      `<div class="th-dazed" data-r="bossDazed" hidden>¡ ATURDIDO ! · VULNERABLE</div>` +
    `</section>` +
    `<section class="th-tracker" aria-label="Objetivos">` +
      `<div class="th-trk th-mission" data-r="mission" hidden>` +
        `<div class="th-mtitle" data-r="mTitle"></div>` +
        `<progress class="th-bar th-mbar" data-r="mBar" max="1" value="0" aria-label="Progreso de la misión"></progress>` +
        `<div class="th-msub" data-r="mSub"></div>` +
      `</div>` +
      `<div class="th-trk th-event" data-r="eventCard" hidden>` +
        `<div class="th-ev-kanji" data-r="evKanji"></div>` +
        `<div class="th-ev-body"><div class="th-ev-title" data-r="evTitle"></div><div class="th-ev-boss" data-r="evBoss"></div>` +
        `<div class="th-ev-where" data-r="evWhere"></div><div class="th-ev-where y" data-r="evPrize"></div></div>` +
      `</div>` +
      `<div class="th-trk th-battle" data-r="battleCard" hidden>` +
        `<div><span class="th-bcombo" data-r="bCombo"></span><span class="th-bspirit" data-r="bSpirit"></span></div>` +
        `<div class="th-binfo" data-r="bInfo"></div>` +
      `</div>` +
    `</section>`;
  // Layout is available after the browser sizes the bar. Companions and
  // viewport changes can both move it into the menu buttons' 182 px margin.
  const bar = hud.querySelector<HTMLElement>('.th-hotbar')!;
  const placeBar = () => {
    const lift = bar.offsetWidth > innerWidth - 364 ? '1' : '0';
    if (bar.dataset.lift !== lift) bar.dataset.lift = lift;
  };
  const sizes = new ResizeObserver(placeBar);
  sizes.observe(bar);
  sizes.observe(document.documentElement);
  const q = <T extends HTMLElement>(k: string) => hud.querySelector<T>(`[data-r="${k}"]`)!;
  const sk = (k: string): Skill => {
    const el = q(k);
    return { el, glyph: el.querySelector('.th-sk-g')!, val: el.querySelector('.th-sk-v')!, name: el.querySelector('.th-sk-n')! };
  };
  return {
    rank: q('rank'), rankL: q('rankL'), rankP: q('rankP'),
    streak: q('streak'), streakNum: q('streakNum'), streakUnit: q('streakUnit'), streakGrade: q('streakGrade'), streakBar: q('streakBar'),
    crest: q('crest'), name: q('name'), lv: q('lv'), lvNum: q('lvNum'), pts: q('pts'),
    vital: q('vital'), hpNum: q('hpNum'), hpBar: q('hpBar'), hpTrail: q('hpTrail'),
    kiRow: q('kiRow'), kiBar: q('kiBar'), kiVal: q('kiVal'),
    snare: q('snare'), stun: q('stun'), mute: q('mute'),
    score: q('score'), mult: q('mult'), mon: q('mon'), jade: q('jade'), gain: q('gain'),
    slot1: sk('slot1'), slot2: sk('slot2'), comp1: sk('comp1'), comp2: sk('comp2'), shadows: SHADOW_SLOTS.map(slot => sk('shadow' + slot)),
    potion: sk('potion'), orb: sk('orb'), dash: sk('dash'),
    xpBar: q('xpBar'), xpTxt: q('xpTxt'),
    world: q('world'), weaponTxt: q('weaponTxt'), armorTxt: q('armorTxt'), meta: q('meta'), ups: q('ups'),
    mission: q('mission'), mTitle: q('mTitle'), mBar: q('mBar'), mSub: q('mSub'),
    eventCard: q('eventCard'), evKanji: q('evKanji'), evTitle: q('evTitle'), evBoss: q('evBoss'), evWhere: q('evWhere'), evPrize: q('evPrize'),
    battleCard: q('battleCard'), bCombo: q('bCombo'), bSpirit: q('bSpirit'), bInfo: q('bInfo'),
    bossCard: q('bossCard'), bossName: q('bossName'), bossPhase: q('bossPhase'), bossAffix: q('bossAffix'),
    bossHp: q('bossHp'), bossRank: q('bossRank'), bossRankL: q('bossRankL'), bossLv: q('bossLv'), bossStgRow: q('bossStgRow'), bossStg: q('bossStg'), bossDazed: q('bossDazed'),
    bossWardRow: q('bossWardRow'), bossWard: q('bossWard'), bossWardName: q('bossWardName')
  };
}

function setText(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}

/** one action-bar key: `icon` is a picture url or inline svg; `p` 0..1 uncovers it clockwise, `ready` lights it up.
 *  `portrait` pictures (companions) fill the whole key, `shadow` figures stand lit against a glow, the rest sit inside
 *  it like an emblem */
const shownIcon = new WeakMap<HTMLElement, string>();
function setSkill(s: Skill, o: {
  icon: string; art?: 'portrait' | 'shadow'; name: string; color: string; p: number; ready: boolean; val: string; kind?: string;
  /** a thin bar along the bottom, 0..1: a companion's life, the orb's next charge */
  bar?: number
}) {
  s.el.hidden = false;
  s.el.dataset.ready = o.ready ? '1' : '0';
  if (o.kind) s.el.dataset.kind = o.kind; else delete s.el.dataset.kind;
  s.el.style.setProperty('--c', o.color);
  s.el.style.setProperty('--p', Math.max(0, Math.min(1, o.p)).toFixed(3));
  s.el.dataset.bar = o.bar === undefined ? '0' : '1';
  if (o.bar !== undefined) s.el.style.setProperty('--bar', Math.max(0, Math.min(1, o.bar)).toFixed(3));
  if (shownIcon.get(s.glyph) !== o.icon) {
    shownIcon.set(s.glyph, o.icon);
    // drawn twice: dark and grey underneath, in colour on top, uncovered from the bottom as it charges
    const pic = o.icon.startsWith('<') ? o.icon : `<img src="${o.icon}" alt="" draggable="false" decoding="async">`;
    s.glyph.innerHTML = `<span class="off">${pic}</span><span class="on">${pic}</span>`;
    s.el.dataset.art = o.art ?? 'emblem';
  }
  if (s.name.textContent !== o.name) s.name.textContent = o.name;
  setText(s.val, o.val);
  const label = `${o.name}: ${o.val || (o.ready ? 'lista' : '')}`;
  if (s.el.getAttribute('aria-label') !== label) s.el.setAttribute('aria-label', label);
}

let dashMax = 0.75;
// One notice above the player. Keep only the latest weapon upgrade
// while a combat cue occupies the space, even when both arrive on the same frame.
let msgTimer = 0;
let pendingMastery: string | undefined;
let masteryReadTime = 0;

export function showMastery(w: Weapon, level: number, damage: number, maxed: boolean) {
  pendingMastery = `${w.name} +${level} · Daño +${damage} %` + (maxed ? '\nMasa puede despertarla con piezas.' : '');
  if (msgEl.dataset.kind === 'mastery') msgTimer = 0;
}

export function showMsg(t: string, d = 1.8, style?: 'portal' | 'mastery' | 'upgrade' | 'dialogue') {
  if (!t) {
    msgTimer = 0;
    msgEl.classList.remove('visible');
    msgEl.replaceChildren();
    return;
  }
  const [first, ...details] = t.trim().split('\n');
  const warning = first.startsWith('⚠');
  const title = first.replace(/^([✦—⚠])\s*(.+?)\s*\1$/, '$2').replace(/^¡\s+(.+?)\s+!$/, '¡$1!');
  const heading = document.createElement('strong');
  heading.textContent = warning ? `⚠ ${title}` : title;
  msgEl.dataset.kind = warning ? 'warning' : style ?? 'info';
  msgEl.replaceChildren(heading);
  for (const line of details) {
    const detail = document.createElement('span');
    detail.textContent = line;
    msgEl.append(detail);
  }
  msgEl.classList.add('visible');
  // Preserve shorter combat cues. Allow a little more reading time for loot and instructions.
  const limit = style === 'dialogue' ? 2.5 : details.length >= 2 || t.length > 80 ? 2.35 : details.length || t.length > 40 ? 1.85 : 1.4;
  msgTimer = Math.min(d, limit);
  if (style === 'mastery') masteryReadTime = 0;
}

export function updateMsg(dt: number) {
  if (state.dead || !state.playing) {
    if (state.dead) promptEl.textContent = '';
    pendingMastery = undefined;
    if (msgTimer > 0) showMsg('');
    return;
  }
  if (state.menu || state.bigMap) return;
  if (msgTimer > 0) {
    msgTimer = Math.max(0, msgTimer - dt);
    // If interrupted before it could be read, the upgrade gets another chance.
    if (pendingMastery && msgEl.dataset.kind === 'mastery') {
      masteryReadTime += dt;
      if (masteryReadTime >= 1) pendingMastery = undefined;
    }
    if (!msgTimer) msgEl.classList.remove('visible');
  }
  if (!msgTimer && pendingMastery) {
    showMsg(pendingMastery, 2, 'mastery');
  }
}

function findTrackedFoe() {
  let foe: (typeof enemies)[number] | null = null, fd = 40;
  for (const e of combatRoster()) {
    const def = KINDS[e.kind];
    if (e.eclipseGuards || e.hp <= 0) continue;
    if ((!def.boss && !def.elite) || e.state === 'idle' || e.state === 'return') continue;
    const d = Math.hypot(e.g.position.x - player.pos.x, e.g.position.z - player.pos.z);
    if (d >= 40 || (foe && KINDS[foe.kind].boss && !def.boss)) continue;
    if (d < fd || (def.boss && foe && !KINDS[foe.kind].boss)) { fd = d; foe = e; }
  }
  return foe;
}

function updateTHud() {
  if (!tRefs) tRefs = mountTHud();
  const r = tRefs;
  const lv = level(), free = freePoints(), xf = xpFrac();

  // ---- hunter rank badge (top left): pops and flashes when the level carries you into a new rank
  const rk = rankAt(lv);
  if (rk !== shownRank) {
    const [c, hi, dk] = RANK_COLORS[rk];
    r.rank.style.setProperty('--rk', c); r.rank.style.setProperty('--rk-hi', hi); r.rank.style.setProperty('--rk-dk', dk);
    r.rank.dataset.rank = rk;
    r.rankL.textContent = rk[0];
    r.rankP.textContent = rk.slice(1);
    r.rank.setAttribute('aria-label', `Rango ${rk}`);
    if (shownRank) {   // not on the first draw: only a real climb is celebrated
      r.rank.classList.remove('th-rank-up'); void r.rank.offsetWidth; r.rank.classList.add('th-rank-up');
      rankPopT = performance.now();
      showMsg(`¡ RANGO ${rk} !`, 2.4);
    }
    shownRank = rk;
  } else if (rankPopT && performance.now() - rankPopT > 1600) { r.rank.classList.remove('th-rank-up'); rankPopT = 0; }

  // ---- vitals (top left)
  setText(r.crest, cls().kanji);
  setText(r.name, (look.name || cls().name).toUpperCase());
  if (r.lv.getAttribute('aria-label') !== `Nivel ${lv}`) {
    r.lvNum.textContent = `${lv}`;
    r.lv.dataset.digits = `${`${lv}`.length}`;
    r.lv.setAttribute('aria-label', `Nivel ${lv}`);
  }
  r.pts.hidden = !free;
  if (free) r.pts.textContent = `+${free} U`;

  const hp = Math.max(0, Math.ceil(player.hp)), maxHp = Math.max(1, Math.round(player.maxHp));
  setText(r.hpNum, `${hp} / ${maxHp}`);
  r.hpBar.max = maxHp;
  r.hpBar.value = Math.min(maxHp, hp);
  r.vital.dataset.low = player.hp / maxHp < 0.3 ? '1' : '0';
  const now = performance.now(), dt = Math.min(0.2, (now - (hpTrailAt || now)) / 1000), frac = Math.min(1, hp / maxHp);
  hpTrailAt = now;
  if (frac >= hpTrail) { hpTrail = frac; hpTrailHold = 0; }
  else if ((hpTrailHold += dt) > 0.45) hpTrail = Math.max(frac, hpTrail - dt * 0.9);
  r.hpTrail.style.width = `${(hpTrail * 100).toFixed(2)}%`;
  r.vital.dataset.hit = hpTrail - frac > 0.01 ? '1' : '0';

  // Ki: fills while you fight or focus (Z); once unleashed the bar drains over the seconds of power left
  const kiOn = state.kiT > 0, kiFull = !kiOn && state.ki >= 1;
  r.kiRow.dataset.state = kiOn ? 'on' : kiFull ? 'full' : state.kiCharging ? 'focus' : '';
  r.kiBar.value = Math.floor((kiOn ? state.kiT / KI_BURST : state.ki) * 100);
  setText(r.kiVal, kiOn ? `×${KI_POWER} ${state.kiT.toFixed(1)}s` : kiFull ? 'LIBERAR' : `${Math.floor(state.ki * 100)}%`);

  setText(r.score, fmt(state.score));
  r.mult.hidden = state.mult <= 1;
  if (state.mult > 1) r.mult.textContent = `×${state.mult}`;
  setText(r.mon, fmt(state.mon));
  setText(r.jade, fmt(state.jade));
  r.gain.hidden = state.gainT <= 0;
  if (state.gainT > 0) {
    r.gain.textContent = state.gain;
    r.gain.style.opacity = Math.min(1, state.gainT).toFixed(2);
  }
  r.snare.hidden = player.snareT <= 0;
  r.stun.hidden = player.stunT <= 0;
  r.mute.hidden = !sfx.muted;

  // ---- action bar (bottom centre)
  const tech = (s: Skill, id: typeof state.technique, charge: number) => {
    const t = TECHNIQUES[id], ready = charge >= 1;
    setSkill(s, { icon: techniqueImage(id), name: t.short, color: hex(t.color), p: charge, ready, val: ready ? '' : `${Math.floor(charge * 100)}%` });
  };
  tech(r.slot1, state.technique, state.special);
  tech(r.slot2, state.technique2, state.special2);

  const comps = companionStatuses();
  const comp = (s: Skill, c?: CompanionStatus) => {
    if (!c) { s.el.hidden = true; return; }
    const color = hex(c.def.color);
    const name = c.def.short;
    const icon = c.def.shadow ? itemImage('sombras', c.def.shadow) : itemImage('companeros', c.id);
    const art = c.def.shadow ? 'shadow' : 'portrait';
    if (c.alive) {
      // summoned: the dial becomes its life
      const f = Math.max(0, Math.min(1, c.hp / Math.max(1, c.maxHp)));
      const count = c.id === 'esqueleto' || c.id === 'soldado' || c.id === 'batallon' ? `×${c.members} ` : '';
      setSkill(s, { icon, art, name, color: f > 0.5 ? '#5fe3a1' : f > 0.25 ? '#ffc957' : '#ff4d40', p: 1, bar: f, ready: false, val: `${count}${Math.ceil(c.hp)}`, kind: 'alive' });
    } else {
      const ready = c.charge >= 1;
      setSkill(s, { icon, art, name, color, p: c.charge, ready, val: ready ? '' : `${Math.floor(c.charge * 100)}%` });
    }
  };
  comp(r.comp1, comps[0]);
  comp(r.comp2, comps[1]);
  const shadows = shadowStatuses();
  r.shadows.forEach((skill, i) => comp(skill, shadows[i]));

  setSkill(r.potion, { icon: POTION_IMAGE, name: 'Poción', color: '#ff5a5a', p: state.potions > 0 ? 1 : 0, ready: state.potions > 0, val: `×${state.potions}`, kind: 'count' });

  const orbEl = state.rangedElement;
  if (!orbEl) r.orb.el.hidden = true;
  else {
    const orb = ORB_INFO[orbEl], full = state.rangedCharges >= MAX_RANGED_CHARGES;
    setSkill(r.orb, {
      icon: orbImage(orbEl), name: orb.short, color: hex(orb.color), p: full ? 1 : state.rangedCharge, bar: full ? undefined : state.rangedCharge,
      ready: state.rangedCharges > 0, val: `${state.rangedCharges}/${MAX_RANGED_CHARGES}`, kind: 'count'
    });
  }

  if (player.dashCd <= 0) dashMax = 0;
  else dashMax = Math.max(dashMax, player.dashCd);
  const dashP = player.dashCd > 0 ? 1 - player.dashCd / Math.max(0.01, dashMax) : 1;
  setSkill(r.dash, { icon: DASH_IMAGE, name: 'Esquiva', color: '#87efbd', p: dashP, ready: player.dashCd <= 0, val: player.dashCd > 0 ? player.dashCd.toFixed(1) : '' });

  r.xpBar.max = 100;
  r.xpBar.value = lv >= MAX_LEVEL ? 100 : Math.floor(xf * 100);
  r.xpBar.dataset.max = lv >= MAX_LEVEL ? '1' : '0';
  setText(r.xpTxt, lv >= MAX_LEVEL ? 'LEYENDA' : `${fmt(xp())} / ${fmt(xpNeed())} XP · ${Math.floor(xf * 100)}%`);

  // ---- world progress, gear and upgrades: only while the map (N) is open
  const mapOpen = state.bigMap && !state.menu;
  r.world.hidden = !mapOpen;
  hud.dataset.map = mapOpen ? '1' : '0';
  if (mapOpen) {
    r.weaponTxt.textContent = weaponDisplayName(weapon());
    r.armorTxt.textContent = cls().garbName && state.armor === 'kimono' ? cls().garbName! : armorDisplayName(armor());
    const lairs = camps.filter(c => !c.route && !c.temp && !c.wildlife), cleared = lairs.filter(c => !c.roster.length).length;
    const lib = liberatedCount();
    r.meta.innerHTML =
      `<span>Récord <b>${fmt(state.best)}</b></span>` +
      `<span>Bajas <b>${state.kills}</b></span>` +
      `<span>Guaridas <b>${cleared}/${lairs.length}</b></span>` +
      `<span>Cofres <b>${state.chests}/${state.chests + chestsLeft()}</b></span>` +
      `<span>Lugares <b>${discovered.size}/${placeCount()}</b></span>` +
      `<span>Pueblos <b class="${lib.done ? 'jade' : ''}">${lib.done}/${lib.total}</b></span>` +
      `<span class="th-threat">${esc(threatLabel())}</span>`;
    const ups = upgradeList();
    r.ups.hidden = !ups;
    if (ups) r.ups.innerHTML = ups.split(' · ').map(u => `<span class="th-up">${esc(u)}</span>`).join('');
  }

  // ---- tracker (right, under the minimap)
  const dng = dungeonStatus();
  const m = dng ? null : liberationStatus();
  r.mission.hidden = !dng && !m;
  if (dng) {
    r.mTitle.textContent = dng.isKuro ? 'CASTILLO KURO · INTERIOR' : `MAZMORRA · ${dng.name.toUpperCase()}${dng.hard ? ' · DIFÍCIL' : ''}`;
    r.mBar.max = Math.max(1, dng.totalRooms);
    r.mBar.value = dng.clearedRooms;
    const bossTxt = dng.returnPortalOpen
      ? ' · Portal de regreso abierto'
      : dng.totalBosses > 1
        ? ` · Jefes ${dng.bossesDefeated}/${dng.totalBosses} · Final: ${dng.bossName}`
        : ` · Jefe: ${dng.bossName}`;
    r.mSub.textContent = `${dng.zone} · Salas ${dng.clearedRooms}/${dng.totalRooms} · Cofres ${dng.openedChests}/${dng.totalChests}${bossTxt}`;
  } else if (m) {
    r.mTitle.textContent = `MISIÓN · LIBERAR ${m.name.toUpperCase()}`;
    r.mBar.max = Math.max(1, m.total);
    r.mBar.value = m.cleared;
    const bossTxt = m.liveBosses.length ? ` · Jefe${m.liveBosses.length > 1 ? 's' : ''}: ${m.liveBosses.join(', ')}` : ' · Jefes abatidos';
    r.mSub.textContent = `Zonas ${m.cleared}/${m.total} · ${m.remainingFoes} oni restantes${bossTxt}`;
  }

  const ev = activeWorldEvent();
  const raid = villageRaidStatus();
  r.eventCard.hidden = !ev && !raid;
  if (raid) {
    r.eventCard.style.setProperty('--ev', raid.colorHex);
    r.evKanji.textContent = raid.kanji;
    r.evTitle.textContent = raid.name;
    r.evBoss.textContent = raid.warning ? `Ataque en ${raid.warning} s · 2 jefes`
      : raid.fighting ? `${raid.remaining} restantes · Jefes vivos ${raid.bossesLeft}/2` : `¡Bajo ataque! · Quedan ${raid.response} s`;
    r.evWhere.textContent = raid.bosses || 'Acaba con la escolta';
    r.evPrize.hidden = raid.fighting;
    r.evPrize.textContent = raid.nearby ? 'Defiende la plaza' : `${raid.compass} · ${raid.dist} m · N para ir en ayuda`;
  } else if (ev) {
    r.eventCard.style.setProperty('--ev', ev.colorHex);
    r.evKanji.textContent = ev.kanji;
    r.evTitle.textContent = `EVENTO · ${ev.name.toUpperCase()}`;
    r.evBoss.textContent = `${ev.bossName} · nv. ${ev.bossLevel}`;
    r.evPrize.hidden = !ev.prize;
    r.evPrize.textContent = ev.prize;
    r.evWhere.textContent = ev.fighting ? '¡ EN COMBATE COLOSAL !'
      : `${ev.dist > 28 ? `${ev.compass} · ${ev.dist} m · ` : ''}se desvanece en ${ev.timeLeft} s si no lo enfrentas`;
  }

  const b = battleStatus();
  r.battleCard.hidden = !b;
  if (b) {
    r.bCombo.textContent = `COMBO ×${b.combo}`;
    r.bSpirit.textContent = b.spirit > 1 ? `ESPÍRITU +${Math.round((b.spirit - 1) * 100)}%` : '';
    r.bInfo.textContent = b.incoming != null
      ? `Oleada ${b.wave! + 1}/${b.waves} en ${b.incoming.toFixed(1).replace('.', ',')} s · en pie ${b.left}`
      : b.wave ? `Oleada ${b.wave}/${b.waves} · bajas ${b.kills} · en pie ${b.left}`
      : `bajas ${b.kills} · quedan ${b.left} · remates ${b.finishers}`;
  }

  // ---- boss (top centre)
  const foe = findTrackedFoe();
  r.bossCard.hidden = !foe;
  if (foe) {
    const def = KINDS[foe.kind];
    r.bossName.textContent = def.name.toUpperCase();
    r.bossPhase.hidden = !def.boss;
    const fight = dungeonFight(foe.kind, foe.camp.dungeonRoom, foe.camp.boss, state.inKuroCastle);
    if (def.boss) r.bossPhase.textContent = `FASE ${phaseNumbers[(foe.phase ?? (foe.enraged ? 2 : 1)) - 1]}${fight ? ' / IV' : ''}`;
    // its level classification, on the hunter scale (E … S++): the oni grow with your level (foe-scaling.ts);
    // the Rōnin Maldito may come above it (ronin-maldito.ts)
    const flv = foe.fixedLevel ?? (lv + foeLevelBonus(foe)), frk = rankAt(flv);
    if (r.bossRank.dataset.rank !== frk) {
      const [c, hi, dk] = RANK_COLORS[frk];
      r.bossRank.style.setProperty('--rk', c); r.bossRank.style.setProperty('--rk-hi', hi); r.bossRank.style.setProperty('--rk-dk', dk);
      r.bossRank.dataset.rank = frk;
      r.bossRankL.textContent = frk;
    }
    r.bossLv.textContent = `NV ${flv}`;
    r.bossRank.setAttribute('aria-label', `Rango ${frk} · nivel ${flv}`);
    const affix = affixLabel(foe);
    const technique = def.boss && chargingBreaker(foe) ? 'Onda expansiva · esquiva'
      : foe === veiled ? 'Velo del eclipse'
      : (def.boss || def.creature || foe.kind === 'xiakeMaldito') && foe.state === 'windup' ? foe.attack?.move.title : undefined;
    r.bossAffix.hidden = !affix && !technique;
    r.bossAffix.textContent = technique ? '⚠ ' + technique.toUpperCase() : affix;
    r.bossAffix.dataset.warn = technique ? '1' : '0';
    const ward = wardInfo(foe.eclipseMaster ?? foe);
    r.bossHp.max = Math.max(1, foe.maxHp);
    r.bossHp.value = Math.max(0, ward && !foe.eclipseMaster ? ward.lock : foe.hp);
    r.bossWardRow.hidden = !ward;
    if (ward) {
      r.bossWardRow.style.setProperty('--w', ward.color);
      r.bossWardName.textContent = foe.eclipseMaster
        ? `WETZERMON · FASE II · GUARDIANES EN PIE ${Math.round(ward.frac * 2)}/2`
        : `${ward.name.toUpperCase()} · ROMPE EL ESCUDO`;
      r.bossWard.value = ward.frac;
    }
    const hasStagger = !!(foe.staggerNeed && foe.staggerNeed > 0) && (!ward || !!foe.eclipseMaster);
    const dazed = (foe.dazedT ?? 0) > 0;
    r.bossStgRow.hidden = !hasStagger || dazed;
    r.bossDazed.hidden = !dazed;
    if (hasStagger && !dazed) {
      r.bossStg.max = foe.staggerNeed!;
      r.bossStg.value = Math.min(foe.staggerNeed!, foe.stagger ?? 0);
    }
  }
}

let shownKills = 0;
function updateKillStreak(r: THudRefs) {
  const el = r.streak;
  const { count, remaining } = killStreak;
  if (!count || state.dead || !state.playing || state.menu || state.photo || state.bigMap) {
    if (!count || state.dead || !state.playing) shownKills = 0;
    if (!el.hidden) el.hidden = true;
    return;
  }
  if (el.hidden) el.hidden = false;
  if (shownKills !== count) {
    shownKills = count;
    const grade = killStreak.grade!;
    const promoted = r.streakGrade.textContent !== grade.label;
    el.style.setProperty('--ink', grade.color);
    r.streakNum.textContent = String(count);
    r.streakUnit.textContent = count === 1 ? 'Baja' : 'Bajas';
    r.streakGrade.textContent = grade.label;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.getAnimations().forEach(a => a.cancel());
      el.animate([
        { scale: '0.82', translate: '-14px 4px' },
        { scale: promoted ? '1.22' : '1.1', translate: '3px -1px', offset: 0.26 },
        { scale: '1', translate: '0 0' }
      ], { duration: promoted ? 320 : 220, easing: 'ease-out' });
    }
  }
  r.streakBar.style.transform = `scaleX(${killStreak.fraction})`;
  el.style.opacity = String(Math.min(1, remaining / 0.65));
}

let hudT = 0;
// Every view (3D, ASCII…) shares the same card HUD for life, ki, techniques and progress.
export function updateHud(dt: number, force = false) {
  if (state.dead) {
    if (!document.body.hasAttribute('data-defeat')) document.body.setAttribute('data-defeat', '');
    if (state.deathTime >= DEFEAT_MENU_DELAY && !defeat.open) showDeathScreen();
    return;
  }
  if (tRefs) updateKillStreak(tRefs);
  hudT -= dt;
  if (hudT > 0 && !force) return;
  hudT = 0.05;
  setText(promptEl, state.menu ? '' : state.prompt);
  updateTHud();
}

const defeat = document.querySelector<HTMLDialogElement>('#defeat')!;
function showDeathScreen() {
  document.exitPointerLock?.();
  const record = state.score > 0 && state.score >= state.best ? 'Nuevo récord' : `Récord ${fmt(state.best)}`;
  defeat.querySelector('p')!.textContent = `Nivel ${level()}  ·  ${fmt(state.score)} puntos  ·  ${state.kills} ${state.kills === 1 ? 'baja' : 'bajas'}  ·  ${record}`;
  dispatchEvent(new Event('ronin:overlay'));
  defeat.showModal();
}
