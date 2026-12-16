import * as T from 'three';
import { markCombatFx } from './materials';
import { lycaonMoves } from './lycaon-moves';
import { lycaonRig } from './lycaon-art';
import type { EnemyModel } from './types';

const V = T.Vector3,
  { sin, cos, PI } = Math,
  { smoothstep: smooth, lerp, clamp } = T.MathUtils;
const down = new V(0, -1, 0),
  axis = new V(),
  bend = new V(),
  delta = new V();

// Solve in the boss's local frame. The hocks fold forward and the
// forelegs back, keeping all four paws planted as the shoulders descend.
function chain(a: T.Group, b: T.Group, end: T.Group, lenA: number, lenB: number, side: number, forward: number) {
  axis.subVectors(end.position, a.position);
  const d = clamp(axis.length(), Math.abs(lenA - lenB) + 0.001, lenA + lenB - 0.001);
  axis.normalize();
  end.position.copy(a.position).addScaledVector(axis, d);
  const along = (lenA * lenA - lenB * lenB + d * d) / (2 * d);
  bend.set(side * 0.21, 0.08, forward);
  bend.addScaledVector(axis, -bend.dot(axis)).normalize();
  b.position
    .copy(a.position)
    .addScaledVector(axis, along)
    .addScaledVector(bend, Math.sqrt(Math.max(0, lenA * lenA - along * along)));
  a.quaternion.setFromUnitVectors(down, delta.subVectors(b.position, a.position).normalize());
  b.quaternion.setFromUnitVectors(down, delta.subVectors(end.position, b.position).normalize());
}

// Three thin wakes pass through the same space as the leading claws.
function clawTrail(body: T.Group, paw: T.Group) {
  const n = 13,
    samples = Array.from({ length: n }, () => ({ matrix: new T.Matrix4(), age: 1 }));
  const geometry = new T.BufferGeometry(),
    indices: number[] = [];
  const pos = new T.BufferAttribute(new Float32Array(n * 18), 3).setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(n * 18), 3);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++) {
      const k = i * 6 + j * 2;
      color.setXYZ(k, 0, 0, 0);
      color.setXYZ(k + 1, 1 - i / n, 1 - i / n, 1 - i / n);
      if (i) indices.push(k - 6, k - 5, k, k, k - 5, k + 1);
    }
  geometry.setIndex(indices);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('color', color);
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = markCombatFx(new T.Mesh(geometry, mat));
  mesh.frustumCulled = false;
  body.add(mesh);
  const inv = new T.Matrix4(),
    p = new V();
  return (dt: number, live: boolean) => {
    for (const s of samples) s.age += dt;
    if (live && dt > 0) {
      const s = samples.pop()!;
      paw.updateWorldMatrix(true, false);
      s.matrix.copy(paw.matrixWorld);
      s.age = 0;
      if (samples[0].age > 0.09) for (const old of samples) old.age = 1;
      samples.unshift(s);
    }
    mesh.visible = samples[1].age < 0.19;
    if (!mesh.visible) return;
    body.updateWorldMatrix(true, false);
    inv.copy(body.matrixWorld).invert();
    let count = 0;
    for (const s of samples) {
      if (s.age >= 0.19) break;
      for (let j = 0; j < 3; j++) {
        const i = count * 6 + j * 2;
        for (let e = 0; e < 2; e++) {
          p.set((j - 1) * 0.082, -0.234 + j * 0.029, 0.34 - (1 - e) * (0.118 - 0.6 * s.age))
            .applyMatrix4(s.matrix)
            .applyMatrix4(inv);
          pos.setXYZ(i + e, p.x, p.y, p.z);
        }
      }
      count++;
    }
    mat.color.setHex(0xff2e48);
    mat.opacity = 1 - samples[0].age / 0.19;
    geometry.setDrawRange(0, (count - 1) * 18);
    pos.needsUpdate = true;
  };
}

// Keep the visual proportions independent of the encounter's collision radius.
export const LYCAON_LEVEL = 105;
export const LYCAON_BODY_SCALE = 1.18;

export function createLycaon(): EnemyModel {
  const { eyeGlow, corona, root: body, hips, spine, head, jaw, tail, crest, limbs, coat, fire, ice, steel } = lycaonRig();
  body.scale.setScalar(LYCAON_BODY_SCALE);
  head.scale.setScalar(0.81);
  const root = new T.Group(),
    ring = new T.Mesh(
      new T.RingGeometry(0.57, 0.62, 64).rotateX(-PI / 2),
      new T.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0, depthWrite: false }),
    );
  ring.position.y = 0.04;
  root.add(body, ring);
  const trail = clawTrail(root, limbs[1].front);
  let t = 0,
    step = 0,
    shape = '',
    full = false,
    claw = false,
    stun = 0,
    dead = 0,
    rage = false;
  const update: EnemyModel['update'] = (dt, o) => {
    const u = clamp(o.progress ?? 0, 0, 1),
      wind = o.state === 'windup',
      strike = o.state === 'strike';
    t += dt;
    if (!dead) rage = (o.phase ?? 1) > 1;
    if (wind && o.move) {
      shape = o.move.shape;
      full = !!o.move.innerRadius;
      claw = !!o.move.parry;
    }
    const ambush = o.move === lycaonMoves.lycaonAmbush;
    const spring = ambush && strike ? 4 * u * (1 - u) : 0;
    const crouch = ambush && wind ? sin(PI * u) : 0;
    body.position.y = .54 * spring;
    const sprint = shape === 'charge' && strike;
    const run = ambush ? 0 : sprint ? 1 : o.moving * (wind ? 1 - smooth(u, 0, 0.21) : 1);
    step += dt * (sprint ? 19 : 3 + Math.min(o.speed, 7) * 1.32);
    const breath = sin(t * 2.9),
      weight = wind ? smooth(u, 0, 0.52) : strike ? 1 - smooth(u, 0.18, 1) : 0;
    const release = wind ? smooth(u, 0.7, 1) : strike ? 1 : 0;
    const howl = shape === 'wave' ? weight : 0,
      arc = shape === 'arc' ? weight : 0;
    const bite = !full && !claw ? arc : 0,
      rake = claw ? arc : 0,
      stomp = full ? arc : 0;
    const power = wind ? smooth(u, 0.17, 0.95) : strike ? 1 - u : 0;
    const hunt = shape === 'charge' ? weight : 0;
    stun = lerp(stun, o.dazed ? 1 : 0, 1 - Math.exp(-dt * 15));
    const fall = smooth(dead, 0.02, 0.67),
      impact = stomp * release;
    const bob = sin(2 * step) * run,
      swing = cos(step) * run;
    const hit = o.hit?.weight ?? 0;
    hips.position.set(
      0.023 * swing,
      0.955 + 0.013 * breath - 0.036 * bob - 0.077 * hunt - 0.16 * crouch - 0.125 * impact - 0.2 * stun - 0.4 * fall,
      -0.589 - 0.107 * hunt + bite * (release * 0.27 - 0.12) + rake * 0.06,
    );
    const lean =
      1.47 +
      0.023 * breath +
      0.14 * hunt + 0.19 * spring * (2 * u - 1) -
      0.11 * howl +
      (0.29 * release - 0.08) * bite +
      0.17 * impact +
      0.13 * stun -
      0.08 * hit;
    const twist = 0.048 * swing + 0.037 * sin(t * 1.6) + rake * (0.18 - 0.39 * release);
    spine.rotation.set(lean, twist, -0.032 * swing - 0.082 * rake, 'YXZ');
    head.position.set(0, 1.19 + 0.17 * bite * release, -0.093 - 0.022 * breath - 0.046 * howl);
    head.rotation.set(
      -lean +
        0.136 +
        0.032 * breath +
        0.32 * stun +
        howl * (-1.04 + release * 1.29) +
        0.16 * bite * release -
        0.19 * stomp +
        0.44 * impact,
      clamp(o.look ?? 0, -0.39, 0.39) - twist * 0.58,
      -0.055 * cos(t * 1.46) - rake * 0.18,
      'XYZ',
    );
    jaw.rotation.x = 0.21 + 0.043 * breath + 0.31 * hunt + 0.41 * spring + 0.52 * howl + 0.49 * stomp + bite * (0.78 - 0.93 * release);
    tail.rotation.set(
      0.16 + 0.24 * run + 0.074 * sin(step) * run,
      0.37 * sin(t * 2.3) + 0.23 * swing - twist * 0.7,
      0.16 * breath,
    );
    crest.rotation.set(
      -0.4 + 0.056 * breath - 0.11 * hunt + howl * (0.7 - 0.86 * release),
      0.041 * sin(t * 2),
      0.058 * sin(t * 1.6),
    );
    crest.position.y = 0.066 + 0.015 * breath + 0.066 * power;
    crest.scale.setScalar((1 + 0.105 * power + (rage ? 0.09 : 0)) * (1 - smooth(dead, 0.15, 0.72)));
    body.rotation.z = fall * 1.04;
    for (const { s, thigh, shin, hind, shoulder, fore, front } of limbs) {
      // Diagonal pairs alternate at a trot. During the bound, fore and hind
      // pairs stretch out together with a short delay between left and right.
      const f = sprint ? step + s * 0.37 : step + (s > 0 ? 0 : PI);
      const stride = sin(f) * run;
      thigh.position.copy(hips.position);
      thigh.position.x += s * 0.153;
      hind.position.set(s * 0.214, 0.271 + 0.19 * Math.max(0, cos(f)) * run, -0.734 + stride * 0.313 + s * 0.046);
      hind.position.z -= .39 * spring;
      hind.position.y += .23 * spring;
      hind.rotation.set(0, s * 0.116, 0);
      chain(thigh, shin, hind, 0.46, 0.46, s, 1);
      shoulder.position
        .set(s * 0.242, 0.809, -0.002)
        .applyQuaternion(spine.quaternion)
        .add(hips.position);
      const swipe = s === 1 ? rake : 0;
      front.position.set(
        s * (0.247 + 0.11 * hunt + 0.106 * impact),
        0.271 + 0.184 * Math.max(0, -cos(f)) * run,
        0.298 - stride * 0.298 - s * 0.06 + 0.093 * hunt + 0.21 * bite * release,
      );
      front.position.z += .43 * spring;
      front.position.y += .22 * spring;
      front.position.lerp(delta.set(0.66 - 0.91 * release, 0.876 - 0.452 * release, 0.437 + 0.642 * release), swipe);
      front.rotation.set(-0.45 * swipe, s * 0.081 + swipe * (0.7 - 1.44 * release), 0.56 * swipe);
      chain(shoulder, fore, front, 0.4, 0.425, s, -1);
    }
    coat.rim.value.setHex(rage ? 0xfd183d : 0x9e4259).multiplyScalar(0.44 + power * 0.71 + 0.064 * breath);
    eyeGlow.opacity = (0.97 + 0.08 * breath + power * 0.38 + (rage ? 0.13 : 0)) * (1 - fall);
    corona.opacity = (0.31 + 0.065 * breath + power * 0.27 + (rage ? 0.14 : 0)) * (1 - fall);
    fire.color.setRGB(1.46 + power, 0.82 + power, 0.88 + power);
    ice.color.setHex(0x69ffff).multiplyScalar(1.55 + power * 1.3);
    trail(dt, !dead && rake > 0.04 && (strike || u > 0.67));
  };
  update(0, { state: 'idle', moving: 0, speed: 0 });
  return {
    root,
    ring,
    update,
    setFlash(v) {
      coat.mat.emissive.setRGB(v * 0.87, v * 0.38, v * 0.28);
    },
    dissolve(progress) {
      dead = progress;
      coat.fade.value = smooth(progress, 0.49, 1);
      fire.visible = ice.visible = steel.visible = progress < 0.76;
    },
    dispose() {
      const mats = new Set<T.Material>();
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          mats.add(o.material);
        }
        if (o instanceof T.Sprite) mats.add(o.material);
      });
      mats.forEach((m) => m.dispose());
    },
  };
}
