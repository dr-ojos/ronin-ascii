// Fitted to the same bind pose as the player, with independent cloth and rigid articulation.
import * as T from 'three';
import { bindCape } from './jin-cape';
import { brocade } from './warrior-materials';
import { jinHead, headAsset } from './assets';
import { heroPortrait } from './hero-portrait';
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
  jinwoo: { ...base, shirt: 0x121722, collar: 0x080b15, coat: 0x121621, pants: 0x10101b,
    cuff: 0x263747, forearm: 0x252932, boot: 0x161e26, sole: 0x070912, welt: 0x35d8ee },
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
function face(group: T.Group, elf: boolean, finish: (o: T.Object3D) => void) {
  if (headAsset) {
    group.add(heroPortrait(elf));
    return;
  }
  // Lightweight backup if the textured scan could not be loaded.
  void jinHead.then(model => {
    if (!model) return;
    const f = model.clone();
    f.position.set(0,-.078,-.002);
    f.scale.set(.038,.045,.037);
    const hair = f.getObjectByName('Hair') as T.Mesh;
    if (hair) hair.material = lit(elf ? 0xb98543 : 0x13141e);
    finish(f);
    group.add(f);
  });
}

// One bias-cut cowl. Ripples converge at the pin on the shoulder.
function cowl(group:T.Group, jin = false) {
  const mat=lit(jin ? 0x101521 : 0x284b25);
  mat.userData.illustrated=false;
  if (jin) {
    mat.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>',
        'gl_FragColor.rgb *= vec3(.28,.33,.44);\n#include <tonemapping_fragment>');
    };
    mat.customProgramCacheKey = () => 'jin-cowl';
  }
  mat.normalMap=brocade;
  const geo=new T.PlaneGeometry(1,1,96,32);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=2*pi*p.getX(i), v=.5-p.getY(i), x=Math.sin(a),z=Math.cos(a);
    const fold=.008*Math.sin(v*16+2*x+z)+.004*Math.cos(a*7+v*4);
    const r=.079+.071*v+.012*Math.sin(v*pi)+fold;
    if (jin) {
      // Bias-cut folds tuck under the chin on one side and cross at the shoulder clasp.
      const drape = .017 * Math.sin(a * 2 + v * 3) + .014 * x;
      p.setXYZ(i,x*r,.061-.116*v-.024*z+drape,z*r+.022*v);
      continue;
    }
    p.setXYZ(i,x*r,.085-.14*v-.037*z-.024*x*z+.009*Math.cos(a*3+v),z*r+.022*v);
  }
  geo.computeVertexNormals();
  add(group,geo,mat);
  const brass=lit(jin ? 0x566379 : 0xc48c46,true);
  oval(group,brass,[-.104,-.025,.092],[.025,.026,.013]).rotation.y=-.74;
  oval(group,jin ? new T.MeshBasicMaterial({color:0x48efff}) : lit(0x0a6053,true),[-.112,-.025,.101],[.014,.016,.008]).rotation.y=-.74;
}

function bannerPattern(elf: boolean) {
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
  return map;
}
function banner(elf: boolean, jin: boolean) {
  const mat = lit(0xffffff);
  if (jin) bindCape(mat);
  else mat.map = bannerPattern(elf);
  mat.normalMap = brocade;
  mat.normalScale.setScalar(0.48);
  mat.userData.glyphRest = true;
  const cols = jin ? 29 : 21, rows = jin ? 26 : 21;
  return new HangingCloth({ cols, rows, closed: false, material: mat, flutter: elf ? 1.1 : jin ? .72 : 0.46,
    gravity: elf ? 2.5 : 6, drape: elf ? 30 : 24, drapeMoving: 9, drag: 4, ceiling: true, behind: elf ? .064 : .11,
    rest(i, j, v) {
      const u = i / (cols - 1) * 2 - 1, t = j / rows;
      const folds = Math.cos(3.5 * pi * u + t) * (0.012 + 0.026 * t);
      if (jin) {
        const width = .197 + .232 * t + .032 * Math.sin(pi * t);
        const pleat = (.018 + .032 * t) * Math.cos(4.5 * pi * u + .65 * Math.sin(t * 5 + u));
        return v.set(width * u, -1.33 * t + .16 * t ** 4 * u * u - .044 * (1-u*u),
          -.166 - .26 * t + pleat + u*u * .065);
      }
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
  const elf = id === 'lumen', knight = id === 'igris', jin = id === 'jinwoo';
  const chest = bones.Spine2 ? 'Spine2' : 'Spine1';
  const neck = bones.Neck ? P('Neck') : P('Head').add(new V(0, -0.12, 0));
  const skull = P('Head'), hh = P('HeadTop_End').y - skull.y;
  const updates: ((time: number, speed: number, dt: number) => void)[] = [];
  const skin = realistic ? heroSkin(id,bones,P) : null;
  if(skin){
    root.add(skin.group);
    finish(skin.group);
    heroBodies.set(id, skin.group);

  } else if (realistic) {
    const body = jinClothes(bones, { palette: palettes[id], cut: jin ? 'igris' : id });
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
  if(elf || jin) cowl(torso, jin);
  if (realistic && (jin || elf)) {
    // Bridge the moving wrist to the open vambrace, with a flexible leather gusset
    // below overlapping metal bands. Everything beyond it follows the captured fingers.
    const glove = new T.MeshStandardMaterial({color:0x212934, emissive:0x1e242c, roughness:.89});
    glove.userData.titanSurface = true;
    const band = lit(jin ? 0x1a2635 : 0x45332a,true);
    const seam = new T.MeshBasicMaterial({ color: jin ? 0x25cadd : 0xc09559 });
    for (const side of ['Left','Right']) {
      const cuff = new T.Group();
      cuff.position.copy(P(side+'Hand'));
      const axis = cuff.position.clone().sub(P(side+'ForeArm')).normalize();
      cuff.quaternion.setFromUnitVectors(new V(0,1,0),axis);
      oval(cuff,glove,[0,-.014,0],[.038,.047,.038]);
      for (let k=0;k<3;k++) {
        const r=.044+.003*k;
        add(cuff,new T.CylinderGeometry(r,r+.004,.018,16),band,0,-.011-k*.015,0);
      }
      add(cuff,new T.TorusGeometry(.046,.0017,6,20),seam,0,-.015,0).rotation.x=pi/2;
      hang(id,side+'ForeArm',cuff);

      // Fit a curved leather back to the metacarpals. Its short overlapping
      // edge hides the opening at the wrist as the hand bends away from the cuff.
      const hand = side+'Hand', wrist = P(hand);
      const along = P(hand+'Middle1').sub(wrist).normalize();
      const span = P(hand+'Index1').sub(P(hand+'Pinky1')).normalize();
      const back = new V().crossVectors(along,span).normalize();
      span.crossVectors(back,along);
      const sign = side === 'Right' ? 1 : -1;
      const guard = new T.Group();
      guard.position.copy(wrist);
      guard.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(along,span,back));
      oval(guard,glove,[.034,0,0],[.068,.044,.034]);
      oval(guard,band,[.066,0,.021*sign],[.047,.049,.014]);
      for (const x of [.049,.062]) {
        stroke(guard,x===.049?seam:glove,.0016,[[x,-.036,.029*sign],[x+.014,0,.036*sign],[x,.036,.029*sign]]);
      }
      hang(id,hand,guard);
      for (const i of [1,2,3]) {
        const segment = hand+'Thumb'+i;
        const start = P(segment), end = P(hand+'Thumb'+(i+1));
        const pad = new T.Group();
        pad.position.copy(start).lerp(end,.5);
        pad.quaternion.setFromUnitVectors(new V(0,1,0),end.clone().sub(start).normalize());
        const radius = i===1 ? .021 : i===2 ? .016 : .014;
        oval(pad,glove,[0,0,0],[radius,start.distanceTo(end)*.5+.01,radius]);
        hang(id,segment,pad);
      }
    }
  }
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
  {
    const cloth = banner(elf, jin);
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
