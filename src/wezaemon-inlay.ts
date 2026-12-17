// The first quadrant holds the unmarked enamel. Larger plates have their own
// islands so an engraved border can follow the actual outline of the forging.
import * as T from 'three';

const tiles = {
  breast: [2, 0, 2],
  spine: [2, 1, 2],
  belly: [0, 2, 1],
  knee: [1, 2, 1],
  bracer: [2, 2, 1],
  belt: [3, 2, 1],
  shoulder: [0, 3, 2],
  thigh: [2, 3, 1],
  skirt: [3, 3, 1],
} as const;
export type Inlay = keyof typeof tiles;
type Ink = CanvasRenderingContext2D;
const tileSize = 384;
const brass = '#bc8e53',
  steel = '#373941',
  shadow = '#191a21';

function engrave(c: Ink, part: Inlay, dark: boolean, outline: Path2D) {
  const edge = dark ? '#e0af6b' : '#916534';
  const shine = dark ? '#fff0b8' : '#fff5d3';
  const base = dark ? '#606674' : '#efebe4';
  const fill = (path: string, color: string) => {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  };
  function rule(path: Path2D | string, color: string, width: number) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(typeof path === 'string' ? new Path2D(path) : path);
  }
  function cut(path: string, width = 4) {
    c.save();
    c.translate(0, 1.8);
    rule(path, shine, width + 1);
    c.restore();
    rule(path, shadow, width + 1.5);
    rule(path, edge, width * 0.57);
  }
  function wings(draw: () => void) {
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      draw();
      c.restore();
    }
  }
  const wide = tiles[part][2] === 2;
  const w = wide ? 512 : 256;
  const metal = c.createLinearGradient(0, 0, 0, 512);
  metal.addColorStop(0, dark ? '#15141d' : '#605850');
  metal.addColorStop(0.27, base);
  metal.addColorStop(0.49, dark ? '#696e78' : '#fffdf4');
  metal.addColorStop(0.83, dark ? '#454856' : '#d3cfbd');
  metal.addColorStop(1, dark ? '#191822' : '#766759');
  c.fillStyle = metal;
  c.fillRect(-w, 0, w * 2, 512);
  c.lineJoin = 'round';
  // A stepped, tarnished lip. The rolled edges on cylindrical parts continue across the seam.
  if (part === 'shoulder' || part === 'skirt' || part === 'thigh') {
    for (const y of [58, 425]) {
      const band = 'M-' + w + ' ' + y + 'H' + w;
      rule(band, shadow, 37);
      rule(band, brass, 23);
      rule(band, steel, 14);
      for (let x = -w; x < w; x += 32) rule('M' + x + ' ' + y + 'l8 -6 8 6 -8 6Z', shine, 2);
    }
  } else {
    rule(outline, '#492c2366', 88);
    rule(outline, shadow, 63);
    rule(outline, edge, 48);
    rule(outline, shine, 35);
    rule(outline, steel, 32);
    rule(outline, shadow, 14);
  }
  if (part === 'breast') {
    // The helmet's split crescent sweeps out from a four-pointed thunder seal.
    wings(() => {
      fill('M2 315L41 178Q169 193 366 80L320 209L245 254L306 241Q248 309 121 309L81 336Z', shadow);
      fill('M47 196Q198 185 350 99L231 200L110 233Z', brass);
      fill('M78 198Q225 167 350 99L225 178Z', shine);
      fill('M99 250L222 220L331 136L301 201L224 247L127 268Z', edge);
      fill('M110 282L267 258Q209 298 111 294Z', brass);
      cut('M39 177Q233 132 322 69M115 329Q320 311 389 145', 5);
      cut('M158 344L259 332L346 389L387 312L369 290L323 312L346 328L353 312');
      cut('M132 137L184 95L138 91L111 117L139 123L149 111L137 108', 3);
      for (let i = 0; i < 7; i++) rule('M' + (144 + i * 19) + ' ' + (243 - i * 6) + 'l-9 18', shadow, 3);
    });
    fill('M0 65L132 237L0 386L-132 237Z', shadow);
    cut('M0 69L127 237L0 382L-127 237Z', 9);
    cut('M0 106L103 237L0 355L-103 237Z', 4);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        r = i % 3 ? 74 : 65;
      rule(
        'M' + r * Math.cos(a) + ' ' + (236 + r * Math.sin(a)) + 'L' + 82 * Math.cos(a) + ' ' + (236 + 82 * Math.sin(a)),
        brass,
        4
      );
    }
  } else if (part === 'spine' || part === 'belly') {
    wings(() => {
      fill('M0 215L' + w * 0.78 + ' 104L' + w * 0.66 + ' 234L0 356Z', steel);
      cut('M0 218L' + w * 0.78 + ' 104L' + w * 0.66 + ' 234L0 356', 7);
      cut('M0 272L' + w * 0.59 + ' 185L' + w * 0.48 + ' 240L0 313', 5);
      for (let i = 0; i < 4; i++) cut('M' + (w * 0.17 + i * 18) + ' ' + (382 - i * 10) + 'l14 -5 8 -18', 3);
    });
  } else if (part === 'shoulder' || part === 'skirt' || part === 'thigh') {
    if (part === 'thigh') {
      for (let x = -w; x < w; x += 128) {
        c.save();
        c.translate(x, 0);
        cut('M4 81L30 204L54 358L65 390L75 352L98 204L124 81', 3);
        fill('M50 100L64 280L78 100L64 143Z', steel);
        c.restore();
      }
      return;
    }
    for (let x = -w; x <= w; x += 256) {
      c.save();
      c.translate(x, 0);
      cut('M-128 332L-62 293L0 360L62 293L128 332M-128 305L-69 267L0 117L69 267L128 305', 5);
      cut('M0 152L56 276L0 331L-56 276Z', 7);
      fill('M0 175L29 264L0 314L-29 264Z', steel);
      fill('M0 207L12 266L0 291L-12 266Z', brass);
      for (let i = 0; i < 3; i++) cut('M-68 ' + (324 + i * 17) + 'l68 57 68 -57', 3);
      c.restore();
    }
  } else if (part === 'knee') {
    wings(() => {
      cut('M0 149L89 201L133 155L139 266L0 383', 8);
      cut('M0 192L84 232L112 218L87 269L0 336', 5);
      fill('M0 244L76 261L0 307Z', steel);
      for (let j = 0; j < 4; j++) rule('M' + (j * 16 + 18) + ' ' + (157 + j * 9) + 'l12 -34', edge, 5);
    });
  } else {
    wings(() => {
      cut('M0 401L98 296L132 183L75 225L0 101', 6);
      cut('M0 339L85 248L51 251L0 184', 4);
      fill('M0 368L74 298L38 261L0 292Z', steel);
    });
    cut('M0 127L58 243L0 319L-58 243Z', 8);
    fill('M0 161L34 242L0 294L-34 242Z', shadow);
    fill('M0 181L12 239L0 270L-12 239Z', brass);
  }
}

// Chips cluster on the edge of each plate. A bright cut underneath a dark
// gouge makes the direction of impact visible even on the charcoal variant.
function scars(c: Ink, seed: number, dark: boolean, wide: boolean) {
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const w = wide ? 1024 : 512;
  for (let i = 0; i < 64; i++) {
    const x = (rand() - 0.5) * w,
      y = rand() * 512,
      r = 11 + 65 * rand();
    const patina = c.createRadialGradient(x, y, 1, x, y, r);
    patina.addColorStop(0, i % 3 ? '#20171c55' : '#95531f68');
    patina.addColorStop(1, '#3c272100');
    c.fillStyle = patina;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < (wide ? 52 : 36); i++) {
    c.save();
    c.translate((rand() - 0.5) * w, i % 3 ? rand() * 512 : 470 - rand() * 50);
    c.rotate(-0.7 + rand() * 0.32);
    const length = 12 + rand() ** 4 * 102;
    for (let j = 0; j < 3; j++) {
      const a = (j === 0 ? 1 : 0.37) * length;
      const nick = new Path2D('M0 0L' + a * 0.35 + ' -2L' + a + ' 0L' + a * 0.42 + ' 1Z');
      c.fillStyle = dark ? '#f8e9d08a' : '#fffef7';
      c.fill(nick);
      c.translate(0, -1.7);
      c.fillStyle = '#25232aa8';
      c.fill(nick);
      c.translate(rand() * 15, rand() * 10 + 4);
    }
    for (let j = 0; j < 15; j++) {
      const x = rand() * 32,
        y = rand() * 16,
        r = rand() ** 3 * 4 + 0.5;
      c.fillStyle = dark ? '#bab1a4' : '#fffde9';
      c.fillRect(x, y + 1, r * 1.6, r);
      c.fillStyle = j % 3 ? '#282429bf' : '#89512fc4';
      c.fillRect(x, y, r * 1.6, r);
    }
    c.restore();
  }
}

export function guardianFinish(grain: T.CanvasTexture, dark: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tileSize * 4;
  const c = canvas.getContext('2d')!;
  c.drawImage(grain.image, 0, 0, tileSize * 2, tileSize * 2);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const stamped = new Set<Inlay>();
  function stamp(geo: T.BufferGeometry, part: Inlay, mirror: boolean) {
    const [col, row, span] = tiles[part],
      uv = geo.attributes.uv;
    // A plate is a centre vertex followed by the inner and outer rings.
    // The three wrapped parts use continuous bands in place of a cut outline.
    const wrapped = part === 'thigh' || part === 'skirt' || part === 'shoulder';
    const path = new Path2D();
    for (let i = 0; i < uv.count; i++) {
      const u = mirror ? 1 - uv.getX(i) : uv.getX(i),
        v = uv.getY(i);
      if (!wrapped && i > 0 && i <= (uv.count - 1) / 2) path.lineTo((u - 0.5) * 512 * span, (1 - v) * 512);
      uv.setXY(i, (col + 0.015 + u * (span - 0.03)) / 4, 1 - (row + 0.015 + (1 - v) * 0.97) / 4);
    }
    if (stamped.has(part)) return;
    stamped.add(part);
    path.closePath();
    c.save();
    c.translate((col + span * 0.5) * tileSize, row * tileSize);
    c.beginPath();
    c.rect(-tileSize * span * 0.5, 0, tileSize * span, tileSize);
    c.clip();
    c.scale(tileSize / 512, tileSize / 512);
    engrave(c, part, dark, path);
    c.globalCompositeOperation = 'multiply';
    c.drawImage(grain.image, -span * 256, 0, span * 512, 512);
    c.globalCompositeOperation = 'source-over';
    scars(c, (row * 4 + col + 1) * 173, dark, span === 2);
    c.restore();
  }
  function hardware(geo: T.BufferGeometry, tile: number) {
    const uv = geo.attributes.uv;
    // Hardware samples the plain quadrant, with a different grain offset per piece.
    let lo = Infinity,
      hi = -Infinity,
      left = Infinity,
      right = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      left = Math.min(left, uv.getX(i));
      right = Math.max(right, uv.getX(i));
      lo = Math.min(lo, uv.getY(i));
      hi = Math.max(hi, uv.getY(i));
    }
    const u = 0.01 + ((tile * 0.61) % 1) * 0.1;
    const v = 0.51 + ((tile * 0.37) % 1) * 0.1;
    const scale = 0.38 / Math.max(1, hi - lo);
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, u + (0.38 * (uv.getX(i) - left)) / Math.max(1, right - left), v + scale * (uv.getY(i) - lo));
  }
  return { map, stamp, hardware };
}
