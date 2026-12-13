// Lair creatures face +Z. Batch the fixed details of each joint into one
// indexed mesh. All instances share the sculpts and their painted atlas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { limbGeo, loftMesh, taperTube } from './beast-art';
import { mangaFinish } from './manga-art';
import { M } from './materials';
import type { EnemyModel, LairKind } from './types';

type V = [number, number, number];
type Pose = Parameters<EnemyModel['update']>[1];
const { sin, cos, PI } = Math;
const { clamp, damp, smoothstep } = THREE.MathUtils;
const ink = 0x10101a, brass = 0xb48a51, ivory = 0xddccab, leather = 0x422d26;
const sides = [-1, 1];
const cache = new Map<string, THREE.BufferGeometry>();
const ringGeo = new THREE.RingGeometry(.85, 1.05, 28).rotateX(-PI / 2);
let atlas: THREE.DataTexture | undefined;

// Mottled skin, diamond brocade and striated enamel. Keep texels inside
// their row even on narrow strips of fabric viewed from a distance.
function paintedAtlas() {
  if (atlas) return atlas;
  const w = 128, pixels = new Uint8Array(w * w * 4 * 3);
  for (let y = 0; y < w * 3; y++) for (let x = 0; x < w; x++) {
    const u = x * 2 * PI / w, v = y * 2 * PI / w;
    const grain = sin(x * 76.3 + y * 89.2) * 1437.89;
    const d = Math.abs(cos(8*u) + cos(4*v));
    const pattern = y < w ? 220 + 14*sin(5*u + sin(7*v)) * cos(6*v) + 10*sin(17*u + 8*v)
      : y < w*2 ? 198 + (d < .24 || d > 1.8 ? 42 : 0) + 9*cos(47*u)*sin(54*v)
      : 211 + 17*sin(18*u + 2*cos(3*v)) + 12*sin(36*u + 4*cos(3*v));
    const i = (y*w + x)*4;
    pixels.fill(Math.min(255, pattern + 29*(grain - Math.floor(grain) - .5)), i, i+3);
    pixels[i+3] = 255;
  }
  atlas = new THREE.DataTexture(pixels, w, w*3);
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

class Sculpt {
  parts: THREE.BufferGeometry[] = [];
  paint(g: THREE.BufferGeometry, color: number, row = 0) {
    const { position, normal, uv, color: shade } = g.attributes;
    const rgb = new THREE.Color(color), colors = new Float32Array(position.count*3);
    // loftMesh tiles its UVs twice, but the atlas rows cannot wrap vertically.
    let uMax = 1, vMax = 1;
    for (let i=0; i<uv.count; i++) {
      uMax = Math.max(uMax,uv.getX(i));
      vMax = Math.max(vMax,uv.getY(i));
    }
    for (let i = 0; i < position.count; i++) {
      const k = (shade?.getX(i) ?? 1) * (.89 + .16*normal.getY(i));
      colors[i*3] = rgb.r*k; colors[i*3+1] = rgb.g*k; colors[i*3+2] = rgb.b*k;
      uv.setXY(i, uv.getX(i)/uMax, (row + .04 + .92*uv.getY(i)/vMax)/3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
  }
  oval(c: number, p: V, scale: V, tilt = 0, row = 0) {
    this.paint(new THREE.SphereGeometry(1, 12, 8).scale(...scale).rotateZ(tilt).translate(...p), c, row);
  }
  curl(c: number, a: number, b: number, ...points: V[]) {
    this.paint(taperTube(points, a, b, 7, Math.max(5, points.length*2)), c);
  }
  band(c: number, p: V, r: number, tube: number, flat = false, depth = 1) {
    this.paint(new THREE.TorusGeometry(r, tube, 6, 16).rotateX(flat ? PI/2 : 0).scale(1,1,depth).translate(...p), c, 2);
  }
  // Each triangular face catches a different amount of the crystal's light.
  crystal(p: V, size: V) {
    const g = new THREE.OctahedronGeometry(1).scale(...size).translate(...p);
    const { normal } = g.attributes;
    g.setIndex(Array.from({ length: normal.count }, (_,i) => i));
    this.paint(g,0xbafff5);
    const color = g.attributes.color;
    for (let i=0; i<normal.count; i++) {
      const k = .09 + .34*(1-normal.getX(i)) + .22*normal.getY(i);
      color.setXYZ(i, k*k, k, k*1.5);
    }
  }
  // Cross-sections in descending order (height, half-width, half-depth).
  // Displace every ring along the same pleats and fray only the bottom edge.
  drape(c: number, rings: V[], fray: number, x = 0) {
    const n = 64, g = new THREE.PlaneGeometry(1,1,n,rings.length-1);
    const p = g.attributes.position;
    rings.forEach(([y,w,d],j) => {
      for (let i=0;i<=n;i++) {
        const a = i*2*PI/n, k = j/(rings.length-1);
        const fold = 1 + (.025+.053*k)*sin(13*a+1.3*k) + .032*cos(19*a-.4*k);
        const hem = fray*k*k*(.38*sin(7*a)+.3*sin(13*a)+.42*cos(3*a));
        p.setXYZ(j*(n+1)+i, x+w*fold*sin(a), y+hem, d*fold*cos(a));
      }
    });
    g.computeVertexNormals();
    this.paint(g,c,1);
  }
  // A ridged, keeled carapace. Sections run tail to neck, with raised
  // lengthwise flutes and a dark undercut beneath each overlapping plate.
  plate(c: number, rings: V[], pos: V, tilt = 0) {
    const n = 32;
    const g = loftMesh(rings.map(([z,r,h]) => ({
      z,y:0,rx:r,ryTop:h,ryBot:h*.48,topPinch:.4,square:.16,shadeSide:.55,shadeBot:.27
    })),n);
    const p = g.attributes.position;
    for(let i=0;i<p.count;i++){
      const a = (i%(n+1))/n*PI*2;
      const ridge = 1 + .09*cos(8*a);
      p.setXYZ(i,p.getX(i)*ridge,p.getY(i)*ridge,p.getZ(i));
    }
    g.computeVertexNormals();
    this.paint(g.rotateZ(tilt).translate(...pos),c,2);
  }
  gem(c: number, p: V, scale: V) {
    const g = new THREE.OctahedronGeometry(1).scale(...scale).translate(...p);
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_,i) => i));
    this.paint(g, c, 2);
  }
}

function joint(parent: THREE.Object3D, pos: V = [0,0,0]) {
  const pivot = new THREE.Group();
  pivot.position.set(...pos);
  parent.add(pivot);
  return pivot;
}

function rig(kind: LairKind) {
  const root = new THREE.Group(), beetle = kind === 'kabuto';
  const surface = M(0xffffff, { vertexColors: true, map: paintedAtlas(), roughness: beetle ? .49 : .74, metalness: beetle ? .47 : .06 });
  surface.userData.inkCloth = beetle ? .68 : .61;
  surface.userData.fixedInk = true;
  surface.side = THREE.DoubleSide;
  const light = new THREE.MeshBasicMaterial({ vertexColors: kind === 'chamanGoblin', color: beetle ? 0xff3916 : kind === 'goblin' ? 0xffa02b : 0x39ffe2 });
  const base = light.color.clone();
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  ring.visible = false;
  root.add(ring);
  function part(parent: THREE.Object3D, id: string, build: (b: Sculpt) => void, glow = false) {
    const key = kind + '/' + id;
    let geo = cache.get(key);
    if (!geo) {
      const b = new Sculpt();
      build(b);
      geo = mergeGeometries(b.parts)!;
      cache.set(key, geo);
    }
    const mesh = new THREE.Mesh(geo, glow ? light : surface);
    mesh.name = key;
    mesh.receiveShadow = !glow;
    parent.add(mesh);
    return mesh;
  }
  function finish(animate: (dt: number, pose: Pose, time: number, stride: number, wind: number, strike: number) => void): EnemyModel {
    mangaFinish(root);
    let time = Math.random()*6, stride = time, wind = 0, strike = 0;
    const model: EnemyModel = {
      root, ring,
      update(dt, pose) {
        time += dt;
        stride += dt * Math.min(21, 3 + pose.speed * (beetle ? 2.5 : 3.4));
        const p = pose.progress ?? 0;
        wind = damp(wind, pose.state === 'windup' ? smoothstep(p, 0, .8) : 0, pose.state === 'strike' ? 34 : 15, dt);
        strike = damp(strike, pose.state === 'strike' ? 1 - smoothstep(p, .58, 1) : 0, pose.state === 'strike' ? 38 : 12, dt);
        light.color.copy(base).multiplyScalar(1.45 + .15*sin(4*time) + wind*(2.6 + .6*sin(26*time)) + strike*2);
        animate(dt, pose, time, stride, wind, strike);
      },
      setFlash(v) { surface.emissive.setRGB(v, .64*v, .46*v); },
      dispose() { surface.dispose(); light.dispose(); ring.material.dispose(); }
    };
    model.update(0, { state: 'idle', moving: 0, speed: 0 });
    return model;
  }
  return { root, part, finish };
}

export function createLairFoe(kind: LairKind): EnemyModel {
  if (kind === 'kabuto') return createKabuto();
  const { root, part, finish } = rig(kind);
  const mage = kind === 'chamanGoblin';
  const skin = mage ? 0x688e54 : 0x719547, brow = mage ? 0x334832 : 0x3b522a;
  const hide = 0x794224, fur = mage ? 0x443538 : 0x513127;
  const cloth = mage ? 0x472a4e : 0x863724;
  const hips = joint(root), torso = joint(hips), head = joint(torso,[0,mage ? .611 : .562,mage ? .142 : .212]);
  head.scale.set(.662,.672,.694);
  part(torso,'body', b => {
    b.oval(mage ? cloth : skin,[0,.24,-.014],[.17,.259,.134]);
    b.oval(mage ? cloth : skin,[0,.372,-.035],[.25,.176,.164]);
    b.oval(brow,[0,.482,.064],[.132,.146,.18]);
    // A patched belt, off-centre buckle, pouch and scavenged trinkets.
    b.drape(leather,[[.121,.185,.148],[.023,.194,.157]],.004);
    for (const s of sides) {
      b.curl(hide,.009,.008,[0,.072+s*.035,.157],[.14,.07+s*.034,.102],[.187,.069+s*.033,0],[.13,.07+s*.033,-.117],[0,.07+s*.033,-.155]);
      for(let i=0;i<4;i++) b.oval(brass,[s*(.061+i*.034),.075,.154-.009*i*i],[.009,.01,.008]);
    }
    b.band(brass,[-.029,.068,.158],.048,.011);
    b.curl(brass,.009,.006,[-.078,.067,.173],[-.052,.07,.18],[-.014,.064,.173]);
    b.oval(leather,[-.184,.002,.057],[.086,.108,.096],-.21);
    b.oval(hide,[-.184,.047,.096],[.093,.054,.073],-.21);
    b.oval(brass,[-.199,.022,.166],[.015,.016,.012]);
    b.band(brass,[.165,.012,.101],.04,.008);
    for (let i=0;i<3;i++) b.curl(i===1?ivory:hide,.014,.001,[.152+i*.014,-.013,.115],[.17+i*.021,-.065,.14],[.153+i*.034,-.113-.026*i,.168]);

    if (!mage) {
      // Bare, sinewy chest with a single stitched harness and a boar-hide mantle.
      for (const s of sides) {
        b.oval(skin,[s*.099,.35,.084],[.122,.077,.064],s*.12);
        for (let i=0;i<3;i++) b.oval(skin,[s*.072,.275-i*.051,.094],[.059,.04,.032],s*-.23);
      }
      b.curl(leather,.051,.044,[.155,.46,-.066],[.155,.476,.065],[.101,.353,.149],[-.132,.114,.102]);
      b.curl(hide,.035,.031,[.157,.466,-.066],[.157,.495,.065],[.101,.364,.168],[-.132,.121,.116]);
      for (let i=0;i<6;i++) b.oval(i===2 ? brass : ivory,[.109-.04*i,.375-.044*i,.202-.009*i],[.014,.006,.006],.4);
      for (let i=0;i<3;i++) b.curl(0x633827,.008,.002,[-.178+i*.034,.396,.138],[-.141+i*.034,.362,.152],[-.106+i*.034,.311,.143]);
    } else {
      b.drape(cloth,[[.468,.246,.175],[.312,.198,.152],[.118,.166,.128]],.018);
      b.curl(leather,.018,.016,[-.192,.46,-.058],[-.164,.367,.147],[0,.202,.174],[.164,.367,.147],[.192,.46,-.058]);
      for(let i=-5;i<=5;i++) {
        const x=i*.031, h=.223+Math.abs(i)*.026;
        b.oval(i%2 ? brass : 0x32746b,[x,h,.178],[.016,.019,.021]);
        if (i%2) b.curl(ivory,.014,.001,[x,h-.014,.179],[x,h-.057,.205],[x*.97,h-.078,.217]);
      }
      b.gem(brass,[0,.175,.197],[.048,.075,.023]);
      b.gem(0x299b80,[0,.175,.212],[.035,.049,.023]);
    }
    // Overlapping guard hairs break up the shoulder outline from every angle.
    for (let i=0;i<28;i++) {
      const a = mage ? i*PI*2/28 : -.8+i*.167;
      const x=sin(a), z=cos(a), len=.098+.082*(.5+.5*sin(i*17));
      const y=.47+(mage?.036:0)+.048*sin(i*3.1);
      b.curl([fur,0x886349,0x62473a,0x372420][i%4],.061,.001,
        [x*.145,y,z*.124],[x*.233,y+.011,z*.171],[x*(.26+len*.38),y-len,z*.243-.035]);
    }
    if (!mage) {
      // Thorns growing out of a scavenged piece of bark on one shoulder.
      b.oval(0x392923,[.244,.436,-.076],[.13,.104,.159],-.28);
      for(let i=0;i<4;i++) {
        const x=.17+.052*i;
        b.curl(0xad895e,.046,.001,[x,.46,-.045*i],[x+.059,.566,-.076*i],[x+.094,.703-i*.037,-.108*i-.076]);
      }
    }
  });
  const skirt = joint(hips);
  part(skirt,'rags', b => {
    if (mage) {
      b.drape(ink,[[.044,.178,.135],[-.2,.298,.266],[-.54,.319,.318],[-.657,.36,.366]],.11);
      b.drape(cloth,[[.048,.18,.137],[-.195,.31,.28],[-.454,.342,.38],[-.562,.377,.41]],.14);
      b.drape(0x362638,[[.042,.19,.147],[-.19,.326,.311],[-.32,.343,.35]],.112);
      for (const s of sides) b.curl(0xb77741,.011,.002,[s*.114,.04,.124],[s*.19,-.192,.268],[s*.171,-.545,.384]);
    } else {
      b.drape(leather,[[.046,.176,.128],[-.057,.219,.182],[-.149,.252,.215]],.072);
      for (let i=-2;i<=2;i++) b.curl(i%2 ? 0x642c1c : cloth,.037,.003,
        [.041*i,.012,.145],[.048*i,-.087,.206],[.037*i-.018,-.293+.041*Math.abs(i),.266]);
    }
  });
  const pack = joint(torso,[0,.347,-.166]);
  part(pack,'supplies',b => {
    if (mage) {
      b.oval(leather,[0,0,-.061],[.182,.189,.102]);
      for (let i=-2;i<=2;i++) b.curl(i%2 ? cloth : 0x352136,.053,.005,[i*.055,.068,0],[i*.092,-.23,-.084],[i*.116,-.61-.087*cos(i*4),-.268]);
    } else {
      b.oval(hide,[0,.014,-.048],[.189,.123,.102]);
      for (const s of sides) b.paint(new THREE.TorusGeometry(.119,.018,6,16).rotateY(PI/2).translate(s*.103,.008,-.052),leather);
    }
  });

  part(head,'face', b => {
    b.paint(loftMesh([
      {z:-.243,y:.057,rx:.091,ryTop:.125,ryBot:.147},
      {z:-.124,y:.065,rx:.233,ryTop:.209,ryBot:.223},
      {z:.046,y:.054,rx:.258,ryTop:.195,ryBot:.238},
      {z:.166,y:.008,rx:.216,ryTop:.157,ryBot:.177},
      {z:.241,y:-.095,rx:.153,ryTop:.06,ryBot:.064}
    ],20),skin);
    // A low, hooked bridge with nostrils and a heavy, asymmetrical brow.
    b.curl(skin,.046,.018,[0,.079,.188],[0,.009,.27],[0,-.055,.368],[0,-.103,.385]);
    b.oval(skin,[0,-.069,.353],[.058,.045,.051]);
    b.oval(ink,[0,-.16,.203],[.159,.053,.071],.057);
    b.oval(skin,[0,-.119,.21],[.144,.041,.074],.057);
    for (const s of sides) {
      b.oval(brow,[s*.054,-.078,.321],[.037,.024,.037],s*.4);
      b.oval(ink,[s*.048,-.088,.349],[.016,.009,.011],s*.45);
      b.oval(brow,[s*.117,.013,.18],[.112,.068,.044],s*.32);
      b.oval(ink,[s*.111,.016,.208],[.081,.033,.022],s*.29);
      b.curl(brow,.03,.052,[s*.018,.038,.238],[s*.118,.064,.216],[s*.192,.114,.133]);
      b.curl(skin,.025,.034,[s*.02,.055,.242],[s*.102,.092,.223],[s*.206,.145,.114]);
      b.curl(skin,.04,.016,[s*.185,-.021,.156],[s*.141,-.052,.207],[s*.102,-.121,.235]);
      b.curl(brow,.011,.003,[s*.161,-.058,.195],[s*.125,-.073,.225],[s*.091,-.136,.257]);
      for (let i=0;i<3;i++) b.gem(ivory,[s*(.019+.034*i),-.157+s*.004*i,.276-i*.009],[.014,.022+.009*(i%2),.011]);
      for (let i=0;i<8;i++) b.oval(brow,[s*(.128+.011*i),.003-.018*sin(i*4),.178-i*.009],[.008,.007,.009]);
    }
    if (mage) {
      // Fold the crown of the moss-stained hood back over the nape.
      b.paint(loftMesh([
        {z:-.53,y:.147,rx:.014,ryTop:.014,ryBot:.014},
        {z:-.391,y:.263,rx:.105,ryTop:.127,ryBot:.127},
        {z:-.26,y:.188,rx:.229,ryTop:.201,ryBot:.329},
        {z:-.093,y:.113,rx:.303,ryTop:.243,ryBot:.312},
        {z:.064,y:.154,rx:.276,ryTop:.154,ryBot:.135},
        {z:.198,y:.201,rx:.173,ryTop:.065,ryBot:.045}
      ],20),cloth,1);
      for (const s of sides) {
        b.curl(cloth,.069,.086,[0,.229,.187],[s*.203,.136,.141],[s*.247,-.024,.038],[s*.203,-.259,-.038]);
        b.curl(brass,.012,.006,[0,.188,.233],[s*.181,.119,.201],[s*.212,-.042,.108],[s*.19,-.248,.045]);
        for (let i=0;i<4;i++) b.curl(0xbdbba0,.015,.001,[s*.058,.072+i*.011,.246],[s*.163,.102+i*.008,.207],[s*.246,.102+i*.016,.168]);
      }
      b.gem(brass,[0,.205,.254],[.051,.075,.022]);
      b.gem(0x179481,[0,.205,.27],[.032,.048,.014]);
    } else {
      for(let i=0;i<9;i++){
        const x=.052*sin(i*5), z=.147-i*.052;
        b.curl(i%2 ? 0x782f1a : 0x452321,.058,.001,[x,.189,z],[x*.86,.297,z-.051],[x*1.3,.357+.086*sin(.45*i),z-.209]);
      }
      b.curl(0x824b30,.01,.003,[-.128,.174,.145],[-.094,.101,.231],[-.082,.039,.247]);
      b.band(brass,[-.049,-.113,.351],.034,.008);
    }
  });
  const jaw = joint(head,[0,-.12,.074]);
  part(jaw,'jaw',b => {
    b.oval(brow,[0,-.074,.094],[.151,.072,.111]);
    b.oval(skin,[0,-.088,.132],[.128,.06,.089]);
    for(const s of sides) b.curl(ivory,.025,.001,[s*.111,-.092,.148],[s*.126,-.058,.189],[s*.141,.019,.206]);
    if(mage) for(let i=-4;i<=4;i++) b.curl(i%2?0x918c76:0xd6c7a6,.026,.001,[.024*i,-.111,.135],[.021*i,-.183,.15],[.017*i,-.356+.043*Math.abs(i),.113]);
  });
  part(head,'eyes', b => {
    for (const s of sides) b.oval(0xffffff,[s*.108,.016,.224],[.058,.017,.013],s*.315);
  },true);
  const leg = .3945;
  const limbs = sides.map(s => {
    const ear = joint(head,[s*.211,.018,-.017]);
    part(ear,'ear'+s,b => {
      // A broad, cupped ear with a folded rim and a bite taken from one edge.
      const rim: V[] = [[0,.076,0],[.114,.104,0],[.338,.185,-.048],[.512,.251,-.153],
        [.374,.104,-.091],[.288,.036,-.038],[.218,s<0?.045:-.007,-.019],
        [.213,-.029,-.009],[.119,-.088,.018],[.041,-.09,.017],[0,-.063,0]];
      const g = new THREE.PlaneGeometry(1,1,rim.length,2);
      const p=g.attributes.position;
      for(let i=0;i<=rim.length;i++){
        const [x,y,z] = rim[i%rim.length];
        p.setXYZ(i,s*.163,.031,-.059);
        p.setXYZ(i+rim.length+1,s*x,y,z);
        p.setXYZ(i+2*(rim.length+1),s*.152,.042,-.102);
      }
      g.computeVertexNormals();
      b.paint(g,mage ? 0x806945 : 0x9a633b);
      b.curl(skin,.049,.002,...rim.slice(0,4).map(([x,y,z]): V=>[s*x,y,z]));
      b.curl(skin,.034,.001,...rim.slice(3).reverse().map(([x,y,z]): V=>[s*x,y,z]));
      b.curl(brow,.016,.001,[s*.043,-.036,.013],[s*.13,.018,-.015],[s*.327,.115,-.059]);
      if (mage || s<0) {
        b.band(brass,[s*.143,-.098,.022],.048,.01);
        b.band(brass,[s*.201,-.054,.022],.034,.008);
        if (mage) b.gem(0x3aaca1,[s*.143,-.184,.022],[.019,.061,.022]);
      }
    });
    const arm = joint(torso,[s*.217,.411,0]), fore = joint(arm,[0,-.34,0]);
    part(arm,'sleeve',b => {
      b.paint(limbGeo(.32,.102,.11,.081).translate(0,-.136,0),skin);
      if (mage) b.drape(cloth,[[.046,.107,.101],[-.117,.153,.148],[-.216,.161,.156]],.081);
      else b.band(hide,[0,-.207,0],.092,.017,true);
    }).scale.set(.81,1.16,.79);
    const grip = mage && s===-1;
    part(fore,'claw'+s,b => {
      b.paint(limbGeo(.3,.09,.086,.065).translate(0,-.134,0),skin);
      b.drape(leather,[[-.071,.097,.098],[-.235,.068,.074]],.014);
      for (let i=0;i<3;i++) b.band(i===1 ? hide : 0x977451,[0,-.092-i*.055,0],.087-i*.007,.012,true);
      b.oval(skin,[0,-.295,0],[.087,.096,.091]);
      for (let i=-1;i<=1;i++) {
        const x = i*.048;
        if (grip) b.curl(skin,.033,.022,[x,-.308,-.026],[x,-.384,.028],[x,-.362,.106],[x,-.304,.12]);
        else {
          b.curl(brow,.034,.015,[x,-.315,.019],[x*1.52,-.421,.023],[x*1.63,-.485,.065]);
          b.curl(ivory,.019,.001,[x*1.63,-.468,.053],[x*1.71,-.53,.119],[x*1.7,-.564,mage ? .176 : .274]);
        }
      }
      b.curl(skin,.042,.016,[-s*.052,-.268,.03],[-s*.092,-.33,.072],[-s*.065,-.367,.111]);
    }).scale.set(.76,1.08,.78);
    const thigh = joint(hips,[s*(mage ? .104 : .157),0,0]);
    const shin = joint(thigh,[0,-leg,0]), foot = joint(shin,[0,-leg,0]);
    part(thigh,'trousers',b => b.paint(limbGeo(.42,.099,.09,.074).translate(0,-.19,0),leather,1));
    part(shin,'gaiter', b => {
      b.paint(limbGeo(.396,.064,.053,.043).translate(0,-.194,0),skin);
      b.drape(hide,[[-.044,.072,.08],[-.35,.049,.05]],.02);
      for (let i=0;i<4;i++) b.band(i===0 ? leather : 0xad8853,[0,-.105-i*.058,0],.063-i*.004,.009,true);
    });
    part(foot,'foot',b => {
      b.oval(brow,[0,-.008,.036],[.08,.072,.124]);
      for (let i=-1;i<=1;i++) b.curl(ivory,.031,.004,[i*.044,-.024,.093],[i*.046,-.027,.162],[i*.053,-.066,.217-.023*Math.abs(i)]);
    });
    return { s, ear, arm, fore, thigh, shin, foot };
  });
  const staff = joint(limbs[0].fore,[0,-.356,.051]);
  if (mage) {
    part(staff,'root',b => {
      b.curl(leather,.027,.043,[0,-.658,0],[-.03,-.393,0],[0,0,0],[.008,.317,0],[-.036,.515,.013]);
      b.curl(hide,.008,.017,[.013,-.583,.016],[-.009,-.397,.026],[.021,-.125,.024],[.044,.298,.011],[-.044,.514,.043]);
      for(const s of sides) {
        b.curl(0x653918,.043,.001,[-.036,.485,.013],[-.035+s*.105,.568,.016],[-.018+s*.124,.705,.015],[s*.059,.862,-.042]);
        b.curl(0x957345,.016,.001,[-.027,.46,.045],[s*.068,.574,.047],[s*.112,.681,.035]);
      }
      for(let i=0;i<5;i++) b.band(i%2?brass:hide,[-.023,.406+.018*i,.008],.046,.008,true);
      for (let i=0;i<3;i++){
        const x=-.128-i*.035;
        b.curl(leather,.006,.004,[-.123,.609,0],[x,.531,0],[x,.405-i*.069,0]);
        b.gem(ivory,[x,.411-i*.069,0],[.015,.063,.016]);
      }
    });
    part(staff,'shard',b=>b.crystal([-.022,.665,.01],[.071,.122,.067]),true);
  }
  const spirit = joint(limbs[1].fore);
  if (mage) {
    part(spirit,'wisp',b => {
      b.crystal([0,0,0],[.058,.102,.058]);
      for (const s of sides) {
        b.curl(ivory,.013,.001,[s*.019,-.068,.013],[s*.08,.016,.017],[s*.064,.09,-.006],[s*.003,.171,-.066]);
        b.gem(ivory,[s*.106,.082,.013],[.009,.027,.009]);
      }
    },true);
    part(spirit,'seal',b => {
      b.band(brass,[0,0,0],.135,.004);
      b.band(brass,[0,0,0],.121,.003,true);
      for (const s of sides) b.gem(brass,[s*.135,0,0],[.016,.031,.013]);
    });
  }

  let leaping = false, air = 0;
  return finish((dt, pose, t, step, wind, strike) => {
    if (pose.state === 'windup') leaping = pose.style === 'charge';
    const leap = leaping && pose.state === 'strike' ? sin(PI*(pose.progress ?? 0)) : 0;
    air = damp(air, leap, leap ? 35 : 22, dt);
    const slash = !leaping && !mage ? strike - wind : 0;
    const move = pose.moving*(1-wind)*(1-strike);
    const sway = sin(step)*move, breath = sin(3.5*t);
    const recoil = pose.hit?.weight ?? 0, twist = slash*.87 + .14*sway + (mage ? -.13 : .14);
    const height = (mage ? .744 : .603) + .012*breath - wind*(mage ? -.04 : .135)
      - .038*move*cos(2*step) - .06*(pose.hit?.balance ?? 0) - (pose.dazed ? .14 : 0);
    hips.position.set(.026*sway, height + .48*air, 0);
    const pitch = (mage ? .11 : .4) + .15*move + .25*strike - .14*wind + .37*recoil*(pose.hit?.z ?? 0);
    torso.rotation.set(pitch,twist,-.065*sway - .33*recoil*(pose.hit?.x ?? 0),'YXZ');
    head.rotation.set(-pitch*.82 + .026*breath + (pose.dazed ? .4 : 0), clamp(pose.look ?? 0,-.5,.5) - twist*.78 + (pose.fighting ? 0 : .14*sin(1.8*t)),.055*sin(3*t));
    skirt.rotation.set(-.09*move-.035*wind, .12*sway+.049*breath, .047*sway);
    skirt.scale.z = 1 + .13*move;
    pack.rotation.set(.05*breath + .16*move, -.17*sway, .039*sin(3*t));
    jaw.rotation.x = .035 + .03*breath + .24*wind + .35*strike + .13*recoil;

    for (const {s,ear,arm,fore,thigh,shin,foot} of limbs) {
      ear.rotation.z = s*(.065*sin(4*t+s)+.23*wind-.33*strike-.26*recoil);
      const casting = mage && s === 1;
      const raise = casting ? .42 + wind*.84 + strike*.73 : 1.06*strike-.68*wind;
      arm.rotation.set(-.29 - raise + (casting ? .06 : .55)*s*sway + (mage ? 0 : s*.12), s*(casting ? .28+.39*wind : -.08), s*((mage ? .49 : .39)+.04*breath+(mage ? -.16 : .26)*wind+.14*strike),'ZXY');
      fore.rotation.set(-.56 - (casting ? .03 : .24)*s*sway - (casting ? .31 : .38*wind) - .44*strike,0,-s*(.17 + .23*strike));
      if (mage && s===-1) {
        arm.rotation.set(-.06-.32*wind+.064*sway,-.11,-.39,'ZXY');
        fore.rotation.set(-1.08-.26*wind+.12*strike,0,.04);
        staff.quaternion.copy(torso.quaternion).multiply(arm.quaternion).multiply(fore.quaternion).invert();
        staff.rotateZ(.115+.06*sway);
        staff.rotateX(-.09+.32*strike-.084*move);
      }
      if (casting) {
        spirit.quaternion.copy(torso.quaternion).multiply(arm.quaternion).multiply(fore.quaternion).invert();
        spirit.position.set(.094,-.37,.067);
        spirit.translateY(.178 + .022*sin(3*t) + wind*.033);
        spirit.rotateY(.79*sin(t*2.2) + wind*4);
        spirit.scale.setScalar(1+wind*.48-strike*.65);
      }
      // Solve both leg angles from the ankle target. The stance foot stays
      // on the ground as the pelvis drops, and tucks back during a leap.
      const z = s*(mage ? .046 : .145) + .236*s*sway - .23*air;
      const y = height - .078 - .15*move*Math.max(0,s*cos(step)) - .166*air;
      const bend = Math.acos(clamp(Math.hypot(y,z)/(2*leg),0,1));
      thigh.rotation.x = -Math.atan2(z,y) - bend;
      shin.rotation.x = 2*bend;
      foot.rotation.set(-thigh.rotation.x-shin.rotation.x+.58*air,s*.19,0);
    }
  });
}

function createKabuto(): EnemyModel {
  const { root, part, finish } = rig('kabuto');
  const shell = 0x202b39, edge = 0x566861, dark = 0x160f1a, ember = 0xab2515;
  const body = joint(root), head = joint(body,[0,.015,.385]);
  part(body,'thorax', b => {
    b.oval(dark,[0,0,-.094],[.46,.257,.78],0,2);
    for (let i=0;i<5;i++) {
      const r = 1 - .03*i*i;
      b.plate(dark,[[-.143,.33*r,.206*r],[-.089,.391*r,.264*r],[.024,.381*r,.222*r]],[0,.156,-.151-.153*i]);
    }
    b.plate(shell,[[-.242,.25,.2],[-.135,.473,.343],[-.04,.551,.412],[.197,.479,.357],[.433,.304,.207]],[0,.089,.162]);
    for (const s of sides) {
      b.curl(brass,.016,.002,[0,.53,.118],[s*.251,.377,.139],[s*.425,.249,.131],[s*.541,.124,.121]);
      b.curl(shell,.106,.001,[s*.341,.242,.146],[s*.543,.353,-.021],[s*.724,.599,-.432]);
      for (let j=0;j<4;j++) {
        const x = .18+j*.081;
        b.curl(j===0 ? edge : shell,.072,.001,[s*x,.36-j*.048,.263],[s*(x+.097),.433-j*.042,.067],[s*(x+.173),.526-j*.06,-.209]);
        b.curl(brass,.009,.001,[s*x,.418-j*.049,.26],[s*(x+.12),.451-j*.043,.028],[s*(x+.173),.526-j*.06,-.209]);
      }
      for (let i=0;i<4;i++) b.curl(edge,.081,.001,[s*.326,-.049,.079-.158*i],[s*.494,-.067,-.058-.158*i],[s*.587,-.02,-.231-.17*i]);
    }
  });
  part(body,'heart',b => b.oval(ember,[0,.139,-.346],[.363,.23,.475]),true);
  part(head,'helm', b => {
    b.plate(dark,[[-.19,.223,.181],[.054,.398,.263],[.334,.36,.158],[.493,.129,.103]],[0,.051,.025]);
    b.curl(shell,.125,.008,[0,.049,.449],[0,.167,.826],[0,.501,1.035],[0,.935,.939]);
    b.curl(brass,.018,.001,[0,.021,.545],[0,.167,.907],[0,.515,1.075],[0,.95,.941]);
    b.curl(shell,.131,.001,[0,.252,.114],[0,.476,.323],[0,.543,.711],[0,.406,.876]);
    b.curl(edge,.029,.001,[0,.328,.086],[0,.552,.311],[0,.577,.684],[0,.406,.876]);
    for (const s of sides) {
      b.curl(edge,.046,.001,[0,.583,1.011],[s*.136,.705,1.042],[s*.253,.929,.996]);
      // Sickle mandibles, with smaller hooked teeth along the inner edge.
      b.curl(shell,.113,.001,[s*.21,-.019,.279],[s*.397,-.058,.547],[s*.447,.096,.898],[s*.194,.283,1.186]);
      b.curl(brass,.018,.001,[s*.274,-.079,.293],[s*.47,-.086,.546],[s*.491,.095,.892],[s*.198,.28,1.185]);
      for(let j=0;j<4;j++) {
        const z = .581+j*.102;
        b.curl(edge,.039,.001,[s*.412,.046*j-.061,z],[s*.302,.044*j-.015,z+.016],[s*.24,.041*j+.014,z+.09]);
      }
      b.plate(shell,[[-.28,.052,.033],[-.064,.191,.141],[.118,.15,.111],[.209,.058,.047]],[s*.209,.151,.286],s*.36);
      b.curl(edge,.059,.002,[s*.324,.144,.309],[s*.508,.22,.21],[s*.631,.362,-.063]);
      b.curl(brass,.012,.001,[s*.051,.103,.531],[s*.254,.149,.456],[s*.386,.211,.324]);
      b.curl(dark,.017,.001,[s*.313,.021,.33],[s*.473,.22,.422],[s*.676,.351,.59],[s*.787,.304,.821]);
    }
  });
  part(head,'eyes',b => {
    for (const s of sides) {
      b.oval(ivory,[s*.213,.071,.466],[.119,.021,.03],s*.41);
      for(let j=0;j<3;j++) b.oval(ivory,[s*(.297+j*.028),.099+j*.012,.415-j*.039],[.019,.014,.022],s*.4);
    }
  },true);
  const wings = sides.map(s => {
    const pivot = joint(body,[s*.035,.23,.055]);
    part(pivot,'elytron'+s,b => {
      b.plate(shell,[[-1.17,.014,.022],[-.839,.203,.143],[-.476,.261,.284],[-.22,.265,.301],[-.046,.189,.152],[.061,.106,.112]],[s*.213,0,0],-s*.38);
      for (let j=0;j<5;j++) {
        const x=.049+j*.079, h=.31-.027*j;
        b.curl(j===0 ? brass : edge,.011,.001,[s*x,.115,-.044],[s*x,h,-.298],[s*(x*.92+.016),h-.148,-.769],[s*.217,.008,-1.144]);
      }
      for(let i=0;i<4;i++) {
        const x=.422-i*.018, z=-.15-.164*i;
        b.curl(shell,.072,.001,[s*x,.025,z],[s*(x+.064),.086,z-.122],[s*(x+.091),.113,z-.362]);
        b.curl(ember,.015,.002,[s*x,.067,z],[s*(x+.028),.135,z-.091],[s*(x+.091),.113,z-.362]);
      }
    });
    return {pivot,s};
  });
  const legs = sides.flatMap(s => [-1,0,1].map(row => {
    const pivot = joint(root,[s*.328,0,row*.359-.053]);
    const knee = joint(pivot,[s*.47,.256,0]);
    part(pivot,'coxa'+s,b => {
      b.curl(dark,.105,.052,[0,0,0],[s*.241,.071,0],[s*.47,.256,0]);
      b.curl(edge,.034,.001,[s*.076,.101,0],[s*.296,.171,0],[s*.446,.301,0]);
      b.gem(shell,[s*.458,.257,0],[.092,.124,.084]);
    });
    part(knee,'tibia'+s,b => {
      b.curl(shell,.083,.011,[0,0,0],[s*.159,-.202,0],[s*.193,-.518,0],[s*.255,-.654,.031]);
      b.curl(brass,.017,.001,[s*.052,.015,0],[s*.202,-.186,0],[s*.215,-.481,0],[s*.255,-.654,.031]);
      b.curl(edge,.052,.001,[0,.019,0],[s*.052,.092,-.068],[s*.12,.172,-.244]);
      for(let j=0;j<4;j++) b.curl(shell,.031,.001,[s*(.109+j*.02),-.127-j*.076,0],[s*(.181+j*.023),-.106-j*.083,-.041],[s*(.24+j*.016),-.048-j*.084,-.089]);
    });
    return {pivot,knee,s,row};
  }));
  return finish((_dt,pose,t,step,wind,strike) => {
    const move = pose.moving*(1-wind);
    const sway = move*sin(step), recoil = pose.hit?.weight ?? 0;
    body.position.y = .467 + .014*sin(3*t) - .104*wind + .026*move*cos(2*step) - .066*recoil;
    body.rotation.set(.112*wind-.08*strike+.24*recoil*(pose.hit?.z ?? 0),.035*sway,.046*sway-.31*recoil*(pose.hit?.x ?? 0));
    head.rotation.set(.203*wind - strike*(pose.style === 'charge' ? .12 : .52),clamp(pose.look ?? 0,-.38,.38),0);
    for (const {s,pivot} of wings) {
      pivot.rotation.set(.06 + .026*sin(t*3) + wind*.49 + strike*.165,-s*(wind*.42 + strike*.21),s*wind*.33);
    }
    // Alternate the two support tripods (front/rear left and middle right).
    for (const {pivot,knee,s,row} of legs) {
      const beat = s*(row ? 1 : -1);
      const lift = Math.max(0,beat*cos(step))*move;
      pivot.position.y = .393 - wind*.085 + .02*sway*s;
      pivot.rotation.y = -s*(row*.59 + beat*.36*sway);
      pivot.rotation.z = s*(.23*lift + .11*wind);
      knee.rotation.z = s*(.16*wind - .08*lift);
    }
  });
}
