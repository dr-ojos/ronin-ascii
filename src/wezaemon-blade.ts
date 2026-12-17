// A dark ridge, silver bevel and a fork of lightning travel along the two
// faces of the curved blade. UVs stay in blade space as the hand turns.
import * as T from 'three';

export function thunderBlade(parent: T.Group) {
  const energy = { value: 0 },
    time = { value: 0 },
    tint = { value: new T.Color(0x58edff) };
  const steel = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.28 });
  steel.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { bladeTime: time, bladePower: energy, bladeTint: tint });
    shader.vertexShader =
      'varying vec2 bladeUV;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbladeUV = uv;');
    shader.fragmentShader =
      `varying vec2 bladeUV;
      uniform float bladeTime, bladePower;
      uniform vec3 bladeTint;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float t = bladeUV.y, x = bladeUV.x;
      float band = t + .038*x;
      float glint = pow(max(0.,cos(6.28318*(band - bladeTime*.33))),100.);
      float reflection = .24+.52*pow(abs(sin(band*8.+normal.x*2.6)),8.) + glint;
      float wave = .265 + .042*sin(t*56.) + .021*cos(t*119.+2.) + .014*sin(298.*t);
      float temper = 1. - smoothstep(.0,.048,abs(x-wave));
      float line = .68 + .064*abs(fract(8.*t)-.5)+.039*sin(43.*t);
      float vein = abs(x-line);
      float voltage = (.85 + bladePower*2.)*(.25+glint);
      float light = (1. - smoothstep(.018,.055,vein)) + .38*exp(-vein*13.);
      float bladeEdge = 1. - smoothstep(.04,.12,x);
      outgoingLight += diffuseColor.rgb * (.35+reflection) + .19*temper;
      outgoingLight += bladeTint * (light * (.60+voltage) + bladeEdge*(.55+bladePower) + .26*temper*bladePower);
      #include <opaque_fragment>
    `
      );
  };
  const p: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  // Duplicate the borders of each facet for crisp light breaks, including the narrow back.
  const facets = [
    [0, 0, 0xf5ffff],
    [0.08, 4, 0xd5f5ff],
    [0.38, 15, 0x7896b4],
    [0.44, 16, 0xf1f8ff],
    [0.49, 14, 0x303d56],
    [0.82, 11, 0x11192f],
    [0.88, 14, 0x72859e],
    [0.96, 12, 0xcdddeb],
    [1, 0, 0x344458],
  ];
  const rows = 64;
  let tipX = 0;
  for (const side of [-1, 1])
    for (let j = 0; j < facets.length - 1; j++) {
      for (let i = 0; i <= rows; i++) {
        const u = i / rows,
          y = 202 + 1369 * u;
        const nose = Math.max(0, (u - 0.86) / 0.14);
        const back = 56 + 184 * u * u - 15 * u;
        const width = (114 - 38 * u) * (1 - Math.pow(nose, 1.62));
        if (i === rows) tipX = back;
        const a = p.length / 3;
        for (const [v, z, c] of [facets[j], facets[j + 1]]) {
          p.push(back - width * (1 - v), y, side * z * (1 - 0.36 * u) * (1 - nose * nose));
          uv.push(v, u);
          const col = new T.Color(c);
          colors.push(col.r, col.g, col.b);
        }
        if (i > 0) {
          if (side > 0) idx.push(a - 2, a - 1, a, a, a - 1, a + 1);
          else idx.push(a - 2, a, a - 1, a, a + 1, a - 1);
        }
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const blade = new T.Mesh(geo, steel);
  blade.name = 'wezaemon-katana';
  parent.add(blade);
  const tip = new T.Object3D(),
    guard = new T.Object3D();
  tip.position.set(tipX, 1571, 0);
  guard.position.set(0, 202, 0);
  parent.add(guard, tip);
  return {
    tip,
    guard,
    update(clock: number, power: number, hot: boolean, dark = false) {
      time.value = clock;
      energy.value = power;
      tint.value.setHex(dark ? 0xb955ff : hot ? 0xff491e : 0x36eaff);
    },
  };
}
