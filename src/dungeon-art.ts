// High-resolution procedural PBR textures (albedo + bump + roughness), real animated GLSL fire torches
// with flickering dynamic path lighting, and detailed architectural / cavern prop kits for the dungeons.
import * as THREE from 'three';
import { M, CLS, tagMat } from './materials';
import { surfaceMaterial } from './surfaces';

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  linear = false
) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  if (!linear) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------ High-Res 512x512 Procedural PBR Texture Sets

function buildCastleWallPBR(seed: number) {
  const draw = (ctx: CanvasRenderingContext2D, s: number, mode: 'albedo' | 'bump' | 'rough') => {
    const r = seeded(seed);
    ctx.fillStyle = mode === 'bump' ? '#181818' : mode === 'rough' ? '#f0f0f0' : '#101118';
    ctx.fillRect(0, 0, s, s);

    const rows = 8;
    const rowH = s / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rowH;
      const cols = row % 3 === 0 ? 5 : 4;
      const offset = (row % 2) * (s / cols) * 0.48;
      for (let col = -1; col <= cols; col++) {
        const w = (s / cols) * (0.86 + r() * 0.24);
        const x = col * (s / cols) + offset;
        const pad = 4.2;
        const bw = Math.max(12, w - pad * 2);
        const bh = rowH - pad * 2;
        const v = 0.70 + r() * 0.48;
        const warm = (r() - 0.5) * 14;

        if (mode === 'bump') {
          const g = Math.round(138 + r() * 92);
          ctx.fillStyle = `rgb(${g},${g},${g})`;
        } else if (mode === 'rough') {
          const rg = Math.round(185 + r() * 58);
          ctx.fillStyle = `rgb(${rg},${rg},${rg})`;
        } else {
          const cr = Math.min(255, Math.max(0, Math.round(82 * v + warm)));
          const cg = Math.min(255, Math.max(0, Math.round(86 * v + warm * 0.4)));
          const cb = Math.min(255, Math.max(0, Math.round(104 * v - warm * 0.3)));
          ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        }
        ctx.fillRect(x + pad, y + pad, bw, bh);

        // Chiseled stone bevels (top/left catch light, bottom/right recess)
        ctx.fillStyle = mode === 'bump' ? 'rgba(255,255,255,0.28)' : mode === 'rough' ? 'rgba(120,120,120,0.2)' : 'rgba(220,230,255,0.12)';
        ctx.fillRect(x + pad, y + pad, bw, 4);
        ctx.fillRect(x + pad, y + pad, 3.5, bh);
        ctx.fillStyle = mode === 'bump' ? 'rgba(0,0,0,0.42)' : mode === 'rough' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.34)';
        ctx.fillRect(x + pad, y + pad + bh - 4.5, bw, 4.5);
        ctx.fillRect(x + pad + bw - 3.5, y + pad, 3.5, bh);

        // Fine chisel striations across the block face
        for (let k = 0; k < 4; k++) {
          const sy = y + pad + 8 + r() * (bh - 16);
          ctx.strokeStyle = mode === 'bump' ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.08)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x + pad + 4, sy);
          ctx.lineTo(x + pad + bw - 4, sy + (r() - 0.5) * 4);
          ctx.stroke();
        }

        // Fractures / cracks
        if (r() < 0.38) {
          ctx.strokeStyle = mode === 'bump' ? 'rgba(10,10,10,0.75)' : mode === 'rough' ? '#ffffff' : 'rgba(8,9,14,0.62)';
          ctx.lineWidth = 1.8;
          let cx = x + pad + r() * bw, cy = y + pad + r() * bh;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let seg = 0; seg < 3; seg++) {
            cx += (r() - 0.5) * 26;
            cy += (r() - 0.5) * 20;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }

        // Creeping damp moss in lower crevices
        if (mode === 'albedo' && r() < 0.34) {
          const mx = x + pad + r() * bw;
          const my = y + pad + bh - 3 - r() * 12;
          const grad = ctx.createRadialGradient(mx, my, 2, mx, my, 16 + r() * 14);
          grad.addColorStop(0, 'rgba(32, 74, 42, 0.72)');
          grad.addColorStop(0.6, 'rgba(24, 54, 34, 0.38)');
          grad.addColorStop(1, 'rgba(20, 44, 28, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(mx - 32, my - 20, 64, 40);
        }
      }
    }

    // Vertical damp water staining streaks (glossy in roughness map!)
    for (let i = 0; i < 14; i++) {
      const sx = r() * s, sw = 10 + r() * 24;
      const g = ctx.createLinearGradient(0, 0, 0, s);
      if (mode === 'rough') {
        g.addColorStop(0, 'rgba(60,60,60,0.45)');
        g.addColorStop(1, 'rgba(60,60,60,0.0)');
      } else if (mode === 'albedo') {
        g.addColorStop(0, 'rgba(8,12,18,0.28)');
        g.addColorStop(1, 'rgba(8,12,18,0.0)');
      } else {
        continue;
      }
      ctx.fillStyle = g;
      ctx.fillRect(sx, 0, sw, s);
    }

    // Fine mineral speckle grain
    for (let i = 0; i < 1400; i++) {
      const gx = r() * s, gy = r() * s, bright = r() < 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${bright},${bright},${bright},${mode === 'bump' ? 0.09 : 0.05})`;
      ctx.fillRect(gx, gy, 2, 2);
    }
  };
  return {
    map: makeTex(512, (ctx, s) => draw(ctx, s, 'albedo'), 1, 1, false),
    bump: makeTex(512, (ctx, s) => draw(ctx, s, 'bump'), 1, 1, true),
    rough: makeTex(512, (ctx, s) => draw(ctx, s, 'rough'), 1, 1, true)
  };
}

function buildFlagstoneFloorPBR(seed: number) {
  const draw = (ctx: CanvasRenderingContext2D, s: number, mode: 'albedo' | 'bump' | 'rough') => {
    const r = seeded(seed);
    ctx.fillStyle = mode === 'bump' ? '#161616' : mode === 'rough' ? '#f2f2f2' : '#0d0e14';
    ctx.fillRect(0, 0, s, s);

    const grid = 4, step = s / grid;
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
      const x = i * step + (j % 2) * (step * 0.25) - step * 0.12;
      const y = j * step;
      const pad = 4.5;
      const w = step - pad * 2, h = step - pad * 2;
      const v = 0.72 + r() * 0.42;
      if (mode === 'bump') {
        const g = Math.round(145 + r() * 75);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
      } else if (mode === 'rough') {
        const rg = Math.round(160 + r() * 68);
        ctx.fillStyle = `rgb(${rg},${rg},${rg})`;
      } else {
        ctx.fillStyle = `rgb(${Math.round(68 * v)},${Math.round(72 * v)},${Math.round(88 * v)})`;
      }
      ctx.fillRect(x + pad, y + pad, w, h);
      // Worn stone rim
      ctx.strokeStyle = mode === 'bump' ? 'rgba(255,255,255,0.22)' : 'rgba(200,215,245,0.09)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + pad + 2, y + pad + 2, w - 4, h - 4);
      // Subtle damp sheen puddles so torchlight reflects off the stone floor
      if (r() < 0.35) {
        const px = x + pad + r() * w, py = y + pad + r() * h, pr = 18 + r() * 28;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, pr);
        if (mode === 'rough') {
          grad.addColorStop(0, 'rgba(45,45,45,0.75)');
          grad.addColorStop(1, 'rgba(45,45,45,0)');
        } else if (mode === 'albedo') {
          grad.addColorStop(0, 'rgba(18,24,36,0.28)');
          grad.addColorStop(1, 'rgba(18,24,36,0)');
        } else {
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
    for (let i = 0; i < 1200; i++) {
      const gx = r() * s, gy = r() * s, shade = r() < 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${mode === 'bump' ? 0.08 : 0.04})`;
      ctx.fillRect(gx, gy, 2, 2);
    }
  };
  return {
    map: makeTex(512, (ctx, s) => draw(ctx, s, 'albedo'), 1, 1, false),
    bump: makeTex(512, (ctx, s) => draw(ctx, s, 'bump'), 1, 1, true),
    rough: makeTex(512, (ctx, s) => draw(ctx, s, 'rough'), 1, 1, true)
  };
}

function buildCaveRockPBR(seed: number) {
  const draw = (ctx: CanvasRenderingContext2D, s: number, mode: 'albedo' | 'bump' | 'rough') => {
    const r = seeded(seed);
    ctx.fillStyle = mode === 'bump' ? '#686868' : mode === 'rough' ? '#d8d8d8' : '#242232';
    ctx.fillRect(0, 0, s, s);
    // Layered geological basalt strata
    for (let i = 0; i < 24; i++) {
      const y = (i / 24) * s;
      const h = 14 + r() * 34;
      const v = 0.68 + r() * 0.56;
      ctx.fillStyle = mode === 'bump'
        ? `rgb(${Math.round(70 + r() * 140)},${Math.round(70 + r() * 140)},${Math.round(70 + r() * 140)})`
        : mode === 'rough'
          ? `rgb(${Math.round(170 + r() * 75)},${Math.round(170 + r() * 75)},${Math.round(170 + r() * 75)})`
          : `rgb(${Math.round(48 * v)},${Math.round(45 * v)},${Math.round(64 * v)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 32) ctx.lineTo(x, y + (r() - 0.5) * 16);
      ctx.lineTo(s, y + h);
      ctx.lineTo(0, y + h);
      ctx.closePath();
      ctx.fill();
    }
    // Deep fractures
    for (let i = 0; i < 65; i++) {
      const x = r() * s, y = r() * s;
      ctx.strokeStyle = mode === 'bump' ? 'rgba(12,12,12,0.75)' : mode === 'rough' ? '#ffffff' : 'rgba(8,6,14,0.62)';
      ctx.lineWidth = 1.6 + r() * 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 72, y + (r() - 0.5) * 44);
      ctx.stroke();
    }
    // Sparkling mineral crystal veins in cave walls (glossy in roughness!)
    for (let i = 0; i < 42; i++) {
      const x = r() * s, y = r() * s, w = 4 + r() * 9, h = 2 + r() * 5;
      if (mode === 'albedo') {
        ctx.fillStyle = r() < 0.5 ? 'rgba(92, 232, 255, 0.24)' : 'rgba(186, 108, 255, 0.24)';
        ctx.fillRect(x, y, w, h);
      } else if (mode === 'rough') {
        ctx.fillStyle = 'rgba(40,40,40,0.8)';
        ctx.fillRect(x, y, w, h);
      }
    }
  };
  return {
    map: makeTex(512, (ctx, s) => draw(ctx, s, 'albedo'), 1, 1, false),
    bump: makeTex(512, (ctx, s) => draw(ctx, s, 'bump'), 1, 1, true),
    rough: makeTex(512, (ctx, s) => draw(ctx, s, 'rough'), 1, 1, true)
  };
}

function buildObsidianTilePBR() {
  const draw = (ctx: CanvasRenderingContext2D, s: number, mode: 'albedo' | 'bump' | 'rough') => {
    const r = seeded(9091);
    ctx.fillStyle = mode === 'bump' ? '#181818' : mode === 'rough' ? '#d0d0d0' : '#0c0916';
    ctx.fillRect(0, 0, s, s);
    const n = 4, step = s / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * step, y = j * step, v = 0.78 + r() * 0.36;
      ctx.fillStyle = mode === 'bump'
        ? `rgb(${Math.round(165 + r() * 55)},${Math.round(165 + r() * 55)},${Math.round(165 + r() * 55)})`
        : mode === 'rough'
          ? `rgb(${Math.round(85 + r() * 45)},${Math.round(85 + r() * 45)},${Math.round(85 + r() * 45)})`
          : `rgb(${Math.round(30 * v)},${Math.round(23 * v)},${Math.round(46 * v)})`;
      ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
      // Carved ornate border & inner diamond filigree
      ctx.strokeStyle = mode === 'bump' ? '#505050' : mode === 'rough' ? '#505050' : 'rgba(182, 114, 255, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x + 12, y + 12, step - 24, step - 24);
      ctx.strokeStyle = mode === 'bump' ? '#707070' : mode === 'rough' ? '#303030' : 'rgba(232, 186, 92, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y + 20);
      ctx.lineTo(x + step - 20, y + step / 2);
      ctx.lineTo(x + step / 2, y + step - 20);
      ctx.lineTo(x + 20, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  };
  return {
    map: makeTex(512, (ctx, s) => draw(ctx, s, 'albedo'), 1, 1, false),
    bump: makeTex(512, (ctx, s) => draw(ctx, s, 'bump'), 1, 1, true),
    rough: makeTex(512, (ctx, s) => draw(ctx, s, 'rough'), 1, 1, true)
  };
}

function buildCarpetTex() {
  return makeTex(256, (ctx, s) => {
    ctx.fillStyle = '#62101c';
    ctx.fillRect(0, 0, s, s);
    // Double gold brocade border
    ctx.fillStyle = '#d4a644';
    ctx.fillRect(10, 0, 8, s); ctx.fillRect(s - 18, 0, 8, s);
    ctx.fillStyle = '#380810';
    ctx.fillRect(22, 0, 5, s); ctx.fillRect(s - 27, 0, 5, s);
    ctx.fillStyle = '#a87d2c';
    ctx.fillRect(30, 0, 3, s); ctx.fillRect(s - 33, 0, 3, s);
    // Repeating feudal damask diamond pattern
    ctx.strokeStyle = 'rgba(226, 182, 86, 0.45)';
    ctx.lineWidth = 2.4;
    for (let y = 0; y < s; y += 48) {
      ctx.beginPath();
      ctx.moveTo(s / 2, y + 6);
      ctx.lineTo(s / 2 + 34, y + 24);
      ctx.lineTo(s / 2, y + 42);
      ctx.lineTo(s / 2 - 34, y + 24);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(232, 190, 96, 0.22)';
      ctx.beginPath();
      ctx.arc(s / 2, y + 24, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1, 4, false);
}

const castleWallTex = buildCastleWallPBR(401);
const castleFloorTex = buildFlagstoneFloorPBR(409);
const caveTex = buildCaveRockPBR(523);
const obsidianTex = buildObsidianTilePBR();
const carpetTex = buildCarpetTex();

export const DM = {
  stoneFloor: tagMat(M(0x949cb2, { map: castleFloorTex.map, bumpMap: castleFloorTex.bump, bumpScale: 0.11, roughnessMap: castleFloorTex.rough, roughness: 0.9, metalness: 0.08 }), CLS.ground),
  kuroFloor: tagMat(surfaceMaterial(M(0x535962, { roughness: 0.92 }), 'wornPaving'), CLS.ground),
  caveFloor: tagMat(M(0x84809c, { map: caveTex.map, bumpMap: caveTex.bump, bumpScale: 0.16, roughnessMap: caveTex.rough, roughness: 0.95, flatShading: true }), CLS.ground),
  bossFloor: tagMat(M(0xa494c4, { map: obsidianTex.map, bumpMap: obsidianTex.bump, bumpScale: 0.09, roughnessMap: obsidianTex.rough, roughness: 0.62, metalness: 0.28 }), CLS.ground),
  castleWall: tagMat(M(0x9aa2b8, { map: castleWallTex.map, bumpMap: castleWallTex.bump, bumpScale: 0.15, roughnessMap: castleWallTex.rough, roughness: 0.92 }), CLS.ground),
  castleTrim: tagMat(M(0x323646, { bumpMap: castleWallTex.bump, bumpScale: 0.06, roughness: 0.72, metalness: 0.16 }), CLS.ground),
  obsidian: tagMat(M(0x1b172c, { bumpMap: obsidianTex.bump, bumpScale: 0.05, roughness: 0.34, metalness: 0.42 }), CLS.ground),
  caveRock: tagMat(M(0x827e9a, { map: caveTex.map, bumpMap: caveTex.bump, bumpScale: 0.20, roughnessMap: caveTex.rough, roughness: 0.96, flatShading: true }), CLS.ground),
  carpet: tagMat(M(0xdcc4c4, { map: carpetTex, roughness: 0.9 }), CLS.wood),
  kuroCarpet: tagMat(M(0xab8383, { map: carpetTex, roughness: 0.96 }), CLS.wood),
  bannerRed: tagMat(M(0x8e1922, { roughness: 0.88, side: THREE.DoubleSide }), CLS.wood),
  bannerViolet: tagMat(M(0x4a1d78, { roughness: 0.88, side: THREE.DoubleSide }), CLS.wood),
  wood: tagMat(M(0x4a3122, { roughness: 0.9 }), CLS.wood),
  iron: tagMat(M(0x2d303a, { metalness: 0.82, roughness: 0.34 }), CLS.wood),
  steel: tagMat(M(0xa6b0c4, { metalness: 0.88, roughness: 0.22 }), CLS.light),
  bone: tagMat(M(0xcfc6b2, { roughness: 0.78 }), CLS.wood),
  gold: tagMat(M(0xffcf5c, { emissive: 0x996814, emissiveIntensity: 0.85, metalness: 0.84, roughness: 0.22 }), CLS.light),
  coals: tagMat(M(0x3a0c04, { emissive: 0xff4a0a, emissiveIntensity: 1.9, roughness: 0.9 }), CLS.light),
  violetCoals: tagMat(M(0x200836, { emissive: 0x9e30ff, emissiveIntensity: 1.9, roughness: 0.9 }), CLS.light),
  crystalCyan: tagMat(new THREE.MeshPhysicalMaterial({ color: 0x52eeff, emissive: 0x16a4d6, emissiveIntensity: 1.55, roughness: 0.10, metalness: 0.22, clearcoat: 1, flatShading: true }), CLS.light),
  crystalViolet: tagMat(new THREE.MeshPhysicalMaterial({ color: 0xbe6aff, emissive: 0x6f24cf, emissiveIntensity: 1.55, roughness: 0.10, metalness: 0.22, clearcoat: 1, flatShading: true }), CLS.light),
  glowPool: tagMat(new THREE.MeshBasicMaterial({ color: 0x26d8f2, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.water),
  web: tagMat(new THREE.MeshBasicMaterial({ color: 0xd8dce8, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }), CLS.fx),
  chasm: tagMat(M(0x05040b, { roughness: 1 }), CLS.ground)
};

// ------------------------------------------------------------ Real Animated Volumetric GLSL Fire System

const fireTimeUniform = { value: 0 };

function createFireShaderMat(violet: boolean): THREE.ShaderMaterial {
  const cCore = violet ? new THREE.Color(0xf6e8ff) : new THREE.Color(0xfff6cc);
  const cMid = violet ? new THREE.Color(0xc855ff) : new THREE.Color(0xff9a1a);
  const cOuter = violet ? new THREE.Color(0x4b0d96) : new THREE.Color(0xb81a04);

  return tagMat(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: fireTimeUniform,
      uCore: { value: cCore },
      uMid: { value: cMid },
      uOuter: { value: cOuter }
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = wp.x * 0.31 + wp.z * 0.47;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vSeed;
      uniform float uTime;
      uniform vec3 uCore, uMid, uOuter;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float t = uTime * 3.4 + vSeed;
        // Organic horizontal sway that grows toward the flame tip
        float sway = sin(t * 2.1 + vUv.y * 4.5) * 0.14 * vUv.y;
        float x = (vUv.x - 0.5) * 2.0 - sway;
        float y = vUv.y;

        // Tapered flame teardrop silhouette
        float width = mix(0.82, 0.08, pow(y, 0.78));
        float dist = abs(x) / max(0.05, width);

        // Scrolling turbulent upward fire tongues
        float n = fbm(vec2(x * 2.4 + vSeed, y * 3.6 - t));
        float n2 = fbm(vec2(x * 4.8 - vSeed, y * 5.8 - t * 1.45));
        float shape = (1.0 - dist) + (n * 0.62 + n2 * 0.28 - 0.38) * (0.4 + y * 0.9);
        shape *= smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.22, y);

        float alpha = smoothstep(0.14, 0.62, shape);
        if (alpha < 0.02) discard;

        // Multi-stop blackbody fire color ramp (white-hot base -> gold/mid -> crimson/violet tips)
        vec3 col = mix(uOuter, uMid, smoothstep(0.16, 0.58, shape));
        col = mix(col, uCore, smoothstep(0.55, 0.92, shape) * (1.0 - y * 0.55));
        gl_FragColor = vec4(col * 1.45, alpha * 0.95);
      }
    `
  }), CLS.fx);
}

const FIRE_MAT_WARM = createFireShaderMat(false);
const FIRE_MAT_VIOLET = createFireShaderMat(true);

const HALO_TEX = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,220,140,0.85)');
  g.addColorStop(0.4, 'rgba(255,120,30,0.35)');
  g.addColorStop(1, 'rgba(255,60,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const HALO_MAT_WARM = tagMat(new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xffa040, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx);
const HALO_MAT_VIOLET = tagMat(new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xb85cff, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.fx);

const EMBER_GEO = new THREE.OctahedronGeometry(0.045, 0);
const EMBER_MAT_WARM = tagMat(M(0xffdc78, { emissive: 0xff8c18, emissiveIntensity: 3.0 }), CLS.light);
const EMBER_MAT_VIOLET = tagMat(M(0xf0c8ff, { emissive: 0xb84aff, emissiveIntensity: 3.0 }), CLS.light);

interface FireEmber {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  speed: number;
  radius: number;
}
const activeEmbers: FireEmber[] = [];

/** Clear tracked ember animation references when rebuilding dungeon geometry. */
export function resetDungeonFire() {
  activeEmbers.length = 0;
}

/** Per-frame animation for all volumetric fire shaders and rising torch embers. */
export function updateDungeonFire(time: number) {
  fireTimeUniform.value = time;
  for (let i = 0; i < activeEmbers.length; i++) {
    const e = activeEmbers[i];
    const cyc = (time * e.speed + e.phase) % 1;
    e.mesh.position.y = e.baseY + cyc * 1.15;
    e.mesh.position.x = Math.sin(time * 4.5 + e.phase * 12) * e.radius * (0.4 + cyc);
    e.mesh.position.z = Math.cos(time * 3.8 + e.phase * 9) * e.radius * (0.4 + cyc);
    const s = Math.sin(cyc * Math.PI);
    e.mesh.scale.setScalar(Math.max(0.01, s));
  }
}

/** Attaches a volumetric crossed-plane GLSL flame, soft additive halo, coal bed, and rising embers. */
function attachVolumetricFlame(parent: THREE.Object3D, yBase: number, scale: number, violet: boolean) {
  const coals = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * scale, 0), violet ? DM.violetCoals : DM.coals);
  coals.scale.set(1.1, 0.45, 1.1);
  coals.position.y = yBase;
  parent.add(coals);

  const fireMat = violet ? FIRE_MAT_VIOLET : FIRE_MAT_WARM;
  const fGeo = new THREE.PlaneGeometry(0.82 * scale, 1.25 * scale);
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.Mesh(fGeo, fireMat);
    plane.position.y = yBase + 0.56 * scale;
    plane.rotation.y = (i / 3) * Math.PI;
    parent.add(plane);
  }

  const halo = new THREE.Sprite(violet ? HALO_MAT_VIOLET : HALO_MAT_WARM);
  halo.position.y = yBase + 0.45 * scale;
  halo.scale.set(1.7 * scale, 1.7 * scale, 1);
  parent.add(halo);

  // 3 rising glowing embers per torch/brazier
  const eMat = violet ? EMBER_MAT_VIOLET : EMBER_MAT_WARM;
  for (let i = 0; i < 3; i++) {
    const em = new THREE.Mesh(EMBER_GEO, eMat);
    parent.add(em);
    activeEmbers.push({
      mesh: em,
      baseY: yBase + 0.15 * scale,
      phase: (i / 3) + Math.random() * 0.3,
      speed: 0.65 + Math.random() * 0.45,
      radius: 0.18 * scale
    });
  }
}

// ------------------------------------------------------------ Reusable Detailed Prop Builders

export interface LightSpec {
  x: number; y: number; z: number;
  color: number; intensity: number; distance: number; decay: number;
  flicker?: number;
}
export type ColliderSpec = { rect: [number, number, number, number] } | { x: number; z: number; r: number };

export function addPropBox(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  mat: THREE.Material,
  lx: number, y: number, lz: number,
  cast = true
) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(lx, y + h / 2, lz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Detailed feudal-gothic castle wall segment with stepped plinth, buttress pilasters, and crenellated cornice. */
export function buildCastleWallSeg(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  len: number, thickness: number, height: number,
  alongZ: boolean
) {
  const w = alongZ ? thickness : len;
  const d = alongZ ? len : thickness;
  // Stepped stone baseboard plinth
  addPropBox(parent, w + 0.24, 0.46, d + 0.24, DM.castleTrim, lx, y0, lz, false);
  // Main high-res weathered masonry body
  addPropBox(parent, w, height, d, DM.castleWall, lx, y0 + 0.30, lz, height > 1.8);
  // Mid horizontal stone stringcourse molding
  if (height >= 3.2) {
    addPropBox(parent, w + 0.14, 0.18, d + 0.14, DM.castleTrim, lx, y0 + height * 0.56, lz, false);
  }
  // Corbelled top cornice cap
  addPropBox(parent, w + 0.28, 0.30, d + 0.28, DM.castleTrim, lx, y0 + 0.30 + height, lz, false);

  if (height >= 3.0) {
    const bw = alongZ ? thickness + 0.48 : 0.74;
    const bd = alongZ ? 0.74 : thickness + 0.48;
    addPropBox(parent, bw, height + 0.38, bd, DM.castleTrim, lx, y0, lz, true);
    const mw = alongZ ? thickness * 0.85 : len * 0.38;
    const md = alongZ ? len * 0.38 : thickness * 0.85;
    addPropBox(parent, mw, 0.56, md, DM.castleWall, lx, y0 + 0.60 + height, lz, false);
  }
}

/** Organic layered cavern rock cliff wall segment with craggy basalt outcrops. */
export function buildCaveWallSeg(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  len: number, thickness: number, height: number,
  alongZ: boolean,
  seed: number
) {
  const r = seeded(seed);
  const w = alongZ ? thickness : len;
  const d = alongZ ? len : thickness;
  addPropBox(parent, w, height * 0.86, d, DM.caveRock, lx, y0, lz, height > 1.8);
  const clusters = height > 2.2 ? 3 : 2;
  for (let i = 0; i < clusters; i++) {
    const t = (i / Math.max(1, clusters - 1) - 0.5) * (len * 0.64);
    const ox = lx + (alongZ ? (r() - 0.5) * 0.65 : t);
    const oz = lz + (alongZ ? t : (r() - 0.5) * 0.65);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), DM.caveRock);
    const rx = 1.05 + r() * 0.8;
    const ry = (height * (0.45 + r() * 0.5)) * 0.66;
    const rz = 1.05 + r() * 0.8;
    rock.scale.set(rx, ry, rz);
    rock.position.set(ox, y0 + ry * 0.74, oz);
    rock.rotation.set(r() * 0.6, r() * 3.14, r() * 0.5);
    rock.castShadow = height > 1.8;
    rock.receiveShadow = true;
    parent.add(rock);
  }
}

/** Wall-mounted wrought-iron path torch with real animated fire & warm flickering path light. */
let sootMat: THREE.MeshBasicMaterial | undefined;
function torchSoot() {
  return sootMat ??= tagMat(new THREE.MeshBasicMaterial({
    color: 0x130f12, transparent: true, opacity: 0.66, depthWrite: false,
    map: makeTex(64, (ctx, size) => {
      const cloud = ctx.createRadialGradient(size * 0.5, size * 0.74, 1, size * 0.5, size * 0.62, size * 0.49);
      cloud.addColorStop(0, 'rgba(255,255,255,0.95)');
      cloud.addColorStop(0.54, 'rgba(255,255,255,0.36)');
      cloud.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, size, size);
    })
  }), CLS.ground);
}

export function buildWallTorch(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  nx: number, nz: number,
  ox: number, oz: number,
  lights: LightSpec[],
  violet = false,
  weatheredWall = false
) {
  const g = new THREE.Group();
  const inset = weatheredWall ? 1.14 : 0.55;
  const tx = lx + nx * inset, tz = lz + nz * inset;
  g.position.set(tx, y0 + 2.15, tz);
  parent.add(g);
  if (weatheredWall) {
    const soot = new THREE.Mesh(new THREE.PlaneGeometry(0.70, 1.46), torchSoot());
    soot.name = 'kuro-torch-soot';
    soot.rotation.y = Math.atan2(nx, nz);
    soot.position.set(lx + nx * 0.986, y0 + 3.45, lz + nz * 0.986);
    parent.add(soot);
  }

  // Iron wall bracket plate & angled arm
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.55, 0.12), DM.iron);
  plate.position.set(-nx * 0.45, -0.15, -nz * 0.45);
  if (Math.abs(nx) > 0.5) plate.rotation.y = Math.PI / 2;
  g.add(plate);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.65, 6), DM.iron);
  arm.position.set(-nx * 0.22, -0.08, -nz * 0.22);
  arm.rotation.z = nx * 0.95;
  arm.rotation.x = -nz * 0.95;
  g.add(arm);

  // Torch handle & iron sconce basket
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.72, 7), DM.wood);
  handle.position.y = -0.18; g.add(handle);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.11, 0.22, 7), DM.iron);
  cup.position.y = 0.20; g.add(cup);

  // Real animated volumetric fire + embers
  attachVolumetricFlame(g, 0.30, 0.78, violet);

  lights.push({
    x: ox + tx + nx * 0.35,
    y: y0 + 2.65,
    z: oz + tz + nz * 0.35,
    color: violet ? 0xbd62ff : weatheredWall ? 0xffb45e : 0xff8c32,
    intensity: violet ? 7.8 : weatheredWall ? 11.5 : 8.5,
    distance: weatheredWall ? 13.5 : 21,
    decay: 1.28,
    flicker: 0.95
  });
}

/** Carved stone castle archway with keystone lintel, raised iron portcullis teeth, and iron sconces. */
export function buildStoneArchway(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  span: number, alongZ: boolean,
  obsidian = false
) {
  const g = new THREE.Group();
  g.position.set(lx, y0, lz);
  if (alongZ) g.rotation.y = Math.PI / 2;
  parent.add(g);

  const mainMat = obsidian ? DM.obsidian : DM.castleWall;
  const trimMat = obsidian ? DM.gold : DM.castleTrim;
  const half = span / 2;
  const H = 4.6;

  for (const sx of [-1, 1]) {
    addPropBox(g, 1.05, 0.52, 1.45, trimMat, sx * half, 0, 0, false);
    addPropBox(g, 0.82, H, 1.22, mainMat, sx * half, 0.45, 0, true);
    addPropBox(g, 1.12, 0.42, 1.5, trimMat, sx * half, H + 0.35, 0, true);
  }
  addPropBox(g, span + 1.5, 0.90, 1.42, mainMat, 0, H + 0.65, 0, true);
  addPropBox(g, 0.96, 1.22, 1.62, trimMat, 0, H + 0.50, 0, true);
  const bars = Math.max(4, Math.floor(span * 1.4));
  for (let i = 0; i < bars; i++) {
    const bx = -half + 0.65 + (i / Math.max(1, bars - 1)) * (span - 1.3);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.08, 6), DM.iron);
    bar.position.set(bx, H + 0.25, 0); g.add(bar);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.30, 4), DM.iron);
    tip.rotation.x = Math.PI; tip.position.set(bx, H - 0.36, 0); g.add(tip);
  }
}

/** Ornate iron brazier stand with glowing embers, real animated volumetric fire, and flickering light. */
export function buildBrazier(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  ox: number, oz: number,
  lights: LightSpec[],
  violet = false
) {
  const g = new THREE.Group();
  g.position.set(lx, y0, lz);
  parent.add(g);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.50, 0.34, 8), DM.castleTrim);
  base.position.y = 0.17; g.add(base);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 1.12, 7), DM.iron);
  stem.position.y = 0.86; g.add(stem);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.24, 0.36, 8), DM.iron);
  bowl.position.y = 1.48; g.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 12), DM.iron);
  rim.rotation.x = Math.PI / 2; rim.position.y = 1.66; g.add(rim);

  // Real animated volumetric fire + rising embers
  attachVolumetricFlame(g, 1.66, 1.05, violet);

  lights.push({
    x: ox + lx,
    y: y0 + 2.45,
    z: oz + lz,
    color: violet ? 0xc060ff : 0xff8a2c,
    intensity: violet ? 9.2 : 9.8,
    distance: 23,
    decay: 1.25,
    flicker: 0.95
  });
}

/** Faceted crystal spire cluster with dark rock cradle. */
export function buildCrystalSpire(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  ox: number, oz: number,
  lights: LightSpec[],
  cyan = true,
  scale = 1,
  withLight = true
) {
  const g = new THREE.Group();
  g.position.set(lx, y0, lz);
  parent.add(g);

  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * scale, 0), DM.caveRock);
  rock.scale.set(1.2, 0.55, 1.1); rock.position.y = 0.2 * scale; g.add(rock);

  const mat = cyan ? DM.crystalCyan : DM.crystalViolet;
  const shards: [number, number, number, number, number, number][] = [
    [0, 1.25, 0, 0.30, 2.5, 0.08],
    [0.38, 0.85, 0.22, 0.22, 1.7, -0.28],
    [-0.35, 0.75, -0.20, 0.19, 1.5, 0.30],
    [0.16, 0.58, -0.36, 0.16, 1.2, 0.22],
    [-0.22, 0.52, 0.34, 0.14, 1.0, -0.24]
  ];
  for (const [cx, cy, cz, r, h, tilt] of shards) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r * scale, h * scale, 5), mat);
    m.position.set(cx * scale, cy * scale, cz * scale);
    m.rotation.set(tilt, cx * 5, -tilt * 0.85);
    g.add(m);
  }
  if (withLight) {
    lights.push({
      x: ox + lx, y: y0 + 1.7 * scale, z: oz + lz,
      color: cyan ? 0x4aeaff : 0xb45cff,
      intensity: 6.4, distance: 18, decay: 1.35, flicker: 0.2
    });
  }
}

/** Fluted stone/obsidian fortress column with stepped base, iron collar rings, and capital. */
export function buildColumn(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  ox: number, oz: number,
  colliders: ColliderSpec[],
  h: number, r: number,
  obsidian = false
) {
  const mat = obsidian ? DM.obsidian : DM.castleWall;
  const trim = obsidian ? DM.gold : DM.castleTrim;
  addPropBox(parent, r * 2.6, 0.44, r * 2.6, DM.castleTrim, lx, y0, lz, false);
  addPropBox(parent, r * 2.15, 0.32, r * 2.15, trim, lx, y0 + 0.44, lz, false);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 1.0, h, 8), mat);
  shaft.position.set(lx, y0 + 0.76 + h / 2, lz);
  shaft.castShadow = shaft.receiveShadow = true;
  parent.add(shaft);
  // Decorative forged iron / gold collar band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.22, 8), obsidian ? DM.gold : DM.iron);
  band.position.set(lx, y0 + 0.76 + h * 0.55, lz);
  parent.add(band);
  addPropBox(parent, r * 2.5, 0.44, r * 2.5, DM.castleTrim, lx, y0 + 0.76 + h, lz, true);
  colliders.push({ x: ox + lx, z: oz + lz, r: r * 1.2 });
}

/** Carved stone sarcophagus for crypts & dungeons. */
export function buildSarcophagus(
  parent: THREE.Object3D,
  lx: number, y0: number, lz: number,
  ry: number,
  ox: number, oz: number,
  colliders: ColliderSpec[]
) {
  const g = new THREE.Group();
  g.position.set(lx, y0, lz);
  g.rotation.y = ry;
  parent.add(g);
  addPropBox(g, 1.55, 0.25, 2.75, DM.castleTrim, 0, 0, 0, false);
  addPropBox(g, 1.32, 0.72, 2.48, DM.castleWall, 0, 0.25, 0, true);
  addPropBox(g, 1.44, 0.20, 2.60, DM.castleTrim, 0, 0.97, 0, true);
  addPropBox(g, 0.22, 0.06, 1.3, DM.gold, 0, 1.17, 0, false);
  addPropBox(g, 0.75, 0.06, 0.22, DM.gold, 0, 1.17, -0.35, false);
  colliders.push({ x: ox + lx, z: oz + lz, r: 1.25 });
}

/** Hanging feudal war banner on a vertical pole. */
export function buildBannerStand(parent: THREE.Object3D, lx: number, y0: number, lz: number, ry: number, violet = false) {
  const g = new THREE.Group();
  g.position.set(lx, y0, lz);
  g.rotation.y = ry;
  parent.add(g);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.8, 6), DM.iron);
  pole.position.y = 1.9; g.add(pole);
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 6), DM.gold);
  cross.rotation.z = Math.PI / 2; cross.position.y = 3.55; g.add(cross);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.35), violet ? DM.bannerViolet : DM.bannerRed);
  cloth.position.set(0, 2.32, 0.06); g.add(cloth);
  const crest = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 12), DM.gold);
  crest.position.set(0, 2.55, 0.08); g.add(crest);
}

/** Medieval-feudal weapon rack for the Abandoned Armory. */
export function buildWeaponRack(parent: THREE.Object3D, lx: number, y0: number, lz: number, ry: number) {
  const g = new THREE.Group();
  g.position.set(lx, y0, lz);
  g.rotation.y = ry;
  parent.add(g);
  for (const sx of [-0.85, 0.85]) addPropBox(g, 0.14, 1.6, 0.55, DM.wood, sx, 0, 0, true);
  addPropBox(g, 1.9, 0.12, 0.14, DM.wood, 0, 0.45, 0, false);
  addPropBox(g, 1.9, 0.12, 0.14, DM.wood, 0, 1.28, 0, false);
  for (let i = 0; i < 4; i++) {
    const x = -0.58 + i * 0.38;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 6), DM.wood);
    shaft.position.set(x, 1.0, 0.04); shaft.rotation.x = 0.08; g.add(shaft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.02), DM.steel);
    blade.position.set(x, 1.85, 0.08); g.add(blade);
  }
}

/** Glowing subterranean crystal/mana pool in cave chambers. */
export function buildGlowingPool(parent: THREE.Object3D, lx: number, y0: number, lz: number, rx: number, rz: number) {
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 24), DM.glowPool);
  pool.rotation.x = -Math.PI / 2;
  pool.scale.set(rx, rz, 1);
  pool.position.set(lx, y0 + 0.05, lz);
  parent.add(pool);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.12, 0), DM.caveRock);
    p.position.set(lx + Math.cos(a) * rx * 1.02, y0 + 0.12, lz + Math.sin(a) * rz * 1.02);
    p.scale.set(1.2, 0.55, 1.1);
    parent.add(p);
  }
}

/** Cobweb drapes for the Spider Nest cavern. */
export function buildCobweb(parent: THREE.Object3D, lx: number, y0: number, lz: number, ry: number, scale = 1.6) {
  const web = new THREE.Mesh(new THREE.CircleGeometry(scale, 7, 0, Math.PI * 0.65), DM.web);
  web.position.set(lx, y0 + scale * 0.72, lz);
  web.rotation.y = ry;
  parent.add(web);
}
