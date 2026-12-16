import * as THREE from 'three';
import { asciiGrid, CLS, tagMat } from './materials';
import { surfaceGlyphs } from './surface-glyphs';
import { softBlobTex } from './samurai';

// Simple warnings that follow a moving enemy or contract before a strike.
const disc = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2);
export function warningDisc(color: number) {
  const mat = tagMat(new THREE.MeshBasicMaterial({
    color, alphaMap: softBlobTex(), transparent: true, opacity: 0, depthWrite: false, toneMapped: false
  }), CLS.fx);
  return new THREE.Mesh(disc, mat);
}

// Projected warnings use the terrain pass to keep the gradient below combat bloom.
export function warningMaterial(color: number, startFade: number, endFade: number) {
  return tagMat(new THREE.ShaderMaterial({
    uniforms: {
      uFill: { value: new THREE.Color(color) }, uStart: { value: startFade }, uEnd: { value: endFade },
      uAlpha: { value: 0 }, uProgress: { value: 0 },
      uHybrid: surfaceGlyphs.uActorAscii, uCell: asciiGrid.uCellPx
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uFill;
      uniform float uStart, uEnd, uAlpha, uProgress, uHybrid;
      uniform vec2 uCell;
      varying vec2 vUv;
      void main() {
        float t = vUv.y;
        float mask = 1.0 - smoothstep(0.06, 1.0, abs(vUv.x));
        if (uStart > 0.0) mask *= smoothstep(0.0, uStart, t);
        mask *= 1.0 - smoothstep(uEnd, 1.0, t);
        float sweep = 1.0 - smoothstep(uProgress - 0.24, uProgress + 0.24, t);
        float alpha = uAlpha * mask * (0.065 + 0.095 * sweep);
        // Keep the floor tint continuous under the small ASCII strokes in Mixto.
        if (uHybrid > 0.5) {
          vec2 cell = gl_FragCoord.xy / uCell;
          cell.y += 0.5 * mod(floor(cell.x), 2.0);
          vec2 p = abs(fract(cell) - 0.5) * uCell / (uCell.x * 0.25);
          float plus = 1.0 - smoothstep(0.2, 0.85, min(p.x, p.y));
          alpha *= 0.84 + 0.52 * plus * (1.0 - smoothstep(0.95, 1.9, max(p.x, p.y)));
        }
        gl_FragColor = vec4(uFill, alpha);
      }
    `,
    transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false
  }), CLS.fx);
}
