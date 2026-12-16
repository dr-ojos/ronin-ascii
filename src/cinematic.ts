// Screen-wide accents of the special techniques: impactFlash (a flash of colour), screenSlash (a cut across the
// screen) and slowMo (a beat of bullet time, kept only for the finishing cut of ordinary combat, battle.ts).
// Techniques and bosses no longer frame the shot: the camera stays where the player put it and their names
// appear as sober title cards (announce.ts). main.ts scales the game's dt with cineTimeScale(); camera.ts
// still reads cineCam() and bossFocus(), which now always stay neutral.
import * as THREE from 'three';

const css = `
#cine{position:fixed;inset:0;pointer-events:none;overflow:hidden;--c:#fff;z-index:12}
#cine .cf{position:absolute;inset:0;opacity:0;mix-blend-mode:screen}
#cine .slash{position:absolute;left:50%;top:50%;width:150vmax;height:4px;margin:-2px 0 0 -75vmax;background:linear-gradient(90deg,transparent,#fff 30%,#fff 70%,transparent);
  box-shadow:0 0 18px var(--c),0 0 4px #fff;animation:cine-slash .55s cubic-bezier(.2,.9,.3,1) both}
@keyframes cine-slash{0%{transform:rotate(var(--a)) scaleX(0)}35%{transform:rotate(var(--a)) scaleX(1);height:4px;opacity:1}
  100%{transform:rotate(var(--a)) scaleX(1);height:26px;margin-top:-13px;opacity:0}}
`;
const style = document.createElement('style');
style.textContent = css;
document.head.append(style);

const root = document.createElement('div');
root.id = 'cine';
root.innerHTML = '<div class="cf"></div>';
// right above the game's canvas, below the HUD and the menus
(document.querySelector('canvas') ?? document.body.firstChild)?.after(root);
const el = (s: string) => root.querySelector(s) as HTMLElement;
const flashEl = el('.cf');

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
let scale = 1, slowT = 0;       // the game's time scale, and real seconds it stays down
let flashV = 0;
/** neutral: the camera is never pushed in, lowered, tilted or drawn to a boss any more */
const cam = { dist: 1, pitch: 0, roll: 0 };
const focus = { pos: new THREE.Vector3(), weight: 0 };

/** time runs at `s` for `seconds` (real), then eases back */
export function slowMo(s: number, seconds: number) { scale = Math.min(scale, s); slowT = Math.max(slowT, seconds); }
/** the whole screen flashes in a colour */
export function impactFlash(color: number, v = 0.5) {
  flashEl.style.background = `radial-gradient(circle at 50% 52%,#fff,${hex(color)} 45%,transparent 95%)`;
  flashV = Math.max(flashV, v);
}
/** a cut drawn across the whole screen (degrees) */
export function screenSlash(angle: number, color: number) {
  const s = document.createElement('div');
  s.className = 'slash';
  s.style.setProperty('--a', `${angle}deg`); s.style.setProperty('--c', hex(color));
  root.append(s);
  s.addEventListener('animationend', () => s.remove(), { once: true });
}

/** every frame, with the real (unscaled) dt */
export function updateCinematic(dt: number) {
  if (slowT > 0) slowT -= dt;
  else scale += (1 - scale) * Math.min(1, dt * 9);
  flashV = Math.max(0, flashV - dt * 3.5);
  flashEl.style.opacity = flashV.toFixed(3);
}
export const cinematicActive = () => false;
export const cineTimeScale = () => scale;
/** camera.ts: how much closer, lower and tilted the shot is (always neutral) */
export const cineCam = () => cam;
/** camera.ts: boss focus target and blend weight (always 0) */
export const bossFocus = () => focus;

export function clearCinematic() {
  scale = 1; slowT = flashV = 0;
  flashEl.style.opacity = '0';
  for (const s of root.querySelectorAll('.slash')) s.remove();
}
