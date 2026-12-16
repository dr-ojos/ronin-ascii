// The albedo and relief share the same tool marks. Generate once, then tint per chest.
import * as THREE from 'three';
import { seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { surfaceNoise } from './surfaces';

function wear(wood: boolean) {
  const n = surfaceNoise().image.width,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!,
    random = seeded(wood ? 731 : 328);
  const field = surfaceNoise().image.data;
  const image = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        stain = field[i] / 255,
        grit = field[i + 1] / 255;
      const grain = field[(x * n + y) * 4 + 2] / 255;
      const v = wood ? -38 + 211 * grain + 124 * stain + 84 * grit : -8 + 178 * stain + 182 * grit;
      const light = v + (random() - 0.5) * 60;
      const oxide = wood ? 0 : THREE.MathUtils.smoothstep(stain * 0.65 + grit * 0.35, 0.51, 0.72);
      image.data[i] = light * (1 - 0.72 * oxide);
      image.data[i + 1] = light * (1 - 0.34 * oxide);
      image.data[i + 2] = light * (1 - 0.25 * oxide);
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  // Fine fibres, splinters, hammer pits and pairs of bright/dark lips on deep scores.
  for (let i = 0; i < (wood ? 3900 : 1850); i++) {
    const x = random() * n,
      y = random() * n,
      deep = i % 21 === 0;
    const len = wood ? 8 + random() * 145 : random() ** 5 * 65 + 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wood ? (random() - 0.5) * 0.07 : random() * 6.28);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let j = 1; j <= 5; j++) ctx.lineTo((len * j) / 5, (random() - 0.5) * (deep ? 5 : 1.3));
    ctx.lineWidth = deep ? 2.6 : 0.92;
    ctx.strokeStyle = deep ? '#190f0bbd' : '#12080954';
    ctx.stroke();
    ctx.translate(0, deep ? 1.6 : 0.8);
    ctx.strokeStyle = deep ? '#fff0c594' : '#fff5d553';
    ctx.stroke();
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

let timber: THREE.Texture | undefined, metal: THREE.Texture | undefined;
export function agedOak(tint: number) {
  const map = (timber ??= wear(true));
  const mat = M(tint, {
    map,
    bumpMap: map,
    bumpScale: 0.004,
    roughness: 0.78,
    emissive: tint,
    emissiveIntensity: 0.145,
    emissiveMap: map
  });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      // Old paint has lifted along the grain, exposing raw oak.
      float bare = smoothstep(.64,.95,sampledDiffuseColor.r);
      diffuseColor.rgb += vec3(.29,.135,.052)*bare;
      `
    );
  };
  mat.customProgramCacheKey = () => 'chest-oak';
  return tagMat(mat, CLS.wood);
}
export function forged(tint: number, edge = false) {
  const map = (metal ??= wear(false));
  return tagMat(
    M(tint, {
      map,
      bumpMap: map,
      bumpScale: edge ? 0.001 : 0.003,
      roughnessMap: map,
      roughness: edge ? 0.55 : 0.83,
      metalness: 0.43,
      emissive: tint,
      emissiveMap: map,
      emissiveIntensity: edge ? 0.31 : 0.145
    }),
    CLS.wood
  );
}
