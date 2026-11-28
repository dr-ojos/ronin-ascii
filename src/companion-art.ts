// Shared sculpting kit for the companion models: chiselled stone plates, metal chain, curved
// mane / fur locks, real flat feathers, tattered cloth, lamellar armour texture and soul fire.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightToNormalTex } from './class-armor';

const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hash3 = (x: number, y: number, z: number) => hash(x * 12.9898 + y * 78.233 + z * 37.719);

function shadeColors(geo: THREE.BufferGeometry, f: (i: number) => number) {
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const s = f(i); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = s; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

// ------------------------------------------------------------ chiselled stone plate

export interface PlateOpts {
  /** bevel radius (fraction of the smallest side) */
  bevel?: number;
  /** width at the top relative to the bottom (trapezoid plates) */
  taperTop?: number;
  /** depth at the top relative to the bottom */
  taperDepth?: number;
  /** how much the corners are chipped (fraction of the smallest side) */
  chip?: number;
  /** bulge of the front face */
  bulge?: number;
  seed?: number;
}

/** A hewn stone slab: rounded box, tapered, with chipped jittered edges and flat-shaded facets. */
export function stonePlate(w: number, h: number, d: number, o: PlateOpts = {}): THREE.BufferGeometry {
  const m = Math.min(w, h, d);
  const g0 = new RoundedBoxGeometry(w, h, d, 2, m * (o.bevel ?? 0.22));
  const p = g0.attributes.position;
  const seed = o.seed ?? 1;
  const chip = m * (o.chip ?? 0.12);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = y / h + 0.5;
    x *= THREE.MathUtils.lerp(1, o.taperTop ?? 1, t);
    z *= THREE.MathUtils.lerp(1, o.taperDepth ?? 1, t);
    if (o.bulge && z > 0) z += o.bulge * d * (1 - Math.pow(2 * x / w, 2)) * (1 - Math.pow(2 * (t - 0.5), 2));
    const k = [Math.round(x * 500), Math.round(y * 500), Math.round(z * 500)];
    const edge = Math.min(1, (Math.abs(x) / (w * 0.5)) ** 6 + (Math.abs(y) / (h * 0.5)) ** 6 + (Math.abs(z) / (d * 0.5)) ** 6);
    const j = chip * edge;
    x += (hash3(k[0] + seed, k[1], k[2]) - 0.5) * j;
    y += (hash3(k[0], k[1] + seed, k[2]) - 0.5) * j;
    z += (hash3(k[0], k[1], k[2] + seed) - 0.5) * j;
    p.setXYZ(i, x, y, z);
  }
  const g = g0.toNonIndexed();
  g0.dispose();
  g.computeVertexNormals();
  // light top, darker underside: a painted cel look
  const pos = g.attributes.position;
  shadeColors(g, i => THREE.MathUtils.lerp(0.72, 1.06, pos.getY(i) / h + 0.5));
  return g;
}

// ------------------------------------------------------------ chain

const linkCache = new Map<string, THREE.BufferGeometry>();
function linkGeo(len: number, thick: number) {
  const key = `${len}|${thick}`;
  let g = linkCache.get(key);
  if (!g) {
    g = new THREE.TorusGeometry(len * 0.3, thick, 6, 14);
    g.scale(1, 1.55, 1);
    g.deleteAttribute('uv');
    linkCache.set(key, g);
  }
  return g;
}

/** Interlocking metal chain following a curve (alternate links turned 90°), merged into one mesh. */
export function chainGeo(points: [number, number, number][], linkLen = 0.1, thick = 0.016, closed = false): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  const L = curve.getLength();
  const n = Math.max(2, Math.round(L / (linkLen * 0.78)));
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const t = closed ? i / n : (i + 0.5) / n;
    const pos = curve.getPointAt(t), tan = curve.getTangentAt(t);
    q.setFromUnitVectors(up, tan);
    q2.setFromAxisAngle(up, i % 2 ? Math.PI / 2 : 0);
    q.multiply(q2);
    m.compose(pos, q, new THREE.Vector3(1, 1, 1));
    parts.push(linkGeo(linkLen, thick).clone().applyMatrix4(m));
  }
  const g = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  return g;
}

// ------------------------------------------------------------ curved lock (mane, ruff, tail tufts)

/**
 * A flattened tapering lock of hair along a spline: lens cross-section, `width` across the lock,
 * `thick` through it. `up` says which way the flat side faces. UV v runs root -> tip, vertex colour
 * darkens the root, so a fur texture flows along it.
 */
export function ribbonLock(
  points: [number, number, number][], width: number, thick: number,
  up: [number, number, number] = [0, 1, 0], segs = 14, radial = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const upV = new THREE.Vector3(...up).normalize();
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const side = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const c = curve.getPointAt(t), tan = curve.getTangentAt(t);
    side.crossVectors(tan, upV);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    nrm.crossVectors(side, tan).normalize();
    const prof = (0.62 + 0.55 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) * Math.pow(1 - t, 0.75);
    const w = width * 0.5 * prof + 0.0015, th = thick * 0.5 * prof + 0.0015;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cx = Math.cos(a) * w, cy = Math.sin(a) * th * (1 - 0.35 * Math.abs(Math.cos(a)));
      pos.push(c.x + side.x * cx + nrm.x * cy, c.y + side.y * cx + nrm.y * cy, c.z + side.z * cx + nrm.z * cy);
      uv.push(j / radial, t * 2);
      const s = THREE.MathUtils.lerp(0.62, 1.08, Math.pow(t, 0.7)) * (Math.sin(a) > 0 ? 1 : 0.86);
      col.push(s, s, s);
    }
  }
  const stride = radial + 1;
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * stride + j, b = a + stride;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure the faces point outward whatever the winding came out as
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, Math.floor(segs / 2) * stride + Math.floor(radial / 4));
  const p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, Math.floor(segs / 2) * stride + Math.floor(radial / 4));
  const c0 = curve.getPointAt(Math.floor(segs / 2) / segs);
  if (n0.dot(p0.sub(c0)) < 0) {
    const ix = g.index!.array as unknown as number[];
    for (let k = 0; k < ix.length; k += 3) { const tmp = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = tmp; }
    g.index!.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

// ------------------------------------------------------------ feathers

/**
 * A flat vaned feather lying in the XZ plane, quill at the origin, pointing toward -Z, slightly
 * cupped and curving down at the tip. `notch` > 0 narrows the outer vane near the tip (eagle primaries).
 */
export function featherGeo(len: number, width: number, curve = 0.08, notch = 0): THREE.BufferGeometry {
  const segL = 12, segW = 6;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    // vane outline: narrow quill, widest around 45%, rounded tip
    let half = width * 0.5 * Math.sin(Math.min(1, t * 1.25 + 0.06) * Math.PI * 0.5) * Math.pow(1 - t, 0.32);
    if (t > 0.97) half *= (1 - t) / 0.03;
    for (let j = 0; j <= segW; j++) {
      const u = j / segW * 2 - 1; // -1 .. 1 across
      let hw = half;
      if (notch > 0 && u > 0 && t > 0.45) hw *= 1 - notch * (t - 0.45) / 0.55;
      const x = u * hw;
      const z = -t * len;
      const y = -curve * len * t * t - Math.abs(u) * hw * 0.18;
      pos.push(x, y, z);
      uv.push(j / segW, t);
      const s = THREE.MathUtils.lerp(0.78, 1.04, t) * (1 - Math.abs(u) * 0.1) * (Math.abs(u) < 0.08 ? 1.12 : 1);
      col.push(s, s, s);
    }
  }
  const stride = segW + 1;
  for (let i = 0; i < segL; i++) for (let j = 0; j < segW; j++) {
    const a = i * stride + j, b = a + stride;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let featherTex: THREE.CanvasTexture | null = null;
/** Painted vane texture for featherGeo UVs: central quill and barbs sweeping to the tip. */
export function getFeatherTex(): THREE.CanvasTexture {
  if (featherTex) return featherTex;
  const w = 64, h = 256, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * h * 1.1, s = 150 + hash(i) * 105;
    x.strokeStyle = `rgb(${s},${s},${s})`; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(w / 2, y); x.lineTo(0, y + 18); x.moveTo(w / 2, y); x.lineTo(w, y + 18); x.stroke();
  }
  x.strokeStyle = '#f4f4f4'; x.lineWidth = 2.5;
  x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
  featherTex = new THREE.CanvasTexture(c);
  featherTex.colorSpace = THREE.SRGBColorSpace;
  featherTex.anisotropy = 4;
  return featherTex;
}

// ------------------------------------------------------------ tattered cloth

/**
 * A hanging cloth panel (top edge at y = 0, hanging to -h) with a torn, ragged bottom hem and a
 * gentle curve around the body (radius `wrap`, 0 = flat).
 */
export function tatteredCloth(w: number, h: number, wrap = 0, seed = 1, rag = 0.22): THREE.BufferGeometry {
  const segW = 12, segH = 10;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const hems: number[] = [];
  for (let j = 0; j <= segW; j++) {
    const r = hash(seed * 17 + j * 3.1);
    hems.push(1 - rag * (j % 2 === 0 ? r : r * 0.35 + 0.65 * hash(seed + j)));
  }
  for (let i = 0; i <= segH; i++) {
    const v = i / segH;
    for (let j = 0; j <= segW; j++) {
      const u = j / segW;
      const x0 = (u - 0.5) * w;
      const y = -v * h * hems[j];
      let x = x0, z = 0;
      if (wrap > 0) { const a = x0 / wrap; x = Math.sin(a) * wrap; z = Math.cos(a) * wrap - wrap; }
      z += Math.sin(u * Math.PI * 3 + seed) * 0.012 * v;
      pos.push(x, y, z);
      uv.push(u, 1 - v * hems[j]);
    }
  }
  const stride = segW + 1;
  for (let i = 0; i < segH; i++) for (let j = 0; j < segW; j++) {
    const a = i * stride + j, b = a + stride;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ lamellar armour (kozane rows laced in silk)

let lamellar: { map: THREE.CanvasTexture; normal: THREE.Texture } | null = null;
export function getLamellarTex() {
  if (lamellar) return lamellar;
  const s = 256;
  const a = document.createElement('canvas'), hgt = document.createElement('canvas');
  a.width = a.height = hgt.width = hgt.height = s;
  const ac = a.getContext('2d')!, hc = hgt.getContext('2d')!;
  ac.fillStyle = '#20345a'; ac.fillRect(0, 0, s, s);
  hc.fillStyle = '#404040'; hc.fillRect(0, 0, s, s);
  const rows = 8, cols = 8, rh = s / rows, cw = s / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 2, y = r * rh + 2;
      const g = ac.createLinearGradient(0, y, 0, y + rh);
      g.addColorStop(0, '#4d6f9e'); g.addColorStop(0.35, '#2c4774'); g.addColorStop(1, '#152440');
      ac.fillStyle = g; ac.fillRect(x, y, cw - 4, rh - 5);
      hc.fillStyle = '#d0d0d0'; hc.fillRect(x, y, cw - 4, rh - 5);
    }
    // silk lacing across each row
    ac.strokeStyle = '#7fa6d6'; ac.lineWidth = 2;
    for (let c = 0; c < cols; c++) {
      const x = c * cw + cw / 2, y = r * rh + rh * 0.55;
      ac.beginPath(); ac.moveTo(x - 5, y - 5); ac.lineTo(x + 5, y + 5); ac.moveTo(x + 5, y - 5); ac.lineTo(x - 5, y + 5); ac.stroke();
    }
    ac.fillStyle = 'rgba(8,12,24,0.9)'; ac.fillRect(0, r * rh + rh - 3, s, 3);
    hc.fillStyle = '#101010'; hc.fillRect(0, r * rh + rh - 3, s, 3);
  }
  const map = new THREE.CanvasTexture(a);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  lamellar = { map, normal: heightToNormalTex(hgt, 2.4, true) };
  return lamellar;
}

// ------------------------------------------------------------ soul fire

const FLAME_GEO = (() => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * Math.pow(1 - t, 0.9) * 0.5 + (t < 0.02 ? 0 : 0), t * 1.6 - 0.35));
  }
  return new THREE.LatheGeometry(pts, 12);
})();

export interface SoulFire { group: THREE.Group; update(t: number, intensity?: number): void; dispose(): void }

/** Flickering stacked additive flame tongues (blue soul fire). `size` = height in world units. */
export function soulFire(color: number, size: number): SoulFire {
  const group = new THREE.Group();
  const mats: THREE.MeshBasicMaterial[] = [];
  const tongues: THREE.Mesh[] = [];
  const layers: [number, number, number][] = [[0xffffff, 0.35, 0.95], [color, 0.62, 0.7], [color, 1.0, 0.38]];
  layers.forEach(([c, s, op], k) => {
    const mat = new THREE.MeshBasicMaterial({
      color: k === 0 ? new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.7) : c,
      transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    mats.push(mat);
    for (let i = 0; i < (k === 2 ? 3 : 1); i++) {
      const m = new THREE.Mesh(FLAME_GEO, mat);
      m.scale.setScalar(size * s * 0.6);
      m.position.set((i - 1) * size * 0.12, 0, 0);
      m.userData.noOutline = true;
      m.userData.base = size * s * 0.6;
      m.userData.ph = k * 1.7 + i * 2.3;
      group.add(m);
      tongues.push(m);
    }
  });
  return {
    group,
    update(t, intensity = 1) {
      for (const m of tongues) {
        const b = m.userData.base * intensity, ph = m.userData.ph;
        m.scale.set(b * (0.85 + Math.sin(t * 13 + ph) * 0.12), b * (0.9 + Math.sin(t * 9.3 + ph * 2) * 0.22), b * (0.85 + Math.cos(t * 11 + ph) * 0.12));
        m.rotation.z = Math.sin(t * 7 + ph) * 0.18;
        m.rotation.y = t * 2 + ph;
      }
    },
    dispose() { mats.forEach(m => m.dispose()); },
  };
}
