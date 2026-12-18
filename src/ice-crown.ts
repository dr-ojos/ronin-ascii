import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { addVfxProp } from './vfx-art';
import { surfaceNoise } from './surfaces';
import { surfaceY } from './structures';
import { state } from './state';
import { rnd } from './utils';

// An off-centre break across the top of a prism, with a separate normal on
// each face. Rotate the section independently from the crystal's lean.
function brokenPrism() {
  const vertices: number[] = [];
  const rim = (i: number, upper: boolean) => {
    const a = i*Math.PI/3;
    const x = Math.sin(a), z = Math.cos(a);
    return upper ? [.72*x,.64+.17*x-.09*z,.75*z] : [x,-.08,z];
  };
  for (let i=0; i<6; i++) {
    const a = rim(i,false), b = rim(i+1,false), c = rim(i,true), d = rim(i+1,true);
    vertices.push(...a,...b,...c, ...c,...b,...d, ...c,...d,.36,1,-.17);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  return geo;
}
const prism = brokenPrism();

export function iceCrown(at: THREE.Vector3, yaw: number, arc: number, reach: number, compact: boolean) {
  const mat = tagMat(new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    uniforms: { age:{value:0}, tile:{value:surfaceNoise()}, mixed:{value:false} },
    vertexShader: /* glsl */`
      uniform float age;
      varying vec3 local, face, eye;
      varying float seed, life;
      void main(){
        seed = fract(instanceMatrix[3].x*1.76+instanceMatrix[3].z*3.47);
        float t = age-.13*seed;
        float rise = smoothstep(0.,.15+.12*seed,t);
        life = rise*(1.-smoothstep(.43+.09*seed,.96-.13*seed,t));
        local = position;
        vec3 p = position;
        p.y *= max(.001,life);
        mat3 axes = mat3(instanceMatrix);
        vec3 n = normal / vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
        face = normalize(normalMatrix*axes*n);
        vec4 view = modelViewMatrix*instanceMatrix*vec4(p,1.);
        eye = -view.xyz;
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tile;
      uniform bool mixed;
      varying vec3 local, face, eye;
      varying float seed, life;
      void main(){
        if(life<.03) discard;
        vec3 n = normalize(face);
        float rim = pow(1.-min(1.,abs(dot(normalize(eye),n))),2.);
        float facet = .5+.5*dot(n,normalize(vec3(-.52,.83,.49)));
        vec2 uv = vec2(local.x+.6*local.z,local.y*2.5)*.18+seed;
        vec3 frost = texture2D(tile,uv).rgb;
        float vein = 1.-smoothstep(.0,.038,abs(frost.g+.24*frost.r-.6));
        float tip = smoothstep(.59,1.,local.y);
        float base = 1.-smoothstep(.0,.36,local.y);
        vec3 col = mix(vec3(.003,.04,.19),vec3(.12,.65,.94),facet*facet);
        col *= .54+.52*frost.r+.34*frost.b;
        col += vec3(.36,.82,1.)*(.19*vein+.44*rim+.39*base+.92*tip);
        float alpha = (.71+.25*tip)*smoothstep(.02,.54,life);
        if(mixed) col *= vec3(.29,.51,.78);
        gl_FragColor = vec4(col,alpha);
        #include <colorspace_fragment>
      }`
  }),CLS.fx);
  // Scatter small splinters around a few large outcrops. Leave gaps between
  // groups and vary both the skyline and the thickness of adjacent fragments.
  const groups = Math.ceil(arc*reach*(compact ? .62 : 1.06));
  const perGroup = compact ? 3 : 5;
  const batch = markCombatFx(new THREE.InstancedMesh(prism,mat,groups*perGroup));
  batch.name = 'elemental-ice';
  const piece = new THREE.Object3D();
  let used = 0;
  for (let i=0; i<groups; i++) {
    const centre = (i+rnd(.09,.91))/groups;
    const height = rnd(.76,2.84);
    const width = rnd(.16,.43);
    const count = Math.floor(rnd(2,perGroup+1));
    for (let j=0; j<count; j++) {
      const u = THREE.MathUtils.clamp(centre+(j ? rnd(-.36,.36)/groups : 0),0,1);
      const angle = yaw + arc*(2*u-1);
      const radius = reach*rnd(.87,.98);
      const x = at.x+radius*Math.sin(angle), z = at.z+radius*Math.cos(angle);
      piece.position.set(x,surfaceY(x,z),z);
      piece.rotation.set(rnd(.01,.22),angle,rnd(-.34,.34),'YXZ');
      piece.rotateY(rnd(0,Math.PI*2));
      const w = width*(j ? rnd(.28,.78) : 1);
      piece.scale.set(w,height*(j ? rnd(.24,.81) : 1),w*rnd(.52,1.24));
      piece.updateMatrix();
      batch.setMatrixAt(used++,piece.matrix);
    }
  }
  batch.count = used;
  addVfxProp(batch,[mat],.86,p => {
    mat.uniforms.age.value = p.t/p.life;
    mat.uniforms.mixed.value = state.viewMode === 'hybrid';
  });
}
