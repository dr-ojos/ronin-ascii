// Painted in the local coordinates of each curved panel. The two hands share the
// engraving, while the light under the enamel has its own colour and phase.
import * as T from 'three';
import { panel, paintMap, distress, line } from './jin-engraving';
import { metal, wear, pits, leather } from './warrior-materials';
import type { Sigil } from './hero-blades';

export type Motif = Sigil | 'moon' | 'oath' | 'dawn' | 'lotus' | 'cloud' | 'blossom'
  | 'raven' | 'ember' | 'thunder' | 'dragon' | 'frost' | 'spire' | 'forge';
export const bladeTime = { value: 0 }, bladeHeat = { value: 0 };
const maps = new Map<Motif,T.CanvasTexture>();
export function alloy(id: Motif) {
  switch (id) {
    case 'oath': return 0xdbad74;
    case 'dawn': case 'leaf': return 0xf6d789;
    case 'blossom': return 0xf4b89b;
    case 'cloud': case 'dragon': return 0xe4c77d;
    case 'lotus': return 0xe7ad5e;
    case 'raven': case 'frost': case 'tide': case 'kite': return 0xc3d9ed;
    case 'ember': case 'forge': return 0xe18d59;
    case 'thunder': case 'seraph': return 0xffce63;
    case 'wraith': return 0x96cadd;
    case 'thorn': return 0xc29da9;
    case 'viper': return 0xd48145;
    case 'rift': return 0xb5a0db;
    case 'elegy': return 0xd6b68b;
    case 'abyss': return 0xb08575;
    case 'monarch': return 0xe9b75f;
    case 'ruin': return 0xc99252;
    default: return 0xd5a260;
  }
}

export function engraving(id: Motif, steel: number) {
  const cached = maps.get(id);
  if (cached) return cached;
  const c = panel(1024,192);
  const gold = '#' + alloy(id).toString(16);
  const color = new T.Color(steel);
  const ground = c.createLinearGradient(0,0,0,192);
  const silver = new T.Color(0x747787);
  for (const [i,k] of [.95,.41,.04,.23,.61,.08,.26,.16,.04,.38,.94].entries())
    ground.addColorStop(i/10,'#'+color.clone().lerp(silver,k).getHexString());
  c.fillStyle=ground; c.fillRect(0,0,1024,192);
  // Long, irregular strata show through the lacquer.
  for (let i=0;i<85;i++) {
    c.beginPath();
    for (let x=0;x<=1024;x+=4) {
      const y=i*2.32+Math.sin(.019*x+i*.23)*7+Math.cos(.05*x+i*.34)*3+Math.sin(x*.083+i*.27)*1.8;
      c.lineTo(x,y);
    }
    c.lineWidth=i%7===0?2:1; c.strokeStyle=i%3?'#04030c60':'#f6e3cc49'; c.stroke();
  }
  const cut = (d:string,w=3) => {
    line(c,d,'#05050b',w+4);
    line(c,d,gold,w);
    if(w>=5) line(c,d,'#311e23',w*.35);
  };
  for (const side of [-1,1]) {
    c.save(); c.translate(0,96); c.scale(1,side);
    cut('M0 82H1024M0 17Q246 2 413 18T1008 9',3);
    for (let i=0;i<10;i++) {
      c.save(); c.translate(100*i,0);
      switch(id) {
        case 'oath':
          cut('M0 74L18 27L34 61L50 21L66 61L82 27L100 74M7 72Q50 36 93 72M43 45L50 61L57 45Z',4); break;
        case 'dawn': case 'leaf': case 'kite': case 'seraph':
          cut('M0 66Q53 76 104 23Q95 60 49 70L63 51Q38 22 1 25Q15 50 47 56M2 66L76 26',4); break;
        case 'cloud': case 'tide':
          cut('M-5 54Q5 69 27 60C84 30 22 8 19 37C17 50 40 43 32 34M48 45C59 9 94 28 81 49Q77 54 69 42M26 71Q65 42 105 57',4); break;
        case 'lotus': case 'sun':
          cut('M0 69Q10 37 45 68Q21 37 50 22Q79 37 55 68Q90 37 100 69L50 74ZM50 38V58',4); break;
        case 'blossom': case 'equinox':
          cut('M0 64Q50 83 98 32M7 25Q47 19 40 54Q16 57 7 25ZM57 70Q78 39 93 65Q76 77 57 70',4); break;
        case 'raven': case 'frost':
          cut('M-4 72L88 25L77 48L49 52L59 60L11 73M0 45L26 26L48 27',4); break;
        case 'ember': case 'dragon':
          cut('M-6 51Q24 9 64 48Q48 48 40 55Q69 74 104 27Q76 84 14 67L23 48Z',4); break;
        case 'thunder': case 'comet': case 'prism':
          cut('M0 54L48 24L36 47L100 30L38 73L55 51L0 69Z',4); break;
        case 'spire': case 'forge':
          cut('M0 32L50 75L100 32M0 66L50 23L100 66M39 49L50 36L61 49L50 60Z',4); break;
        case 'moon':
          cut('M9 71Q49 62 33 23Q84 68 9 71ZM65 24L70 44L92 50L70 55L65 72L60 54L43 50L60 45Z');
          break;
        case 'thorn':
          cut('M-3 67Q62 28 44 24L64 56L106 30M29 72L72 39L88 68L118 32',4); break;
        case 'wraith':
          cut('M0 57C50 -16 54 130 100 57M0 38C37 5 51 98 76 47Q43 83 54 27',4); break;
        case 'viper':
          for(let x=0;x<100;x+=33.33) cut(`M${x} 20q14 30 42 35l-40 18l19 -17Z`,3);
          break;
        case 'rift':
          cut('M0 26L42 39L17 63L74 29L53 73L100 26M73 62L98 50',4); break;
        case 'elegy':
          cut('M0 64Q32 53 50 23Q70 53 100 64M23 70L50 35L77 70L50 55Z',4); break;
        case 'abyss':
          cut('M-4 40L32 72L22 44L76 71L38 21Q82 58 104 40',5); break;
        case 'monarch':
          cut('M0 25L14 64L35 42L50 73L65 42L86 64L100 25L50 38Z',4); break;
        case 'ruin':
          cut('M0 24L47 72L100 24M0 68L21 54M64 32L38 28L49 50ZM74 49L97 69',4); break;
      }
      c.restore();
    }
    // Swept ribs overlap the repeating frieze at the root.
    for(let i=0;i<3;i++){
      c.save(); c.translate(i*85,0);
      const arch='M0 0L0 89Q68 91 240 22Q81 49 0 0Z';
      c.fillStyle=i%2?'#110e1c':'#2a2330'; c.fill(new Path2D(arch));
      cut(arch,6); cut('M18 27Q92 65 167 40Q88 76 18 59Z');
      c.restore();
    }
    c.restore();
  }
  c.globalAlpha=.77; distress(c,false);
  const map=paintMap(c);
  maps.set(id,map);
  return map;
}

// A second, neutral die for raised leaves and bosses. Reuse it across the
// whole set, including both halves of paired weapons.
function carvingDie() {
  const c=panel(512,128);
  c.fillStyle='#999999'; c.fillRect(0,0,512,128);
  for(let i=0;i<14;i++){
    const x=i*38;
    const d=`M${x-50} 119Q${x} 59 ${x+108} 9L${x+18} 99Z`;
    line(c,d,'#191919',9); line(c,d,'#ededed',3);
  }
  line(c,'M0 11H512M0 107H512','#111',12);
  line(c,'M0 16H512M0 116H512','#fff',4);
  distress(c,false);
  return paintMap(c,true);
}
let die:T.CanvasTexture|undefined;
export function relicSteel(id: Motif, color: number, tint=0) {
  const mat = new T.MeshStandardMaterial({ vertexColors:true, side:T.DoubleSide, metalness:.68, roughness:.43 });
  const map=engraving(id,color);
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms, {uAlloy:{value:new T.Color(tint)},uInlay:{value:map}, uSteel:{value:metal}, uPits:{value:pits},
      uTarnish:{value:wear}, uHide:{value:leather},uDie:{value:die??=carvingDie()}});
    sh.vertexShader='attribute vec3 inlay; varying vec3 vInlay, vRelic;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvInlay=inlay; vRelic=position;');
    sh.fragmentShader='uniform vec3 uAlloy; uniform sampler2D uInlay,uSteel,uPits,uTarnish,uHide,uDie; varying vec3 vInlay,vRelic;\n'+sh.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 relicUV = (vRelic.zy + vRelic.x*vec2(.21,.78))*5.2;
        float hide = max(-vInlay.z,0.);
        float art = 1.-min(1.,abs(vInlay.z-1.));
        float leaf = max(0.,vInlay.z-1.);
        float patina = texture2D(uTarnish,relicUV).r;
        vec3 carving = texture2D(uInlay,vInlay.xy).rgb;
        carving += uAlloy*(.028+.26*carving.g);
        float ribs = texture2D(uDie,vInlay.xy).r;
        float groove = dot(carving,vec3(.25,.62,.13))*art + ribs*leaf*.68;
        float scratches = texture2D(uDie,relicUV*vec2(.58,1.3)).g;
        float speck = texture2D(uDie,relicUV*vec2(1.72,3.46)).g;
        diffuseColor.rgb *= mix(vec3(1.), vec3(.2+1.37*ribs), leaf);
        diffuseColor.rgb += vec3(.18,.16,.14)*max(0.,ribs-.52)*leaf;
        float chisel = clamp(2.6*patina-.47,.27,1.35)*(.82+.44*speck);
        chisel *= .78+min(.55,scratches*.79);
        diffuseColor.rgb=mix(diffuseColor.rgb,carving,art)*chisel*texture2D(uPits,relicUV).r;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.35+.36*(patina-.35)+hide*.42+.22*art-.52*groove,.23,.94);
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor *= 1.-hide*.95;
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 grain=mix(texture2D(uSteel,relicUV).rg,texture2D(uHide,relicUV).rg,hide)-.5;
        normal=normalize(normal+vec3(grain*.35+vec2(dFdx(groove),dFdy(groove))*.62,0.));
      `).replace('#include <opaque_fragment>',`
        float glint=pow(abs(sin(vRelic.z*13.+vRelic.y*20.+normal.y*2.)),8.);
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        vec3 metalColor=diffuseColor.rgb;
        outgoingLight=min(outgoingLight*.47,metalColor*1.02+.036)
          +metalColor*(.43+glint*.76)+vec3(.08,.12,.18)*rim;
        #include <opaque_fragment>
      `);
  };
  mat.customProgramCacheKey=()=> 'jin-relic-steel';
  return mat;
}

// Pulse variations for the new guards. Jin retains the original cycle.
export function enamel(left: boolean, rhythm=0) {
  const mat = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide});
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{uPulse:bladeTime,uHeat:bladeHeat,uPhase:{value:left?Math.PI:0},uRhythm:{value:rhythm}});
    sh.vertexShader='varying vec3 vJewel,vFacet;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvJewel=position; vFacet=normal;');
    sh.fragmentShader='varying vec3 vJewel,vFacet; uniform float uPulse,uHeat,uPhase,uRhythm;\n'+sh.fragmentShader
      .replace('#include <opaque_fragment>',`
        float focus=pow(.5+.5*cos(vJewel.z*13.-uPulse*3.5+uPhase),6.);
        if (uRhythm > .5) {
          float t = uPulse*(1.+.32*uHeat);
          float az = atan(vJewel.y,abs(vJewel.x)+.0001);
          float beat = fract(t*.83);
          if (uRhythm < 1.5) {
            // Two short surges in the ruby, then a wash down the fuller.
            focus = exp(-18.*beat)+.72*exp(-21.*abs(beat-.19))
              + .66*exp(-11.*abs(vJewel.z-1.62*beat+.12));
          } else if (uRhythm < 2.5) {
            focus = pow(.5+.5*cos(az*4.+vJewel.z*19.-t*4.),4.);
          } else if (uRhythm < 3.5) {
            focus = pow(.5+.5*cos(vJewel.z*23.-t*4.6+uPhase+az),5.);
          } else if (uRhythm < 4.5) {
            focus = pow(.5+.5*cos(az*5.+t*3.+uPhase),3.);
          } else if (uRhythm < 5.5) {
            focus = pow(.5+.5*sin(vJewel.z*15.-t*3.3+sin(az+t)),3.);
          } else {
            focus = pow(.5+.5*cos(vJewel.z*17.-t*4.2+uPhase),10.);
          }
          outgoingLight *= .72 + uHeat*.28;
        }
        float facet=clamp(.48+.52*vFacet.y+.38*vFacet.z,.05,1.);
        outgoingLight=outgoingLight*(.48+facet*.8+uHeat+focus*1.24)
          +vec3(.6,.8,1.)*pow(facet,6.)*(.14+.54*focus);
        float glint = pow(abs(sin(117.*vJewel.z+48.*vJewel.y+.5*sin(uPulse*1.6))),14.);
        outgoingLight *= .25+1.08*facet;
        outgoingLight += vec3(.84,.9,1.)*glint*(.14+.44*focus)*facet;
        #include <opaque_fragment>
      `);
  };
  mat.customProgramCacheKey=()=> 'jin-relic-enamel';
  return mat;
}
