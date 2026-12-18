// Hachiman's halo, made of letters: a diffuse ring of golden glyphs behind the head that slowly turns
// and breathes, a faint dust of them filling the disc, and a steady shedding of letters that tear loose
// from the ring and drift away glitching (stepped jumps, torn halves, swapped characters) until they
// dissolve. Every so often a band of the ring slips sideways, as if the signal dropped, and throws off
// a handful at once. One draw call; the glyphs keep their shapes through the ASCII pass like the vapor.
import * as THREE from 'three';
import { CLS, VAPOR_GLYPH_ALPHA, tagMat } from './materials';
import { HALO_GLYPH_COUNT, haloGlyphTex } from './vfx-art';

const RING = 150, FILL = 60, SHED = 130, N = RING + FILL + SHED;
/** radius of the ring's brightest line, in the aura's metres */
const R = 0.4;
const GOLD = new THREE.Color(0xffd44a), PALE = new THREE.Color(0xfff2c4), EMBER = new THREE.Color(0xff6a1c);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** roughly gaussian in [-1, 1]: most of the ring sits on its line, a few letters stray from it */
const soft = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const glyphFor = (bright: number) => Math.min(HALO_GLYPH_COUNT - 1, Math.max(0, Math.floor(bright * HALO_GLYPH_COUNT)));

function haloMaterial() {
  const mat = new THREE.PointsMaterial({
    size: 1, map: haloGlyphTex, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aSize;\nattribute float aGlyph;\nattribute float aGlitch;\nvarying float vGlyph;\nvarying float vGlitch;\n'
      + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;\n\tvGlyph = aGlyph;\n\tvGlitch = aGlitch;');
    sh.fragmentShader = 'varying float vGlyph;\nvarying float vGlitch;\n'
      + sh.fragmentShader.replace('#include <map_particle_fragment>', /* glsl */`
        vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
        // a glitched letter tears: its halves slide apart and a scanline drops out of it
        uv.x += vGlitch * 0.2 * (step(0.5, uv.y) * 2.0 - 1.0);
        if (uv.x <= 0.04 || uv.x >= 0.96) discard;
        if (vGlitch > 0.5 && abs(uv.y - fract(vGlitch * 7.31)) < 0.08) discard;
        float glyph = smoothstep(0.22, 0.6, texture2D(map, vec2((vGlyph + uv.x) / ${HALO_GLYPH_COUNT.toFixed(1)}, uv.y)).a);
        float intensity = diffuseColor.a * glyph * (1.0 + 0.8 * min(vGlitch, 1.0));
        if (intensity < 0.02) discard;
        // premultiplied light, with the vapor's tag so the ASCII composite keeps the strokes
        diffuseColor.rgb *= intensity;
        diffuseColor.a = ${VAPOR_GLYPH_ALPHA.toFixed(2)};
      `);
  };
  mat.customProgramCacheKey = () => 'ronin-glyph-halo';
  tagMat(mat, CLS.fx);
  mat.blendSrc = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.OneFactor;
  return mat;
}

export interface GlyphHalo {
  update(dt: number, t: number, scale: number): void;
}

/** builds the halo inside `parent` (the aura group), centred on `center` in its space */
export function buildGlyphHalo(parent: THREE.Object3D, center: THREE.Vector3): GlyphHalo {
  const anchor = new THREE.Object3D();
  anchor.position.copy(center);
  parent.add(anchor);

  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4);
  const size = new Float32Array(N), glyph = new Float32Array(N), glitch = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  const dyn = (a: Float32Array, k: number) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', dyn(pos, 3));
  geo.setAttribute('color', dyn(col, 4));
  geo.setAttribute('aSize', dyn(size, 1));
  geo.setAttribute('aGlyph', dyn(glyph, 1));
  geo.setAttribute('aGlitch', dyn(glitch, 1));
  const points = new THREE.Points(geo, haloMaterial());
  points.name = 'glyph-halo';
  points.frustumCulled = false;
  // positions are written in world space (shed letters stay where they tore off while you run on),
  // but the points still hang in the aura group so they show and hide with it
  // (three forces children's matrices when the parent moves, so pin it to identity by hand)
  points.matrixAutoUpdate = false;
  points.matrixWorldAutoUpdate = false;
  points.updateMatrixWorld = () => { points.matrixWorld.identity(); };
  points.updateWorldMatrix = () => { points.matrixWorld.identity(); };
  parent.add(points);

  // ---- the ring and its dust: fixed places on the disc, turning and breathing
  const S = RING + FILL;
  const ang = new Float32Array(S), rad = new Float32Array(S), depth = new Float32Array(S);
  const spin = new Float32Array(S), phase = new Float32Array(S), base = new Float32Array(S), swapUntil = new Float32Array(S);
  for (let i = 0; i < S; i++) {
    const ring = i < RING;
    ang[i] = Math.random() * Math.PI * 2;
    rad[i] = ring ? R + soft() * 0.06 : rnd(0.07, 0.33);
    depth[i] = rnd(-0.025, 0.025);
    spin[i] = ring ? rnd(0.22, 0.38) : rnd(-0.12, 0.12);
    phase[i] = Math.random() * 100;
    base[i] = ring ? 1 - Math.min(1, Math.abs(rad[i] - R) / 0.08) * 0.75 : rnd(0.12, 0.3);
    swapUntil[i] = 0;
  }

  // ---- shed letters, in world space
  const sp = new Float32Array(SHED * 3), sv = new Float32Array(SHED * 3), sj = new Float32Array(SHED * 3);
  const life = new Float32Array(SHED), maxLife = new Float32Array(SHED), sSize = new Float32Array(SHED);
  const sGlyph = new Float32Array(SHED), sHeat = new Float32Array(SHED), sTick = new Float32Array(SHED);
  let alive = 0, emitClock = 0, lastT = -1;

  // a band of the ring that slips sideways for a moment
  let bandLo = 0, bandHi = 0, bandShift = 0, bandUntil = 0, nextBand = 0.6;

  const m = new THREE.Matrix4(), _p = new THREE.Vector3(), _d = new THREE.Vector3();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), centerW = new THREE.Vector3();
  const c = new THREE.Color();

  function shed(a: number, r: number, scale: number, burst: number) {
    let i = alive;
    if (i >= SHED) i = Math.floor(Math.random() * SHED);
    else alive++;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    _p.copy(centerW).addScaledVector(right, x * scale).addScaledVector(up, y * scale).addScaledVector(back, rnd(-0.02, 0.02) * scale);
    sp[i * 3] = _p.x; sp[i * 3 + 1] = _p.y; sp[i * 3 + 2] = _p.z;
    // out of the ring, a little up and back, faster when a glitch throws it off
    const out = rnd(0.12, 0.42) * (1 + burst);
    _d.set(0, 0, 0).addScaledVector(right, Math.cos(a) * out).addScaledVector(up, Math.sin(a) * out + rnd(0.08, 0.3))
      .addScaledVector(back, rnd(0.02, 0.18)).multiplyScalar(scale);
    sv[i * 3] = _d.x; sv[i * 3 + 1] = _d.y; sv[i * 3 + 2] = _d.z;
    sj[i * 3] = sj[i * 3 + 1] = sj[i * 3 + 2] = 0;
    maxLife[i] = life[i] = rnd(0.7, 1.7);
    sSize[i] = rnd(0.075, 0.12) * scale;
    sGlyph[i] = glyphFor(rnd(0.45, 1));
    sHeat[i] = burst ? 1 : rnd(0, 0.5);
    sTick[i] = 0;
  }
  function kill(i: number) {
    const last = --alive;
    if (i === last) return;
    for (let k = 0; k < 3; k++) { sp[i * 3 + k] = sp[last * 3 + k]; sv[i * 3 + k] = sv[last * 3 + k]; sj[i * 3 + k] = sj[last * 3 + k]; }
    life[i] = life[last]; maxLife[i] = maxLife[last]; sSize[i] = sSize[last];
    sGlyph[i] = sGlyph[last]; sHeat[i] = sHeat[last]; sTick[i] = sTick[last];
  }

  function update(dt: number, t: number, particleScale: number) {
    points.material.size = particleScale;
    if (lastT < 0 || t - lastT > 0.5 || t < lastT) { alive = 0; emitClock = 0; nextBand = t + 0.6; }   // just put on: start clean
    lastT = t;
    anchor.updateWorldMatrix(true, false);
    m.copy(anchor.matrixWorld);
    centerW.setFromMatrixPosition(m);
    m.extractBasis(right, up, back);
    const scale = right.length();
    right.normalize(); up.normalize(); back.normalize();

    // the band glitch: a slice of the ring jumps sideways and spits letters
    let bandOn = t < bandUntil;
    if (t >= nextBand) {
      const mid = rnd(-R, R), h = rnd(0.05, 0.16);
      bandLo = mid - h / 2; bandHi = mid + h / 2;
      bandShift = rnd(0.04, 0.13) * (Math.random() < 0.5 ? -1 : 1);
      bandUntil = t + rnd(0.06, 0.16);
      nextBand = t + (Math.random() < 0.25 ? rnd(0.08, 0.2) : rnd(0.35, 1.3));   // sometimes they come in stutters
      bandOn = true;
      for (let k = 0, n = Math.floor(rnd(3, 8)); k < n; k++) {
        const y = rnd(bandLo, bandHi), x = Math.sqrt(Math.max(0, R * R - y * y)) * (Math.random() < 0.5 ? -1 : 1);
        shed(Math.atan2(y, x), R + soft() * 0.04, scale, 1);
      }
    }
    // the whole halo shivers now and then
    const tick = Math.floor(t * 14), shiver = Math.sin(tick * 91.7) > 0.93 ? Math.sin(tick * 37.3) * 0.03 : 0;
    const breath = 1 + Math.sin(t * 1.7) * 0.025;

    for (let i = 0; i < S; i++) {
      const ring = i < RING;
      const a = ang[i] + t * spin[i];
      const r = rad[i] * breath + (ring ? Math.sin(t * 2.3 + phase[i]) * 0.012 : 0);
      let x = Math.cos(a) * r + shiver;
      const y = Math.sin(a) * r;
      const inBand = bandOn && y > bandLo && y < bandHi;
      if (inBand) x += bandShift;
      // letters on the ring swap now and then, more of them inside a glitching band
      if (t > swapUntil[i] && Math.random() < (inBand ? 0.5 : 0.012)) swapUntil[i] = t + rnd(0.05, 0.14);
      const swapped = t < swapUntil[i];
      const flick = 0.72 + 0.28 * Math.sin(t * (ring ? 5.1 : 2.3) + phase[i] * 3.1);
      const b = base[i] * flick;
      _p.copy(centerW).addScaledVector(right, x * scale).addScaledVector(up, y * scale).addScaledVector(back, depth[i] * scale);
      pos[i * 3] = _p.x; pos[i * 3 + 1] = _p.y; pos[i * 3 + 2] = _p.z;
      c.copy(GOLD).lerp(PALE, ring ? Math.max(0, b - 0.6) * 1.4 : 0);
      if (swapped) c.lerp(EMBER, 0.35);
      col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b;
      col[i * 4 + 3] = (ring ? 1 : 0.5) * b;
      size[i] = (ring ? 0.09 + base[i] * 0.04 : 0.07) * scale;
      glyph[i] = swapped ? Math.floor((phase[i] * 13 + tick * 5) % HALO_GLYPH_COUNT) : glyphFor(b * (ring ? 0.9 : 0.5));
      glitch[i] = inBand || swapped ? 0.6 + (phase[i] % 0.4) : 0;
    }

    // shedding: a steady trickle off the ring
    emitClock -= dt;
    while (dt > 0 && emitClock <= 0) {
      shed(Math.random() * Math.PI * 2, R + soft() * 0.05, scale, 0);
      emitClock += rnd(0.025, 0.06);
    }
    for (let i = alive - 1; i >= 0; i--) {
      if ((life[i] -= dt) <= 0) { kill(i); continue; }
      const k = life[i] / maxLife[i], drag = Math.pow(0.97, dt * 60);
      sv[i * 3] *= drag; sv[i * 3 + 1] = sv[i * 3 + 1] * drag + 0.12 * dt * scale; sv[i * 3 + 2] *= drag;
      for (let q = 0; q < 3; q++) sp[i * 3 + q] += sv[i * 3 + q] * dt;
      // stepped glitch: at an uneven rate the letter jumps sideways, swaps, or skips a frame
      let g = 0;
      if ((sTick[i] -= dt) <= 0) {
        sTick[i] = rnd(0.05, 0.11);
        const roll = Math.random();
        if (roll < 0.35 + (1 - k) * 0.3) {
          const off = rnd(0.02, 0.09) * scale * (Math.random() < 0.5 ? -1 : 1);
          sj[i * 3] = right.x * off; sj[i * 3 + 1] = right.y * off + (Math.random() < 0.3 ? rnd(-0.03, 0.03) * scale : 0); sj[i * 3 + 2] = right.z * off;
          sGlyph[i] = Math.floor(Math.random() * HALO_GLYPH_COUNT);
        } else sj[i * 3] = sj[i * 3 + 1] = sj[i * 3 + 2] = 0;
      }
      if (sj[i * 3] || sj[i * 3 + 1] || sj[i * 3 + 2]) g = 1;
      // as it dies it breaks down into dust and blinks out in steps
      const dying = k < 0.35;
      const blink = dying && Math.sin(Math.floor(t * 18 + i * 3.7) * 12.9898) > 0.2 ? 0 : 1;
      const o = RING + FILL + i;
      pos[o * 3] = sp[i * 3] + sj[i * 3]; pos[o * 3 + 1] = sp[i * 3 + 1] + sj[i * 3 + 1]; pos[o * 3 + 2] = sp[i * 3 + 2] + sj[i * 3 + 2];
      c.copy(GOLD).lerp(EMBER, Math.min(1, (1 - k) * 0.9 + sHeat[i] * 0.3));
      if (g) c.lerp(PALE, 0.4);
      col[o * 4] = c.r; col[o * 4 + 1] = c.g; col[o * 4 + 2] = c.b;
      col[o * 4 + 3] = Math.pow(k, 0.6) * Math.min(1, (maxLife[i] - life[i]) / 0.06) * blink * 0.95;
      size[o] = sSize[i] * (0.6 + 0.4 * k);
      glyph[o] = dying ? Math.min(sGlyph[i], 1) : sGlyph[i];
      glitch[o] = g ? 0.6 + (i % 5) * 0.08 : 0;
    }

    const n = S + alive;
    geo.setDrawRange(0, n);
    for (const name of ['position', 'color', 'aSize', 'aGlyph', 'aGlitch']) {
      const at = geo.getAttribute(name) as THREE.BufferAttribute;
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * at.itemSize);
      at.needsUpdate = true;
    }
  }

  return { update };
}
