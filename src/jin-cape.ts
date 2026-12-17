import * as T from 'three';
import { CAPES, capeById } from './jin-gear';
import { panel, paintMap, line, mirror, distress } from './jin-engraving';

const maps = new Map<string, T.CanvasTexture>();
let fabric: T.MeshStandardMaterial | undefined;
type Ink = CanvasRenderingContext2D;

// A continuous embroidered braid, edged with two rows of saddle stitches.
function braid(c: Ink, height: number, thread: string, metal: string) {
  c.save();
  c.fillStyle = '#11111cbf'; c.fillRect(0,0,33,height);
  for (const x of [4,27]) {
    c.fillStyle = metal; c.fillRect(x,0,1.7,height);
    c.setLineDash([5,4]); line(c,`M${x+3} 0v${height}`,thread,1.5); c.setLineDash([]);
  }
  for (let i=-1; i<=height/40; i++) {
    c.save(); c.translate(17,i*40);
    line(c,'M0 0L9 20L0 40L-9 20Z',metal,2);
    line(c,'M0 11L3 20L0 29L-3 20Z',thread,2);
    c.restore();
  }
  c.restore();
}

// The hood has a leather facing around the opening and a sewn centre seam.
export function hoodWeave(collar = false) {
  const c = panel(768,collar ? 192 : 384);
  const h = c.canvas.height;
  c.fillStyle = collar ? '#282230' : '#20293a'; c.fillRect(0,0,768,h);
  for (let y=0;y<h;y+=48) for (let x=0;x<768;x+=48) {
    c.save(); c.translate(x,y);
    line(c,'M0 24L24 0L48 24L24 48ZM16 24Q24 22 24 9Q25 22 32 24Q24 25 24 39Q23 25 16 24Z','#8997ab38',2);
    c.restore();
  }
  if (collar) {
    c.save(); c.translate(0,h); c.rotate(-Math.PI/2);
    braid(c,768,'#79b2bd','#bda07c'); c.restore();
  } else {
    mirror(c,384,()=>{
      c.setLineDash([5,4]); line(c,'M5 0V384','#b5a188',2); c.setLineDash([]);
      line(c,'M0 0V384','#0a0e14',5);
      c.translate(384,64); c.scale(-1,1);
      braid(c,320,'#6cc0c6','#c0a478');
      line(c,'M36 0Q32 53 78 104Q101 132 55 168Q107 137 95 111Q127 151 60 193L35 227', '#a18f70',3);
      line(c,'M40 75Q68 109 45 146Q84 121 40 75M38 259Q94 188 143 195Q65 217 38 291','#627789',4);
    });
  }
  distress(c,true);
  return paintMap(c);
}

// Old tears remove the actual silhouette, including strands left between splits.
function fray(c: Ink) {
  c.save(); c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  c.beginPath(); c.moveTo(0,768);
  for (let x=0;x<=512;x+=2) {
    const edge = 742 + 12*Math.sin(.043*x) + 8*Math.sin(.157*x) + 7*Math.sin(28.5*x);
    c.lineTo(x,edge);
  }
  c.lineTo(512,768); c.fill();
  for (const [x,y,w] of [[20,665,13],[92,697,14],[146,606,16],[175,684,5],[321,674,14],[403,635,19],[469,715,9]]) {
    c.save(); c.translate(x,y);
    c.fill(new Path2D(`M0 0L-2 32L-7 43L-5 38L${-w} 165H${w}L5 71L1 89L4 47Z`));
    for(let i=0;i<7;i++) c.fillRect(-w+i*4,35+i*9,1.5,99);
    c.restore();
  }
  c.restore();
}

function weave(cape: typeof CAPES[number]) {
  const c = panel(512,768);
  const pale = cape.id === 'blanca';
  const gilt = pale ? '#786342' : cape.id === 'negra' ? '#b6a281' : '#edd39b';
  const ink = cape.thread;
  const dye = c.createLinearGradient(0,0,0,768);
  dye.addColorStop(0,cape.top);
  dye.addColorStop(.45,cape.id === 'negra' ? '#222b3a' : cape.top);
  dye.addColorStop(1,cape.hem);
  c.fillStyle=dye; c.fillRect(0,0,512,768);
  // Tone-on-tone damask. Keep some of the cloth open below the crest.
  c.globalAlpha = .18;
  for (let y=-36;y<768;y+=92) for (let x=0;x<512;x+=64) {
    c.save(); c.translate(x,y);
    line(c,'M0 46Q30 29 32 0Q35 29 64 46Q34 65 32 92Q28 62 0 46Z M31 68Q32 41 17 44Q30 33 32 22Q35 33 47 44Q34 40 31 68Z',gilt,2);
    c.restore();
  }
  c.globalAlpha = .86;
  mirror(c,256,()=>{
    c.save(); c.translate(256,0); c.scale(-1,1); braid(c,768,ink,gilt); c.restore();
    // Curved pinions, each split at the quill.
    for (let i=0;i<5;i++) {
      c.save(); c.translate(0,i*39); c.scale(1-i*.115,1);
      const feather = 'M45 197C99 133 145 188 214 66Q207 134 162 158L190 148Q158 186 120 189L148 183Q112 206 55 217Z';
      c.fillStyle = pale ? '#aca998' : '#111322';
      c.fill(new Path2D(feather)); line(c,feather,gilt,4);
      line(c,'M60 197Q167 163 199 112',ink,5);
      for(let j=0;j<6;j++) line(c,`M${81+j*15} ${193-j*7}l-2 -16`,gilt,2);
      c.restore();
    }
    line(c,'M0 45L78 201L0 376L0 537M0 90L55 202L0 319M0 393L43 339L0 484',gilt,5);
    line(c,'M0 120L34 202L0 286M0 374L93 321L54 376L87 357L0 467',ink,4);
    c.fillStyle = ink;
    c.fill(new Path2D('M0 145L21 200L0 261ZM0 535L9 555L0 600Z'));
    line(c,'M218 425Q183 600 126 613Q197 600 179 542Q149 499 128 547Q120 586 152 561Q146 577 133 557M218 498L191 616L82 680L216 648Z',gilt,3);
    line(c,'M206 576L154 658L203 634Z M220 671L0 700L0 712L221 688',ink,3);
  });
  c.globalAlpha=1;
  const dirt=c.createLinearGradient(0,520,0,768);
  dirt.addColorStop(0,'#21171a00'); dirt.addColorStop(1,'#4d3626a1');
  c.fillStyle=dirt; c.fillRect(0,520,512,248);
  c.globalAlpha = pale ? .52 : 1;
  distress(c,true);
  c.globalAlpha = 1;
  fray(c);
  return paintMap(c);
}

export function bindCape(material: T.MeshStandardMaterial) {
  fabric = material;
  fabric.alphaTest = .47;
  fabric.roughness = .98;
  setCape();
}
export function setCape(id?: string) {
  if (!fabric) return;
  const cape = capeById(id);
  if (!maps.has(cape.id)) maps.set(cape.id, weave(cape));
  fabric.map = maps.get(cape.id)!;
}
