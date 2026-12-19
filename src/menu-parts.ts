// Pieces of HTML shared by the menus (menu.ts) and the shop's own screen (shop-view.ts).
import type { MenuRow } from './menu';

export const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10}%`;

export const sparksOf = (r: MenuRow) => r.sparkColors
  ? `<span class="msparks" aria-hidden="true">${r.sparkColors.map(color => `<i style="color:#${color.toString(16).padStart(6, '0')}"></i>`).join('')}</span>`
  : '';

export function picture(r: MenuRow, big: boolean) {
  const size = big ? 144 : 64;
  return r.image
    ? `<img src="${esc(r.image)}" alt="" width="${size}" height="${size}" ${big ? '' : 'loading="lazy" '}decoding="async">`
    : `<span class="inv-glyph" aria-hidden="true"${r.accent ? ` style="color:${esc(r.accent)}"` : ''}>${esc(r.kanji ?? r.label.replace(/^✦\s*/, '').charAt(0))}</span>`;
}

export interface Section {
  label: string; kanji: string; sub?: string; icon?: string; group?: string; short?: string; gainLabel?: string;
  start: number; items: number[];
}
