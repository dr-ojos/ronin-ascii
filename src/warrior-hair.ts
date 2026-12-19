// Curved, overlapping locks in the same local coordinates as the portrait scan.
// A single indexed mesh per style keeps the fine fibres off the draw-call budget.
import * as T from 'three';

type Style = 'lumen' | 'ronin' | 'xia' | 'hwarang';
type Point = [number, number, number];
const V = T.Vector3;
const { sin, cos, PI } = Math;
const { smoothstep } = T.MathUtils;
const motion = { value: new T.Vector2() };
export function updateHair(time: number, speed: number, dt: number) {
  const response = 1 - Math.exp(-dt * 9);
  motion.value.set(time, T.MathUtils.lerp(motion.value.y, Math.min(1, speed), response));
}

// One repeating strand field. Red carries variations in pigment, green the
// highlight shift and blue the length of individual filaments along a lock.
function fibreMap() {
  const size = 512,
    bytes = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const phase = (i * 2 * PI) / size;
    const noise = sin(i * 175.349) * 43758.545;
    const grain = noise - Math.floor(noise);
    bytes[i * 4] = 95 + grain * 99 + 33 * sin(phase * 26) + 21 * cos(phase * 71);
    bytes[i * 4 + 1] = 70 + grain * 95 + 44 * cos(phase * 19);
    bytes[i * 4 + 2] = 100 + grain * 111 + 42 * sin(phase * 42);
    bytes[i * 4 + 3] = 255;
  }
  const map = new T.DataTexture(bytes, size, 1);
  map.wrapS = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
const fibres = fibreMap();

function fibreMaterial(style: Style) {
  const tint = { lumen: 0x402518, ronin: 0x170f0b, xia: 0x111016, hwarang: 0x191014 }[style];
  const mat = new T.MeshStandardMaterial({ color: tint, side: T.DoubleSide, roughness: 0.68 });
  mat.userData.titanSurface = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uStrands = { value: fibres };
    sh.uniforms.uWindHair = motion;
    const vary = 'varying vec3 vFlow; varying vec4 vTuft; varying vec2 vFibre;\n';
    sh.vertexShader =
      vary +
      'attribute vec3 flow; attribute vec4 tuft; uniform vec2 uWindHair;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vFlow=normalMatrix*flow;
        vFibre=uv;
        vTuft=tuft;
        float clockHair=uWindHair.x;
        float windHair=sin(clockHair*1.86+position.y*.86+position.z*.41)
          +.32*sin(clockHair*3.81+tuft.x*12.+position.y);
        transformed.x+=tuft.z*(.074+.15*uWindHair.y)*windHair;
        transformed.z-=tuft.z*(.041*windHair+.51*uWindHair.y);
      `,
      );
    sh.fragmentShader =
      vary +
      'uniform sampler2D uStrands;\n' +
      sh.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
      // UV along each curved lock stays stable through the animation.
      float s=vFibre.x, t=vFibre.y;
      float f=vTuft.x+vTuft.w*(s+.023*sin(8.*t+s*3.+vTuft.x*18.));
      vec3 fibre=texture2D(uStrands,vec2(f,.5)).rgb;
      float fade=smoothstep(.78,1.,t)*.46+smoothstep(.74,1.,abs(s))*.43;
      if (fibre.b<fade) discard;
      vec3 axis=normalize(vFlow);
      vec3 viewHair=normalize(vViewPosition);
      vec3 halfHair=normalize(viewHair+vec3(-.62,.87,.48));
      float angle=dot(axis,halfHair)+.09*(fibre.g-.5);
      float primary=exp(-88.*(angle-.11)*(angle-.11));
      float secondary=exp(-24.*(angle+.23)*(angle+.23));
      float facing=abs(dot(viewHair,normal));
      float edge=pow(1.-min(facing,1.),2.7);
      float roll=1.-.46*s*s;
      float grain=(.1+1.42*fibre.r)*vTuft.y;
      float lightHair=.46+.58*max(0.,dot(normal,vec3(-.62,.68,.39)));
      vec3 body=diffuseColor.rgb*lightHair + min(gl_FragColor.rgb*.18,diffuseColor.rgb*.89);
      vec3 sheen=mix(vec3(.052,.047,.055),vec3(.18,.087,.041),smoothstep(.009,.05,diffuseColor.r));
      vec3 silk=sheen*(.78*primary+.29*secondary)*(.45+.55*lightHair);
      vec3 rimHair=(sheen+diffuseColor.rgb)*edge*(.23+.82*max(0.,-normal.x));
      vec3 strands=((body+silk)*roll+rimHair)*grain;
      #ifdef GLYPH_SUB
        strands=mix(strands,gl_FragColor.rgb,.48*uActorAscii*uSurfGlyph);
      #endif
      gl_FragColor.rgb=strands;
      #include <tonemapping_fragment>
    `,
      );
  };
  mat.customProgramCacheKey = () => 'portrait-fibres-v1';
  return mat;
}

// Transport the width axis along the spline. Keeping the cross-section curved
// prevents the ribbons from flattening at the temples or flipping on a curl.
function groom(style: Style) {
  const pos: number[] = [],
    normal: number[] = [],
    flow: number[] = [],
    uv: number[] = [],
    tuft: number[] = [],
    index: number[] = [];
  let seed = { lumen: 54, ronin: 29, xia: 71, hwarang: 93 }[style];
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const jitter = () => 2 * rand() - 1;
  function lock(path: Point[], width: number, loose = 0, value = 1, knot = false) {
    const curve = new T.CatmullRomCurve3(path.map((q) => new V(...q)));
    const fine = width < 0.065,
      steps = (path.length - 1) * (fine ? 3 : 4),
      cols = fine ? 2 : 4;
    const base = pos.length / 3,
      phase = rand(),
      tone = value * (0.79 + 0.42 * rand());
    const pt = new V(),
      dir = new V(),
      across = new V(),
      out = new V(),
      prev = new V(),
      delta = new V();
    const rotation = new T.Quaternion();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      curve.getPoint(t, pt);
      curve.getTangent(t, dir);
      if (!i) {
        out.set(pt.x, pt.y - (knot ? 4 : 1.75), pt.z + (knot ? 0.72 : 0.12)).normalize();
        across.crossVectors(dir, out);
        if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
      } else {
        across.applyQuaternion(rotation.setFromUnitVectors(prev, dir));
      }
      across.normalize();
      out.crossVectors(across, dir).normalize();
      prev.copy(dir);
      const fade = knot ? 0.95 : (0.43 + 0.57 * smoothstep(t, 0, 0.23)) * (1 - 0.986 * smoothstep(t, 0.37, 1));
      const r = width * fade;
      for (let j = 0; j <= cols; j++) {
        const x = (2 * j) / cols - 1;
        delta
          .copy(pt)
          .addScaledVector(across, r * x)
          .addScaledVector(out, r * (0.38 - 0.68 * x * x));
        // Comb the side layers behind the helix, leaving a clean opening on
        // both sides. The short temple hairs in front of the ear stay put.
        if (elf) {
          const tuck =
            smoothstep(Math.abs(delta.x), 1.31, 1.61) *
            smoothstep(delta.y, 0.48, 1.04) *
            (1 - smoothstep(delta.y, 1.97, 2.62)) *
            (1 - smoothstep(delta.z, 0.7, 1.17));
          delta.z -= tuck * Math.max(0, delta.z + 0.75);
        }
        // Sweep bangs away from the outer canthus. Hair below the brow
        // follows the temple instead of crossing the eye in profile.
        const brush =
          smoothstep(Math.abs(delta.x), 0.48, 1.09) *
          (1 - smoothstep(delta.y, 1.72, 2.84)) *
          smoothstep(delta.z, 0.47, 1.52);
        const curl = sin(delta.y * 2.89 + phase * 2.54);
        delta.z -= brush * (0.51 + 0.104 * curl + 0.29 * (1 - smoothstep(delta.y, 0.29, 1.61)));
        delta.x += Math.sign(delta.x) * brush * (0.18 + 0.056 * curl);
        pos.push(delta.x, delta.y, delta.z);
        delta
          .copy(out)
          .addScaledVector(across, 1.28 * x)
          .normalize();
        normal.push(delta.x, delta.y, delta.z);
        flow.push(dir.x, dir.y, dir.z);
        uv.push(x, knot ? t * 0.64 : t);
        tuft.push(phase, tone, loose * t * t, Math.max(0.019, width * 0.49));
        if (i && j) {
          const d = base + i * (cols + 1) + j,
            a = d - cols - 2;
          index.push(a, a + 1, d, a, d, d - 1);
        }
      }
    }
  }

  const elf = style === 'lumen',
    ronin = style === 'ronin',
    xia = style === 'xia';
  const tied = xia || style === 'hwarang';
  // Crown and nape. The swordsmen pull the top layer up to a tie, while
  // Lumen's hair tumbles out from a loose part and curls behind the ears.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const u = i / 21,
        w = jitter(),
        r = 1.67 * u,
        z = 1.9 - 1.02 * u * u;
      const root: Point = [s * r, 2.88 - 0.84 * u * u, z];
      const crest: Point = [s * (0.04 + 1.82 * u), 4.08 - 1.22 * u * u + 0.068 * w, 0.22];
      if (tied) {
        lock(
          [
            root,
            [s * (0.14 + 1.62 * u), 3.42 - 0.91 * u * u + 0.06 * w, z - 0.28],
            crest,
            [s * 1.4 * u, 4.06 - 0.42 * u * u, -0.61],
            [s * 0.51 * u, 4.17, -1.06],
          ],
          0.21,
          0,
          0.86,
        );
      } else {
        lock(
          [
            root,
            [s * (0.13 + 1.53 * u), 3.46 - 0.87 * u * u, z - 0.26],
            crest,
            [s * 1.83 * u, 3.29 - 1.21 * u * u, -1.71 + u * u],
            [s * 1.76 * u, 1.72, -2.37 + 1.32 * u * u],
            [s * (1.68 * u + 0.16 * w), 0.44, -2.42 + 1.24 * u * u],
            [s * (1.88 * u + 0.19 * w), -0.84 + 0.52 * w, -2.17 + 1.19 * u * u],
          ],
          0.26,
          0.29,
          0.78,
        );
      }
    }
    // The underlayer fills the back of the skull. Stagger the ends over the
    // collar and split longer waves into finer trailing strands.
    for (let i = 0; i < 56; i++) {
      const a = (i / 55) * 1.66,
        x = sin(a),
        z = -cos(a),
        w = jitter(),
        bend = jitter();
      const length = ronin ? 0.94 : elf ? 2.28 : xia ? .48 : 2.71;
      const spread = (elf ? 0.89 : xia ? .37 : tied ? 1.29 : 0.52) * x,
        wave = elf ? 0.33 : ronin ? 0.24 : 0.18;
      const path: Point[] = [
        [s * x * 0.64, 3.86, z * 0.96 - 0.51],
        [s * x * (1.56 + 0.17 * w), 3.17 + 0.18 * bend, z * 1.9 - 0.29],
        [s * x * (1.87 + 0.17 * w), 2.07 + 0.36 * w, z * 2.42 - 0.18 + 0.19 * bend],
        [s * (x * 1.9 + wave * w + 0.1 * sin(a * 7)), 1.1 + 0.32 * bend, z * 2.48 - 0.16 + wave * bend],
        [s * (x * 2.03 - wave * bend), 0.21 + 0.32 * w, z * 2.53 - 0.24 - wave * w + 0.21 * sin(a * 6)],
        [
          s * (x * 2.1 + wave * w + spread * 0.22),
          -0.31 - length * 0.39 + 0.38 * bend,
          z * 2.52 - 0.31 + wave * w + 0.34 * sin(a * 6.5),
        ],
        [s * (x * 2.08 + spread + 0.48 * bend), -length + 0.73 * w, z * 2.55 - 0.62 + 0.38 * w],
      ];
      lock(path, i % 4 === 0 ? 0.039 : 0.19 + 0.085 * rand(), 0.84, 0.57 + 0.39 * rand());
    }
    // Temple locks frame the eyes. Move the tops behind Hwarang's circlet.
    for (let i = 0; i < 18; i++) {
      const t = i / 17,
        w = elf ? sin(i * 5.19) : jitter(),
        x = 1.39 + 0.14 * t,
        z = 1.62 - 0.68 * t;
      const side = style === 'hwarang';
      lock(
        [
          [s * (side ? 1.51 : 0.9), side ? 2.51 : 3.11, side ? 0.87 : 1.55],
          [s * x, 2.47 + 0.15 * w, z - 0.06],
          [s * (x + 0.08 * w), 1.89, z + 0.03],
          [s * (x - 0.09 + 0.15 * w), 1.23 + 0.28 * w, z + 0.11],
          [s * (x - 0.2 + 0.17 * w), 1.02 + 0.64 * w, z + 0.28],
        ],
        i % 3 === 0 ? 0.027 : 0.086,
        0.19,
        0.84,
      );
    }
    // Narrow tendrils at the temples, with a curl away from the cheek.
    for (let i = 0; i < 12; i++) {
      const t = i / 11,
        w = sin(i * 7.9 + s * 0.16),
        height = ronin ? 0.11 : 0.61;
      const x = 1.37 + 0.16 * t;
      lock(
        [
          [s * 1.31, 2.72, 1.16],
          [s * x, 2.34, 1.64 - 0.18 * t],
          [s * (x - 0.16), 1.93, 1.82 - 0.16 * t + 0.09 * w],
          [s * (x - 0.24 + 0.14 * w), 1.41 + 0.22 * w, 1.86 - 0.09 * t],
          [s * (x - 0.32 + 0.2 * w), height + 0.56 * w, 1.95 - 0.11 * t],
        ],
        0.031 + 0.034 * t,
        0.17,
        0.88,
      );
    }
    if (elf || ronin) {
      if (ronin)
        for (let i = 0; i < 20; i++) {
          const t = i / 19,
            w = jitter();
          lock(
            [
              [s * 1.12, 2.24, 1.05],
              [s * 1.58, 1.85, 0.84 - 0.93 * t],
              [s * (1.64 + 0.17 * w), 1.13, 0.71 - 1.04 * t],
              [s * (1.51 + 0.24 * t), 0.39 + 0.28 * w, 0.43 - 0.84 * t],
              [s * (1.94 + 0.28 * w), -0.21 + 0.48 * w, 0.11 - 0.96 * t],
            ],
            i % 3 ? 0.056 : 0.137,
            0.5,
            0.81,
          );
        }
      // Layered, wind-lifted curls, with fine tips breaking the outline.
      for (let i = 0; i < 32; i++) {
        const t = i / 31,
          w = jitter(),
          h = 3.64 - 1.19 * t;
        const fall = elf ? 0.24 : -0.19;
        lock(
          [
            [s * 1.04, h - 0.13, 0.31],
            [s * 1.58, h + 0.29, 0.72 - 0.63 * t],
            [s * (1.77 + 0.17 * w), h + 0.09 * w, 0.49 - 0.76 * t],
            [s * (1.92 + 0.27 * w), h - 0.24 + 0.13 * w, 0.15 - 0.92 * t],
            [s * (2.14 + 0.22 * w), h + fall + 0.22 * w, -0.86 - 0.67 * t],
          ],
          i % 3 === 0 ? 0.023 : 0.095 + 0.073 * rand(),
          0.37,
        );
      }
      for (let i = 0; i < 25; i++) {
        const t = i / 24,
          w = jitter(),
          u = 1.57 + 0.34 * t;
        lock(
          [
            [s * 1.24, 2.66, 0.18],
            [s * 1.76, 2.21, -0.72],
            [s * (u + 0.22 * w), 1.47, -0.88],
            [s * (u + 0.14), 0.68 + 0.23 * w, -0.85 + 0.31 * t],
            [s * (u + 0.48 + 0.27 * w), 0.06 + 0.35 * w, -0.43],
            [s * (u + 0.67 + 0.31 * w), 0.09 + 0.39 * w, -0.85],
          ],
          i % 2 ? 0.025 : 0.086,
          0.55,
        );
      }
    }
  }
  // A few individual hairs skim the outside of the fuller underlayer.
  for (const s of [-1, 1])
    for (let i = 0; i < 38; i++) {
      const a = (i / 37) * 1.67,
        x = sin(a),
        z = -cos(a),
        w = jitter(),
        u = jitter();
      const k = elf ? 0.38 : 0.2,
        length = tied ? 2.91 : ronin ? 0.88 : 1.77;
      lock(
        [
          [s * 0.57, 3.88, -0.81],
          [s * 1.56 * x, 3.48, z * 1.89 - 0.49],
          [s * x * (1.94 + 0.24 * w), 2.65 + 0.23 * w, z * 2.34 - 0.46],
          [s * (2.03 * x + k * u), 1.54 + 0.31 * w, z * 2.67 - 0.29 - 0.13 * w],
          [s * (2.17 * x - k * u), 0.72 + 0.26 * u, z * 2.68 - 0.27 - 0.23 * w],
          [s * (2.45 * x + k * w), -0.05 + 0.21 * w, z * 2.9 - 0.29 + 0.22 * u],
          [s * (2.94 * x + k * u), -length + 0.75 * w, z * 3.18 - 0.43 + 0.46 * u],
        ],
        i % 4 ? 0.023 : 0.053,
        0.86,
        1.16,
      );
    }
  return {
    lock,
    rand,
    jitter,
    finish() {
      const g = new T.BufferGeometry();
      g.setIndex(index);
      for (const [key, values, n] of [
        ['position', pos, 3],
        ['normal', normal, 3],
        ['flow', flow, 3],
        ['uv', uv, 2],
        ['tuft', tuft, 4],
      ] as const)
        g.setAttribute(key, new T.Float32BufferAttribute(values, n));
      const mesh = new T.Mesh(g, fibreMaterial(style));
      mesh.name = 'hair-' + style;
      return mesh;
    },
  };
}

export function warriorHair(style: Style) {
  const { lock, rand, jitter, finish } = groom(style);
  const elf = style === 'lumen',
    xia = style === 'xia',
    ronin = style === 'ronin';
  if (elf || xia || ronin) {
    // Loose centre part with asymmetric S-curves. Xiákè's sides turn up
    // towards the knot, while Lumen's fall back over the ears.
    for (const s of [-1, 1]) {
      const part = elf ? 0.07 : xia ? 0.015 : -0.31;
      for (let i = 0; i < 34; i++) {
        const t = i / 33,
          w = jitter(),
          h = elf ? 0.13 : 0.11;
        const x = 1.29 + t * 0.31 + 0.11 * w,
          lift = 0.15 * w + 0.72 * t + 0.056 * s;
        const strands: Point[] = [
          [part + s * 0.017 + 0.12 * w, 2.85 + 0.89 * t, 1.86 - 1.1 * t],
          [part + s * (0.22 + t * 0.11), 3.09 + lift + h, 2.11 - 0.72 * t + 0.095 * w],
          [s * (0.87 + 0.19 * t) + part * 0.4, 3.14 + lift + h * 0.46 + 0.13 * w, 2.02 - 0.71 * t + 0.09 * w],
          [s * x, 2.78 + lift, 1.72 - 0.69 * t - 0.08 * w],
          [s * (1.63 + 0.28 * t), 2.56 + lift + 0.16 * w, 1.22 - 0.63 * t],
          [s * (1.87 + 0.25 * w), 2.5 + lift + (xia ? 0.41 : 0.06), 0.37 - 0.49 * t],
          [s * (xia ? 0.54 : 2.14 + 0.13 * w), xia ? 4.04 : 2.55 + lift + 0.28 * w, -0.82],
        ];
        lock(strands, i % 3 === 0 ? 0.026 : 0.09 + 0.084 * rand(), xia ? 0 : 0.15, 0.66 + 0.59 * rand());
      }
      // A second, less regular sweep breaks up the silhouette of the part.
      for (let i = 0; i < 26; i++) {
        const t = i / 25,
          w = jitter(),
          q = jitter();
        lock(
          [
            [part - 0.12 * s, 3.15 + 0.72 * t, 1.44 - 0.98 * t],
            [part + s * 0.36, 3.46 + 0.81 * t + 0.16 * w, 2.03 - 0.64 * t],
            [s * (0.81 + 0.24 * t), 3.29 + 0.81 * t + 0.22 * w, 2.11 - 0.77 * t],
            [s * (1.42 + 0.15 * q), 2.83 + 0.81 * t + 0.23 * w, 1.84 - 0.64 * t],
            [s * (1.8 + 0.16 * q), 2.66 + 0.86 * t + 0.18 * w, 1.16 - 0.69 * t],
            [s * (1.88 + 0.21 * q), 2.62 + 0.77 * t + 0.19 * q, 0.17 - 0.78 * t],
          ],
          i % 3 ? 0.018 : 0.07,
          0.17,
          1.23,
        );
      }
      // Raised wisps crossing the part, breaking up broad parallel highlights.
      for (let i = 0; i < 24; i++) {
        const w = jitter(),
          u = rand(),
          free = elf ? 0.26 : 0.14;
        lock(
          [
            [part - s * 0.22, 3.74, 0.98],
            [part + s * (0.13 + 0.11 * w), 3.73 + 0.43 * u, 1.36 + 0.19 * w],
            [s * (0.66 + 0.25 * u), 3.81 + 0.42 * w, 1.79 - 0.42 * u],
            [s * (1.24 + 0.19 * w), 3.55 + 0.29 * w, 1.55 + 0.26 * u],
            [s * (1.86 + free * w), 3.26 + 0.38 * w, 1.07 - 0.17 * u],
            [s * (2.01 + free * u), 3.02 + 0.54 * w, 0.51 - 0.61 * u],
          ],
          0.014 + 0.022 * u,
          0.14,
          1.57,
        );
      }
      for (let i = 0; i < 10; i++) {
        const w = jitter(),
          u = i / 10;
        const end = ronin ? 0.74 : 1.42;
        lock(
          [
            [part, 3.23, 1.58],
            [part + s * 0.56, 3.23 + 0.12 * w, 2.18],
            [s * (1.05 + 0.21 * u), 2.74 + 0.18 * w, 2.05],
            [s * (1.25 + 0.11 * w), 2.18, 1.84],
            [s * (1.12 + 0.18 * w), end + 0.52 * w, 1.99],
          ],
          0.015 + 0.023 * rand(),
          0.22,
          1.36,
        );
      }
    }
  }
  if (xia || style === 'hwarang') {
    // Fold the gathered hair over the tie. Each loop goes into the knot at
    // both ends, with a slight twist so it reads as a wound bundle from behind.
    const size = xia ? 0.88 : 0.79;
    for (let i = 0; i < 29; i++) {
      const a = (i * PI * 2) / 29;
      lock(
        [
          [0.47 * cos(a), 3.94, -0.68 + 0.43 * sin(a)],
          [0.81 * cos(a), 3.57, -1.47 + 0.31 * sin(a)],
          [1.32 * cos(a), 2.94, -1.94 + 0.46 * sin(a)],
          [1.26 * cos(a), 2.14, -2.36 + 0.49 * sin(a)],
          [1.47 * cos(a), 1.14, -2.54 + 0.68 * sin(a)],
        ],
        0.28,
        0,
        0.72,
      );
    }
    for (let i = 0; i < 42; i++) {
      const angle = (2 * PI * i) / 42,
        w = jitter(),
        arc: Point[] = [];
      for (let j = 0; j <= 7; j++) {
        const t = j / 7,
          a = angle + 1.12 * t,
          r = size * sin(t * PI) * (0.94 + 0.057 * w);
        arc.push([r * cos(a), 3.76 + (0.96 + 0.07 * w) * t, -0.69 + r * sin(a)]);
      }
      lock(arc, 0.173, 0, 1.06, true);
      if (i % 2 === 0)
        lock(
          arc.map(([x, y, z]) => [x * 0.7, y, (z + 0.69) * 0.7 - 0.69]),
          0.242,
          0,
          0.7,
          true,
        );
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 22; i++) {
        const u = i / 21,
          w = jitter();
        lock(
          [
            [s * 1.38, 2.43, 1.03 - u * 1.76],
            [s * (1.62 + 0.08 * w), 2.91, 1.02 - u * 1.96],
            [s * (1.67 + 0.09 * w), 3.19, 0.81 - u * 2.14],
            [s * 1.22, 3.83, 0.11 - u * 1.51],
            [s * 0.49, 4.09, -0.69],
          ],
          0.158,
        );
      }
  }
  if (xia) {
    // Short, windblown tufts escaping the knot, swept towards the nape.
    for(const s of [-1,1]) for(let i=0;i<38;i++){
      const t=i/37, h=1.63+t*2.32, w=jitter(), end=1.5+1.42*rand();
      lock([[s*.61,h,-.75],[s*1.34,h+.2,-1.3],[s*(1.64+.24*w),h+.36,-1.97],
        [s*end,h+.42+.51*w,-2.6-.52*rand()]],.073+.114*rand(),.38,.91);
    }
    for(let i=0;i<18;i++)lock([[.27*jitter(),4.02,-.46],[.66*jitter(),4.38,-.84],
      [1.36*jitter(),4.75+.36*jitter(),-1.29],[1.6*jitter(),5+.52*jitter(),-1.86]],.104,.18);
  }
  const mesh = finish();
  if (style === 'hwarang') {
    // Compress the swept hair where the tied band passes over the temples.
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const r = Math.hypot(x / 1.83, (z - 0.035) / (2.14 - 0.26 * (y - 2.67)));
      const fit = (1 - smoothstep(Math.abs(y - 2.7), 0.4, 0.68)) * smoothstep(z, -0.59, 0.54);
      const k = 1 - fit * Math.max(0, 1 - 1 / Math.max(1, r));
      p.setXYZ(i, x * k, y, (z - 0.035) * k + 0.035);
    }
  }
  return mesh;
}
