// The heroes' own armours (armor.ts, HeroGear): pieces worn over Lumen's, Jin's and Igris's bodies.
// Each hero's body is measured once in the rest pose (profileBody): every piece is then lofted over that
// measured surface — a ring of radii per height round the torso, the arms and the legs — so plates sit on the
// body instead of floating off it or sinking into it, whatever the hero's build.
//   · Lumen: armour on one arm only, breastplates of leaf scales, harness, bark or crystal, high boots, a shield
//     slung across the back;
//   · Jin: dark plate trimmed in cyan neon: collar,
//     belt, vests, gloves, shoulder plates and boots with luminous edges;
//   · Igris: knight's plate by its kind (sentinel, bastion, dragon, solar paladin, infernal), his own plate
//     re-forged in its colours, with pauldrons, breastplates, sabatons and a pavise on the back.
import * as T from 'three';
import type { Armor, HeroGear } from './armor';
import { heraldry, palette } from './heraldry';
import { breastArt, burnish, lamellarArt } from './jin-engraving';
import { leather } from './warrior-materials';
import { weather } from './weathering';
import { taperTube } from './beast-art';

const V = T.Vector3, TAU = Math.PI * 2, PI = Math.PI;
type V3 = T.Vector3;
type Hero = 'lumen' | 'jinwoo' | 'igris';
export interface HeroArmorCtx {
  P: (n: string) => V3;
  hang: (id: string, bone: string, o: T.Object3D) => void;
  bones: Record<string, T.Object3D>;
}

// ------------------------------------------------------------ the measured body
const profiles = new Map<string, Float32Array>();
/** sample the hero's body in the rest pose (call while the skeleton still stands in it), in the avatar's space */
export function profileBody(id: Hero, body: T.Object3D, root: T.Object3D) {
  const pts: number[] = [], v = new V();
  root.updateMatrixWorld(true);
  body.traverse(o => {
    const m = o as T.SkinnedMesh;
    const pos = m.isMesh ? m.geometry.attributes.position : undefined;
    if (!pos) return;
    const idx = m.geometry.index;
    let used: Uint8Array | null = null;
    if (idx) { used = new Uint8Array(pos.count); for (let i = 0; i < idx.count; i++) used[idx.getX(i)] = 1; }
    const step = Math.max(1, Math.floor(pos.count / 12000));
    for (let i = 0; i < pos.count; i += step) {
      if (used && !used[i]) continue;
      if (m.isSkinnedMesh) m.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i);
      v.applyMatrix4(m.matrixWorld);
      root.worldToLocal(v);
      pts.push(v.x, v.y, v.z);
    }
  });
  if (pts.length) profiles.set(id, new Float32Array(pts));
}

interface FitOpts {
  t0: number; t1: number; rMax: number; fallback: number; rings?: number; sectors?: number; minR?: number;
  /** no sector reaches past this many times its ring's median (the base model's own pauldrons, hair, cloth) */
  clip?: number;
}
/** the body round one axis (a → b): the largest radius met in each ring (along the axis) and sector (round it);
 *  angle 0 faces `hint`, +π/2 faces X = axis × hint */
class Fit {
  readonly a: V3; readonly X: V3; readonly Y: V3; readonly Z: V3; readonly len: number;
  private R: Float32Array; private nr: number; private ns: number; private t0: number; private t1: number;
  constructor(pts: Float32Array | undefined, a: V3, b: V3, hint: V3, o: FitOpts) {
    this.a = a.clone();
    const d = b.clone().sub(a);
    this.len = Math.max(1e-3, d.length());
    this.Y = d.normalize();
    this.Z = hint.clone().addScaledVector(this.Y, -hint.dot(this.Y)).normalize();
    this.X = new V().crossVectors(this.Y, this.Z);
    const nr = this.nr = o.rings ?? 12, ns = this.ns = o.sectors ?? 32;
    this.t0 = o.t0; this.t1 = o.t1;
    const R = this.R = new Float32Array(nr * ns).fill(-1);
    const span = o.t1 - o.t0, half = span / (nr - 1) * 0.75;
    if (pts) for (let i = 0; i < pts.length; i += 3) {
      const dx = pts[i] - a.x, dy = pts[i + 1] - a.y, dz = pts[i + 2] - a.z;
      const t = (dx * this.Y.x + dy * this.Y.y + dz * this.Y.z) / this.len;
      if (t < o.t0 - half || t > o.t1 + half) continue;
      const x = dx * this.X.x + dy * this.X.y + dz * this.X.z, z = dx * this.Z.x + dy * this.Z.y + dz * this.Z.z;
      const r = Math.hypot(x, z);
      if (r > o.rMax) continue;
      const k = Math.min(nr - 1, Math.max(0, Math.round((t - o.t0) / span * (nr - 1))));
      const s = Math.floor((Math.atan2(x, z) + PI) / TAU * ns) % ns;
      if (r > R[k * ns + s]) R[k * ns + s] = r;
    }
    if (o.clip) for (let k = 0; k < nr; k++) {
      const row = Array.from(R.subarray(k * ns, k * ns + ns)).filter(r => r >= 0).sort((a, b) => a - b);
      if (row.length < 3) continue;
      const cap = row[row.length >> 1] * o.clip;
      for (let s = 0; s < ns; s++) if (R[k * ns + s] > cap) R[k * ns + s] = cap;
    }
    // close the gaps round each ring, then between rings; the fallback where nothing was measured
    const valid = new Array(nr).fill(false);
    for (let k = 0; k < nr; k++) {
      const row = k * ns, have: number[] = [];
      for (let s = 0; s < ns; s++) if (R[row + s] >= 0) have.push(s);
      if (!have.length) continue;
      valid[k] = true;
      for (let s = 0; s < ns; s++) {
        if (R[row + s] >= 0) continue;
        let l = s, r = s, dl = 0, dr = 0;
        do { l = (l - 1 + ns) % ns; dl++; } while (R[row + l] < 0);
        do { r = (r + 1) % ns; dr++; } while (R[row + r] < 0);
        R[row + s] = (R[row + l] * dr + R[row + r] * dl) / (dl + dr);
      }
    }
    for (let k = 0; k < nr; k++) {
      if (valid[k]) continue;
      let src = -1;
      for (let d = 1; d < nr && src < 0; d++) { if (k - d >= 0 && valid[k - d]) src = k - d; else if (k + d < nr && valid[k + d]) src = k + d; }
      for (let s = 0; s < ns; s++) R[k * ns + s] = src < 0 ? o.fallback : R[src * ns + s];
    }
    // a conservative outer envelope: widen each sector to its neighbours, then soften
    const tmp = new Float32Array(R.length);
    for (let k = 0; k < nr; k++) for (let s = 0; s < ns; s++)
      tmp[k * ns + s] = Math.max(R[k * ns + s], R[k * ns + (s + 1) % ns], R[k * ns + (s - 1 + ns) % ns]);
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < nr; k++) for (let s = 0; s < ns; s++)
        R[k * ns + s] = 0.25 * tmp[k * ns + (s + ns - 1) % ns] + 0.5 * tmp[k * ns + s] + 0.25 * tmp[k * ns + (s + 1) % ns];
      tmp.set(R);
    }
    for (let k = 0; k < nr; k++) for (let s = 0; s < ns; s++) {
      const up = tmp[Math.max(0, k - 1) * ns + s], dn = tmp[Math.min(nr - 1, k + 1) * ns + s];
      R[k * ns + s] = Math.max(o.minR ?? 0.01, 0.25 * up + 0.5 * tmp[k * ns + s] + 0.25 * dn);
    }
  }
  /** measured radius at t (along the axis, 0..1 = a..b; clamped to the measured span) and angle */
  r(t: number, ang: number) {
    const { nr, ns, R } = this;
    const tt = (Math.min(this.t1, Math.max(this.t0, t)) - this.t0) / (this.t1 - this.t0) * (nr - 1);
    const k0 = Math.min(nr - 2, Math.floor(tt)), fk = tt - k0;
    let sa = (ang + PI) / TAU * ns - 0.5;
    sa = ((sa % ns) + ns) % ns;
    const s0 = Math.floor(sa), s1 = (s0 + 1) % ns, fs = sa - s0;
    const at = (k: number) => R[k * ns + s0] * (1 - fs) + R[k * ns + s1] * fs;
    return at(k0) * (1 - fk) + at(k0 + 1) * fk;
  }
  point(t: number, ang: number, off: number, out = new V()) {
    const r = this.r(t, ang) + off;
    return out.copy(this.a).addScaledVector(this.Y, t * this.len)
      .addScaledVector(this.X, Math.sin(ang) * r).addScaledVector(this.Z, Math.cos(ang) * r);
  }
}

interface ShellOpts {
  t0: number; t1: number; a0: number; a1: number; off: number;
  nu?: number; nv?: number; singlePanel?: boolean;
  /** how far the edge at t0 / t1 reaches past it, along the edge (u = 0..1 across the angles) */
  e0?: (u: number) => number; e1?: (u: number) => number;
  /** extra radius over the surface (u, v), and a radius scale along t (domes) */
  swell?: (u: number, v: number) => number; scale?: (t: number) => number;
}
type At = (u: number, v: number, extra?: number) => V3;
function surface(f: Fit, o: ShellOpts): At {
  return (u, v, extra = 0) => {
    const ta = o.t0 - (o.e0?.(u) ?? 0), tb = o.t1 + (o.e1?.(u) ?? 0);
    const t = ta + (tb - ta) * v, ang = o.a0 + (o.a1 - o.a0) * u;
    const r = f.r(t, ang) * (o.scale?.(t) ?? 1) + o.off + (o.swell?.(u, v) ?? 0) + extra;
    return new V().copy(f.a).addScaledVector(f.Y, t * f.len)
      .addScaledVector(f.X, Math.sin(ang) * r).addScaledVector(f.Z, Math.cos(ang) * r);
  };
}
function shell(f: Fit, o: ShellOpts, mat: T.Material) {
  const at = surface(f, o), nu = o.nu ?? 28, nv = o.nv ?? 12;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const width = Math.abs(o.a1 - o.a0) * (f.r((o.t0 + o.t1) / 2, (o.a0 + o.a1) / 2) + o.off), height = Math.abs(o.t1 - o.t0) * f.len;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at(i / nu, j / nv);
    pos.push(p.x, p.y, p.z);
    if (o.singlePanel) uv.push(i/nu, j/nv);
    else uv.push(i / nu * width / 0.16, j / nv * height / 0.16);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { mesh: new T.Mesh(g, mat), at };
}
const tube = (pts: V3[], r: number, mat: T.Material, closed = false) =>
  new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed), Math.max(8, pts.length * 3), r, 6, closed), mat);
/** a line along one edge of a shell: v fixed (round it) or u fixed (along it) */
function rim(at: At, fixed: 'u' | 'v', at01: number, extra: number, n = 24, from = 0, to = 1) {
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) { const s = from + (to - from) * i / n; pts.push(fixed === 'v' ? at(s, at01, extra) : at(at01, s, extra)); }
  return pts;
}
/** set `o` on a shell at (u, v): +z along the surface normal, +y along the shell's v direction */
function seat(o: T.Object3D, at: At, u: number, v: number, extra = 0) {
  const e = 0.01, p = at(u, v, extra);
  const du = at(Math.min(1, u + e), v).sub(at(Math.max(0, u - e), v)).normalize();
  const dv = at(u, Math.min(1, v + e)).sub(at(u, Math.max(0, v - e))).normalize();
  const n = new V().crossVectors(du, dv).normalize();
  // outward: away from the axis
  const c = at(u, v, -0.05);
  if (n.dot(p.clone().sub(c)) < 0) n.negate();
  const x = new V().crossVectors(dv, n).normalize(), y = new V().crossVectors(n, x);
  o.position.copy(p);
  o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, n));
  return o;
}

// ------------------------------------------------------------ surfaces (drawn once per armour)
const css = (c: number, k = 1, a = 1) => {
  const x = new T.Color(c).multiplyScalar(k);
  const q = (v: number) => Math.min(255, Math.max(0, Math.round(v * 255)));
  return `rgba(${q(x.r)},${q(x.g)},${q(x.b)},${a})`;
};
function canvas(draw: (x: CanvasRenderingContext2D, s: number) => void, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  return c;
}
function texOf(c: HTMLCanvasElement, color: boolean) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** a seeded random, so a surface is the same each time it is drawn */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function grain(x: CanvasRenderingContext2D, s: number, r: () => number, ink: string, n: number, w = 1) {
  x.fillStyle = ink;
  for (let i = 0; i < n; i++) x.fillRect(r() * s, r() * s, w + r() * 2, w);
}
function leafPath(x: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number) {
  x.beginPath(); x.moveTo(cx, cy - h / 2);
  x.quadraticCurveTo(cx + w, cy - h * 0.1, cx, cy + h / 2);
  x.quadraticCurveTo(cx - w, cy - h * 0.1, cx, cy - h / 2);
  x.closePath();
}

interface Surf { map: T.Texture; bump: T.Texture; glow: T.Texture }
/** colour, relief and light of one armour's surface: each kind of HeroGear surface drawn on a 256² tile */
function drawSurface(g: HeroGear, seed: number): Surf {
  const r = rng(seed), S = 256;
  // three passes share one layout: colour, relief (grey), light (white where it glows)
  const layout: ((x: CanvasRenderingContext2D, pass: 0 | 1 | 2) => void)[] = [];
  const add = (f: (x: CanvasRenderingContext2D, pass: 0 | 1 | 2) => void) => layout.push(f);
  const base = (pass: number) => pass === 0 ? css(g.base) : pass === 1 ? '#808080' : '#000';
  const line = (x: CanvasRenderingContext2D, pts: [number, number][], w: number) => {
    x.lineWidth = w; x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.stroke();
  };
  switch (g.surface) {
    case 'leather': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      const rr = rng(seed + 1);
      grain(x, S, rr, p === 0 ? css(g.base, 0.75, 0.5) : p === 1 ? 'rgba(60,60,60,.5)' : 'rgba(0,0,0,0)', 1400, 1);
      grain(x, S, rr, p === 0 ? css(g.base, 1.25, 0.35) : p === 1 ? 'rgba(170,170,170,.4)' : 'rgba(0,0,0,0)', 700, 1);
      // stitched seams near the tile's edges, in the trim colour (they glow faintly on the neon outfits)
      x.setLineDash([7, 5]);
      x.strokeStyle = p === 0 ? css(g.trim, 1.1) : p === 1 ? '#c8c8c8' : css(0xffffff, 1, 0.55);
      for (const o of [10, S - 10]) { line(x, [[o, 0], [o, S]], 2.5); line(x, [[0, o], [S, o]], 2.5); }
      x.setLineDash([]);
    }); break;
    case 'leaf': add((x, p) => {
      x.fillStyle = p === 0 ? css(g.base, 0.55) : p === 1 ? '#303030' : '#000'; x.fillRect(0, 0, S, S);
      // rows of overlapping leaf scales, each row offset by half a leaf
      for (let row = -1; row < 7; row++) for (let col = -1; col < 6; col++) {
        const cx = col * 52 + (row % 2 ? 26 : 0) + 26, cy = row * 40 + 22;
        leafPath(x, cx, cy, 30, 58);
        if (p === 0) {
          const gr = x.createLinearGradient(cx, cy - 29, cx, cy + 29);
          gr.addColorStop(0, css(g.base, 1.25)); gr.addColorStop(1, css(g.base, 0.7));
          x.fillStyle = gr;
        } else x.fillStyle = p === 1 ? '#d0d0d0' : '#000';
        x.fill();
        x.strokeStyle = p === 0 ? css(g.metal) : p === 1 ? '#f0f0f0' : css(0xffffff, 1, 0.35);
        x.lineWidth = 2; x.stroke();
        x.strokeStyle = p === 0 ? css(g.trim, 1.2) : p === 1 ? '#909090' : css(0xffffff, 1, 0.8);
        line(x, [[cx, cy - 22], [cx, cy + 24]], 1.5);
      }
    }); break;
    case 'bark': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      const rr = rng(seed + 2);
      // vertical ridges of carved bark split by grooves; the grooves glow (the oak's living sap)
      for (let i = 0; i < 18; i++) {
        let px = rr() * S;
        const pts: [number, number][] = [];
        for (let y = -10; y <= S + 10; y += 16) { px += (rr() - 0.5) * 9; pts.push([px, y]); }
        x.strokeStyle = p === 0 ? css(g.base, 0.4) : p === 1 ? '#202020' : css(0xffffff, 1, 0.9);
        line(x, pts, 2 + rr() * 3);
        x.strokeStyle = p === 0 ? css(g.base, 1.35, 0.6) : p === 1 ? 'rgba(220,220,220,.7)' : 'rgba(0,0,0,0)';
        line(x, pts.map(([a, b]) => [a + 5, b]), 2);
      }
      for (let i = 0; i < 6; i++) {
        const y = rr() * S;
        x.strokeStyle = p === 0 ? css(g.trim, 0.9, 0.8) : p === 1 ? '#606060' : css(0xffffff, 1, 0.5);
        line(x, [[0, y], [S, y + (rr() - 0.5) * 20]], 1.5);
      }
    }); break;
    case 'crystal': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      // faceted plates: a lattice of triangles shaded from light to shadow, with gold filigree between
      const n = 6, c = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const tri of [0, 1]) {
        const k = 0.75 + 0.5 * r();
        x.beginPath();
        if (tri) { x.moveTo(i * c, j * c); x.lineTo((i + 1) * c, j * c); x.lineTo((i + 0.5) * c, (j + 1) * c); }
        else { x.moveTo(i * c, (j + 1) * c); x.lineTo((i + 1) * c, (j + 1) * c); x.lineTo((i + 0.5) * c, j * c); }
        x.closePath();
        x.fillStyle = p === 0 ? css(g.base, k) : p === 1 ? `rgb(${k * 150 | 0},${k * 150 | 0},${k * 150 | 0})` : '#000';
        x.fill();
        x.strokeStyle = p === 0 ? css(g.metal, 1) : p === 1 ? '#f0f0f0' : css(0xffffff, 1, 0.25);
        x.lineWidth = 1.5; x.stroke();
      }
      // veins of light
      x.strokeStyle = p === 0 ? css(g.glow, 1) : p === 1 ? '#a0a0a0' : '#fff';
      for (let i = 0; i < 5; i++) { const y0 = r() * S; line(x, [[0, y0], [S * 0.3, y0 + 30 * (r() - 0.5)], [S * 0.6, y0 + 40 * (r() - 0.5)], [S, y0]], 2); }
    }); break;
    case 'hex': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      const h = 16, w = h * Math.sqrt(3);
      x.strokeStyle = p === 0 ? css(g.base, 0.55) : p === 1 ? '#303030' : 'rgba(0,0,0,0)';
      x.lineWidth = 2;
      for (let row = -1; row < S / (h * 1.5) + 1; row++) for (let col = -1; col < S / w + 1; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * h * 1.5;
        x.beginPath();
        for (let k = 0; k < 6; k++) { const a = PI / 6 + k * PI / 3; x.lineTo(cx + Math.cos(a) * h, cy + Math.sin(a) * h); }
        x.closePath(); x.stroke();
      }
      // a few seams of light running through the weave
      x.strokeStyle = p === 0 ? css(g.glow, 0.8) : p === 1 ? '#a0a0a0' : '#fff';
      line(x, [[0, 64], [S, 64]], 1.5); line(x, [[0, 192], [S, 192]], 1.5);
    }); break;
    case 'quilt': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      // diamond quilting: puffed cells (lighter in their middle), stitched with light
      const c = 64;
      for (let i = -1; i < 5; i++) for (let j = -1; j < 5; j++) {
        const cx = i * c + (j % 2 ? c / 2 : 0), cy = j * c / 2;
        const gr = x.createRadialGradient(cx, cy, 2, cx, cy, c / 2);
        gr.addColorStop(0, p === 0 ? css(g.base, 1.15) : p === 1 ? '#e0e0e0' : '#000');
        gr.addColorStop(1, p === 0 ? css(g.base, 0.78) : p === 1 ? '#404040' : '#000');
        x.fillStyle = gr;
        x.beginPath(); x.moveTo(cx, cy - c / 2); x.lineTo(cx + c / 2, cy); x.lineTo(cx, cy + c / 2); x.lineTo(cx - c / 2, cy); x.closePath(); x.fill();
      }
      x.setLineDash([5, 4]);
      x.strokeStyle = p === 0 ? css(g.glow, 0.9) : p === 1 ? '#303030' : css(0xffffff, 1, 0.7);
      for (let k = -S; k < S * 2; k += c / 2 * Math.SQRT2 * Math.SQRT2) { line(x, [[k, 0], [k + S, S]], 1.5); line(x, [[k, S], [k + S, 0]], 1.5); }
      x.setLineDash([]);
    }); break;
    case 'pinstripe': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      grain(x, S, rng(seed + 3), p === 0 ? css(g.base, 1.2, 0.25) : 'rgba(0,0,0,0)', 900);
      for (let i = 0; i < 16; i++) {
        const glowing = i % 4 === 0;
        x.strokeStyle = p === 0 ? css(glowing ? g.glow : g.trim, glowing ? 0.9 : 0.8) : p === 1 ? '#a0a0a0' : glowing ? css(0xffffff, 1, 0.55) : 'rgba(0,0,0,0)';
        line(x, [[i * 16 + 4, 0], [i * 16 + 4, S]], glowing ? 1.5 : 1);
      }
    }); break;
    case 'circuit': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      const rr = rng(seed + 4);
      // traces of a circuit: right-angled runs ending in round pads, all of them light
      x.strokeStyle = p === 0 ? css(g.glow) : p === 1 ? '#b0b0b0' : '#fff';
      x.fillStyle = x.strokeStyle;
      for (let i = 0; i < 26; i++) {
        let px = Math.round(rr() * 16) * 16, py = Math.round(rr() * 16) * 16;
        const pts: [number, number][] = [[px, py]];
        for (let k = 0; k < 3; k++) {
          if (rr() < 0.5) px += (rr() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(rr() * 4));
          else py += (rr() < 0.5 ? -1 : 1) * 16 * (1 + Math.floor(rr() * 4));
          pts.push([px, py]);
        }
        line(x, pts, 1.6);
        for (const [qx, qy] of [pts[0], pts[pts.length - 1]]) { x.beginPath(); x.arc(qx, qy, 3, 0, TAU); x.fill(); }
      }
    }); break;
    case 'steel': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      const rr = rng(seed + 5);
      // brushed steel, with rows of rivets
      for (let i = 0; i < 260; i++) {
        const y = rr() * S, k = 0.85 + rr() * 0.3;
        x.strokeStyle = p === 0 ? css(g.base, k, 0.5) : p === 1 ? `rgba(${k * 128 | 0},${k * 128 | 0},${k * 128 | 0},.5)` : 'rgba(0,0,0,0)';
        line(x, [[0, y], [S, y + (rr() - 0.5) * 2]], 1);
      }
      for (const y of [12, S - 12]) for (let i = 0; i < 8; i++) {
        x.fillStyle = p === 0 ? css(g.metal) : p === 1 ? '#f8f8f8' : '#000';
        x.beginPath(); x.arc(i * 32 + 16, y, 4, 0, TAU); x.fill();
      }
      x.strokeStyle = p === 0 ? css(g.trim) : p === 1 ? '#e0e0e0' : '#000';
      line(x, [[0, 3], [S, 3]], 6); line(x, [[0, S - 3], [S, S - 3]], 6);
    }); break;
    case 'scale': add((x, p) => {
      x.fillStyle = p === 0 ? css(g.glow, 0.42) : p === 1 ? '#101010' : '#fff'; x.fillRect(0, 0, S, S);
      // dragon scales: overlapping rounded plates, the embers glowing in the gaps between them
      for (let row = -1; row < 12; row++) for (let col = -1; col < 9; col++) {
        const cx = col * 32 + (row % 2 ? 16 : 0), cy = row * 22;
        x.beginPath(); x.arc(cx, cy, 17, 0, PI); x.closePath();
        if (p === 0) { const gr = x.createLinearGradient(cx, cy, cx, cy + 17); gr.addColorStop(0, css(g.base, 0.55)); gr.addColorStop(1, css(g.base, 1.15)); x.fillStyle = gr; }
        else x.fillStyle = p === 1 ? '#c8c8c8' : '#000';
        x.fill();
        x.strokeStyle = p === 0 ? css(g.metal, 0.6) : p === 1 ? '#f0f0f0' : '#000';
        x.lineWidth = 1.5; x.stroke();
      }
    }); break;
    case 'gilded': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      // white enamel with gold filigree scrolls
      x.strokeStyle = p === 0 ? css(g.trim) : p === 1 ? '#e8e8e8' : css(0xffffff, 1, 0.35);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const cx = i * 64 + 32, cy = j * 64 + 32;
        x.lineWidth = 2;
        for (const s of [-1, 1]) {
          x.beginPath(); x.arc(cx + s * 12, cy, 12, s > 0 ? PI : 0, s > 0 ? TAU : PI); x.stroke();
          x.beginPath(); x.arc(cx + s * 24, cy - 6, 6, 0, TAU * 0.75); x.stroke();
        }
        x.beginPath(); x.moveTo(cx, cy - 20); x.lineTo(cx, cy + 20); x.stroke();
      }
      x.strokeStyle = p === 0 ? css(g.metal) : p === 1 ? '#ffffff' : '#000';
      line(x, [[0, 2], [S, 2]], 4); line(x, [[2, 0], [2, S]], 4);
    }); break;
    case 'obsidian': add((x, p) => {
      x.fillStyle = base(p); x.fillRect(0, 0, S, S);
      const rr = rng(seed + 6);
      // glassy black split by a web of magma cracks
      for (let i = 0; i < 14; i++) {
        let px = rr() * S, py = rr() * S;
        const pts: [number, number][] = [[px, py]];
        for (let k = 0; k < 6; k++) { px += (rr() - 0.5) * 60; py += (rr() - 0.3) * 50; pts.push([px, py]); }
        x.strokeStyle = p === 0 ? css(g.glow, 1) : p === 1 ? '#000' : '#fff';
        line(x, pts, 1 + rr() * 2.5);
        x.strokeStyle = p === 0 ? css(g.metal, 1, 0.4) : p === 1 ? 'rgba(0,0,0,.4)' : css(0xffffff, 1, 0.35);
        line(x, pts, 5);
      }
    }); break;
  }
  const passes = ([0, 1, 2] as const).map(pass => canvas(x => { for (const f of layout) f(x, pass); }));
  return { map: texOf(passes[0], true), bump: texOf(passes[1], false), glow: texOf(passes[2], true) };
}

// ------------------------------------------------------------ the materials of one armour
interface Mats { plate: T.MeshStandardMaterial; trim: T.MeshStandardMaterial; metal: T.MeshStandardMaterial; neon: T.MeshStandardMaterial; strap: T.MeshStandardMaterial; dark: T.MeshStandardMaterial }
function materials(g: HeroGear, seed: number, jin: boolean): Mats {
  const tile = jin ? lamellarArt(g.chest) : null;
  const s = tile ? {map: tile, bump: tile, glow: null} : drawSurface(g, seed);
  const metallic = g.surface === 'steel' || g.surface === 'gilded' || g.surface === 'crystal' || g.surface === 'scale' || g.surface === 'obsidian' || g.surface === 'leaf';
  const plate = new T.MeshStandardMaterial({
    map: s.map, bumpMap: s.bump, bumpScale: 0.6, emissiveMap: s.glow, emissive: g.glow, emissiveIntensity: 0.35 * g.shine,
    roughness: g.surface === 'obsidian' || g.surface === 'crystal' ? 0.22 : metallic ? 0.38 : 0.82,
    metalness: g.surface === 'obsidian' ? 0.35 : metallic ? 0.62 : 0.05, side: T.DoubleSide,
    flatShading: g.surface === 'crystal'
  });
  plate.userData.glowBase = plate.emissiveIntensity;
  const trim = new T.MeshStandardMaterial({ color: g.trim, roughness: 0.55, metalness: 0.25, side: T.DoubleSide });
  const metal = new T.MeshStandardMaterial({ color: g.metal, roughness: 0.28, metalness: 0.9, side: T.DoubleSide });
  // the edges: a true line of neon on the luminous sets, polished metal with a faint glow on the rest
  const lit = g.shine >= 0.5;
  const neon = new T.MeshStandardMaterial({
    color: lit ? g.glow : g.metal, emissive: g.glow, emissiveIntensity: lit ? 0.45 + 0.75 * g.shine : 0.12,
    roughness: lit ? 0.4 : 0.3, metalness: lit ? 0 : 0.85
  });
  neon.userData.glowBase = neon.emissiveIntensity;
  const strap = new T.MeshStandardMaterial({ color: new T.Color(g.base).multiplyScalar(0.55).lerp(new T.Color(0x3a2416), 0.6), roughness: 0.85 });
  const dark = new T.MeshStandardMaterial({ color: new T.Color(g.base).multiplyScalar(0.35), roughness: 0.5, metalness: 0.4, side: T.DoubleSide });
  return { plate, trim, metal, neon, strap, dark };
}
/** a stronger temper makes the armour's light burn brighter */
export function setHeroArmorGlow(objs: T.Object3D[], level: number) {
  for (const o of objs) o.traverse(m => {
    const mat = (m as T.Mesh).material as T.MeshStandardMaterial | undefined;
    if (mat?.userData?.glowBase !== undefined) mat.emissiveIntensity = mat.userData.glowBase * (1 + 0.14 * level);
  });
}

// ------------------------------------------------------------ the pieces
interface Build { id: string; g: HeroGear; m: Mats; P: (n: string) => V3; pts?: Float32Array; hang: (bone: string, o: T.Object3D) => void; hero: Hero }
const sides = ['Left', 'Right'] as const;
const sgn = (side: string) => side === 'Left' ? 1 : -1;

function torsoFit(b: Build) {
  const { P } = b;
  return new Fit(b.pts, P('Spine'), P('Neck'), new V(0, 0, 1), { t0: -0.15, t1: 1.05, rMax: 0.215, fallback: 0.15, rings: 14, sectors: 36, minR: 0.06, clip: 1.22 });
}

// Cloned breastplates lose onBeforeCompile. Apply the same finish to the
// decorated copy as to the rest of the set, keeping the painted relief.
function finishPlate(mat: T.MeshStandardMaterial, surface: HeroGear['surface']) {
  if (surface === 'leather' || surface === 'bark') {
    mat.metalness = 0;
    mat.roughness = surface === 'leather' ? .75 : .86;
    weather(mat, surface === 'leather' ? 'leather' : 'wood', { grime: .28, mottle: .32 });
  } else if (surface === 'crystal' || surface === 'obsidian') {
    mat.metalness = surface === 'crystal' ? .08 : .16;
    mat.roughness = surface === 'crystal' ? .19 : .28;
  } else {
    burnish(mat);
  }
}

function chasedPlate(b: Build) {
  const { g } = b, mat=b.m.plate.clone();
  const colors=palette(g.base,g.trim,g.metal,g.glow);
  mat.map=mat.bumpMap=heraldry(b.hero==='lumen'?'lumen':'igris','chest',colors);
  mat.bumpScale=1.4;
  mat.emissiveMap=null;
  mat.emissiveIntensity=mat.userData.glowBase=0;
  finishPlate(mat, g.surface);
  return mat;
}

/** a breastplate (and its back plate) by kind */
function chest(b: Build) {
  const { g, m } = b, kind = g.chest!, jin = b.hero === 'jinwoo';
  const f = torsoFit(b);
  const front = new T.Group(), back = new T.Group(), belly = new T.Group();
  const neckline = (depth: number) => (u: number) => -depth * Math.pow(Math.cos((u - 0.5) * PI), 4);
  const heavy = kind === 'plate' || kind === 'dragon' || kind === 'sun' || kind === 'infernal';
  const open = kind === 'tactical' || kind === 'guild';
  // plates keep to the chest and the back: the arms swing past the flanks
  const half = heavy ? 1.28 : kind === 'bark' || kind === 'monarch' ? 1.18 : open ? 0.98 : kind === 'harness' ? 0 : 1.08;
  const off = heavy ? 0.022 : 0.015;
  // the keel down the middle of a knight's breastplate
  const keel = heavy ? (u: number, v: number) => 0.016 * Math.max(0, 1 - Math.abs(u - 0.5) * 5) * Math.sin(v * PI * 0.9 + 0.2) : undefined;
  if (half > 0) {
    const o: ShellOpts = { t0: 0.3, t1: heavy ? 0.9 : 0.86, a0: -half, a1: half, off, nu: 32, nv: 14, e1: neckline(heavy ? 0.06 : 0.1), swell: keel };
    let cuirass = m.plate;
    if (jin) {
      // Raised central ridge and a skirt pointed over the sternum.
      o.e0 = u => .075 * (1 - Math.abs(2*u-1)) - .04;
      o.swell = (u,v) => .017 * Math.exp(-Math.abs(u-.5)*14) + .009*Math.sin(v*PI)*Math.sin(u*PI);
      cuirass = m.plate.clone();
      cuirass.map = cuirass.bumpMap = breastArt(kind);
      cuirass.bumpScale = 1.6;
      finishPlate(cuirass, g.surface);
    } else {
      cuirass=chasedPlate(b);
      o.e0 = u => .12*(1-Math.abs(u*2-1))-.04;
      o.swell = (u,v) => (keel?.(u,v) ?? 0) + .009*Math.sin(v*PI)*Math.sin(PI*u)
        +.005*Math.cos(PI*6*(u-.5))*Math.sin(PI*v);
    }
    const { mesh, at } = shell(f, { ...o, singlePanel: true }, cuirass);
    if(!jin){
      // Raised ribs trace the sides of the cuirass rather than cutting through its crest.
      for (const s of [-1,1]) {
        const points = Array.from({length:13},(_,i)=>{
          const t=i/12;
          return at(.5+s*(.08+.36*t),.036+(heavy?.36:.58)*t*t,.005);
        });
        front.add(tube(points,.0032,m.metal));
      }
    }
    if (jin) {
      // A deep socket around the inset stone, independent of the embossed plate.
      const socket = seat(new T.Group(), at, .5, .60, .008);
      for (const [mat,r,z] of [[m.metal,.032,0],[m.dark,.026,.006],[m.neon,.018,.013]] as const) {
        const inset = new T.Mesh(new T.OctahedronGeometry(r),mat);
        inset.scale.set(.77,1.43,.45); inset.position.z=z; socket.add(inset);
      }
      front.add(socket);
    }
    front.add(mesh);
    front.add(tube(rim(at, 'v', 1, 0.004), heavy ? 0.007 : 0.005, m.metal));
    front.add(tube(rim(at, 'v', 0, 0.004), heavy ? 0.008 : 0.005, heavy || jin ? m.metal : m.neon));
    for (const u of [0, 1]) front.add(tube(rim(at, 'u', u, 0.003, 12), 0.005, open && !jin ? m.neon : m.metal));
    const bk = shell(f, { ...o, a0: PI - half, a1: PI + half, e1: neckline(0.03), swell: undefined }, m.plate);
    back.add(bk.mesh);
    back.add(tube(rim(bk.at, 'v', 1, 0.004), 0.005, m.neon));
    back.add(tube(rim(bk.at, 'v', 0, 0.004), 0.005, m.metal));
    if (open) {
      // a vest open at the sides: buckled straps join front and back
      for (const s of [-1, 1]) for (const t of [0.42, 0.6]) {
        const p0 = f.point(t, s * half, off), p1 = f.point(t, s * (PI - half), off), mid = f.point(t, s * PI / 2, off + 0.008);
        front.add(tube([p0, mid, p1], 0.007, m.strap));
      }
    }
    if (open && !jin) {
      // pouches on the vest's front, and light running down its seams
      for (const u of [0.3, 0.7]) {
        const pouch = new T.Mesh(new T.BoxGeometry(0.06, 0.05, 0.022), m.dark);
        front.add(seat(pouch, at, u, 0.18, 0.012));
        const flap = new T.Mesh(new T.BoxGeometry(0.062, 0.006, 0.024), m.neon);
        flap.position.y = 0.022; pouch.add(flap);
      }
      for (const u of [0.38, 0.62]) front.add(tube(rim(at, 'u', u, 0.003, 12, 0.05, 0.95), 0.0028, m.neon));
    }
    if (kind === 'guild') {
      // double row of buttons and the guild's rank badge (a gold hexagon with a light at its heart)
      for (const u of [0.42, 0.58]) for (const v of [0.25, 0.45, 0.65]) front.add(seat(new T.Mesh(new T.SphereGeometry(0.009, 10, 8), m.metal), at, u, v, 0.004));
      const badge = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.008, 6), m.metal);
      badge.rotation.x = PI / 2;
      const holder = seat(new T.Group(), at, 0.3, 0.72, 0.006); holder.add(badge);
      const core = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.01, 6), m.neon); core.rotation.x = PI / 2; core.position.z = 0.002;
      holder.add(core);
      front.add(holder);
    }
    if (kind === 'tactical') {
      // an X harness across the back
      for (const s of [-1, 1]) back.add(tube([bk.at(s > 0 ? 0.15 : 0.85, 0.95, 0.01), bk.at(0.5, 0.5, 0.012), bk.at(s > 0 ? 0.85 : 0.15, 0.05, 0.01)], 0.009, m.strap));
      back.add(seat(new T.Mesh(new T.TorusGeometry(0.018, 0.004, 6, 16), m.neon), bk.at, 0.5, 0.5, 0.016));
    }
    if (kind === 'leaf' || kind === 'crystal') {
      // a leaf of light on the heart, framed in metal
      const leaf = new T.Shape();
      leaf.moveTo(0, 0.06); leaf.quadraticCurveTo(0.04, 0.01, 0, -0.06); leaf.quadraticCurveTo(-0.04, 0.01, 0, 0.06);
      const em = new T.Mesh(new T.ExtrudeGeometry(leaf, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }), kind === 'crystal' ? m.neon : m.metal);
      front.add(seat(em, at, 0.5, 0.55, 0.008));
      if (kind === 'crystal') {
        const gem = new T.Mesh(new T.OctahedronGeometry(0.026), m.neon);
        gem.scale.set(0.7, 1.2, 0.5);
        front.add(seat(gem, at, 0.5, 0.82, 0.01));
        for (const s of [-1, 1]) front.add(tube(rim(at, 'u', 0.5 + s * 0.18, 0.006, 10, 0.1, 0.9), 0.003, m.metal));
      }
    }
    if (kind === 'bark') {
      // carved ribs running down the plate, and a knot of living wood on the heart
      for (const u of [0.22, 0.4, 0.6, 0.78]) front.add(tube(rim(at, 'u', u, 0.005, 10, 0.08, 0.92), 0.005, m.trim));
      for (const u of [0.3, 0.7]) back.add(tube(rim(bk.at, 'u', u, 0.005, 10, 0.08, 0.92), 0.005, m.trim));
      const knot = new T.Mesh(new T.TorusGeometry(0.03, 0.009, 8, 18), m.metal);
      front.add(seat(knot, at, 0.5, 0.62, 0.012));
      const sap = new T.Mesh(new T.SphereGeometry(0.02, 12, 8), m.neon); sap.scale.z = 0.5;
      front.add(seat(sap, at, 0.5, 0.62, 0.012));
    }
    if (kind === 'monarch' && !jin) {
      // chevrons of light down the front and a diamond at the heart
      for (const v of [0.25, 0.45, 0.65]) front.add(tube([at(0.3, v + 0.06, 0.005), at(0.5, v, 0.007), at(0.7, v + 0.06, 0.005)], 0.0035, m.neon));
      const gem = new T.Mesh(new T.OctahedronGeometry(0.03), m.neon);
      gem.scale.set(0.8, 1.3, 0.5);
      front.add(seat(gem, at, 0.5, 0.84, 0.012));
      for (const s of [-1, 1]) back.add(tube([bk.at(0.5, 0.95, 0.006), bk.at(0.5 + s * 0.3, 0.45, 0.006), bk.at(0.5 + s * 0.2, 0.05, 0.006)], 0.003, m.neon));
    }
    if (kind === 'sun') {
      // the sun: a gilded disc with a burning core and rays
      const sun = seat(new T.Group(), at, 0.5, 0.62, 0.02);
      const disc = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.01, 28), m.metal); disc.rotation.x = PI / 2; sun.add(disc);
      const core = new T.Mesh(new T.SphereGeometry(0.026, 16, 10), m.neon); core.scale.z = 0.5; sun.add(core);
      for (let k = 0; k < 12; k++) {
        const ray = new T.Mesh(new T.ConeGeometry(0.009, k % 2 ? 0.04 : 0.065, 4), m.metal);
        const a = k / 12 * TAU, rr = 0.05 + (k % 2 ? 0.02 : 0.032);
        ray.position.set(Math.sin(a) * rr, Math.cos(a) * rr, 0); ray.rotation.z = -a;
        sun.add(ray);
      }
      front.add(sun);
    }
    if (kind === 'dragon' || kind === 'infernal') {
      // a ridge of horns down the spine and a burning core on the chest
      for (let k = 0; k < 4; k++) {
        const horn = new T.Mesh(new T.ConeGeometry(0.016 - k * 0.002, 0.07 - k * 0.01, 5), m.metal);
        seat(horn, bk.at, 0.5, 0.85 - k * 0.22, 0.015);
        horn.rotateX(PI / 2 - 0.5);
        back.add(horn);
      }
    }
    if (!jin && (kind === 'dragon' || kind === 'infernal')) {
      const core = new T.Mesh(new T.OctahedronGeometry(0.028), m.neon);
      core.scale.set(1, 1.3, 0.45);
      front.add(seat(core, at, 0.5, 0.66, 0.02));
      const ring = new T.Mesh(new T.TorusGeometry(0.036, 0.007, 6, 18), m.metal);
      front.add(seat(ring, at, 0.5, 0.66, 0.02));
    }
  }
  if (kind === 'harness') {
    // crossed leather straps, front and back, with a bronze ring where they meet and a round guard on the heart
    const tr = 0.012;
    for (const s of [-1, 1]) {
      const path = [f.point(0.98, s * 0.55, 0.01), f.point(0.7, s * 0.3, 0.012), f.point(0.48, 0, 0.014), f.point(0.24, -s * 0.5, 0.012), f.point(0.12, -s * 1.2, 0.012)];
      front.add(tube(path, tr, m.strap));
      front.add(tube(path.map(p => p.clone()), tr * 0.35, m.neon));
      const bpath = [f.point(0.98, s * (PI - 0.55), 0.01), f.point(0.48, PI, 0.014), f.point(0.12, -s * (PI - 1.2), 0.012)];
      back.add(tube(bpath, tr, m.strap));
    }
    const ring = new T.Mesh(new T.TorusGeometry(0.022, 0.006, 8, 20), m.metal);
    ring.position.copy(f.point(0.48, 0, 0.02)); front.add(ring);
    const guard = shell(f, { t0: 0.6, t1: 0.86, a0: 0.12, a1: 0.85, off: 0.018, nu: 12, nv: 8, swell: (u, v) => 0.01 * Math.sin(u * PI) * Math.sin(v * PI) }, m.plate);
    front.add(guard.mesh, tube(rim(guard.at, 'v', 1, 0.003, 12), 0.004, m.metal), tube(rim(guard.at, 'v', 0, 0.003, 12), 0.004, m.metal));
  }
  // over the shoulders: straps (or the plate's own yoke) that tie the front to the back
  if (kind !== 'harness') for (const s of [-1, 1]) {
    const neck = b.P('Neck');
    const path = [f.point(heavy ? 0.9 : 0.86, s * 0.55, off), new V(neck.x + s * 0.11, neck.y + 0.012, neck.z + 0.01), f.point(0.86, s * (PI - 0.55), off)];
    front.add(tube(path, heavy ? 0.016 : 0.009, heavy ? m.plate : m.strap));
    if (g.shine >= 0.5) front.add(tube(path.map(p => p.clone().add(new V(s * 0.012, 0.008, 0))), 0.0026, m.neon));
  }
  // the knight's fauld: lames over the belly, on the lower spine
  if (heavy) for (let k = 0; k < 2; k++) {
    const t0 = 0.1 - k * 0.16;
    const l = shell(f, { t0, t1: t0 + 0.22, a0: -1.55, a1: 1.55, off: 0.026 + 0.006 * (1 - k), nu: 24, nv: 4 }, m.plate);
    belly.add(l.mesh, tube(rim(l.at, 'v', 0, 0.003), 0.005, !jin && (kind === 'infernal' || kind === 'dragon') ? m.neon : m.metal));
  }
  b.hang('Spine2', front); b.hang('Spine2', back);
  if (belly.children.length) b.hang('Spine', belly);
}

/** a pauldron of layered lames over one shoulder (domed over the joint) */
function pauldron(b: Build, side: 'Left' | 'Right', kind: 'leaf' | NonNullable<HeroGear['pauldrons']>) {
  const { P, m } = b, s = sgn(side);
  const A = P(side + 'Arm'), F = P(side + 'ForeArm');
  const f = new Fit(b.pts, A, F, new V(s, 0.28, 0), { t0: 0, t1: 0.6, rMax: 0.12, fallback: 0.055, rings: 8, sectors: 24, minR: 0.035, clip: 1.18 });
  const g = new T.Group();
  const big = kind === 'tower' ? 1.4 : kind === 'horned' || kind === 'wing' ? 1.2 : kind === 'tactical' ? 0.85 : 1;
  const lames = kind === 'tactical' ? 2 : kind === 'leaf' ? 3 : 3;
  const dome = (t: number) => t < 0 ? Math.sqrt(Math.max(0.05, 1 - (t / -0.42) ** 2)) : 1;
  const pointed = kind === 'leaf' || kind === 'shadow' || b.hero === 'igris';
  for (let k = 0; k < lames; k++) {
    const t0 = -0.32 + k * 0.17 * big, t1 = t0 + 0.26 * big;
    const span = (1.75 - k * 0.08) * (kind === 'tower' ? 1.12 : 1);
    const o: ShellOpts = {
      t0, t1, a0: -span, a1: span, off: 0.016 + 0.012 * big + 0.007 * (lames - k), nu: 20, nv: 6, scale: dome,
      e1: pointed ? (u: number) => 0.09 * Math.pow(Math.cos((u - 0.5) * PI), 3) : undefined
    };
    if(b.hero!=='jinwoo'){
      o.swell=(u,v)=>.011*Math.sin(PI*v)*Math.pow(Math.sin(PI*u),3);
      if(k===0) o.e0=u=>.10*Math.sin(PI*u);
    }
    const l = shell(f, o, k === 0 && (kind === 'knight' || kind === 'horned') ? m.trim : m.plate);
    g.add(l.mesh);
    if(b.hero!=='jinwoo' && k===0) {
      g.add(tube(rim(l.at,'v',.12,.003,20),.0028,m.metal));
    }
    g.add(tube(rim(l.at, 'v', 1, 0.003, 20), kind === 'tower' ? 0.007 : 0.005, b.g.shine >= 0.5 && (b.hero !== 'jinwoo' || k === lames-1) ? m.neon : m.metal));
    if (k === 0 && kind !== 'tactical') {
      // the top lame's central boss
      const boss = new T.Mesh(new T.SphereGeometry(0.015, 10, 8), m.metal); boss.scale.z = 0.5;
      g.add(seat(boss, l.at, 0.5, 0.55, 0.004));
    }
  }
  if (kind === 'tower') {
    // the haute-piece: a flange standing up beside the neck to turn a cut aimed at it
    const fl = new T.Mesh(new T.BoxGeometry(0.012, 0.075, 0.15), m.metal);
    fl.position.copy(f.point(-0.02, 0, 0.03)).addScaledVector(f.Z, 0.02);
    fl.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(f.Y, f.Z, new V().crossVectors(f.Y, f.Z)));
    fl.rotateX(-s * 0.15);
    g.add(fl);
  }
  if (kind === 'horned') {
    // a curved horn rising back from the shoulder
    const p0 = f.point(-0.12, 0.2, 0.03);
    const pts: [number, number, number][] = [
      [p0.x, p0.y, p0.z], [p0.x + s * 0.03, p0.y + 0.07, p0.z - 0.03], [p0.x + s * 0.07, p0.y + 0.12, p0.z - 0.09], [p0.x + s * 0.12, p0.y + 0.13, p0.z - 0.15]
    ];
    g.add(new T.Mesh(taperTube(pts, 0.022, 0.002, 7, 14), m.dark));
    g.add(new T.Mesh(taperTube(pts.map(([x, y, z]) => [x, y - 0.004, z + 0.004] as [number, number, number]), 0.008, 0.001, 5, 14), m.neon));
  }
  if (kind === 'wing') {
    // gilded feathers fanned up and back
    for (let k = 0; k < 5; k++) {
      const feather = new T.Mesh(new T.SphereGeometry(1, 10, 6), k % 2 ? m.metal : m.plate);
      feather.scale.set(0.012, 0.09 - k * 0.008, 0.028);
      const base = f.point(-0.15, -0.6 - k * 0.12, 0.04);
      feather.position.copy(base).add(new V(s * 0.01 * k, 0.06, -0.02 - k * 0.012));
      feather.rotation.set(-0.5 - k * 0.12, 0, -s * (0.25 + k * 0.12));
      g.add(feather);
    }
  }
  if (kind === 'shadow') {
    // Swept, ridged pinions. Build in the upper arm's frame so the roots
    // stay buried under the top lame through the full range of motion.
    for (let k=0; k<3; k++) {
      const vertices: number[] = [], uv: number[] = [], triangles: number[] = [], ridge: V3[] = [];
      const start = f.point(-.13 + .095*k, .44*s, .034);
      for (let j=0; j<=12; j++) {
        const t = j/12, width = (.028+.013*Math.sin(t*PI))*(1-t*t);
        const axis = start.clone().addScaledVector(f.Z, t*(.117+.01*k))
          .addScaledVector(f.Y, -(.04*t + (.135-.039*k)*t*t))
          .addScaledVector(f.X, -s*.092*t*t);
        for (let i=-1; i<=1; i++) {
          const p = axis.clone().addScaledVector(f.Y,i*width).addScaledVector(f.Z,i*width*.53)
            .addScaledVector(f.X,i===0 ? s*width*.52 : 0);
          vertices.push(p.x,p.y,p.z); uv.push(t,(i+1)*.25);
          if (!i) ridge.push(p);
          if (j<12 && i<1) {
            const a = j*3+i+1;
            triangles.push(a,a+1,a+3,a+3,a+1,a+4);
          }
        }
      }
      const wing = new T.BufferGeometry();
      wing.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      wing.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      wing.setIndex(triangles); wing.computeVertexNormals();
      g.add(new T.Mesh(wing,m.plate),tube(ridge,.0025,m.metal));
    }
  }
  b.hang(side + 'Arm', g);
}

/** the forearm: Lumen's laced archer bracer, a knight's gauntlet or a neon-edged glove */
function forearm(b: Build, side: 'Left' | 'Right', kind: NonNullable<HeroGear['arms']>) {
  const { P, m } = b, s = sgn(side);
  const F = P(side + 'ForeArm'), H = P(side + 'Hand');
  const f = new Fit(b.pts, F, H, new V(0, 1, 0), { t0: 0, t1: 1, rMax: 0.09, fallback: 0.042, rings: 10, sectors: 24, minR: 0.028, clip: 1.25 });
  const g = new T.Group();
  if (kind === 'bracer') {
    // a plate over the back of the forearm, laced shut underneath
    const o: ShellOpts = { t0: 0.18, t1: 0.92, a0: -2.2, a1: 2.2, off: 0.01, nu: 20, nv: 8, e0: u => 0.1 * Math.pow(Math.cos((u - 0.5) * PI), 2) };
    const l = shell(f, o, m.plate);
    g.add(l.mesh);
    for (const v of [0, 1]) g.add(tube(rim(l.at, 'v', v, 0.002, 18), 0.0045, m.metal));
    for (let k = 0; k < 5; k++) {
      const v = 0.1 + k * 0.2;
      g.add(tube([l.at(0, v, 0.002), f.point(0.18 + 0.74 * (v + 0.1), PI, 0.012), l.at(1, v + 0.1 > 1 ? 1 : v + 0.1, 0.002)], 0.0025, m.trim));
    }
    // a leaf-shaped elbow cop
    const cop = new T.Mesh(new T.SphereGeometry(0.04, 12, 8, 0, TAU, 0, PI * 0.45), m.plate);
    cop.scale.set(0.8, 1, 0.45);
    seat(cop, l.at, 0.5, 0.02, 0.008);
    cop.rotateX(-PI / 2);
    g.add(cop);
    if (b.g.shine >= 0.5) g.add(tube(rim(l.at, 'u', 0.5, 0.004, 12, 0.05, 0.95), 0.0025, m.neon));
  } else if (kind === 'gauntlet') {
    const l = shell(f, { t0: 0.08, t1: 0.95, a0: -PI, a1: PI, off: 0.012, nu: 24, nv: 8, scale: t => 1 + Math.max(0, 0.3 - t) * 1.2 }, m.plate);
    g.add(l.mesh);
    g.add(tube(rim(l.at, 'v', 0, 0.002, 24), 0.006, m.metal, true));
    g.add(tube(rim(l.at, 'v', 1, 0.002, 24), 0.005, b.g.shine >= 0.5 ? m.neon : m.metal, true));
    g.add(tube(rim(l.at, 'v', 0.5, 0.003, 24), 0.004, m.trim, true));
  } else {
    // a fingerless tactical glove with light at the knuckles and a line down the forearm
    const l = shell(f, { t0: 0.55, t1: 1.02, a0: -PI, a1: PI, off: 0.006, nu: 24, nv: 6 }, m.dark);
    g.add(l.mesh);
    g.add(tube(rim(l.at, 'v', 0, 0.002, 24), 0.0035, m.neon, true));
    g.add(tube(rim(l.at, 'v', 1, 0.002, 24), 0.0035, m.neon, true));
    g.add(tube(rim(l.at, 'u', 0.5, 0.003, 10), 0.003, m.neon));
    const plate = new T.Mesh(new T.BoxGeometry(0.035, 0.05, 0.008), m.plate);
    g.add(seat(plate, l.at, 0.5, 0.45, 0.006));
  }
  void s;
  b.hang(side + 'ForeArm', g);
}

/** boots: the shin piece on the leg, the foot piece on the foot */
function boots(b: Build, kind: NonNullable<HeroGear['boots']>) {
  const { P, m } = b;
  for (const side of sides) {
    const s = sgn(side);
    const K = P(side + 'Leg'), A = P(side + 'Foot'), Toe = P(side + 'ToeBase');
    const shin = new Fit(b.pts, K, A, new V(0, 0, 1), { t0: -0.05, t1: 1.08, rMax: 0.11, fallback: 0.05, rings: 12, sectors: 24, minR: 0.03 });
    const foot = new Fit(b.pts, A, Toe, new V(0, 1, 0), { t0: -0.4, t1: 1.25, rMax: 0.1, fallback: 0.045, rings: 10, sectors: 24, minR: 0.02 });
    const leg = new T.Group(), feet = new T.Group();
    const tall = kind === 'ranger' || kind === 'leaf' || kind === 'crystal' || kind === 'sabaton';
    const top = kind === 'sabaton' ? 0.02 : tall ? 0.12 : 0.45;
    // the shaft flares at its top into a turned-down cuff (higher at the front on the elven boots)
    const flare = (t: number) => 1 + Math.max(0, top + 0.1 - t) * (kind === 'sabaton' ? 0.6 : 1.6);
    const l = shell(shin, { t0: top, t1: 1.02, a0: -PI, a1: PI, off: kind === 'sabaton' ? 0.016 : 0.012, nu: 26, nv: 12, scale: flare, e0: kind === 'leaf' || kind === 'crystal' ? u => 0.07 * Math.pow(Math.cos((u - 0.5) * TAU * 0.5), 6) : undefined }, kind === 'neon' ? m.dark : m.plate);
    leg.add(l.mesh);
    // the cuff, and the ankle
    leg.add(tube(rim(l.at, 'v', 0, 0.004, 26), kind === 'ranger' ? 0.01 : 0.006, kind === 'neon' || b.g.shine >= 0.5 ? m.neon : m.trim, true));
    leg.add(tube(rim(l.at, 'v', 1, 0.003, 26), 0.005, kind === 'neon' ? m.neon : m.metal, true));
    if (kind === 'ranger' || kind === 'leaf' || kind === 'crystal') {
      // laces crossing up the front of the shaft
      for (let k = 0; k < 6; k++) {
        const v0 = 0.2 + k * 0.12, v1 = v0 + 0.12;
        leg.add(tube([l.at(0.45, v0, 0.004), l.at(0.55, v1, 0.004)], 0.0022, m.trim));
        leg.add(tube([l.at(0.55, v0, 0.004), l.at(0.45, v1, 0.004)], 0.0022, m.trim));
      }
    }
    if (kind === 'ranger') {
      for (const v of [0.4, 0.7]) leg.add(tube(rim(l.at, 'v', v, 0.004, 26), 0.0055, m.strap, true));
      for (const v of [0.4, 0.7]) leg.add(seat(new T.Mesh(new T.BoxGeometry(0.022, 0.018, 0.006), m.metal), l.at, 0.5 + s * 0.22, v, 0.008));
    }
    if (kind === 'neon') leg.add(tube(rim(l.at, 'u', 0.5, 0.003, 12), 0.003, m.neon));
    if (kind === 'leaf' || kind === 'crystal' || kind === 'sabaton') {
      // a greave over the shin
      const gr = shell(shin, { t0: top + 0.02, t1: 0.95, a0: -1.15, a1: 1.15, off: 0.024, nu: 14, nv: 10, swell: (u) => 0.01 * Math.max(0, 1 - Math.abs(u - 0.5) * 4) }, kind === 'sabaton' ? m.plate : m.trim);
      leg.add(gr.mesh, tube(rim(gr.at, 'u', 0, 0.003, 10), 0.004, m.metal), tube(rim(gr.at, 'u', 1, 0.003, 10), 0.004, m.metal));
      if (b.g.shine >= 0.5) leg.add(tube(rim(gr.at, 'u', 0.5, 0.005, 12, 0.05, 0.95), 0.003, m.neon));
    }
    if (kind === 'sabaton') {
      // the knee cop
      const cop = new T.Mesh(new T.SphereGeometry(0.055, 14, 10, 0, TAU, 0, PI * 0.5), m.plate);
      cop.scale.set(1, 1, 0.55);
      seat(cop, l.at, 0.5, 0, 0.012); cop.rotateX(PI / 2);
      leg.add(cop);
      const ring = new T.Mesh(new T.TorusGeometry(0.04, 0.005, 6, 18), m.metal);
      leg.add(seat(ring, l.at, 0.5, 0.01, 0.03));
    }
    if (kind === 'leaf' || kind === 'crystal') {
      // leaf wings flaring from the cuff, outside and inside of the leg
      for (const u of [0.25, 0.75]) for (const k of [0, 1]) {
        const leaf = new T.Shape();
        leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.05, 0.07, 0.012, 0.17 - k * 0.05); leaf.quadraticCurveTo(-0.028, 0.07, 0, 0);
        const w = new T.Mesh(new T.ExtrudeGeometry(leaf, { depth: 0.004, bevelEnabled: false }), kind === 'crystal' || k ? m.neon : m.metal);
        seat(w, l.at, u, 0.06 + k * 0.05, 0.01);
        w.rotateX(-0.5 - k * 0.2);
        w.rotateZ((u < 0.5 ? 1 : -1) * (0.3 + k * 0.25));
        leg.add(w);
      }
      // a leaf-shaped plate over the knee
      const kneeLeaf = new T.Shape();
      kneeLeaf.moveTo(0, 0.07); kneeLeaf.quadraticCurveTo(0.05, 0.0, 0, -0.07); kneeLeaf.quadraticCurveTo(-0.05, 0.0, 0, 0.07);
      const kl = new T.Mesh(new T.ExtrudeGeometry(kneeLeaf, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 1 }), m.plate);
      kl.position.copy(shin.point(0, 0, 0.025)).addScaledVector(shin.Y, -0.01 * shin.len);
      kl.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(shin.X.clone().negate(), shin.Y.clone().negate(), shin.Z));
      leg.add(kl);
    }
    // over the foot: the vamp (with lames on a sabaton), a toe cap and the sole's edge
    const ft = shell(foot, { t0: -0.15, t1: 1.12, a0: -1.75, a1: 1.75, off: 0.01, nu: 18, nv: 10 }, kind === 'neon' ? m.dark : m.plate);
    feet.add(ft.mesh);
    for (const u of [0, 1]) feet.add(tube(rim(ft.at, 'u', u, 0.002, 12), 0.004, kind === 'neon' ? m.neon : m.trim));
    if (kind === 'sabaton') for (const v of [0.35, 0.55, 0.75]) feet.add(tube(rim(ft.at, 'v', v, 0.006, 18), 0.004, m.metal));
    if (kind === 'neon' || b.g.shine >= 1) feet.add(tube(rim(ft.at, 'v', 0.98, 0.003, 18), 0.003, m.neon));
    b.hang(side + 'Leg', leg);
    b.hang(side + 'Foot', feet);
  }
}

/** a collar standing round the neck, edged in light */
function collar(b: Build) {
  const f = torsoFit(b), { m } = b;
  const g = new T.Group();
  // round the back and the sides of the neck, open at the front (angle 0)
  const c = shell(f, { t0: 0.9, t1: 1.12, a0: PI * 0.16, a1: PI * 1.84, off: 0.014, nu: 30, nv: 4, scale: t => 1 + Math.max(0, t - 0.95) * 0.9 }, m.plate);
  g.add(c.mesh, tube(rim(c.at, 'v', 1, 0.002, 30), 0.004, m.neon));
  for (const u of [0, 1]) g.add(tube(rim(c.at, 'u', u, 0.002, 6), 0.0035, m.neon));
  b.hang('Spine2', g);
}

/** a belt round the waist with a lit buckle */
function belt(b: Build) {
  const { P, m } = b;
  const f = new Fit(b.pts, P('Hips'), P('Spine'), new V(0, 0, 1), { t0: 0, t1: 1, rMax: 0.22, fallback: 0.15, rings: 6, sectors: 36, minR: 0.08 });
  const g = new T.Group();
  const l = shell(f, { t0: 0.25, t1: 0.62, a0: -PI, a1: PI, off: 0.014, nu: 36, nv: 3 }, m.strap);
  if (b.hero === 'jinwoo') {
    g.add(l.mesh);
    for (const v of [.12,.88]) g.add(tube(rim(l.at, 'v', v, .002, 36), .0018, m.metal, true));
    const clasp = seat(new T.Group(),l.at,.5,.5,.008);
    for (const [mat,r,z] of [[m.metal,.046,0],[m.dark,.036,.004],[m.neon,.018,.011]] as const) {
      const setting = new T.Mesh(new T.CylinderGeometry(r,r,.009,6),mat);
      setting.rotation.x = PI/2;
      setting.scale.z=.76;
      setting.position.z=z;
      clasp.add(setting);
    }
    g.add(clasp);
    b.hang('Hips',g);
    return;
  }
  g.add(l.mesh, tube(rim(l.at, 'v', 0.5, 0.004, 36), 0.0026, m.neon, true));
  const buckle = new T.Mesh(new T.BoxGeometry(0.06, 0.04, 0.012), m.metal);
  g.add(seat(buckle, l.at, 0.5, 0.5, 0.008));
  const lit = new T.Mesh(new T.BoxGeometry(0.036, 0.016, 0.004), m.neon);
  g.add(seat(lit, l.at, 0.5, 0.5, 0.016));
  // a small pouch at the hip
  g.add(seat(new T.Mesh(new T.BoxGeometry(0.05, 0.06, 0.03), m.dark), l.at, 0.2, 0.1, 0.02));
  b.hang('Hips', g);
}

/** a shield slung across the back */
function shield(b: Build, kind: NonNullable<HeroGear['shield']>) {
  const { m } = b;
  const f = torsoFit(b);
  const holder = new T.Group();
  const knight = b.hero === 'igris';
  // well clear of the back (and of Igris's cape, which hangs between)
  const p = f.point(0.5, PI, knight ? .19 : .162);
  holder.position.copy(p);
  holder.rotation.set(0, PI, knight ? 0 : 0.35);
  const g = new T.Group();
  holder.add(g);
  const outline: V3[] = [];
  const relief = chasedPlate(b);
  if (kind === 'round' || kind === 'sun') {
    const R = kind === 'sun' ? 0.24 : 0.21;
    const face = new T.Mesh(new T.CylinderGeometry(R, R, 0.018, 36), relief);
    face.rotation.x = PI / 2; g.add(face);
    for (let k = 0; k <= 48; k++) { const a = k / 48 * TAU; outline.push(new V(Math.sin(a) * R, Math.cos(a) * R, 0.004)); }
    const boss = new T.Mesh(new T.SphereGeometry(0.05, 16, 10, 0, TAU, 0, PI / 2), kind === 'sun' ? m.neon : m.metal);
    boss.rotation.x = PI / 2; boss.position.z = 0.009; g.add(boss);
    if (kind === 'sun') for (let k = 0; k < 16; k++) {
      const ray = new T.Mesh(new T.ConeGeometry(0.012, k % 2 ? 0.06 : 0.1, 4), m.metal);
      const a = k / 16 * TAU, rr = 0.07 + (k % 2 ? 0.03 : 0.05);
      ray.position.set(Math.sin(a) * rr, Math.cos(a) * rr, 0.012); ray.rotation.z = -a; g.add(ray);
    } else for (let k = 0; k < 8; k++) {
      // planks of the oak shield and a ring of rivets
      const a = k / 8 * TAU;
      const rivet = new T.Mesh(new T.SphereGeometry(0.008, 8, 6), m.metal);
      rivet.position.set(Math.sin(a) * R * 0.82, Math.cos(a) * R * 0.82, 0.01); g.add(rivet);
      const leaf = new T.Mesh(new T.SphereGeometry(1, 8, 6), m.neon);
      leaf.scale.set(0.012, 0.03, 0.004); leaf.position.set(Math.sin(a) * R * 0.55, Math.cos(a) * R * 0.55, 0.011); leaf.rotation.z = -a;
      g.add(leaf);
    }
  } else {
    const s = new T.Shape();
    if (kind === 'leaf' || kind === 'crystal') {
      s.moveTo(0, 0.33); s.quadraticCurveTo(0.21, 0.12, 0.13, -0.12); s.quadraticCurveTo(0.06, -0.26, 0, -0.33);
      s.quadraticCurveTo(-0.06, -0.26, -0.13, -0.12); s.quadraticCurveTo(-0.21, 0.12, 0, 0.33);
    } else {
      // a pavise: tall, its top arched, its foot pointed
      s.moveTo(-0.19, 0.27); s.quadraticCurveTo(0, 0.34, 0.19, 0.27); s.lineTo(0.19, -0.12); s.quadraticCurveTo(0.17, -0.28, 0, -0.36);
      s.quadraticCurveTo(-0.17, -0.28, -0.19, -0.12); s.lineTo(-0.19, 0.27);
    }
    const geo = new T.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 18 });
    // planar UVs so the surface's tile lies flat across the face
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / .41 + .5, pos.getY(i) / .71 + .52);
    g.add(new T.Mesh(geo, relief));
    for (const q of s.getSpacedPoints(60)) outline.push(new V(q.x, q.y, 0.026));
    if (kind === 'tower') {
      // a cross of the trim colour, and a lit gem where it meets
      const v = new T.Mesh(new T.BoxGeometry(0.04, 0.5, 0.01), m.trim); v.position.set(0, -0.02, 0.026); g.add(v);
      const h = new T.Mesh(new T.BoxGeometry(0.3, 0.04, 0.01), m.trim); h.position.set(0, 0.1, 0.026); g.add(h);
      const gem = new T.Mesh(new T.OctahedronGeometry(0.03), m.neon); gem.scale.z = 0.5; gem.position.set(0, 0.1, 0.034); g.add(gem);
    } else {
      // the leaf's veins in light
      g.add(tube([new V(0, 0.3, 0.026), new V(0, 0, 0.03), new V(0, -0.3, 0.026)], 0.004, m.neon));
      for (const sy of [0.12, -0.02, -0.15]) for (const sx of [-1, 1]) g.add(tube([new V(0, sy, 0.028), new V(sx * 0.06, sy + 0.05, 0.027), new V(sx * 0.11, sy + 0.08, 0.024)], 0.0028, m.neon));
    }
  }
  if (outline.length) g.add(tube(outline, 0.007, m.metal, true));
  // the strap that holds it, across the chest
  const neck = b.P('Neck');
  const strap = tube([f.point(0.85, 0.6, 0.02), new V(neck.x + 0.12, neck.y - 0.01, neck.z), f.point(0.8, PI - 0.4, 0.03), p.clone().add(new V(0, 0.15, 0)), f.point(0.25, -PI + 0.8, 0.03), f.point(0.2, -1.1, 0.02), f.point(0.55, 0, 0.022), f.point(0.85, 0.6, 0.02)], 0.008, m.strap);
  if (!knight) b.hang('Spine2', strap);
  b.hang('Spine2', holder);
}

/** build one hero armour's pieces for `hero` (the set's objects go to `hang`) */
export function buildHeroArmor(hero: Hero, setId: string, a: Armor, ctx: HeroArmorCtx) {
  const g = a.hero!;
  let seed = 0;
  for (const ch of a.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const b: Build = { id: setId, g, m: materials(g, seed, hero === 'jinwoo'), P: ctx.P, pts: profiles.get(hero), hang: (bone, o) => { if (ctx.bones[bone]) ctx.hang(setId, bone, o); }, hero };
  const {plate, trim, metal, neon, strap, dark} = b.m;
  for (const m of Object.values(b.m)) m.userData.titanSurface = true;
  for (const m of [trim, metal, dark]) burnish(m);
  finishPlate(plate, g.surface);
  strap.normalMap = leather;
  weather(strap, 'leather', { grime: .3, wear: .14 });
  if (hero === 'jinwoo') {
    plate.emissiveIntensity = plate.userData.glowBase = 0;
    plate.bumpScale = 1.25;
    metal.color.setHex(g.chest === 'infernal' ? 0xbc754f : g.chest === 'monarch' ? 0xbd975d : g.metal);
    trim.map = dark.map = plate.map;
    trim.color.setHex(0xd3d9df);
    dark.color.setHex(0xa8acb6);
    metal.color.multiplyScalar(.42);
    strap.side = T.DoubleSide;
    strap.color.setHex(0x36221d);
    neon.color.setHex(0x103642);
    neon.metalness = .64;
    neon.emissiveIntensity = neon.userData.glowBase = .12 * g.shine;
  } else {
    plate.emissiveIntensity=plate.userData.glowBase=.045*g.shine;
    plate.bumpScale=1.2;
    plate.color.setHex(0xa59789);
    trim.map=dark.map=heraldry(hero,'scale',palette(g.base,g.trim,g.metal,g.glow));
    trim.color.setHex(0xe0d6ca);
    dark.color.setHex(0x988a83);
    metal.color.multiplyScalar(.46);
    strap.color.setHex(0x422521);
    neon.color.multiplyScalar(.106);
    neon.metalness=.63;
    neon.emissiveIntensity=neon.userData.glowBase=.13*g.shine;
  }
  if (g.chest) chest(b);
  if (g.arm) for (const side of g.arm === 'left' ? ['Left'] as const : sides) pauldron(b, side, 'leaf');
  if (g.pauldrons) for (const side of sides) pauldron(b, side, g.pauldrons);
  if (g.arms) for (const side of g.arm === 'left' ? ['Left'] as const : sides) forearm(b, side, g.arms);
  if (g.boots) boots(b, g.boots);
  if (g.collar) collar(b);
  if (g.belt) belt(b);
  if (g.shield) shield(b, g.shield);
}
