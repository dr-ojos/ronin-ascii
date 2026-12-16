import * as THREE from 'three';
import { seeded } from './map';
import { M, tagMat, CLS } from './materials';
import { wind } from './nature';
import { surfaceMaterial } from './surfaces';

// Bent blades in small fans. A separate seed per fan breaks up repetition
// without sampling the encounter or terrain generation random streams.
function tussock() {
  const rand = seeded(913), points: number[] = [], colors: number[] = [], index: number[] = [];
  for (let i=0; i<23; i++) {
    const a = i*2.4, dx = Math.cos(a), dz = Math.sin(a);
    const spread = rand(), x = dx*.26*spread, z = dz*.26*spread;
    const bend = .06+.46*spread, h = (.74+.5*rand())*(1-.56*spread);
    const width = .017+rand()*.022, u = width*Math.cos(a*7), v = width*Math.sin(a*7);
    const k = points.length/3;
    points.push(x-u,0,z-v, x+u,0,z+v,
      x+dx*bend*.23-u*.71,h*.62,z+dz*bend*.23-v*.71,
      x+dx*bend*.23+u*.71,h*.62,z+dz*bend*.23+v*.71,
      x+dx*bend,h,z+dz*bend);
    const pale = .58+rand()*.68;
    colors.push(.11,.12,.09, .15,.16,.11, pale*.75,pale*.81,pale*.62, pale,pale,pale*.86, 1.85,1.55,1.33);
    index.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = M(0xffffff,{ vertexColors:true, side:THREE.DoubleSide, roughness:.98, metalness:0 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWindTime = wind.uTime;
    sh.vertexShader = 'uniform float uWindTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      float gust = sin(dot(root,vec2(.79,.42)) - 1.64*uWindTime);
      transformed.xz += vec2(.126,.055)*position.y*position.y*(.82+gust+.34*sin(3.2*uWindTime+root.y));
    `);
  };
  return { geo, mat: tagMat(mat,CLS.grassBlade) };
}

// The same cluster deposits stone chips in the middle and finer scree at
// its edge. Small sprigs follow the kerb. Taller tufts gather by the walls.
export function reclaimYard(parent: THREE.Group, court: THREE.PlaneGeometry) {
  // Vertex mask for soil under each tuft. Plane local Y points north.
  const { width, height, widthSegments: cols, heightSegments: rows } = court.parameters;
  const mask = new THREE.BufferAttribute(new Float32Array(court.attributes.position.count*3).fill(1),3);
  court.setAttribute('color',mask);
  function soil(x: number, z: number, radius: number) {
    const u = x+width/2, v = z-11;
    for (let i=Math.max(0,Math.floor((u-radius)*cols/width)); i<=Math.min(cols,(u+radius)*cols/width); i++) {
      for (let j=Math.max(0,Math.floor((v-radius)*rows/height)); j<=Math.min(rows,(v+radius)*rows/height); j++) {
        const k = j*(cols+1)+i, d = Math.hypot(u-i*width/cols,v-j*height/rows);
        const shade = Math.min(mask.getX(k),.38+.62*THREE.MathUtils.smoothstep(d,0,radius));
        mask.setXYZ(k,shade,shade,shade);
      }
    }
  }
  const rand = seeded(9227);
  const fans: THREE.Matrix4[] = [], chips: THREE.Matrix4[] = [];
  const straw: THREE.Color[] = [], shale: THREE.Color[] = [];
  const shape = new THREE.Object3D();
  function clump(x: number, z: number, radius: number, h: number, n: number) {
    const dry = rand(), stone = rand() < .25;
    soil(x,z,radius*1.53);
    for (let i=0; i<n; i++) {
      const a = rand()*Math.PI*2, d = rand()**.63;
      const px = x + radius*d*Math.sin(a), pz = z + radius*d*Math.cos(a);
      if (Math.abs(px)<2.57 || (pz<14.4 && Math.abs(px)<3.82)) continue;
      const y = pz<41 && Math.abs(px)<18 ? .027 : 0;
      shape.position.set(px,y,pz);
      if (i%3 === 0 || stone) {
        const size = (.04+rand()**2*.39)*(1-d*.71)*(.51+h);
        shape.scale.set(size*(.7+rand()),size*(.22+rand()*.51),size*.82);
        shape.rotation.set(rand()*.57,a,rand()*.43);
        shape.updateMatrix(); chips.push(shape.matrix.clone());
        shale.push(new THREE.Color(rand()<.7 ? 0x716a5d : 0x53524e).multiplyScalar(.5+rand()*.87));
      }
      if (stone && i%4) continue;
      const s = h*(1-.57*d)*(.56+.79*rand());
      shape.scale.set(s,s*(.8+rand()*.56),s);
      shape.rotation.set(0,a,0);
      shape.updateMatrix(); fans.push(shape.matrix.clone());
      straw.push(new THREE.Color(0x656433).lerp(new THREE.Color(0xb78751),dry*rand()).multiplyScalar(.62+.67*rand()));
    }
  }
  for (const side of [-1,1]) {
    for (let i=0;i<46;i++) clump(side*(2.81+rand()*.61),14+rand()*26,.18+rand()*.54,.14+rand()*.28,9);
    for (let i=0;i<58;i++) clump(side*(4.4+rand()*13.6),12+rand()*28,.51+rand()*1.47,.32+rand()*.42,28);
    for (let i=0;i<23;i++) clump(side*(4.7+rand()*13.4),11.61+rand(),1.21,.78,32);
    for (let i=0;i<19;i++) clump(side*(5.95+rand()*34),52+rand(),1.4,.66,22);
    for (const z of [22,32,40]) clump(side*11.5,z,1.19,.64,38);
    clump(side*3.26,29,.83,.46,33);
    clump(side*4.22,27,.62,.41,24);
    clump(side*6.56,16,.86,.57,28);
  }
  const { geo, mat } = tussock();
  function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, poses: THREE.Matrix4[], shades: THREE.Color[]) {
    const mesh = new THREE.InstancedMesh(geometry,material,poses.length);
    poses.forEach((pose,i) => { mesh.setMatrixAt(i,pose); mesh.setColorAt(i,shades[i]); });
    mesh.raycast = () => {};
    mesh.userData.noShadow = geometry===geo;
    parent.add(mesh);
  }
  scatter(geo,mat,fans,straw);
  scatter(new THREE.DodecahedronGeometry(1),tagMat(surfaceMaterial(M(0xffffff,{flatShading:true}), 'ruinStone'),CLS.ground),chips,shale);
}
