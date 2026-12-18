// Castle Kuro shares its carved stone and eclipsed sun with the inner galleries.
// Build in local metres and batch only new, static geometry by material.
import * as THREE from 'three';
import { addFlames } from './campfire';
import { bakeStonework } from './dungeon-architecture';
import { addPropBox, DM } from './dungeon-art';
import { dungeonFinishes } from './dungeon-finishes';
import { pier, portalVault } from './dungeon-vaults';
import { seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { surfaceMaterial, surfaceNoise, surfaceWeather } from './surfaces';

const bronze = tagMat(M(0xb28150, { metalness: .58, roughness: .54, emissive: 0x251305 }), CLS.building);
const basalt = tagMat(surfaceMaterial(M(0x514e49), 'ruinStone'), CLS.masonry);
const soot = tagMat(surfaceMaterial(M(0x2c2626), 'ruinStone'), CLS.masonry);
const ember = tagMat(M(0x601e0d, { emissive: 0xff671c, emissiveIntensity: 1.65 }), CLS.light);
const pi = Math.PI;

// Keep the slate scan the same size on gateposts, the sloping keep and 100 m ramparts.
export function kuroMasonry(parent: THREE.Group, geo: THREE.BufferGeometry, x: number, y: number, z: number, angle = 0) {
  const { position, normal, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = Math.abs(normal.getX(i)) > .7 ? position.getZ(i) : position.getX(i);
    const v = Math.abs(normal.getY(i)) > .7 ? position.getZ(i) : position.getY(i);
    uv.setXY(i, (u + x + z) / 5.4, (v + y) / 5.4);
  }
  const mesh = new THREE.Mesh(geo, dungeonFinishes('castilloKuro').wall);
  mesh.rotation.y = angle;
  mesh.position.set(x,y,z);
  parent.add(mesh);
}

export function kuroWall(parent: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, angle = 0) {
  kuroMasonry(parent, new THREE.BoxGeometry(w,h,d), x,y+h/2,z,angle);
}

function batch(parent: THREE.Group, pieces: THREE.Group) {
  const group = bakeStonework(pieces);
  for (const mesh of group.children) {
    mesh.raycast = () => {};
    if (mesh instanceof THREE.Mesh && mesh.material.transparent) mesh.userData.noShadow = true;
  }
  parent.add(group);
}

// Alternate intact and crumbled merlons, with battered coping stones and buttresses.
export function rampart(parent: THREE.Group, x: number, z: number, angle: number, length: number) {
  const g = new THREE.Group(), rand = seeded(719 + x*103 + z);
  const n = Math.round(length/2.36);
  for (let i=0; i<n; i++) {
    const centre = (i+.5)*length/n-length/2;
    if (Math.abs(centre) > length/2-1.9) continue;
    const h = rand()<.23 ? .16+rand()*.39 : .92;
    const block = addPropBox(g,2.28,h,1.28,basalt,0,4.55,centre);
    block.rotation.x = (rand()-.5)*(h<.7 ? .48 : .04);
    if (h>.7) addPropBox(g,2.38,.14,1.41,soot,0,4.55+h,centre);
    if (i%3!==1) continue;
    kuroWall(g,2.87,4.45,1.18,0,0,centre);
    for (const y of [.18,.58,3.75,4.31]) addPropBox(g,3.07,.17,1.42,basalt,0,y,centre);
  }
  batch(parent,g);
  g.position.set(x,0,z); g.rotation.y = angle;
}

// The outer span hides with the existing canopy while the camera crosses the gate.
export function gatehouse(canopy: THREE.Group, z: number) {
  const g = new THREE.Group(), f = dungeonFinishes('castilloKuro');
  portalVault(g,f,6.4);
  for (const side of [-1,1]) {
    for (let i=0; i<3; i++) {
      const x = side*(6.42+i*.92);
      addPropBox(g,.38,3.4,.58,basalt,x,6.76,0);
      addPropBox(g,.57,.2,.78,bronze,x,9.56,0);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(.48,1.62,6),soot);
      finial.position.set(x,10.92,0); g.add(finial);
    }
    addPropBox(g,1.84,5.6,.09,f.banner,side*7.35,3.65,.58);
  }
  batch(canopy,g);
  g.position.set(0,0,z+2.2); g.scale.y = .812;
}

function brazier(parent: THREE.Group, parts: THREE.Group, x: number, z: number) {
  const profile = [[.54,0],[.54,.16],[.44,.24],[.39,.28],[.26,.39],[.21,.83],[.33,.88],[.36,.96],
    [.31,1],[.59,1.26],[.61,1.38],[.51,1.38],[.34,1.17],[0,1.17]];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),12),DM.iron);
  bowl.position.set(x,0,z); parts.add(bowl);
  for (const [r,y] of [[.42,.26],[.315,.92],[.61,1.31]]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r,.04,5,16),bronze);
    rim.rotation.x = pi/2; rim.position.set(x,y,z); parts.add(rim);
  }
  for (let i=0; i<10; i++) {
    const a = i*pi/5;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(.07,.48,4),DM.iron);
    tooth.position.set(x+.59*Math.sin(a),1.5,z+.59*Math.cos(a)); parts.add(tooth);
  }
  const fire = new THREE.Group();
  fire.position.set(x,1.17,z); fire.scale.setScalar(.72); parent.add(fire);
  addFlames(fire, x>0 ? 385 : 28);
}

// Iron straps, bosses and a ring pull follow the angle of each door leaf.
function door(parts: THREE.Group, side: number, z: number) {
  const g = new THREE.Group();
  g.position.set(side*1.45,.4,z+.25); g.rotation.y = side*.52; parts.add(g);
  for (let i=-2;i<=2;i++) addPropBox(g,.36,4.4,.24,dungeonFinishes('castilloKuro').lacquer,i*.37,0,0);
  for (const y of [.21,1,3.03,4.06]) {
    addPropBox(g,1.84,.19,.09,DM.iron,0,y,.14);
    for (let i=-2;i<=2;i++) {
      const stud = addPropBox(g,.093,.093,.076,bronze,i*.36,y+.049,.202);
      stud.rotation.z = pi/4;
    }
  }
  for (const s of [-1,1]) addPropBox(g,.079,4.4,.085,bronze,.86*s,0,.16);
  const boss = addPropBox(g,.52,.52,.13,DM.iron,-side*.46,1.9,.17);
  boss.rotation.z = pi/4;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.195,.046,6,24),bronze);
  ring.position.set(-side*.46,1.99,.29); g.add(ring);
}

// The sloping foundation recedes half a metre per metre of rise. The buttresses
// and recessed lancets follow that pitch, leaving the walkable ground clear.
function lancet(parent: THREE.Group, x: number, y: number, z: number, slope = .5) {
  const g = new THREE.Group();
  g.position.set(x,y,z); g.rotation.x = -Math.atan(slope);
  if (!slope) g.scale.set(.88,.74,.88);
  parent.add(g);
  addPropBox(g,1.46,3.35,.16,soot,0,0,0);
  addPropBox(g,.74,2.85,.11,ember,0,.22,.098);
  for (let i=-2;i<=2;i++) addPropBox(g,.105,2.96,.11,DM.iron,i*.174,.2,.197);
  for (const s of [-1,1]) {
    addPropBox(g,.29,3.27,.43,basalt,.63*s,0,.14);
    const rib = addPropBox(g,.31,1.56,.45,basalt,.33*s,3.04,.14);
    rib.rotation.z = s*.505;
  }
  for (const h of [0,3.09]) addPropBox(g,1.81,.2,.68,basalt,0,h,.16);
  for (const h of [.47,1.56,2.72]) addPropBox(g,.97,.085,.1,bronze,0,h,.29);
}

export function keepWindows(parent: THREE.Group, width: number, height: number, y: number, z: number) {
  const parts = new THREE.Group();
  for (const side of [-1,1]) {
    for (const dx of [.12,.33]) lancet(parts,side*width*dx,y+height*.26,z+.035,0);
    for (const dx of [.225,.47]) {
      const x = side*width*dx;
      kuroWall(parts,.78,height,.81,x,y,z);
      for (const dy of [.54,height-.84]) addPropBox(parts,1.06,.23,1.05,basalt,x,y+dy,z);
    }
    for (let i=0; i<width/2; i++) {
      addPropBox(parts,.5,.64,.78,soot,side*(i+.5),y+height-.95,z+.16);
    }
  }
  addPropBox(parts,width,.22,.64,basalt,0,y+height-.56,z+.25);
  batch(parent,parts);
}

// Smouldering light falls off into the dark beyond the iron doors.
function threshold(parent: THREE.Group, z: number) {
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: { tick: surfaceWeather, dust: {value:surfaceNoise()} },
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv;
      uniform vec3 tick;
      uniform sampler2D dust;
      void main(){
        vec2 p = vUv - vec2(.5,.07);
        float t = tick.z;
        vec2 smoke = texture2D(dust,vUv*vec2(.42,.87)-vec2(.012,.059)*t).rg;
        float glow = exp(-length(p*vec2(2.6,6.2)))*(.66+smoke.x*.79);
        vec2 uv = vUv*vec2(1.,2.3)-vec2(.024,.27)*t;
        float ash = smoothstep(.82,.94,texture2D(dust,uv).g)*max(.0,.62-p.y);
        gl_FragColor=vec4(vec3(.009,.005,.008)+vec3(2.8,.47,.041)*(glow+ash),1.);
      }`
  }),CLS.light);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.64,4.15),mat);
  glow.position.set(0,2.68,z+.17); glow.userData.noShadow = true;
  parent.add(glow);
}

export function keepFacade(parent: THREE.Group, z: number) {
  const parts = new THREE.Group(), f = dungeonFinishes('castilloKuro');
  kuroWall(parts,7.4,5.24,3.68,0,0,z-1.84);
  addPropBox(parts,4.6,4.87,.14,soot,0,.07,z+.04);
  threshold(parent,z);
  addPropBox(parts,4.21,.62,.73,basalt,0,0,z+.28);
  const arch = new THREE.Group();
  portalVault(arch,f,2.79);
  arch.position.z = z+.52; parts.add(arch);
  for (const side of [-1,1]) {
    door(parts,side,z);
    brazier(parent,parts,side*3.9,z+1.8);
    for (const x of [5.3,10.5,14.7]) {
      const buttress = new THREE.Group();
      buttress.position.set(side*x,0,11); buttress.rotation.x = -Math.atan(.5); parts.add(buttress);
      kuroWall(buttress,1.38,9,1.03,0,0,0);
      for (const y of [.82,1.18,5.45,7.98,8.39]) addPropBox(buttress,1.7,.23,1.43,basalt,0,y,0);
    }
    lancet(parts,side*7.9,1.72,10.16);
    lancet(parts,side*12.6,1.72,10.16);
    const banner = addPropBox(parts,1.48,4.1,.086,f.banner,side*5.3,3.52,9.04);
    banner.rotation.x = -Math.atan(.5);
  }
  addPropBox(parts,31,.43,30.9,basalt,0,7.71,-8);
  addPropBox(parts,30.3,.14,30.5,soot,0,7.52,-8);
  batch(parent,parts);
}

export function courtPiers(g: THREE.Group) {
  const parts = new THREE.Group(), f = dungeonFinishes('castilloKuro');
  for (const side of [-1,1]) {
    pier(parts,f,side*2.3,4.12,.331);
    const brace = addPropBox(parts,.22,1.2,.32,soot,side*1.88,3.12,0);
    brace.rotation.z = -side*.78;
    for (let i=0; i<17; i++) {
      const t = i/16;
      const link = new THREE.Mesh(new THREE.TorusGeometry(.079,.017,4,9),bronze);
      link.position.set(side*(.38+1.8*t),3.62-.35*Math.sin(t*pi),.24);
      link.rotation.y = i%2 ? 1.21 : 0; parts.add(link);
    }
  }
  addPropBox(parts,6.55,.078,.62,bronze,0,4.29,0);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(.49,48),f.crest);
  sun.position.set(0,3.85,.31); parts.add(sun);
  batch(g,parts);
}
