// The edge follows the same curved cross-sections as the metal. Two perpendicular
// pairs of ribbons keep the fire visible when the blade turns edge-on.
import * as T from 'three';
import { CLS, markCombatFx } from './materials';

export function lunarFire(
  section: (t: number) => { m: number; r: number },
  z: (t: number) => number,
  time: T.IUniform<number>, heat: T.IUniform<number>, mixed: T.IUniform<boolean>, left: boolean,
) {
  const positions: number[] = [], uv: number[] = [], index: number[] = [];
  const span = z(1) - z(0);
  const steps = 64;
  for (let face = 0; face < 4; face++) {
    const vertical = face < 2, side = face % 2 ? -1 : 1;
    const start = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, { m, r } = section(t);
      const height = (vertical ? .27 : .17) * Math.sqrt(span) * (side === 1 ? 1 : .74);
      for (const h of [0, 1]) {
        const offset = side * ((vertical ? r * .94 : .009) + height * h);
        positions.push(vertical ? 0 : offset, m + (vertical ? offset : 0), z(t) + h * .12);
        uv.push(t, h + face * 2);
      }
      const j = start + i * 2;
      if (i < steps) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    uniforms: { clock: time, heat, mixed, phase: { value: left ? 4.71 : 0 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying float facing;
      uniform bool mixed;
      void main() {
        #ifdef GLYPHS
          if (!mixed) { gl_Position = vec4(2., 2., 2., 1.); return; }
        #endif
        // Suppress a ribbon as it turns edge-on, before it collapses to a line.
        vec3 axis = uv.y < 3.5 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
        vec3 view = (modelViewMatrix*vec4(position,1.)).xyz;
        vec3 eye = projectionMatrix[3][3] == 1. ? vec3(0.,0.,1.) : normalize(-view);
        facing = smoothstep(.08,.58,abs(dot(normalize(normalMatrix*axis),eye)));
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float facing;
      uniform float clock, heat, phase;
      uniform bool mixed;
      float hash(vec2 p) {
        vec3 a = fract(p.xyx * vec3(.1031, .103, .0973));
        a += dot(a, a.yzx + 33.33);
        return fract((a.x + a.y) * a.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        float face = floor(vUv.y*.5);
        float x = vUv.x, h = vUv.y - 2.*face;
        float t = clock + phase + 2.71*face;
        float end = smoothstep(.01,.14,x) * (1.-smoothstep(.84,1.,x));
        // A slow curling field carries sharper, faster tongues out from the edge.
        float curl = noise(vec2(4.*x-.86*t, 2.7*h-2.35*t))-.5;
        float u = x + h*(.22*curl + .054*sin(14.*x-5.*t-7.*h));
        vec2 p = vec2(12.*u-1.32*t, 1.6*h-2.3*t);
        float n = .62*noise(p) + .26*noise(p*2.2+curl) + .12*noise(p*4.4);
        float rise = h/(.78+.36*heat);
        float flame = 1.33*n - .87*rise - .015 - .26*(1.-end);
        // A dark silhouette and a narrow emissive contour share the same moving boundary.
        float d = flame - .14;
        float aa = clamp(fwidth(d)*.56,.008,.07);
        float ink = smoothstep(-aa,aa,d);
        float neon = 1.-smoothstep(.018,.043+aa,abs(d));
        float halo = exp(-13.*abs(d));
        float fade = facing * end * (1.-smoothstep(.79,1.,h));
        vec3 col = vec3(.0016,.0004,.004) + vec3(.10,0.,.38)*halo + vec3(.17,.002,.72)*neon;
        float alpha = max(ink*.987, halo*.66 + neon*.65)*fade;
        #ifdef GLYPHS
          col = vec3(.118,.0001,.51);
          alpha = neon*fade;
        #else
          if (mixed) col *= .63;
        #endif
        if (alpha < .012) discard;
        gl_FragColor = vec4(col, min(1.,alpha));
        #include <colorspace_fragment>
      }`,
  });
  mat.forceSinglePass = true;
  mat.userData.cls = CLS.fx;
  // The world pass carries the black core. Mixto adds glyphs just along the rim.
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'lycaon-fire';
  mesh.userData.bladeAura = true;
  mesh.renderOrder = 4;
  const rim = mat.clone();
  rim.defines = { GLYPHS: 1 };
  rim.uniforms = mat.uniforms;
  const glyphs = markCombatFx(new T.Mesh(geo, rim));
  glyphs.name = 'lycaon-rim';
  glyphs.userData.bladeAura = true;
  glyphs.renderOrder = 5;
  mesh.add(glyphs);
  return mesh;
}
