// Campfires: a ring of sooty stones, a bed of embers that breathes, logs leaning into a teepee whose
// tips burn, a crown of flame tongues that lick and break off at the top, sparks popping out of the
// fire and a thin smoke drifting away with the wind. Everything moves in the shaders (one shared
// clock, wind.uTime), so a hundred fires cost no CPU at all.
import * as THREE from 'three';
import { M, CLS, tagMat } from './materials';
import { surfaceMaterial, surfaceNoise } from './surfaces';
import { wind } from './nature';
import { groundY } from './terrain';
import { addCollider } from './physics';
import { addLight } from './lights';

const TAU = Math.PI * 2;

// shared GLSL: cheap value noise + the wind direction used by the grass (nature.ts)
const NOISE = /* glsl */`
float fHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float fNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec2 fWind(float t) { float a = 0.34 + 0.32 * sin(t * 0.045) + 0.12 * sin(t * 0.11 + 1.3); return vec2(cos(a), sin(a)); }
`;

// Sample a turbulent plume on parallel slices, back to front in one draw.
// Depth testing each sample lets the fire wrap around individual pieces of wood.
const plume = (() => {
  const layers=16, p:number[]=[], indices:number[]=[];
  for(let i=0;i<layers;i++){
    const z=((i+.5)/layers-.5)*2.52;
    p.push(-1.16,-1.35,z, 1.16,-1.35,z, 1.16,1.35,z, -1.16,1.35,z);
    const k=i*4; indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setIndex(indices);
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.28,0),2.3);
  return geo;
})();

const flameMat = tagMat(new THREE.ShaderMaterial({
  transparent:true, depthWrite:false,
  uniforms: { uTime:wind.uTime, tile:{value:surfaceNoise()} },
  vertexShader: /* glsl */`
    varying vec3 vLocal;
    varying float vPhase;
    void main(){
      float scale=length(modelMatrix[0].xyz);
      vec3 center=vec3(0.,1.26,0.);
      vLocal=center + (position*mat3(modelViewMatrix))/scale;
      vPhase=dot(modelMatrix[3].xz,vec2(.37,.61));
      vec4 mv=modelViewMatrix*vec4(center,1.);
      mv.xyz+=position*scale;
      gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime;
    uniform sampler2D tile;
    varying vec3 vLocal;
    varying float vPhase;
    ${NOISE}
    void main(){
      float y=vLocal.y;
      if(y<.07 || y>2.57)discard;
      float t=uTime, ph=vPhase, h=y*.45;
      vec2 p=vLocal.xz-fWind(t)*(.28*h*h);
      p+=.085*h*vec2(sin(y*5.-t*5.6+ph),cos(y*6.-t*6.3+ph));
      if(dot(p,p)>.85)discard;
      // Large rolling eddies distort a faster second layer of detached wisps.
      vec2 flow=vec2(y*.102-t*.183,y*.138-t*.205);
      vec2 a=vec2(texture2D(tile,p*.245+flow+fract(ph)).r,
                  texture2D(tile,p.yx*.271-flow*.81).r);
      vec2 q=p+(a-.5)*(.35+.32*h);
      float n=texture2D(tile,q*.37+flow*1.5).r;
      float grain=texture2D(tile,q*.19-flow*.87).g;
      // Thin sheets split off on the downwind side of each burning log.
      float curl=texture2D(tile,vec2(q.x-q.y*.58,y*.14-t*.36)+.14*a).r;
      float width=.606-.532*h+.034*sin(8.3*t+ph)+.027*sin(3.1*t+ph);
      width+=.29*(curl-.48)+.087*sin(31.*q.x+11.*q.y+5.*y-6.*t);
      float heat=width-length(q)+.44*(n-.47)+.24*(grain-.5)+.12*(a.x-.5);
      float density=smoothstep(-.044,.075,heat)*smoothstep(.07,.22,y)*(1.-smoothstep(.85,1.15,h));
      float haze=exp(-5.*length(p))*(1.-smoothstep(.2,1.,h));
      float k=clamp(heat*1.83+.21-.21*h,0.,1.);
      vec3 fire=mix(vec3(1.04,.036,.002),vec3(5.5,.53,.009),smoothstep(.04,.57,k));
      fire+=vec3(3.5,3.3,.55)*smoothstep(.47,1.,k);
      float alpha=density*(.32+.48*k)+.052*haze;
      gl_FragColor=vec4(fire,alpha);
    }`
}),CLS.light);

// ------------------------------------------------------------ ember bed: ash with live coals that breathe
const bedMat = (() => {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = wind.uTime;
    sh.vertexShader = 'varying vec2 vUv2; varying vec2 vO;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vUv2 = position.xy; vO = modelMatrix[3].xz;`);
    sh.fragmentShader = `uniform float uTime; varying vec2 vUv2; varying vec2 vO;\n${NOISE}` + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        float r = length(vUv2);
        vec2 p = vUv2 * 6.0 + vO;
        float coal = fNoise(p) * 0.6 + fNoise(p * 2.3 + 7.0) * 0.4;
        float breathe = 0.55 + 0.45 * fNoise(vec2(uTime * 1.7, 0.0) + p * 0.35);
        float hot = smoothstep(0.42, 0.8, coal) * (1.0 - smoothstep(0.35, 1.0, r)) * breathe;
        vec3 ash = mix(vec3(0.05, 0.045, 0.045), vec3(0.17, 0.15, 0.14), smoothstep(0.55, 1.0, r) * fNoise(p * 3.0));
        diffuseColor.rgb = ash + vec3(1.9, 0.6, 0.12) * hot * hot * 1.6 + vec3(0.35, 0.08, 0.0) * (1.0 - r) * breathe;
      `);
  };
  m.customProgramCacheKey = () => 'campfire-bed';
  return tagMat(m, CLS.light);
})();

// ------------------------------------------------------------ logs: wood that chars and glows towards the burning end
const logMat = (() => {
  const m = M(0x63361e, { roughness: 1, flatShading: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = wind.uTime;
    sh.vertexShader = 'varying vec3 vLp; varying vec3 vO;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLp = position; vO = modelMatrix[3].xyz;`);
    sh.fragmentShader = `uniform float uTime; varying vec3 vLp; varying vec3 vO;\n${NOISE}` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bark = fNoise(vec2(atan(vLp.z, vLp.x) * 16., vLp.y * 4.9) + vO.xz);
        diffuseColor.rgb *= 0.17 + bark * 1.29;
        if (vLp.y < -0.499) diffuseColor.rgb = vec3(0.39,0.18,0.061) * (0.8 + 0.18 * sin(length(vLp.xz)*62.0));
        float burnt = smoothstep(-0.28, 0.27, vLp.y + 0.11 * bark);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.016, 0.018), burnt);`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        {
          vec2 fibre = vec2(atan(vLp.z, vLp.x)*6.,vLp.y*6.) + vO.xz*3.;
          float crack = fNoise(fibre) * .75 + fNoise(fibre*vec2(3.,5.))*.25;
          float seam = (1.-smoothstep(.012,.068,abs(crack-.46))) * smoothstep(-.21,.32,vLp.y);
          float glow = smoothstep(0.15, 0.5, vLp.y) * smoothstep(0.45, 0.75, crack);
          float pulse = 0.6 + 0.4 * fNoise(vec2(uTime * 2.3 + vO.x, vLp.y * 4.0));
          totalEmissiveRadiance += vec3(2.6, .26, .009) * (glow + seam) * pulse + vec3(0.5, 0.1, 0.0) * smoothstep(0.38, 0.5, vLp.y) * pulse;
        }`);
  };
  m.customProgramCacheKey = () => 'campfire-log';
  return tagMat(m, CLS.wood);
})();
const LOG = new THREE.CylinderGeometry(0.5, 0.5, 1, 7);
const STONE = (() => {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x * (1 - y * 0.32), Math.min(y, 0.33 + x * 0.24 - z * 0.13), z + 0.13 * x);
  }
  g.computeVertexNormals();
  return g;
})();
const stoneMat = tagMat(surfaceMaterial(M(0xffffff, { roughness: .94, flatShading: true }), 'ruinStone'), CLS.ground);
const coalMat = tagMat(M(0x271917, {emissive: 0xff3103, emissiveIntensity: .39, flatShading: true}), CLS.light);
const earthMat = M(0xffffff, {vertexColors: true, roughness: 1, transparent: true, depthWrite: false});
earthMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = wind.uTime;
  sh.vertexShader = 'varying vec2 vSoil;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvSoil = position.xz;');
  sh.fragmentShader = 'uniform float uTime; varying vec2 vSoil;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float ash = fNoise(vSoil * 4.2) * .34 + fNoise(vSoil * 29.0) * .28 + fNoise(vSoil * 103.) * .38;
    diffuseColor.rgb *= 0.19 + ash * ash * 1.35;
    float radius = length(vSoil);
    float pulse = .84 + .12*sin(8.3*uTime) + .10*sin(3.1*uTime);
    float shadow = pow(abs(sin(atan(vSoil.y,vSoil.x)*7. + .27*sin(uTime*6.))),4.);
    totalEmissiveRadiance += vec3(1.,.216,.02)*pulse*(.26+.58*shadow)*ash*(1.-smoothstep(.72,2.26,radius));
    diffuseColor.a = 1.0 - smoothstep(1.26, 2.18, radius + (ash - 0.5) * 0.61);
  `);
};
earthMat.customProgramCacheKey = () => 'campfire-soil';
tagMat(earthMat, CLS.ground);

// A bank of scorched earth connects the level hearth to the hillside. Scatter
// small chips of stone outside the ring and glowing charcoal inside it.
function hearth(f: THREE.Group, wx: number, wy: number, wz: number, k: number, r: () => number) {
  const height = (x: number, z: number) => (groundY(wx + x * k, wz + z * k) - wy - 0.045) / k;
  const cuts = 28, soil = new THREE.RingGeometry(0.69, 2.5, cuts, 5).rotateX(-Math.PI / 2);
  const pos = soil.attributes.position, colors: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const row = Math.floor(i / (cuts + 1)), a = (i % (cuts + 1)) * TAU / cuts;
    const radius = 0.69 + row * (0.36 + 0.056 * Math.sin(5 * a + wx) + 0.046 * Math.cos(9 * a + wz));
    const x = Math.cos(a) * radius, z = -Math.sin(a) * radius;
    const y = THREE.MathUtils.lerp(0.022, height(x, z), Math.min(1, row * 0.28));
    pos.setXYZ(i, x, y + (row === 5 ? -0.19 : row * 0.017), z);
    const c = new THREE.Color(row < 2 ? 0x352926 : row < 4 ? 0x674836 : 0x826849).multiplyScalar(0.63 + r() * 0.51);
    colors.push(c.r, c.g, c.b);
  }
  soil.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  soil.computeVertexNormals();
  const ash = new THREE.Mesh(soil, earthMat);
  ash.renderOrder = -1; ash.userData.noShadow = true; f.add(ash);
  const ring = 14, rocks = new THREE.InstancedMesh(STONE, stoneMat, ring + 26);
  const coal = new THREE.InstancedMesh(STONE, coalMat, 24), t = new THREE.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const large = i < ring, a = large ? (i + 0.13 * r()) * TAU / ring : r() * TAU;
    const d = large ? 0.99 + r() * 0.1 : 1.29 + r() * 0.59;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, size = large ? 0.44 + r() * 0.14 : 0.05 + r() * 0.16;
    t.position.set(x, large ? 0.018 + height(x, z) * 0.39 : 0.051 + height(x, z) * 0.7, z);
    t.scale.set(size * 0.87, size * (large ? 0.87 + r() * 0.42 : 0.67), size);
    t.rotation.set(r() * 0.42, -a, r() * 0.39); t.updateMatrix();
    rocks.setMatrixAt(i, t.matrix);
    rocks.setColorAt(i, new THREE.Color(i % 3 ? 0x636065 : 0x423c3a).multiplyScalar(0.55 + r() * 0.63));
  }
  for (let i = 0; i < coal.count; i++) {
    const a = r() * TAU, d = 0.28 + r() * 0.51;
    t.position.set(Math.cos(a) * d, 0.062, Math.sin(a) * d);
    t.rotation.set(a, i, 0.14); t.scale.set(0.1 + r() * 0.14, 0.09, 0.11); t.updateMatrix();
    coal.setMatrixAt(i, t.matrix);
  }
  coal.userData.noShadow = true; f.add(rocks, coal);
}

// ------------------------------------------------------------ sparks and smoke: points that live in the vertex shader
function particleMat(kind: 'spark' | 'smoke') {
  const spark = kind === 'spark';
  const m = new THREE.PointsMaterial({ color: 0xffffff, size: spark ? .115 : 1.42, fog: !spark, transparent: true,
    depthWrite: false, blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = wind.uTime;
    sh.vertexShader = `uniform float uTime; attribute vec3 aSeed; varying float vLife; varying float vAlive;\n${NOISE}` + sh.vertexShader
      .replace('#include <begin_vertex>', spark ? /* glsl */`
        // each spark: shot up from the coals, slows down, drifts with the wind and dies (some cycles skip: the fire pops)
        float sp = 0.55 + aSeed.y * 0.5, cyc = uTime * sp + aSeed.x * 17.0, life = fract(cyc);
        vLife = life; vAlive = step(0.26, fHash(vec2(floor(cyc), aSeed.z * 31.0)));
        float a = aSeed.z * 6.2832, up = (1.0 - (1.0 - life) * (1.0 - life)) * (1.1 + aSeed.y * 2.16);
        vec3 transformed = vec3(cos(a) * (0.19 + life * 0.91 * aSeed.x), 0.3 + up, sin(a) * (0.19 + life * 0.91 * aSeed.x));
        transformed.x += sin(uTime * 6.0 + aSeed.z * 40.0) * 0.12 * life;
        transformed.z += cos(uTime * 5.0 + aSeed.x * 40.0) * 0.12 * life;
        transformed.xz += fWind(uTime) * life * life * 1.2;
      ` : /* glsl */`
        // smoke: slow, widening, bending away with the wind
        float cyc = uTime * (0.12 + aSeed.y * 0.06) + aSeed.x * 9.0, life = fract(cyc);
        vLife = life; vAlive = 1.0;
        float a = aSeed.z * 6.2832;
        vec3 transformed = vec3(cos(a) * 0.2, 1.5 + life * 5.5, sin(a) * 0.2);
        transformed.xz += vec2(cos(a), sin(a)) * life * 0.9 + fWind(uTime) * life * life * 3.5;
        transformed.x += sin(uTime * 0.7 + aSeed.z * 20.0) * 0.4 * life;
      `)
      .replace('gl_PointSize = size;', spark ? 'gl_PointSize = size * (1.3 - vLife * .59) * (.57+.81*aSeed.x);' : 'gl_PointSize = size * (0.5 + vLife * 1.6);');
    sh.fragmentShader = 'varying float vLife; varying float vAlive;\n' + sh.fragmentShader.replace('#include <color_fragment>', spark ? /* glsl */`
        if (vAlive < 0.5) discard;
        diffuseColor.a = (1.0 - smoothstep(0.09, 0.49, length((gl_PointCoord - 0.5 + vec2((gl_PointCoord.y-.5)*(.45*vLife-.07),0.)) * vec2(2.6, 1.0)))) * (1.0 - smoothstep(0.61, 0.93, vLife));
        diffuseColor.rgb = mix(vec3(9., 4.9, .84), vec3(4.6, .68, .043), smoothstep(0.1, 0.85, vLife)) * (1.0 - vLife * 0.6);
      ` : /* glsl */`
        float fade = smoothstep(0.0, 0.15, vLife) * (1.0 - smoothstep(0.46, 1.0, vLife));
        diffuseColor.a = 0.112 * fade * (1.0 - smoothstep(0.04, 0.5, length(gl_PointCoord - 0.5)));
        diffuseColor.rgb = vec3(0.13, 0.12, 0.13);
      `);
  };
  m.customProgramCacheKey = () => 'campfire-' + kind;
  return tagMat(m, spark ? CLS.light : CLS.ground);
}
const sparkMat = particleMat('spark'), smokeMat = particleMat('smoke');
function particles(n: number, mat: THREE.PointsMaterial, seed: number, radius: number) {
  const geo = new THREE.BufferGeometry(), s = new Float32Array(n * 3);
  let h = seed * 9301 + 49297;
  const r = () => ((h = (h * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n * 3; i++) s[i] = r();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(s, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, radius * 0.5, 0), radius);
  const p = new THREE.Points(geo, mat); p.castShadow = false; p.renderOrder = mat === sparkMat ? 3 : 0;
  return p;
}

// ------------------------------------------------------------ the whole fire
/** a campfire at local (0, 0, 0) of group g, which stands at world (wx, wy, wz); k scales it */
export function campfire(g: THREE.Object3D, wx: number, wy: number, wz: number, k = 1, color = 0xff6a20) {
  const f = new THREE.Group(); f.name = 'campfire'; f.scale.setScalar(k); g.add(f);
  const seed = Math.abs(Math.floor(wx * 13.7 + wz * 7.3)) % 1000;
  let h = seed + 1; const r = () => ((h = (h * 16807) % 2147483647) / 2147483647);
  hearth(f, wx, wy, wz, k, r);
  // ash and coals
  const bed = new THREE.Mesh(new THREE.CircleGeometry(0.92, 20), bedMat);
  bed.rotation.x = -Math.PI / 2; bed.position.y = 0.045; bed.userData.noShadow = true; f.add(bed);
  // a teepee of logs leaning into the flames (local +y of each log is its burning end) and two lying across
  const T = 6;
  for (let i = 0; i < T; i++) {
    const a = (i / T) * TAU + r() * 0.3, len = 1.02 + r() * 0.25, tilt = 0.67 + r() * 0.19;
    const log = new THREE.Mesh(LOG, logMat);
    log.scale.set(0.19 + r() * 0.05, len, 0.19 + r() * 0.05);
    const dir = new THREE.Vector3(-Math.cos(a) * Math.sin(tilt), Math.cos(tilt), -Math.sin(a) * Math.sin(tilt));
    log.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    log.position.set(Math.cos(a) * 0.69, 0.095, Math.sin(a) * 0.69).addScaledVector(dir, len / 2);
    log.castShadow = true; f.add(log);
  }
  for (let i = 0; i < 2; i++) {
    const a = r() * TAU, log = new THREE.Mesh(LOG, logMat);
    log.scale.set(0.15, 1.5, 0.15); log.rotation.order = 'YXZ';
    log.rotation.set(Math.PI / 2 - 0.08, a, 0);
    log.position.set(0, 0.1 + i * 0.12, 0); f.add(log);
  }
  addFlames(f, seed);
  addCollider({ x: wx, z: wz, r: 1.25 * k });
  addLight({ x: wx, y: wy + 1.04 * k, z: wz, color, intensity: 36 * k, distance: 14, decay: 1.65, flicker: 1 });
  return f;
}

/** A free-standing plume for hearths and raised braziers. */
export function addFlames(f: THREE.Group, seed: number) {
  const flame = new THREE.Mesh(plume, flameMat);
  flame.userData.noShadow = true; flame.renderOrder = 2;
  f.add(flame, particles(114, sparkMat, seed, 4));
  f.add(particles(22, smokeMat, seed + 7, 9));
}
