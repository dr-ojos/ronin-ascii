// On-screen announcements in the sober style of an action RPG title card (Diablo IV-like): engraved serif
// capitals, a thin gilded rule and a muted subtitle that simply fade in and out. They never touch the game:
// no slow motion, no camera change, no flash or overlay; only Latin letters and plain punctuation.
//   boss   a boss's big moment (appearance, phase, fall): large, upper centre
//   foe    the name of an enemy's special attack: small, just under the boss bar
//   skill  the name of your technique: small, above the hotbar
//   ally   the name of your shadow's special: small, just above the technique line
const css = `
#announce{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:12}
#announce .an{--c:#c9a86a;position:absolute;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;
  text-align:center;white-space:nowrap;opacity:0;animation:an-in .35s ease-out forwards,an-out .6s var(--hold,1.4s) ease-in forwards}
#announce .an-boss{top:13%;padding:14px 90px 16px;background:radial-gradient(ellipse closest-side,rgba(6,5,8,.62),rgba(6,5,8,.38) 60%,transparent)}
#announce .an-foe{top:112px}
#announce .an-skill{bottom:19%}
#announce .an-ally{bottom:calc(19% + 46px)}
#announce .an-eye{font:600 clamp(10px,.9vw,12px)/1.4 "Palatino Linotype","Book Antiqua",Palatino,Georgia,serif;letter-spacing:.42em;padding-left:.42em;
  text-transform:uppercase;color:color-mix(in srgb,var(--c) 40%,#d3c6a8);text-shadow:0 1px 2px #000,0 0 10px #000}
#announce .an-t{font-family:"Cinzel","Trajan Pro","Cormorant SC","Palatino Linotype","Book Antiqua",Palatino,Georgia,serif;font-weight:700;
  text-transform:uppercase;letter-spacing:.16em;padding-left:.16em;line-height:1.15;color:#ecdfc0;
  text-shadow:0 1px 1px #000,0 2px 6px rgba(0,0,0,.95),0 0 18px rgba(0,0,0,.85)}
#announce .an-boss .an-t{font-size:clamp(24px,3vw,40px)}
#announce .an-skill .an-t,#announce .an-ally .an-t{font-size:clamp(15px,1.5vw,20px)}
#announce .an-foe .an-t{font-size:clamp(14px,1.3vw,18px);color:color-mix(in srgb,var(--c) 30%,#f0d9c8)}
#announce .an-rule{display:flex;align-items:center;gap:9px;margin:6px 0 5px}
#announce .an-rule::before,#announce .an-rule::after{content:"";height:1px;width:clamp(60px,11vw,170px);
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--c) 70%,#d8c08a))}
#announce .an-rule::after{transform:scaleX(-1)}
#announce .an-rule i{width:5px;height:5px;transform:rotate(45deg);background:color-mix(in srgb,var(--c) 60%,#e6cf98);box-shadow:0 0 0 1px rgba(0,0,0,.7)}
#announce .an-skill .an-rule,#announce .an-ally .an-rule,#announce .an-foe .an-rule{margin:4px 0 0}
#announce .an-skill .an-rule::before,#announce .an-skill .an-rule::after,
#announce .an-ally .an-rule::before,#announce .an-ally .an-rule::after,
#announce .an-foe .an-rule::before,#announce .an-foe .an-rule::after{width:clamp(36px,6vw,90px)}
#announce .an-s{font:italic clamp(12px,1.1vw,15px)/1.35 "Palatino Linotype","Book Antiqua",Palatino,Georgia,serif;letter-spacing:.04em;color:#d6cdb9;
  text-shadow:0 1px 2px #000,0 0 10px #000}
body:has(#announce .an-boss) #msg.portal{top:calc(13% + 150px)}
@keyframes an-in{to{opacity:1}}
@keyframes an-out{from{opacity:1}to{opacity:0}}
`;
const style = document.createElement('style');
style.textContent = css;
document.head.append(style);

const root = document.createElement('div');
root.id = 'announce';
// above the game's canvas, below the HUD and the menus
(document.getElementById('cine') ?? document.querySelector('canvas') ?? document.body.firstChild)?.after(root);

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export type AnnounceKind = 'boss' | 'foe' | 'skill' | 'ally';
export interface Announcement {
  kind: AnnounceKind;
  title: string;
  /** small capitals above the title (whose it is) */
  eyebrow?: string;
  /** a muted line under the rule */
  sub?: string;
  /** a hint of colour in the rule and the small capitals */
  color?: number;
  /** seconds it stays before fading out */
  hold?: number;
}

const live = new Map<AnnounceKind, { el: HTMLElement; timer: number }>();

/** show a title card; a new one of the same kind replaces the one on screen. The game goes on untouched. */
export function announce(a: Announcement) {
  const prev = live.get(a.kind);
  if (prev) { prev.el.remove(); clearTimeout(prev.timer); }
  const hold = Math.max(0.6, a.hold ?? 1.4);
  const el = document.createElement('div');
  el.className = `an an-${a.kind}`;
  if (a.color !== undefined) el.style.setProperty('--c', hex(a.color));
  el.style.setProperty('--hold', `${hold.toFixed(2)}s`);
  const add = (cls: string, text?: string) => {
    const n = document.createElement('div');
    n.className = cls;
    if (text !== undefined) n.textContent = text;
    el.append(n);
    return n;
  };
  if (a.eyebrow) add('an-eye', a.eyebrow);
  add('an-t', a.title);
  add('an-rule').append(document.createElement('i'));
  if (a.sub) add('an-s', a.sub);
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', [a.eyebrow, a.title, a.sub].filter(Boolean).join(' · '));
  root.append(el);
  const timer = window.setTimeout(() => { el.remove(); if (live.get(a.kind)?.el === el) live.delete(a.kind); }, (hold + 0.7) * 1000);
  live.set(a.kind, { el, timer });
}

export function clearAnnouncements() {
  for (const { el, timer } of live.values()) { el.remove(); clearTimeout(timer); }
  live.clear();
}
