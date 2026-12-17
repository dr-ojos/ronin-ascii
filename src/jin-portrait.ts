import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { realHead, SCAN } from './real-head';
import { buildHairLockGeo, hairStrandMaps } from './hero-models';
import { softGlowTex } from './vfx-art';

const V = T.Vector3;
const smooth = T.MathUtils.smoothstep;
type Point = [number, number, number];

// Reshape the scan in its own space. Keep the lid patches registered with the eye sockets.
function sculpt(geo: T.BufferGeometry) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.abs(x);
    const front = smooth(z, 0.3, 1.6);
    const jaw = (1 - smooth(y, -0.2, 1.1)) * smooth(y, -1.5, -0.5);
    const cheek = Math.exp(-8 * (y - 1.22) ** 2 - 5 * (a - 1) ** 2);
    const brow = Math.exp(-28 * (y - 2.08 - 0.12 * a) ** 2 - 3 * (a - 0.57) ** 2);
    const nose = Math.exp(-8 * (y - 1.02) ** 2 - 8 * a * a);
    const width = 1 + jaw * 0.085 + cheek * 0.023;
    p.setXYZ(i, x * width, y - jaw * 0.04, z + front * (0.095 * cheek + 0.087 * brow - 0.04 * nose + 0.05 * jaw));
  }
}

// A soft wrapped key preserves the scan's pore normals. Under the hood only a narrow
// shaft of reflected light reaches the cheekbones and the underside of the jaw.
function complexion(mat: T.MeshStandardMaterial) {
  mat.roughness = 0.78;
  mat.normalScale.setScalar(0.68);
  mat.userData.titanSurface = true;
  mat.userData.noGlyphs = true;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 vFace;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=position;');
    sh.fragmentShader =
      'varying vec3 vFace;\n' +
      sh.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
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

        float shade = (1.-smoothstep(.8,2.22,q.y)) * (1.-smoothstep(.18,1.38,ax));
        skin *= vec3(.021,.033,.063) + .105 * shade;
        skin += vec3(.003,.107,.18)*socket;

      gl_FragColor.rgb = skin;
      #include <tonemapping_fragment>
    `,
      );
  };
  mat.customProgramCacheKey = () => 'jin-skin';
}

function locks(group: T.Group) {
  const parts: T.BufferGeometry[] = [];
  function lock(path: Point[], width: number, depth: number) {
    parts.push(
      buildHairLockGeo(
        path.map((p) => new V(...p)),
        width,
        0.003,
        depth,
        14,
      ),
    );
  }
  // Swept layers over the crown, split at the temple and drawn back behind the ears.
  for (let i = -15; i <= 15; i++) {
    const u = i / 15,
      a = Math.abs(u),
      lift = 0.11 * Math.sin(i * 5.1);
    lock(
      [
        [1.53 * u, 2.86 - 0.54 * a, 2.01 - 0.89 * a * a],
        [1.67 * u + 0.13, 3.63 - 0.91 * a * a + lift, 1.51 - 0.74 * a * a],
        [1.86 * u + 0.22, 4.15 - 1.22 * a * a + lift, 0.16],
        [1.75 * u, 3.45 - 1.07 * a * a, -1.58],
        [1.31 * u, 1.15 - 0.8 * a, -2.29],
      ],
      0.33,
      0.18,
    );
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      lock(
        [
          [s * 1.36, 2.31 + 0.77 * t, 1.14],
          [s * (1.67 + 0.12 * t), 2.02 + 1.09 * t, 0.45],
          [s * 1.69, 1.75 + 1.14 * t, -0.73],
          [s * 1.43, 0.63 + t, -1.59],
          [s * (1.12 + 0.35 * t), -0.82 - 0.36 * Math.sin(i * 2), -1.88],
        ],
        0.28,
        0.13,
      );
    }
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    lock(
      [
        [-0.65 + 0.12 * i, 3.31, 1.4],
        [-1.15 + 0.12 * i, 2.95 + 0.21 * t, 1.98],
        [-1.53 + 0.51 * t, 2.22 + 0.22 * t, 1.59 + 0.46 * t],
        [-1.39 + 0.44 * t, 1.36 + t * 0.68, 1.55 + 0.6 * t],
      ],
      0.105,
      0.068,
    );
  }
  const mat = new T.MeshStandardMaterial({
    color: 0x11121c,
    normalMap: hairStrandMaps().normal,
    normalScale: new T.Vector2(0.22, 0.12),
    roughness: 0.69,
    side: T.DoubleSide,
  });
  mat.userData.titanSurface = true;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec2 vLock;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLock=uv;');
    sh.fragmentShader =
      'varying vec2 vLock;\n' +
      sh.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
      float phase = vLock.x*117.+sin(vLock.x*23.)*3.+.7*vLock.y;
      float fibre = sin(phase)*(1.-smoothstep(1.2,3.14,fwidth(phase)));
      float shine = .43+.12*fibre+.16*sin(vLock.y*8.)+.09*cos(vLock.x*9.42);
      gl_FragColor.rgb = diffuseColor.rgb*(.075+.42*shine) + min(gl_FragColor.rgb*.21,diffuseColor.rgb*.92+vec3(.015))*shine;
      #include <tonemapping_fragment>
    `,
      );
  };
  mat.customProgramCacheKey = () => 'swept-fibres';
  group.add(new T.Mesh(mergeGeometries(parts), mat));
}

export function jinPortrait() {
  const { group, mat } = realHead({
    hair: 0x111421,
    tint: 0xd2c8d3,
    beard: 0x211d24,
    beardStrength: 0.18,
    eyeStyle: 'monarch',
  });
  const skin = group.children[0] as T.Mesh;
  skin.name = 'Jin';
  sculpt(skin.geometry);
  complexion(mat);
  const unit = 0.222 / (SCAN.crown - SCAN.chin);
  group.scale.set(unit, unit, unit * 0.95);
  group.position.set(0, 0.105 - SCAN.crown * unit, -0.009);
  const eyes = group.children.slice(1) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[];
  const eyeMaterial = eyes[0].material;
  eyeMaterial.userData.noGlyphs = true;
  eyeMaterial.roughness = 0.58;
  eyeMaterial.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `
      vec2 iris = (vMapUv - vec2(.49,.515))*vec2(2.,1.);
      float pupil = smoothstep(.11,.15,length(iris));
      float ring = 1.-smoothstep(.29,.39,length(iris));
      float glint = 1.-smoothstep(.0,.063,length(iris-vec2(-.094,.105)));
      vec3 cyan = vec3(.007,.44,.57) + vec3(.018,1.55,2.)*ring*pupil;
      gl_FragColor.rgb = cyan * smoothstep(.012,.12,diffuseColor.g*2.+.15*ring) + vec3(glint);
      #include <tonemapping_fragment>
    `,
    );
  };
  eyeMaterial.customProgramCacheKey = () => 'shadow-eyes';
  for (const [i, eye] of eyes.entries()) {
    const s = i ? 1 : -1;
    eye.name = 'iris';
    eye.position.set(s * 0.64, 1.71, 1.89);
    eye.scale.set(0.67, 0.56, 0.16);
    eye.rotation.set(0.025, s * 0.24, s * 0.105);
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: softGlowTex,
        color: 0x00edff,
        blending: T.AdditiveBlending,
        opacity: 0.78,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.position.set(s * 0.64, 1.71, 2.074);
    glow.scale.set(1.42, 0.65, 1);
    group.add(glow);
  }
  locks(group);
  return group;
}
