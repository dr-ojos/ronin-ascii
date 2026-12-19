import { stageTexture } from './world-textures';
import * as THREE from 'three';
import { seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { surfaceMaterial } from './surfaces';

const tau = Math.PI * 2;
const houses = {
  castilloKuro: { dye: '#63151a', metal: '#bf9459', light: 0xff7838, stone: 0x635f5a, rays: 12 },
  fortaleza: { dye: '#922219', metal: '#eeb259', light: 0xff923d, stone: 0x67615e, rays: 8 },
  catacumbas: { dye: '#483062', metal: '#e0cdb9', light: 0xc39aff, stone: 0x625e6a, rays: 3 },
  cavernas: { dye: '#084853', metal: '#7cddd1', light: 0x57efff, stone: 0x546e78, rays: 6 }
};
export type DungeonStyle = keyof typeof houses;

function canvas(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

function texture(c: CanvasRenderingContext2D) {
  const map = new THREE.CanvasTexture(c.canvas);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// The sun, three circling spirits and split quartz recur on the floor, gate and cloth.
function seal(style: DungeonStyle) {
  const { dye, metal, rays } = houses[style], c = canvas(768), rand = seeded(621);
  c.translate(384, 384);
  c.fillStyle = '#17171e'; c.fillRect(-384, -384, 768, 768);
  for (const [r0, r1, n] of [[204, 262, 24], [265, 330, 48], [335, 380, 24]]) {
    for (let i = 0; i < n; i++) {
      const a = tau * i / n, b = tau * (i + 1) / n - .009;
      c.beginPath(); c.arc(0, 0, r1, a, b); c.arc(0, 0, r0, b, a, true);
      const v = 42 + Math.floor(rand() * 28);
      c.fillStyle = `rgb(${v},${v},${v + 6})`; c.fill();
    }
  }
  c.strokeStyle = c.fillStyle = metal;
  for (const r of [185, 199, 260, 271, 326, 338, 373]) {
    c.lineWidth = r === 199 || r === 338 ? 7 : 3;
    c.beginPath(); c.arc(0, 0, r, 0, tau); c.stroke();
  }
  for (let i = 0; i < 48; i++) {
    c.rotate(tau / 48);
    c.fill(new Path2D('M0 -317 L12 -297 L0 -278 L-12 -297 Z'));
    c.fillRect(-3, -367, 6, 21);
    if (i % 2) continue;
    c.stroke(new Path2D('M-20 -249 L0 -214 L20 -249 M-10 -249 L0 -231 L10 -249'));
  }
  c.beginPath(); c.arc(0, 0, 177, 0, tau); c.fillStyle = dye; c.fill();
  c.fillStyle = metal;
  const motif = new Path2D(style === 'castilloKuro'
    ? 'M0 -172 L23 -87 L0 -52 L-23 -87 Z M0 -140 L-8 -89 L0 -78 L8 -89 Z'
    : style === 'fortaleza'
    ? 'M0 -171 L36 -104 L0 -63 L-36 -104 Z M0 -143 L-12 -106 L0 -89 L12 -106 Z'
    : style === 'catacumbas'
      ? 'M-151 52 C-179 -56 -71 -187 5 -135 C65 -92 9 -10 -43 -55 C-76 -79 -136 -46 -151 52 Z'
      : 'M0 -169 L39 -93 L0 -31 L-39 -93 Z M0 -142 L-24 -93 L0 -52 Z');
  for (let i = 0; i < rays; i++) { c.fill(motif, 'evenodd'); c.rotate(tau / rays); }
  c.beginPath(); c.arc(0, 0, rays === 8 ? 52 : 16, 0, tau); c.fill();
  if (style === 'castilloKuro') {
    c.beginPath(); c.arc(0, -7, 44, 0, tau); c.fillStyle = '#150e10'; c.fill();
    for (let i = 0; i < 6200; i++) {
      c.fillStyle = rand() > .4 ? '#170e11a6' : '#76947b66';
      c.fillRect(rand()*768-384,rand()*768-384,1+rand()*8,1+rand()*3);
    }
  }
  return c;
}

function brocade(style: DungeonStyle, mark: CanvasRenderingContext2D, banner: boolean) {
  const { dye, metal } = houses[style], c = canvas(256, 512);
  c.fillStyle = dye; c.fillRect(0, 0, 256, 512);
  c.strokeStyle = metal; c.globalAlpha = .25;
  for (let y = 0; y <= 544; y += 16) for (let x = y % 32 ? -16 : 0; x <= 272; x += 32) {
    for (const r of [8, 12, 16]) {
      c.beginPath(); c.arc(x, y, r, Math.PI, tau); c.stroke();
    }
  }
  c.globalAlpha = 1; c.fillStyle = metal;
  for (const x of [10, 246]) {
    c.fillRect(x - 3, 0, 6, 512); c.fillRect(x + (x < 128 ? 16 : -18), 0, 2, 512);
    for (let y = 5; y < 512; y += 16) c.fillRect(x + (x < 128 ? 7 : -11), y, 4, 7);
  }
  const r = banner ? 88 : 48;
  const y = banner ? 179 : 256;
  c.save(); c.beginPath(); c.arc(128, y, r, 0, tau); c.clip();
  c.drawImage(mark.canvas, 128 - r, y - r, r * 2, r * 2); c.restore();
  if (banner) {
    c.fill(new Path2D('M40 317 L128 397 L216 317 L128 436 Z M40 381 L128 458 L216 381 L128 486 Z'));
    const fold = c.createLinearGradient(0, 0, 256, 0);
    for (let i = 0; i <= 8; i++) fold.addColorStop(i / 8, i % 2 ? '#1b081000' : '#0a051066');
    c.fillStyle = fold; c.fillRect(0, 0, 256, 512);
  }
  if (style === 'castilloKuro') {
    const rand = seeded(720);
    for (let i=0; i<4500; i++) {
      c.fillStyle = i%4 ? '#1a0e0d59' : '#c0936c38';
      c.fillRect(rand()*256,rand()*512,rand()*4,1+rand()*13);
    }
    if (banner) {
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      for (let i=0; i<96; i++) {
        const x = i*2.7, h = 8+Math.abs(x-128)*.5+rand()**5*75;
        c.beginPath(); c.moveTo(x-4,512); c.lineTo(x+5,512); c.lineTo(x,512-h); c.fill();
      }
    }
  }
  const map = texture(c);
  return tagMat(surfaceMaterial(M(0xffffff, { map, side: THREE.DoubleSide,
    emissiveMap: map, emissive: 0xffedde, alphaTest: banner && style === 'castilloKuro' ? .46 : 0, emissiveIntensity: banner ? .44 : .16 }), 'cloth'), CLS.wood);
}

// Tileable basalt field. Clip each slab by the bisectors of its neighbouring seeds.
function basalt() {
  const c = canvas(768), rand = seeded(4913), n = 8, step = c.canvas.width / n;
  const seeds = Array.from({ length: n * n }, () => [rand() * .78 + .11, rand() * .78 + .11, rand()]);
  const seed = (i: number, j: number) => {
    const [u, v, t] = seeds[((j + n) % n) * n + (i + n) % n];
    return [(i + u) * step, (j + v) * step, t];
  };
  c.fillStyle = '#10252c'; c.fillRect(0, 0, 768, 768);
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) {
    const [x, y, t] = seed(i, j);
    let poly = [[-180,-180],[180,-180],[180,180],[-180,180]];
    for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) {
      if (a === i && b === j) continue;
      const [u, v] = seed(a, b), dx = u - x, dy = v - y;
      const side = ([px, py]: number[]) => (px - dx / 2) * dx + (py - dy / 2) * dy;
      const next: number[][] = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length], h = side(p), l = side(q);
        if (h <= 0) next.push(p);
        if ((h > 0) !== (l > 0)) next.push(p.map((v, m) => v + (q[m] - v) * h / (h - l)));
      });
      poly = next;
    }
    c.beginPath();
    for (const [u, v] of poly) c.lineTo(x + u * .974, y + v * .974);
    c.closePath(); c.fillStyle = `hsl(${190 + 30*t} 17% ${31 + 16*t}%)`; c.fill();
    c.lineWidth = 2; c.strokeStyle = t > .89 ? '#69d4ca' : '#7ca2ad66'; c.stroke();
  }
  const map = texture(c);
  return tagMat(surfaceMaterial(M(0xc2dedd, { map, bumpMap: map, bumpScale: .031, roughness: .83 }), 'cavern'), CLS.ground);
}

// Share the scans across all houses. Keep the procedural finish until the
// complete set is ready, including on a slow connection or a missing map.
function loadStone(name: string) {
  const loader = new THREE.TextureLoader();
  return Promise.all(['diff', 'nor_gl', 'arm'].map(async suffix => {
    const t = await loader.loadAsync(`${import.meta.env.BASE_URL}textures/dungeon/${name}_${suffix}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (suffix === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    if (name === 'slate') stageTexture(t);
    return t;
  }));
}
const scans = new Map<string, ReturnType<typeof loadStone>>();
export function dressedStone(name: 'slate' | 'rock_01', color: number, cls = CLS.masonry) {
  const carved = name === 'rock_01';
  const mat = tagMat(surfaceMaterial(M(0x716e69, { vertexColors: carved, metalness: .02,
    roughness: .91, envMapIntensity: .62 }), 'keepWall'), cls);
  if (!scans.has(name)) scans.set(name, loadStone(name));
  scans.get(name)!.then(([map, normal, arm]) => {
    mat.color.setHex(color).multiplyScalar(carved ? 1.55 : 1.21);
    mat.map = map;
    mat.normalMap = normal;
    mat.normalScale.setScalar(carved ? .68 : .83);
    mat.aoMap = mat.roughnessMap = arm;
    mat.aoMapIntensity = .87;
    mat.needsUpdate = true;
  }).catch(() => console.warn('Piedra procedural en uso', name));
  return mat;
}

// Leaded glass high above the playable floor. Paint the iron tracery into
// the same atlas as the panes so the whole gallery shares one material.
function stainedGlass(style: DungeonStyle) {
  const { light, rays } = houses[style], c = canvas(384), rng = seeded(2719);
  const palette = style==='castilloKuro' ? ['#a22016','#ff8037','#5e1315','#ffd395']
    : style==='fortaleza' ? ['#ec6421','#ffbc5b','#a22810','#ffdb89']
    : style==='catacumbas' ? ['#8c6bb7','#979feb','#695891','#e4ceff']
    : ['#348da2','#92e7d3','#487284','#adfbff'];
  c.translate(192,192);
  c.fillStyle='#100e14'; c.fillRect(-192,-192,384,384);
  c.strokeStyle='#18111c';
  const petals = rays<5 ? rays*2 : rays;
  for (let i=0;i<petals;i++) {
    c.rotate(tau/petals);
    for (const [r0,r1,count] of [[30,117,2],[118,143,3],[144,182,4]]) {
      for (let j=0;j<count;j++) {
        const a=j*tau/petals/count, b=(j+1)*tau/petals/count;
        c.beginPath(); c.arc(0,0,r0,a,b); c.arc(0,0,r1,b,a,true); c.closePath();
        c.fillStyle=palette[Math.floor(rng()*4)]; c.fill(); c.lineWidth=5; c.stroke();
      }
    }
    c.beginPath(); c.ellipse(86,0,53,29,0,0,tau); c.lineWidth=10; c.stroke();
  }
  c.beginPath(); c.arc(0,0,22,0,tau); c.fillStyle=palette[3]; c.fill();
  const map = texture(c);
  return tagMat(M(0x433b39,{ map,emissiveMap:map,emissive:light,emissiveIntensity:1.55 }),CLS.light);
}

// Weathered interlaced fretwork. A single strip wraps the neck and foot of
// each pier, with the same pattern driving relief and reflected colour.
function engravedBronze() {
  const c = canvas(1024,64), rand = seeded(571);
  c.fillStyle = '#281d1c'; c.fillRect(0,0,1024,64);
  for (const y of [3,56]) {
    c.fillStyle = '#bb8346'; c.fillRect(0,y,1024,5);
  }
  c.lineWidth = 4;
  for (let i=-1;i<=16;i++) {
    c.save(); c.translate(64*i,32);
    c.strokeStyle = '#d4ae70';
    c.beginPath(); c.moveTo(-32,0); c.quadraticCurveTo(0,-41,32,0);
    c.quadraticCurveTo(0,41,-32,0); c.stroke();
    c.rotate(Math.PI/4);
    c.fillStyle = '#f2c689'; c.fillRect(-6,-6,12,12);
    c.restore();
  }
  for (let i=0;i<5800;i++) {
    c.fillStyle = i%3 ? '#17141470' : '#68836b57';
    c.fillRect(rand()*1024,rand()*64,1+rand()*6,1+rand()*3);
  }
  const map = texture(c);
  return tagMat(M(0xffffff,{ map,bumpMap:map,bumpScale:.018,metalness:.47,roughness:.58,
    emissiveMap:map,emissive:0xffbe83,emissiveIntensity:.26 }),CLS.wood);
}
let fretwork: ReturnType<typeof engravedBronze> | undefined;

export function bronzeTrim() { return fretwork ??= engravedBronze(); }

function finishes(style: DungeonStyle) {
  const { dye, light, stone } = houses[style], mark = seal(style), map = texture(mark);
  const crest = tagMat(M(0xffffff, { map, bumpMap: map, bumpScale: .056, roughness: .51, metalness: .3,
    emissiveMap: map, emissive: 0xfff0de, emissiveIntensity: .34 }), CLS.light);
  const mosaic = tagMat(surfaceMaterial(M(0xddd5c9, { map, bumpMap: map, bumpScale: .04,
    emissiveMap: map, emissive: 0xffedcf, emissiveIntensity: .14 }), 'flagstone'), CLS.ground);
  const lamp = tagMat(M(light, { emissive: light, emissiveIntensity: 2.6 }), CLS.light);
  const lacquer = tagMat(surfaceMaterial(M(dye), 'wood'), CLS.building);
  const floor = tagMat(surfaceMaterial(M(stone, { roughness: .72 }), style === 'catacumbas' ? 'cryptPaving' : 'keepPaving'), CLS.ground);
  const wall = dressedStone('slate', style === 'castilloKuro' ? 0xadaba6 : style === 'cavernas' ? 0x859ca7 : style === 'catacumbas' ? 0x9b98a1 : 0xa59c92);
  const carving = dressedStone('rock_01', style === 'castilloKuro' ? 0xc9bda8 : style === 'cavernas' ? 0x98cace : style === 'catacumbas' ? 0xd4cdd3 : 0xe4d3b8);
  return { style, light, lamp, crest, mosaic, lacquer, floor, wall, carving, glass: stainedGlass(style),
    fretwork: bronzeTrim(),
    runner: brocade(style, mark, false), banner: brocade(style, mark, true) };
}

export type DungeonFinish = ReturnType<typeof finishes>;
const cache = new Map<DungeonStyle, DungeonFinish>();
let rockFloor: ReturnType<typeof basalt> | undefined;
export function dungeonFinishes(style: DungeonStyle) {
  if (!cache.has(style)) cache.set(style, finishes(style));
  return cache.get(style)!;
}
export function cavePaving() { return rockFloor ??= basalt(); }
