import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { surfaceMaterial } from './surfaces';

const time = { value: 0 };
export function updateMinerals(t: number) { time.value = t; }

const mineralNoise = /* glsl */`
  float hash(vec2 p) {
    vec3 p3 = fract(p.xyx * vec3(.1031, .103, .0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
               mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
  }
`;

// Opaque facets with view-dependent depth. The internal fracture moves behind the
// polished face as the camera turns, without a transmission pass per shard.
function quartz(cyan: boolean) {
  return tagMat(new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time,
      deep: { value: new THREE.Color(cyan ? 0x082d55 : 0x261441) },
      heart: { value: new THREE.Color(cyan ? 0x12ced2 : 0x9346ed) },
      glint: { value: new THREE.Color(cyan ? 0xaffff0 : 0xffcff9) } },
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec2 facet;
      varying vec4 vFace;
      varying vec3 vEye, vNormal;
      void main(){
        vFace = vec4(uv, facet);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        vEye = -mvPosition.xyz;
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 deep, heart, glint;
      varying vec4 vFace;
      varying vec3 vEye, vNormal;
      ${mineralNoise}
      void main(){
        vec3 n = normalize(vNormal), eye = normalize(vEye);
        float h = vFace.y, seed = vFace.w;
        float facing = clamp(dot(eye,n), 0., 1.);
        float fresnel = pow(1. - facing, 3.);
        float facetLight = .5 + .5 * dot(n, normalize(vec3(.5,.7,.4)));
        vec2 p = vFace.xy + .19 * (eye.xy - n.xy * facing) + seed;
        float clouds = noise2(p * vec2(3.,7.)) * .65 + noise2(p * vec2(7.,21.)) * .35;
        float vein = abs(fract(3.6*p.y - p.x*.51 + .82*clouds) - .5);
        float faults = (1.-smoothstep(.002,.022+fwidth(vein),vein)) * smoothstep(.4,.75,clouds);
        float grain = noise2(p*vec2(51.,3.)) - .5;
        float glow = smoothstep(.04,.86,h + .19*(clouds-.5));
        vec3 c = mix(deep*.37, deep + heart * (.11 + .78*glow), smoothstep(.02,.46,h));
        c *= (.25 + facetLight*1.25) * (.54 + .63*clouds + .27*grain);
        float line = min(min(vFace.x,1.-vFace.x), min(vFace.z,1.-vFace.z)*2.);
        float aa = max(.001, fwidth(line));
        float rim = (1.-smoothstep(.0,.014+aa,line)) * min(1.,.046/aa);
        float sweep = pow(max(0.,sin(8.*h-uTime*.76+seed)), 18.);
        float shine = pow(max(0.,dot(reflect(-eye,n),normalize(vec3(.3,.8,.46)))), 18.);
        c += glint * (.18*faults + .45*fresnel + 1.1*shine + rim*(.21+.42*sweep)) * smoothstep(.08,.52,h);
        c += glint * smoothstep(.78,1.,h) * (.14 + .75*facetLight);
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  }), CLS.light);
}

const aqua = quartz(true), amethyst = quartz(false);
export const basaltRock = tagMat(surfaceMaterial(M(0x505165, { roughness: .77 }), 'flagstone'), CLS.ground);

export function mineralCluster(x: number, z: number, cyan: boolean) {
  const rand = seeded(Math.round(x * 753 + z * 271)), tau = Math.PI * 2;
  const g = new THREE.Group(), rocks: THREE.BufferGeometry[] = [];
  const vertices: number[] = [], uv: number[] = [], facet: number[] = [];
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4, d = j === 0 ? 0 : .44 + .53 * rand(), r = j === 0 ? .94 : .17 + rand() * .37;
    rocks.push(new THREE.DodecahedronGeometry(r).scale(1, .45 + .39 * rand(), .81)
      .rotateY(a).rotateZ(rand() * .41).translate(Math.cos(a) * d, .03, Math.sin(a) * d));
  }
  g.add(new THREE.Mesh(mergeGeometries(rocks), basaltRock));
  for (const rock of rocks) rock.dispose();

  // Six uneven prism faces, oblique shoulders and a truncated crown on each growth.
  for (let j = 0; j < 13; j++) {
    const angle = j * 2.4 + rand() * .36, d = j === 0 ? 0 : j < 6 ? .36 : .63;
    const h = j === 0 ? 2.52 + rand() * .44 : j < 6 ? 1.12 + rand() * .95 : .44 + rand() * .68;
    const r = h * (.104 + rand() * .081), lean = j === 0 ? .04 + rand() * .18 : .10 + rand() * .65;
    const turn = rand() * tau, skew = rand() * .18 - .09;
    const shoulder = .68 + rand() * .13;
    const axis = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
    const root = new THREE.Vector3(d * Math.cos(angle), .09, d * Math.sin(angle));
    const rings = [[0, .69], [.29, 1], [shoulder, .87], [.94, .39], [1, .095]].map(([t, width], k) =>
      Array.from({ length: 6 }, (_, i) => {
        const a = turn + tau * i / 6, b = t + (k === 2 ? rand() * .13 - .06 : 0);
        const u = r * (Math.cos(a) * width + skew * b), v = r * Math.sin(a) * width;
        return new THREE.Vector3(u, h * b, v).applyAxisAngle(axis, lean).add(root);
      }));
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6, seed = rand() * 24;
      function vertex(k: number, right: number, top: number) {
        const p = rings[k][right ? next : i];
        vertices.push(p.x, p.y, p.z); uv.push(right, Math.min(1, p.y / h)); facet.push(top, seed);
      }
      for (let k = 0; k < rings.length - 1; k++) {
        vertex(k,0,0); vertex(k+1,0,1); vertex(k,1,0);
        vertex(k,1,0); vertex(k+1,0,1); vertex(k+1,1,1);
      }
      if (i > 0 && i < 5) {
        vertex(4,0,0);
        vertices.push(...rings[4][0].toArray()); uv.push(.5,1); facet.push(1,seed);
        vertex(4,1,0);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('facet', new THREE.Float32BufferAttribute(facet,2));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, cyan ? aqua : amethyst));
  return g;
}

export const mineralPool = tagMat(new THREE.ShaderMaterial({
  fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time },
  vertexShader: /* glsl */`
    #include <fog_pars_vertex>
    varying vec2 vP;
    void main(){
      vP = uv*2.-1.;
      vec4 mvPosition = modelViewMatrix * vec4(position,1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    #include <fog_pars_fragment>
    varying vec2 vP;
    uniform float uTime;
    ${mineralNoise}
    void main(){
      vec2 p = vP;
      float t = uTime*.24;
      float waves = noise2(p*9.+t) + .33*noise2(p*21.-t);
      float r = length(p) + .095*(noise2(p*6.)-.5) + .024*waves;
      if(r>1.) discard;
      float ripple = sin(42.*r + waves*1.9 - t*7.);
      float caustic = 1.-smoothstep(.01,.09,abs(waves-.58));
      vec3 c = mix(vec3(.004,.04,.086),vec3(.02,.44,.49),smoothstep(.28,.97,r));
      c += vec3(.23,.85,.89)*(.09*caustic+.055*waves+.13*pow(.5+.5*ripple,8.));
      c *= 1.-.88*smoothstep(.93,1.,r);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`
}), CLS.water);
