import * as THREE from 'three';
import type { TechniqueId } from './techniques';

export type RibbonId = TechniqueId;
type Point = [number, number, number];
const { sin, cos, PI } = Math, tau = PI * 2;
const polar = (angle: number, radius: number, height: number): Point =>
  [sin(angle) * radius, height, cos(angle) * radius];
const variation = (i: number) => (i * .61803398875) % 1;
const cache = new Map<RibbonId, THREE.BufferGeometry>();

// One indexed mesh per silhouette. Each stroke has its own cross section,
// tapered ends and phase. Only the uniforms and object transform animate.
export function specialGeometry(id: RibbonId) {
  const cached = cache.get(id);
  if (cached) return cached;
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [], phase: number[] = [];
  let lane = 0;
  function stroke(steps: number, point: (t: number, edge: number) => Point) {
    const start = xyz.length / 3, seed = variation(++lane);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const taper = Math.pow(Math.max(0, sin(PI * t)), .68);
      for (const side of [-1, 0, 1]) {
        xyz.push(...point(t, side * taper));
        phase.push(seed);
        uv.push(t, side);
      }
      if (!i) continue;
      for (let s = 0; s < 2; s++) {
        const a = start + (i - 1) * 3 + s;
        indices.push(a, a+1, a+3, a+1, a+4, a+3);
      }
    }
  }
  function around(n: number, draw: (a: number, v: number, i: number) => void) {
    for (let i = 0; i < n; i++) draw(i*tau/n, variation(i+1), i);
  }
  switch (id) {
    case 'siega': // hooked blades cut across a counter-rotating inner wheel
      around(6,(a,v) => {
        stroke(42,(t,s) => polar(a+t*.97+s*.065,.36+.76*sin(t*1.93)+s*.085,1.5*sin(5*t)+s*.54));
        for (const edge of [-1,1]) stroke(40,(t,s) =>
          polar(a+.96*t-.35,.86+.18*t+.045*edge+s*.02,1.34*sin(4*t-1.7)+edge*.22+s*.13));
        stroke(24,(t,s) => polar(a+.78*t,.22+.46*t+.035*s,.14+v+2.2*t*t));
      });
      break;
    case 'gemelos': // curling spine, swept fins and long streamers along each mirrored jet
      around(7,(a,v) => stroke(70,(t,s) => {
        const r = (.16+t)*(.93+v*.5), twist = a+12*t;
        return [(.4+t*5.1)*sin(t*8.46)+r*(cos(twist)+s*.43),
          .4+1.24*sin(8*t)+r*(sin(twist)+.4*s)+t*t*2.2, .5+15.2*t];
      }));
      for (let i=0;i<9;i++) stroke(34,(t,s) => {
        const f = i/8;
        return [(2.2+f*6.2)*t+.54*sin(13*t+f)+s*(.12+t*.24),
          .5+t*t*(3+2*sin(i*4))+.6*sin(13*t+f*3)+s*.37, .3+t*(15.2-f*f*2.8)];
      });
      break;
    case 'leviatan': // a curling breaker surrounding a twisting column of water
      around(19,(a,v,i) => {
        stroke(44,(t,s) => polar(a+1.36*t+s*.127,.18+.78*t+.065*s,
          .14+(i%2 ? 4.6 : 2.5+v)*sin(PI*t)+.48*s));
        stroke(32,(t,s) => polar(a+.6*t+.14*s,.9+.11*sin(4.5*t)+s*.028,
          .12+t*(1.8+v)+.66*sin(t*PI)));
      });
      around(7,a => stroke(58,(t,s) =>
        polar(a+9*t+s*.27,.09+.26*(1-t)**2+.12*t**3+.03*s, .1+t*7+.46*s)));
      break;
    case 'juicio': // a suspended pair of hexagrams with six lightning rods
      around(6,a => {
        for (const y of [.22,3.26]) stroke(20,(t,s) => {
          const b = a+2*PI/3, r = 2.05;
          return [r*((1-t)*sin(a)+t*sin(b))+.16*s*sin(a+PI/3), y+.14*s,
            r*((1-t)*cos(a)+t*cos(b))+.16*s*cos(a+PI/3)];
        });
        stroke(22,(t,s) => polar(a+.08*sin(16*t)+.05*s,2-.8*sin(t*PI)+.11*s,t*4.5));
      });
      break;
    case 'catedral': // faceted spires joined by pointed arches and ribs of an ice vault
      around(10,(a,_,i) => {
        const peak = i%2 ? 4.7 : 6.8;
        for (const sign of [-1,1]) {
          stroke(26,(t,s) => polar(a+(sign+s)*.045*sin(PI*t),.96+.055*s-.06*t,peak*t));
          stroke(36,(t,s) => polar(a+sign*PI/10*(1-cos(t*PI/2))+.021*s,.96+.023*s,
            4.4*t**.8+.27*s));
        }
        stroke(42,(t,s) => polar(a+.15*t+.035*s,.94*(1-t*t)+.017*s,
          3.6+3.8*t+.25*s));
        stroke(24,(t,s) => polar(a+t*.63,.95+.021*s,.6+.58*sin(PI*t)+.16*s));
      });
      break;
    case 'guadanas': // three swept blades and split wakes
      around(3,a => {
        stroke(44,(t,s) => polar(a+1.91*t,.75+.25*t+s*.11,.95+.48*sin(5*t+a)+.31*s));
        for (const side of [-1,1]) stroke(32,(t,s) =>
          polar(a-.64+2.37*t,.94+.12*side*(1-t)+s*.019,.96+.5*sin(5*t+a)+side*.28+.06*s));
      });
      break;
    case 'aliento': // twisted jets spread from the muzzle to the cone edge
      around(29,(a,v,i) => stroke(38,(t,s) => {
        const r = t*(.74+.26*v), side = (i-14)/14;
        return [r*(side*.55+.052*sin(a+14*t)+.068*s),1.24+r*(1.22*sin(a+8*t)+s*.95)+r**4*1.4,
          r*(1-.13*side*side)];
      }));
      break;
    case 'geiser': // two tiers of breaking jets and a curling central spout
      around(19,(a,v,i) => stroke(34,(t,s) =>
        polar(a+.88*t+.13*s,.17+t*t*(1.7+v*2.1)+s*.22,.1+4*t*(1-t)*(i%2 ? 2.1 : 3.5+v)+s*.24)));
      around(6,a => stroke(40,(t,s) =>
        polar(a+6*t,.24+.88*t*t+.35*s, t*6.6+.27*s)));
      break;
    case 'cadena':
      around(5,(a,v) => stroke(28,(t,s) =>
        polar(a+t*2.63,.76+.2*sin(t*21+a)+.1*s,(t-.5)*2.8+.33*sin(t*13+v)+s*.17)));
      break;
    case 'prision': // paired facets of a six-pointed ice rose
      around(12,(a,v,i) => {
        const h = i%2 ? 2.8 : 5.1+v;
        for (const sign of [-1,1]) stroke(18,(t,s) =>
          polar(a+sign*(.074+s*.079)*sin(PI*t),1-.47*t**3+.08*s,h*t));
        stroke(25,(t,s) => polar(a+.55*t,.94+.032*s,.15+1.76*sin(PI*t)+.14*s));
      });
      break;
    case 'fenix': // a swept wing, two rows of pinions, a hooked beak and trailing fire
      for (const sign of [-1, 1]) {
        for (let i=0; i<18; i++) stroke(32, (t,s) => {
          const f = i/17, w = sin(PI*t);
          return [sign*(.12 + t*(5.15-3.7*f) + w*.73 + s*.24),
            .26+w*(1.4-f)+t*(1.1-1.9*f)+s*.17,
            .65-t*(.4+3.8*f)+w*.86+s*.29];
        });
        stroke(26, (t,s) => [sign*(.13+s*.26)*sin(PI*t),.13+sin(2.7*t)*.86+s*.38,t*3-1.24]);
      }
      around(9, (a,v) => stroke(30,(t,s) =>
        [sin(a)*t*1.48+.39*t*sin(t*7)+s*.24,.21+cos(a)*t+.46*sin(5*t)+s*.26,-t*(4+v*3)]));
      break;
    case 'caldera': // curved molten teeth close on the centre
      around(16,(a,v,i) => {
        stroke(32,(t,s) => polar(a+s*.21, .96-.74*t*t+.14*sin(PI*t)+.08*s*s,
          .06+t*(i%2 ? 3.1 : 4.6+v)));
        stroke(21,(t,s) => polar(a+.16*sin(17*t+i)+s*.05,.98*t,.08+.07*s));
      });
      break;
    case 'corona':
      around(12,(a,v,i) => {
        for (const sign of [-1,1]) stroke(20,(t,s) =>
          polar(a+sign*.3*(1-t)+.034*s,.78+.22*t+.03*s,.15+t*t*(i%2 ? 1.6 : 3.4)+s*.25));
        stroke(30,(t,s) => polar(a+t*1.7,.76+s*.064,.46+.31*sin(t*6+a)+v*.31+s*.14));
      });
      break;
    case 'solNegro': // accretion streams, bent out of plane around the dark core
      around(13,(a,v,i) => stroke(70,(t,s) => {
        const r = 1.14+(1-t)**2*(4+v*4)+s*(.38-.22*t);
        return polar(a+t*7.3,r, .23*s+r*.21*sin(a+t*7.3)+.46*sin(5*t+i)*(1-t));
      }));
      for (const sign of [-1,1]) around(4,a => stroke(38,(t,s) =>
        polar(a+5*t,.21+.74*(1-t)**3+.18*s, sign*(.94+4.6*t))));
      break;
    case 'espectros':
      around(8,a => {
        for (const sign of [-1,1]) stroke(32,(t,s) =>
          polar(a+PI/8+sign*(.28*sin(t*PI)+.06*s),1.1+2.1*t+.12*s,.1+sin(t*PI)*2.65+.24*s));
      });
      break;
    case 'feijian':
      around(6,a => stroke(40,(t,s) =>
        polar(a-2.2*(1-t),1.85+(1-t)*2.2+.18*s,.42+1.66*t+.27*s+.42*sin(a+5*t))));
      break;
    case 'sutras':
      around(6,a => stroke(36,(t,s) =>
        polar(a+.66*cos(t*PI)+s*.084,2.04+s*.16,.14+2.6*sin(t*PI)+s*.1)));
      break;
    case 'iai':
      for (const sign of [-1,1]) around(4,(a,v) => stroke(32,(t,s) =>
        [sign*((t-.5)*4.7+.4*cos(a)),.14+t*(2.4+v)+s*.21,.27*sin(t*5+a)+s*.2]));
      break;
    case 'viento':
      for (const sign of [-1,1]) around(6,(a,v) => stroke(36,(t,s) =>
        [sign*t, .94+.82*sin(a+t*4)+.18*s, -t*t-(1-t)*v*1.2+s*.26]));
      break;
    case 'fuego': // separated tongues with a folded tip, rising from the front
      around(43, (a,v,i) => stroke(21, (t,s) =>
        polar(a + .045*sin(8*t+i) * t + s*(.03+.028*v), .97+t*t*.07+.026*s*s, .14+t*(1.7+v*2.6))));
      break;
    case 'agua': // crests curling over the breaking wave
      around(15, (_,v,i) => stroke(30, (t,s) => {
        const theta = t * 4.35;
        return polar((i-7)*.134 + .076*t + s*.088, .86-.125*cos(theta)+s*s*.018,
          .23 + (1.16+v*.58)*(1+sin(theta-1.35)) + s*.19);
      }));
      break;
    case 'campana': // interlocking bronze arches with a suspended clapper
      around(16, a => {
        for (const sign of [-1,1]) stroke(18, (t,s) =>
          polar(a+sign*.21*(1-t), .985+.021*s, .18+sin(t*1.94)*1.55 + .55*t**6 + s*.14));
        stroke(8, (t,s) => polar(a+s*.029, 1, .74+1.36*t));
      });
      break;
    case 'petalos':
      around(12, (a,v) => stroke(32, (t,s) =>
        polar(a + .96*t + s*.19*(1.2-t*.55), .19+.81*t, .16+t*t*(1.5+v*1.6)+.52*s*s+.29*sin(t*8))));
      break;
    case 'palma': // Frame the hand with two whorls, leaving the centre clear for the seal.
      around(20, (a,_,i) => stroke(28, (t,s) =>
        polar(a+s*.18, .68+(i%2 ? .36 : .22)*sin(t*1.52), .1+t**3*(i%2 ? 1.36 : 2.05)+s*s*.31)));
      break;
    case 'rueda':
      around(6, (a,v) => stroke(52, (t,s) =>
        polar(a+t*5.4, 1-.8*t+s*.037, .14+t*(1.1+v)+.28*s+.26*sin(6*t+a))));
      break;
    case 'tornado':
      around(8, (a,v) => stroke(56, (t,s) =>
        polar(a+7*t, (1-.89*t+.043*s)*(1-v*.28), .12+t**4*(3+v*2)+s*.3)));
      break;
    case 'cuatroLlamas':
      around(4, a => {
        for (const offset of [0,.42]) stroke(42, (t,s) =>
          polar(a+t*4.5+offset+s*.23, (.48+sin(PI*t))*(1-offset)+s*.18, .05+t*(4.6-offset*2)));
      });
      break;
    case 'flechas': // long flight feathers, short overlapping coverts
      for (const sign of [-1,1]) for (const row of [0,1]) {
        for (let i=0; i<11; i++) stroke(24, (t,s) => {
          const h = i/10, span = (1-row*.39)*(1-h*.5);
          return [sign*(.16+span*(5.3*t-.38*sin(PI*t))+.08*s),
            1.18+span*(t*(3.1-5.2*h)+sin(PI*t)*1.31)+s*.26, -.23-span*(t*t*2.2+h*.85*t)+row*.21+.1*s*s];
        });
      }
      break;
    case 'rayo': // three hooked thunder crests, split into branching discharges
      around(3, a => {
        stroke(36, (t,s) => polar(a+2*t, 1.8-.72*t*t+s*.34*t, .18+.13*s+.32*t));
        for (const side of [-1,1]) stroke(13, (t,s) =>
          polar(a+side*(.25*t+.14*sin(47*t))+.066*s, 1.47-t*.9+.13*cos(33*t), .12+t*3.6));
      });
      break;
    case 'tajos':
      around(7, (a,v) => stroke(26, (t,s) => {
        const x = (t-.5)*(4.2+v*3.8), y = .37*sin(PI*t)+s*.115;
        return [x*cos(a)-y*sin(a), x*sin(a)+y*cos(a), x*(v-.5)+s*.07];
      }));
      break;
    case 'meteoro':
      around(21, (a,v) => stroke(24, (t,s) =>
        polar(a+.15*t+.078*s, t*(.57+v*.45), .12+4*t*(1-t)*(1+v*3.7)+.26*s)));
      break;
    case 'hielo': // wind-carved glacial veins with bifurcating branches
      around(13, (_,v,i) => {
        const angle = (i-6)*.127+.044*sin(i*8);
        const vein = (t:number,s:number,branch:number) =>
          polar(angle+.07*sin(8*t+i)+s*.026+branch, .09+t*(.68+.23*v), 1.38-t+.33*sin(t*10+i)*t+.27*s+t*t*v*1.65);
        stroke(36, (t,s) => vein(t,s,0));
        for (const sign of [-1,1]) stroke(12, (t,s) => vein(.57+.34*t,s*.45,sign*t*.094));
      });
      break;
    case 'tierra':
      for (const sign of [-1,1]) for (const arm of [-1,1]) {
        stroke(10, (t,s) => [sign*t, .14+.016*s+.04*sin(17*t), arm*(t*.91+.24*sin(t*29))+.125*s]);
        stroke(10, (t,s) => [sign*(.4+.38*t+.08*cos(29*t)+s*.056), .09+t*2.5, arm*(.48+.26*sin(15*t))]);
      }
      break;
    default: throw new Error('Unknown technique ' + (id satisfies never));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  geometry.computeBoundingSphere();
  cache.set(id, geometry);
  return geometry;
}
