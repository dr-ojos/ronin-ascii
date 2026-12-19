import * as THREE from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import { scene } from './renderer';

// Two world-space edges per sample. Each clone owns one reusable stroke for its blade
// and a softer, split wake that follows its shoulders during fast travel.
export function spectralTrail(tint: number, wake = false, baseColor = new THREE.Color(.07, .08, .8)) {
  const life = wake ? .24 : .16;
  const capacity = 40;
  const samples = Array.from({ length: capacity }, () => ({
    a: new THREE.Vector3(), b: new THREE.Vector3(), age: 0
  }));
  // Cubic interpolation rounds fast spins. Renormalising the blade avoids a short chord
  // when two consecutive poses turn through a wide angle.
  const subdivisions = wake ? 1 : 4;
  const geometry = new THREE.PlaneGeometry(1, 1, 1, (capacity - 1)*subdivisions);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  pos.setUsage(THREE.DynamicDrawUsage);
  uv.setUsage(THREE.DynamicDrawUsage);
  const mat = tagMat(new THREE.ShaderMaterial({
    uniforms: { baseColor: { value: baseColor }, tint: { value: new THREE.Color(tint) }, wake: { value: wake }, opacity: { value: 1 } },
    vertexShader: `
      varying vec2 st;
      void main(){
        st = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform vec3 tint, baseColor;
      uniform bool wake;
      uniform float opacity;
      void main(){
        float age = st.y;
        float x = st.x;
        float fade = (1.-smoothstep(.05,1.,age)) * opacity;
        vec3 ink = mix(baseColor, tint, x);
        if(wake){
          float u = x + .065*sin(age*9.);
          float thread = exp(-abs(u-.8)*48.) + .62*exp(-abs(u-.42)*40.);
          gl_FragColor = vec4(ink, (.17 + .6*thread)*sin(3.14159*x)*fade);
        }else{
          float edge = exp(-abs(x-.93)*35.);
          float thread = exp(-abs(x-.72-.06*sin(6.*age))*62.);
          float body = smoothstep(.05,.93,x)*(1.-smoothstep(.94,1.,x));
          vec3 col = ink * (.45 + .62*body + .46*thread) + edge*vec3(.88,1.,1.2);
          gl_FragColor = vec4(col, fade*(.49*body + .96*edge + .39*thread));
        }
      }`,
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending
  }), CLS.fx);
  const mesh = markCombatFx(new THREE.Mesh(geometry, mat));
  mesh.name = wake ? 'spectral-wake' : 'spectral-edge';
  mesh.frustumCulled = mesh.visible = false;
  scene.add(mesh);
  const base = new THREE.Vector3(), tip = new THREE.Vector3();
  const tangentA = new THREE.Vector3(), tangentB = new THREE.Vector3();
  function sample(i: number, edge: 'a' | 'b', u: number, out: THREE.Vector3) {
    const start = samples[i][edge], end = samples[i+1][edge];
    if (u === 0) return out.copy(start);
    tangentA.subVectors(end, samples[Math.max(0,i-1)][edge]).multiplyScalar(.5);
    tangentB.subVectors(samples[Math.min(count-1,i+2)][edge], start).multiplyScalar(.5);
    return out.lerpVectors(start, end, u*u*(3-2*u))
      .addScaledVector(tangentA, u*(1-u)*(1-u)).addScaledVector(tangentB, -u*u*(1-u));
  }
  let count = 0, writing = false;
  function clear() {
    count = 0;
    writing = mesh.visible = false;
  }
  function update(dt: number, emit: boolean, a: THREE.Vector3, b: THREE.Vector3, opacity: number) {
    if (dt <= 0) return;
    for (let i = 0; i < count; i++) samples[i].age += dt;
    if (emit) {
      if (!writing) count = 0;
      if (count === capacity) {
        samples.push(samples.shift()!);
        count--;
      }
      const point = samples[count++];
      point.a.copy(a); point.b.copy(b); point.age = 0;
    }
    writing = emit;
    while (count && samples[0].age >= life) {
      samples.push(samples.shift()!);
      count--;
    }
    mesh.visible = count > 1;
    if (!mesh.visible) return;
    mat.uniforms.opacity.value = opacity;
    const segments = (count-1)*subdivisions;
    for (let k = 0; k <= segments; k++) {
      const i = Math.min(count-2, Math.floor(k/subdivisions));
      const t = k/subdivisions - i;
      sample(i, 'a', t, base);
      sample(i, 'b', t, tip);
      if (!wake) tip.sub(base).setLength(a.distanceTo(b)).add(base);
      const u = THREE.MathUtils.lerp(samples[i].age, samples[i+1].age, t) / life;
      base.lerp(tip, u*u * (wake ? .82 : .93));
      pos.setXYZ(k*2, base.x, base.y, base.z);
      pos.setXYZ(k*2+1, tip.x, tip.y, tip.z);
      uv.setXY(k*2, 0, u);
      uv.setXY(k*2+1, 1, u);
    }
    geometry.setDrawRange(0, segments*6);
    pos.needsUpdate = uv.needsUpdate = true;
  }
  function dispose() { scene.remove(mesh); geometry.dispose(); mat.dispose(); }
  return { update, clear, dispose };
}
