import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { state } from './state';
import { strikeMaterials } from './strike-materials';
import flowNoise from './shaders/psrdnoise2.glsl?raw';
import { specialGeometry, type RibbonId } from './special-geometry';
import { addVfxProp } from './vfx-art';

const palette: Record<RibbonId, [number, number, number]> = {
  siega: [0x005056,0x11e694,0xffec88],
  gemelos: [0x8b0028,0xff4818,0xfff7a4],
  leviatan: [0x1038b8,0x04ccd2,0xceffef],
  juicio: [0x5105c3,0xf544fc,0xfff6c2],
  catedral: [0x242998,0x589aff,0xbcffff],
  guadanas: [0x075348,0x2cd798,0xebffb2],
  aliento: [0x78002b,0xff4510,0xffec8c],
  geiser: [0x073eab,0x00d5ed,0xf0ffff],
  cadena: [0x3709c1,0x934aff,0xfbfcff],
  prision: [0x112387,0x60adff,0xd5ffff],
  fenix: [0xbd061b,0xff7c08,0xffffb8],
  caldera: [0x540016,0xff3008,0xffdc50],
  corona: [0x1247b8,0x12d3c7,0xe1fffd],
  solNegro: [0x23006c,0xaf41ff,0xffdbaf],
  espectros: [0x180578,0x229aff,0x90fff9],
  feijian: [0x035451,0x0de89b,0xeaffee],
  sutras: [0xac4208,0xffac30,0xfffccc],
  iai: [0x4434b0,0x51a6ff,0xfff8b7],
  viento: [0x116553,0x4ae78a,0xeaffc7],
  fuego: [0xa10d21, 0xff640e, 0xfff397],
  agua: [0x0756c5, 0x28d7ed, 0xecfffc],
  campana: [0xb7521c, 0xffad37, 0xfff7bc],
  petalos: [0xbb136a, 0xff669f, 0xffeddc],
  palma: [0xb9490a, 0xffbb42, 0xfff9cc],
  rueda: [0xaa3110, 0xff9335, 0xfff3af],
  tornado: [0x085775, 0x31dcbf, 0xc2fff7],
  cuatroLlamas: [0x970424, 0xff4200, 0xffe27c],
  flechas: [0xb12459, 0xff7893, 0xffebaf],
  rayo: [0x4e26af, 0x6388ff, 0xd7fcff],
  tajos: [0x244bc5, 0x84dafa, 0xffffff],
  meteoro: [0x930f09, 0xff5806, 0xffec7b],
  hielo: [0x374ecb, 0x5ad8ff, 0xebffff],
  tierra: [0x9e2e0f, 0xff9121, 0xfff3ae],
};

const vertexShader = `
  attribute float phase;
  uniform float age, wing;
  varying vec2 path;
  varying float seed;
  void main() {
    path = uv;
    seed = phase;
    vec3 p = position;
    // Flex the outer flight feathers later than the shoulders.
    p.y += wing * .44 * abs(p.x) * sin(age*9. - abs(p.x)*.46);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`;

const fragmentShader = `
  varying vec2 path;
  varying float seed;
  uniform vec3 shade, body, light;
  uniform float age, opacity;
  ${flowNoise}
  void main() {
    // The analytic gradient bends the fine fibres along the larger eddies.
    vec2 grad;
    vec2 p = vec2(path.x*5. - age*(2.7+seed), path.y*.74+seed*37.);
    float field = psrdnoise(p, vec2(0.), age*2.4, grad);
    float side = path.y + .26*field;
    float thread = abs(sin(12.*side + grad.y*.46 - age*3.));
    float vein = 1.-smoothstep(.04,.34,thread);
    float spine = exp(-side*side*39.);
    float rim = exp(-64.*pow(abs(abs(side)-.74),2.));
    float wave = .5+.5*cos(12.*path.x-7.*age+seed*32.);
    float heat = clamp(.52+.34*field+.25*wave-.45*abs(side)+vein*.32,0.,1.);
    vec3 color = mix(shade,body,heat);
    color = mix(color, light, clamp(spine+.67*vein*wave+rim*.78,0.,1.));
    float alpha = (1.-smoothstep(.66,1.05,abs(path.y)-field*.12)) *
      (.51+.2*heat+.44*spine+.3*vein+.31*rim) * smoothstep(0.,.055,min(path.x,1.-path.x));
    gl_FragColor = vec4(color, clamp(alpha * opacity, 0., 1.));
    #include <colorspace_fragment>
  }`;

const pool = strikeMaterials(10);
export function makeRibbon(id: RibbonId) {
  const [shade, body, light] = palette[id].map(c => ({ value: new THREE.Color(c) }));
  const uniforms = { age: { value: 0 }, opacity: { value: 0 }, wing: { value: Number(id === 'fenix') }, shade, body, light };
  const material = pool.take(uniforms, () => tagMat(new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    uniforms,
  }), CLS.fx));
  const mesh = new THREE.Mesh(specialGeometry(id), material);
  mesh.name = 'art-' + id;
  mesh.renderOrder = 4;
  return markCombatFx(mesh);
}

type Ribbon = ReturnType<typeof makeRibbon>;
export const releaseRibbon = (mesh: Ribbon) => pool.release(mesh.material);
export function paintRibbon(mesh: Ribbon, age: number, strength: number) {
  const u = mesh.material.uniforms;
  u.age.value = age;
  u.opacity.value = strength * (state.viewMode === 'hybrid' ? .57 : 1);
}

export function ribbons(id: RibbonId, at: THREE.Vector3, life: number,
  move: (mesh: Ribbon, fraction: number, age: number) => void) {
  const mesh = makeRibbon(id);
  mesh.position.copy(at);
  function draw(age: number) {
    const t = Math.min(1, age/life);
    paintRibbon(mesh, age, Math.min(1, age/.055, (1-t)*3.6));
    move(mesh, t, age);
  }
  draw(0);
  addVfxProp(mesh, [], life, p => draw(p.t)).cleanup = () => releaseRibbon(mesh);
}
