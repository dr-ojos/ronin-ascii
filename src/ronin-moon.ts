// The ronin's own signature on every melee strike: a crescent of sumi ink with a silver edge, over
// the elemental cut. The chain builds up to a moon that leaves the blade, the iai is a cut that only
// opens once the sword has gone by, and K+L splits a full moon in two.
// All of it is cosmetic: damage, reach and timing stay in combat-moves.ts.
import * as THREE from 'three';
import { bladeSplinters, impactStroke } from './combat-strokes';
import type { Strike } from './combat-moves';
import { flare } from './flare';
import { impactRing } from './fx';
import { cameraKick } from './hit-feel';
import { CLS, markCombatFx, tagMat } from './materials';
import type { ElementInk } from './melee-elements';
import { spray } from './particles';
import { quality } from './quality';
import { panOf, sfx } from './sfx';
import { state } from './state';
import { strikeMaterials } from './strike-materials';
import { surfaceNoise } from './surfaces';
import type { Enemy } from './types';
import { addVfxProp } from './vfx-art';

const SILVER = 0xe6f1ff, STEEL = 0x9cc4ff;
const crescent = new THREE.PlaneGeometry(1, 1, 88, 5), disc = new THREE.PlaneGeometry(2, 2);
const inkPool = strikeMaterials(6), moonPool = strikeMaterials(2);
/** The Mixto glyph pass exposes the effects much more than the 3D view. */
const exposure = () => state.viewMode === 'hybrid' ? .5 : 1;

function takeInk(uniforms: THREE.ShaderMaterial['uniforms']) {
  return inkPool.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true, toneMapped:false,
    vertexShader: /* glsl */`
      uniform float age, arc, reach, tilt, height, belly;
      uniform bool plunge;
      varying vec2 st;
      void main(){
        st = uv;
        float s = 2.*uv.x-1., bend = 1.-s*s;
        float open = 1.-pow(1.-min(1.,age*3.2),3.);
        // Pointed horns and a full belly, as a brush pressed halfway through the stroke.
        float width = reach*belly*pow(max(0.,bend),.8)*(.6+.4*open);
        float r = reach*(.9+.1*open)-width*(1.-uv.y);
        vec3 p;
        if(plunge){
          float a = mix(2.25,-.06,uv.x);
          p = vec3((uv.y-.5)*width*.9, .12+sin(a)*r*.86, cos(a)*r);
        } else {
          float a = s*arc;
          p = vec3(sin(a)*r, height-tilt*sin(clamp(a,-1.5708,1.5708))+(1.-uv.y)*width*.34, cos(a)*r);
        }
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform sampler2D tile;
      uniform vec3 glow, edge;
      uniform float age, gain, phase, arc, wash;
      void main(){
        float u = st.x, d = 1.-st.y;
        float head = .3+age*7.;
        float drawn = 1.-smoothstep(head-.1,head,u);
        // Bristles run the length of the stroke and dry out towards the inside.
        float bristle = texture2D(tile,vec2(u*.11+phase,d*1.9+phase)).g;
        float grain = texture2D(tile,vec2(u*1.3-age*.18,d*.6)+phase).r;
        float dry = .58*bristle+.42*grain;
        float gone = smoothstep(.22,1.,age+.24*(1.-u)-.12);
        float body = smoothstep(.0,.16,dry+.34-d*.5-gone*1.12);
        body *= mix(1.,smoothstep(.34,.53,bristle),smoothstep(.12,.7,d+gone*.6));
        float aa = fwidth(d);
        float lip = 1.-smoothstep(.02,.055+aa,d);
        float rim = exp(-d*15.);
        float thread = (1.-smoothstep(.0,.02+aa,abs(d-.3-.09*(grain-.5))))*smoothstep(.45,.62,bristle);
        float spark = exp(-abs(u-head+.05)*20.);
        float fade = 1.-smoothstep(.5,1.,age);
        vec3 col = vec3(.008,.011,.026)+glow*(.2*rim+.1*grain*(1.-d));
        col += edge*(rim*.5+thread*.62);
        col += vec3(.9,.96,1.)*(lip*1.5+spark*.5*exp(-d*9.));
        float light = clamp(lip+.6*rim+.5*thread,0.,1.);
        float tips = smoothstep(0.,.05,u)*(1.-smoothstep(.95,1.,u));
        float a = max(body*wash,light*(1.-gone))*drawn*fade*tips;
        if(a<.012) discard;
        gl_FragColor = vec4(col,min(1.,a)*gain);
        #include <colorspace_fragment>
      }`
  }), CLS.fx));
}

function takeMoon(uniforms: THREE.ShaderMaterial['uniforms']) {
  return moonPool.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true, toneMapped:false,
    vertexShader: /* glsl */`
      uniform float radius;
      varying vec2 st;
      void main(){
        st = position.xy*1.45;
        vec4 mv = modelViewMatrix*vec4(0.,0.,0.,1.);
        mv.xy += st*radius;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform sampler2D tile;
      uniform vec3 glow, edge;
      uniform float age, gain;
      void main(){
        // Each half slides along the cut, away from the other.
        vec2 along = normalize(vec2(.42,1.)), across = vec2(along.y,-along.x);
        float side = dot(st,across) < 0. ? -1. : 1.;
        float slide = smoothstep(.08,.58,age);
        vec2 p = st-side*(across*.16+along*.42)*slide;
        float cut = dot(p,across)*side;
        float r = length(p), aa = fwidth(r)+.006;
        float inside = (1.-smoothstep(1.-aa,1.+aa,r))*smoothstep(0.,aa,cut);
        float sea = texture2D(tile,p*.21+.37).r*.6+texture2D(tile,p*.56).g*.4;
        // Lit from one side, so that it reads as a moon and never as a bubble.
        float lit = smoothstep(-.35,.95,dot(p,vec2(-.62,.78))+.35*(sea-.5));
        float limb = smoothstep(.93,.985,r);
        vec3 col = mix(vec3(.2,.29,.52),vec3(.96,.98,1.),lit*(.55+.6*smoothstep(.36,.6,sea)));
        // The shaded side stays thin: the fight goes on behind it.
        float a = inside*(.36+.5*lit*(.5+.5*smoothstep(.3,.62,sea))+.4*limb*(.35+.65*lit));
        float halo = exp(-max(0.,r-1.)*9.)*(1.-inside)*.26*(1.-slide);
        col = mix(col,mix(glow,edge,.4),halo*step(1.,r));
        float slit = exp(-abs(dot(st,across))*mix(95.,26.,slide))*(1.-smoothstep(.9,1.42,abs(dot(st,along))));
        slit *= 1.-smoothstep(.1,.62,age);
        col += (edge*.6+vec3(.8))*slit;
        a = max(max(a,halo),slit)*smoothstep(0.,.07,age)*(1.-smoothstep(.42,1.,age));
        a *= 1.-smoothstep(1.2,1.45,max(abs(st.x),abs(st.y)));
        if(a<.01) discard;
        gl_FragColor = vec4(col,min(1.,a)*gain);
        #include <colorspace_fragment>
      }`
  }), CLS.fx));
}

const colors = (ink: ElementInk) => ({
  tile:{ value:surfaceNoise() }, age:{ value:0 }, gain:{ value:1 },
  glow:{ value:new THREE.Color(ink.glow) }, edge:{ value:new THREE.Color(ink.edge) }
});

interface Layer {
  arc: number; reach: number; tilt: number; height: number; belly: number; wash: number;
  /** seconds after the strike, and metres it flies on ahead of the blade */
  delay?: number; travel?: number; life: number; plunge?: boolean;
}
function crescentAt(origin: THREE.Vector3, yaw: number, ink: ElementInk, o: Layer) {
  const uniforms = { ...colors(ink), phase:{ value:Math.random() },
    arc:{ value:o.arc }, reach:{ value:o.reach }, tilt:{ value:o.tilt }, height:{ value:o.height },
    belly:{ value:o.belly }, wash:{ value:o.wash }, plunge:{ value:!!o.plunge } };
  const mat = takeInk(uniforms), mesh = markCombatFx(new THREE.Mesh(crescent, mat));
  const delay = o.delay ?? 0, x = Math.sin(yaw), z = Math.cos(yaw);
  mesh.name = 'ronin-moon';
  mesh.position.copy(origin);
  mesh.rotation.y = yaw;
  mesh.frustumCulled = false;   // the GPU bends the unit strip out to the reach of the weapon
  mesh.renderOrder = 1;
  mesh.visible = !delay;
  addVfxProp(mesh, [], delay+o.life, p => {
    const t = Math.max(0, p.t-delay)/o.life;
    mesh.visible = p.t >= delay;
    uniforms.age.value = t;
    uniforms.gain.value = exposure();
    if (o.travel) {
      const far = o.travel*(1-(1-t)**2.4);
      mesh.position.set(origin.x+x*far, origin.y, origin.z+z*far);
    }
  }).cleanup = () => inkPool.release(mat);
}

/** Silver splinters thrown off the edge, in the direction the blade travels. */
function shed(origin: THREE.Vector3, yaw: number, o: Layer, count: number) {
  const at = new THREE.Vector3(), drift = new THREE.Vector3(), way = Math.sign(o.arc);
  for (let i = 0; i < count; i++) {
    const a = ((i+.5)/count*2-1)*o.arc, x = Math.sin(yaw+a), z = Math.cos(yaw+a), r = o.reach*.94;
    at.set(origin.x+x*r, origin.y+o.height-o.tilt*Math.sin(a), origin.z+z*r);
    drift.set(z*way*3.4+x*1.6, 1.5, -x*way*3.4+z*1.6);
    bladeSplinters(at, drift, i%3 ? SILVER : STEEL);
  }
}

interface Blow { combo: number; index: number; last: boolean; compact: boolean; combined: boolean; sweep: boolean }
export function roninMoon(origin: THREE.Vector3, yaw: number, reach: number, strike: Strike, ink: ElementInk,
  { combo, index, last, compact, combined, sweep }: Blow) {
  compact ||= quality === 'baja';
  const heading = yaw+(strike.offset ?? 0);
  if (combined) return splitMoon(origin, heading, reach, ink, compact);
  const heavy = combo === 3 && !sweep, finisher = combo === 2 && !sweep && last;
  // Follow the hand: the same alternation as the elemental cut under it.
  const way = (combo === 1 || combo === 3) !== (index%2 === 1) ? -1 : 1;
  const full = strike.arc === Math.PI, thrust = strike.arc < .6;
  const main: Layer = {
    arc:way*(full ? 2.5 : thrust ? .3 : Math.min(1.75, strike.arc*1.08)),
    reach:reach*(thrust ? 1 : full ? .87 : .88), tilt:full || sweep ? .16 : heavy ? .2 : (index%2 ? -1 : 1)*(combo === 1 ? 1.02 : .86),
    height:full ? .92 : 1.12, belly:thrust ? .74 : heavy ? .46 : finisher ? .36 : combo === 1 ? .4 : .36,
    wash:heavy || finisher ? .92 : .8, life:(heavy ? .56 : finisher ? .5 : .38)*(last ? 1 : .8)
  };
  crescentAt(origin, heading, ink, main);
  shed(origin, heading, main, compact ? 3 : heavy || finisher ? 11 : 5);
  if (!last || sweep) return;
  // The finishers let go of the crescent: it flies off the edge and thins out just past the reach.
  if (heavy || finisher) {
    crescentAt(origin, heading, ink, { ...main, arc:-way*(thrust ? .42 : 1.02), reach:reach*.86, tilt:heavy ? -.3 : .42*way,
      height:1.04, belly:.2, wash:.7, delay:.05, travel:heavy ? 2.1 : 1.5, life:.42 });
  }
  if (heavy && !compact) {
    crescentAt(origin, heading, ink, { ...main, arc:way*.86, reach:reach*.74, tilt:.62*way,
      height:1.2, belly:.13, wash:.55, delay:.11, travel:2.7, life:.36 });
  }
}

/** K+L: the blade comes down through a full moon and each half slides away. */
function splitMoon(origin: THREE.Vector3, yaw: number, reach: number, ink: ElementInk, compact: boolean) {
  crescentAt(origin, yaw, ink, { arc:1, reach:reach*1.04, tilt:0, height:0, belly:.42, wash:.95, life:.6, plunge:true });
  const uniforms = { ...colors(ink), radius:{ value:compact ? 1.2 : 1.55 } };
  const mat = takeMoon(uniforms), mesh = markCombatFx(new THREE.Mesh(disc, mat));
  mesh.name = 'ronin-full-moon';
  mesh.position.set(origin.x+Math.sin(yaw)*1.5, origin.y+2.5, origin.z+Math.cos(yaw)*1.5);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  addVfxProp(mesh, [], .78, p => {
    uniforms.age.value = p.t/p.life;
    uniforms.gain.value = state.viewMode === 'hybrid' ? .2 : .9;
  }).cleanup = () => moonPool.release(mat);
  const at = new THREE.Vector3(origin.x+Math.sin(yaw)*1.65, origin.y+.3, origin.z+Math.cos(yaw)*1.65);
  spray('glow', at, SILVER, compact ? 10 : 26, 3.4, .1, { color2:ink.edge, gravity:-1.4, life:1.1, drag:.93, flutter:.8, jitter:.7 });
}

/** The cut opens a beat after the blade has passed: a hairline first, then steel and light. */
export function moonSever(en: Enemy, contact: THREE.Vector3, yaw: number, slope: number, ink: ElementInk, order: number) {
  const offset = contact.clone().sub(en.g.position), at = contact.clone(), drift = new THREE.Vector3();
  const delay = .15+.045*order, size = Math.min(1.7, Math.sqrt(en.scale));
  let opened = false;
  const anchor = new THREE.Object3D();
  addVfxProp(anchor, [], delay+.06, p => {
    if (opened || p.t < delay) return;
    opened = true;
    if (en.g.parent) at.copy(en.g.position).add(offset);
    impactStroke(at, yaw, slope, SILVER, 1.75*size, false, false);
    impactStroke(at, yaw, slope-.5, ink.glow, 1.15*size, false, false);
    flare(at, SILVER, { size:.62*size, life:.26 });
    for (const side of [-1, 1]) {
      drift.set(Math.cos(yaw)*side*4.6, 1.6+slope*side, -Math.sin(yaw)*side*4.6);
      spray('streak', at, SILVER, quality === 'baja' ? 6 : 13, 4.6, .038, { color2:ink.edge, gravity:13, life:.56, drag:.965, drift });
    }
    if (order) return;   // one ring, one jolt and one ring of steel for the whole group
    impactRing(at, ink.edge, 2.8);
    cameraKick(Math.sin(yaw), Math.cos(yaw), 1.3);
    state.shake = Math.max(state.shake, .26);
    sfx.technique('iai', 'strike', panOf(at.x, at.z), .5);
  });
}

export function moonPrograms() {
  const ink = takeInk({}), moon = takeMoon({});
  inkPool.release(ink);
  moonPool.release(moon);
  return [new THREE.Mesh(crescent, ink), new THREE.Mesh(disc, moon)];
}
