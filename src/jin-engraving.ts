// Artwork in the pattern cutter's coordinates. One uninterrupted design across each
// breastplate, with a smaller repeating die for the articulated pieces.
import * as T from 'three';
import type { HeroGear } from './armor';
import { metal, wear, pits, surfaceGrain } from './warrior-materials';

type Ink = CanvasRenderingContext2D;
export function panel(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return canvas.getContext('2d')!;
}
export function paintMap(c: Ink, tile = false) {
  const map = new T.CanvasTexture(c.canvas);
  map.colorSpace = T.SRGBColorSpace;
  if (tile) map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
export function line(c: Ink, d: string, color: string | CanvasGradient, width: number) {
  c.strokeStyle = color; c.lineWidth = width;
  c.stroke(new Path2D(d));
}
export function mirror(c: Ink, x: number, draw: () => void) {
  for (const s of [-1, 1]) {
    c.save(); c.translate(x, 0); c.scale(s, 1);
    draw();
    c.restore();
  }
}

// Broken threads, small scuffs and groups of parallel cuts. Bake once, never per frame.
export function distress(c: Ink, cloth: boolean) {
  const { width: w, height: h } = c.canvas;
  let seed = cloth ? 481 : 253;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  c.save();
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 105; i++) {
    const x = rand() * w, y = rand() * h, r = 5 + rand() * 58;
    const stain = c.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, i % 3 ? '#01020765' : cloth ? '#a294791d' : '#c3733827');
    stain.addColorStop(1, '#100d0900');
    c.fillStyle = stain; c.fillRect(x-r, y-r, 2*r, 2*r);
  }
  if (cloth) {
    c.lineWidth = .8;
    c.strokeStyle = '#08060b58'; c.beginPath();
    for (let i = -h; i < w; i += 3) { c.moveTo(i, 0); c.lineTo(i + h, h); }
    c.stroke();
    c.fillStyle = '#c1bcac16';
    for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  }
  for (let i = 0; i < (cloth ? 220 : 54); i++) {
    c.save(); c.translate(rand()*w, rand()*h);
    c.rotate(cloth ? -.1 + rand() * .2 : rand() * Math.PI);
    const length = cloth ? 16 : 16 + rand()**4 * 120;
    for (let j = 0; j < 5; j++) {
      const x = rand()*18, y = rand()*20, l = length*rand();
      c.fillStyle = '#07060997'; c.fillRect(x, y, 1.5, l);
      c.fillStyle = cloth ? '#dad3b729' : '#eae7ce78'; c.fillRect(x+1, y+1, .8, l);
    }
    c.restore();
  }
  for (let i = 0; i < w * h / 28; i++) {
    c.fillStyle = i%4 ? '#03030ab0' : cloth ? '#bfbaa92e' : '#faf6db59';
    c.fillRect(rand()*w, rand()*h, rand()*2, 1 + rand()*1.5);
  }
  c.restore();
}

type Cut = HeroGear['chest'] | 'umbral';
function palette(kind: Cut) {
  switch (kind) {
    case 'infernal': return ['#341a20','#954328','#ffb96a','#ed4c19'];
    case 'dragon': return ['#102b49','#487da4','#e3f4ff','#50dfff'];
    case 'tactical': return ['#252836','#666273','#dcd6ca','#8cb9ff'];
    case 'monarch': return ['#1e172d','#957047','#ffdf98','#55edf9'];
    case 'plate': return ['#111827','#505975','#dce3fa','#59bedf'];
    default: return ['#192638','#746554','#e4c58e','#54daed'];
  }
}
function tooling(c: Ink, kind: Cut) {
  const [base, mid, light, jewel] = palette(kind);
  const bevel = c.createLinearGradient(0,0,0,384);
  [mid,light,mid,light,mid,'#2c2730',light].forEach((col,i)=>bevel.addColorStop(i/6,col));
  const relief = (d: string, size = 4) => {
    line(c,d,'#060811',size+5);
    line(c,d,bevel,size);
    line(c,d,'#171625',size*.31);
  };
  const leaf = (d: string) => {
    const g = c.createLinearGradient(0,50,0,325);
    g.addColorStop(0,mid); g.addColorStop(.5,base); g.addColorStop(1,'#0c1018');
    c.fillStyle = g; c.fill(new Path2D(d)); relief(d);
  };
  c.fillStyle = base; c.fillRect(0,0,512,384);
  // Mirrored, repoussé ribs surrounding a recessed throat.
  mirror(c,256,()=>{
    for (let j=0; j<3; j++) {
      c.save(); c.translate(0, -j*37);
      leaf('M0 379 Q85 345 144 292 L244 242 L251 273 Q111 354 0 399Z');
      line(c,'M19 376 Q104 343 143 303 L235 251',mid,3);
      c.restore();
    }
    if (kind === 'tactical') {
      for (let i=0;i<6;i++) for (let j=0;j<6;j++) {
        c.save(); c.translate(18+i*42,30+j*48+(i%2)*24);
        line(c,'M-26 0L-13 -22H13L26 0L13 22H-13Z','#555868',2); c.restore();
      }
      leaf('M0 302L42 176L81 188L153 55L245 28L145 152L174 148L91 243L110 199Z');
      line(c,'M8 282L65 202L85 212L132 166L111 171L202 62',jewel,5);
      relief('M39 278L156 212L221 120M115 260L167 237L231 159');
    } else if (kind === 'infernal') {
      leaf('M0 341Q19 259 95 221Q56 207 65 118Q88 170 117 158Q87 104 157 36Q124 142 225 54Q184 137 218 171Q187 153 179 124Q186 216 99 255L120 224Q56 252 0 341Z');
      relief('M10 316Q41 210 119 201Q172 194 166 144Q150 165 133 168M97 262Q192 224 192 178');
      line(c,'M31 271Q50 225 95 211L73 183Q208 190 168 62',jewel,4);
    } else if (kind === 'dragon') {
      for (let k=4;k>=0;k--) {
        c.save(); c.translate(k*39,-k*17);
        leaf('M1 93L63 68L51 163L7 270L-27 183Z');
        line(c,'M7 247L13 146L48 89L24 166Z',jewel,3); c.restore();
      }
      relief('M0 329L115 240L186 122L222 102M0 308L117 204L167 94');
    } else if (kind === 'plate') {
      leaf('M0 315Q187 247 152 45Q223 240 0 353Z');
      leaf('M0 260Q114 239 119 90Q162 210 0 287Z');
      for(let k=0;k<8;k++) {
        c.save(); c.translate(32+13*k,45+Math.sin(k*.44)*32);
        line(c,'M0 -10V10M-6 0H6',light,2); c.restore();
      }
      relief('M58 187Q103 183 89 145Q71 120 63 151Q67 166 76 154M167 228Q211 183 210 88');
    } else {
      // Splayed pinions. The royal version adds a crown, longer barbs and a second rim.
      for(let k=3;k>=0;k--) {
        c.save(); c.translate(0, k*41); c.scale(1-.12*k,1);
        leaf('M20 158C101 92 143 147 234 25Q218 84 166 116L195 107Q143 156 77 154L99 162L15 208Z');
        line(c,'M39 169Q170 133 210 74',bevel,3);
        for(let j=0;j<6;j++) line(c,`M${66+j*15} 151l19 -24`,mid,2);
        c.restore();
      }
      if(kind === 'monarch') {
        leaf('M0 124L0 5L31 77L78 23L71 82L137 41L98 106L31 139Z');
        relief('M0 370L53 293L174 191L221 95',7);
        line(c,'M1 102L62 58L48 100Z',jewel,3);
      }
    }
    relief('M0 14H245V370H0M0 30H229V335L171 368',5);
    c.setLineDash([4,7]); line(c,'M0 22H237V361H0',light,2.5); c.setLineDash([]);
    for(const y of [44,107,170,233,296,345]) {
      c.fillStyle = '#05060b'; c.beginPath(); c.arc(238,y,8,0,Math.PI*2); c.fill();
      c.fillStyle = bevel; c.beginPath(); c.arc(238,y-2,5,0,Math.PI*2); c.fill();
    }
  });
  leaf('M256 40L315 152L280 228L256 337L232 228L197 152Z');
  relief('M256 62L302 153L256 266L210 153Z',7);
  const gem = new Path2D('M256 91L284 154L256 231L228 154Z');
  c.fillStyle = jewel; c.fill(gem);
  c.fillStyle = '#07162a97'; c.fill(new Path2D('M256 91L284 154L256 231Z'));
  c.fillStyle = '#e1ffff'; c.fill(new Path2D('M256 114L246 161L256 185Z'));
}

export function breastArt(kind: Cut) {
  const c = panel(512,384);
  tooling(c,kind);
  distress(c,false);
  return paintMap(c);
}

export function lamellarArt(kind: Cut) {
  const [base, mid, light] = palette(kind);
  const c = panel(256,256);
  c.fillStyle = base; c.fillRect(0,0,256,256);
  for (let row = 4; row >= -1; row--) for (let col = -1; col <= 4; col++) {
    c.save(); c.translate(64*col+(row%2)*32,64*row);
    const shape = kind==='dragon' ? 'M-32 0H32V48Q28 75 0 98Q-28 75 -32 48Z'
      : kind==='tactical' ? 'M-32 0H32V56L0 78L-32 56Z' : 'M-32 0H32V46Q6 55 0 91Q-6 55 -32 46Z';
    const g = c.createLinearGradient(-32,0,32,0);
    g.addColorStop(0,'#070910'); g.addColorStop(.46,base); g.addColorStop(.5,mid); g.addColorStop(.58,base); g.addColorStop(1,'#080910');
    c.fillStyle=g; c.fill(new Path2D(shape)); line(c,shape,'#05070a',6); line(c,shape,mid,2.5);
    line(c,'M-24 42L0 65L24 42',light,1.5);
    c.restore();
  }
  distress(c,false);
  return paintMap(c,true);
}

// Preserve dark recesses in the shop's strong key light. Polished high points
// catch the environment, chipped sections have a wide, dull reflection.
export function burnish(m: T.MeshStandardMaterial, lacquer = false) {
  m.userData.lacquered = lacquer;
  m.roughness = lacquer ? .44 : .52;
  m.metalness = lacquer ? .24 : .72;
  m.onBeforeCompile = sh => {
    sh.uniforms.jinGrain = {value: metal};
    sh.uniforms.jinWear = {value: wear};
    sh.uniforms.jinPits = {value: pits};
    sh.vertexShader = 'varying vec3 vForge;\n'+sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvForge=position;');
    sh.fragmentShader = surfaceGrain+'uniform sampler2D jinGrain, jinWear, jinPits; varying vec3 vForge;\n'+sh.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec2 forgeUV = (vForge.xy + vForge.z*vec2(.47,.72))*3.8;
        float bruise = texture2D(jinWear,forgeUV).r;
        float cavity=1.-texture2D(jinPits,forgeUV).r;
        // Long diagonal scuffs cut across the shorter hammer marks.
        vec2 fileUV=vec2(forgeUV.x+.36*forgeUV.y,forgeUV.y-.36*forgeUV.x);
        float scratch=smoothstep(.55,.78,texture2D(jinWear,fileUV*vec2(.46,5.1)).r);
        float edgeWear=smoothstep(.53,.78,bruise+.17*scratch)*(1.-cavity);
        vec3 undercoat=${lacquer ? 'vec3(.34,.185,.078)' : 'mix(diffuseColor.rgb,vec3(.67,.61,.49),.38)'};
        diffuseColor.rgb*=clamp(.26+1.49*bruise,.42,1.34)*(1.-.66*cavity);
        diffuseColor.rgb=mix(diffuseColor.rgb,undercoat,edgeWear*${lacquer ? '.46' : '.73'});
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.37*cavity+.18*scratch-.29*edgeWear,.18,.91);
      `).replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.92,edgeWear)*(1.-cavity*.65);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=grainNormal(normal,-vViewPosition,forgeUV,(texture2D(jinGrain,forgeUV).rg-.5)*.86);
      `).replace('#include <tonemapping_fragment>',`
        gl_FragColor.rgb=gl_FragColor.rgb*.48/(1.+gl_FragColor.rgb*.52)+diffuseColor.rgb*.46;
        #include <tonemapping_fragment>
      `);
  };
  m.customProgramCacheKey = () => lacquer ? 'worn-lacquer' : 'jin-burnished';
}
