import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { realHead, SCAN } from './real-head';
import { buildHairLockGeo, hairStrandMaps } from './hero-models';
import { softGlowTex } from './vfx-art';

const V = T.Vector3;
const smooth = T.MathUtils.smoothstep;
type Point = [number, number, number];

// Reshape the scan in its own space. Keep the lid patches registered with the eye sockets.
function sculpt(geo: T.BufferGeometry, elf: boolean) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.abs(x);
    const front = smooth(z, .3, 1.6);
    const jaw = (1 - smooth(y, -.2, 1.1)) * smooth(y, -1.5, -.5);
    const cheek = Math.exp(-8 * (y - 1.22) ** 2 - 5 * (a - 1) ** 2);
    const brow = Math.exp(-28 * (y - 2.08 - .12 * a) ** 2 - 3 * (a - .57) ** 2);
    const nose = Math.exp(-8 * (y - 1.02) ** 2 - 8 * a * a);
    const ear = smooth(a, 1.53, 1.84) * smooth(y, .89, 1.76);
    const width = 1 + jaw * (elf ? -.115 : .085) + cheek * (elf ? .065 : .023);
    p.setXYZ(i, x * width + (elf ? Math.sign(x) * ear * .96 : 0),
      y - jaw * (elf ? .09 : .04) + (elf ? .6 * ear : 0),
      z + front * (.095 * cheek + .087 * brow - (elf ? .13 : .04) * nose + .05 * jaw) - (elf ? .38 * ear : 0));
  }
}

// A soft wrapped key preserves the scan's pore normals. Under the hood only a narrow
// shaft of reflected light reaches the cheekbones and the underside of the jaw.
function complexion(mat: T.MeshStandardMaterial, elf: boolean) {
  mat.roughness = .78;
  mat.normalScale.setScalar(.68);
  mat.userData.titanSurface = true;
  mat.userData.noGlyphs = true;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vFace;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=position;');
    sh.fragmentShader = 'varying vec3 vFace;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `
      vec3 q = vFace;
      float ax = abs(q.x);
      float key = smoothstep(-.48, .98, dot(normal,normalize(vec3(-.74,.51,.6))));
      float front = smoothstep(.55,1.55,q.z);
      float socket = exp(-pow(abs((ax-.64)*2.16),2.)-pow(abs((q.y-1.7)*3.75),2.))*front;
      float cheek = exp(-pow(abs((ax-.96)*2.1),2.)-pow(abs((q.y-1.15)*3.8),2.))*front;
      float hollow = exp(-pow(abs((ax-1.08)*2.2),2.)-pow(abs((q.y-.59)*3.),2.))*front;
      vec3 albedo = diffuseColor.rgb * (1.-.66*socket-.31*hollow) * (1.+cheek*vec3(.16,.042,.014));
      vec3 warm = albedo * mix(vec3(.26,.19,.21),vec3(1.07,.94,.84),key);
      vec3 skin = warm + min(gl_FragColor.rgb*.17,albedo*.48);
      // Follow the brow ridge in scan space, tapering into the temples even in profile.
      float arch = smoothstep(.21,1.,ax);
      float height = q.y - (1.976 + .185*arch - .108*smoothstep(.96,1.36,ax));
      float width = .091 - .069*smoothstep(.66,1.33,ax);
      float hairs = .009*sin(ax*153.-height*98.);
      float brow = (1.-smoothstep(width*.52,width+.032,abs(height)+hairs))
        * smoothstep(.17,.34,ax)*(1.-smoothstep(1.16,1.38,ax))*front;
      skin = mix(skin,vec3(.032,.013,.006)*(.54+key+hairs*25.),brow);
      ${elf ? `
        // Old gold leaf inlaid along a pair of tapering forest-green marks.
        float u = ax-.79, v = q.y-1.36;
        float band = smoothstep(.0,.15,u)*(1.-smoothstep(.49,.64,u))*front;
        float d = abs(v+.13-.45*u);
        float ink = (1.-smoothstep(.018,.06,d))*band;
        float gold = (1.-smoothstep(.009,.023,abs(v+.232-.45*u)))*band;
        skin = mix(skin,vec3(.009,.043,.032),ink*.92) + gold*vec3(.57,.32,.052);
      ` : `
        float shade = (1.-smoothstep(.8,2.22,q.y)) * (1.-smoothstep(.18,1.38,ax));
        skin *= vec3(.021,.033,.063) + .105 * shade;
        skin += vec3(.003,.107,.18)*socket;
      `}
      gl_FragColor.rgb = skin;
      #include <tonemapping_fragment>
    `);
  };
  mat.customProgramCacheKey = () => elf ? 'lumen-skin' : 'jin-skin';
}

function locks(group: T.Group, elf: boolean) {
  const parts: T.BufferGeometry[] = [];
  function lock(path: Point[], width: number, depth: number) {
    parts.push(buildHairLockGeo(path.map(p => new V(...p)), width, .003, depth, 14));
  }
  // Swept layers over the crown, split at the temple and drawn back behind the ears.
  for (let i=-15; i<=15; i++) {
    const u=i/15, a=Math.abs(u), lift=.11*Math.sin(i*5.1);
    lock([[1.53*u,2.86-.54*a,2.01-.89*a*a],[1.67*u+.13,3.63-.91*a*a+lift,1.51-.74*a*a],
      [1.86*u+.22,4.15-1.22*a*a+lift,.16],[1.75*u,3.45-1.07*a*a,-1.58],
      [1.31*u,1.15-.8*a,-2.29]],.33,.18);
  }
  for (const s of [-1,1]) for (let i=0;i<10;i++) {
    const t=i/9;
    lock([[s*1.36,2.31+.77*t,1.14],[s*(1.67+.12*t),2.02+1.09*t,.45],
      [s*1.69,1.75+1.14*t,-.73],[s*1.43,.63+t,-1.59],[s*(1.12+.35*t),-.82-.36*Math.sin(i*2),-1.88]],.28,.13);
  }
  for (let i=0;i<7;i++) {
    const t=i/6;
    lock([[-.65+.12*i,3.31,1.4],[-1.15+.12*i,2.95+.21*t,1.98],
      [-1.53+.51*t,2.22+.22*t,1.59+.46*t],[-1.39+.44*t,1.36+t*.68,1.55+.6*t]],.105,.068);
  }
  if (elf) {
    // A few separated locks break the hairline and curve around the temples.
    for (let i=0; i<24; i++) {
      const u=i/23, tip=Math.sin(i*2.19);
      lock([[.74-u*.94,3.49,1.28],[.79-u*1.03,3.24+.16*u,1.99],
        [.13-1.18*u,2.88+.09*tip,2.12],[ -1.05-.43*u,2.11+.42*tip,1.99-.23*u]],.151+.034*tip,.067);
    }
    for (const s of [-1,1]) for (let i=0; i<9; i++) {
      const t=i/9;
      lock([[s*.91,3.42,1.43],[s*1.47,2.7,1.24+t*.29],
        [s*(1.54+t*.23),1.56,1.02],[s*(1.52+.24*Math.sin(i)),.25-t, .68+.41*t]],.095,.043);
    }
  }
  const mat = new T.MeshStandardMaterial({ color: elf ? 0x815735 : 0x11121c,
    normalMap: hairStrandMaps().normal, normalScale: new T.Vector2(.22,.12), roughness:.69, side:T.DoubleSide });
  mat.userData.titanSurface = true;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec2 vLock;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLock=uv;');
    sh.fragmentShader = 'varying vec2 vLock;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `
      float phase = vLock.x*117.+sin(vLock.x*23.)*3.+.7*vLock.y;
      float fibre = sin(phase)*(1.-smoothstep(1.2,3.14,fwidth(phase)));
      float shine = .43+.12*fibre+.16*sin(vLock.y*8.)+.09*cos(vLock.x*9.42);
      gl_FragColor.rgb = diffuseColor.rgb*(.075+.42*shine) + min(gl_FragColor.rgb*.21,diffuseColor.rgb*.92+vec3(.015))*shine;
      #include <tonemapping_fragment>
    `);
  };
  mat.customProgramCacheKey = () => 'swept-fibres';
  group.add(new T.Mesh(mergeGeometries(parts),mat));
}

export function heroPortrait(elf: boolean) {
  const { group, mat } = realHead({ hair: elf ? 0xb37d48 : 0x111421, tint: elf ? 0xffdec1 : 0xd2c8d3,
    beard: elf ? undefined : 0x211d24, beardStrength: .18, eyeStyle: elf ? 'vagabond' : 'monarch' });
  const skin = group.children[0] as T.Mesh;
  skin.name = elf ? 'Lumen' : 'Jin';
  sculpt(skin.geometry, elf);
  complexion(mat, elf);
  const unit = .222 / (SCAN.crown - SCAN.chin);
  group.scale.set(unit*(elf ? .94 : 1),unit,unit*.95);
  group.position.set(0,.105-SCAN.crown*unit,-.009);
  const eyes = group.children.slice(1) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  const eyeMaterial = eyes[0].material;
  eyeMaterial.userData.noGlyphs=true;
  eyeMaterial.roughness = .58;
  eyeMaterial.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>', `
      vec2 iris = (vMapUv - vec2(.49,.515))*vec2(2.,1.);
      float pupil = smoothstep(.11,.15,length(iris));
      float ring = 1.-smoothstep(.29,.39,length(iris));
      float glint = 1.-smoothstep(.0,.063,length(iris-vec2(-.094,.105)));
      float lid = 1.-smoothstep(.49,.73,vMapUv.y);
      float rim = 1.-smoothstep(.245,.32,length(iris));
      vec3 jade = mix(vec3(.19,.157,.136),vec3(.015,.25,.174)*pupil*rim,ring)*(.18+.82*lid);
      vec3 cyan = vec3(.007,.44,.57) + vec3(.018,1.55,2.)*ring*pupil;
      gl_FragColor.rgb = (${elf ? 'jade' : 'cyan'}) * smoothstep(.012,.12,diffuseColor.g*2.+.15*ring) + vec3(glint);
      #include <tonemapping_fragment>
    `);
  };
  eyeMaterial.customProgramCacheKey = () => elf ? 'jade-eyes' : 'shadow-eyes';
  for (const [i,eye] of eyes.entries()) {
    const s = i ? 1 : -1;
    eye.name = 'iris';
    eye.position.set(s*.64,1.71,1.89);
    eye.scale.set(.67,.56,.16);
    eye.rotation.set(.025, s*.24, s*.105);
    if (!elf) {
      const glow = new T.Sprite(new T.SpriteMaterial({map:softGlowTex, color:0x00edff,
        blending:T.AdditiveBlending, opacity:.78, depthWrite:false, toneMapped:false}));
      glow.position.set(s*.64,1.71,2.074);
      glow.scale.set(1.42,.65,1);
      group.add(glow);
    }
    if (elf) {
      const ring = new T.Mesh(new T.TorusGeometry(.135,.032,6,20),new T.MeshStandardMaterial({color:0xe9af50,metalness:.7,roughness:.3}));
      ring.position.set(s*1.76,.875,.14);
      ring.rotation.y = s*.62;
      group.add(ring);
    }
  }
  locks(group,elf);
  return group;
}
