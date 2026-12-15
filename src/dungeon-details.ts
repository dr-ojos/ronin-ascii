import * as THREE from 'three';
import { seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { DUNGEON_ORIGIN } from './state';
import { surfaceWeather } from './surfaces';
import type { DungeonStyle } from './dungeon-finishes';
import type { LightSpec } from './dungeon-art';

const rubble = tagMat(M(0xffffff, { vertexColors:true, flatShading:true, roughness:.77 }), CLS.ground);

// Scatter only at closed cell edges. Build one low-poly mesh, with no
// per-stone scene nodes, colliders or changes to the layout's random stream.
export function stoneFragments(parent: THREE.Group) {
  const random = seeded(4521);
  const points: number[] = [], colors: number[] = [];
  const temp = new THREE.Vector3(), tint = new THREE.Color();
  const chip = new THREE.OctahedronGeometry(1).attributes.position;
  function line(x: number, y: number, z: number, dx: number, dz: number, cave: boolean) {
    if (random() > (cave ? .88 : .56)) return;
    const u = (random()-.5)*2.6;
    const count = cave ? 14 : 8;
    for (let i=0; i<count; i++) {
      const s = (.05+.19*random())*(1-i/count*.8)*(cave ? 1.6 : 1);
      const d = .93+random()*(.66+1.07*i/count);
      const a = u+(random()-.5)*1.8;
      const cx = x-d*dx+a*dz, cz = z-d*dz-a*dx;
      const h = s*(.36+random()*.62);
      const spin = random()*Math.PI, sn = Math.sin(spin), cs = Math.cos(spin);
      tint.setHex(cave ? (random()<.17 ? 0x479498 : 0x425363) : 0x756759).multiplyScalar(.34+random()*.86);
      for (let j=0; j<chip.count; ++j) {
        temp.fromBufferAttribute(chip,j);
        const tx = temp.x*s*1.33 + temp.y*s*.33, tz = temp.z*s*.83;
        points.push(cx+tx*cs-tz*sn,y+.014+temp.y*h,cz+tz*cs+tx*sn);
        colors.push(tint.r,tint.g,tint.b);
      }
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo,rubble);
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { line, finish };
}

const tones = { fortaleza:0xff983a, catacumbas:0xc495ff, cavernas:0x5eefff, castilloKuro:0xff642c };

// One additive pass for cinders, crystal dust and floating souls. Individual
// light anchors keep their halos even as the real point lights rotate out.
export function floatingDust(g: THREE.Group, lights: LightSpec[], style: DungeonStyle | 'castilloKuro') {
  const rand = seeded(8231), pos: number[] = [], phase: number[] = [], rgb: number[] = [];
  const c = new THREE.Color();
  const fire = style === 'fortaleza' || style === 'castilloKuro';
  for (const l of lights) {
    const torch = (l.flicker ?? 0) > .35;
    const spread = torch ? 1.35 : 6.2;
    const x = l.x-DUNGEON_ORIGIN.x, z = l.z-DUNGEON_ORIGIN.z;
    c.setHex(tones[style]).lerp(new THREE.Color(l.color),.23);
    for (let j=0; j<(torch ? 15 : 43); j++) {
      const a = rand()*6.283, r = spread*Math.sqrt(rand());
      pos.push(x+r*Math.cos(a),torch ? l.y-.65 : Math.max(.12,l.y-6),z+r*Math.sin(a));
      phase.push(rand(),rand(),torch ? 1 : 0);
      rgb.push(c.r,c.g,c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('phase',new THREE.Float32BufferAttribute(phase,3));
  geo.setAttribute('tint',new THREE.Float32BufferAttribute(rgb,3));
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: { weather:surfaceWeather, fire:{ value:fire } },
    depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform vec3 weather;
      uniform bool fire;
      attribute vec3 tint, phase;
      varying vec3 shade;
      void main(){
        float time = weather.z;
        float t = fract(phase.x + time*(.085+.073*phase.y+.18*phase.z));
        float w = phase.y*35.+time*(.52+phase.z);
        vec3 p = position;
        p.xz += vec2(sin(w),cos(w*.7))*(.21+.37*t);
        p.y += fire ? 3.8*t : 1.4+.92*sin(w)+.51*cos(4.*t);
        vec4 eye = modelViewMatrix*vec4(p,1.);
        float fade = (1.-smoothstep(17.,36.,-eye.z))*smoothstep(1.,5.,-eye.z);
        shade = tint*fade*sin(3.14159*t)*(.46+phase.y);
        gl_PointSize = clamp((46.+168.*phase.y)/max(1.,-eye.z),1.,32.);
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 shade;
      void main(){
        vec2 uv = gl_PointCoord-.5;
        float r2 = dot(uv,uv);
        gl_FragColor=vec4(shade, .27*exp(-19.*r2)+1.45*exp(-232.*r2));
      }`
  }), CLS.fx);
  mat.userData.dungeonOnly = true;
  g.add(new THREE.Points(geo,mat));
}
