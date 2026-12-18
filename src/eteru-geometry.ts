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

// The bright needles carry the cutting direction. Darker, heavier fragments
// and a few drops separate from the edge later and fall under gravity.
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
    for (let k=0; k<4; k++) {
      vertices.push(k%2*2-1,k>1 ? 1 : -1,shard ? 1 : 0);
      flight.push(x,y,z,lag);
      parcel.push(duration,width,tint);
    }
    const j = i*4;
    indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('flight',new THREE.Float32BufferAttribute(flight,4));
  geometry.setAttribute('parcel',new THREE.Float32BufferAttribute(parcel,3));
  geometry.setIndex(indices);
  return geometry;
}
