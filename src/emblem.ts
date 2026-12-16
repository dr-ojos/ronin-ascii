// Plain geometric marks for the canvas textures (seals, talismans, banners, the marks on the clothes):
// the game shows no Japanese or Chinese characters, so where one used to be brushed these are drawn instead.
// Both use the context's current fillStyle (and its shadow, for the glowing ones).
const TAU = Math.PI * 2;

/** a ring round a solid diamond with a dark heart, `r` its outer radius */
export function drawEmblem(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.save();
  x.strokeStyle = x.fillStyle;
  x.lineWidth = Math.max(1.5, r * 0.15);
  x.beginPath(); x.arc(cx, cy, r * 0.86, 0, TAU); x.stroke();
  const d = r * 0.58;
  x.beginPath(); x.moveTo(cx, cy - d); x.lineTo(cx + d, cy); x.lineTo(cx, cy + d); x.lineTo(cx - d, cy); x.closePath(); x.fill();
  x.globalCompositeOperation = 'destination-out';
  x.beginPath(); x.arc(cx, cy, r * 0.14, 0, TAU); x.fill();
  x.restore();
}

/** the `i`-th of four small marks (diamond, triangle, bar, dot) for a ring of runes, centred on (0, 0), `s` its size */
export function drawMark(x: CanvasRenderingContext2D, i: number, s: number) {
  x.beginPath();
  switch (((i % 4) + 4) % 4) {
    case 0: x.moveTo(0, -s / 2); x.lineTo(s / 2.6, 0); x.lineTo(0, s / 2); x.lineTo(-s / 2.6, 0); x.closePath(); break;
    case 1: x.moveTo(0, -s / 2); x.lineTo(s / 2.3, s / 2.6); x.lineTo(-s / 2.3, s / 2.6); x.closePath(); break;
    case 2: x.rect(-s / 9, -s / 2, s / 4.5, s); break;
    default: x.arc(0, 0, s / 4, 0, TAU);
  }
  x.fill();
}
