import { ARMORS, armor, ownsArmor, wearArmor, type Armor } from './armor';
import { cls, hasFixedArmor } from './classes';
import { closeMenu, menuStatus, openMenu, type MenuRow, type StatBar } from './menu';
import { dressUp } from './outfit';
import { sfx } from './sfx';
import { state } from './state';
import { equipTechnique, SLOT_KEY, slotOf, TECHNIQUES, type Slot } from './techniques';
import { UPGRADES, lvl, roman, type UpgradeId } from './upgrades';
import { battle } from './battle';
import { cinematicActive } from './cinematic';
import { saveVault } from './vault';
import { weaponNotices } from './weapon-rewards';
import './weapon-rewards.css';
import { WEAPONS, equip, owns, weapon, weaponById, type Weapon } from './weapons';
import {
  MAX_WEAPON_LEVEL, weaponCharge, weaponDisplayName, weaponDmg, weaponHeal,
  weaponLevel, weaponMasteryText, weaponNextBonusText, weaponReach, weaponSpeed
} from './weapon-upgrades';
import { toggleLevelMenu } from './level-menu';
import {
  freePoints, level, MAX_RANK, rank, rankCharge, rankCost, rankPower, ROMAN, upgradeTechnique
} from './progression';
import {
  COMPANIONS, DUAL_COMPANION_LEVEL, companionSlotOf, equipCompanion, maxCompanionSlots, type CompanionDef
} from './companions';

export const inventoryButton = document.querySelector<HTMLButtonElement>('#inventory-btn')!;
const viewed = new Set<string>();
function ownedWeapons() {
  const fresh = state.newWeapons.map(id => weaponById(id)!);
  return [...fresh, ...WEAPONS.filter(w => owns(w.id) && !state.newWeapons.includes(w.id))];
}
/** legendary gear (progression.ts) has no picture of its own yet: it shows its closest kin */
const IMAGE_KIN: Record<string, string> = {
  kusanagi: 'masamune', 'ame-nuboko': 'yari-marea', 'hoo-tsubasa': 'gemelas-ocaso', tenrai: 'espada-montana', mugen: 'aurora',
  // the newer techniques borrow the picture of a kindred one
  iai: 'tajos', rueda: 'campana', palma: 'feijian', flechas: 'petalos', tornado: 'viento', meteoro: 'cuatroLlamas', hielo: 'agua', tierra: 'rayo', espectros: 'tajos',
  kongo: 'tetsubo-monje', jizo: 'shakujo', fudo: 'bishamon',
  'estoque-plata': 'sakura', 'estoque-ambar': 'raiken', 'estoque-estrella': 'aurora',
  'odachi-niebla': 'nodachi', 'odachi-carmesi': 'muramasa', 'odachi-eclipse': 'susanoo',
  'zanbato-hierro': 'espada-forja', 'zanbato-jade': 'espada-montana', 'zanbato-sol': 'espada-montana',
  matadragones: 'espada-montana', 'carmesi-sangre': 'muramasa', 'colmillo-oni': 'espada-forja',
  'verdugo-luna': 'espada-montana', 'alas-eclipse': 'masamune',
  'espada-fuego': 'kagutsuchi', 'espada-fuego-verde': 'aurora', 'espada-fuego-purpura': 'kogarasu', 'espada-fuego-blanco': 'masamune',
  'kuro-odachi': 'muramasa', 'martillo-raijin': 'susanoo', 'filo-ikazuchi': 'raiken',
  'hoja-enma': 'masamune', 'lanza-bosque': 'guandao',
  'lanza-hueso': 'yari-marea', 'hoz-ceniza': 'muramasa',
  'katana-vagabundo': 'katana',
  neon: 'kurogane', kagutsuchi: 'hachiman', raijin: 'oyoroi', 'fuego-negro': 'kurogane', 'coraza-sepulcral': 'lacado', 'manto-tengu': 'garza',
  'tunica-fuego': 'monje', 'tunica-neon': 'monje', 'tunica-fuego-blanco': 'monje', 'tunica-fuego-negro': 'monje',
  'yoroi-shuten': 'hachiman', 'coraza-escarcha': 'tsukuyomi', 'coraza-tambor': 'oyoroi'
};
const itemImage = (group: string, id: string) => `${import.meta.env.BASE_URL}inventory/${group}/${IMAGE_KIN[id] ?? id}.webp`;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const cap = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
const fmt = (n: number, digits = 2) => n.toFixed(digits).replace(/\.?0+$/, '');
const clamp01 = (v: number) => Math.max(0.04, Math.min(1, v));

const FORM_LABEL: Record<string, string> = {
  katana: 'Katana', dual: 'Doble tajo', rapier: 'Estocada', odachi: 'Ōdachi',
  broad: 'Mandoble', cleaver: 'Gran hoja', spear: 'Lanza', staff: 'Bastón'
};
const FX_LABEL: Record<string, string> = {
  bolts: 'Relámpagos', blood: 'Carmesí', feathers: 'Plumas', stars: 'Estelar', flames: 'Llamas'
};

function speedLabel(w: Weapon, spd: number) {
  if (w.form === 'cleaver') return 'Muy pesada';
  if (w.form === 'broad') return 'Lenta';
  if (w.form === 'odachi') return 'Gran arco';
  if (w.form === 'rapier') return 'Estocada veloz';
  if (w.form === 'dual') return 'Doble tajo';
  return spd < 0.8 ? 'Muy rápida' : spd < 0.97 ? 'Rápida' : spd > 1.15 ? 'Lenta' : 'Normal';
}

function weaponStatBars(w: Weapon, eq: Weapon, isEq: boolean): StatBar[] {
  const dmg = weaponDmg(w), eqDmg = weaponDmg(eq);
  const spd = weaponSpeed(w), eqSpd = weaponSpeed(eq);
  const rch = weaponReach(w), eqRch = weaponReach(eq);
  const lv = weaponLevel(w.id);

  const dDmg = isEq ? 0 : dmg - eqDmg;
  const dSpd = isEq ? 0 : (1 / spd) - (1 / eqSpd);
  const dSpdPct = Math.round(((eqSpd / spd) - 1) * 100);
  const dRch = isEq ? 0 : rch - eqRch;

  return [
    {
      label: 'Daño',
      value: clamp01(dmg / Math.max(5, dmg, eqDmg)),
      text: `×${fmt(dmg)}`,
      delta: Math.abs(dDmg) > 0.005 ? dDmg : 0,
      deltaText: Math.abs(dDmg) > 0.005 ? `${dDmg > 0 ? '+' : '−'}${fmt(Math.abs(dDmg))}` : undefined
    },
    {
      label: 'Velocidad',
      value: clamp01((1 / spd) / 1.6),
      text: speedLabel(w, spd),
      delta: Math.abs(dSpdPct) >= 2 ? dSpd : 0,
      deltaText: Math.abs(dSpdPct) >= 2 ? `${dSpdPct > 0 ? '+' : '−'}${Math.abs(dSpdPct)}%` : undefined
    },
    {
      label: 'Alcance',
      value: clamp01((rch + 0.35) / 1.85),
      text: Math.abs(rch) > 0.005 ? `${rch > 0 ? '+' : '−'}${fmt(Math.abs(rch))} m` : 'Normal',
      delta: Math.abs(dRch) > 0.01 ? dRch : 0,
      deltaText: Math.abs(dRch) > 0.01 ? `${dRch > 0 ? '+' : '−'}${fmt(Math.abs(dRch))} m` : undefined
    },
    {
      label: 'Temple',
      value: lv / MAX_WEAPON_LEVEL,
      text: lv >= MAX_WEAPON_LEVEL ? `+${MAX_WEAPON_LEVEL} MÁX` : `+${lv} / ${MAX_WEAPON_LEVEL}`
    }
  ];
}

function weaponChips(w: Weapon): string[] {
  const chips: string[] = [];
  if (w.form && FORM_LABEL[w.form]) chips.push(FORM_LABEL[w.form]);
  const heal = weaponHeal(w);
  if (heal) chips.push(`Cura +${heal} vida/golpe`);
  const chg = weaponCharge(w);
  if (chg) chips.push(`Carga +${Math.round(chg * 100)}%`);
  if (w.form === 'staff' || w.daze) chips.push(w.daze && w.daze > 1 ? 'Aturde mucho' : 'Aturde');
  if (w.fx.extra && FX_LABEL[w.fx.extra]) chips.push(`Efecto: ${FX_LABEL[w.fx.extra]}`);
  return chips;
}

function armorStatBars(a: Armor, eq: Armor, isEq: boolean): StatBar[] {
  const dHp = isEq ? 0 : a.hp - eq.hp;
  const dGuard = isEq ? 0 : Math.round((a.guard - eq.guard) * 100);
  const mob = ((a.run ?? 1) + (1 / (a.dash ?? 1))) / 2;
  const eqMob = ((eq.run ?? 1) + (1 / (eq.dash ?? 1))) / 2;
  const dMob = isEq ? 0 : Math.round((mob - eqMob) * 100);

  const bars: StatBar[] = [
    {
      label: 'Vida máx.',
      value: a.hp ? clamp01(a.hp / 360) : 0,
      text: a.hp ? `+${a.hp}` : 'Sin bono',
      delta: dHp,
      deltaText: dHp ? `${dHp > 0 ? '+' : '−'}${Math.abs(dHp)}` : undefined
    },
    {
      label: 'Defensa',
      value: a.guard ? clamp01(a.guard / 0.7) : 0,
      text: a.guard ? `−${Math.round(a.guard * 100)}% daño` : '0%',
      delta: dGuard,
      deltaText: dGuard ? `${dGuard > 0 ? '+' : '−'}${Math.abs(dGuard)}%` : undefined
    },
    {
      label: 'Movilidad',
      value: clamp01((mob - 0.7) / 0.65),
      text: mob > 1.05 ? 'Ágil' : mob < 0.96 ? 'Pesada' : 'Equilibrada',
      delta: Math.abs(dMob) >= 2 ? dMob : 0,
      deltaText: Math.abs(dMob) >= 2 ? `${dMob > 0 ? '+' : '−'}${Math.abs(dMob)}%` : undefined
    }
  ];
  if (a.regen) {
    bars.push({
      label: 'Regeneración',
      value: clamp01(a.regen / 6),
      text: `+${a.regen} vida/s`
    });
  }
  return bars;
}

function armorChips(a: Armor): string[] {
  const chips: string[] = [];
  if (a.dash) chips.push(a.dash < 1 ? 'Esquiva más frecuente' : 'Esquiva más lenta');
  if (a.run) chips.push(a.run > 1 ? 'Carrera más rápida' : 'Carrera más lenta');
  if (a.regen) chips.push(`Regenera +${a.regen}/s`);
  if (!a.hp && !a.guard) chips.push('Vestimenta ligera');
  return chips;
}

function companionStatBars(c: CompanionDef): StatBar[] {
  return [
    { label: 'Vitalidad', value: clamp01(c.hpRatio), text: `${Math.round(c.hpRatio * 100)}% de tu vida` },
    { label: 'Ataque', value: clamp01(c.dmg / 40), text: `${c.dmg} daño` },
    { label: 'Velocidad', value: clamp01(c.speed / 12), text: c.speed >= 9 ? 'Muy veloz' : c.speed >= 6.5 ? 'Ágil' : 'Firme' },
    { label: 'Recarga', value: clamp01(1 - (c.rechargeTime - 8) / 30), text: `${c.rechargeTime} s` }
  ];
}

function inventoryRows(): MenuRow[] {
  const eqW = weapon();
  const ownedW = ownedWeapons();
  const rows: MenuRow[] = [{
    label: 'Armas', kanji: '刀', head: true,
    sub: `Equipada: ${weaponDisplayName(eqW)} · ${ownedW.length} ${ownedW.length === 1 ? 'arma' : 'armas'}`
  }];
  for (const w of ownedW) {
    const equipped = state.weapon === w.id;
    const lv = weaponLevel(w.id);
    rows.push({
      label: weaponDisplayName(w),
      fresh: state.newWeapons.includes(w.id),
      preview() { viewed.add(w.id); },
      sub: `Daño ×${fmt(weaponDmg(w))} · ${speedLabel(w, weaponSpeed(w))}${lv > 0 ? ` · +${lv}` : ''}`,
      value: equipped ? 'equipada' : 'equipar',
      cta: equipped ? 'Arma equipada' : 'Equipar arma',
      cls: equipped ? 'y' : 'b',
      equipped,
      tag: w.legend ? (w.bossDrop ? 'LEGENDARIA · CALAMIDAD' : 'LEGENDARIA · MASA') : w.bossDrop ? 'RELIQUIA DE JEFE' : undefined,
      image: itemImage('armas', w.id),
      accent: hex(w.glow),
      sparkColors: w.fx.sparks,
      desc: cap(w.desc),
      stats: weaponStatBars(w, eqW, equipped),
      chips: weaponChips(w),
      note: `${weaponMasteryText(w.id)} · ${weaponNextBonusText(w)}`,
      act() {
        if (equipped) return menuStatus('Ya llevas esta arma.');
        equip(w.id);
        sfx.swing({ power: 0.8, pan: 0 });
        menuStatus(`Arma equipada · ${weaponDisplayName(w)}`);
      }
    });
  }

  if (hasFixedArmor()) {
    rows.push({
      label: 'Atuendo', kanji: '衣', head: true,
      sub: 'Atuendo característico de tu clase'
    });
    rows.push({
      label: cls().garbName ?? 'Atuendo propio',
      sub: 'Vestimenta fija de clase',
      value: 'fijo',
      equipped: true,
      tag: 'ATUENDO DE CLASE',
      image: itemImage('armaduras', 'kimono'),
      desc: 'Este personaje conserva siempre su atuendo característico y solo cambia de arma.',
      chips: ['Inmutable', 'Estilo propio']
    });
  } else {
    const eqA = armor();
    const ownedA = ARMORS.filter(a => ownsArmor(a.id));
    rows.push({
      label: 'Armaduras', kanji: '鎧', head: true,
      sub: `Puesta: ${eqA.name} · ${ownedA.length} ${ownedA.length === 1 ? 'prenda' : 'prendas'}`
    });
    for (const a of ownedA) {
      const equipped = state.armor === a.id;
      rows.push({
        label: a.name,
        sub: a.hp ? `Vida +${a.hp} · Defensa ${Math.round(a.guard * 100)}%` : 'Sin protección',
        value: equipped ? 'puesta' : 'ponerse',
        cta: equipped ? 'Armadura puesta' : 'Equipar armadura',
        cls: equipped ? 'y' : 'b',
        equipped,
        tag: a.bossDrop ? 'RELIQUIA DE JEFE' : undefined,
        image: itemImage('armaduras', a.id),
        desc: cap(a.desc),
        stats: armorStatBars(a, eqA, equipped),
        chips: armorChips(a),
        act() {
          if (equipped) return menuStatus('Ya llevas esta prenda.');
          wearArmor(a.id);
          dressUp();
          sfx.dash();
          menuStatus(`Vestimenta equipada · ${a.name}`);
        }
      });
    }
  }

  const free = freePoints();
  const t1 = state.technique ? TECHNIQUES[state.technique]?.short : '—';
  const t2 = state.technique2 ? TECHNIQUES[state.technique2]?.short : '—';
  rows.push({
    label: 'Técnicas', kanji: '技', head: true,
    sub: `P: ${t1} · J: ${t2} · ${free} ${free === 1 ? 'pto libre' : 'pts libres'}`
  });
  for (const id of state.learnedTechniques) {
    const move = TECHNIQUES[id], slot = slotOf(id);
    const k = rank(id), top = k >= MAX_RANK, cost = rankCost(k);
    const nextPower = top ? 0 : Math.round((rankPower(k + 1) - rankPower(k)) * 100);
    const nextCharge = top ? 0 : Math.round((rankCharge(k + 1) - rankCharge(k)) * 100);
    const otherSlot: Slot = slot === 1 ? 2 : 1;
    rows.push({
      label: `${move.name} · ${ROMAN[k]}`,
      sub: `${'◆'.repeat(k)}${'◇'.repeat(MAX_RANK - k)} · ${slot ? `En ${SLOT_KEY[slot]}` : 'Sin asignar'}`,
      value: slot ? `en ${SLOT_KEY[slot]}` : 'equipar',
      cta: slot ? `Mover a ${SLOT_KEY[otherSlot]}` : `Equipar en ${SLOT_KEY[1]}`,
      cls: slot ? 'y' : 'b',
      equipped: Boolean(slot),
      image: itemImage('tecnicas', id),
      kanji: move.kanji,
      accent: hex(move.color),
      desc: move.description,
      stats: [
        { label: 'Rango', value: k / MAX_RANK, text: `${ROMAN[k]} / ${ROMAN[MAX_RANK]}` },
        {
          label: 'Daño',
          value: clamp01(rankPower(k) / rankPower(MAX_RANK)),
          text: k > 1 ? `+${Math.round((rankPower(k) - 1) * 100)}%` : 'Base',
          delta: nextPower,
          deltaText: nextPower ? `+${nextPower}%` : undefined
        },
        {
          label: 'Carga',
          value: clamp01(rankCharge(k) / rankCharge(MAX_RANK)),
          text: k > 1 ? `+${Math.round((rankCharge(k) - 1) * 100)}%` : 'Base',
          delta: nextCharge,
          deltaText: nextCharge ? `+${nextCharge}%` : undefined
        }
      ],
      chips: [
        slot ? `Activa en ${SLOT_KEY[slot]}` : 'No asignada',
        top ? 'Maestría máxima' : `Subir rango: ${cost} pts`
      ],
      note: top
        ? 'Has dominado por completo esta técnica.'
        : `Pulsa R para mejorar a rango ${ROMAN[k + 1]} (${cost} ${cost === 1 ? 'punto' : 'puntos'}).`,
      act() {
        equipTechnique(id, otherSlot);
        sfx.chime(false);
        menuStatus(`${move.name} en ${SLOT_KEY[otherSlot]} · pulsa ${SLOT_KEY[otherSlot]} cuando se llene su carga`);
      },
      altCta: top ? 'Rango máximo' : `Mejorar a ${ROMAN[k + 1]} (${cost} pts)`,
      altDisabled: top || free < cost,
      altAct() {
        const res = upgradeTechnique(id);
        if (res === 'max') return menuStatus(`${move.name} ya está en el rango ${ROMAN[MAX_RANK]}.`);
        if (res === 'none') { sfx.warn(); return menuStatus(`Necesitas ${cost} puntos (tienes ${freePoints()}). Sube de nivel.`); }
        sfx.chime(false);
        menuStatus(`${move.name} ascendida a rango ${ROMAN[rank(id)]}`);
      }
    });
  }

  if (state.ownedCompanions.length) {
    const dual = maxCompanionSlots() >= 2;
    rows.push({
      label: 'Compañeros', kanji: '獣', head: true,
      sub: dual
        ? '2 ranuras activas (Nv. 50+) · R invocar · ⇧R alternar'
        : `1 ranura activa (2 en Nv. ${DUAL_COMPANION_LEVEL}) · R invocar`
    });
    for (const id of state.ownedCompanions) {
      const c = COMPANIONS[id];
      const slot = companionSlotOf(id);
      const chips = [c.role];
      if (c.flying) chips.push('Vuela');
      if (c.tauntRadius) chips.push('Atrae enemigos');
      else if (c.aoeRadius) chips.push('Daño en área');
      chips.push('Tecla R');
      rows.push({
        label: c.name,
        kanji: c.kanji,
        accent: hex(c.color),
        sub: `${c.role} · Recarga ${c.rechargeTime}s`,
        value: slot ? (dual ? `ranura ${slot}` : 'en R') : 'asignar',
        cta: slot ? (dual ? `Mover a ranura ${slot === 1 ? 2 : 1}` : 'Activo en R') : 'Asignar en R',
        cls: slot ? 'y' : 'b',
        equipped: Boolean(slot),
        desc: cap(c.desc),
        stats: companionStatBars(c),
        chips,
        note: 'Pulsa R en combate para invocarlo y ⇧R para alternar entre ranuras.',
        act() {
          if (slot && !dual) return menuStatus(`${c.name} ya está equipado en R.`);
          const to = dual ? (slot === 1 ? 2 : 1) : 1;
          equipCompanion(id, to);
          sfx.chime(false);
          menuStatus(`${c.name} en ranura ${to} · pulsa R para invocar`);
        }
      });
    }
  }

  const upgrades = (Object.keys(UPGRADES) as UpgradeId[]).filter(id => lvl(id) > 0);
  rows.push({
    label: 'Mejoras', kanji: '符', head: true,
    sub: upgrades.length
      ? `${upgrades.length} ${upgrades.length === 1 ? 'mejora pasiva activa' : 'mejoras pasivas activas'}`
      : 'Bendiciones pasivas conseguidas en templos y combates'
  });
  for (const id of upgrades) {
    const { name, desc, max } = UPGRADES[id];
    const lv = lvl(id);
    rows.push({
      label: name,
      sub: `Nivel ${roman(lv)} de ${roman(max)}`,
      value: `Nv. ${roman(lv)}`,
      cls: 'y',
      equipped: true,
      image: itemImage('mejoras', id),
      desc: cap(desc),
      stats: [{ label: 'Nivel', value: lv / max, text: `${roman(lv)} / ${roman(max)}` }],
      chips: ['Pasiva permanente', lv >= max ? 'Nivel máximo' : 'Mejorable']
    });
  }
  return rows;
}

const count = document.createElement('span');
count.className = 'weapon-count';
count.hidden = true;
inventoryButton.append(count);

const notice = document.createElement('aside');
notice.id = 'weapon-notice';
notice.hidden = true;
notice.setAttribute('role', 'status');
notice.setAttribute('aria-atomic', 'true');
document.body.append(notice);

export function updateInventoryButton(dt: number) {
  const hidden = !state.playing || state.dead || state.photo;
  if (inventoryButton.hidden !== hidden) inventoryButton.hidden = hidden;
  const n = state.newWeapons.length;
  if (count.textContent !== String(n)) {
    count.textContent = String(n);
    count.hidden = n === 0;
    count.setAttribute('aria-label', n === 1 ? '1 arma nueva' : `${n} armas nuevas`);
  }

  const blocked = hidden || !!state.menu || state.bigMap || battle.active || cinematicActive()
    || document.body.classList.contains('leveling');
  const id = weaponNotices.update(dt, blocked);
  if (!id) {
    if (!notice.hidden) notice.hidden = true;
    return;
  }
  if (notice.dataset.weapon !== id) {
    const w = weaponById(id)!;
    notice.dataset.weapon = id;
    notice.style.setProperty('--steel', hex(w.glow));
    notice.innerHTML = `<img src="${itemImage('armas', id)}" alt="">` +
      `<div><strong>✦ ${w.legend ? 'Arma legendaria' : 'Arma especial'} obtenida</strong>` +
      `<h2>${weaponDisplayName(w)}</h2><p>Daño ×${fmt(weaponDmg(w))} <span>·</span> <kbd>I</kbd> Inventario</p></div>`;
    sfx.taiko(1.1);
  }
  if (notice.hidden) notice.hidden = false;
}

export function toggleInventory(restoreFocus = false) {
  if (state.menu === 'inventory') return closeMenu();
  if (!state.playing || state.dead || state.photo || state.menu) return;
  viewed.clear();
  inventoryButton.setAttribute('aria-expanded', 'true');
  openMenu({
    id: 'inventory', title: 'INVENTARIO', rows: inventoryRows,
    sub() {
      const pts = freePoints();
      return `<span class="inv-pill lv"><b>Nv. ${level()}</b></span>` +
        (pts ? `<span class="inv-pill pts"><b>${pts}</b> ${pts === 1 ? 'pto' : 'pts'}</span>` : '') +
        `<span class="inv-pill mon"><b>${state.mon.toLocaleString('es-ES')}</b> mon</span>` +
        `<span class="inv-pill jade"><b>${state.jade}</b> ${state.jade === 1 ? 'sello' : 'sellos'}</span>`;
    },
    pinnedAction: {
      label: 'Atributos',
      key: 'U',
      act() { closeMenu(); toggleLevelMenu(); }
    },
    hints: [
      ['↑↓', 'Elegir'],
      ['←→', 'Categoría'],
      ['E / Enter', 'Equipar'],
      ['R', 'Mejorar'],
      ['I / Esc', 'Cerrar']
    ],
    foot: '',
    onClose() {
      // Keep the badges and ordering stable until the player closes the inventory.
      weaponNotices.dismissViewed(viewed);
      if (state.newWeapons.some(id => viewed.has(id))) {
        state.newWeapons = state.newWeapons.filter(id => !viewed.has(id));
        saveVault();
      }
      inventoryButton.setAttribute('aria-expanded', 'false');
      if (restoreFocus) inventoryButton.focus();
    }
  }, state.newWeapons.length ? 1 : 1 + Math.max(0, ownedWeapons().findIndex(w => w.id === state.weapon)));
}

inventoryButton.addEventListener('click', e => toggleInventory(e.detail === 0));
