import * as THREE from 'three';
import { CLS, tagMat } from './materials';

// Four cutouts in a single atlas. A pale raised vein, darker fold and broken
// wet rim keep the silhouettes readable even against a bright reflection.
function leafAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 4 * 192; canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const shapes = [
    'M95 148 L68 153 L73 145 L36 142 L45 132 L17 110 L38 109 L29 86 L60 100 L54 60 L75 76 L72 46 L83 50 L99 12 L111 53 L123 42 L119 79 L141 60 L132 103 L165 83 L154 108 L177 111 L146 130 L153 140 L115 143 L123 152 Z',
    'M93 153 Q54 131 78 75 Q95 38 125 12 Q113 47 120 72 Q141 128 93 153 Z',
    'M95 153 Q63 147 49 121 L55 119 Q36 95 46 69 L50 74 Q55 49 98 16 Q106 31 131 48 L128 51 Q150 64 147 93 L141 91 Q146 113 127 133 L126 129 Q114 148 95 153 Z',
    'M96 155 C74 134 26 82 64 44 Q78 32 93 55 Q110 28 126 46 C152 77 119 132 96 155 Z'
  ];
  shapes.forEach((path, i) => {
    ctx.save();
    ctx.translate(i * 192, 0);
    const outline = new Path2D(path);
    const wash = ctx.createLinearGradient(60, 30, 119, 159);
    wash.addColorStop(0, '#fff4c9'); wash.addColorStop(.52, '#dfbf96'); wash.addColorStop(1, '#864f37');
    ctx.fillStyle = wash;
    ctx.shadowColor = '#04101ccc'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 4;
    ctx.fill(outline);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#ffebbf85'; ctx.lineWidth = 2; ctx.stroke(outline);
    if (i !== 3) {
      const spine = new Path2D('M85 174 Q100 151 96 114 Q92 68 99 27');
      ctx.strokeStyle = '#71371f'; ctx.lineWidth = 5; ctx.stroke(spine);
      ctx.strokeStyle = '#fff0bc'; ctx.lineWidth = 2.5; ctx.stroke(spine);
      ctx.clip(outline);
      ctx.fillStyle = '#50200c42'; ctx.fill(new Path2D('M96 159 Q88 88 99 15 H0 V160 Z'));
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffedb7b0';
      for (const side of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const y = 139 - j * 23, reach = (i === 0 ? 69 : 43) - j * 6;
          ctx.beginPath(); ctx.moveTo(96, y);
          ctx.quadraticCurveTo(96 + side * reach * .54, y - 11, 96 + side * reach, y - 40);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function floatingLeaves(count: number) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: leafAtlas(), roughness: .78, transparent: true, depthWrite: false });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vMapUv.x = (vMapUv.x + float(gl_InstanceID % 4)) * .25;');
  };
  mat.customProgramCacheKey = () => 'river-leaves';
  const mesh = new THREE.InstancedMesh(geo, tagMat(mat, CLS.foliageLeaf), count);
  mesh.name = 'river-leaves';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const palette = [
    0xd54a21, 0xb1ae50, 0xf3a53a, 0xe7a4b1,
    0xeb8523, 0xa87e35, 0x9ca447, 0xffcbcb,
    0xb83519, 0xeec463, 0xcc6629, 0xd787a1
  ];
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, color.setHex(palette[i % palette.length]));
  mesh.count = 0;
  return mesh;
}

// Match the diagonal used by ribbon() for every quad, including at bends.
// Interpolating the two outer banks alone would bury leaves on sloping ground.
export function riverSurface(geometry: THREE.BufferGeometry, width: number, columns: number) {
  const vertices = geometry.getAttribute('position'), stride = columns + 1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  return (seg: number, t: number, offset: number, pos: THREE.Vector3, normal: THREE.Vector3) => {
    const u = (.5 + offset / width) * columns, col = Math.floor(u), f = u - col;
    const k = seg * stride + col, upper = f + t > 1;
    a.fromBufferAttribute(vertices, upper ? k + stride + 1 : k);
    b.fromBufferAttribute(vertices, k + 1).sub(a);
    c.fromBufferAttribute(vertices, k + stride).sub(a);
    pos.copy(a).addScaledVector(b, upper ? 1 - t : f).addScaledVector(c, upper ? 1 - f : t);
    normal.crossVectors(b, c).normalize();
    if (upper) normal.negate();
  };
}
