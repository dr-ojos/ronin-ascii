// A small oil-painting machine for the skill pictures (see ../paint-skills.mjs). Every picture is a stack of
// layers in linear light on a dark canvas: solids lit from the upper left with a coloured rim, energy that runs
// from ember to white, the game's own weapon renders, then a painterly filter, embers and a vignette.
const N = 256, ART = '../../public/inventory/';
let buf, R, seed;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => (v / 255) ** 2.2);
const random = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const fbm = (x, y, o = 4) => { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= .5; x = x * 2.03 + 17; y = y * 2.03 + 9; } return s / n; };
const ridge = (x, y, o = 4) => { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(2 * noise(x, y) - 1)) ** 2; n += a; a *= .5; x = x * 2.1 + 31; y = y * 2.1 + 5; } return s / n; };

function raster(draw, blur = 0) {
  const c = new OffscreenCanvas(N, N), x = c.getContext('2d', { willReadFrequently: true });
  if (blur) x.filter = `blur(${blur}px)`;
  x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
  draw(x);
  const d = x.getImageData(0, 0, N, N).data, m = new Float32Array(N * N);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
  return m;
}
function blurred(m, r) {
  const c = new OffscreenCanvas(N, N), x = c.getContext('2d'), im = x.createImageData(N, N);
  for (let i = 0; i < m.length; i++) im.data[i * 4 + 3] = clamp(m[i]) * 255;
  x.putImageData(im, 0, 0);
  return raster(g => g.drawImage(c, 0, 0), r);
}
const at = (m, x, y) => {
  x = clamp(x, 0, N - 1.001); y = clamp(y, 0, N - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * N + i;
  return mix(mix(m[k], m[k + 1], u), mix(m[k + N], m[k + N + 1], u), v);
};
const each = f => { for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) f(x, y, i); };
/** torn, licking edges: the shape pushed about by noise, more towards the top when it burns */
function warped(m, amp, freq = .03, rise = 0) {
  const o = new Float32Array(N * N);
  each((x, y, i) => { const a = amp * (1 + rise * (1 - y / N) * 2);
    o[i] = at(m, x + (fbm(x * freq, y * freq * (rise ? .6 : 1) + 3) - .5) * a * 2, y + (fbm(x * freq + 40, y * freq + 70) - .5) * a * 2); });
  return o;
}
/** distance to the edge, inside the shape */
function depthOf(m) {
  const INF = 1e9, g = new Float64Array(N * N), f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let i = 0; i < g.length; i++) g[i] = m[i] > .5 ? INF : 0;
  const line = () => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < N; q++) { let s; do { s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } };
  for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) f[y] = g[y * N + x]; line(); for (let y = 0; y < N; y++) g[y * N + x] = d[y]; }
  for (let y = 0; y < N; y++) { for (let x = 0; x < N; x++) f[x] = g[y * N + x]; line(); for (let x = 0; x < N; x++) g[y * N + x] = d[x]; }
  return Float32Array.from(g, Math.sqrt);
}
const add = (i, c, k) => { i *= 3; buf[i] += c[0] * k; buf[i + 1] += c[1] * k; buf[i + 2] += c[2] * k; };
const over = (i, c, a) => { i *= 3; buf[i] = mix(buf[i], c[0], a); buf[i + 1] = mix(buf[i + 1], c[1], a); buf[i + 2] = mix(buf[i + 2], c[2], a); };
const grade = (ramp, t) => { t = clamp(t) * (ramp.length - 1); const i = Math.min(ramp.length - 2, t | 0), u = t - i; return ramp[i].map((v, k) => mix(v, ramp[i + 1][k], u)); };

/** smoke lit from inside */
function backdrop(color, { x = 128, y = 128, r = 130, k = .55 } = {}) {
  const c = rgb(color);
  each((px, py, i) => { const d = Math.hypot(px - x, py - y) / r, s = fbm(px * .018 + fbm(px * .02, py * .02) * 2, py * .018, 5);
    const l = Math.exp(-d * d * 1.6) * smooth(.22, .8, s) * k; buf.set([.006 + c[0] * l, .005 + c[1] * l, .008 + c[2] * l], i * 3); });
}
function halo(m, color, r, k) { const g = blurred(m, r), c = rgb(color); each((x, y, i) => add(i, c, g[i] * k)); }

/** fire, lightning, water, spirit: dark at the edge, white at the heart, with streaks running along `angle` */
function energy(draw, { ramp, depth = 14, warp = 5, freq = .03, rise = 0, angle = 90, stretch = 4, grain = .05, streak = .75, glow = .9, glowR = 14, alpha = 1, gain = 1, soft = 0 }) {
  let m = typeof draw === 'function' ? raster(draw, soft) : draw; if (warp) m = warped(m, warp, freq, rise);
  const d = depthOf(m), col = ramp.map(rgb), a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const gm = blurred(m, glowR), gc = col[col.length > 2 ? 1 : 0];
  each((x, y, i) => {
    add(i, gc, gm[i] * glow);
    if (m[i] < .01) return;
    const bx = x + (fbm(x * .03, y * .03) - .5) * 30, by = y + (fbm(x * .03 + 9, y * .03) - .5) * 30;
    const u = bx * ca + by * sa, v = -bx * sa + by * ca, n = ridge(u * grain / stretch, v * grain, 4);
    const t = clamp(d[i] / depth) * .72 + (n - .45) * streak;
    const c = grade(col, t).map(q => q * gain * (1 + Math.max(0, t - .85) * 2));
    over(i, c, smooth(.05, .6, m[i]) * alpha * smooth(-.35, .12, t));
  });
}
/** stone, gold, flesh, glass: volume from the distance to the edge, light from the upper left, coloured rim on the right */
function solid(draw, { base, rim, depth = 18, rough = .4, grain = .07, spec = .5, gloss = 22, light = 1, crack, warp = 0, flat = 0, rimK = 1.2, shadow = .8, height }) {
  let m = raster(draw); if (warp) m = warped(m, warp, .05);
  let d = depthOf(m); d = blurD(d, 2);
  const h = new Float32Array(N * N), b = rgb(base), r = rgb(rim), lit = height && raster(height, 1.5), ck = crack !== undefined && rgb(crack);
  each((x, y, i) => { const q = 1 - clamp(d[i] / depth);
    h[i] = (1 - flat) * depth * Math.sqrt(1 - q * q) + (fbm(x * grain, y * grain, 5) - .5) * rough * 22 + (lit ? lit[i] * 7 : 0); });
  const sh = blurred(m, 9), L = norm([-.55, -.72, .5]), B = norm([.8, .45, .12]), H = norm([-.55, -.72, 1.5]);
  each((x, y, i) => { const s = at(sh, x - 5, y - 8) * shadow; i *= 3; buf[i] *= 1 - s; buf[i + 1] *= 1 - s; buf[i + 2] *= 1 - s; });
  each((x, y, i) => {
    if (m[i] < .01) return;
    const gx = h[y * N + Math.min(N - 1, x + 1)] - h[y * N + Math.max(0, x - 1)], gy = h[Math.min(N - 1, y + 1) * N + x] - h[Math.max(0, y - 1) * N + x];
    const n = norm([-gx * .62, -gy * .62, 1]), dl = Math.max(0, dot(n, L)), dr = Math.max(0, dot(n, B)) ** 1.6, sp = Math.max(0, dot(n, H)) ** gloss * spec;
    const tone = .55 + fbm(x * .05 + 80, y * .05, 4) * .9;
    let c = b.map((v, k) => v * tone * (.035 + dl ** 1.35 * 1.5 * light) + r[k] * dr * rimK + (v * .5 + .5) * sp);
    if (ck) { const z = smooth(.8, .93, ridge(x * .022 + 7, y * .022, 2)) * smooth(2, 9, d[i]); c = c.map((v, k) => v * (1 - z) + ck[k] * z * 3.2 + (k ? 0 : z * z * .6)); }
    over(i, c, smooth(.1, .7, m[i]));
  });
}
const blurD = (d, r) => { const o = new Float32Array(d.length); each((x, y, i) => { let s = 0, n = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < N && Y < N) { s += d[Y * N + X]; n++; } } o[i] = s / n; }); return o; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = v => { const l = Math.hypot(...v); return v.map(q => q / l); };

/** one of the game's own renders */
async function picture(src, { x = 128, y = 128, size = 256, rot = 0, flip = 1, light = 1, tint, tintK = 0, glow, glowK = .8, glowR = 10, screen = false, crop, alpha = 1, gamma = 1 }) {
  const im = new Image(); im.src = ART + src + '.webp'; await im.decode();
  const c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.translate(x, y); g.rotate(rot * Math.PI / 180); g.scale(flip, 1);
  const [sx, sy, sw, sh] = crop ?? [0, 0, 1, 1];
  g.drawImage(im, sx * im.width, sy * im.height, sw * im.width, sh * im.height, -size / 2, -size / 2, size, size);
  const d = g.getImageData(0, 0, N, N).data, t = tint !== undefined && rgb(tint), m = new Float32Array(N * N);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
  if (glow !== undefined) halo(m, glow, glowR, glowK);
  each((px, py, i) => {
    let p = [0, 1, 2].map(k => (d[i * 4 + k] / 255) ** (2.2 * gamma) * light);
    if (t) { const l = (p[0] * .3 + p[1] * .5 + p[2] * .2) * 2.2; p = p.map((v, k) => mix(v, l * (t[k] + l * .35), tintK)); }
    if (screen) add(i, p, m[i] * alpha); else over(i, p, m[i] * alpha);
  });
}
/** burning motes */
function embers(n, color, { x = [10, 246], y = [10, 246], size = [.7, 2.2], k = 2.2 } = {}) {
  const c = rgb(color), hot = c.map(v => mix(v, 1, .55));
  for (let j = 0; j < n; j++) {
    const px = mix(x[0], x[1], R()), py = mix(y[0], y[1], R()), s = mix(size[0], size[1], R() ** 2);
    for (let b = -9; b <= 9; b++) for (let a = -9; a <= 9; a++) { const X = Math.round(px + a), Y = Math.round(py + b); if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      const d = Math.hypot(X - px, Y - py); add(Y * N + X, hot, Math.exp(-((d / s) ** 2)) * k); add(Y * N + X, c, Math.exp(-((d / (s * 3)) ** 2)) * k * .25); }
  }
}
/** brushwork: each stroke takes the calmest of its four neighbouring patches (Kuwahara) */
function brush(r = 2) {
  const o = new Float32Array(buf.length), L = new Float32Array(N * N); for (let i = 0; i < L.length; i++) L[i] = buf[i * 3] * .3 + buf[i * 3 + 1] * .55 + buf[i * 3 + 2] * .15;
  each((x, y, i) => { let best = 1e9;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { let n = 0, a = 0, b = 0, c = 0, l = 0, l2 = 0;
      for (let v = 0; v <= r; v++) for (let u = 0; u <= r; u++) { const X = clamp(x + u * sx, 0, N - 1), Y = clamp(y + v * sy, 0, N - 1), k = Y * N + X; n++; a += buf[k * 3]; b += buf[k * 3 + 1]; c += buf[k * 3 + 2]; l += L[k]; l2 += L[k] * L[k]; }
      const s = l2 / n - (l / n) ** 2; if (s < best) { best = s; o[i * 3] = a / n; o[i * 3 + 1] = b / n; o[i * 3 + 2] = c / n; } } });
  buf = o;
}
function finish(size) {
  const c = new OffscreenCanvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N);
  each((x, y, i) => { const v = 1 - smooth(.62, 1.25, Math.hypot(x - 128, y - 128) / 128) * .75, gr = 1 + (hash(x, y + 999) - .5) * .05;
    for (let k = 0; k < 3; k++) { let q = (1 - Math.exp(-buf[i * 3 + k] * v * 1.5 * gr)) ** (1 / 2.2); q = mix(q, q * q * (3 - 2 * q), .35); im.data[i * 4 + k] = q * 255; } im.data[i * 4 + 3] = 255; });
  g.putImageData(im, 0, 0);
  const o = document.createElement('canvas'); o.width = o.height = size; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, size, size);
  return o;
}

// ---- shapes
const poly = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
/** a sword cut: an arc that starts and ends in nothing */
const cut = (g, x, y, r, a0, a1, w, sx = 1, sy = 1, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot * Math.PI / 180); g.scale(sx, sy); g.beginPath(); const K = 48, at = (t, s) => { const a = (a0 + (a1 - a0) * t) * Math.PI / 180, q = r + s * w * Math.sin(Math.PI * t ** .8) ** 1.2; return [Math.cos(a) * q, Math.sin(a) * q]; };
  for (let i = 0; i <= K; i++) g.lineTo(...at(i / K, .5)); for (let i = K; i >= 0; i--) g.lineTo(...at(i / K, -.5)); g.closePath(); g.fill(); g.restore(); };
const tongue = (g, x, y, w, h, lean = 0) => { g.beginPath(); g.moveTo(x - w / 2, y); g.bezierCurveTo(x - w * .75, y - h * .42, x - w * .05 + lean * .4, y - h * .5, x + lean, y - h); g.bezierCurveTo(x + w * .12 + lean * .6, y - h * .62, x + w * .8, y - h * .4, x + w / 2, y); g.quadraticCurveTo(x, y + w * .35, x - w / 2, y); g.fill(); };
function bolt(g, x0, y0, x1, y1, w, jag = .22, branches = 3) {
  let p = [[x0, y0], [x1, y1]]; for (let k = 0; k < 4; k++) { const o = []; for (let i = 0; i < p.length - 1; i++) { const [a, b] = p[i], [c, d] = p[i + 1], l = Math.hypot(c - a, d - b), s = (R() - .5) * 2 * l * jag; o.push(p[i], [(a + c) / 2 - (d - b) / l * s, (b + d) / 2 + (c - a) / l * s]); } o.push(p[p.length - 1]); p = o; }
  for (let i = 0; i < p.length - 1; i++) { g.lineWidth = mix(w, w * .35, i / p.length); g.beginPath(); g.moveTo(...p[i]); g.lineTo(...p[i + 1]); g.stroke(); }
  for (let b = 0; b < branches; b++) { const i = 2 + (R() * (p.length - 6) | 0), [x, y] = p[i], a = Math.atan2(y1 - y0, x1 - x0) + (R() < .5 ? -1 : 1) * mix(.5, 1, R()), l = mix(35, 80, R()); bolt(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, w * .42, .25, 0); }
}
