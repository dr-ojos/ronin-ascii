import * as T from 'three';
import { CLS, tagMat } from './materials';
import { NOISE_GLSL } from './vfx-art';

// One draw for both colours. The armour emits from the animated joints, the
// streamers from the crest and from the simulated folds of the two tails.
export function shidenAura(root: T.Object3D, bones: Record<string, T.Object3D> | null, knot: T.Group, tails: T.Mesh[], size = 1, tone?: 'cyan' | 'crimson') {
  const shapes: number[] = [];
  const sources: { parent: T.Object3D; local: T.Vector3; vertex?: number; count: number }[] = [];
  function emit(parent: T.Object3D, width: number, height: number, spread: number, count: number,
                local = new T.Vector3(), vertex?: number) {
    sources.push({parent, local, vertex, count});
    for (let j = 0; j < count; j++) {
      const offset = count === 1 ? 0 : (2 * j / (count - 1) - 1) * spread;
      shapes.push(offset * size, width * size, height * size, shapes.length * .59999);
    }
  }
  // A standalone burning crest omits the blue armour field.
  if (bones) {
    for (const side of ['Left', 'Right']) {
      emit(bones[side+'Arm'], .192, .46, .165, 3);
      emit(bones[side+'ForeArm'], .144, .342, .1, 2);
      emit(bones[side+'Hand'], .121, .265, .06, 2);
      emit(bones[side+'Leg'], .127, .36, .068, 2);
      emit(bones[side+'Foot'], .116, .30, .05, 2);
    }
    emit(bones.Hips, .18, .43, .19, 4);
    emit(bones.Spine2, .202, .49, .234, 4);
    emit(bones.Head, .102, .248, .104, 2);
  }
  const armorCount = shapes.length / 4;
  // A negative height selects the crest field. The crest and its tails share
  // a rising current but the tips follow the cloth instead of the head bone.
  emit(knot, .182, -.384, .09, 4, new T.Vector3(.03, .205, -.19));
  emit(knot, .15, -.341, .069, 3, new T.Vector3(.09, .062, -.408));
  for (const tail of tails) {
    const n = tail.geometry.attributes.position.count;
    for (const f of [.22, .48, .73, .96]) {
      emit(tail, .11, -.272, 0, 1, new T.Vector3(), Math.floor(f*n));
    }
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,0,0, 1,0,0, -1,1,0, 1,1,0], 3));
  geometry.setIndex([0,1,2, 2,1,3]);
  geometry.instanceCount = shapes.length / 4;
  geometry.setAttribute('shape', new T.InstancedBufferAttribute(new Float32Array(shapes), 4));
  const centers = new T.InstancedBufferAttribute(new Float32Array(geometry.instanceCount * 3), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('source', centers);
  const clock = {value: 0}, surge = {value: 0}, speed = {value: 0};
  const material = tagMat(new T.ShaderMaterial({
    defines: tone === 'crimson' ? { CRIMSON_FIELD: 1 } : tone === 'cyan' ? { SHADOW_CREST: 1 } : bones ? {} : { FIRE_CREST: 1 },
    uniforms: {clock, surge, speed}, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec3 source;
      attribute vec4 shape;
      uniform float clock, surge, speed;
      varying vec4 field;
      void main() {
        float crest = step(shape.z, 0.);
        float h = position.y, seed = shape.w;
        float pulse = .94 + .14*sin(clock*5.2+seed) + .085*cos(clock*8.4-seed);
        vec4 p = modelViewMatrix * vec4(source,1.);
        float scale = length(modelViewMatrix[0].xyz);
        float farView = smoothstep(7.,19.,-p.z);
        float height = abs(shape.z)*pulse*(1.+surge*.16+farView*.145);
        float flare = shape.x*(.84+.6*h) + h*.05*sin(4.*clock+seed);
        p.xy += scale*vec2(flare+position.x*shape.y*(1.+.2*farView), (h-.24)*height);
        // Let the armour occlude the centre. The crest current blows aft as he runs.
        p.z -= scale*mix(.076,.029,crest);
        p.xyz -= modelViewMatrix[2].xyz * h*(.045+.19*speed)*(.42+.87*crest);
        field = vec4(position.xy,seed,crest);
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE_GLSL}
      uniform float clock, surge;
      varying vec4 field;
      void main() {
        float x = field.x, h = field.y, seed = field.z, crest = field.w;
        float time = clock*(1.65+.65*crest);
        vec2 p = vec2(x*2.+seed, h*3.2-time);
        float bend = vnoise(p*.78+vec2(0.,seed))-.5;
        float noise = vnoise(p*vec2(2.5,1.6)+bend)-.5;
        float wave = .18*sin(8.*h+seed-3.*time) + bend*.61 + noise*.17;
        float d = abs(x+wave*(.3+h)) + noise*.17*h;
        float edge = d - (.39+.21*bend+.22*noise)*(1.-h);
        float core = 1.-smoothstep(-.15,.095,edge);
        float wisp = 1.-smoothstep(.0,.045+fwidth(edge),abs(edge-.04));
        float fog = pow(max(0.,1.-abs(x)),1.6);
        float fade = smoothstep(.0,.24,h)*(1.-smoothstep(.49,1.,h))*(1.-smoothstep(.76,1.,abs(x)));
        float intensity = clamp(.69*core + .67*wisp + .25*noise,0.,1.);
        #ifdef CRIMSON_FIELD
          vec3 armor = mix(vec3(.90,.0,.07), vec3(2.,.025,.14), intensity);
        #else
          vec3 armor = mix(vec3(.0,.42,.90), vec3(.08,1.55,2.), intensity);
        #endif
        #ifdef SHADOW_CREST
          vec3 plume = mix(vec3(.0,.62,.94), vec3(.12,1.85,2.), intensity);
        #elif defined(FIRE_CREST)
          vec3 plume = mix(vec3(.83,.009,.001), vec3(1.45,.33,.018), intensity*intensity);
        #else
          vec3 plume = mix(vec3(.78,.0,.032), vec3(2.,.033,.057), intensity);
        #endif
        float opacity = (.51*fog + .45*core + .38*wisp)*fade;
        gl_FragColor = vec4(mix(armor,plume,crest), min(.94,opacity*(.83+.28*surge)));
      }`
  }), CLS.fx);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = bones ? 'shiden-aura' : 'burning-crest';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  const inverse = new T.Matrix4(), point = new T.Vector3();
  return {
    update(dt: number, moving: number, attacking: boolean, crest = true) {
      geometry.instanceCount = crest ? shapes.length / 4 : armorCount;
      // Attach after the shadow-casting costume is registered.
      if (!mesh.parent) root.add(mesh);
      clock.value += dt;
      surge.value = T.MathUtils.damp(surge.value, attacking ? 1 : 0, 9, dt);
      speed.value = T.MathUtils.damp(speed.value, moving, 8, dt);
      inverse.copy(root.matrixWorld).invert();
      let i = 0;
      for (const {parent, local, vertex, count} of sources) {
        if (i >= geometry.instanceCount) break;
        if (vertex !== undefined) local.fromBufferAttribute((parent as T.Mesh).geometry.attributes.position, vertex);
        parent.updateWorldMatrix(true, false);
        point.copy(local).applyMatrix4(parent.matrixWorld).applyMatrix4(inverse);
        for (let j=0; j<count; j++) centers.setXYZ(i++,point.x,point.y,point.z);
      }
      centers.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); }
  };
}
