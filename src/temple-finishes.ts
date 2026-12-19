import * as THREE from 'three';
import { braidedSilkPBR, forgedMetalPBR } from './class-armor';
import { seeded, type TemplePlace } from './map';
import { CLS, M, tagMat } from './materials';
import { detailedSurfaces, surfaceMaterial } from './surfaces';
import { TECHNIQUES } from './techniques';
import { drawEmblem } from './emblem';

const tau = Math.PI * 2;
function canvas(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return c.getContext('2d')!;
}
function texture(ctx: CanvasRenderingContext2D) {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function circle(ctx: CanvasRenderingContext2D, r: number, width: number, ink: string) {
  ctx.beginPath(); ctx.arc(0, 0, r, 0, tau);
  ctx.strokeStyle = ink; ctx.lineWidth = width; ctx.stroke();
}

// In the text view the wood ramp replaces alternate rows with plank strokes.
// Isolate the light silk and brass details so their glyphs retain the drawing.
function inlay(mat: THREE.MeshStandardMaterial, cls: number) {
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uTempleDetail = detailedSurfaces;
    shader.fragmentShader = `#define PIXEL_CLS
      float pixelCls = 0.0;
      uniform float uTempleDetail;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (uTempleDetail < 0.5) {
        float gold = smoothstep(0.105, 0.26, diffuseColor.r);
        outgoingLight *= 0.38;
        if (gold > 0.4) {
          pixelCls = ${CLS.light.toFixed(1)};
          outgoingLight = mix(outgoingLight, vec3(0.16, 0.066, 0.014), gold);
        }
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key + '|templeInlay' + cls;
  return tagMat(mat, cls);
}

export function lanternPaper() {
  const c = canvas(128, 128);
  const glow = c.createRadialGradient(64, 65, 4, 64, 64, 86);
  glow.addColorStop(0, '#ffeda3'); glow.addColorStop(.55, '#ffa241'); glow.addColorStop(1, '#9e3110');
  c.fillStyle = glow; c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#5e230d36';
  for (let y = 0; y < 128; y += 8) c.fillRect(0, y, 128, 1);
  const map = texture(c);
  return tagMat(M(0x93532b, { map, emissiveMap: map, emissive: 0xffb866, emissiveIntensity: 2.4 }), CLS.light);
}

// One shared relief map in local metres. The centre of the stone lotus is the guardian spawn.
export function templePaving() {
  const rnd = seeded(1102), scale = 72;
  const c = canvas(19 * scale, 30 * scale);
  c.scale(scale, scale); c.translate(9.5, 21);
  c.fillStyle = '#29292a'; c.fillRect(-9.5, -21, 19, 30);
  const brass = '#b8935a', dark = '#292626';
  function stone(p: Path2D, base: number) {
    const v = Math.floor(base + rnd() * 25);
    c.fillStyle = `rgb(${v - 4},${v},${v + 4})`; c.fill(p);
    c.strokeStyle = '#151619'; c.lineWidth = .031; c.stroke(p);
    c.save(); c.clip(p);
    c.translate(.014, .024); c.strokeStyle = '#b6ada277'; c.lineWidth = .035; c.stroke(p);
    c.restore();
  }
  // Chipped edges, staggered joints and a darker margin along the processional path.
  for (let row = -21; row < 9; row++) {
    for (let x = -10 - rnd(); x < 9.5;) {
      const w = 1.04 + rnd() * .88;
      const p = new Path2D();
      for (const [u, v] of [[0, 0], [w, 0], [w, 1], [0, 1]]) {
        const sx = u ? -1 : 1, sy = v ? -1 : 1;
        const a = x + u, b = row + v;
        const chip = .035 + rnd() ** 4 * .15;
        const h = a + sx * chip, k = b + sy * chip;
        if (sx === sy) { p.lineTo(a, k); p.lineTo(h, b); }
        else { p.lineTo(h, b); p.lineTo(a, k); }
      }
      p.closePath();
      stone(p, Math.abs(x + w / 2) < 3 ? 85 : 63);
      x += w;
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 2.25;
    c.fillStyle = dark; c.fillRect(x - .15, -10, .3, 19);
    c.fillStyle = brass;
    for (const dx of [-.114, .09]) c.fillRect(x + dx, -10, .025, 19);
    for (let z = -9; z < 9; z += .45) {
      c.save(); c.translate(x, z); c.rotate(Math.PI / 4); c.fillRect(-.05, -.05, .1, .1); c.restore();
    }
  }
  // Radiating voussoirs with recessed copper lines and a double row of lotus petals.
  c.fillStyle = dark; c.beginPath(); c.arc(0, 0, 4.86, 0, tau); c.fill();
  for (const [inner, outer, count, value] of [[0, 1.27, 1, 42], [1.31, 2.49, 12, 79], [2.5, 3.61, 24, 75], [3.64, 4.16, 32, 42], [4.19, 4.82, 32, 88]]) {
    for (let i = 0; i < count; i++) {
      const p = new Path2D(), start = i * tau / count;
      p.arc(0, 0, outer, start, start + tau / count);
      p.arc(0, 0, inner, start + tau / count, start, true); p.closePath();
      stone(p, value);
    }
  }
  for (const r of [1.16, 1.28, 3.53, 3.67, 4.12, 4.23, 4.76]) circle(c, r, .044, brass);
  for (let i = 0; i < 32; i++) {
    c.rotate(tau / 32);
    c.fillStyle = brass;
    c.fill(new Path2D('M0 -4.08 L.13 -3.91 L0 -3.73 L-.13 -3.91 Z'));
    if (i % 2) continue;
    const petal = new Path2D('M0 -1.35 Q-.87 -2.08 0 -3.46 Q.87 -2.08 0 -1.35 Z');
    c.fillStyle = '#14172052'; c.fill(petal);
    c.strokeStyle = dark; c.lineWidth = .085; c.stroke(petal);
    c.strokeStyle = brass; c.lineWidth = .036; c.stroke(petal);
    c.fill(new Path2D('M0 -3.1 Q-.3 -2.4 0 -1.78 Q.3 -2.4 0 -3.1'));
  }
  // Pool soot at the lantern bases, leave mineral fractures and leaf litter in the corners.
  for (const s of [-1, 1]) for (const [x, z] of [[5, -2.3], [3.8, 4.6], [2.645, 7.7], [4.95, -9.75]]) {
    const shade = c.createRadialGradient(s * x, z, .2, s * x, z, 1.5);
    shade.addColorStop(0, '#120d0adb'); shade.addColorStop(1, '#120d0a00');
    c.fillStyle = shade; c.fillRect(s * x - 1.5, z - 1.5, 3, 3);
  }
  for (let i = 0; i < 135; i++) {
    let x = rnd() * 19 - 9.5, z = rnd() * 30 - 21;
    c.beginPath(); c.moveTo(x, z);
    const dx = (rnd() - .5) * .22;
    for (let j = 0; j < 10; j++) c.lineTo(x += dx + (rnd() - .5) * .19, z += rnd() * .11);
    c.strokeStyle = '#1512129d'; c.lineWidth = rnd() * .02 + .007; c.stroke();
  }
  for (let i = 0; i < 850; i++) {
    const x = (rnd() < .5 ? -1 : 1) * (9.5 - rnd() ** 2 * 9.5);
    const z = rnd() * 30 - 21;
    c.fillStyle = rnd() < .62 ? '#301809aa' : '#aa5f27ab';
    c.beginPath(); c.ellipse(x, z, .024, .044 + rnd() * .051, rnd() * tau, 0, tau); c.fill();
  }
  const edge = c.createLinearGradient(-9.5, 0, 9.5, 0);
  for (const stop of [0, 1]) edge.addColorStop(stop, '#141708bb');
  for (const stop of [.23, .77]) edge.addColorStop(stop, '#14170800');
  c.fillStyle = edge; c.fillRect(-9.5, -21, 19, 30);
  const map = texture(c);
  return inlay(surfaceMaterial(M(0xd0d1d5, { map, bumpMap: map, bumpScale: .045, roughness: .69 }), 'flagstone'), CLS.ground);
}

// Cut-metal mon, also used as the backlit roundels in the prayer hall.
const schools = {
  viento: { dye: '#12493c', tile: 0x1b3334, mark: 'M-73 -24 Q-34 -99 38 -65 C76 -43 49 1 17 -19 C-1 -33 11 -51 26 -49 Q-20 -65 -73 -24' },
  fuego: { dye: '#791c10', tile: 0x342125, mark: 'M-9 70 C-76 45 -50 2 -39 -12 Q-40 7 -28 10 C-34 -23 9 -34 -2 -76 Q37 -52 28 -6 Q43 -10 44 -30 C74 23 39 59 13 69 Q34 35 4 10 Q-22 41 -9 70Z' },
  agua: { dye: '#123c66', tile: 0x182942, mark: 'M-73 12 C-36 16 -26 -60 29 -50 Q62 -46 61 -14 Q45 -34 21 -19 Q-6 3 59 26 M-68 36 Q-46 45 -13 4 Q20 48 68 44 M-38 58 L-13 35 Q4 53 31 62' },
  hielo: { dye: '#205268', tile: 0xa8cfe4, mark: 'M0 0 V-83 M-22 -65 L0 -46 L22 -65 M-12 -32 L0 -21 L12 -32' },
  rayo: { dye: '#452358', tile: 0x292039, mark: 'M19 -76 L-49 12 H-6 L-23 76 L52 -13 H5 Z M-54 -22 L-28 -56 M53 19 L28 52' }
};

export function templeFinishes(temple: TemplePlace) {
  const { dye, tile, mark } = schools[temple.technique], color = TECHNIQUES[temple.technique].color;
  const seal = canvas(256, 256);
  seal.translate(128, 128); seal.fillStyle = '#1c191b'; seal.fillRect(-128, -128, 256, 256);
  for (const r of [94, 115, 125]) circle(seal, r, 3, '#e7b563');
  for (let i = 0; i < 32; i++) {
    seal.rotate(tau / 32); seal.fillStyle = '#e7b563'; seal.fillRect(-2, -111, 4, 11);
  }
  seal.strokeStyle = '#fff1c9'; seal.lineCap = seal.lineJoin = 'round'; seal.lineWidth = 9;
  if (temple.technique === 'hielo') {
    seal.strokeStyle = '#c7f6ff';
    for (let i = 0; i < 6; i++) { seal.stroke(new Path2D(mark)); seal.rotate(tau / 6); }
  } else if (temple.technique === 'viento') {
    seal.lineWidth = 6;
    for (let i = 0; i < 3; i++) { seal.stroke(new Path2D(mark)); seal.rotate(tau / 3); }
  } else seal.stroke(new Path2D(mark));
  const map = texture(seal);
  const metal = forgedMetalPBR();
  const crest = inlay(M(0xb18951, { map, emissiveMap: map, emissive: color, emissiveIntensity: .7,
    normalMap: metal.normal, metalness: .55, roughness: .48 }), CLS.building);
  const mosaic = inlay(surfaceMaterial(M(0xc99752, { map, bumpMap: map, bumpScale: .035 }), 'flagstone'), CLS.ground);

  const c = canvas(256, 512);
  c.fillStyle = dye; c.fillRect(0, 0, 256, 512);
  c.strokeStyle = '#efca8250'; c.lineWidth = 2;
  for (let y = 0; y <= 550; y += 22) for (let x = 0; x <= 300; x += 48) {
    c.beginPath(); c.arc(x + (y % 44 ? 0 : -24), y, 24, Math.PI, tau); c.stroke();
  }
  const folds = c.createLinearGradient(0, 0, 256, 0);
  for (let i = 0; i <= 8; i++) folds.addColorStop(i / 8, i % 2 ? '#170e0d00' : '#0c05098c');
  c.fillStyle = folds; c.fillRect(0, 0, 256, 512);
  c.strokeStyle = c.fillStyle = '#e9bb70'; c.lineWidth = 5;
  c.strokeRect(10, 6, 236, 496); c.lineWidth = 2; c.strokeRect(18, 16, 220, 480);
  c.drawImage(seal.canvas, 77, 37, 102, 102);
  c.fillStyle = '#ffe7ac'; drawEmblem(c, 128, 263, 74);
  c.fillStyle = '#e9bb70'; c.fill(new Path2D('M40 361 L128 414 L216 361 L128 445 Z M114 463 L128 450 L142 463 L128 476 Z'));
  const cloth = texture(c);
  const banner = inlay(surfaceMaterial(M(0xe5d9cd, { normalMap: braidedSilkPBR().normal, normalScale: new THREE.Vector2(.13, .13), map: cloth, emissiveMap: cloth, emissive: 0xffdbac, emissiveIntensity: .29, side: THREE.DoubleSide }), 'cloth'), CLS.building);
  const roof = tagMat(surfaceMaterial(M(tile, { roughness: .48, side: THREE.DoubleSide }), 'sweptTiles'), CLS.building);
  const lacquer = tagMat(surfaceMaterial(M(dye), 'wood'), CLS.building);
  const rug = canvas(256, 768);
  rug.fillStyle = dye; rug.fillRect(0, 0, 256, 768);
  rug.strokeStyle = '#d1a469'; rug.lineWidth = 4;
  for (const n of [9, 20, 29]) rug.strokeRect(n, n, 256 - n * 2, 768 - n * 2);
  rug.fillStyle = '#f2bb6e';
  for (let i = 0; i < 36; i++) for (const x of [13, 239]) rug.fillRect(x, 31 + 20 * i, 4, 10);
  for (const y of [83, 384, 685]) {
    rug.save(); rug.translate(128, y); rug.rotate(Math.PI / 4);
    for (const r of [18, 29]) rug.strokeRect(-r, -r, 2 * r, 2 * r);
    rug.restore();
  }
  const runner = tagMat(surfaceMaterial(M(0xdbbd9f, { map: texture(rug) }), 'cloth'), CLS.building);
  return { roof, lacquer, banner, runner, crest, mosaic, color };
}
