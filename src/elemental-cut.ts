import { strikeMaterials } from './strike-materials';
import { spiritCut } from './eteru-combat';
import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { addVfxProp, NOISE_GLSL, spawnMiniArc } from './vfx-art';
import { addLight, removeLights } from './lights';
import { iceCrown } from './ice-crown';
import { frostCluster, frostMaterial } from './impact-art';
import { spray } from './particles';
import { surfaceY } from './structures';
import { surfaceNoise } from './surfaces';
import { state } from './state';
import { rnd } from './utils';
import { quality } from './quality';
import { styles } from './melee-fx';
import type { Strike } from './combat-moves';
import { cutElement, type ElementInk } from './melee-elements';

const cutMaterials = strikeMaterials(4), fireMaterials = strikeMaterials(3), wakeMaterials = strikeMaterials(3);
const PLANE = new THREE.PlaneGeometry();

// Short-lived patches of fire left in the path of the cut. Anchor each patch
// to its own terrain sample and let the rising tips move independently.
function takeFire(uniforms: THREE.ShaderMaterial['uniforms']) {
  return fireMaterials.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    uniforms,
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      uniform float age;
      varying vec2 st;
      varying float seed;
      void main(){
        st = uv;
        seed = instanceMatrix[0].x*41.;
        vec4 eye = modelViewMatrix*instanceMatrix[3];
        vec2 size = vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        float lean = sin(seed+age*11.+uv.y*4.)*.19*uv.y*uv.y;
        eye.xy += vec2(position.x+lean,uv.y-.18)*size;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE_GLSL}
      uniform float age, opacity;
      varying vec2 st;
      varying float seed;
      void main(){
        float t = age*1.34 - .16*fract(seed);
        // Both ends of the envelope have zero alpha. Skip all four
        // noise evaluations on unlit and expired patches.
        if (t <= 0. || t >= 1.) discard;
        float y = st.y, x = st.x-.5;
        vec2 p = vec2(8.*x+seed,3.6*y-6.*t);
        p.x += (vnoise(p*.71)-.5)*(1.8+3.*y);
        float n = .54*vnoise(p)+.31*vnoise(2.3*p)+.15*vnoise(5.4*p);
        float heat = .02 + 1.88*n - 1.08*y - 1.65*x*x - .67*smoothstep(.32,1.,t);
        float a = smoothstep(.13,.38,heat)*smoothstep(.0,.09,t)*(1.-smoothstep(.57,1.,t));
        a *= smoothstep(.0,.1,y)*(1.-smoothstep(.72,1.,y))*(1.-smoothstep(.34,.5,abs(x)));
        if(a<.01) discard;
        vec3 col = mix(vec3(.82,.024,.002),vec3(1.,.27,.012),smoothstep(.2,.67,heat));
        col += vec3(.45,.52,.2)*smoothstep(.67,1.04,heat);
        gl_FragColor = vec4(col,a*opacity);
        #include <colorspace_fragment>
      }`
  }), CLS.fx));
}

function groundFire(at: THREE.Vector3, yaw: number, arc: number, reach: number, heavy: boolean, compact: boolean, upright: boolean) {
  const uniforms = { age: { value: 0 }, opacity: { value: 0 } };
  const mat = takeFire(uniforms);
  const count = compact ? 9 : heavy ? 28 : 16;
  const flames = markCombatFx(new THREE.InstancedMesh(PLANE,mat,count));
  flames.name = 'elemental-brasas';
  flames.frustumCulled = false;
  const m = new THREE.Matrix4();
  for (let i=0; i<count; i++) {
    const angle = yaw + arc*(upright ? 2*(i+rnd(.1,.9))/count-1 : rnd(-.94,.94));
    const distance = reach*(upright ? rnd(.87,.99) : rnd(.19,.84));
    const x = at.x + Math.sin(angle)*distance, z = at.z + Math.cos(angle)*distance;
    const h = rnd(.36,.94)*(heavy ? 1.32 : 1);
    m.makeScale(h*rnd(1.18,1.82),upright ? h*1.7 : h,1).setPosition(x,surfaceY(x,z)+.04,z);
    flames.setMatrixAt(i,m);
  }
  addVfxProp(flames,[],heavy ? 1.32 : .88,p => {
    mat.uniforms.age.value = p.t/p.life;
    mat.uniforms.opacity.value = state.viewMode === 'hybrid' ? .44 : .9;
  }).cleanup = () => fireMaterials.release(mat);
}

// Directional cuts trail back to the hand. Full turns lift the same texture
// vertically from the perimeter, leaving the centre of the ring clear.
const cutStrip = new THREE.PlaneGeometry(1, 1, 96, 8);
interface Stroke {
  combo: number; index: number; last: boolean; compact: boolean; combined: boolean; sweep: boolean;
}

function takeCut(uniforms: THREE.ShaderMaterial['uniforms']) {
  return cutMaterials.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    vertexShader: /* glsl */`
      uniform float arc, reach, age, tilt, height, power, style;
      uniform bool upright;
      varying vec2 st;
      void main(){
        st = uv;
        float theta = (2.*uv.x-1.)*arc;
        float wake = 1.-uv.y;
        float ends = smoothstep(0.,.28,min(uv.x,1.-uv.x));
        float taper = .38+.62*ends;
        float sweep = .97+.03*cos(3.*theta-2.*age);
        float radius = reach * (1.-.61*wake*power) * mix(.32,sweep,taper);
        float y = height-tilt*sin(theta) + power*wake*(.78+.72*age+.24*sin(7.*theta-9.*age));
        if(upright){
          float rise = smoothstep(0.,.48,age);
          radius = reach*sweep + .14*wake;
          y = height-tilt*sin(theta)+.55*age +
              power*wake*(1.32+1.16*rise+.28*sin(7.*theta-9.*age));
        } else if(abs(arc)<.6){
          // Point-first extension for thrusts, with two flanks running back to the grip.
          radius *= 1.-.57*abs(2.*uv.x-1.);
          y = height+.23*wake;
        }
        if(style==3.) y += wake*.32*sin(theta*6.-age*11.);
        if(style==4.) y += age*wake*.74;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(theta)*radius,y,cos(theta)*radius,1.);
      }`,
    fragmentShader: /* glsl */`
      ${NOISE_GLSL}
      varying vec2 st;
      uniform float arc, age, power, opacity;
      uniform vec3 glow, edge;
      uniform sampler2D tile;
      uniform float style, phase;
      uniform bool upright;
      void main(){
        float x = st.x, d = 1.-st.y;
        float head = .59 + age*2.65;
        float fade = (1.-smoothstep(head-.13,head,x))*(1.-smoothstep(.26,1.,age));
        float taper = smoothstep(0.,upright ? .018 : .12,min(x,1.-x));
        float t = age-.17*x;
        float s = x*abs(arc)*14.;
        vec2 p = vec2(s-5.*t+4.*d+phase*14.,d*5.-4.*t);
        float flow = vnoise(p*.62);
        p.x += 2.4*flow + 2.*d*d;
        float n = .56*vnoise(p)+.29*vnoise(2.3*p)+.15*vnoise(5.7*p);
        // The packed noise tile gives the stroke both fine grains and long
        // fibres. Advect them along the cut, with slower drift near the edge.
        vec3 grain = texture2D(tile,vec2(d*.52+flow*.04, s*.064-age*.39)+phase).rgb;
        float fine = texture2D(tile,p*.085).g;
        float threads = smoothstep(.6,.83,grain.b)*smoothstep(.31,.71,grain.g);
        float lip = abs(d-.062-.021*flow);
        float bevel = 1.-smoothstep(.003,max(.024,fwidth(d)),lip);
        float flash = 1.-smoothstep(.08,.52,t);
        vec3 col;
        float intensity;
        if(style==0.){
          float heat = .87 - d + (n-.5)*(.76+1.35*d) + .48*(flow-.5) + .34*(fine-.5) - .84*max(0.,t-.17);
          float plume = smoothstep(.24,.56,heat);
          float thread = 1.-smoothstep(.0,.018,abs(d-.21-.11*flow));
          float streak = 1.-smoothstep(.0,.014,abs(d-.37+.24*x-.07*flow));
          float core = (bevel*(.57+.63*flow)+.7*thread*smoothstep(.24,.63,n)+.58*streak)*flash;
          col = vec3(1.,.081,.004)*(.72+.28*smoothstep(.21,.61,heat));
          col = mix(col,vec3(1.,.54,.059),smoothstep(.46,1.04,heat));
          col += core*vec3(1.,.83,.7) + threads*vec3(.8,.32,.05);
          intensity = max(core,plume*.86*power*(.55+.58*fine));
        } else if(style==1. && upright){
          // A broken seam of frost below the three-dimensional crystal clusters.
          float rim = .12 + .24*(grain.r-.32) + .16*(n-.5);
          float chips = smoothstep(.58,.81,fine)*smoothstep(.38,.74,flow);
          float vein = 1.-smoothstep(.005,.03,abs(grain.g-.54));
          col = mix(vec3(.018,.2,.52),glow,n)+edge*(bevel+.38*vein+chips);
          intensity = (1.-smoothstep(rim,rim+.14,d))*(.32+.53*grain.r)+chips*(1.-d);
        } else if(style==1.){
          // Split into triangular facets, then shed the tips as the frost recedes.
          float tooth = s*1.18 + .79*vnoise(vec2(s*.68,phase)) + .66*d+.18*grain.r;
          float shard = abs(fract(tooth)-.5)*2.;
          float tip = .15 + (.18+.69*hash21(vec2(floor(tooth),phase)))*(1.-shard);
          float face = step(.5,fract(tooth));
          float fracture = 1.-smoothstep(.0,.04,abs(tip-d));
          float glint = pow(max(0.,1.-abs(x-.12-1.56*age)*6.),3.);
          float vein = (1.-smoothstep(.0,.034,abs(grain.g+.22*n-.6)))*grain.r;
          col = mix(vec3(.006,.09,.39),glow,.06+.5*face+.26*n);
          col += edge*(fracture+.36*glint+bevel+.21*step(shard,.12)+vein*.62);
          intensity = (1.-smoothstep(tip,tip+.035,d+max(0.,t-.3)*.54))*(.66+.32*face);
        } else if(style==2.){
          // A stepped leader and two finer forks flash on different clocks.
          float tick = floor(t*8.);
          float kink = vnoise(vec2(s*1.7,tick))-.5;
          float bolt = .26+.39*kink+.22*(vnoise(vec2(s*4.,tick))-.5);
          float delta = abs(d-bolt);
          float fork = abs(d-.44-.28*kink-.28*flow);
          float aa = clamp(fwidth(d-bolt),.025,.087);
          float core = 1.-smoothstep(.0,aa,delta);
          core += (1.-smoothstep(.0,aa*.52,fork))*smoothstep(.26,.74,n);
          float field = exp(-6.*delta)*(.46+.54*n);
          col = glow*(.7+1.3*field)+edge*(core+.45*bevel+threads*field);
          intensity = field+.97*core+.62*bevel*flash;
          if(upright){
            float forkX = s*.49+.31*(vnoise(vec2(d*10.,tick))-.5)+.14*(n-.5);
            float lead = abs(fract(forkX)-.5);
            float forkTip = .3+.68*hash21(vec2(floor(forkX),phase));
            float spark = (1.-smoothstep(.0,max(.035,fwidth(forkX)),lead))*
              (1.-smoothstep(forkTip-.13,forkTip,d)) * smoothstep(d-.14,d+.04,.23+age*3.);
            col += edge*spark;
            intensity = intensity*.76 + spark;
          }
        } else if(style==3.){
          // Foam rides the crest and breaks away from the undertow.
          float wave = d+.072*sin(1.7*s-8.*t+4.*flow)+.15*(n-.5);
          float crest = 1.-smoothstep(.04,.17,abs(wave-.22));
          float foam = smoothstep(.51,.79,fine+.19*crest)*crest;
          float curl = .5+.5*sin(25.*wave+6.*flow+12.*t);
          float caustic = pow(1.-abs(grain.g-grain.b),14.)*curl;
          col = mix(glow,edge,crest*.44+.27*curl+.12*n);
          col += vec3(foam*.77+bevel*.74)+edge*.48*caustic;
          intensity = (1.-smoothstep(.35,.88,wave+.32*t))*(.46+.4*curl)+foam;
        } else {
          // Separate fine streamlines curl in and out of the wider gust.
          float wind = d-.13*sin(.52*s-7.*t)-.066*sin(s+9.*t);
          float line = abs(fract(wind*4.+.35*flow)-.5);
          float silk = 1.-smoothstep(.0,.13,line);
          float veil = exp(-5.*abs(wind-.33));
          col = mix(glow,edge,silk*.8+.2*flow)+vec3(bevel*.62);
          intensity = veil*(.2+.64*n+.68*threads)+.87*silk*(1.-d)+bevel*.84;
        }
        // Preserve hue through the additional exposure of the Mixto glyph pass.
        if(opacity<1.) col = pow(max(col,vec3(0.)),vec3(1.45));
        float mask = smoothstep(.0,.06,d)*(1.-smoothstep(.75,1.,d));
        float alpha = intensity*mask*taper*fade;
        if(alpha<.012) discard;
        gl_FragColor = vec4(col,min(1.,alpha)*opacity);
        #include <colorspace_fragment>
      }`
  }), CLS.fx));
}

export function spawnElementalCut(origin: THREE.Vector3, yaw: number, reach: number, strike: Strike,
  ink: ElementInk, { combo, index, last, compact, combined, sweep }: Stroke) {
  // The rapier finishes J with a narrow second stroke. Keep its sector, but
  // lift it like the rest of the sweep.
  const upright = sweep || strike.arc === Math.PI;
  // J already draws the class silhouette. Keep the elemental rim low and
  // let this pass own the particles, lighting and single finishing wake.
  const classSweep = sweep && strike.arc === Math.PI;
  const reverse = (combo === 1 || combo === 3) !== (index % 2 === 1);
  const heavy = combo >= 2 && last;
  compact ||= quality === 'baja';
  const life = (heavy ? .52 : last && !index ? .38 : .27) * (compact ? .8 : 1);
  const uniforms = {
    tile: { value: surfaceNoise() }, phase: { value: rnd(0,1) }, upright: { value: upright },
    age: { value: 0 }, opacity: { value: 1 }, arc: { value: strike.arc * (reverse ? -1 : 1) }, reach: { value: reach },
    tilt: { value: upright ? .14 : combined ? 0 : combo === 3 ? .24 : (index % 2 ? -1 : 1)*(combo === 1 ? .92 : .76) },
    height: { value: classSweep ? .21 : combined ? .23 : upright ? .58 : 1.12 },
    power: { value: classSweep ? (last ? .52 : .31) : heavy ? 1.18 : last && !index ? 1 : .76 },
    style: { value: styles[ink.id] }, glow: { value: new THREE.Color(ink.glow) }, edge: { value: new THREE.Color(ink.edge) }
  };
  const mat = takeCut(uniforms);
  const mesh = markCombatFx(new THREE.Mesh(cutStrip,mat));
  mesh.name = 'elemental-cut-' + ink.id;
  mesh.frustumCulled = false; // the GPU bends the unit strip out to the full weapon range
  mesh.position.copy(origin);
  mesh.rotation.y = yaw + (strike.offset ?? 0);
  // A thin travelling edge over the existing elemental wake. Leave the grip
  // and the centre of a circular attack clear.
  const edge = origin.clone();
  edge.y += uniforms.height.value;
  if (!classSweep) spiritCut(edge,mesh.rotation.y,ink,{
    span:uniforms.arc.value, radius:reach, tilt:-uniforms.tilt.value,
    thrust:!upright && strike.arc<.6, echo:true, compact
  });
  if (last) leaveWake(origin,mesh.rotation.y,strike.arc,reach,ink,heavy,compact,upright);
  const light = addLight({ x:origin.x, y:origin.y+1.35, z:origin.z, owner:mesh,
    color:ink.glow, distance:reach*1.5, decay:1.45, intensity:0 });
  let emitted = 0;
  const count = compact ? 6 : heavy ? 20 : 11;
  const point = new THREE.Vector3(), drift = new THREE.Vector3();
  addVfxProp(mesh,[],life,p => {
    const age = uniforms.age.value = p.t/p.life;
    uniforms.opacity.value = (state.viewMode === 'hybrid' ? .41 : 1) * (classSweep ? .64 : 1);
    const head = Math.min(1,.52+age*2.65);
    const a = mesh.rotation.y + (head*2-1)*uniforms.arc.value;
    const lightRadius = reach*(upright ? .93 : .61);
    light.x = mesh.position.x + Math.sin(a)*lightRadius;
    light.z = mesh.position.z + Math.cos(a)*lightRadius;
    if (upright) light.y = mesh.position.y + .86 + age*1.65;
    light.intensity = (heavy ? 17 : 10)*(1-age)**2;
    while (emitted < count*head) {
      const theta = (2*(emitted++ + .5)/count-1)*uniforms.arc.value;
      const angle = mesh.rotation.y + theta, x = Math.sin(angle), z = Math.cos(angle);
      const r = reach*(upright ? rnd(.9,.99) : rnd(.55,.91));
      point.set(mesh.position.x+x*r,mesh.position.y+uniforms.height.value-uniforms.tilt.value*Math.sin(theta),mesh.position.z+z*r);
      const speed = reverse ? -2 : 2;
      if (upright) drift.set(.72*x+.32*z*speed,3.7,.72*z-.32*x*speed);
      else drift.set(z*speed,1.25,-x*speed);
      const { id, glow, edge } = ink;
      if (id === 'fuego') {
        spray('ember',point,glow,3,3.2,.16,{color2:edge,gravity:1,life:.86,drift,flutter:1.4});
        spray('streak',point,glow,2,4.2,.035,{color2:edge,gravity:7,life:.51,drift});
        spray('flame',point,glow,1,1,.32,{color2:edge,gravity:-3,life:.33,drift});
      } else if (id === 'hielo') {
        spray('vapor',point,edge,2,1.2,.22,{color2:glow,life:.53,grow:.7,gravity:1,drift});
        spray('streak',point,edge,2,3.7,.055,{color2:glow,life:.47,gravity:10,drift});
      } else if (id === 'rayo') {
        spray('streak',point,glow,3,6,.044,{color2:edge,life:.23,gravity:0,drift});
      } else if (id === 'agua') {
        spray('glow',point,glow,4,3.7,.15,{color2:edge,life:.67,lift:.54,gravity:17,drift});
        spray('streak',point,edge,2,4,.035,{color2:0xffffff,life:.44,gravity:16,drift});
      } else {
        drift.multiplyScalar(1.7);
        spray('petal',point,glow,3,2.1,.16,{color2:edge,life:.94,gravity:4,flutter:4,spin:11,drift});
        spray('vapor',point,edge,1,1,.17,{color2:glow,life:.6,gravity:1,drift});
      }
    }
  }).cleanup = () => {
    removeLights(mesh);
    cutMaterials.release(mat);
  };
}

let iceGeometry: THREE.BufferGeometry | undefined, iceMaterial: THREE.ShaderMaterial | undefined;

// One after-effect per move, including double blades and multi-hit spins.
function takeWake(uniforms: THREE.ShaderMaterial['uniforms']) {
  return wakeMaterials.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    uniforms,
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true, blending:THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float age, arc, reach;
      uniform bool wind, upright;
      varying vec2 st;
      void main(){
        st = uv;
        float a = (2.*uv.x-1.)*arc;
        float r = reach*(.15+.49*age+.35*uv.y);
        float h = .11+.1*sin(uv.y*3.14);
        if(upright){
          r = reach*(.91+.07*age)+.16*uv.y;
          a += (wind ? 1.3 : .34)*age+.22*uv.y;
          h += age*(wind ? 1.89 : 1.08)+uv.y*(1.14+.34*sin(a*5.-6.*age));
        } else if(wind){
          a += age*.48 + uv.y*.28;
          h += age*(1.55+.65*sin(a*3.+age*4.))+.44*uv.y;
        }
        gl_Position = projectionMatrix*modelViewMatrix*vec4(r*sin(a),h,r*cos(a),1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float age;
      uniform bool upright;
      uniform vec3 hue;
      varying vec2 st;
      void main(){
        float wave = st.y*3.+.18*sin(36.*st.x-8.*age)+age*(upright ? -1.7 : 1.7);
        float line = 1.-smoothstep(.01,.17,abs(fract(wave)-.5));
        float taper = sin(st.x*3.14159)*sin(st.y*3.14159);
        float broken = .56+.44*sin(16.*st.x+st.y*9.-age*8.);
        gl_FragColor = vec4(hue,(.21+line)*taper*broken*sin(age*3.14159));
      }`
  }), CLS.fx));
}

function leaveWake(at: THREE.Vector3, yaw: number, arc: number, reach: number, ink: ElementInk, heavy: boolean, compact: boolean, upright: boolean) {
  if (ink.id === 'fuego') return groundFire(at,yaw,arc,reach,heavy,compact,upright);
  if (upright && ink.id === 'hielo') return iceCrown(at,yaw,arc,reach,compact);
  const count = compact ? 3 : heavy ? 7 : 5;
  const point = new THREE.Vector3();
  if (ink.id === 'hielo' || ink.id === 'rayo') {
    const group = new THREE.Group();
    const start = at.clone();
    start.y += 1.06;
    for (let i=0; i<count; i++) {
      const angle = yaw + arc*((i+.5)/count*2-1);
      const r = reach*(upright ? rnd(.91,.98) : rnd(.59,.88));
      const x = at.x + Math.sin(angle)*r, z = at.z + Math.cos(angle)*r;
      point.set(x,surfaceY(x,z)+.04,z);
      if (ink.id === 'rayo') {
        if (i%2) continue;
        if (upright) {
          start.copy(point);
          point.y += rnd(2.1,3.25);
        }
        spawnMiniArc(start,point,ink.edge,ink.glow,{steps:11,spread:.39,radius:.056,fork:heavy,life:.25});
      } else {
        const shard = new THREE.Mesh(iceGeometry ??= frostCluster(),iceMaterial ??= frostMaterial(true));
        shard.position.copy(point);
        shard.rotation.set(.38,angle,0,'YXZ');
        const size = rnd(.22,.39)*(heavy ? 1.32 : 1);
        shard.scale.set(size,size*2.7,size);
        group.add(shard);
      }
    }
    if (ink.id === 'rayo') return;
    group.name = 'elemental-ice';
    addVfxProp(markCombatFx(group),[],heavy ? .86 : .62,p => {
      const age = p.t/p.life;
      group.children.forEach((shard,i) => {
        const t = age-i*.02;
        const rise = THREE.MathUtils.smoothstep(t,0,.22)*(1-THREE.MathUtils.smoothstep(t,.4,.9));
        shard.scale.y = shard.scale.x*2.7*rise;
        shard.visible = rise > .025;
      });
    });
    return;
  }
  // A low ripple expands out of the splash. A gust instead twists upward.
  const wind = ink.id === 'viento';
  const uniforms = { age:{value:0}, wind:{value:wind}, upright:{value:upright}, arc:{value:arc}, reach:{value:reach}, hue:{value:new THREE.Color(ink.edge)} };
  const mat = takeWake(uniforms);
  const wake = markCombatFx(new THREE.Mesh(cutStrip,mat));
  wake.name = 'elemental-' + ink.id;
  wake.position.set(at.x,surfaceY(at.x,at.z),at.z);
  wake.rotation.y = yaw;
  wake.frustumCulled = false;
  addVfxProp(wake,[],heavy ? .76 : .55,p => { mat.uniforms.age.value = p.t/p.life; })
    .cleanup = () => wakeMaterials.release(mat);
}

export function cutPrograms() {
  const cut = takeCut({});
  cutMaterials.release(cut);
  const meshes: THREE.Mesh[] = [new THREE.Mesh(cutStrip, cut)];
  if (cutElement.id === 'fuego') {
    const fire = takeFire({});
    fireMaterials.release(fire);
    meshes.push(new THREE.InstancedMesh(PLANE, fire, 1));
  } else if (cutElement.id === 'agua' || cutElement.id === 'viento') {
    const wake = takeWake({});
    wakeMaterials.release(wake);
    meshes.push(new THREE.Mesh(cutStrip, wake));
  }
  return meshes;
}
