import { PARTS, PART_IDS, partCount } from './forge-parts';
import { CAPES, MAX_SOLDIERS } from './jin-gear';
import { ARMORS, equipCape, armor, ownsArmor, wearArmor, armorDisplayName, armorHp, armorGuardOf } from './armor';
import { cls, hasFixedArmor } from './classes';
import { closeMenu, menuStatus, openMenu, type MenuRow } from './menu';
import { dressUp } from './outfit';
import { sfx } from './sfx';
import { state } from './state';
import { equipTechnique, SLOT_KEY, slotOf, TECHNIQUES, type Slot } from './techniques';
import { UPGRADES, lvl, roman, type UpgradeId } from './upgrades';
import { battle } from './battle';
import { cinematicActive } from './cinematic';
import { saveVault } from './vault';
import { buyElement, elements, selectedElement, ELEMENT_COST, ELEMENT_PRICE } from './melee-elements';
import { weaponNotices } from './weapon-rewards';
import './weapon-rewards.css';
import type { CompanionDef } from './companions';
import { shadowId, SHADOW_LIVES, SHADOW_PRICE_JADE, SHADOW_PRICE_MON } from './shadow-bonds';
import './shadow-notice.css';
import { WEAPONS, equip, owns, weapon, weaponById } from './weapons';
import {
  weaponDisplayName, weaponDmg,
  weaponLevel, weaponMasteryText, weaponNextBonusText, weaponSpeed
} from './weapon-upgrades';
import { toggleLevelMenu } from './level-menu';
import {
  freePoints, level, MAX_RANK, rank, rankCharge, rankCost, rankPower, ROMAN, upgradeTechnique
} from './progression';
import {
  COMPANIONS, DUAL_COMPANION_LEVEL, companionSlotOf, equipCompanion, maxCompanionSlots, recruitShadow, shadowNotice, ownsCompanion,
  shadowRecruitBlock, SHADOW_PRICE_TEXT, undyingShadow
} from './companions';
import {
  armorChips, armorStatBars, cap, clamp01, companionStatBars, fmt, hex, itemImage, speedLabel, weaponChips, weaponStatBars
} from './equipment-ui';

export const inventoryButton = document.querySelector<HTMLButtonElement>('#inventory-btn')!;
const viewed = new Set<string>();
function ownedWeapons() {
  const fresh = state.newWeapons.map(id => weaponById(id)!);
  return [...fresh, ...WEAPONS.filter(w => owns(w.id) && !state.newWeapons.includes(w.id))];
}

/** the shadow swap waiting for its confirming second press */
let swapArmed: { id: string; at: number } | undefined;

function elementRows(): MenuRow[] {
  const effects = {
    fuego: 'Llamas y brasas doradas',
    hielo: 'Cristales y niebla helada',
    rayo: 'Descargas violetas',
    agua: 'Olas y gotas luminosas',
    viento: 'Espirales de viento verde'
  };
  const balance = state.mon - ELEMENT_COST;
  const rows: MenuRow[] = [{
    label: 'Elementos', kanji: selectedElement.glyph, head: true,
    sub: `Activo · ${selectedElement.label}   ·   Cada cambio cuesta ${ELEMENT_PRICE}`
  }];
  for (const element of elements) {
    const equipped = element === selectedElement;
    rows.push({
      label: element.label, kanji: element.glyph, accent: element.ink, sub: effects[element.id],
      equipped, disabled: equipped || balance < 0,
      cls: balance < 0 ? 'r' : 'y', value: equipped ? 'activo' : ELEMENT_PRICE,
      desc: 'Da color y movimiento a tus golpes y al aura de tus compañeros. El orbe a distancia se elige por separado.',
      note: equipped ? 'Este elemento queda guardado con tu guerrero.'
        : balance < 0 ? `Te faltan ${(-balance).toLocaleString('es-CL')} mon.`
        : `Al cambiar de ${selectedElement.label} a ${element.label} te quedarán ${balance.toLocaleString('es-CL')} mon.`,
      cta: equipped ? 'Elemento activo' : balance < 0 ? 'Saldo insuficiente' : `Cambiar a ${element.label} · ${ELEMENT_PRICE}`,
      confirmCta: `Confirmar pago de ${ELEMENT_PRICE}`,
      act() {
        if (!buyElement(element, state)) return;
        saveVault();
        sfx.chime(true);
        menuStatus(`${element.label} equipado · −${ELEMENT_PRICE}`);
      }
    });
  }
  return rows;
}

function inventoryRows(): MenuRow[] {
  const eqW = weapon();
  const ownedW = ownedWeapons();
  const rows: MenuRow[] = [{
    label: 'Armas', kanji: 'A', head: true,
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
      tag: w.design ? 'FRAGUA DEL ALBA' : w.jade ? 'SUPREMA · MASA' : w.sigil && (w.lv ?? 0) >= 40 ? 'LEGENDARIA · MASA' : w.legend ? (w.bossDrop ? 'LEGENDARIA · CALAMIDAD' : 'LEGENDARIA · MASA') : w.bossDrop ? 'RELIQUIA DE JEFE' : undefined,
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

  {
    // a hero's own garb stands in for the travelling kimono; their armours go on over it
    const hero = hasFixedArmor();
    const nameOf = (a: (typeof ARMORS)[number]) => hero && a.id === 'kimono' ? cls().garbName ?? 'Atuendo propio' : armorDisplayName(a);
    const eqA = armor();
    const ownedA = ARMORS.filter(a => ownsArmor(a.id));
    rows.push({
      label: 'Armaduras', kanji: 'A', head: true,
      sub: `Puesta: ${nameOf(eqA)} · ${ownedA.length} ${ownedA.length === 1 ? 'prenda' : 'prendas'}`
    });
    for (const a of ownedA) {
      const equipped = state.armor === a.id;
      rows.push({
        label: nameOf(a),
        sub: a.hp ? `Vida +${armorHp(a)} · Defensa ${Math.round(armorGuardOf(a) * 100)}%` : hero ? 'Atuendo característico' : 'Sin protección',
        value: equipped ? 'puesta' : 'ponerse',
        cta: equipped ? 'Armadura puesta' : 'Equipar armadura',
        cls: equipped ? 'y' : 'b',
        equipped,
        tag: a.bossDrop ? 'RELIQUIA DE JEFE' : hero && a.id === 'kimono' ? 'ATUENDO DE CLASE' : undefined,
        image: itemImage('armaduras', state.cls === 'jinwoo' && a.id === 'kimono' ? 'jin-umbral' : a.id),
        desc: hero && a.id === 'kimono' ? 'Su atuendo de siempre, sin piezas encima.' : cap(a.desc),
        stats: armorStatBars(a, eqA, equipped),
        chips: armorChips(a),
        act() {
          if (equipped) return menuStatus('Ya llevas esta prenda.');
          wearArmor(a.id);
          dressUp();
          sfx.dash();
          menuStatus(`Vestimenta equipada · ${nameOf(a)}`);
        }
      });
    }
  }

  if (state.cls === 'jinwoo') {
    rows.push({ label: 'Capas', kanji: '◆', head: true, sub: 'Puedes comprar más capas en la tienda de Masa.' });
    for (const c of CAPES.filter(c => state.ownedCapes.includes(c.id))) {
      const equipped = c.id === state.cape;
      rows.push({
        label: c.name, image: itemImage('capas', c.id), accent: c.thread, equipped,
        sub: 'Capa de Jin', desc: 'Puedes cambiar la capa sin alterar la armadura ni sus atributos.',
        value: equipped ? 'puesta' : 'ponerse', cta: equipped ? 'Capa puesta' : 'Equipar capa', disabled: equipped,
        act() {
          if (!equipCape(c.id)) return;
          dressUp(); sfx.dash(); menuStatus(`Capa equipada · ${c.name}`);
        }
      });
    }
  }

  const free = freePoints();
  const t1 = state.technique ? TECHNIQUES[state.technique]?.short : '—';
  const t2 = state.technique2 ? TECHNIQUES[state.technique2]?.short : '—';
  rows.push({
    label: 'Técnicas', kanji: 'T', head: true,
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

  rows.push(...elementRows());

  const chipsOf = (c: CompanionDef) => {
    const chips = [c.role];
    if (c.id === 'soldado') chips.push(`${state.soldiers}/${MAX_SOLDIERS} soldados`);
    if (c.id === 'esqueleto') chips.push(`${c.packSize} guerreros`);
    if (c.flying) chips.push('Vuela');
    if (c.tauntRadius) chips.push('Atrae enemigos');
    else if (c.aoeRadius) chips.push('Daño en área');
    if (c.ranged) chips.push('A distancia');
    return chips;
  };

  // Companions bought from Masa fill the R slots.
  const bought = state.ownedCompanions.filter(id => !COMPANIONS[id].shadow);
  if (bought.length) {
    const dual = maxCompanionSlots() >= 2;
    rows.push({
      label: 'Compañeros', kanji: 'C', head: true,
      sub: dual
        ? '2 ranuras activas (Nv. 50+) · R invocar · ⇧R alternar'
        : `1 ranura activa (2 en Nv. ${DUAL_COMPANION_LEVEL}) · R invocar`
    });
    for (const id of bought) {
      const c = COMPANIONS[id];
      const slot = companionSlotOf(id);
      rows.push({
        label: c.name,
        image: itemImage('companeros', id),
        kanji: c.kanji,
        accent: hex(c.color),
        sub: `${c.role} · Recarga ${c.rechargeTime}s`,
        value: slot ? (dual ? `ranura ${slot}` : 'en R') : 'asignar',
        cta: slot ? (dual ? `Mover a ranura ${slot === 1 ? 2 : 1}` : 'Activo en R') : 'Asignar en R',
        cls: slot ? 'y' : 'b',
        equipped: Boolean(slot),
        desc: cap(c.desc),
        stats: companionStatBars(c),
        chips: chipsOf(c),
        note: 'Pulsa R para invocar y ⇧R para cambiar el primer compañero.',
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

  // The boss shadow has its own place (C), apart from the companions.
  const held = state.ownedCompanions.find(id => COMPANIONS[id].shadow);
  const pending = state.defeatedBosses.slice().reverse().map(shadowId).filter(id => !ownsCompanion(id));
  if (held || pending.length) {
    rows.push({
      label: 'Sombras de jefes', kanji: 'S', head: true,
      sub: held ? `Te sigue la ${COMPANIONS[held].name} · C llamar · compra otra para cambiarla`
        : `Alza una con C · ${SHADOW_PRICE_TEXT} · solo una a la vez`
    });
    for (const id of held ? [held, ...pending] : pending) {
      const c = COMPANIONS[id];
      const available = id !== held;
      const blocked = available ? shadowRecruitBlock(c.shadow!) : undefined;
      const chips = chipsOf(c);
      if (!available) chips.push(undyingShadow(id) ? 'Renace siempre' : `Caídas ${state.shadowFalls}/${SHADOW_LIVES}`);
      rows.push({
        label: c.name,
        image: itemImage('sombras', c.shadow!),
        tag: available ? 'JEFE DERROTADO' : 'TU SOMBRA',
        kanji: c.kanji,
        accent: hex(c.color),
        sub: `${c.role} · Recarga ${c.rechargeTime}s`,
        value: available ? `${(SHADOW_PRICE_MON / 1000).toLocaleString('es-ES')}k mon · ${SHADOW_PRICE_JADE} jade` : 'en C',
        cta: available
          ? (blocked ? (held ? 'No puedes cambiarla ahora' : 'No puedes alzarla ahora') : held ? 'Cambiar por esta sombra' : 'Alzar sombra')
          : 'Lista en C',
        cls: available ? (blocked ? 'r' : 'b') : 'y',
        equipped: !available,
        disabled: Boolean(blocked),
        desc: cap(c.desc),
        stats: companionStatBars(c),
        chips,
        note: available
          ? blocked ?? (held
            ? `Cuesta ${SHADOW_PRICE_TEXT}. Sustituye a tu ${COMPANIONS[held].name}, que se desvanece; la nueva se alza al momento a tu lado.`
            : `Cuesta ${SHADOW_PRICE_TEXT}. Se alza al momento a tu lado. Solo una sombra puede seguirte; si cae ${SHADOW_LIVES} veces se desvanece, y despierta de nuevo al vencer a un jefe de mazmorra o de calamidad.`)
          : undyingShadow(id)
            ? 'Su pacto con el ronin no se rompe: por muchas veces que caiga, vuelve tras la recarga. Pulsa C para llamarla.'
            : `Ha caído ${state.shadowFalls} de ${SHADOW_LIVES} veces. Pulsa C para llamarla.`,
        act() {
          if (!available) return menuStatus(`${c.name} te sigue · pulsa C para llamarla`);
          if (blocked) { sfx.warn(); return menuStatus(blocked); }
          // A swap spends 100 000 mon and loses the shadow you have: it takes a second press.
          if (held && (swapArmed?.id !== id || performance.now() - swapArmed.at > 6000)) {
            swapArmed = { id, at: performance.now() };
            sfx.warn();
            return menuStatus(`¿Cambiar tu ${COMPANIONS[held].name} por la ${c.name}? Pulsa otra vez para pagar ${SHADOW_PRICE_TEXT}.`);
          }
          swapArmed = undefined;
          closeMenu();
          recruitShadow(c.shadow);
        }
      });
    }
  }

  const upgrades = (Object.keys(UPGRADES) as UpgradeId[]).filter(id => lvl(id) > 0);
  rows.push({
    label: 'Mejoras', kanji: 'M', head: true,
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

const shadowCard = document.createElement('aside');
shadowCard.id = 'shadow-notice';
shadowCard.hidden = true;
shadowCard.setAttribute('role', 'status');
document.body.append(shadowCard);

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
  const kind = shadowNotice(dt, blocked || !!id || !!state.prompt);
  shadowCard.hidden = !kind;
  const swap = kind && state.ownedCompanions.some(c => COMPANIONS[c].shadow);
  const cardKey = kind ? `${kind}${swap ? ':swap' : ''}` : '';
  if (kind && shadowCard.dataset.kind !== cardKey) {
    shadowCard.dataset.kind = cardKey;
    const d = COMPANIONS[shadowId(kind)];
    // With a shadow already at your side, C calls it: the new one is bought as a swap in the inventory.
    shadowCard.innerHTML = `<img alt="" src="${itemImage('sombras', kind)}"><div><strong>Álzate</strong>` +
      `<h2>${d.name}</h2><p>` + (swap
        ? `<kbd>I</kbd> Sombras de jefes · cámbiala por la tuya · ${SHADOW_PRICE_TEXT}`
        : `<kbd>C</kbd> Reclutar · ${SHADOW_PRICE_TEXT} <span>·</span> <kbd>I</kbd> Sombras de jefes`) + `</p></div>`;
  }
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
        `<span class="inv-pill jade"><b>${state.jade}</b> ${state.jade === 1 ? 'sello' : 'sellos'}</span>` +
        PART_IDS.filter(id => partCount(id) > 0).map(id =>
          `<span class="inv-pill part" title="${PARTS[id].plural} · ${PARTS[id].from}" style="color:#${PARTS[id].color.toString(16).padStart(6, '0')}">${PARTS[id].short} <b>${partCount(id)}</b></span>`).join('');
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
