import * as THREE from 'three';

export const JADE_ORBIT = 1.32;
export const JADE_TAIL = .36;
const STEPS = 32;

// Opposite blades peel away together. Each controls its own arc so even a
// single close target gets a legible fan of six paths before contact.
export function jadeFlight(start: THREE.Vector3, end: THREE.Vector3, slot: number, yaw: number) {
  const pair = slot % 3;
  const mid = start.clone().lerp(end, .5);
  mid.y += 3.5 + pair * 1.25;
  mid.x += Math.cos(yaw) * 3.5;
  mid.z -= Math.sin(yaw) * 3.5;
  const curve = new THREE.QuadraticBezierCurve3(start.clone(), mid, end.clone());
  const duration = .43 + Math.min(16, start.distanceTo(end)) * .026;
  return { curve, duration, delay: pair * .115 };
}

// A tapered central ribbon and two narrow, twisting fibres. One draw call per
// sword, with fixed buffers reused after each cast.
export function jadeRibbon() {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(3*(STEPS+1)*3*3), 3).setUsage(THREE.DynamicDrawUsage);
  const color: number[] = [], indices: number[] = [];
  const tint = new THREE.Color();
  for (let lane = -1; lane <= 1; lane++) {
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      for (let edge = -1; edge <= 1; edge++) {
        const j = color.length / 4;
        tint.setHex(edge ? 0x008069 : lane ? 0x8bffcc : 0x16ffa3);
        color.push(tint.r,tint.g,tint.b, edge ? 0 : (lane ? .79 : .97) * (1-t)**.68);
        if (edge < 1 && i < STEPS) indices.push(j,j+1,j+3, j+1,j+4,j+3);
      }
    }
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,4));
  geometry.setIndex(indices);
  const p = new THREE.Vector3();
  function draw(curve: THREE.QuadraticBezierCurve3, elapsed: number, duration: number, yaw: number) {
    const head = Math.min(1, elapsed/duration), tail = Math.max(0, (elapsed-JADE_TAIL)/duration);
    const fade = Math.min(1, Math.max(0, (duration+JADE_TAIL-elapsed)/JADE_TAIL));
    let j = 0;
    for (let lane = -1; lane <= 1; lane++) {
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS, u = head + (tail-head)*t;
        curve.getPoint(u, p);
        const phase = u*8 + yaw;
        const twist = lane * Math.sin(Math.PI*t) * fade * .24;
        const width = (lane ? .046 : .22) * (1-.85*t) * fade;
        for (let edge = -1; edge <= 1; edge++) {
          positions.setXYZ(j++,p.x+twist*Math.cos(phase),p.y+twist*Math.sin(phase)+edge*width,p.z+edge*width*.62);
        }
      }
    }
    positions.needsUpdate = true;
  }
  return {geometry,draw};
}
