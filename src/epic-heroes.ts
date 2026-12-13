// Fitted to the same bind pose as the player, with independent cloth and rigid articulation.
import * as T from 'three';
import { brocade } from './warrior-materials';
import { jinHead, headAsset } from './assets';
import { realHead, SCAN } from './real-head';
import { heroSkin } from './hero-skin';
import { jinClothes, type TailoredPalette } from './jin-outfit';
import { HangingCloth, type Capsule } from './cloth';
import { forgedMetalPBR, braidedSilkPBR } from './class-armor';
import { taperTube } from './beast-art';
import type { ClassId } from './classes';

export const heroes = ['lumen', 'jinwoo', 'igris'] as const;
type Hero = typeof heroes[number];
export function isEpic(id: ClassId): id is Hero {
  return id === 'lumen' || id === 'jinwoo' || id === 'igris';
}
type Point = [number, number, number];
const V = T.Vector3, pi = Math.PI;
const base: TailoredPalette = {
  shirt: 0xeef5ff, collar: 0xc4d0dd, coat: 0x263458, lining: 0x6b77ad, facing: 0xbccafa,
  lapel: 0x31446e, hood: 0x1a213d, hoodEdge: 0x526696, cuff: 0x405581,
  pants: 0x282338, forearm: 0xf1bf9f, boot: 0x27324a, sole: 0xe4eaf5, welt: 0x91accc, lace: 0xf4faff
};
const palettes = {
  jinwoo: base,
  lumen: { ...base, shirt: 0x33343f, collar: 0x52732b, pants: 0x3c3943, forearm: 0xeeb78b, boot: 0x413332, sole: 0x29222b, welt: 0xc5ec53 },
  igris: { ...base, shirt: 0x511023, collar: 0x33101a, coat: 0x5e1123, cuff: 0x951322, pants: 0x300f1c,
    forearm: 0x771323, boot: 0xb42229, sole: 0x360f19, welt: 0xd94a35 }
};

function lit(color: number, metal = false) {
  const maps = metal ? forgedMetalPBR() : braidedSilkPBR();
  const m = new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: metal ? 0.9 : 0.95,
    metalness: metal ? 0.48 : 0, normalMap: maps.normal, normalScale: new T.Vector2(0.36, 0.36), roughnessMap: maps.rough });
  m.userData.titanSurface = true;
  if (!metal) m.userData.illustrated = true;
  return m;
}
function add(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function oval(parent: T.Object3D, mat: T.Material, p: Point, size: Point) {
  const m = add(parent, new T.SphereGeometry(1, 20, 12), mat, ...p);
  m.scale.set(...size);
  return m;
}
function stroke(parent: T.Object3D, mat: T.Material, radius: number, points: Point[], tip = radius) {
  return add(parent, taperTube(points, radius, tip, 7, 14), mat);
}
// The scan and the hair are separately fitted so that neither changes the skull proportions.
function face(group: T.Group, elf: boolean, finish: (o: T.Object3D) => void) {
  const skin = lit(0xc58e64), hair = lit(elf ? 0xd89f53 : 0x161625);
  hair.userData.illustrated = false;
  const substitute=new T.Group();
  group.add(substitute);
  if (headAsset) {
    const {group:scan} = realHead({hair:elf?0xac712f:0x161625, eyeStyle:elf?'vagabond':'monarch'});
    const unit=.211/(SCAN.crown-SCAN.chin);
    scan.scale.set(unit*.94,unit,unit);
    scan.position.set(0,.097-SCAN.crown*unit,.003);
    scan.children.slice(1).forEach(eye=>{
      eye.position.z+=.18;
      eye.scale.y*=1.28;
    });
    substitute.add(scan);
  }
  if (elf) for (const s of [-1, 1]) {
    stroke(group, skin, .021, [[s*.062,-.02,0],[s*.091,.001,-.014],[s*.143,.047,-.061]],.0008);
    stroke(group, lit(0x8b4634), .009, [[s*.079,-.018,.009],[s*.101,.008,-.012],[s*.132,.038,-.044]],.0005);
    add(group,new T.OctahedronGeometry(.006),new T.MeshStandardMaterial({color:0xaa2249}),s*.086,-.032,.004).scale.y=2;
  }
  void jinHead.then(model => {
    if (!model) return;
    substitute.removeFromParent();
    const f = model.clone();
    f.position.set(0,-.078,-.002);
    f.scale.set(elf?.037:.038,elf?.043:.045,.037);
    f.traverse(o => {
      const m = o as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
      if (!m.isMesh) return;
      if (m.name === 'Hair') {
        m.material=hair;
        m.scale.set(elf?1.09:1,elf?1.1:1.03,1);
        m.rotation.y=elf?.23:-.12;
      } else {
        m.material=m.material.clone();
        if(m.name==='Iris') { m.material.emissive.setHex(elf?0x148d76:0x8340ff); m.material.emissiveIntensity=.35; }
        if(m.name==='AdultFace') {
          m.material.roughness=.82;
          m.material.color.setHex(elf?0xe0b39a:0xb9adb1);
          m.material.userData.titanSurface=true;
          m.material.onBeforeCompile=sh=>{
            // Broad, warm bounce across the jaw keeps the small facial planes legible.
            sh.fragmentShader=sh.fragmentShader.replace('#include <tonemapping_fragment>',`
              float turn=clamp(.5+.5*dot(normal,normalize(vec3(-.55,.42,.74))),0.,1.);
              vec3 bounce=diffuseColor.rgb*mix(vec3(.44,.34,.39),vec3(.98,.93,.87),turn);
              gl_FragColor.rgb=mix(bounce,gl_FragColor.rgb,.39);
              #include <tonemapping_fragment>
            `);
          };
          m.material.customProgramCacheKey=()=>'hero-portrait-skin';
        }
      }
    });
    finish(f);
    f.traverse(o=>{o.castShadow=false;});
    group.add(f);
  });
}

// One bias-cut cowl. Ripples converge at the pin on the shoulder.
function cowl(group:T.Group) {
  const mat=lit(0x284b25);
  mat.userData.illustrated=false;
  mat.normalMap=brocade;
  const geo=new T.PlaneGeometry(1,1,96,32);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=2*pi*p.getX(i), v=.5-p.getY(i), x=Math.sin(a),z=Math.cos(a);
    const fold=.008*Math.sin(v*16+2*x+z)+.004*Math.cos(a*7+v*4);
    const r=.079+.071*v+.012*Math.sin(v*pi)+fold;
    p.setXYZ(i,x*r,.085-.14*v-.037*z-.024*x*z+.009*Math.cos(a*3+v),z*r+.022*v);
  }
  geo.computeVertexNormals();
  add(group,geo,mat);
  const brass=lit(0xc48c46,true);
  oval(group,brass,[-.104,-.025,.092],[.025,.026,.013]).rotation.y=-.74;
  oval(group,lit(0x0a6053,true),[-.112,-.025,.101],[.014,.016,.008]).rotation.y=-.74;
}

function banner(elf: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const dye = c.createLinearGradient(0, 0, 0, 512);
  dye.addColorStop(0, elf ? '#699334' : '#93112a');
  dye.addColorStop(1, elf ? '#143b2e' : '#270c22');
  c.fillStyle = dye;
  c.fillRect(0, 0, 512, 512);
  c.strokeStyle = elf ? '#d7f169' : '#e78550';
  for (const d of [8, 16]) {
    c.lineWidth = d === 8 ? 5 : 1.5;
    c.strokeRect(d, -20, 512 - d * 2, 527 - d);
  }
  c.translate(256, 155);
  c.scale(elf ? 1.7 : 1, elf ? 0.45 : 0.76);
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(0, 10 + k * 21);
      c.quadraticCurveTo(23, -49 + k * 38, 96 - k * 17, -60 + k * 30);
      c.lineTo(0, 20 + k * 22);
      c.stroke();
    }
    c.restore();
  }
  c.beginPath(); c.moveTo(0, -79); c.lineTo(14, -29); c.lineTo(0, 12); c.lineTo(-14, -29); c.closePath(); c.stroke();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mat = lit(0xffffff);
  mat.map = map;
  mat.normalMap = brocade;
  mat.normalScale.setScalar(0.48);
  mat.userData.glyphRest = true;
  const cols = 21, rows = 21;
  return new HangingCloth({ cols, rows, closed: false, material: mat, flutter: elf ? 1.1 : 0.46,
    gravity: elf ? 2.5 : 6, drape: elf ? 30 : 24, drapeMoving: 9, drag: 4, ceiling: true, behind: elf ? .064 : .11,
    rest(i, j, v) {
      const u = i / (cols - 1) * 2 - 1, t = j / rows;
      const folds = Math.cos(3.5 * pi * u + t) * (0.012 + 0.026 * t);
      return elf ? v.set(-0.065 - 0.25 * t + u * 0.095, -0.37 * t + folds + 0.07 * u * t, -0.081 - 0.59 * t)
        : v.set(u * (0.18 + 0.21 * t), -1.27 * t + t ** 4 * (0.16 * u * u + 0.045 * Math.sin(u * 16)),
          -0.139 - 0.27 * t + folds + u * u * 0.025);
    } });
}

type Rig = Record<string, T.Object3D>;
/** each hero's body as built (the artist's skin or the tailored clothes): hero-armor.ts measures it */
export const heroBodies = new Map<Hero, T.Object3D>();
export function buildHero(id: Hero, bones: Rig, root: T.Object3D, P: (n: string) => T.Vector3,
  hang: (id: string, bone: string, o: T.Object3D) => void, finish: (o: T.Object3D) => void, realistic: boolean) {
  const elf = id === 'lumen', knight = id === 'igris';
  const chest = bones.Spine2 ? 'Spine2' : 'Spine1';
  const neck = bones.Neck ? P('Neck') : P('Head').add(new V(0, -0.12, 0));
  const skull = P('Head'), hh = P('HeadTop_End').y - skull.y;
  const updates: ((time: number, speed: number, dt: number) => void)[] = [];
  const skin = realistic ? heroSkin(id,bones,P) : null;
  if(skin){
    root.add(skin.group);
    finish(skin.group);
    heroBodies.set(id, skin.group);
    if(!knight&&!elf) updates.push(skin.flutter);
  } else if (realistic) {
    const body = jinClothes(bones, { palette: palettes[id], cut: id });
    body.material.normalMap = brocade;
    body.material.normalScale.setScalar(0.37);
    body.material.userData.glyphYUp = true;
    if (body.userData.billow) updates.push(body.userData.billow);
    root.add(body);
    finish(body);
    heroBodies.set(id, body);
  }
  const head = new T.Group();
  head.position.copy(skull).add(new V(0, realistic ? hh * .435 : 0, .008));
  const torso = new T.Group();
  torso.position.copy(neck);
  if (!knight || !skin) face(head, elf, finish);
  if(elf) cowl(torso);
  if (knight) {
    const red=lit(0x950f21), edge=lit(0xbc1e2b);
    const plume = new T.Group();
    head.add(plume);
    plume.position.set(0, 0.100, -0.052);
    for (let k = -4; k <= 4; k++) {
      const x = k * 0.013;
      stroke(plume, k % 3 ? red : edge, 0.022, [[0, 0, 0], [x * 0.6, 0.118 - x * x * 8, -0.094],
        [x, -0.012, -0.219], [1.3 * x, -0.245, -0.29], [x * 2, -0.43 + 0.11 * Math.sin(k * 2), -0.41]], 0.001);
    }
    updates.push((t, speed) => {
      plume.rotation.x = speed * 0.58 + 0.064 * Math.sin(3.5 * t);
      plume.rotation.y = 0.15 * Math.sin(3 * t);
    });
  }
  if(head.children.length) hang(id, 'Head', head);
  if(torso.children.length) hang(id, chest, torso);
  if (elf || knight) {
    const cloth = banner(elf);
    const anchor = new T.Group();
    anchor.position.copy(neck);
    anchor.position.y -= elf ? 0.02 : 0.064;
    anchor.add(cloth.mesh);
    hang(id, chest, anchor);
    const capsules: Capsule[] = [0.17,0.113,0.113].map(r => ({ a: new V(), b: new V(), r }));
    const facing=new V(),last=new V();
    updates.push((_t, speed, dt) => {
      root.getWorldDirection(facing);
      // Discontinuous preview turns and auto-aim snaps can put the entire cloth inside the body.
      if(last.dot(facing)<.58) cloth.resetDrape();
      last.copy(facing);
      for (const [i, name] of ['Hips', 'LeftUpLeg', 'RightUpLeg'].entries()) {
        bones[name].getWorldPosition(capsules[i].a);
        bones[[chest,'LeftLeg','RightLeg'][i]].getWorldPosition(capsules[i].b);
      }
      cloth.update(dt, Math.min(speed, 1), capsules, root.position.y + 0.04);
    });
  }
  let speed = 0;
  return (time: number, dt: number, target: number) => {
    speed = T.MathUtils.damp(speed, target, 8, dt);
    for (const update of updates) update(time, speed, dt);
  };
}
