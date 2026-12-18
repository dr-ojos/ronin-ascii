// Adapted from SunneV's Eteru-ThreeJS-VFX, src/packs/spirit/index.js.
// Apache-2.0, see public/licenses/eteru. Modified for shared combat geometry
// with local-space flight, a fixed budget and no editor or timeline dependency.
import * as THREE from 'three';

// Each lane is two vertices wide. Its actual centre and view-space normal
// depend on the current attack, so the same buffer covers any sector.
export function strokeGeometry(steps: number, lanes: number) {
  const vertices: number[] = [], indices: number[] = [];
  for (let lane=0; lane<lanes; lane++) {
    for (let i=0; i<=steps; i++) {
      const j = vertices.length/3;
      for (const side of [-1,1]) vertices.push(i/steps,side,lane);
      if (i) indices.push(j-2,j-1,j, j,j-1,j+1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  return geometry;
}

// Keep the same batch for the bright needles and closed, six-vertex chips.
// A chip's equator is at z=2, reserving z=0 for the camera-facing needles.
const chip = [-1,0,2, 0,-1,2, .14,0,3, 0,1,2, -.12,0,1, 1,0,2];
const faces = [0,1,2, 0,2,3, 0,3,4, 0,4,1, 5,2,1, 5,3,2, 5,4,3, 5,1,4];
export function burstGeometry(count: number) {
  let seed = 2049;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const vertices: number[] = [], flight: number[] = [], parcel: number[] = [], indices: number[] = [];
  for (let i=0; i<count; i++) {
    const a = i*2.39996+random()*.32, speed = .54+random()*1.55;
    const shard = i%4===0;
    const x = Math.cos(a)*speed, y = Math.sin(a)*speed*(shard ? .48 : .82)+(shard ? 1.06 : .48);
    const z = (random()-.32)*speed;
    const lag = random()*.16, duration = .42+random()*.41;
    const width = (shard ? .047 : .016)*(.7+random());
    const tint = random();
    const j = vertices.length/3;
    for (let k=0; k<(shard ? 6 : 4); k++) {
      if (shard) vertices.push(chip[k*3],chip[k*3+1],chip[k*3+2]);
      else vertices.push(k%2*2-1,k>1 ? 1 : -1,0);
      flight.push(x,y,z,lag);
      parcel.push(duration,width,tint);
    }
    if (shard) for (const index of faces) indices.push(j+index);
    else indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('flight',new THREE.Float32BufferAttribute(flight,4));
  geometry.setAttribute('parcel',new THREE.Float32BufferAttribute(parcel,3));
  geometry.setIndex(indices);
  return geometry;
}
