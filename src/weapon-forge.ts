// The smith's finish for the weapons Masa sells (weapon-models.ts, blade-looks.ts, samurai.ts bladeGeometry):
//  · forgeBlade(): a blade lofted from its outline with a real cross-section (a keen edge, the shinogi ridge,
//    a peaked or squared spine) instead of a flat extruded slab. Every vertex carries `forge` =
//    (along the blade, across from the edge, kind, ridge) so the steel can be painted in blade space;
//  · forgeSteel(): paints that steel per fragment: the temper line (hamon) with its glowing nioi and
//    glittering nie, the folded grain (hada), the burnished shinogi-ji and the bo-hi groove. It lights the
//    blade's own glow the same way, so the coloured steels of the shop show a temper line too;
//  · FORGE: fittings painted on canvas (silk ito over rayskin, patinated iron, filed brass, lacquered wood) and
//    the parts of a koshirae built from them: tsuba with openwork, seppa, habaki, fuchi, kashira and menuki.
// Geometry lives in the grip's local frame like the rest of the weapon: the blade runs along +z, its
// thickness is x and its edge points to -y.
import * as THREE from 'three';

// ------------------------------------------------------------------------------------ forged blades
export type Section = 'shinogi' | 'hira' | 'diamond';
/** half-thickness (fraction of the thickest point) across the blade, from the edge (0) to the spine (1) */
const SECTIONS: Record<Section, { pts: [number, number][]; kind: number; ridge: number }> = {
  // katana: a convex edge bevel (hamaguri-ba), the ridge two thirds up, a peaked spine (iori-mune)
  shinogi: { pts: [[0, .07], [.13, .44], [.66, 1], [.93, .8], [1, 0]], kind: 1, ridge: .66 },
  // flat sides with a broad secondary bevel down to the edge and a squared spine: broadswords, cleavers, dao
  hira: { pts: [[0, .07], [.15, .48], [.3, .9], [.96, 1], [1, .9]], kind: 4, ridge: .3 },
  // double-edged with the ridge down the middle: yari, jian, rapier
  diamond: { pts: [[0, .07], [.24, .5], [.5, 1], [.76, .5], [1, .07]], kind: 2, ridge: .5 }
};

/** the outline's lower (edge) and upper (spine) y where the vertical line x = s crosses it */
function spanAt(poly: THREE.Vector2[], s: number): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (a.x === b.x) {
      if (Math.abs(a.x - s) < 1e-7) { lo = Math.min(lo, a.y, b.y); hi = Math.max(hi, a.y, b.y); }
      continue;
    }
    if ((s - a.x) * (s - b.x) > 0) continue;
    const y = a.y + (b.y - a.y) * (s - a.x) / (b.x - a.x);
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  return lo <= hi ? [lo, hi] : null;
}

export interface ForgeOpts {
  section: Section;
  /** the thickest half-thickness (m) */
  half: number;
  /** z where the blade starts (the outline's x = 0) and the length its `along` is measured against */
  base: number; length: number;
  /** a bo-hi groove along the shinogi-ji (shinogi blades only) */
  hi?: boolean;
  stations?: number;
}

/** a blade lofted from a 2D outline (x along the blade from 0, y across, the edge at the lower y) */
export function forgeBlade(outline: THREE.Shape, o: ForgeOpts) {
  const spec = SECTIONS[o.section];
  const kind = o.hi && o.section === 'shinogi' ? 3 : spec.kind, ridge = spec.ridge;
  const poly = outline.getPoints(10);
  let sMin = Infinity, sMax = -Infinity, tipY = 0;
  for (const p of poly) { sMin = Math.min(sMin, p.x); if (p.x > sMax) { sMax = p.x; tipY = p.y; } }
  const N = o.stations ?? 46;
  const stations: { s: number; lo: number; hi: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, s = sMin + (sMax - sMin) * (1 - Math.pow(1 - t, 1.35));
    if (i === N) { stations.push({ s: sMax, lo: tipY, hi: tipY }); break; }
    const span = spanAt(poly, i === 0 ? sMin + 1e-6 : s);
    if (span) stations.push({ s, lo: span[0], hi: span[1] });
  }
  const ref = (stations[Math.min(stations.length - 1, Math.round(N * 0.12))].hi - stations[Math.min(stations.length - 1, Math.round(N * 0.12))].lo) || 1e-3;
  // the cross-section as a closed ring: up the +x face from the edge to the spine, back down the -x face
  const plus = spec.pts.map(([u, h]) => [u, h] as [number, number]);
  const minus = spec.pts.slice().reverse().map(([u, h]) => [u, -h] as [number, number]);
  if (plus[plus.length - 1][1] === 0) minus.shift();
  if (plus[0][1] === 0) minus.pop();
  const ring = plus.concat(minus);
  const pos: number[] = [], forge: number[] = [], index: number[] = [];
  const point = (st: typeof stations[number], [u, h]: [number, number]) => {
    const width = st.hi - st.lo, along = (st.s - sMin) / o.length;
    // thinner towards the point, and drawn to nothing where the outline closes
    const half = o.half * h * (1 - 0.3 * Math.min(1, along)) * Math.min(1, width / (ref * 0.75));
    pos.push(half, st.lo + u * width, o.base + st.s);
    forge.push(along, u, kind, ridge);
  };
  // one strip per facet: smooth along the blade, crisp where two facets meet
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k], b = ring[(k + 1) % ring.length];
    const first = pos.length / 3;
    for (const st of stations) { point(st, a); point(st, b); }
    for (let i = 0; i < stations.length - 1; i++) {
      const a0 = first + 2 * i, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3;
      index.push(a0, b0, a1, b0, b1, a1);
    }
  }
  // the tang end, hidden in the habaki but closed all the same
  const cap = pos.length / 3, st0 = stations[0];
  pos.push(0, (st0.lo + st0.hi) / 2, o.base + st0.s); forge.push(0, .5, kind, ridge);
  for (const r of ring) point(st0, r);
  for (let k = 0; k < ring.length; k++) index.push(cap, cap + 1 + ((k + 1) % ring.length), cap + 1 + k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('forge', new THREE.Float32BufferAttribute(forge, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** the half-thickness of a forgeBlade() at (s along the outline, y across): what mounts sit on */
export function bladeSurface(outline: THREE.Shape, o: ForgeOpts) {
  const spec = SECTIONS[o.section], poly = outline.getPoints(10);
  let sMin = Infinity, sMax = -Infinity;
  for (const p of poly) { sMin = Math.min(sMin, p.x); sMax = Math.max(sMax, p.x); }
  const refSpan = spanAt(poly, sMin + (sMax - sMin) * (1 - Math.pow(0.88, 1.35)));
  const ref = refSpan ? refSpan[1] - refSpan[0] : 1e-3;
  const h = (u: number) => {
    const pts = spec.pts;
    for (let i = 1; i < pts.length; i++) {
      if (u <= pts[i][0]) { const [u0, h0] = pts[i - 1], [u1, h1] = pts[i]; return h0 + (h1 - h0) * (u - u0) / Math.max(1e-6, u1 - u0); }
    }
    return pts[pts.length - 1][1];
  };
  return (s: number, y: number) => {
    const span = spanAt(poly, THREE.MathUtils.clamp(s, sMin + 1e-6, sMax - 1e-6));
    if (!span) return 0;
    const width = span[1] - span[0], u = THREE.MathUtils.clamp((y - span[0]) / Math.max(1e-6, width), 0, 1);
    return o.half * h(u) * (1 - 0.3 * Math.min(1, (s - sMin) / o.length)) * Math.min(1, width / (ref * 0.75));
  };
}

/** turn a non-indexed geometry inside out (after a mirroring transform) */
export function flipWinding(g: THREE.BufferGeometry) {
  const geo = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], n = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) {
      const t = a.array[(i + 1) * n + k];
      (a.array as Float32Array)[(i + 1) * n + k] = a.array[(i + 2) * n + k];
      (a.array as Float32Array)[(i + 2) * n + k] = t;
    }
  }
  return geo;
}

/** a plate set into one face (side ±1) of a forged blade: `shape` is drawn in the outline's own (s, y);
 *  its underside follows the facets, its top is flat `depth` above the highest steel it covers */
export function bladeMount(shape: THREE.Shape, surface: (s: number, y: number) => number, base: number, side: 1 | -1, depth = 0.0016, bevel = 0.0007) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 });
  const p = g.attributes.position;
  let top = 0;
  for (let i = 0; i < p.count; i++) top = Math.max(top, surface(p.getX(i), p.getY(i)));
  top += depth;
  for (let i = 0; i < p.count; i++) {
    const sx = p.getX(i), sy = p.getY(i), t = (p.getZ(i) + bevel) / (depth + 2 * bevel);
    const x = THREE.MathUtils.lerp(surface(sx, sy) - 0.0006, top + bevel, t);
    p.setXYZ(i, side * x, sy, base + sx);
  }
  const out = side > 0 ? flipWinding(g) : g;
  out.deleteAttribute('uv');
  out.computeVertexNormals();
  return out;
}

/** blade-space coordinates for a blade that keeps its own extruded geometry (the manga swords): the
 *  outline is the shape before it was turned to run along +z from `base` */
export function forgeCoordinates(g: THREE.BufferGeometry, outline: THREE.Shape, base: number, length: number, section: Section = 'hira') {
  const spec = SECTIONS[section], poly = outline.getPoints(10);
  const p = g.attributes.position, out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const s = p.getZ(i) - base, span = spanAt(poly, s) ?? [p.getY(i), p.getY(i) + 1e-3];
    out.set([s / length, THREE.MathUtils.clamp((p.getY(i) - span[0]) / Math.max(1e-4, span[1] - span[0]), 0, 1), spec.kind, spec.ridge], i * 4);
  }
  g.setAttribute('forge', new THREE.BufferAttribute(out, 4));
  return g;
}

// ------------------------------------------------------------------------------------ forged steel
/** shared by every forged blade: time for the nie's twinkle, how awakened the wielded weapon is (0 … 1) */
export const forgeUniforms = { uForgeTime: { value: 0 }, uForgeAwake: { value: 0 },
  /** how much of the lit steel (its reflections) comes back over the weapon's glow (katana-fx.ts keeps a quarter) */
  uForgeLit: { value: 0.38 } };

// a studio key over the viewer's shoulder: the facet that turns to it flares, the one turned away dims,
// so the steel keeps its planes even when its own glow outshines the scene's light
const FORGE_KEY = /* glsl */`
  if (vForge.z > 0.5) {
    float fKey = dot(normal, normalize(vec3(-0.35, 0.62, 0.7)));
    totalEmissiveRadiance *= mix(0.72, 1.25, smoothstep(0.45, 0.92, fKey));
  }
`;

const FORGE_PAINT = /* glsl */`
  if (vForge.z > 0.5) {
    float fAlong = vForge.x, fAcross = clamp(vForge.y, 0.0, 1.0), fKind = vForge.z, fRidge = vForge.w;
    bool fDouble = abs(fKind - 2.0) < 0.5, fFlat = fKind > 3.5;
    float fEdge = fDouble ? 1.0 - abs(fAcross * 2.0 - 1.0) : fAcross;   // 0 on a cutting edge
    // the hamon: a slow notare wave with gunome lobes, rising into the point (boshi) and fading in at the base
    float fWave = 0.065 * sin(fAlong * 29.0 + 1.6 * sin(fAlong * 6.3)) + 0.05 * abs(sin(fAlong * 61.0 + 0.7)) - 0.03;
    float fLine = fFlat ? 0.17 + fWave * 0.45 : fDouble ? 0.36 + fWave * 0.8 : (0.3 + fWave) * fRidge / 0.66;
    fLine = mix(fLine, (fDouble ? 0.8 : fRidge * 0.82), smoothstep(0.82, 0.97, fAlong));
    fLine *= smoothstep(-0.05, 0.07, fAlong);
    float fD = fEdge - fLine;
    float fHamon = 1.0 - smoothstep(-0.02, 0.02, fD);
    float fNioi = exp(-fD * fD * 1300.0);
    // nie: crystals strewn along the line and into the hamon, twinkling as the blade turns
    vec2 fCell = floor(vec2(fAlong * 340.0, fEdge * 38.0));
    float fH = fract(sin(dot(fCell, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 fView = normalize(vViewPosition);
    float fTw = 0.5 + 0.5 * sin(uForgeTime * (1.4 + 4.0 * fH) + fH * 37.0 + fView.x * 9.0 + fView.y * 7.0);
    float fNie = step(0.9 - 0.08 * uForgeAwake, fH) * exp(-fD * fD * 260.0) * fTw * fTw;
    // hada: the folded steel's grain (itame), drawn out along the blade
    float fGrain = sin(fAlong * 300.0 + 2.6 * sin(fEdge * 23.0 + fAlong * 31.0) + 1.4 * sin(fAlong * 83.0 - fEdge * 47.0))
                 * (0.6 + 0.4 * sin(fEdge * 97.0 + fAlong * 140.0));
    float fHada = 0.955 + 0.045 * fGrain;
    float fShinogi = (fDouble || fFlat) ? 0.0 : smoothstep(fRidge - 0.012, fRidge + 0.012, fAcross);
    float fRidgeLine = exp(-pow((fAcross - fRidge) / 0.016, 2.0));
    float fHi = 0.0;
    if (abs(fKind - 3.0) < 0.5) fHi = smoothstep(fRidge + 0.05, fRidge + 0.09, fAcross) * (1.0 - smoothstep(0.85, 0.89, fAcross))
      * smoothstep(0.0, 0.03, fAlong) * (1.0 - smoothstep(0.55, 0.62, fAlong));
    float fKeen = 1.0 - smoothstep(0.0, 0.05, fEdge);
    if (fDouble) fShinogi = 0.0;
    // lit steel: a frosted hamon, the mirror of the ji, the burnished shinogi-ji, the groove in shadow.
    // Every shade keeps the steel's own hue: the coloured blades of the shop stay theirs.
    vec3 fBase = diffuseColor.rgb * fHada;
    float fLum = dot(fBase, vec3(0.3, 0.5, 0.2));
    vec3 fFrost = mix(fBase, fBase * 0.55 + vec3(fLum * 0.45 + 0.14), 0.75);
    // a double-edged or flat-ground blade turns one bevel to the light and leaves the other in shade
    float fShade = fDouble ? (1.0 - smoothstep(fRidge - 0.012, fRidge + 0.012, fAcross)) : fFlat ? 1.0 - smoothstep(fRidge - 0.02, fRidge + 0.02, fAcross) : 0.0;
    float fFall = fDouble ? abs(fAcross - fRidge) / max(fRidge, 1.0 - fRidge) : 0.0;
    diffuseColor.rgb = mix(fBase * 0.9, fFrost, fHamon) * mix(1.0, 0.72, fShinogi) * (1.0 - 0.35 * fHi);
    diffuseColor.rgb *= mix(1.0, fDouble ? 0.6 : 0.82, fShade);
    roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * 0.5, fShinogi), max(roughnessFactor, 0.36), fHamon);
    metalnessFactor *= mix(1.0, 0.75, fHamon);
    // the blade's own glow, lit the same way: the temper line burns brightest
    vec3 fE = totalEmissiveRadiance;
    vec3 fWhite = vec3(max(fE.r, max(fE.g, fE.b)));
    vec3 fGlow = fE * fHada * mix(0.8, 1.1, fHamon);
    fGlow = mix(fGlow, mix(fE, fWhite, 0.3), 0.25 * fHamon);
    fGlow *= mix(1.0, 0.62, fShinogi) * (1.0 - 0.35 * fHi);
    fGlow *= mix(1.0, fDouble ? 0.42 : 0.74, fShade) * mix(1.12, 0.76, fFall);
    fGlow += (fE * 0.55 + fWhite * 0.25) * fNioi * (0.8 + 0.6 * uForgeAwake);
    fGlow += mix(fE, fWhite, 0.7) * fNie * (1.6 + 2.0 * uForgeAwake);
    fGlow += mix(fE, fWhite, 0.4) * (fKeen * (fDouble ? 0.7 : 0.45) + fRidgeLine * 0.2);
    totalEmissiveRadiance = fGlow;
  }
`;

/** teach a steel material to read the forged blades' coordinates (meshes without them are left as they are) */
export function forgeSteel<M extends THREE.MeshStandardMaterial>(mat: M): M {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, forgeUniforms);
    // a geometry without the attribute reads (0, 0, 0, 1): kind 0, untouched
    sh.vertexShader = 'attribute vec4 forge;\nvarying vec4 vForge;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvForge = forge;');
    sh.fragmentShader = 'varying vec4 vForge;\nuniform float uForgeTime;\nuniform float uForgeAwake;\nuniform float uForgeLit;\n' + sh.fragmentShader
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + FORGE_PAINT)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FORGE_KEY)
      // keep the lit steel before the glow takes over (katana-fx.ts mixes right before this include),
      // and give forged blades back their reflections so they read as metal, not glass
      .replace('#include <opaque_fragment>', 'vec3 fLit = outgoingLight;\n#include <opaque_fragment>\nif (vForge.z > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, fLit, uForgeLit);');
  };
  mat.customProgramCacheKey = () => key() + '|forge-v3';
  return mat;
}

// ------------------------------------------------------------------------------------ painted finishes
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const css = (c: THREE.Color, k = 1) => `rgb(${Math.round(Math.min(1, c.r * k) * 255)},${Math.round(Math.min(1, c.g * k) * 255)},${Math.round(Math.min(1, c.b * k) * 255)})`;

/** one diamond of the tsuka-ito: two silk bands crossing over white rayskin (same). `height` paints the bump */
function drawIto(x: CanvasRenderingContext2D, silk: THREE.Color, height: boolean) {
  const S = 128, r = rng(7);
  const tone = (k: number) => height ? `rgb(${k},${k},${k})` : '';
  x.fillStyle = height ? tone(70) : '#d9d0bb';
  x.fillRect(0, 0, S, S);
  // the rayskin's nodules
  for (let i = 0; i < 420; i++) {
    const px = r() * S, py = r() * S, rad = 1.2 + r() * 2.6;
    x.fillStyle = height ? tone(110 + r() * 60) : `rgba(${246 - r() * 30},${240 - r() * 30},${226 - r() * 40},0.9)`;
    x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
  }
  const bands: [number, number, number, number][] = [[0, 0, S, S], [S, 0, 0, S]];
  bands.forEach(([x0, y0, x1, y1]) => {
    for (const [dx, dy] of [[0, 0], [-S, 0], [S, 0], [0, -S], [0, S]]) {
      const line = (w: number, style: string) => {
        x.strokeStyle = style; x.lineWidth = w; x.lineCap = 'butt';
        x.beginPath(); x.moveTo(x0 + dx - (x1 - x0), y0 + dy - (y1 - y0)); x.lineTo(x1 + dx + (x1 - x0), y1 + dy + (y1 - y0)); x.stroke();
      };
      // the band that crosses over casts a shadow on the one beneath
      line(54, height ? tone(40) : 'rgba(0,0,0,0.55)');
      line(46, height ? tone(200) : css(silk));
      // the twill of the silk, and the fold down the middle of the flattened band
      for (let k = -4; k <= 4; k++) {
        const off = k * 5, nx = (y1 - y0) / Math.hypot(S, S), ny = -(x1 - x0) / Math.hypot(S, S);
        x.strokeStyle = height ? tone(k % 2 ? 175 : 215) : (k % 2 ? css(silk, 0.72) : css(silk, 1.22));
        x.lineWidth = 1.6;
        x.beginPath();
        x.moveTo(x0 + dx + nx * off - (x1 - x0), y0 + dy + ny * off - (y1 - y0));
        x.lineTo(x1 + dx + nx * off + (x1 - x0), y1 + dy + ny * off + (y1 - y0));
        x.stroke();
      }
      line(3, height ? tone(150) : css(silk, 0.55));
    }
  });
}

/** dark iron with a rust-brown and blue-black patina, hammer dents and pits */
function drawIron(x: CanvasRenderingContext2D, height: boolean) {
  const S = 256, r = rng(19);
  x.fillStyle = height ? '#808080' : '#4a4644';
  x.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) {
    const px = r() * S, py = r() * S, rad = 4 + r() * 22;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    const c = height ? (r() < .5 ? '60,60,60' : '170,170,170') : ['38,34,32', '96,64,44', '44,48,56', '70,66,62'][Math.floor(r() * 4)];
    g.addColorStop(0, `rgba(${c},${height ? .22 : .32})`); g.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 900; i++) {
    x.fillStyle = height ? `rgba(20,20,20,${.3 + r() * .4})` : `rgba(18,14,12,${.25 + r() * .4})`;
    x.beginPath(); x.arc(r() * S, r() * S, .5 + r() * 1.4, 0, 7); x.fill();
  }
}

/** filed brass or gold: the smith's diagonal file strokes (keshō-yasuri) over a warm sheen */
function drawFiled(x: CanvasRenderingContext2D, tint: string, height: boolean) {
  const S = 128, r = rng(23);
  x.fillStyle = height ? '#808080' : tint;
  x.fillRect(0, 0, S, S);
  x.save(); x.translate(S / 2, S / 2); x.rotate(-0.5);
  for (let i = 0; i < 260; i++) {
    const y = (r() - .5) * S * 1.6, l = 0.2 + r() * .6;
    x.strokeStyle = height ? `rgba(${r() < .5 ? '40,40,40' : '220,220,220'},${.25 + r() * .3})` : (r() < .5 ? `rgba(255,240,200,${.12 + r() * .18})` : `rgba(80,52,10,${.12 + r() * .2})`);
    x.lineWidth = .6 + r() * 1.2;
    x.beginPath(); x.moveTo(-S, y); x.lineTo(S * l, y); x.stroke();
  }
  x.restore();
}

/** straight long grain for a shaft (v runs along it), under lacquer or bare */
function drawWood(x: CanvasRenderingContext2D, wood: THREE.Color, height: boolean) {
  const W = 64, H = 256, r = rng(31);
  x.fillStyle = height ? '#808080' : css(wood);
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    let px = r() * W;
    const k = 0.62 + r() * 0.6, w = .5 + r() * 1.8;
    x.strokeStyle = height ? `rgba(${k > 1 ? '200,200,200' : '40,40,40'},.45)` : css(wood, k);
    x.lineWidth = w; x.globalAlpha = .55;
    x.beginPath(); x.moveTo(px, 0);
    for (let y = 0; y <= H; y += 16) { px += (r() - .5) * 1.6; x.lineTo(px, y); }
    x.stroke();
  }
  x.globalAlpha = 1;
}

/** a spiral of twisted wire or leather thong (v along the grip): rapiers, the broadsword, the staff */
function drawSpiral(x: CanvasRenderingContext2D, base: THREE.Color, height: boolean) {
  const S = 64;
  x.fillStyle = height ? '#303030' : css(base, .5);
  x.fillRect(0, 0, S, S);
  for (let k = -2; k <= 2; k++) {
    x.save(); x.translate(k * S / 2, 0);
    const g = x.createLinearGradient(0, 0, S / 2, -S / 2);
    g.addColorStop(0, height ? '#404040' : css(base, .55));
    g.addColorStop(.5, height ? '#f0f0f0' : css(base, 1.3));
    g.addColorStop(1, height ? '#404040' : css(base, .55));
    x.fillStyle = g;
    x.beginPath(); x.moveTo(0, S); x.lineTo(S / 2 - 3, S); x.lineTo(S - 3, 0); x.lineTo(S / 2, 0); x.closePath(); x.fill();
    x.restore();
  }
}

const cache = new Map<string, THREE.Material>();
function cached<M extends THREE.Material>(key: string, make: () => M): M {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as M;
}
const pair = (key: string, draw: (x: CanvasRenderingContext2D, height: boolean) => void, w: number, h: number) =>
  cached('tex:' + key, () => {
    const m = new THREE.MeshBasicMaterial();
    m.map = canvasTex(w, h, x => draw(x, false));
    m.alphaMap = canvasTex(w, h, x => draw(x, true), false);
    return m;
  });

/** a feather laid along u (0 root, 1 tip) with its quill at v = .5: the barbs sweep from the quill towards the tip */
function drawFeather(x: CanvasRenderingContext2D, tint: string, groove: string, shine: string, height: boolean) {
  const W = 256, H = 128;
  x.fillStyle = height ? '#7a7a7a' : tint;
  x.fillRect(0, 0, W, H);
  for (let i = -6; i < 44; i++) {
    const px = i * W / 38;
    for (const [edge, dy] of [[0, 1], [H, -1]] as const) {
      x.strokeStyle = height ? 'rgba(30,30,30,.75)' : groove; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(px, H / 2); x.quadraticCurveTo(px + W * .07, H / 2 - dy * H * .28, px + W * .17, edge); x.stroke();
      x.strokeStyle = height ? 'rgba(235,235,235,.7)' : shine; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(px + 3, H / 2 - dy * 3); x.quadraticCurveTo(px + 3 + W * .07, H / 2 - dy * H * .28, px + 3 + W * .17, edge); x.stroke();
    }
  }
  // the quill, thick at the root and drawn to a hair at the tip
  for (let k = 0; k < 2; k++) {
    x.fillStyle = height ? (k ? '#ffffff' : '#202020') : (k ? shine : groove);
    x.beginPath(); x.moveTo(0, H / 2 - 7 + k * 2); x.lineTo(W * .97, H / 2 - .6); x.lineTo(W * .97, H / 2 + .6); x.lineTo(0, H / 2 + 7 - k * 2); x.fill();
  }
}

/** the finishes; every material is shared, the geometry's UVs set the scale of the pattern */
export const FORGE = {
  /** silk tsuka-ito over rayskin, in the wrap's colour */
  ito: (silk: number) => cached('ito' + silk, () => {
    const c = new THREE.Color(silk), t = pair('ito' + silk, (x, h) => drawIto(x, c, h), 128, 128);
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: 2.2, roughness: .72, metalness: 0 });
  }),
  /** patinated iron: tsuba, collars and pommels */
  iron: () => cached('iron', () => {
    const t = pair('iron', drawIron, 256, 256);
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: 1.4, roughness: .52, metalness: .78, color: 0xb8b4b0 });
  }),
  /** shakudō: the blue-black copper-gold alloy of fine fittings, its patina polished */
  shakudo: () => cached('shakudo', () => {
    const t = pair('iron', drawIron, 256, 256);
    return new THREE.MeshPhysicalMaterial({ color: 0x3a3848, bumpMap: t.alphaMap, bumpScale: .6, roughness: .3, metalness: .85, clearcoat: .5, clearcoatRoughness: .25 });
  }),
  /** filed brass (habaki, seppa) */
  brass: () => cached('brass', () => {
    const t = pair('brass', (x, h) => drawFiled(x, '#c99a48', h), 128, 128);
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: .8, roughness: .3, metalness: 1 });
  }),
  /** polished gilt: rims, menuki, the rapier's hilt */
  gold: () => cached('gold', () => {
    const t = pair('gold', (x, h) => drawFiled(x, '#e2b55a', h), 128, 128);
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: .3, roughness: .2, metalness: 1 });
  }),
  copper: () => cached('copper', () => new THREE.MeshStandardMaterial({ color: 0xc27a4c, roughness: .32, metalness: 1 })),
  /** lacquered wood (shafts): clear coat over the grain */
  wood: (tint: number, lacquer = true) => cached('wood' + tint + lacquer, () => {
    const c = new THREE.Color(tint), t = pair('wood' + tint, (x, h) => drawWood(x, c, h), 64, 256);
    return new THREE.MeshPhysicalMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: 1, roughness: lacquer ? .45 : .7, metalness: 0,
      clearcoat: lacquer ? 1 : 0, clearcoatRoughness: .12 });
  }),
  /** a spiral wrap of wire or leather */
  spiral: (tint: number, metal = false) => cached('spiral' + tint + metal, () => {
    const c = new THREE.Color(tint), t = pair('spiral' + tint, (x, h) => drawSpiral(x, c, h), 64, 64);
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: 1.6, roughness: metal ? .3 : .75, metalness: metal ? 1 : 0 });
  }),
  /** polished gold, burnished smooth: a relic's mounts */
  gilt: () => cached('gilt', () => new THREE.MeshPhysicalMaterial({ color: 0xf0c060, metalness: 1, roughness: .17,
    clearcoat: .5, clearcoatRoughness: .1 })),
  /** a chased gold feather (UVs: u along it, v = .5 on the quill) */
  plume: () => cached('plume', () => {
    const t = pair('plume', (x, h) => drawFeather(x, '#efc164', 'rgba(110,66,8,.55)', 'rgba(255,244,205,.6)', h), 256, 128);
    t.map!.wrapS = t.map!.wrapT = t.alphaMap!.wrapS = t.alphaMap!.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshPhysicalMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: 1.2, metalness: 1, roughness: .22, clearcoat: .4, clearcoatRoughness: .15 });
  }),
  /** a mother-of-pearl feather */
  pearlPlume: () => cached('pearl-plume', () => {
    const t = pair('pearl-plume', (x, h) => drawFeather(x, '#efe3cc', 'rgba(140,112,84,.5)', 'rgba(255,255,255,.7)', h), 256, 128);
    t.map!.wrapS = t.map!.wrapT = t.alphaMap!.wrapS = t.alphaMap!.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshPhysicalMaterial({ map: t.map, bumpMap: t.alphaMap, bumpScale: 1, roughness: .3, metalness: .05,
      clearcoat: 1, clearcoatRoughness: .08, sheen: 1, sheenColor: new THREE.Color(0xffd9a8), sheenRoughness: .4, iridescence: .4 });
  }),
  /** mother-of-pearl enamel: the seraph's feathers */
  pearl: () => cached('pearl', () => new THREE.MeshPhysicalMaterial({ color: 0xf2e9da, roughness: .32, metalness: .1,
    clearcoat: 1, clearcoatRoughness: .1, sheen: 1, sheenColor: new THREE.Color(0xffd9a8), sheenRoughness: .4, iridescence: .35 })),
  /** a cut gem lit from inside */
  gem: (tint: number, glow = tint) => cached('gem' + tint + ':' + glow, () => new THREE.MeshPhysicalMaterial({ color: tint, emissive: glow,
    emissiveIntensity: 1.1, roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .02, flatShading: true })),
  lacquer: (tint: number) => cached('lacquer' + tint, () =>
    new THREE.MeshPhysicalMaterial({ color: tint, roughness: .35, metalness: .05, clearcoat: 1, clearcoatRoughness: .08 }))
};

// ------------------------------------------------------------------------------------ koshirae
const along = <G extends THREE.BufferGeometry>(g: G) => g.rotateX(Math.PI / 2);
function scaleUv(g: THREE.BufferGeometry, u: number, v: number) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return g;
}
function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, z = 0, name?: string) {
  const o = new THREE.Mesh(g, m);
  o.position.z = z;
  o.castShadow = o.receiveShadow = true;
  if (name) o.name = name;
  parent.add(o);
  return o;
}

/** a wrapped grip from z0 to z1: oval, gently waisted, in `wrap` (its pattern repeats `turns` times) */
export function grip(parent: THREE.Object3D, z0: number, z1: number, r: number, wrap: THREE.Material, oval = .84, turns?: number) {
  const len = z1 - z0, g = new THREE.CylinderGeometry(r, r, len, 24, 16, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / len + .5;
    const k = 1 - .07 * Math.sin(Math.PI * v) + .05 * Math.pow(Math.abs(v - .5) * 2, 6);
    p.setXYZ(i, p.getX(i) * k * oval, p.getY(i), p.getZ(i) * k);
  }
  const n = turns ?? Math.max(2, Math.round(len / (Math.PI * r * .8)));
  scaleUv(g, 2, n);
  g.computeVertexNormals();
  return add(parent, along(g).translate(0, 0, (z0 + z1) / 2), wrap);
}

/** a turned fitting between z0 and z1 following a lathe profile [radius, 0 … 1 along] */
export function turned(parent: THREE.Object3D, z0: number, z1: number, profile: [number, number][], m: THREE.Material, oval = .84, sides = 28) {
  const pts = profile.map(([r, t]) => new THREE.Vector2(Math.max(1e-4, r), z0 + (z1 - z0) * t));
  const g = new THREE.LatheGeometry(pts, sides);
  // the lathe turns round +y: lay it along +z, then squeeze it oval like the grip
  g.rotateX(Math.PI / 2);
  g.scale(oval, 1, 1);
  scaleUv(g, 3, 1);
  g.computeVertexNormals();
  return add(parent, g, m);
}

export type TsubaStyle = 'mokko' | 'maru' | 'aoi' | 'kaku' | 'tachi';
/** the guard's outline radius at angle a (a = 0 points to the blade's flat, +x) */
function tsubaRadius(style: TsubaStyle, a: number) {
  switch (style) {
    case 'mokko': return .86 + .14 * Math.pow(Math.abs(Math.cos(2 * a)), .45);
    case 'aoi': return .8 + .2 * Math.pow(Math.abs(Math.cos(2 * a)), .7);
    case 'kaku': { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return .9 / Math.pow(Math.pow(c, 5) + Math.pow(s, 5), .2); }
    case 'tachi': return .92 + .08 * Math.cos(4 * a);
    default: return 1;
  }
}
function outlineShape(style: TsubaStyle, rx: number, ry: number, k = 1, n = 96) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, r = tsubaRadius(style, a) * k;
    pts.push(new THREE.Vector2(Math.cos(a) * r * rx, Math.sin(a) * r * ry));
  }
  return pts;
}
const holePath = (pts: THREE.Vector2[]) => new THREE.Path(pts.slice().reverse());
function circlePts(cx: number, cy: number, r: number, n = 20) {
  return Array.from({ length: n }, (_, i) => new THREE.Vector2(cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r));
}

export interface TsubaOpts {
  z: number; r: number; style: TsubaStyle; thick?: number;
  /** width across the blade's flat relative to the height (edge to spine) */
  oval?: number;
  /** the blade's half-width and half-thickness at the guard, for the central hole */
  blade?: [number, number];
  /** openwork: 'moon' crescents, 'petals' on the diagonals, 'none' */
  openwork?: 'moon' | 'petals' | 'none';
  iron?: THREE.Material; rim?: THREE.Material;
}
/** the guard: openwork plate with its hitsu-ana, a gilt rim (fukurin) and a seppa washer either side */
export function tsuba(parent: THREE.Object3D, o: TsubaOpts) {
  const thick = o.thick ?? .006, rx = o.r * (o.oval ?? .9), ry = o.r;
  const sh = new THREE.Shape(outlineShape(o.style, rx, ry, .94));
  const [bw, bt] = o.blade ?? [.017, .0045];
  // nakago-ana: the tang's wedge
  sh.holes.push(holePath([new THREE.Vector2(-bt, bw * .9), new THREE.Vector2(bt, bw * .9), new THREE.Vector2(bt * .4, -bw), new THREE.Vector2(-bt * .4, -bw)]));
  // hitsu-ana: the half-moon openings for the kozuka and kōgai, either side of the tang
  for (const s of [-1, 1]) {
    const pts: THREE.Vector2[] = [];
    const cx = s * rx * .5, h = ry * .2, w = rx * .16;
    for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI; pts.push(new THREE.Vector2(cx + s * Math.cos(a) * w, Math.sin(a) * h)); }
    sh.holes.push(s > 0 ? holePath(pts) : new THREE.Path(pts));
  }
  if (o.openwork === 'moon') {
    // a crescent moon over the spine and a small star below the edge
    const moon: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) { const a = Math.PI * (.15 + .7 * i / 16); moon.push(new THREE.Vector2(Math.cos(a) * ry * .62 * .9, ry * .32 + Math.sin(a) * ry * .38)); }
    for (let i = 16; i >= 0; i--) { const a = Math.PI * (.22 + .56 * i / 16); moon.push(new THREE.Vector2(Math.cos(a) * ry * .5 * .9, ry * .38 + Math.sin(a) * ry * .26)); }
    sh.holes.push(holePath(moon));
    sh.holes.push(holePath(circlePts(0, -ry * .66, ry * .07, 12)));
  } else if (o.openwork === 'petals') {
    for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i < 16; i++) {
        const t = i / 16 * Math.PI * 2, pr = ry * .13 * (1 - .35 * Math.cos(t)) , px = Math.cos(t) * pr * .55, py = Math.sin(t) * pr;
        const ca = Math.cos(a - Math.PI / 2), sa = Math.sin(a - Math.PI / 2), d = ry * .64;
        pts.push(new THREE.Vector2(Math.cos(a) * rx / ry * d + px * ca - py * sa, Math.sin(a) * d + px * sa + py * ca));
      }
      sh.holes.push(holePath(pts));
    }
  }
  const bevel = thick * .18;
  const plate = new THREE.ExtrudeGeometry(sh, { depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  plate.translate(0, 0, -(thick - bevel * 2) / 2);
  scaleUv(plate, 1 / (o.r * 2), 1 / (o.r * 2));
  const g = new THREE.Group(); g.name = 'tsuba'; g.position.z = o.z; parent.add(g);
  add(g, plate, o.iron ?? FORGE.iron());
  // fukurin: a gilt rim round the plate
  const rim = new THREE.Shape(outlineShape(o.style, rx, ry, 1));
  rim.holes.push(holePath(outlineShape(o.style, rx, ry, .935)));
  const rd = thick * 1.12;
  const rimG = new THREE.ExtrudeGeometry(rim, { depth: rd - .001, bevelEnabled: true, bevelThickness: .0005, bevelSize: .0005, bevelSegments: 2, curveSegments: 8 });
  rimG.translate(0, 0, -(rd - .001) / 2);
  scaleUv(rimG, 6, 6);
  add(g, rimG, o.rim ?? FORGE.gold());
  // seppa: oval washers hugging the habaki and the fuchi
  for (const s of [-1, 1]) {
    const w = new THREE.Shape(outlineShape('maru', bt * 2.6 + .004, bw * 1.25 + .003, 1, 40));
    const sg = new THREE.ExtrudeGeometry(w, { depth: .0012, bevelEnabled: true, bevelThickness: .0004, bevelSize: .0004, bevelSegments: 1 });
    sg.translate(0, 0, s * (thick / 2 + .001) - .0006);
    scaleUv(sg, 20, 20);
    add(g, sg, FORGE.brass());
  }
  return g;
}

/** the habaki: a filed collar locking the blade into the guard, its spine side sloped forward */
export function habaki(parent: THREE.Object3D, z0: number, z1: number, halfW: number, halfT: number, centerY = 0) {
  const sh = new THREE.Shape();
  // the blade's section, a little proud of it: keen at the edge (-y), rounded on the spine (+y)
  sh.moveTo(0, -halfW);
  sh.quadraticCurveTo(halfT * 1.1, -halfW * .6, halfT, 0);
  sh.quadraticCurveTo(halfT * .95, halfW * .85, 0, halfW);
  sh.quadraticCurveTo(-halfT * .95, halfW * .85, -halfT, 0);
  sh.quadraticCurveTo(-halfT * 1.1, -halfW * .6, 0, -halfW);
  const len = z1 - z0, b = Math.min(halfT * .25, .0012);
  const g = new THREE.ExtrudeGeometry(sh, { depth: len - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 6 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // the front face slopes back along the spine (the machi)
    const t = (p.getY(i) + halfW) / (2 * halfW);
    if (p.getZ(i) > len * .5) p.setZ(i, p.getZ(i) - len * .32 * Math.max(0, t - .35));
  }
  g.translate(0, centerY, z0 + b);
  scaleUv(g, 30, 30);
  g.computeVertexNormals();
  return add(parent, g, FORGE.brass(), 0, 'habaki');
}

export interface KoshiraeOpts {
  /** the grip from the pommel end to the collar */
  grip: [number, number]; r: number;
  tsuba: Omit<TsubaOpts, 'blade'>;
  /** the blade at the guard: half-width, half-thickness, centre (y) and where the habaki ends */
  blade: { halfW: number; halfT: number; y?: number; habakiEnd: number };
  ito?: number; oval?: number;
  /** menuki ornaments on the grip */
  ornaments?: boolean;
}
/** a full Japanese mounting: kashira, wrapped tsuka with menuki, fuchi, seppa, tsuba and habaki */
export function koshirae(parent: THREE.Object3D, o: KoshiraeOpts) {
  const [z0, z1] = o.grip, r = o.r, oval = o.oval ?? .84;
  const group = new THREE.Group(); group.name = 'koshirae'; parent.add(group);
  const cap = Math.min(.016, (z1 - z0) * .07), collar = Math.min(.015, (z1 - z0) * .065);
  grip(group, z0 + cap * .6, z1 - collar * .6, r, FORGE.ito(o.ito ?? 0x1b2036), oval);
  // kashira: the pommel cap, domed, with a gilt band
  turned(group, z0 - cap * .25, z0 + cap, [[.0001, 0], [r * .55, .02], [r * .92, .2], [r * 1.05, .5], [r * 1.06, .85], [r * 1.02, 1]], FORGE.shakudo(), oval);
  turned(group, z0 + cap * .62, z0 + cap * .9, [[r * 1.075, 0], [r * 1.09, .5], [r * 1.075, 1]], FORGE.gold(), oval);
  // fuchi: the collar at the guard
  turned(group, z1 - collar, z1, [[r * 1.02, 0], [r * 1.08, .3], [r * 1.1, 1]], FORGE.shakudo(), oval);
  turned(group, z1 - collar * .35, z1 - collar * .1, [[r * 1.11, 0], [r * 1.12, .5], [r * 1.11, 1]], FORGE.gold(), oval);
  if (o.ornaments !== false) {
    const len = z1 - z0;
    menukiPair(group, z0 + len * .42, r, Math.min(.034, len * .14), oval);
  }
  tsuba(group, { ...o.tsuba, blade: [o.blade.halfW, o.blade.halfT] });
  const tz = o.tsuba.z + (o.tsuba.thick ?? .006) / 2 + .0024;
  habaki(group, tz, o.blade.habakiEnd, o.blade.halfW * 1.08, o.blade.halfT * 1.5 + .0012, o.blade.y ?? 0);
  return group;
}

/** two menuki, one on each face of the grip, offset along it as a smith sets them */
function menukiPair(parent: THREE.Object3D, z: number, r: number, size: number, oval: number) {
  const L = size, H = size * .36;
  const sh = new THREE.Shape();
  sh.moveTo(-L / 2, 0);
  sh.bezierCurveTo(-L * .3, H, -L * .1, -H * .6, L * .08, H * .4);
  sh.bezierCurveTo(L * .2, H * 1.1, L * .42, H * .5, L / 2, 0);
  sh.bezierCurveTo(L * .36, -H * .2, L * .2, H * .1, L * .08, -H * .5);
  sh.bezierCurveTo(-L * .05, -H * 1.1, -L * .3, -H * .3, -L / 2, 0);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(sh, { depth: .0016, bevelEnabled: true, bevelThickness: .0011, bevelSize: .0011, bevelSegments: 2, curveSegments: 8 });
    // shape x → along the grip (z), shape y → across (y), relief → out of the flat (±x)
    // (mirrored across y on one face so neither turns inside out)
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, s, 0, 0, -s, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    g.translate(s * r * oval * .93, 0, z + s * L * .4);
    scaleUv(g, 40, 40);
    g.computeVertexNormals();
    add(parent, g, FORGE.gold(), 0, 'menuki');
  }
}
