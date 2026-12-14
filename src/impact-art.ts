// Ground scars and billowing combustion for elemental hits. The two textures
// are shared, each impact only supplies its own time, size and terrain patch.
import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { seeded } from './map';
import { surfaceNoise } from './surfaces';
import { surfaceY } from './structures';
import type { MeleeElement } from './melee-elements';
import { quality } from './quality';

function fractureMap() {
  const random = seeded(813);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.translate(256,256);
  ctx.lineCap = 'round';
  ctx.shadowColor = '#fff';
  function branch(x: number, z: number, angle: number, length: number, depth: number) {
    const steps = Math.ceil(length / 11);
    for (let i=0; i<steps; ++i) {
      const dir = angle + (random()-.5)*1.65;
      const dx = Math.cos(dir)*length/steps, dz = Math.sin(dir)*length/steps;
      ctx.beginPath();
      ctx.moveTo(x,z);
      x += dx; z += dz;
      ctx.lineTo(x,z);
      const w = (.45 + depth * 1.8) * (1-i/steps) + .45;
      ctx.lineWidth = w;
      ctx.shadowBlur = w * 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,' + (.55+.45*random()) + ')';
      ctx.stroke();
      if (depth && i > 1 && random()<.23)
        branch(x,z,dir+(random()<.5?-1:1)*.84, length*(.17+.24*random()),depth-1);
    }
  }
  for (let i=0; i<11; ++i) branch(0,0,i*2.4,115+random()*132,2);
  const texture = new THREE.CanvasTexture(c);
  texture.anisotropy = 4;
  return texture;
}
let cracks: THREE.Texture | undefined;

export function impactScar(at: THREE.Vector3, radius: number, electric: boolean, element?: MeleeElement) {
  const n = quality === 'baja' ? 4 : 10;
  const geo = new THREE.PlaneGeometry(radius*2, radius*2, n,n);
  geo.rotateX(-Math.PI/2);
  geo.rotateY(at.x*1.63+at.z*2.2);
  const pos = geo.attributes.position;
  for (let i=0; i<pos.count; ++i) {
    const h = surfaceY(at.x+pos.getX(i), at.z+pos.getZ(i));
    pos.setY(i,h+.106);
  }
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: {
      cracks: { value: cracks ??= fractureMap() }, tile: { value: surfaceNoise() },
      progress: { value: 0 }, electric: { value: electric },
      elemental: { value: !!element }, hue: { value: new THREE.Color(element?.glow) },
      edge: { value: new THREE.Color(element?.edge) }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform sampler2D cracks, tile;
      uniform float progress;
      uniform bool electric, elemental;
      uniform vec3 hue, edge;
      void main() {
        float r = length(vUv-.5)*2.;
        float n = texture2D(tile,vUv*.83).g;
        float vein = texture2D(cracks,vUv).a;
        float reach = 1.-smoothstep(.0,.16,r-progress*12.);
        float burn = (1.-smoothstep(.05,.82,r+.33*(n-.5)));
        float fade = (1.-smoothstep(.63,1.,progress))*(1.-smoothstep(.77,1.,r))*reach;
        float heat = (1.-smoothstep(.09,.86,progress+r*.32))*(.62+.63*n);
        vec3 lava = mix(vec3(1.,.038,.002),vec3(4.,.71,.026),heat*vein);
        if (electric) lava = mix(lava,vec3(1.5,3.,7.),1.-smoothstep(.02,.32,progress));
        if (elemental) {
          float pulse = .5+.5*cos(22.*r-20.*progress+4.*n);
          lava = mix(hue*2.2,edge*4.2,vein*vein*(.51+.49*pulse));
          heat = (1.-smoothstep(.37,1.,progress))*(.78+.22*pulse);
          reach = 1.-smoothstep(.0,.16,r-.15-progress*17.);
          fade = (1.-smoothstep(.68,1.,progress))*(1.-smoothstep(.81,1.,r))*reach;
        }
        vec3 color = vec3(.009,.004,.006) + lava*heat*(vein+.072*burn);
        gl_FragColor = vec4(color,fade*min(1.,.8*burn+vein*1.7));
      }
    `,
    transparent: true, depthWrite: false
  }), CLS.ground);
  const mesh = new THREE.Mesh(geo,mat);
  mesh.position.set(at.x,0,at.z);
  mesh.renderOrder = -2;
  mesh.name = 'elemental-scar';
  return mesh;
}

// A burst has a ring of rolling lobes and a taller core. All of the lobes
// rise in world space in a single draw, turning from hot gas to thin soot.
function makePlume() {
  const quad = new THREE.PlaneGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(quad.index);
  geo.setAttribute('position',quad.attributes.position);
  geo.setAttribute('uv',quad.attributes.uv);
  const random = seeded(501);
  const lobes = [];
  for (let i=0; i<14; ++i) {
    const a = i*2.4;
    const r = i<10 ? .39+.28*random() : .17;
    lobes.push(Math.cos(a)*r,Math.sin(a)*r,.75+random()*.45,random());
  }
  geo.instanceCount = 14;
  geo.setAttribute('lobe',new THREE.InstancedBufferAttribute(new Float32Array(lobes),4));
  return geo;
}
const plume = makePlume();
export function combustion(at: THREE.Vector3, radius: number) {
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: { tile: { value: surfaceNoise() }, age: { value: 0 }, radius: { value: radius } },
    vertexShader: /* glsl */`
      attribute vec4 lobe;
      varying vec2 vUv;
      varying float t, seed;
      uniform float age, radius;
      void main(){
        seed = lobe.w;
        t = max(0.,age-.12*seed);
        float expand = 1.-exp(-7.*t);
        float rise = (.27+.74*t) * (1.-length(lobe.xy)) * lobe.z;
        vec3 center = vec3(lobe.x*expand,rise,lobe.y*expand) * radius;
        center.x += t*t*.46;
        vec4 eye = modelViewMatrix * vec4(center,1.);
        eye.xy += position.xy * radius * lobe.z * (.20+.58*expand+.31*t);
        gl_Position = projectionMatrix * eye;
        vUv = uv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float t, seed;
      uniform sampler2D tile;
      void main(){
        vec2 p = vUv-.5;
        vec2 uv = p*.4 + vec2(seed,-t*.17+seed*3.);
        vec2 swirl = texture2D(tile,uv).rg-.5;
        vec2 b = texture2D(tile,uv*1.7+.12*swirl).rg;
        float n = .44*swirl.x + .35*(b.r-.5) + .21*(b.g-.5);
        float body = .36-length(p+.11*swirl)+n*.58;
        float opacity = smoothstep(-.04,.14,body)*smoothstep(.0,.07,t)*(1.-smoothstep(.45,1.66,t));
        if (opacity < .008) discard;
        float heat = .72 + 1.52*n + .51*body - .36*p.y - t*(1.13+.76*seed);
        vec3 soot = vec3(.019,.016,.017) * (.9+1.3*n+.42*p.y);
        vec3 flame = mix(vec3(.56,.014,.001),vec3(3.9,.52,.012),smoothstep(.32,.76,heat));
        flame += vec3(2.8,2.2,.47)*smoothstep(.73,1.,heat);
        gl_FragColor = vec4(mix(soot,flame,smoothstep(.12,.57,heat)),opacity*.86);
      }
    `,
    transparent: true, depthWrite: false
  }), CLS.fx);
  const mesh = new THREE.Mesh(plume,mat);
  mesh.position.set(at.x,surfaceY(at.x,at.z),at.z);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.name = 'combustion';
  return mesh;
}

// Split hexagonal prisms at the shoulder, with oblique tips and fine bright
// edges. The little splinters share a mesh with the spear they grow around.
export function frostCluster() {
  const positions: number[] = [], edges: number[] = [];
  const random = seeded(162);
  for (let i=0; i<5; ++i) {
    const a = 2.4*i, reach = i ? .86+random()*.5 : 0;
    const width = i ? .5 : 1, height = i ? .32+random()*.46 : 1;
    const x = Math.sin(a)*reach, z = Math.cos(a)*reach;
    const ring = (j: number, top: boolean) => {
      const theta = j*Math.PI/3;
      const r = width * (top ? .74 : 1);
      return [Math.sin(theta)*r + x*(top ? 1.84 : .63),
        top ? -.42+height*(1.02+.14*Math.cos(theta+a)) : -.62,
        Math.cos(theta)*r + z*(top ? 1.84 : .63)];
    };
    for (let j=0; j<6; ++j) {
      const b = ring(j,false), c = ring(j+1,false), d = ring(j,true), e = ring(j+1,true);
      const tip = [x*2.25+.23*width,-.42+1.54*height,z*2.25-.28*width];
      positions.push(...b,...c,...d, ...d,...c,...e, ...d,...e,...tip);
      for (let f=0; f<3; ++f) edges.push(1,0,0, 0,1,0, 0,0,1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('edge',new THREE.Float32BufferAttribute(edges,3));
  geo.computeVertexNormals();
  return geo;
}

export function frostMaterial(pale: boolean) {
  return tagMat(new THREE.ShaderMaterial({
    uniforms: { tile: { value: surfaceNoise() }, pale: { value: Number(pale) } },
    vertexShader: /* glsl */`
      attribute vec3 edge;
      varying vec3 bary, local, n, eye;
      void main() {
        bary = edge;
        local = position;
        n = normalize(normalMatrix*normal);
        vec4 p = modelViewMatrix*vec4(position,1.);
        eye = -p.xyz;
        gl_Position = projectionMatrix*p;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 bary, local, n, eye;
      uniform sampler2D tile;
      uniform float pale;
      void main(){
        vec3 normal = normalize(n);
        float rim = pow(1.-min(1.,abs(dot(normal,normalize(eye)))),2.);
        float facet = dot(normal,normalize(vec3(-.62,.72,.34)));
        vec2 uv = vec2(local.x+local.z*.4,local.y*1.7)*.24;
        vec2 noise = texture2D(tile,uv).rg;
        float tip = smoothstep(.46,1.08,local.y);
        float vein = 1.-smoothstep(.0,.044,abs(noise.x-.53));
        vec3 line = 1.-smoothstep(vec3(0.),fwidth(bary)*.82,bary);
        float edgeLight = max(line.x,max(line.y,line.z));
        vec3 body = mix(vec3(.009,.036,.11),vec3(.17,.57,.72),.44+.46*facet+.1*pale);
        body *= .54+.74*noise.y;
        body += vec3(.42,.86,1.)*(.13*vein+rim*.54+tip*1.43+.46*edgeLight);
        gl_FragColor = vec4(body,.74+.21*tip);
      }
    `,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true
  }), CLS.fx);
}

// Reveal the frost in place, so its dendrites stay anchored as the front moves.
export function frozenGround(origin: THREE.Vector3, face: number, radius: number, halfArc: number, frost: THREE.Texture) {
  const geo = new THREE.RingGeometry(.6,radius,32,12,face-Math.PI/2-halfArc,halfArc*2);
  geo.rotateX(-Math.PI/2);
  const pos = geo.attributes.position;
  for (let i=0; i<pos.count; ++i) {
    pos.setY(i,surfaceY(origin.x+pos.getX(i),origin.z+pos.getZ(i))+.103);
  }
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: {
      frost: { value: frost }, tile: { value: surfaceNoise() },
      facing: { value: new THREE.Vector2(Math.sin(face),-Math.cos(face)) },
      limit: { value: Math.cos(halfArc) }, reach: { value: 0 }, fade: { value: 1 }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D frost, tile;
      uniform float limit, reach, fade;
      uniform vec2 facing;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv*2.-1.;
        vec2 noise = texture2D(tile,vUv*1.5).rg;
        float r = length(p);
        float falloff = smoothstep(limit,limit+.19,dot(normalize(p),facing)-noise.r*.14);
        float edge = r+.16*noise.r+.04*noise.g;
        float mask = falloff*smoothstep(.05,.19,r)*(1.-smoothstep(reach-.15,reach,edge));
        float ice = texture2D(frost,vUv*2.2).a;
        float lip = smoothstep(reach-.23,reach-.06,edge);
        gl_FragColor = vec4(vec3(.37,.8,1.),mask*fade*(.035+.23*noise.g+.85*ice+.48*lip));
      }
    `,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }),CLS.fx);
  const mesh = new THREE.Mesh(geo,mat);
  mesh.position.set(origin.x,0,origin.z);
  return mesh;
}
