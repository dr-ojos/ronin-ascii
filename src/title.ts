// The Last Warrior: cover, optional sign-in, then the 3D warrior picker.
import { difficultyId, rules, selectedDifficulty, selectDifficulty } from './difficulty';
import {
  accountEnabled, accountError, accountView, ago, onAccount, resetPassword, signInEmail, signInGoogle, signOutAccount, signUpEmail
} from './account';
import './class-select';
import { state } from './state';
import { cls } from './classes';
import { look } from './look';
import { level } from './progression';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const overlay = $('overlay'), go = $<HTMLButtonElement>('go');
const form = $<HTMLFormElement>('login-form'), email = $<HTMLInputElement>('login-email'), pass = $<HTMLInputElement>('login-pass');
const status = $('login-status'), who = $('who'), hero = $('hero');
const busyButtons = ['google-btn', 'login-btn', 'signup-btn', 'forgot-btn'].map(id => $<HTMLButtonElement>(id));

const choose = $<HTMLButtonElement>('choose-btn');
const difficulty = $('difficulty');
const cover = difficulty.parentElement!;
function refreshDifficulty() {
  difficulty.querySelector<HTMLInputElement>(`[value="${selectedDifficulty}"]`)!.checked = true;
  $('difficulty-hint').textContent = rules().hint;
}
difficulty.addEventListener('change', e => {
  selectDifficulty(difficultyId((e.target as HTMLInputElement).value));
  refreshDifficulty();
});
refreshDifficulty();

type Step = 'home' | 'login' | 'pick';
function setStep(step: Step) {
  overlay.dataset.step = step;
  if (step === 'pick') $('pick-difficulty').append(difficulty);
  else cover.prepend(difficulty);
  overlay.scrollTop = 0;
  const pickFocus = go.disabled ? $('class-pick').querySelector<HTMLElement>('.on')! : go;
  (step === 'login' ? $('google-btn') : step === 'pick' ? pickFocus : choose).focus({ preventScroll: true });
}
choose.textContent = 'Elegir guerrero';
choose.disabled = false;
choose.addEventListener('click', () => setStep('pick'));
$('home-btn').addEventListener('click', () => setStep('home'));
$('guest-btn').addEventListener('click', () => { say(''); setStep('home'); });

// ------------------------------------------------------------ step 1: sign in
function say(text: string, error = false) { status.textContent = text; status.classList.toggle('err', error); }
async function attempt(fn: () => Promise<unknown>, done = '') {
  busyButtons.forEach(b => b.disabled = true);
  say('…');
  try { await fn(); say(done); pass.value = ''; }
  catch (e) { say(accountError(e), true); }
  finally { busyButtons.forEach(b => b.disabled = false); }
}
function credentials() {
  if (!email.value.trim()) { say('Escribe tu email.', true); email.focus(); return false; }
  if (pass.value.length < 6) { say('La contraseña necesita al menos 6 caracteres.', true); pass.focus(); return false; }
  return true;
}
$('google-btn').addEventListener('click', () => void attempt(signInGoogle));
form.addEventListener('submit', e => { e.preventDefault(); if (credentials()) void attempt(() => signInEmail(email.value, pass.value)); });
$('signup-btn').addEventListener('click', () => { if (credentials()) void attempt(() => signUpEmail(email.value, pass.value), 'Cuenta creada.'); });
$('forgot-btn').addEventListener('click', () => {
  if (!email.value.trim()) { say('Escribe tu email y te enviamos un enlace.', true); email.focus(); return; }
  void attempt(() => resetPassword(email.value), 'Te hemos enviado un email para cambiarla.');
});
// ------------------------------------------------------------ step 2: who is playing
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
function renderWho() {
  if (!accountEnabled()) { who.innerHTML = '<span class="dot"></span> Progreso guardado en este navegador'; return; }
  const v = accountView();
  if (v.user) {
    const saved = v.failed ? `<span style="color:#ff7a6a">${esc(v.failed)}</span>` : v.synced ? (v.savedAt ? `guardado ${ago(v.savedAt)}` : 'sincronizado') : 'sincronizando…';
    who.innerHTML = `<span class="dot on"></span> <b>${esc(v.user.email || v.user.name || 'conectado')}</b> · ${saved} ` +
      '<button type="button" class="tlink" data-act="out">cerrar sesión</button>';
  } else {
    who.innerHTML = '<span class="dot"></span> Progreso local ' +
      '<button type="button" class="tlink" data-act="in">Iniciar sesión</button>';
  }
}
who.addEventListener('click', e => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'in') { say(''); setStep('login'); }
  if (act === 'out') void signOutAccount().catch(() => {});
});

onAccount(() => {
  if (accountView().user && overlay.dataset.step === 'login') { say(''); setStep('home'); }
  renderWho();
});
setInterval(() => { if (overlay.style.display !== 'none') renderWho(); }, 30000);   // "guardado hace 2 min"

// ------------------------------------------------------------ the warrior on the right
function renderHero() {
  const c = cls();
  hero.innerHTML = `<div class="hn">${esc(look.name.trim() || c.name)}</div>` +
    `<div class="hc">${c.desc.split(' · ')[0]} · Nivel ${level()}</div>`;
}
for (const turn of document.querySelectorAll<HTMLElement>('[data-turn]')) {
  turn.addEventListener('click', () => { state.showcaseTurn += Number(turn.dataset.turn) * Math.PI / 4; });
}
addEventListener('ronin:class', renderHero);
addEventListener('ronin:overlay', renderHero);
addEventListener('ronin:home', () => setStep('home'));

// the camera frames the warrior while the title screen is up; custom.ts and the (i) screen hide it for a while
const visible = () => overlay.style.display !== 'none';
function onShow() {
  state.showcase = visible();
  document.body.toggleAttribute('data-title', visible());   // index.html hides the HUD and the minimap meanwhile
  if (visible()) renderHero();
}
new MutationObserver(onShow).observe(overlay, { attributes: true, attributeFilter: ['style'] });
onShow();
renderHero();

// Keep navigation independent of the model downloads and world generation.
void import('./main').then(({ toggleInfo }) => {
  const controls = $<HTMLButtonElement>('controls-btn');
  controls.addEventListener('click', () => {
    if (state.menu) return;
    overlay.style.display = 'none';
    toggleInfo(() => { overlay.style.display = 'flex'; controls.focus({ preventScroll: true }); });
  });
  controls.disabled = $<HTMLButtonElement>('custom-btn').disabled = go.disabled = false;
  go.textContent = 'Iniciar juego';
  delete overlay.dataset.loading;
}).catch(error => {
  console.error('Error al preparar la partida', error);
  go.textContent = 'Error de carga · Recargar';
  go.disabled = false;
  go.addEventListener('click', e => {
    e.stopImmediatePropagation();
    location.reload();
  }, { capture: true });
});

// ENTER starts the run from step 2 when nothing else has the keyboard
addEventListener('keydown', e => {
  if (e.code !== 'Enter' || e.repeat || state.menu || !visible()) return;
  const t = e.target as HTMLElement | null;
  if (t && t !== document.body && t.closest('button, input, a')) return;
  if (overlay.dataset.step === 'login') return;
  e.preventDefault();
  (overlay.dataset.step === 'home' ? choose : $('go')).click();
});

// Drag the 3D figure to examine the back of a cloak or the side of a helmet.
let dragX = 0;
overlay.addEventListener('pointerdown', e => {
  if (overlay.dataset.step !== 'pick' || e.target !== overlay || innerWidth <= 820 || e.button !== 0) return;
  overlay.setPointerCapture(e.pointerId);
  dragX = e.clientX;
});
overlay.addEventListener('pointermove', e => {
  if (!overlay.hasPointerCapture(e.pointerId)) return;
  state.showcaseTurn += (e.clientX - dragX) * 0.012;
  dragX = e.clientX;
});
addEventListener('ronin:class', () => { state.showcaseTurn = 0; });
