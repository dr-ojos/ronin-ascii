import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { headGeometry, SCAN } from './real-head';
import { headAsset } from './assets';
import { warriorHair } from './warrior-hair';
import { jinPortrait } from './jin-portrait';
import portraits from './warrior-portraits.jpg';
import type { ClassId } from './classes';

const V = T.Vector3;
const smooth = T.MathUtils.smoothstep;
type Identity = Exclude<ClassId, 'igris' | 'jinwoo'>;

// Landmarks in the original 1000 × 500 selection atlas. The two eyes, nose base,
// lip seam and chin are registered before sculpting so they move with the skin.
const landmarks: Record<Identity, [number, number, number, number, number, number]> = {
  lumen: [129, 103, 24, 136, 152, 180],
  ronin: [882, 104, 23, 137, 153, 181],
  sohei: [127, 340, 22, 374, 388, 413],
  xia: [379, 358, 22, 391, 405, 429],
  hwarang: [628, 356, 22, 387, 403, 428],
};
// One shared clock. The short downstroke and slower opening only affect exposed eyelids.
export const eyelid = { value: 0 };
const atlas = new T.TextureLoader().load(portraits);
atlas.colorSpace = T.SRGBColorSpace;
atlas.anisotropy = 4;

// Sculpt in the scan's local units. Widths and eye opening are relative to
// the scan. Heights, spacing, brow relief and the bridge are displacements.
// Keep the jaw corner and chin independent to control the lower silhouette.
// Lids store inverse half-width, corner rise and aperture in the original
// eye frame. Iris and tint are linear RGB, applied after lighting.
const profiles = {
  // High cheekbones, long straight bridge and a narrow, tapered jaw.
  lumen: {
    lids: [2.98, 0.04, 0.078],
    iris: [0.048, 0.111, 0.053],
    eyeSpacing: 0.048,
    eyeRise: 0.047,
    eyeTilt: -0.006,
    opening: 1.055,
    brow: 0.032,
    nose: 0.078,
    noseWidth: 0.85,
    noseRise: -0.045,
    ridge: 0.012,
    cheek: 0.05,
    hollow: 0.091,
    jaw: -0.094,
    chin: 0.135,
    chinWidth: 0.06,
    chinRise: -0.026,
    mouth: 0.117,
    lipHeight: 0.88,
    lipWidth: 1.12,
    lipRise: -0.018,
    tint: [1.12, 1.23, 1.18],
  },
  // Fine features and a small chin, with a softer transition below the eyes.
  xia: {
    lids: [2.84, 0.052, 0.069],
    iris: [0.084, 0.065, 0.053],
    eyeSpacing: -0.028,
    eyeRise: 0.033,
    eyeTilt: 0.011,
    opening: 1.045,
    brow: -0.012,
    nose: 0.158,
    noseWidth: 0.796,
    noseRise: -0.018,
    ridge: 0.046,
    cheek: -0.021,
    hollow: 0.022,
    jaw: -0.139,
    chin: 0.151,
    chinWidth: 0.011,
    chinRise: 0.047,
    mouth: 0.104,
    lipHeight: 0.9,
    lipWidth: 0.96,
    lipRise: 0.042,
    tint: [1.14, 1.28, 1.36],
  },
  // Shorter midface, straighter sides to the jaw, broad chin and level brows.
  hwarang: {
    lids: [2.77, 0.033, 0.085],
    iris: [0.115, 0.056, 0.024],
    eyeSpacing: 0.028,
    eyeRise: -0.032,
    eyeTilt: -0.024,
    opening: 0.955,
    brow: 0.014,
    nose: 0.19,
    noseWidth: 0.93,
    noseRise: 0.064,
    ridge: 0.112,
    cheek: 0.019,
    hollow: 0.042,
    jaw: -0.073,
    chin: 0.117,
    chinWidth: 0.136,
    chinRise: 0.069,
    mouth: 0.093,
    lipHeight: 0.91,
    lipWidth: 0.96,
    lipRise: 0.065,
    tint: [1.06, 1.12, 1.07],
  },
  // Pronounced bridge, deeper sockets and a wide mouth under the moustache.
  ronin: {
    lids: [3.04, 0.03, 0.077],
    iris: [0.08, 0.046, 0.019],
    eyeSpacing: -0.009,
    eyeRise: 0.018,
    eyeTilt: 0.013,
    opening: 0.91,
    brow: 0.086,
    nose: 0.045,
    noseWidth: 0.94,
    noseRise: -0.05,
    ridge: -0.035,
    cheek: 0.016,
    hollow: 0.095,
    jaw: -0.047,
    chin: 0.065,
    chinWidth: 0.094,
    chinRise: -0.052,
    mouth: 0.099,
    lipHeight: 0.89,
    lipWidth: 1.115,
    lipRise: -0.058,
    tint: [0.94, 1, 0.92],
  },
  // Heavy brow and a strong, squared mandible under sharply cut cheeks.
  sohei: {
    lids: [3.01, 0.06, 0.065],
    iris: [0.067, 0.033, 0.017],
    eyeSpacing: -0.039,
    eyeRise: -0.025,
    eyeTilt: 0.006,
    opening: 0.937,
    brow: 0.066,
    nose: 0.11,
    noseWidth: 1.036,
    noseRise: -0.066,
    ridge: 0.108,
    cheek: 0.052,
    hollow: 0.101,
    jaw: -0.006,
    chin: 0.081,
    chinWidth: 0.174,
    chinRise: 0.018,
    mouth: 0.122,
    lipHeight: 0.815,
    lipWidth: 1.035,
    lipRise: 0.009,
    tint: [0.91, 0.94, 0.87],
  },
};
let indexedScan: T.BufferGeometry | undefined;
function sculpt(id: Identity) {
  const [cx, eyes, span, nose, lips, chin] = landmarks[id];
  const elf = id === 'lumen',
    monk = id === 'sohei';
  const profile = profiles[id];
  const geo = (indexedScan ??= mergeVertices(headGeometry())).clone();
  const p = geo.attributes.position;
  const portrait = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.abs(x);
    const front = smooth(z, 0.45, 1.58);
    const jaw = (1 - smooth(y, -0.28, 1.41)) * smooth(y, -1.45, -0.51);
    const cheek = Math.exp(-7 * (y - 1.21) ** 2 - 5 * (a - 1) ** 2);
    const brow = Math.exp(-28 * (y - 1.94 - 0.19 * a) ** 2 - 3 * (a - 0.57) ** 2);
    // The scan's auricles are centred on x = -.084, not on the bridge
    // of the nose. Recentre only that region before tapering the upper helix.
    const auricle = elf
      ? smooth(a, 1.28, 1.61) * (1 - smooth(Math.abs(z), 0.31, 0.69)) * smooth(y, 0.45, 0.79) * (1 - smooth(y, 1.85, 2.08))
      : 0;
    // Align the midline of the scan with the nose in the frontal atlas.
    const midline = 0.061 * front * (1 - smooth(a, 0.36, 1.28)) * smooth(y, -0.68, 0.86);
    const centered = x + 0.084 * auricle + midline;
    const ear = auricle * smooth(Math.abs(centered), 1.55, 1.8) * smooth(y, 1.06, 1.71);
    const side = Math.sign(x);
    const lower = smooth(z, 0.62, 2.01);
    const chinPad = 1 - smooth(y, -0.25, 0.47);
    const mouth = smooth(y, -0.21, 0.21) * (1 - smooth(y, 0.66, 1.08));
    const socket = Math.exp(-14 * (y - 1.67) ** 2 - 6 * (a - 0.65) ** 2);
    const nasal = Math.exp(-4.6 * (y - 1.18) ** 2 - 4.2 * a * a);
    const tip = Math.exp(-13 * (y - 1.12) ** 2 - 10 * centered * centered) * smooth(z, 1.94, 2.51);
    const ala = Math.exp(-17 * (y - 1.02) ** 2 - 24 * (Math.abs(centered) - 0.36) ** 2);
    const ridge = Math.exp(-10 * (y - 1.56) ** 2 - 13 * centered * centered);
    const forehead = Math.exp(-3.2 * (y - 2.47) ** 2 - 1.4 * a * a);
    // Lift the floor of the mouth back towards the angle of the mandible.
    // Below it the neck turns down and recedes behind the chin.
    const throat = smooth(-y, 0.39, 1.08);
    const lift = smooth(-y, -0.28, 0.96) * smooth(y, -1.55, -0.94) * smooth(z, -0.26, 0.82) * (1 - smooth(z, 1.14, 2.08));
    const underJaw = 1 - smooth(y + 0.42 * z, -0.23, 0.32);
    const hollow = Math.exp(-5 * (y - 0.64) ** 2 - 4 * (a - 1.12) ** 2 - 2 * (z - 1.15) ** 2);
    // Bind each feature to a smooth region of the original scan. Fade to
    // zero at the ears, hairline and throat to preserve the equipment fit.
    const eyeBand =
      front * smooth(a, 0.09, 0.39) * (1 - smooth(a, 1.01, 1.46)) * smooth(y, 1.21, 1.56) * (1 - smooth(y, 1.96, 2.41));
    const eye = Math.abs(centered) - 0.65;
    const eyeHeight = profile.eyeRise + (profile.eyeTilt * eye) / 0.34 + (profile.opening - 1) * (y - 1.69);
    const lip = lower * Math.exp(-12 * (y - 0.41) ** 2 - 1.9 * a * a);
    const noseRegion = front * Math.exp(-7 * (y - 1.09) ** 2 - 3.7 * centered * centered);
    const chinRegion = chinPad * smooth(z, 1.28, 2.07);
    const width =
      1 +
      jaw * profile.jaw +
      profile.cheek * cheek +
      (profile.noseWidth - 1) * noseRegion +
      (profile.lipWidth - 1) * lip -
      profile.hollow * hollow -
      (0.185 - 0.068 * throat) * underJaw +
      profile.chinWidth * chinRegion;
    const throatDepth = 0.435 * throat * smooth(z, -0.77, 1.13);
    // Keep the eyes forward of the temples, relieve the brow and draw the
    // jaw back towards the neck. Avoid displacing the ear or the cranium.
    const depth =
      (0.065 + profile.cheek) * cheek +
      profile.brow * brow +
      (0.088 - 0.69 * profile.brow) * socket +
      0.014 * forehead -
      tip * (elf ? 0.049 : 0.068) -
      nasal * profile.nose -
      0.027 * ala -
      ridge * profile.ridge;
    const jawline = lower * (profile.chin * chinPad + profile.mouth * mouth);
    p.setXYZ(
      i,
      centered * width + side * (ear * 0.355 + eyeBand * profile.eyeSpacing),
      y +
        0.57 * lift +
        0.046 * chinPad * lower +
        eyeBand * eyeHeight +
        (profile.lipRise + (profile.lipHeight - 1) * (y - 0.41)) * lip +
        profile.chinRise * chinRegion +
        0.025 * tip +
        profile.noseRise * noseRegion +
        jaw * lower * 0.063 +
        0.415 * ear -
        0.19 * auricle * (y - 1.51) -
        side * 0.016 * ear,
      z + front * depth - jawline - throatDepth - (0.155 + side * 0.019) * ear,
    );
    // Ease the projection round the temples, fading to the scan at the ears and under the jaw.
    const u = cx + (x + midline) * (span / 0.65) * (1 - 0.19 * smooth(a, 0.77, 1.65));
    // Xiákè's centre part sits higher on the mesh. Keep the photographed
    // fringe at the temples instead of projecting it across his forehead.
    const upper = id === 'xia' ? y - 0.21 * smooth(y, 2.21, 2.96) : y;
    const v =
      y > 1.69
        ? eyes - (upper - 1.69) * 36
        : y > 0.91
          ? T.MathUtils.lerp(eyes, nose, (1.69 - y) / 0.78)
          : y > 0.41
            ? T.MathUtils.lerp(nose, lips, (0.91 - y) / 0.5)
            : T.MathUtils.lerp(lips, chin, (0.41 - y) / 0.98);
    const edge = smooth(z, 1.08, 1.84) * (1 - smooth(a, 0.91, 1.42)) * smooth(y, -0.69, -0.21);
    const maxY = monk ? 3.76 : id === 'ronin' ? 2.02 : id === 'hwarang' ? 2.22 : id === 'xia' ? 3.03 : 2.91;
    portrait.setXYZ(i, u / 1000, 1 - v / 500, edge * (1 - smooth(y, maxY - 0.31, maxY)));
  }
  geo.setAttribute('portrait', portrait);
  geo.computeVertexNormals();
  return geo;
}

function complexion(id: Identity) {
  const monk = id === 'sohei';
  const traits = profiles[id];
  const [cx, eyes, span] = landmarks[id];
  const mat = new T.MeshStandardMaterial({
    map: headAsset!.map,
    normalMap: headAsset!.normal,
    normalScale: new T.Vector2(0.42, 0.42),
    roughness: 0.75,
  });
  mat.userData.asciiSkin = mat.userData.titanSurface = mat.userData.noGlyphs = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPortrait = { value: atlas };
    sh.uniforms.uBeard = { value: id === 'ronin' ? 1 : 0 };
    sh.uniforms.uEyelid = eyelid;
    sh.uniforms.uSkinTint = { value: new T.Vector3().fromArray(traits.tint) };
    sh.uniforms.uLids = { value: new T.Vector3().fromArray(traits.lids) };
    sh.uniforms.uIris = { value: new T.Vector3().fromArray(traits.iris) };
    sh.uniforms.uEyes = { value: new T.Vector3(cx, eyes, span) };
    sh.vertexShader =
      'attribute vec3 portrait; varying vec3 vPortrait, vFace; varying float vOblique;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPortrait=portrait; vFace=position;\n' +
          'vec3 toEye = normalize(-(modelViewMatrix*vec4(0.,1.55,0.,1.)).xyz);\n' +
          'vOblique=1.-smoothstep(.13,.86,dot(normalize(normalMatrix[2]),toEye));',
      );
    sh.fragmentShader =
      'uniform sampler2D uPortrait; uniform vec3 uSkinTint, uIris, uEyes, uLids; uniform float uEyelid, uBeard; varying vec3 vPortrait, vFace; varying float vOblique;\n' +
      sh.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        vec3 q = vFace;
        float ax = abs(q.x);
        vec3 paint = texture2D(uPortrait, vPortrait.xy).rgb;
        // Preserve the fine brow, lip line and scars in close-ups. At game
          // distances the original mipmaps handle minification.
          vec3 texel = vec3(.001, .002,0.);
          float closeUp = 1.-smoothstep(.45,1.15,length(fwidth(vPortrait.xy)/texel.xy));
          vec3 neighbors = texture2D(uPortrait,vPortrait.xy+texel.xz).rgb;
          neighbors += texture2D(uPortrait,vPortrait.xy-texel.xz).rgb;
          neighbors += texture2D(uPortrait,vPortrait.xy+texel.zy).rgb;
          neighbors += texture2D(uPortrait,vPortrait.xy-texel.zy).rgb;
          paint = max(vec3(0.),paint + clamp(paint-.25*neighbors,-.032,.068)*.48*closeUp);
        float key = smoothstep(-.64, .88, dot(normal, normalize(vec3(-.67,.46,.65))));
        vec3 skin = diffuseColor.rgb * vec3(.39,.34,.29);
        float mask = vPortrait.z;
        ${
          monk
            ? 'skin *= .72;'
            : `
          float hairline = 2.98 - .47*smoothstep(.65,1.5,ax) - 2.57*(1.-smoothstep(-.85,1.04,q.z));
          float hair = smoothstep(hairline-.12,hairline+.11,q.y) * (1.-smoothstep(1.57,1.75,ax));
          // Avoid painting sideburns inside the folded ear.
          hair *= 1.-smoothstep(1.34,1.53,ax)*(1.-smoothstep(.27,.5,abs(q.z)))
            *(1.-smoothstep(1.78,2.04,q.y));
          skin = mix(skin, vec3(.012,.007,.006), hair);
        `
        }
        // The portrait already contains deep socket shadows. Retain pore normals,
        // directional light and a limited amount of the environment's bounce.
        // Compress baked side lighting, especially the rim on the monk's temple.
        vec3 pigment = paint * 1.19 / (1. + 1.32*paint.r);
        // The portrait is frontal. Fade its baked lighting out across the
          // sides of the nose and jaw while retaining the iris and lip seam.
          float temple = smoothstep(.85,1.36,ax);
          float cheekBand = smoothstep(.58,1.4,q.z)*(1.-smoothstep(1.07,1.66,q.y));
          float sideNose = smoothstep(.12,.29,ax)*(1.-smoothstep(.32,.56,ax))
            *smoothstep(.91,1.12,q.y)*(1.-smoothstep(1.29,1.6,q.y))*vOblique;
          float bridge = (1.-smoothstep(.08,.36,ax))*smoothstep(1.24,1.62,q.y)
            *(1.-smoothstep(1.72,2.06,q.y));
          float jawFade = (1.-smoothstep(.02,.76,q.y))*smoothstep(.34,1.04,ax);
          float edgeSkin = max(temple*.53,max(sideNose*.72,jawFade*.71));
          mask *= 1.-edgeSkin;
          vec3 dermis = vec3(.236,.128,.087);
          float clearSkin = (1.-uBeard)*cheekBand*(.63+.28*temple);
          skin = mix(skin,dermis,clearSkin);
          // Broaden the falloff across the cheek, including in hard side light.
          pigment = mix(pigment,dermis,.18*temple+.28*sideNose+bridge*(.45*vOblique+.19*uBeard));
          // Keep the cast shadow and the moustache of the ronin. The scar
          // remains registered with the cheek, even outside the eye region.
          float stubble = smoothstep(.21,.76,ax)*(1.-smoothstep(.28,.67,q.y))
             *smoothstep(.21,1.16,q.z)*(1.-smoothstep(.94,1.46,ax));
          skin *= 1.-.36*uBeard*stubble;
          // Recover the eye detail darkened by the brim in the ronin portrait.
          float hatShadow = uBeard*smoothstep(1.02,1.58,q.y)*(1.-smoothstep(1.75,2.04,q.y));
          vec3 lifted = sqrt(max(vec3(0.),pigment)*vec3(.32,.215,.17));
          float eyes = (1.-smoothstep(.14,.36,abs(ax-.65)))*(1.-smoothstep(.06,.21,abs(q.y-1.69)));
          vec3 contrast = max(vec3(0.),(lifted-.032)*1.7);
          pigment = mix(pigment,mix(lifted,contrast,eyes*.88),hatShadow*.92);
          pigment = mix(pigment,skin,hatShadow*(.39-.36*smoothstep(.21,.5,ax)));
          // Reduce the hard rim light baked into the portrait on the shaved side.
          ${monk ? 'pigment = mix(pigment,dermis,smoothstep(.6,1.19,ax)*.54);' : ''}
          float arch = q.y-1.867-.26*(ax-.54);
          float brow = exp(-105.*arch*arch)*smoothstep(.11,.43,ax)*(1.-smoothstep(.87,1.21,ax));
          skin *= 1.-uBeard*brow*.77*smoothstep(.92,1.5,q.z);
          pigment *= 1.-uBeard*brow*.69;
        vec3 base = mix(skin,pigment,mask);
        // Keep the nostril shadow at the base of the alar fold in profile.
          vec3 alar = (q-vec3(sign(q.x)*.245,.952,2.17))*vec3(7.,19.,7.);
          base *= 1.-.6*vOblique*exp(-dot(alar,alar));
          // Occlusion under the jaw follows local anatomy as the head turns.
          float jawEdge = q.y + .44*q.z - .35;
          float under = (1.-smoothstep(-.18,.11,jawEdge)) * smoothstep(-.52,.14,q.z);
          float cheekHollow = length((q - vec3(sign(q.x)*1.19,.69,1.25))*vec3(1.8,3.1,1.85));
          base *= (1.-.54*under)*(1.-.19*exp(-cheekHollow*cheekHollow));
          // Tone down the red cast of the scan on the lip surface.
          float lips = exp(-35.*(q.y-.42)*(q.y-.42))*(1.-smoothstep(.32,.61,ax))*mask;
          base = mix(base, vec3(dot(base, vec3(.33,.49,.18))),.24*lips);
          base += vec3(.017,.009,.006)*lips*(1.-uBeard);
        float nose = exp(-8.*q.x*q.x - 7.*(q.y-1.14)*(q.y-1.14));
        // Use the original eye landmarks for blinking and highlights so that
        // they follow the individual spacing, height and tilt of the mesh.
        vec2 eye = vec2((1000.*vPortrait.x-uEyes.x)*(.65/uEyes.z),
                          (500.*vPortrait.y-500.+uEyes.y)/36.);
        float socket = (1.-smoothstep(.21,.54,abs(abs(eye.x)-.65))) * (1.-smoothstep(.12,.36,abs(eye.y))) * mask;
        float edge = 1. - max(0.,dot(normal,normalize(vViewPosition)));
        vec3 scatter = vec3(.031,.006,.002) * (nose + smoothstep(1.52,1.9,ax)) * edge;
        vec3 shade = mix(vec3(.49,.42,.43),vec3(.97,.94,.91),key);
        vec3 lit = base*shade + min(gl_FragColor.rgb*.063,base*.17) + scatter;
        // Corneal reflection under the upper lid, filtered down with distance.
        float dx = abs(eye.x+.048)-.65, dy = eye.y-.017;
        float glint = exp(-1250.*(dx*dx+dy*dy)) * (1.-smoothstep(.018,.079,fwidth(q.x)));
        lit += socket * (.002 + .061*glint);
        lit *= uSkinTint;
          float u = (abs(eye.x)-.65)*uLids.x;
          float h = max(0.,1.-u*u);
          float crease = eye.y+.012-uLids.y*u;
          // Soft limbal ring, shaded sclera and iris below the upper lid.
          // All eye detail is on the same surface as the animated folds.
          float eyeDetail = socket*(1.-.77*vOblique)*(1.-smoothstep(.02,.082,fwidth(eye.x)));
          float opening = smoothstep(-.016,.016,uLids.z*h-abs(crease))*(1.-smoothstep(.82,1.,abs(u)));
          float radius = length(vec2(abs(eye.x)-.65,eye.y-.015));
          float iris = 1.-smoothstep(.097,.127,radius);
          float pupil = 1.-smoothstep(.044,.058,radius);
          float ring = smoothstep(.11,.16,radius);
          vec3 whites = vec3(.166,.147,.116)*ring*(1.-.66*u*u);
          vec3 eyeball = mix(whites,uIris*(1.-.72*pupil),iris);
          eyeball *= .4+.6*(1.-smoothstep(-.06,.065,crease));
          lit = mix(lit,eyeball,.57*eyeDetail*opening);
          lit += (.10*glint)*eyeDetail*opening;
          float lid = mix(uLids.z+.013,-uLids.z,uEyelid)*h;
          float shut = smoothstep(lid-.018,lid+.018,crease);
          float lidWidth = (1.-smoothstep(.84,1.12,abs(u)))*mask;
          float shadow = 1.-smoothstep(.008,.03,abs(crease-lid));
          vec3 fold = mix(skin*.34,vec3(.009,.004,.003),shadow);
          lit = mix(lit,fold,shut*lidWidth*uEyelid*(1.-smoothstep(.06,.15,crease)));
        ${
          monk
            ? `
          // Fine shaved stubble follows the scalp, fading before the forehead.
          float scalp = smoothstep(2.8,3.52,q.y+1.86*(1.-smoothstep(-1.,1.14,q.z)));
          float grain = texture2D(normalMap,vNormalMapUv).g;
          lit *= mix(vec3(1.),vec3(.79,.85,.9)*(.92+.16*grain),scalp);
        `
            : ''
        }
        gl_FragColor.rgb = lit;
        #include <tonemapping_fragment>
      `,
      );
  };
  mat.customProgramCacheKey = () => 'portrait-' + (monk ? 'shaved' : 'hair');
  return mat;
}

function hair(group: T.Group, id: Parameters<typeof warriorHair>[0]) {
  group.add(warriorHair(id));
  const xia = id === 'xia';
  if (xia) {
    const ornaments = new T.Group();
    ornaments.userData.part = 'xia-hairpin';
    group.add(ornaments);
    group = ornaments;
  }
  if (xia || id === 'hwarang') {
    const metal = new T.MeshStandardMaterial({ color: xia ? 0xb9ccdc : 0xe4ad55, metalness: 0.69, roughness: 0.37 });
    metal.userData.illustrated = true;
    const pin = new T.Mesh(new T.CylinderGeometry(0.018, 0.043, xia ? 3.78 : 1.84, 12), metal);
    pin.rotation.z = 1.52;
    pin.position.set(0, 4.22, -0.46);
    group.add(pin);
    if (xia) {
      const filigree = new T.Mesh(new T.OctahedronGeometry(0.14), metal);
      filigree.scale.set(2.3, 0.83, 0.9);
      filigree.position.copy(pin.position).addScaledVector(new V(0, 1, 0).applyQuaternion(pin.quaternion), 1.74);
      group.add(filigree);
    }
    const cuff = new T.Mesh(new T.TorusGeometry(xia ? 0.86 : 0.79, 0.055, 8, 36), metal);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 4.29, -0.64);
    group.add(cuff);
    // Curved clasp set over the winding, taken from the crown in the portrait.
    const clasp = new T.CylinderGeometry(0.96, 0.96, 0.45, 24, 1, true, -0.69, 1.38);
    const uv = clasp.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        ((xia ? 379 : 626) + (uv.getX(i) - 0.5) * 44) / 1000,
        1 - ((xia ? 261 : 257) + (1 - uv.getY(i)) * 9) / 500,
      );
    }
    const inlay = new T.MeshStandardMaterial({ map: atlas, roughness: 0.48 });
    inlay.userData.illustrated = true;
    const seal = new T.Mesh(clasp, inlay);
    seal.position.set(0, 4.21, -0.69);
    group.add(seal);
  }
  if (id === 'hwarang') {
    // Curved embroidered band, using the same cloth and crest as the reference.
    const band = new T.CylinderGeometry(1, 1, 0.86, 64, 6, true);
    const p = band.attributes.position,
      uv = band.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i),
        arc = Math.atan2(x, z);
      p.setXYZ(i, x * 1.89, 2.67 + y + 0.04 * (1 - z), z * (2.21 - 0.26 * y) + 0.035);
      uv.setXY(
        i,
        (628 + (Math.abs(arc) < 0.79 ? arc * 62 : Math.sign(arc) * (42 + 6 * Math.cos((Math.abs(arc) - 0.79) * 6)))) / 1000,
        1 - (324 - y * 34) / 500,
      );
    }
    band.computeVertexNormals();
    const cloth = new T.MeshStandardMaterial({ map: atlas, roughness: 0.78, side: T.DoubleSide });
    cloth.userData.illustrated = true;
    group.add(new T.Mesh(band, cloth));
  }
}

export function warriorFace(id: Identity) {
  const group = new T.Group();
  const skin = new T.Mesh(sculpt(id), complexion(id));
  skin.name = id === 'lumen' ? 'Lumen' : id;
  group.add(skin);
  // Shorten the entire head in depth, keeping the hair, band and pin fitted.
  group.scale.z = id === 'sohei' ? 0.93 : 0.91;
  if (id !== 'sohei') {
    const style = new T.Group();
    if (id !== 'lumen') style.userData.part = 'portrait-hair';
    hair(style, id);
    group.add(style);
  }
  return group;
}

export function heroPortrait(elf: boolean) {
  if (!elf) return jinPortrait();
  const group = warriorFace('lumen');
  const unit = 0.222 / (SCAN.crown - SCAN.chin);
  group.scale.set(unit * 0.94, unit, unit * 0.95 * group.scale.z);
  group.position.set(0, 0.105 - SCAN.crown * unit, -0.009);
  return group;
}
