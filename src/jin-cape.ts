import * as T from 'three';
import { CAPES, capeById } from './jin-gear';

const maps = new Map<string, T.CanvasTexture>();
let fabric: T.MeshStandardMaterial | undefined;

// The full emblem is woven into the UVs, including the narrow stitch inside the border.
function weave(cape: typeof CAPES[number]) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const c = canvas.getContext('2d')!;
  const dye = c.createLinearGradient(0, 0, 0, 768);
  dye.addColorStop(0, cape.top);
  dye.addColorStop(1, cape.hem);
  c.fillStyle = dye;
  c.fillRect(0, 0, 512, 768);
  for (let x = 0; x < 512; x++) {
    c.fillStyle = 'rgba(0,0,0,' + (.095 + .09 * Math.cos(x * .091)) + ')';
    c.fillRect(x, 0, 1, 768);
  }
  c.strokeStyle = c.fillStyle = cape.thread;
  c.globalAlpha = .68;
  c.lineWidth = 4;
  c.strokeRect(10, -30, 492, 786);
  c.setLineDash([4, 5]);
  c.lineWidth = 2;
  c.strokeRect(20, -30, 472, 776);
  c.setLineDash([]);
  c.translate(256, 210);
  for (const side of [1, -1]) {
    c.save();
    c.scale(side, 1);
    c.lineWidth = 4;
    c.stroke(new Path2D('M0 -118 L56 -12 L0 111 M0 -88 L40 -12 L0 74'));
    c.fill(new Path2D('M0 -54 L21 -13 L0 39Z M0 138 L8 122 L0 238Z'));
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(0, i * 30);
      c.scale(1 - .14 * i, 1);
      c.fill(new Path2D('M61 -14 Q135 -26 190 -117 Q160 -44 85 -8 L114 -30 L56 0Z'));
      c.restore();
    }
    c.translate(-230, 530);
    c.stroke(new Path2D('M0 -138 L18 -18 L148 0 M0 -63 L52 -35 L26 -15 L0 -63 M48 0 L59 -30 L96 0'));
    c.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function bindCape(material: T.MeshStandardMaterial) {
  fabric = material;
  setCape();
}
export function setCape(id?: string) {
  if (!fabric) return;
  const cape = capeById(id);
  if (!maps.has(cape.id)) maps.set(cape.id, weave(cape));
  fabric.map = maps.get(cape.id)!;
}
