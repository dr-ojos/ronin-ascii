// Pooled particles for the big techniques: one draw call per sprite kind however many sparks, embers,
// petals or smoke puffs are alive. Each particle carries its own colour, size, fade, spin, gravity and drag,
// so a single spray can mix rising embers, falling ash and tumbling petals. (fx.ts `burst` stays for small hits.)
import * as THREE from 'three';
import { scene } from './renderer';
import { CLS, VAPOR_GLYPH_ALPHA, markCombatFx, tagMat } from './materials';
import { groundY } from './terrain';
import { surfaceY } from './structures';
import { rnd } from './utils';
import { deathElements, type DeathElement } from './death-elements';
import { emberTex, flameGlyphTex, FLAME_GLYPH_COUNT, jinAuraGlyphTex, JIN_AURA_GLYPH_COUNT, petalSpriteTex, smokeTex, softGlowTex, vaporTex, VAPOR_GLYPH_COUNT } from './vfx-art';

export type ParticleKind = 'plasma' | 'filament' | 'glow' | 'streak' | 'ember' | 'petal' | 'smoke' | 'vapor' | 'flame' | 'jinGlyph' | 'deathGlyph';

export interface SprayOpts {
  /** downward pull in m/s² (negative: the particles rise, like embers or smoke). Default 9 */
  gravity?: number;
  /** seconds each particle lives, picked between life·0.6 and life. Default 1 */
  life?: number;
  /** velocity kept per 1/60 s (lower: airier). Default 0.985 */
  drag?: number;
  /** upward bias of the launch direction */
  lift?: number;
  /** sideways wander (m/s) over the particle's life: petals flutter, embers dance */
  flutter?: number;
  /** the sprite grows this many times its size per second (smoke billowing out) */
  grow?: number;
  /** spin speed (rad/s) of the sprite; petals tumble as they spin */
  spin?: number;
  /** a second colour: each particle picks a random mix between `color` and this */
  color2?: THREE.ColorRepresentation;
  /** spread of the spawn point (m) around `pos` */
  jitter?: number;
  /** initial velocity added to every particle (wind, a wave's outward rush) */
  drift?: THREE.Vector3;
  /** particles may sink below the ground (default: they rest on it) */
  noFloor?: boolean;
  /** Known contact height, e.g. a raised dungeon platform. */
  floorY?: number;
}

const MAX: Record<ParticleKind, number> = { plasma: 1350, filament: 800, glow: 3600, streak: 1800, ember: 3600, petal: 2400, smoke: 1400, vapor: 640, flame: 900, jinGlyph: 128, deathGlyph: 4096 };

// A bright square about two pixels across, surrounded by a faint additive halo.
const deathGlyph = /* glsl */`
  float heat = diffuseColor.a;
  vec2 p = abs(gl_PointCoord - 0.5);
  float blur = 1.0 - smoothstep(0.0, 0.36, heat);
  float edge = 0.42 * fwidth(gl_PointCoord.x) + 0.09 * blur;
  float core = 1.0 - smoothstep(0.105 - edge, 0.105 + edge, max(p.x, p.y));
  float glow = 1.0 - smoothstep(0.0, 0.5, length(p));
  float fade = smoothstep(0.0, 0.75, heat);
  float light = fade * (4.5 * core + 0.68 * glow * glow);
  if (light < 0.002) discard;
  // Cool towards each particle's dominant hue, even for overlapping elements.
  vec3 rgb = diffuseColor.rgb;
  float peak = max(max(rgb.r, rgb.g), rgb.b);
  diffuseColor.rgb *= light * mix(rgb / max(peak, .001), vec3(1.0), heat * heat);
  diffuseColor.a = core * fade;
`;

// Each mote usually holds its glyph. A brief, unsynchronised glitch swaps the character
// and nudges a scanline perpendicular to the particle's world-space drift.
const particleGlyph = (count: number, crisp: boolean) => /* glsl */`
  float tick = floor(uVaporClock * 13.0 + vRot * 7.0);
  float noise = fract(sin(tick * 41.73 + vRot * 139.13) * 43758.54);
  float glitch = step(0.89, noise);
  vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
  uv.x += glitch * 0.18 * (step(0.55, uv.y) * 2.0 - 1.0);
  float index = floor(fract(vRot * 0.75) * ${count.toFixed(1)});
  index = mod(index + glitch * (1.0 + floor(fract(noise * 43.1) * 5.0)), ${count.toFixed(1)});
  if (uv.x <= 0.05 || uv.x >= 0.95) discard;
  float glyph = texture2D(map, vec2((index + uv.x) / ${count.toFixed(1)}, uv.y)).a;
  ${crisp ? 'glyph = smoothstep(0.23, 0.58, glyph);' : ''}
  float flicker = ${crisp ? '1.0' : '0.67 + 0.33 * sin(uVaporClock * 12.0 + vRot * 9.0)'};
  float intensity = diffuseColor.a * glyph * (flicker + 0.92 * glitch);
  if (intensity < 0.025) discard;
  // Add premultiplied light while retaining an exact tag for the final ASCII composite.
  diffuseColor.rgb *= intensity;
  diffuseColor.a = ${VAPOR_GLYPH_ALPHA.toFixed(2)};
`;

class Pool {
  readonly max: number;
  count = 0;
  readonly pos: Float32Array; readonly col: Float32Array; readonly size: Float32Array; readonly rot: Float32Array;
  readonly vel: Float32Array; readonly base: Float32Array;   // base colour rgba (alpha = peak)
  readonly life: Float32Array; readonly maxLife: Float32Array; readonly baseSize: Float32Array;
  readonly gravity: Float32Array; readonly drag: Float32Array; readonly flutter: Float32Array; readonly grow: Float32Array;
  readonly spin: Float32Array; readonly floor: Float32Array; readonly seed: Float32Array;
  readonly geo = new THREE.BufferGeometry();
  readonly points: THREE.Points;
  readonly smoke: boolean;
  readonly streak: boolean;
  readonly death: boolean;
  private readonly vaporClock?: { value: number };

  constructor(kind: ParticleKind, tex: THREE.Texture | null) {
    const n = this.max = MAX[kind];
    this.smoke = kind === 'smoke';
    this.streak = kind === 'streak' || kind === 'filament';
    this.death = kind === 'deathGlyph';
    const crisp = kind === 'jinGlyph', vapor = kind === 'vapor' || kind === 'flame' || crisp;
    const vaporClock = this.vaporClock = vapor ? { value: 0 } : undefined;
    const glyphCount = crisp ? JIN_AURA_GLYPH_COUNT : kind === 'flame' ? FLAME_GLYPH_COUNT : VAPOR_GLYPH_COUNT;
    const glyphFragment = vapor ? particleGlyph(glyphCount, crisp) : '';
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.rot = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.base = new Float32Array(n * 4);
    this.life = new Float32Array(n); this.maxLife = new Float32Array(n); this.baseSize = new Float32Array(n);
    this.gravity = new Float32Array(n); this.drag = new Float32Array(n); this.flutter = new Float32Array(n); this.grow = new Float32Array(n);
    this.spin = new Float32Array(n); this.floor = new Float32Array(n); this.seed = new Float32Array(n);
    const dyn = (a: Float32Array, k: number) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', dyn(this.pos, 3));
    this.geo.setAttribute('color', dyn(this.col, 4));
    this.geo.setAttribute('aSize', dyn(this.size, 1));
    this.geo.setAttribute('aRot', dyn(this.rot, 1));
    if (this.streak) this.geo.setAttribute('aVelocity', dyn(this.vel, 3));
    this.geo.setDrawRange(0, 0);
    const mat = new THREE.PointsMaterial({
      size: 1, map: tex, vertexColors: true, transparent: true, depthWrite: false, fog: !this.death,
      blending: this.smoke ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false,
    });
    const tumble = kind === 'petal';
    mat.onBeforeCompile = sh => {
      if (this.death) {
        sh.vertexShader = 'attribute float aSize;\n' + sh.vertexShader
          .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;')
          .replace('#include <logdepthbuf_vertex>', 'gl_PointSize = clamp(gl_PointSize, 8.0, 12.0);\n#include <logdepthbuf_vertex>');
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + deathGlyph);
        return;
      }
      if (this.streak) {
        // Project the velocity as well as the point: a spark coming towards the
        // eye is a hot dot, while a glancing one draws a narrow, trailing arc.
        sh.vertexShader = 'attribute vec3 aVelocity; attribute float aSize; varying vec2 vAxis; varying float vWidth;\n' +
          sh.vertexShader.replace('gl_PointSize = size;', `
            vec3 velocity = mat3(modelViewMatrix) * aVelocity;
            vec2 tangent = velocity.xy - velocity.z * mvPosition.xy / min(-.01,mvPosition.z);
            float speed = length(tangent);
            vAxis = speed > .001 ? tangent/speed : vec2(1.,0.);
            float span = aSize + min(.82,.072*speed);
            vWidth = clamp(aSize/span,.055,.64);
            gl_PointSize = size * span;
          `);
        sh.fragmentShader = 'varying vec2 vAxis; varying float vWidth;\n' +
          sh.fragmentShader.replace('#include <map_particle_fragment>', `
            vec2 p = vec2(gl_PointCoord.x-.5,.5-gl_PointCoord.y);
            vec2 q = vec2(dot(p,vAxis),dot(p,vec2(-vAxis.y,vAxis.x)));
            float r = length(vec2(q.x*2.1,q.y/vWidth));
            float hot = 1.-smoothstep(.05,.94,r);
            diffuseColor.rgb *= (2.2 + 3.8*hot) * (.86 + q.x);
            diffuseColor.a *= hot + .18*exp(-2.*r*r);
          `);
        return;
      }
      if (vaporClock) sh.uniforms.uVaporClock = vaporClock;
      sh.vertexShader = 'attribute float aSize;\nattribute float aRot;\nvarying float vRot;\n' + sh.vertexShader
        .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;\n\tvRot = aRot;');
      sh.fragmentShader = 'varying float vRot;\n' + (vapor ? 'uniform float uVaporClock;\n' : '')
        + sh.fragmentShader.replace('#include <map_particle_fragment>', vapor ? glyphFragment : /* glsl */`
        vec2 pc = gl_PointCoord - 0.5;
        float cr = cos(vRot), sr = sin(vRot);
        pc = mat2(cr, -sr, sr, cr) * pc;
        ${tumble ? 'pc.x /= max(0.22, abs(cos(vRot * 1.7)));' : ''}
        vec2 puv = vec2(pc.x + 0.5, 0.5 - pc.y);
        if (puv.x < 0.0 || puv.x > 1.0 || puv.y < 0.0 || puv.y > 1.0) discard;
        diffuseColor *= texture2D(map, puv);
      `);
    };
    mat.customProgramCacheKey = () => 'ronin-pool-' + kind;
    tagMat(mat, CLS.fx);
    if (vapor || this.death) {
      mat.blendSrc = THREE.OneFactor;
      // Attenuate bright terrain under the hot core, leaving the halo additive.
      if (this.death) mat.blendDst = THREE.OneMinusSrcAlphaFactor;
      else mat.blendSrcAlpha = THREE.OneFactor;
    }
    this.points = new THREE.Points(this.geo, mat);
    this.points.name = `${kind}-particles`;
    this.points.frustumCulled = false;
    // Keep authored glyphs intact in the hybrid world pass.
    if (!vapor && !this.death && kind !== 'plasma' && kind !== 'filament') markCombatFx(this.points);
    scene.add(this.points);
  }

  spawn(pos: THREE.Vector3, c1: THREE.Color, c2: THREE.Color | null, n: number, speed: number, size: number, o: SprayOpts) {
    const lift = o.lift ?? 0, j = o.jitter ?? 0, lifeMax = o.life ?? 1;
    const floor = o.noFloor ? -1e9 : o.floorY ?? (this.streak ? surfaceY(pos.x, pos.z) + .1 : groundY(pos.x, pos.z) + 0.05);
    for (let k = 0; k < n; k++) {
      let i = this.count;
      if (i >= this.max) i = Math.floor(Math.random() * this.max);   // full: replace a random one
      else this.count++;
      const dx = rnd(-1, 1), dy = rnd(-0.2, 1.2) + lift, dz = rnd(-1, 1), dl = Math.hypot(dx, dy, dz) || 1, sp = speed * rnd(0.3, 1) / dl;
      this.pos[i * 3] = pos.x + rnd(-j, j); this.pos[i * 3 + 1] = pos.y + rnd(-j, j) * 0.5; this.pos[i * 3 + 2] = pos.z + rnd(-j, j);
      this.vel[i * 3] = dx * sp + (o.drift?.x ?? 0); this.vel[i * 3 + 1] = dy * sp + (o.drift?.y ?? 0); this.vel[i * 3 + 2] = dz * sp + (o.drift?.z ?? 0);
      const m = c2 ? Math.random() : 0;
      this.base[i * 4] = c1.r + (c2 ? (c2.r - c1.r) * m : 0);
      this.base[i * 4 + 1] = c1.g + (c2 ? (c2.g - c1.g) * m : 0);
      this.base[i * 4 + 2] = c1.b + (c2 ? (c2.b - c1.b) * m : 0);
      this.base[i * 4 + 3] = this.smoke ? 0.5 : 1;
      this.maxLife[i] = this.life[i] = lifeMax * rnd(0.6, 1);
      this.baseSize[i] = this.size[i] = size * 1.9 * rnd(0.7, 1.3);
      this.gravity[i] = o.gravity ?? 9; this.drag[i] = o.drag ?? 0.985; this.flutter[i] = o.flutter ?? 0; this.grow[i] = o.grow ?? 0;
      this.spin[i] = (o.spin ?? 0) * rnd(0.5, 1.5) * (Math.random() < 0.5 ? -1 : 1);
      this.rot[i] = rnd(0, Math.PI * 2); this.floor[i] = floor; this.seed[i] = rnd(0, 100);
    }
  }

  private kill(i: number) {
    const last = --this.count;
    if (i === last) return;
    const mv = (a: Float32Array, k: number) => { for (let q = 0; q < k; q++) a[i * k + q] = a[last * k + q]; };
    mv(this.pos, 3); mv(this.vel, 3); mv(this.base, 4); mv(this.col, 4);
    for (const a of [this.size, this.rot, this.life, this.maxLife, this.baseSize, this.gravity, this.drag, this.flutter, this.grow, this.spin, this.floor, this.seed]) a[i] = a[last];
  }

  update(dt: number) {
    const vapor = this.vaporClock;
    if (vapor) vapor.value = (vapor.value + dt) % 600;
    if (!this.count) { this.points.visible = false; return; }
    for (let i = this.count - 1; i >= 0; i--) {
      if ((this.life[i] -= dt) <= 0) { this.kill(i); continue; }
      const age = this.maxLife[i] - this.life[i], k = this.life[i] / this.maxLife[i];
      const drag = Math.pow(this.drag[i], dt * 60);
      this.vel[i * 3 + 1] -= this.gravity[i] * dt;
      this.vel[i * 3] *= drag; this.vel[i * 3 + 1] *= drag; this.vel[i * 3 + 2] *= drag;
      let fx = 0, fz = 0;
      const fl = this.flutter[i];
      if (fl) { const ph = this.seed[i] + age * 4.6; fx = Math.sin(ph) * fl; fz = Math.cos(ph * 0.83 + this.seed[i]) * fl; }
      this.pos[i * 3] += (this.vel[i * 3] + fx) * dt;
      const y = this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt;
      if (this.streak && y < this.floor[i] && this.vel[i*3+1] < -1.2) {
        this.pos[i*3+1] = this.floor[i];
        this.vel[i*3+1] *= -.34;
        this.vel[i*3] *= .6; this.vel[i*3+2] *= .6;
      } else if (y < this.floor[i]) { this.pos[i * 3 + 1] = this.floor[i]; this.vel[i * 3 + 1] = 0; this.vel[i * 3] *= 0.8; this.vel[i * 3 + 2] *= 0.8; this.spin[i] *= 0.9; }
      else this.pos[i * 3 + 1] = y;
      this.pos[i * 3 + 2] += (this.vel[i * 3 + 2] + fz) * dt;
      this.rot[i] += this.spin[i] * dt;
      this.size[i] = this.baseSize[i] * (1 + this.grow[i] * age);
      // a quick fade-in (smoke never pops), a lingering fade-out, and a hot flicker on the additive sparks
      const fadeIn = this.smoke ? Math.min(1, age / 0.15) : vapor ? Math.min(1, age / 0.075) : 1;
      const flick = this.smoke || vapor ? 1 : 0.8 + 0.2 * Math.sin(this.seed[i] * 7 + age * 30);
      const a = this.death ? k : this.base[i * 4 + 3] * Math.pow(k, this.smoke ? 1 : 0.7) * fadeIn * flick;
      this.col[i * 4] = this.base[i * 4]; this.col[i * 4 + 1] = this.base[i * 4 + 1]; this.col[i * 4 + 2] = this.base[i * 4 + 2]; this.col[i * 4 + 3] = a;
    }
    this.geo.setDrawRange(0, this.count);
    this.points.visible = this.count > 0;
    if (!this.count) return;
    for (const name in this.geo.attributes) {
      const at = this.geo.getAttribute(name) as THREE.BufferAttribute;
      at.clearUpdateRanges();
      at.addUpdateRange(0, this.count * at.itemSize);
      at.needsUpdate = true;
    }
  }

  clear() { this.count = 0; this.geo.setDrawRange(0, 0); this.points.visible = false; }
}

let pools: Record<ParticleKind, Pool> | null = null;
const getPools = () => pools ??= {
  filament: new Pool('filament', softGlowTex),
  plasma: new Pool('plasma', softGlowTex),
  streak: new Pool('streak', softGlowTex),
  glow: new Pool('glow', softGlowTex), ember: new Pool('ember', emberTex),
  petal: new Pool('petal', petalSpriteTex), smoke: new Pool('smoke', smokeTex), vapor: new Pool('vapor', vaporTex),
  flame: new Pool('flame', flameGlyphTex),
  deathGlyph: new Pool('deathGlyph', null),
  jinGlyph: new Pool('jinGlyph', jinAuraGlyphTex),
};

const _c1 = new THREE.Color(), _c2 = new THREE.Color();
/** throws `n` pooled particles of one kind from `pos` (same feel as fx.ts burst, with far more control) */
export function spray(kind: ParticleKind, pos: THREE.Vector3, color: THREE.ColorRepresentation, n: number, speed: number, size: number, o: SprayOpts = {}) {
  _c1.set(color);
  if (o.color2 !== undefined) _c2.set(o.color2);
  getPools()[kind].spawn(pos, _c1, o.color2 !== undefined ? _c2 : null, n, speed, size, o);
}

/** Fast fragments followed by a slower cloud of elemental pixels. */
export function enemyDeathBurst(center: THREE.Vector3, scale: number, big: boolean, element: DeathElement) {
  const ink = deathElements[element];
  const spread = THREE.MathUtils.clamp(Math.sqrt(scale), .9, 1.6);
  spray('deathGlyph', center, ink.base, big ? 92 : 58, 10 * spread, .24, {
    color2: ink.bright, jitter: .32 * spread, life: 1.05, lift: -.32, gravity: 4, drag: .961, flutter: .32,
  });
  spray('deathGlyph', center, ink.base, big ? 54 : 32, 4.2 * spread, .19, {
    color2: ink.mid, jitter: .46 * spread, life: 1.58, gravity: ink.driftGravity, drag: .967, flutter: ink.flutter * .5,
  });
}

export function updateParticles(dt: number) {
  if (!pools) return;
  for (const [kind, p] of Object.entries(pools)) if (kind !== 'jinGlyph') p.update(dt);
}

/** The title animates this aura while gameplay particles are paused. */
export function updateJinAuraGlyphs(dt: number, visible: boolean) {
  const aura = pools?.jinGlyph;
  if (!aura) return;
  if (visible) aura.update(dt);
  else if (aura.count) aura.clear();
}

export function clearParticles() {
  if (!pools) return;
  for (const p of Object.values(pools)) p.clear();
}

// Compile against the real attributes (in particular the four-channel color).
export function hitParticles() {
  const p = getPools();
  return [p.streak.points, p.ember.points, p.smoke.points, p.glow.points, p.flame.points];
}
