import * as THREE from 'three';
import { addPropBox, DM } from './dungeon-art';
import type { DungeonFinish } from './dungeon-finishes';
import { surfaceWeather } from './surfaces';
import { seeded } from './map';
import { CLS, M, tagMat } from './materials';

const pi = Math.PI;
const bronze = tagMat(M(0xac7843, { roughness:.46, metalness:.58, emissive:0x351b0b, emissiveIntensity:.3 }), CLS.wood);
type Profile = [number, number][];

// Soft contact at the foot of stonework, independent of the shadow-map
// preset. The same UV gradient covers both circular and linear footprints.
const contact = tagMat(new THREE.ShaderMaterial({
  transparent:true, depthWrite:false,
  vertexShader:`
    varying vec2 vUv;
    void main() {
      vUv=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec2 vUv;
    void main() {
      float falloff = 1.-smoothstep(.32,1.,length(2.*vUv-1.));
      gl_FragColor=vec4(.002,.001,.004,.81*falloff);
    }`
}), CLS.ground);

function footShadow(g: THREE.Group, w: number, d: number, z: number) {
  const geo = new THREE.PlaneGeometry(w,d);
  if (z) {
    const uv = geo.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setX(i,.5);
  }
  const plane = new THREE.Mesh(geo,contact);
  plane.rotation.x = -pi/2;
  plane.position.set(0,.012,z);
  g.add(plane);
}

// Light filtered through the tracery. Crossed sheets fade at the ends and
// near the eye. Depth testing keeps the light behind the player and props.
const shafts = tagMat(new THREE.ShaderMaterial({
  transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
  uniforms:{ clock:surfaceWeather },
  vertexShader:`
    attribute vec3 tone;
    varying vec2 vUv;
    varying vec3 tint;
    void main() {
      vec4 eye=modelViewMatrix*vec4(position,1.);
      tint=tone*smoothstep(2.,6.,-eye.z)*(1.-smoothstep(22.,45.,-eye.z));
      vUv=uv;
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader:`
    uniform vec3 clock;
    varying vec2 vUv;
    varying vec3 tint;
    void main() {
      float x=2.*vUv.x-1., t=vUv.y;
      float ray=sin(11.*x+1.3*sin(7.*x)+.11*sin(clock.z*.65+3.*t));
      float beam=(.48+.52*ray*ray)*exp(-5.*x*x);
      gl_FragColor=vec4(tint,beam*smoothstep(0.,.12,t)*pow(1.-t,1.45));
    }`
}), CLS.fx);
shafts.forceSinglePass = true;

function shaft(g: THREE.Group, f: DungeonFinish, height: number) {
  const tint = new THREE.Color(f.light).lerp(new THREE.Color(0xffffff),.17);
  for (const a of [0,pi/3,-pi/3]) {
    const geo = new THREE.PlaneGeometry(1,1);
    const {position,uv} = geo.attributes, colors: number[] = [];
    for (let i=0;i<4;i++) {
      const t = uv.getY(i), r = (2*uv.getX(i)-1)*(.88+1.76*t);
      position.setXYZ(i,r*Math.cos(a)+1.6*t,height*(1-t)+r*Math.sin(a)*.69,
        .16+6.5*t+r*Math.sin(a)*.72);
      colors.push(.096*tint.r,.096*tint.g,.096*tint.b);
    }
    geo.setAttribute('tone',new THREE.Float32BufferAttribute(colors,3));
    g.add(new THREE.Mesh(geo,shafts));
  }
}

export function excludeLightPlanes(g: THREE.Group) {
  g.traverse(o => {
    if (o instanceof THREE.Mesh && (o.material===contact || o.material===shafts)) {
      o.castShadow = o.receiveShadow = false;
    }
  });
}

// Each course has its own cut in the rock scan. Values at the edges bake
// occlusion in the joints, even when dynamic shadows are disabled.
function carve(g: THREE.Group, f: DungeonFinish, geo: THREE.BufferGeometry, shades: number[]) {
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  const mesh = new THREE.Mesh(geo, f.carving);
  g.add(mesh);
  return mesh;
}

function turning(g: THREE.Group, f: DungeonFinish, profile: Profile, n: number, tint: number, grooves = 0) {
  const points = profile.map(([r,y]) => new THREE.Vector2(r,y));
  const geo = new THREE.LatheGeometry(points,n);
  const { position, uv } = geo.attributes;
  const shades: number[] = [];
  const kuro = f.style === 'castilloKuro';
  const repeats = Math.max(1,Math.round(points[0].x*pi));
  const distance = [0];
  for (let k=1; k<points.length; k++) distance.push(distance[k-1]+points[k].distanceTo(points[k-1]));
  for (let i=0; i<position.count; i++) {
    const j = i%points.length, u = uv.getX(i), p = points[j];
    const flute = grooves ? .5+.5*Math.cos(u*2*pi*grooves) : 0;
    const wear = Math.sin(37*u*2*pi+7*p.y)*.009;
    // Break the exposed lips of old drums, leaving the beds between courses intact.
    const chip = kuro && (j===1 || j===points.length-2)
      ? Math.max(0,Math.sin(13*u*2*pi+p.y*5)+.53*Math.cos(7*u*2*pi)-.72) : 0;
    const factor = 1 - .085*flute + wear - chip*.115;
    position.setXYZ(i,position.getX(i)*factor,p.y,position.getZ(i)*factor);
    uv.setXY(i,u*repeats,(distance[j]+points[0].y)*.53);
    const c = tint*1.22*(1-.45*flute-.58*chip)*(j===0 || j===points.length-1 ? .49 : 1);
    shades.push(c,c,c);
  }
  if (grooves) geo.computeVertexNormals();
  return carve(g,f,geo,shades);
}

function band(g: THREE.Group, radius: number, y: number, height: number, mat: THREE.Material) {
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,32,1,true),mat);
  ring.position.y = y+height/2;
  g.add(ring);
}

// A bundled pier. The mouldings roll out from a fluted core to the spring
// of the vault. The outer shafts continue the ribs down to the plinth.
export function pier(g: THREE.Group, f: DungeonFinish, x: number, height: number, r: number, dark = false) {
  const node = new THREE.Group();
  node.position.x = x;
  g.add(node);
  footShadow(node,r*4.9,r*4.9,0);
  const c = dark ? .66 : 1;
  const foot: Profile = [[1.24,0],[1.24,.22],[1.19,.29],[1.03,.32],[1,.39],[1.1,.43],
    [1.13,.51],[1.11,.58],[.97,.65],[.9,.75],[.9,.82],[.82,.88]];
  turning(node,f,foot.map(([a,b])=>[r*a,b]),24,.88*c);
  const capital: Profile = [[.82,.96],[.92,.86],[.92,.79],[.86,.76],[.89,.66],[1.01,.5],
    [1.22,.39],[1.24,.32],[1.15,.25],[1.31,.22],[1.32,.08],[1.26,0],[.001,0]];
  turning(node,f,capital.map(([a,b])=>[r*a,height-b]),24,1.16*c);
  const drums = Math.max(2,Math.round((height-1.7)/1.05));
  for (let i=0; i<drums; i++) {
    const y = .78+i*(height-1.58)/drums, end = .78+(i+1)*(height-1.58)/drums;
    const a = r*(.85-.042*i/drums);
    turning(node,f,[[a*.94,y],[a,y+.04],[a,end-.04],[a*.94,end]],48,(.86+.13*Math.sin(i*22.8+x))*c,12);
  }
  const count = f.style === 'catacumbas' ? 6 : 4;
  for (let i=0; i<count; i++) {
    const angle = (i+.5)*2*pi/count;
    const rib = turning(node,f,[[.22*r,.57],[.22*r,.84],[.16*r,.94],[.13*r,height-.93],
      [.2*r,height-.84],[.2*r,height-.7],[.24*r,height-.47]],8,c*1.18);
    rib.position.set(.82*r*Math.cos(angle),0,.82*r*Math.sin(angle));
  }
  for (const y of [.65,height-.87]) {
    band(node,1.038*r,y,.176,f.fretwork);
    for (const dy of [0,.17]) band(node,1.05*r,y+dy,.023,bronze);
  }
  // Cast trefoils on the upper drums, between the attached shafts.
  for (let i=0; i<count; i++) {
    const a = 2*pi*i/count, frame = new THREE.Group();
    frame.rotation.y = a;
    const size = Math.min(.28,(height-1.82)*.13);
    for (const [dx,dy,s] of [[0,.34,.62],[-.47,-.26,.52],[.47,-.26,.52]]) {
      const leaf = new THREE.Mesh(new THREE.TorusGeometry(size*s,.021,5,14),bronze);
      leaf.position.set(dx*size,height-1.25+dy*size,.815*r);
      frame.add(leaf);
    }
    const drop = addPropBox(frame,.11,.11,.085,bronze,0,height-1.37,.815*r);
    drop.rotation.z = pi/4;
    node.add(frame);
  }
  // Inset bronze rosettes beneath the abacus.
  for (let i=0;i<8;i++) {
    const a = i*pi/4;
    const stud = addPropBox(node,.16,.16,.08,bronze,1.04*r*Math.sin(a),height-.57,1.04*r*Math.cos(a));
    stud.rotation.set(0,a,pi/4,'YXZ');
  }
}

// Sweep an asymmetric moulding around a half ellipse. Split the sweep at
// mortar joints for individual voussoirs, with a deeper central keystone.
function arch(g: THREE.Group, f: DungeonFinish, rx: number, ry: number, spring: number, z: number,
  profile: Profile, blocks: number, tint: number, seed = 0) {
  const pos: number[] = [], uv: number[] = [], shades: number[] = [], index: number[] = [];
  const steps = blocks===1 ? (rx>2 ? 36 : 16) : 2;
  const gap = blocks===1 ? 0 : .011/rx;
  for (let i=0; i<blocks; ++i) {
    const key = blocks>1 && i===(blocks-1)/2;
    const variation = blocks===1 ? 0 : Math.sin(i*721.6+seed*13);
    const depth = key ? 1.26 : 1+.067*variation;
    const width = key ? 1.19 : 1+.039*variation;
    for (let j=0; j<=steps; j++) {
      const t = j/steps, a = pi*(i+t)/blocks + gap*(1-2*t);
      let path = 0;
      for (let k=0; k<profile.length; k++) {
        const [dr,dz] = profile[k], b = pos.length/3;
        if (k) path += Math.hypot(dr-profile[k-1][0],dz-profile[k-1][1]);
        pos.push((rx+dr*width)*Math.cos(a),spring+(ry+dr*width)*Math.sin(a),z+dz*depth);
        uv.push(a*rx*.52+.28*variation, path*.52+.31*i);
        const c = tint*(1+.23*variation)*(blocks>1 && j!==1 ? .67 : 1)*(key ? 1.32 : 1);
        shades.push(c,c,c);
        if (k && j) {
          const prev = b-profile.length;
          index.push(prev-1,prev,b,b,b-1,prev-1);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  carve(g,f,geometry,shades);
}

export function portalVault(g: THREE.Group, f: DungeonFinish, half: number) {
  const rise = half*(f.style === 'catacumbas' ? .88 : .69), h = 3.12;
  const inner = half-.68;
  for (const side of [-1,1]) pier(g,f,side*half,h+.18,.73);
  arch(g,f,inner,rise,h,0,[[.09,-.63],[.09,.63],[1.17,.63],[1.17,-.63],[.09,-.63]],1,.41);
  arch(g,f,inner,rise,h,0,[[.22,-.66],[.29,-.76],[.94,-.76],[1.02,-.65],
    [1.02,.65],[.94,.76],[.29,.76],[.22,.66]],19,1.41);
  for (const face of [-1,1]) {
    const mould: Profile = [[0,.48],[0,.8],[.055,.86],[.15,.88],[.22,.8],[.22,.53]];
    const edge: Profile = [[1,.51],[1,.79],[1.12,.87],[1.25,.83],[1.31,.74],[1.31,0]];
    for (const p of [mould,edge]) {
      if (face<0) { p.reverse(); for (const v of p) v[1]*=-1; }
      arch(g,f,inner,rise,h,0,p,1,1.12);
    }
    const trim = new THREE.Mesh(new THREE.TorusGeometry(.738,.057,6,40),bronze);
    trim.position.set(0,h+rise+.54,face*1.025);
    g.add(trim);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(.74,40),f.crest);
    disc.position.copy(trim.position); disc.rotation.y = face<0 ? pi : 0;
    g.add(disc);
  }
  // A worn metal fillet follows each side of the inner rib.
  for (const face of [-1,1]) {
    const bead = new THREE.Mesh(new THREE.TorusGeometry(inner+.12,.041,6,48,pi),bronze);
    bead.scale.y = (rise+.12)/(inner+.12);
    bead.position.set(0,h,face*.884);
    g.add(bead);
  }
  return rise;
}

// Recess the wall between paired shafts without moving the playable boundary.
// UVs are in metres on each face, independent of the camera's viewing angle.
function course(g: THREE.Group, f: DungeonFinish, y: number, height: number, depth: number, offset: number, trim: boolean) {
  const geo = new THREE.BoxGeometry(4,height,depth,8,1,1);
  const {position,normal,uv} = geo.attributes;
  const colors: number[] = [];
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), v = position.getY(i)+height/2, z = position.getZ(i);
    const bow = .29*(1-x*x*.25);
    position.setXYZ(i,x,v+y,z-(z>0 ? bow : 0));
    uv.setXY(i,((normal.getX(i) ? z : x)+offset*.379)*.25,((normal.getY(i) ? z : v)+y)*.25);
    const c = (v===0 ? .49 : .92)*(1-bow);
    colors.push(c,c,c);
  }
  geo.computeVertexNormals();
  if (trim) carve(g,f,geo,colors);
  else g.add(new THREE.Mesh(geo,f.wall));
}

export function arcade(g: THREE.Group, f: DungeonFinish, height: number, seed: number) {
  footShadow(g,4,4.4,0.02);
  course(g,f,0,height,1.46,seed,false);
  course(g,f,0,.36,1.98,seed,true);
  course(g,f,.36,.13,2.09,seed,true);
  course(g,f,height-.11,.28,1.84,seed,true);
  if (height<3) return;
  gallery(g,f,height+.12,seed);
  const spring = height-1.89;
  for (const side of [-1,1]) {
    const rib = turning(g,f,[[.33,.4],[.33,.64],[.26,.72],[.214,.86],[.21,spring-.42],
      [.26,spring-.36],[.26,spring-.29],[.35,spring-.13],[.35,spring],[.001,spring]],10,.94);
    rib.position.set(side*1.63,0,.77);
  }
  arch(g,f,1.3,1.32,spring,.7,[[0,-.24],[0,.3],[.06,.38],[.14,.38],[.19,.29],[.61,.24],[.61,-.19]],1,.7);
  arch(g,f,1.3,1.32,spring,.7,[[.17,.22],[.24,.39],[.51,.39],[.56,.28],[.56,.17]],11,1.49,seed);
  if (f.style==='catacumbas' || seed%3===0) niche(g,f,spring,seed);
}

function niche(g: THREE.Group, f: DungeonFinish, spring: number, seed: number) {
  const crypt = f.style==='catacumbas', r = crypt ? .81 : .47, y = spring-.17;
  const opening = new THREE.Shape();
  opening.moveTo(-r,.74); opening.lineTo(r,.74);
  opening.absarc(0,y,r,0,pi,false);
  const recess = new THREE.Mesh(new THREE.ShapeGeometry(opening,9),DM.obsidian);
  recess.position.z = .56;
  g.add(recess);
  arch(g,f,r,r,y,.59,[[0,-.12],[0,.11],[.05,.18],[.16,.14],[.18,-.12]],1,1.14);
  for (const side of [-1,1]) {
    const post = turning(g,f,[[.13,.73],[.13,.95],[.09,1.02],[.09,y-.17],[.14,y-.09],[.14,y]],8,.91);
    post.position.set(side*(r+.09),0,.66);
  }
  for (let i=-2;i<=2;i++) {
    const x = i*r*.37;
    addPropBox(g,.046,y-.76+Math.sqrt(r*r-x*x),.07,DM.iron,x,.76,.64);
  }
  for (const dy of [.05,-.67]) addPropBox(g,r*2,.038,.06,bronze,0,y+dy,.696);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(r*.39,.026,4,16),bronze);
  hoop.position.set(0,y-.29,.715);
  g.add(hoop);
  addPropBox(g,2*r+.63,.15,.56,DM.castleTrim,0,.69,.65);
  if (!crypt) return;
  for (const side of [-1,1]) {
    const h = .14+Math.abs(Math.sin(seed+side))*.22;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(.053,.066,h,7),DM.bone);
    candle.position.set(side*.58,.84+h/2,.838);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.042,.145,6),f.lamp);
    flame.position.set(side*.58,.91+h,.838);
    g.add(candle,flame);
  }
}

// The clerestory sits behind the lower arcade. Vary the roof line and
// collapse some of the upper arches, leaving the springing stones behind.
function gallery(g: THREE.Group, f: DungeonFinish, y: number, seed: number) {
  const broken = (f.style==='castilloKuro' && seed%4 !== 0) || Math.sin((seed+1)*3.17) < -.17;
  for (const s of [-1,1]) {
    const h = broken ? .28+.34*(1+Math.sin(seed*s)) : 1.13;
    const p = turning(g,f,[[.36,0],[.36,.16],[.24,.23],[.21,h],[broken ? .2 : .32,h+.14],[.005,h+.14]],8,.8);
    if (broken) {
      const pos = p.geometry.attributes.position;
      for (let i=0; i<pos.count; i++) {
        if (pos.getY(i)>=h) pos.setY(i,pos.getY(i)+.19*Math.sin(8*pos.getX(i)+seed*s));
      }
      p.geometry.computeVertexNormals();
    }
    p.position.set(s*1.64,y,0);
  }
  if (broken) return;
  arch(g,f,1.39,1.37,y+1.22,0,[[0,-.2],[0,.34],[.09,.45],[.41,.45],[.56,.29],[.56,-.32],[0,-.32]],9,1,seed);
  const circle = new THREE.Mesh(new THREE.CircleGeometry(.79,32),f.glass);
  circle.position.y = y+1.36;
  g.add(circle);
  shaft(g,f,y+1.36);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.83,.105,6,32),DM.iron);
  rim.position.y = y+1.36;
  g.add(rim);
  for (const s of [-1,1]) {
    const half = new THREE.Mesh(new THREE.TorusGeometry(.56,.082,5,16,pi),DM.iron);
    half.position.set(s*.78,y+.33,0);
    for (const dx of [-.56,.56]) addPropBox(g,.14,.34,.15,DM.iron,s*.78+dx,y,0);
    g.add(half);
  }
}

// Fluted limestone curtains. The back of each bay is continuous. The front
// forms ledges and undercuts, with mineral bands following the local fold.
export function grotto(g: THREE.Group, f: DungeonFinish, height: number, seed: number) {
  const rand = seeded(seed);
  footShadow(g,4,5.3,.12);
  const cliff = new THREE.BoxGeometry(4.08,height,1.45,12,10,1);
  const { position, normal, uv } = cliff.attributes;
  const shades: number[] = [];
  for (let i=0;i<position.count;i++) {
    const x = position.getX(i), y = position.getY(i)+height/2, z = position.getZ(i);
    const t = y/height, wave = x+seed+Math.sin(5*t+x)*.23;
    const lobe = .5+.5*Math.sin(4*wave+Math.cos(7*wave)*.36);
    const ledge = Math.sin(18*t+.8*wave);
    const rim = Math.sin(3*x+seed)*.087+.06*Math.sin(seed*2+x);
    const h = y*(1+rim)+.086*Math.sin(8*wave+2*y)*t;
    const overhang = .39*lobe+.11*ledge+.45*Math.pow(Math.abs(2*t-1),3);
    position.setXYZ(i,x,h,z+(z>0 ? overhang-.23 : 0));
    uv.setXY(i,(normal.getX(i) ? z : x)*.32+seed*.17,(normal.getY(i) ? z : h)*.32);
    const c = (.29+.46*lobe+.1*ledge)*(.6+.5*t);
    shades.push(.69*c,.86*c,c);
  }
  cliff.computeVertexNormals();
  carve(g,f,cliff,shades);
  if (height<3) return;
  for (let i=0;i<4;i++) {
    const h = height*(.82+.32*rand()), r = .29+.42*rand();
    const rib = turning(g,f,[[1,0],[1.33,.12],[1,.24],[.78,.42],[.68,.61],[.88,.72],
      [1.16,.9],[.98,.97],[.43,1],[.001,1]].map(([a,b])=>[a*r,b*h]),12,.36+rand()*.52,4);
    rib.position.set(i-1.69+.35*rand(),0,.48+.14*rand());
    rib.scale.z = .81;
    rib.rotation.z = (rand()-.5)*.12;
  }
}
