import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { state } from './state';
import { surfaceNoise } from './surfaces';
import { specialGeometry, type RibbonId } from './special-geometry';
import { addVfxProp } from './vfx-art';

const palette: Record<RibbonId, [number, number, number]> = {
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
  varying vec2 path;
  varying float seed;
  void main() {
    path = uv;
    seed = phase;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const fragmentShader = `
  varying vec2 path;
  varying float seed;
  uniform vec3 shade, body, light;
  uniform float age, opacity;
  uniform sampler2D grain;
  void main() {
    float t = path.x, side = path.y, flow = t - age * (.85 + .56 * seed);
    vec2 ink = vec2(flow, side * .06 + seed);
    float noise = texture2D(grain, ink).r;
    float streak = texture2D(grain, ink * vec2(1.7, 4.1) + noise * .09).g;
    float spine = abs(side + .12 * sin(t * 15. + seed * 22. - age * 6.) + (noise - .5)*.28);
    float spark = pow(.5 + .5*cos(flow*9. + seed*24.), 6.);
    float rim = 1. - smoothstep(.015, .11, abs(spine - .69));
    float glow = 1. - smoothstep(.02, .18 + .2 * spark, spine);
    vec3 color = mix(shade, body, clamp(1. - spine + streak * .55 - .19, 0., 1.));
    color = mix(color, light, max(glow, rim * (.4 + .6 * spark)));
    float alpha = (1. - smoothstep(.62,1.,abs(side) + .23*(.5-noise))) *
      (.62 + .33*streak + .28*glow) * smoothstep(0., .07, min(t,1.-t));
    gl_FragColor = vec4(color, clamp(alpha * opacity, 0., 1.));
    #include <colorspace_fragment>
  }`;

export function makeRibbon(id: RibbonId) {
  const [shade, body, light] = palette[id].map(c => ({ value: new THREE.Color(c) }));
  const material = tagMat(new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { age: { value: 0 }, opacity: { value: 0 }, grain: { value: surfaceNoise() }, shade, body, light },
  }), CLS.fx);
  const mesh = new THREE.Mesh(specialGeometry(id), material);
  mesh.name = 'art-' + id;
  mesh.renderOrder = 4;
  return markCombatFx(mesh);
}

type Ribbon = ReturnType<typeof makeRibbon>;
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
  addVfxProp(mesh, [mesh.material], life, p => draw(p.t));
}
