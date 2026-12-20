// The (i) screen: the graphics quality, then every move and key in one list. Opened with the (i) button in a run, with H, or from the
// title screen (title.ts). It is a menu, so the fight pauses while it is open (game.ts).
import { closeMenu, openMenu, type MenuRow } from './menu';
import { BATTALION } from './jin-gear';
import { HUNTER_SHADOW_CHANCE, SHADOW_LEVELS } from './shadow-bonds';
import { state } from './state';
import { KI_POWER } from './upgrades';
import { attackForm, sweepSchools, sweeps } from './combat-moves';
import { weapon } from './weapons';
import { preset, quality, QUALITIES } from './quality';
import { setQuality } from './apply-quality';

const SECTIONS: [string, [string, string][]][] = [
  ['MOVIMIENTO', [
    ['Moverse', 'W A S D'],
    ['Correr', 'SHIFT'],
    ['Saltar', 'ESPACIO'],
    ['Doble salto · subir a los tejados', 'ESPACIO ×2 rápido'],
    ['Esquivar', 'clic der. / V'],
    ['Acercar o alejar la cámara', 'rueda']
  ]],
  ['COMBATE', [
    ['Salto y golpe descendente con grietas elementales', 'K + L'],
    ['Usar la técnica principal', 'O'],
    ['Usar la técnica secundaria', 'P'],
    ['Cambiar técnica principal / secundaria', '⇧O / ⇧P'],
    ['Orbe elemental a distancia (3 cargas)', 'Ñ'],
    ['Orbe a 30° hacia abajo con explosión al impactar', 'Ñ en el aire'],
    ['Orbe con impulso de doble salto', 'ESPACIO → Ñ rápido'],
    ['Cambiar orbe (fuego/rayo/agua/viento)', '⇧Ñ'],
    ['Beber poción de curación', 'X'],
    [`Concentrar Ki (mantener) · al liberarlo, daño ×${KI_POWER} durante 6 s`, 'Z'],
    ['Invocar o llamar a tu(s) compañero(s) (2 en nv. 50)', 'R'],
    ['Cambiar de compañero en reposo', '⇧R'],
    ['Alzar la primera sombra o llamar a todas las listas', 'C'],
    [`Sombras de jefes · +1 cupo en Nv. ${SHADOW_LEVELS.join(' / ')}`, 'I → Sombras'],
    [`Solo Jin · Batallón de ${BATTALION.size} guerreros sombra desde nv. ${BATTALION.minLevel}`, 'Masa → R']
  ]],
  ['MUNDO', [
    ['Hablar · abrir cofres · comerciar · usar el altar', 'E'],
    ['Ir a la tienda más cercana o volver al punto de partida', 'B'],
    ['Mapa grande', 'N'],
    ['Viajar a aldeas descubiertas', 'N o E junto al torii'],
    ['Zoom del mapa', '+ / −'],
    ['Mover el mapa con zoom', 'Flechas']
  ]],
  ['TU GUERRERO', [
    ['Inventario', 'I'],
    ['Cambiar elemento de golpes y compañeros', 'I → Elementos'],
    ['Nivel y atributos', 'U'],
    ['Ajustes y esta ayuda', 'H / (i)']
  ]],
  ['VISTA Y SONIDO', [
    ['Modo foto', 'F'],
    ['Cambiar vista (3D / Mixto)', 'T'],
    ['Letras del guerrero', 'G'],
    ['Densidad de letras', '+ / −'],
    ['Sonido', 'M']
  ]]
];

const TIPS = [
  'Tras vencer a Wetzermon Oscuro en el Paso del Eclipse, usa el altar a la derecha de la puerta para repetir el duelo.',
  'En el mapa grande, las estrellas doradas señalan a los viajeros que aún venden un arma +20 o una armadura +10.',
  'Pasa el cursor sobre una moneda dorada del minimapa para ver al viajero y sus dos piezas legendarias. Acércate y pulsa E para comprar.',
  'Vence a Lycaon y su forma suprema podrá aparecer en la periferia: el doble de grande, con el doble de vida y un 20 % más de daño.',
  'La sombra de Lycaon cuesta el doble de mon que las demás. El coste en sellos de jade es el mismo.',
  'Los cofres dan mon y sellos de jade.',
  'Compra pociones de vida en la tienda de Masa o recoge las que dejan los enemigos y los cofres.',
  'Cada jefe reclutable aporta una sola sombra. Las calamidades no dejan sombra.',
  `Rōnin Maldito, Hannya, Yama-uba, Gōriki y Shiden de Neón tienen un ${HUNTER_SHADOW_CHANCE * 100} % de probabilidad de dejar sombra al caer.`,
  'Con los sellos aprendes técnicas en los templos ◆ del mapa.',
  'Encontrarás a Masa y la Fragua del Alba en la aldea del sur y en el santuario central.',
  'Las armas mejoran hasta +15 al combatir con ellas o en la forja de Masa; con piezas de enemigos, hasta +20.',
  'Cada mejora en la forja cuesta más mon. Puedes refinar el daño, la velocidad y el alcance del arma.',
  'Los jefes de evento se adaptan a tu nivel y al daño del arma. Esquiva la onda de cada fase y espera al final de la ráfaga para atacar. Salta las ondas de Calamidad al aparecer el escudo.',
  'Pulsa B para ir a la tienda descubierta más cercana. En la tienda o sus alrededores, pulsa B otra vez para volver al punto de partida.',
  'Cada baja da experiencia: sube hasta el nivel 150, cada nivel cuesta más que el anterior.'
];

/** ‹ Alta / Media / Baja ›: the next quality to the left or right (wraps around) */
function stepQuality(d: number) {
  const i = QUALITIES.indexOf(quality);
  setQuality(QUALITIES[(i + d + QUALITIES.length) % QUALITIES.length]);
}

function rows(): MenuRow[] {
  const r: MenuRow[] = [
    { label: 'AJUSTES', head: true },
    { label: 'Calidad gráfica', value: preset().name, cls: 'y',
      note: preset().note,
      left: () => stepQuality(-1), right: () => stepQuality(1), act: () => stepQuality(1) }
  ];
  for (const [head, keys] of SECTIONS) {
    r.push({ label: head, head: true });
    if (head === 'COMBATE') {
      const w = weapon(), style = sweeps[attackForm(w.id, w.form)];
      r.push({ label: 'Barrido · ' + sweepSchools[state.cls].name, value: 'J', cls: 'y' },
        { label: style.comboName, value: 'clic / K', cls: 'y' },
        { label: 'Avance y golpe · ' + (state.cls === 'jinwoo' ? 'Corte del Umbral' : style.heavyName), value: 'L', cls: 'y' });
    }
    for (const [what, key] of keys) r.push({ label: what, value: key, cls: 'y' });
  }
  r.push({ label: 'CONSEJOS', head: true });
  for (const t of TIPS) r.push({ label: t });
  r.push({ label: 'Cerrar', act: closeMenu });
  return r;
}

export function toggleInfo(back?: () => void) {
  if (state.menu === 'info') return closeMenu();
  if (state.menu) return;
  infoButton.setAttribute('aria-expanded', 'true');
  openMenu({
    id: 'info', title: '— AJUSTES Y TECLAS —',
    sub: () => 'el juego queda en pausa mientras lees',
    rows, foot: '↑ ↓ mover · ← → cambiar · ESC / H cerrar',
    onClose() { infoButton.setAttribute('aria-expanded', 'false'); back?.(); }
  }, 1);
}

// the (i) button, beside the inventory and level buttons while a run is on
export const infoButton = document.createElement('button');
infoButton.type = 'button'; infoButton.id = 'info-btn'; infoButton.hidden = true;
infoButton.setAttribute('aria-label', 'Ajustes y teclas');
infoButton.setAttribute('aria-keyshortcuts', 'H');
infoButton.setAttribute('aria-haspopup', 'dialog');
infoButton.setAttribute('aria-expanded', 'false');
infoButton.innerHTML = '<span aria-hidden="true">i</span>';
document.body.appendChild(infoButton);
infoButton.addEventListener('click', e => { e.stopPropagation(); infoButton.blur(); toggleInfo(); });

export function updateInfoButton() {
  const hidden = !state.playing || state.dead || state.photo;
  if (infoButton.hidden !== hidden) infoButton.hidden = hidden;
}
