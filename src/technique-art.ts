import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { spray, type ParticleKind } from './particles';
import { TECHNIQUES, type TechniqueId } from './techniques';
import { castThreads, type CastPattern } from './eteru-magic';
import { techniqueFlash } from './technique-flash';
import { ribbons } from './special-ribbons';
import { JADE_ORBIT } from './jade-flight';
import { spiritImpact } from './eteru-combat';
import type { ElementInk } from './melee-elements';

type Finish = { kind: ParticleKind; tint: number; gravity: number; life: number; spin?: number };
const steel = { kind: 'streak', tint: 0xbddaff, gravity: 15, life: .52 } as const;
const bronze = { kind: 'ember', tint: 0xff8a24, gravity: 1, life: .95 } as const;
const flame = { kind: 'streak', tint: 0xff3806, gravity: 10, life: .64 } as const;
const leaves = { kind: 'petal', tint: 0x38c679, gravity: 2, life: 1.25, spin: 9 } as const;
const finish: Record<TechniqueId, Finish> = {
  siega: { ...leaves, tint: 0xffda52 }, gemelos: flame, leviatan: { ...steel, tint: 0x1056ef },
  juicio: { ...steel, tint: 0xab29fa }, catedral: { ...steel, tint: 0x607fff, gravity: 7 },
  guadanas: leaves, aliento: flame, geiser: { ...steel, tint: 0x10befc, gravity: 18 },
  cadena: { ...steel, tint: 0x963dff }, prision: { ...steel, tint: 0x52baff, gravity: 9 },
  fenix: flame, caldera: { ...flame, tint: 0xdb0821 }, corona: { ...steel, tint: 0x02d7c9 },
  solNegro: { kind: 'glow', tint: 0x751cef, gravity: -1, life: 1.32 },
  tajos: steel, iai: steel, feijian: { ...steel, tint: 0x42ffac },
  rueda: bronze, sutras: bronze, campana: bronze, palma: { ...steel, tint: 0xffbd42 },
  viento: leaves, tornado: leaves, petalos: { ...leaves, tint: 0xfe569f, spin: 6 },
  flechas: { ...steel, tint: 0xff7bad }, hielo: { ...steel, tint: 0x43bbff, gravity: 7 },
  fuego: flame, cuatroLlamas: flame, meteoro: flame, tierra: { ...flame, gravity: 21, tint: 0xff962e },
  agua: { ...steel, tint: 0x0bbfcf, gravity: 19 }, rayo: { ...steel, tint: 0x5387ff },
  espectros: { kind: 'glow', tint: 0x3652eb, gravity: -2, life: 1.14 }
};

// Shape the instant of release. The individual techniques own their lasting
// effects, hit times, directions and range.
const releases: Record<TechniqueId, [CastPattern,ElementInk['id'],number]> = {
  siega:['spiral','viento',3.7], gemelos:['plume','fuego',4.2], leviatan:['blast','agua',4.1],
  juicio:['cross','rayo',4.3], catedral:['bloom','hielo',4.6],
  guadanas:['spiral','viento',2.6], aliento:['plume','fuego',2.3], geiser:['spire','agua',2.4],
  cadena:['cross','rayo',2.6], prision:['bloom','hielo',3.1],
  fenix:['bloom','fuego',3.4], caldera:['plume','fuego',3.1], corona:['spire','viento',3.2],
  solNegro:['spiral','rayo',3.8],
  tajos:['cross','hielo',2.15], iai:['cross','rayo',2.56], feijian:['bloom','viento',2.5],
  rueda:['spiral','fuego',2.18], sutras:['bloom','hielo',1.84], campana:['blast','agua',2.94],
  palma:['spire','fuego',1.85], viento:['cross','viento',2.17], tornado:['spiral','viento',2.68],
  petalos:['bloom','viento',3.06], flechas:['spire','hielo',2.6], hielo:['cross','hielo',2.35],
  fuego:['plume','fuego',2.36], cuatroLlamas:['bloom','fuego',2.66], meteoro:['plume','fuego',2.98],
  tierra:['blast','fuego',2.53], agua:['blast','agua',2.28], rayo:['spire','rayo',3.13],
  espectros:['spiral','rayo',2.37]
};

function techniqueInk(id: TechniqueId): ElementInk {
  return {id:releases[id][1],glow:finish[id].tint,edge:TECHNIQUES[id].color};
}

export function releaseFlourish(id: TechniqueId, at: THREE.Vector3, yaw: number) {
  const [pattern,,size]=releases[id];
  castThreads(at,yaw,techniqueInk(id),pattern,size);
  techniqueFlash(at.clone().setY(at.y+1.35), TECHNIQUES[id].color, size*1.42);
  if (id === 'espectros' || id === 'feijian' || id === 'sutras') {
    ribbons(id,at,id === 'feijian' ? JADE_ORBIT : 1.22,(mesh,t) => {
      if (id !== 'espectros') mesh.position.copy(at);
      mesh.rotation.y = yaw + (id === 'feijian' ? 4*Math.PI*t*(.35+.65*t) : id === 'sutras' ? 2*t : 0);
      const k = Math.min(1,t*6);
      mesh.scale.set(k,k*(1+.23*Math.sin(t*7)),k);
    });
  }
}

// A fast core that follows the blow and lighter particles that linger in its wake.
// Use the shared sprite pools even for very short hits (arrows, repeated cuts and burn ticks).
export function fragments(id: TechniqueId, at: THREE.Vector3, color: THREE.ColorRepresentation,
  count: number, speed: number, size: number, drift?: THREE.Vector3) {
  const { kind, tint, gravity, life, spin } = finish[id];
  // Skip charging motes, periodic damage and small trail emissions.
  if (count>=20 && speed>=4 && color!==0xffffff) {
    spiritImpact(at,drift ? Math.atan2(drift.x,drift.z) : 0,techniqueInk(id),Math.min(1.5,.5+count*.011));
  }
  const sharp = kind === 'streak';
  spray(kind, at, color, Math.ceil(count * .54), speed * (sharp ? 1.4 : .85), size * (sharp ? .14 : .74),
    { gravity, life, spin, color2: tint, drag: sharp ? .972 : .946, flutter: spin ? 1.6 : .3, drift });
  if (count > 6) spray('glow', at, color, Math.ceil(count * .19), speed * .52, size * .68,
    { gravity: -.72, life: life * 1.3, drag: .93, flutter: .8, color2: tint, jitter: .16 });
}

// Curved, tapered ribbons stream towards the hands. Animate the luminous leading edge along
// each path in one draw, with a small offset between paths so they don't arrive all at once.
export function gathering(id: TechniqueId) {
  const style = finish[id], sharp = style.kind === 'streak';
  const count = sharp ? 11 : 7;
  const position: number[] = [], uv: number[] = [], indices: number[] = [];
  const segments = 24;
  for (let lane = 0; lane < count; lane++) {
    const phase = lane * 2 * Math.PI / count;
    const bend = (sharp ? .57 : 1.92) * (lane % 3 === 0 ? -.75 : 1);
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, a = phase + u * bend;
      const r = .34 + (1 - u) * (3.1 + .85 * Math.sin(lane * 13));
      const height = .18 + 1.05 * u + (.45 + .42 * Math.sin(phase * 2)) * Math.sin(Math.PI * u);
      const width = .018 + .075 * Math.sin(u * Math.PI);
      const k = position.length / 3;
      for (const side of [-1, 1]) {
        position.push(Math.sin(a) * (r + side*width), height + side*width, Math.cos(a) * (r + side*width));
        uv.push(u + (lane % 4) * .044, side);
      }
      if (i < segments) indices.push(k,k+1,k+2, k+1,k+3,k+2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const mat = tagMat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      edge: { value: new THREE.Color(TECHNIQUES[id].color) },
      tail: { value: new THREE.Color(style.tint) }, travel: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float travel;
      uniform vec3 edge, tail;
      varying vec2 vUv;
      void main(){
        float d = travel - vUv.x;
        float mask = smoothstep(0.,.06,d) * (1.-smoothstep(.07,.57,d));
        float spine = exp(-12.*vUv.y*vUv.y);
        vec3 col = mix(tail, edge, spine) + vec3(.9)*spine*exp(-d*d*70.);
        gl_FragColor = vec4(col, mask*(spine+.27*(1.-abs(vUv.y))));
      }`
  }), CLS.fx);
  return new THREE.Mesh(geo, mat);
}
