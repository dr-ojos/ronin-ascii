import type { Armor } from './armor';
import type { Weapon } from './weapons';

const cache = new Map<string,string>();
const color = (n: number) => '#' + n.toString(16).padStart(6,'0');

// Draw the stock's own steel, edge light and crest at any inventory scale.
export function travelerIcon(item: Weapon | Armor) {
  const cached = cache.get(item.id);
  if (cached) return cached;
  const w = 'dmg' in item ? item : undefined;
  const a = 'hp' in item ? item.look : undefined;
  const edge = color(w?.glow ?? a!.lace), dark = color(w?.steel ?? a!.lame);
  const gold = color(w?.fx.sparks?.[0] ?? a!.metal);
  const blade = w?.form==='katana' ? 'M46 73Q53 43 47 3L53 10Q59 36 53 73Z' : 'M45 73L46 24L50 2L54 24L55 73Z';
  const crest = a?.helmet==='sun' ? '<circle cx="50" cy="15" r="10"/>'
    : a?.helmet==='jingasa' ? '<path d="M21 24L50 8L79 24L50 21Z"/>'
    : a?.helmet==='crescent' ? '<path d="M28 3Q50 28 72 3Q50 41 28 3"/>'
    : '<path d="M30 2L50 20L70 2L62 20L50 27L38 20Z"/>';
  const armor = `<g stroke="${gold}" stroke-width="1.3" fill="url(#m)">
    <path d="M32 29Q33 8 50 9Q67 8 68 29L61 41H39Z"/>
    <path d="M36 25L50 30L64 25L58 33H42Z" fill="${edge}" stroke="none"/>
    <g fill="${gold}">${crest}</g>
    <path d="M21 37L34 33L50 43L66 33L79 37L68 74L76 90L50 96L24 90L32 74Z"/>
    <g id="s"><path d="M31 34L11 39L3 63L24 69L30 54Z"/>
    <path d="M10 44L28 50M7 51L26 57M5 57L24 63M27 49L50 60M29 57L50 68M30 65L50 76M29 79L50 84M27 85L50 90" fill="none"/>
    <path d="M13 40L28 45L9 44Z" fill="${edge}" stroke="none"/></g>
    <use href="#s" transform="translate(100) scale(-1 1)"/>
    <path d="M50 40L58 52L50 66L42 52Z" fill="${dark}"/>
    <path d="M50 44L54 52L50 61L46 52Z" fill="${edge}"/></g>`;
  const sword = `<g id="b"><path d="${blade}" fill="url(#m)" stroke="${edge}" stroke-width="2"/>
    <path d="M50 13L51 63L48 70Z" fill="#fff"/>
    <path d="M47 74H53V94H47Z" fill="${dark}" stroke="${gold}"/>
    <path d="M47 76L53 81L47 86L53 91M46 94H54" stroke="${gold}" stroke-width="2" fill="none"/>
    <path d="M32 67L50 73L68 67L62 76H38Z" fill="${gold}"/>
    <path d="M50 65L56 73L50 81L44 73Z" fill="${edge}" stroke="${dark}"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>
    <linearGradient id="m"><stop stop-color="${edge}"/><stop offset=".24" stop-color="${dark}"/>
    <stop offset=".49" stop-color="${dark}"/><stop offset=".5" stop-color="${gold}"/>
    <stop offset=".66" stop-color="${dark}"/><stop offset="1" stop-color="${edge}"/></linearGradient>
    <radialGradient id="g"><stop stop-color="${edge}" stop-opacity=".45"/><stop offset="1" stop-color="${edge}" stop-opacity="0"/></radialGradient>
    </defs><circle cx="50" cy="50" r="50" fill="url(#g)"/>${w ?
      `<g transform="rotate(42 50 50) ${w.form==='dual'?'translate(-5 8) scale(.82)':'translate(-8 -8) scale(1.16)'}">${sword}</g>`+
      (w.form==='dual'?'<use href="#b" transform="rotate(42 50 50) translate(23 8) scale(.82)"/>':'') : armor}</svg>`;
  const url = 'data:image/svg+xml,'+encodeURIComponent(svg);
  cache.set(item.id,url);
  return url;
}
