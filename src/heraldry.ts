// Engraved panels and woven borders. Draw in the garment's own coordinates so that
// gold thread follows the folds and the centre of the crest stays on the sternum.
import * as T from 'three';
import type { ClassId } from './classes';
import { panel, line, mirror, paintMap, distress } from './jin-engraving';

export type House = Exclude<ClassId, 'jinwoo'>;
type Ink = CanvasRenderingContext2D;
type Finish = 'chest' | 'scale' | 'damask' | 'mantle' | 'stole' | 'banner';
const cache = new Map<string, T.CanvasTexture>();
// Ground, glazed recess, edge, enamel. The brightest inlay is confined to hairlines.
const houses = {
  lumen: ['#0e2628', '#32614f', '#dec28c', '#80edba'],
  igris: ['#220f1a', '#892632', '#d5a165', '#ff6741'],
  ronin: ['#141520', '#842e28', '#c9985a', '#ed7342'],
  sohei: ['#21181d', '#8f4624', '#e8b76d', '#ffb54b'],
  xia: ['#0b2125', '#1f5752', '#bec7b0', '#61daba'],
  hwarang: ['#241629', '#652439', '#ebc988', '#ffb0ad'],
};
const dies: Record<House, string> = {
  lumen: 'M0 12Q34 -45 158 -82Q113 -60 109 -22Q103 12 47 7Q125 -12 145 -28Q119 43 30 37Q78 52 84 91Q53 66 0 76',
  igris: 'M0 84L28 -49L60 -74L49 -1L123 -102L110 -39L158 -56L85 36L96 0L44 57L31 34Z',
  ronin: 'M0 77Q64 14 142 -80L131 -20L159 -36Q143 31 79 48L98 16L38 64L77 57L0 99Z',
  sohei: 'M0 78Q6 -8 94 -70Q56 -20 78 15Q100 -16 157 -22Q132 43 87 48Q119 48 134 65Q42 65 0 92Z',
  xia: 'M0 21Q48 -71 158 -69Q100 -46 95 -2C154 -24 152 56 104 43Q79 37 92 17Q85 65 36 84L55 52L0 92',
  hwarang: 'M0 81Q25 -34 101 -86Q122 -59 85 -8Q118 -28 151 -22Q155 13 115 35Q71 54 0 81Z',
};
function petal(c: Ink, n: number, size: number, color: string) {
  c.save();
  c.scale(size, size);
  for (let i = 0; i < n; i++) {
    c.rotate((2 * Math.PI) / n);
    line(c, 'M0 0Q-17 -18 -5 -28L0 -25L5 -28Q17 -18 0 0M0 -16V-6', color, 2.3);
  }
  c.restore();
}

function crest(c: Ink, house: House, p: string[]) {
  const [ground, mid, edge, jewel] = p;
  const sheen = c.createLinearGradient(0, -102, 0, 124);
  [edge, mid, '#fff1be', edge, '#70452e', edge].forEach((v, i) => sheen.addColorStop(i / 5, v));
  function chisel(path: string, w = 4) {
    line(c, path, '#07080e', w + 5);
    line(c, path, sheen, w);
    line(c, path, '#301e20', w * 0.24);
  }
  mirror(c, 0, () => {
    for (let k = 0; k < 3; k++) {
      c.save();
      c.translate(0, k * 35);
      c.fillStyle = ground;
      const rib = 'M0 94Q108 56 203 -37L187 9Q85 97 0 126Z';
      c.fill(new Path2D(rib));
      chisel(rib, 3);
      line(c, 'M0 101Q111 61 185 -15', mid, 4);
      c.restore();
    }
    const d = dies[house];
    const wash = c.createLinearGradient(0, -80, 96, 70);
    wash.addColorStop(0, ground);
    wash.addColorStop(0.45, mid);
    wash.addColorStop(0.58, ground);
    wash.addColorStop(1, mid);
    c.fillStyle = wash;
    c.fill(new Path2D(d));
    chisel(d, 6);
    c.scale(0.81, 0.81);
    chisel(d, 2.5);
    line(c, 'M12 61Q74 21 111 -27', jewel, 2.2);
    for (let k = 0; k < 6; k++) {
      c.save();
      c.translate(132 + k * 17, 67 - 17 * k);
      line(c, 'M-4 0L0 -8L4 0L0 8Z', edge, 2);
      c.restore();
    }
  });
  c.fillStyle = ground;
  const jewelCut =
    house === 'igris'
      ? 'M0 -101L27 -12L0 108L-27 -12Z'
      : house === 'lumen'
        ? 'M0 -92Q54 -16 0 59Q-54 -16 0 -92Z'
        : 'M0 -55L49 0L0 55L-49 0Z';
  c.fill(new Path2D(jewelCut));
  chisel(jewelCut, 7);
  if (house === 'hwarang' || house === 'sohei') petal(c, house === 'hwarang' ? 5 : 8, 1.12, edge);
  else {
    c.save();
    c.scale(0.44, 0.58);
    c.fillStyle = jewel;
    c.fill(new Path2D(jewelCut));
    chisel(jewelCut);
    c.restore();
  }
}

// The lower hem takes the dirt. The decorative band is double stitched above it.
function border(c: Ink, w: number, edge: string, accent: string) {
  c.fillStyle = '#080910ad';
  c.fillRect(0, -20, w, 40);
  for (const y of [-18, 18]) {
    line(c, `M0 ${y}h${w}`, edge, 2.4);
    c.setLineDash([5, 4]);
    line(c, `M0 ${y * 1.27}h${w}`, edge, 1.8);
    c.setLineDash([]);
  }
  for (let x = 0; x <= w; x += 32) {
    c.save();
    c.translate(x, 0);
    line(c, 'M-16 0L0 -14L16 0L0 14ZM-10 0L0 -9L10 0L0 9Z', edge, 1.8);
    line(c, 'M0 -5V5', accent, 3);
    c.restore();
  }
}
function broider(c: Ink, house: House, p: string[], part: Finish) {
  const { width: w, height: h } = c.canvas;
  const dyed = part === 'damask';
  const [ground, mid, edge, jewel] = dyed ? ['#ada6a1', '#e1d6bd', '#fff7df', '#ffffff'] : p;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, ground);
  g.addColorStop(0.48, mid);
  g.addColorStop(0.94, ground);
  g.addColorStop(1, '#1e1514');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let y = -32; y < h + 48; y += 48)
    for (let x = 0; x <= w; x += 64) {
      c.save();
      c.translate(x + (y % 96 === 16 ? 32 : 0), y);
      c.globalAlpha = dyed ? 0.33 : 0.22;
      if (house === 'hwarang' || house === 'sohei') petal(c, house === 'hwarang' ? 5 : 8, 0.79, edge);
      else
        line(
          c,
          house === 'lumen'
            ? 'M0 23Q-31 0 0 -24Q31 0 0 23M0 19V-15M-12 -4L0 8L12 -4'
            : house === 'xia'
              ? 'M-30 12Q-14 -14 28 -13Q4 -8 12 4C19 -10 29 9 15 11Q3 11 6 1Q-20 4 -30 12Z'
              : house === 'igris'
                ? 'M0 -23L16 0L0 23L-16 0ZM-8 2L0 -12L8 2L0 13Z'
                : 'M-32 18Q0 -34 32 18M-25 19Q0 -20 25 19M-18 21Q0 -8 18 21',
          edge,
          2.5,
        );
      c.restore();
    }
  for (let x = 0; x < w; x++) {
    const f = Math.sin(((2 * Math.PI * x) / w) * 8 + Math.sin((x / w) * 4 * Math.PI));
    c.fillStyle = 'rgba(8,5,12,' + (0.11 + 0.12 * f) + ')';
    c.fillRect(x, 0, 1, h);
  }
  c.save();
  c.translate(0, h - (part === 'banner' ? 116 : 39));
  border(c, w, edge, jewel);
  c.restore();
  if (part === 'stole' || part === 'banner') {
    for (const x of [25, w - 25]) {
      c.save();
      c.translate(x, 0);
      c.rotate(Math.PI / 2);
      border(c, h, edge, jewel);
      c.restore();
    }
    c.save();
    c.translate(w / 2, h * 0.38);
    c.scale(w / 465, w / 485);
    crest(c, house, p);
    c.restore();
  }
  distress(c, true);
  if (dyed) {
    c.globalCompositeOperation = 'screen';
    c.fillStyle = '#83796e';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
  }
  if (part === 'banner') {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < w; i++) {
      const d = 19 + Math.sin(i * 0.063) * 8 + Math.sin(i * 0.79) * 4 + Math.abs(i - w * 0.5) * 0.16;
      c.fillRect(i, h - d, 1, d + 2);
    }
    for (const [x, y] of [
      [44, 140],
      [95, 93],
      [167, 162],
      [278, 65],
      [375, 134],
      [414, 107],
      [470, 154],
    ]) {
      c.save();
      c.translate(x, h - y);
      c.rotate(0.08 * Math.sin(x));
      c.fill(new Path2D('M0 0L-3 56L-10 72L-6 68L-12 172H11L3 48L0 79Z'));
      for (let j = 0; j < 6; j++) c.fillRect(j * 5 - 15, 55 + j * 7, 1.4, 152);
      c.restore();
    }
    c.restore();
  }
}

export function heraldry(house: House, part: Finish, colors = houses[house]) {
  const key = house + part + colors.join('');
  const existing = cache.get(key);
  if (existing) return existing;
  const w = part === 'stole' ? 192 : part === 'scale' ? 256 : 512;
  const h = part === 'banner' ? 768 : part === 'scale' || part === 'mantle' ? 256 : 512;
  const c = panel(w, h);
  const [ground, mid, edge, jewel] = colors;
  if (part === 'scale' || part === 'chest') {
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    const leaf = house === 'lumen' || house === 'xia';
    const d = leaf
      ? 'M-32 0Q-34 60 0 94Q34 60 32 0Z'
      : house === 'igris'
        ? 'M-32 0L-29 67L-12 60L0 93L12 60L29 67L32 0Z'
        : 'M-32 0V63L0 78L32 63V0Z';
    const shine = c.createLinearGradient(-32, 0, 32, 0);
    [ground, mid, ground, mid, ground].forEach((v, k) => shine.addColorStop([0, 0.48, 0.53, 0.56, 1][k], v));
    for (let y = h - 64; y >= -128; y -= 64)
      for (let x = -32; x <= w; x += 64) {
        c.save();
        c.translate(x + (y % 128) * 0.5, y);
        c.fillStyle = shine;
        c.fill(new Path2D(d));
        line(c, d, '#07070d', 6);
        line(c, d, edge, 1.8);
        line(c, leaf ? 'M-21 28L0 54L21 28M0 74V10' : 'M-23 44L0 60L23 44', mid, 3);
        c.restore();
      }
    if (part === 'chest') {
      c.fillStyle = '#080a125c';
      c.fillRect(0, 0, w, h);
      c.save();
      c.translate(0, 33);
      border(c, w, edge, jewel);
      c.translate(0, 446);
      border(c, w, edge, jewel);
      c.restore();
      c.save();
      c.translate(256, 198);
      c.scale(1.08, 1.14);
      crest(c, house, colors);
      c.restore();
    }
    distress(c, false);
  } else broider(c, house, colors, part);
  const map = paintMap(c, part !== 'banner');
  cache.set(key, map);
  return map;
}

export function palette(base: number, trim: number, metal: number, stone: number) {
  const tint = (v: number, light: number) => '#' + new T.Color(v).multiplyScalar(light).getHexString();
  const field = new T.Color(base).multiplyScalar(0.14).lerp(new T.Color(0x181822), 0.38);
  const ridge = new T.Color(base).multiplyScalar(0.54).lerp(new T.Color(trim), 0.19);
  return ['#' + field.getHexString(), '#' + ridge.getHexString(), tint(metal, 0.88), tint(stone, 0.91)];
}

// A single simulated skirt is shared by the four travellers. Re-dye its cloth
// under the embroidery instead of multiplying the gold by the player's dye.
let hem: { ink: Ink; tex: T.CanvasTexture; key: string } | undefined;
export function embroideredHem(house: House, dye: T.Color, motif?: T.Texture) {
  if (!hem) {
    const ink = panel(1024, 512);
    hem = { ink, tex: paintMap(ink, true), key: '' };
  }
  const key = house + dye.getHexString() + (motif?.uuid ?? '');
  if (hem.key === key) return hem.tex;
  hem.key = key;
  const c = hem.ink,
    p = houses[house];
  const cloth = heraldry(house, 'damask').image as HTMLCanvasElement;
  c.save();
  c.drawImage(cloth, 0, 0);
  c.drawImage(cloth, 512, 0);
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = '#' + dye.getHexString();
  c.fillRect(0, 0, 1024, 512);
  if (motif) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.63;
    for (let i = 0; i < 3; i++) c.drawImage(motif.image as HTMLCanvasElement, 341 * i, 0, 342, 512);
    c.restore();
  }
  c.globalCompositeOperation = 'source-over';
  for (const x of [0, 512, 1024]) {
    c.save();
    c.translate(x, 0);
    const drop = house === 'sohei' ? 400 : house === 'xia' ? 322 : house === 'hwarang' ? 353 : 270;
    const path = `M-92 0L-58 ${drop - 66}Q-57 ${drop - 30} 0 ${drop}Q57 ${drop - 30} 58 ${drop - 66}L92 0Z`;
    c.fillStyle = p[0];
    c.fill(new Path2D(path));
    c.save();
    c.clip(new Path2D(path));
    c.drawImage(heraldry(house, 'stole').image as HTMLCanvasElement, -94, -12, 188, drop + 42);
    c.restore();
    line(c, path, '#120e12', 9);
    line(c, path, p[2], 3);
    c.scale(0.92, 0.95);
    line(c, path, p[2], 1.8);
    c.restore();
  }
  for (let i = 0; i < 16; i++) {
    c.save();
    c.translate(i * 64, 433 - 12 * (i % 2));
    if (house === 'hwarang' || house === 'sohei') petal(c, house === 'hwarang' ? 5 : 8, 0.72, p[2]);
    else line(c, 'M0 -39Q24 0 0 14Q-24 0 0 -39M0 -23V16', p[2], 2);
    c.restore();
  }
  c.translate(0, 478);
  border(c, 1024, p[2], p[3]);
  c.restore();
  // The UV seam is at the front. Keep the centre line continuous.
  hem.tex.needsUpdate = true;
  return hem.tex;
}
