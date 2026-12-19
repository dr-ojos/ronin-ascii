import * as THREE from 'three';
import { taperTube } from './beast-art';
import type { CompanionAnimInput } from './companion-models';
import { CLS, markCombatFx, tagMat } from './materials';
import { aura } from './companion-aura';
import { softGlowTex } from './vfx-art';
import { FRAME, type skeletonRig } from './skeleton-art';

type Rig = ReturnType<typeof skeletonRig>;
const { sin, cos, PI } = Math;
const { damp, clamp, lerp, smoothstep } = THREE.MathUtils;

// A ribbon swept between actual blade samples. Its lifetime is measured in seconds.
export function swordTrail(root: THREE.Group, blade: THREE.Group, palette: typeof aura, lance = false) {
  const max = 22,
    subdivisions = 4;
  const history = Array.from({ length: max }, () => ({ base: new THREE.Vector3(), direction: new THREE.Vector3(), age: 1 }));
  const g = new THREE.PlaneGeometry(1, 1, 4, (max - 1) * subdivisions);
  const p = g.attributes.position,
    color = new THREE.Float32BufferAttribute(new Float32Array(p.count * 3), 3);
  g.setAttribute('color', color);
  const m = tagMat(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
    CLS.fx
  );
  const trail = markCombatFx(new THREE.Mesh(g, m));
  trail.visible = false;
  trail.frustumCulled = false;
  root.add(trail);
  const rel = new THREE.Matrix4(),
    v = new THREE.Vector3();
  const base = new THREE.Vector3(),
    axis = new THREE.Vector3();
  const bands = [0, 0.055, 0.16, 0.85, 0],
    width = [0, 0.43, 0.9, 0.986, 1.006];
  let n = 0;
  return (dt: number, active: boolean) => {
    for (let i = 0; i < n; i++) history[i].age += dt;
    while (n && history[n - 1].age > 0.125) n--;
    if (active && dt > 0) {
      blade.updateWorldMatrix(true, false);
      rel.copy(root.matrixWorld).invert().multiply(blade.matrixWorld);
      const row = history.pop()!;
      history.unshift(row);
      row.age = 0;
      n = Math.min(max, n + 1);
      row.base.set(0, 0, lance ? .91 : .32).applyMatrix4(rel);
      row.direction.set(0, lance ? 0 : .105, 1).transformDirection(rel);
    }
    trail.visible = n > 1;
    if (!trail.visible) return;
    // Interpolate directions at constant radius so fast cuts keep their arc at low FPS.
    const segments = (n - 1) * subdivisions;
    for (let i = 0; i <= segments; i++) {
      const sample = Math.min(n - 2, Math.floor(i / subdivisions)),
        f = i / subdivisions - sample;
      const a = history[sample],
        b = history[sample + 1];
      base.lerpVectors(a.base, b.base, f);
      axis.lerpVectors(a.direction, b.direction, f).normalize();
      const fade = (1 - lerp(a.age, b.age, f) / 0.125) ** 2;
      for (let j = 0; j < 5; j++) {
        const k = i * 5 + j;
        v.copy(base).addScaledVector(axis, width[j] * (lance ? .5 : 1.005));
        p.setXYZ(k, v.x, v.y, v.z);
        const brightness = bands[j] * fade;
        const tint = j === 3 ? palette.edge : palette.glow;
        color.setXYZ(k, brightness * tint.r, brightness * tint.g, brightness * tint.b);
      }
    }
    g.setDrawRange(0, segments * 24);
    p.needsUpdate = color.needsUpdate = true;
  };
}

function soul(r: Rig, palette: typeof aura) {
  const flame = tagMat(palette.tint(new THREE.MeshBasicMaterial({ toneMapped: false }), 'edge'), CLS.light);
  const glow = tagMat(
    new THREE.SpriteMaterial({
      map: softGlowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      depthWrite: false,
    }),
    CLS.fx
  );
  palette.tint(glow);
  const dot = new THREE.SphereGeometry(1, 10, 8);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(dot, flame);
    eye.position.set(s * 0.058, 0.079, 0.159);
    eye.scale.set(0.021, 0.009, 0.007);
    eye.rotation.z = s * 0.3;
    const haze = new THREE.Sprite(glow);
    haze.scale.setScalar(0.125);
    haze.position.set(s * 0.058, 0.08, 0.162);
    r.head.add(eye, haze);
  }
  // Luminous orbital fractures taper away from the eyes.
  for (const side of [-1,1]) {
    const fracture = new THREE.Mesh(taperTube([
      [side*.054,.067,.158],[side*.071,.046,.149],[side*.066,.035,.145],[side*.091,.02,.134]
    ],.005,.001,5,7),flame);
    r.head.add(fracture);
  }
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), flame);
  heart.position.set(0, 0.262, 0.034);
  const halo = new THREE.Sprite(glow);
  halo.position.set(0, 0.266, 0.087);
  r.torso.add(heart, halo);
  const edge = new THREE.Mesh(
    taperTube(
      [
        [0, -0.032, 0.16],
        [0, -0.021, 0.5],
        [0, 0.016, 0.88],
        [0, 0.105, 1.32],
      ],
      0.005,
      0.002,
      5,
      18
    ),
    flame
  );
  r.blade.add(edge);
  const embers = tagMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    CLS.fx
  );
  palette.tint(embers);
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(), embers, 18);
  sparks.frustumCulled = false;
  r.torso.add(markCombatFx(sparks));
  const particle = new THREE.Object3D();
  return (t: number, charge: number, run: number) => {
    const pulse = 1 + 0.09 * sin(t * 5) + 0.04 * sin(t * 13) + charge * 0.58;
    heart.rotation.y = t * 2;
    heart.scale.set(pulse, pulse * 1.65, pulse);
    halo.scale.setScalar(0.36 * pulse);
    glow.opacity = 0.82 * pulse;
    for (let i = 0; i < sparks.count; i++) {
      const f = (i * 0.618 + t * (0.62 + 0.07 * (i % 5))) % 1,
        a = i * 2.4 + t;
      const side = i % 2 ? 1 : -1,
        rad = (0.003 + 0.007 * sin(PI * f)) * sin(PI * f) * pulse;
      particle.position.set(
        side * (0.224 + f * 0.121) + 0.046 * sin(a + f * 6),
        0.44 + f * (0.3 + charge * 0.14),
        -0.08 - 0.12 * f - 0.43 * run * f + 0.09 * cos(a)
      );
      particle.rotation.set(-run - 0.22, 0.3, 0.4 * sin(a));
      particle.scale.set(rad, rad * (2 + charge), rad);
      particle.updateMatrix();
      sparks.setMatrixAt(i, particle.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  };
}

export function animateSkeleton(root: THREE.Group, r: Rig, member: number, palette = aura) {
  const { hips, torso, head, jaw, right, left, flag, skirt, tabard } = r;
  const trail = swordTrail(root, r.blade, palette),
    pulse = soul(r, palette);
  const desired = new THREE.Quaternion(),
    euler = new THREE.Euler();
  let time = member * 1.49,
    stride = member * 2.22,
    run = 0,
    sprint = 0,
    lean = 0,
    age = 0,
    hurt = 0;
  // Solve a two-link leg in the sagittal plane, counter-rotate at the ankle.
  function leg(l: Rig['legL'], side: number, step: number, drive: number) {
    const ph = stride + (side > 0 ? 0 : PI),
      lift = Math.max(0, -sin(ph));
    const z = side * (0.162 + 0.094 * step) * (1 - run) + run * (0.33 + 0.071 * sprint) * cos(ph) - hips.position.z;
    const up = run * lift * (0.26 + 0.14 * sprint) + drive * Math.max(0, side) * 0.115;
    const y = hips.position.y - FRAME.thighDrop - FRAME.ankle - up;
    const spread = 0.087 + 0.03 * step - 0.048 * run;
    const down = Math.hypot(y, spread),
      d = Math.min(Math.hypot(down, z), FRAME.thigh + FRAME.shin);
    const { thigh, shin } = FRAME;
    const bend = Math.acos(clamp((thigh * thigh + d * d - shin * shin) / (2 * d * thigh), -1, 1));
    const knee = Math.acos(clamp((d * d - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1));
    l.hip.rotation.set(-Math.atan2(z, down) - bend, 0, side * Math.atan2(spread, y), 'ZXY');
    l.knee.rotation.x = knee;
    l.foot.rotation.set(-l.hip.rotation.x - knee + run * lift * 0.5, -side * 0.11, -l.hip.rotation.z);
  }
  function update(dt: number, o: CompanionAnimInput) {
    age += dt;
    time += dt;
    const wind = o.state === 'windup',
      hit = o.state === 'strike',
      p = o.attackProg ?? 0;
    const style = (o.attackStyle ?? member) % 4;
    const direction = style % 2 ? -1 : 1;
    const raise = wind ? smoothstep(p, 0, 0.61) : hit ? 1 - smoothstep(p, 0.38, 1) : 0;
    const sweep = wind ? 0.5 * smoothstep(p, 0.61, 1) : hit ? 0.5 + 0.5 * smoothstep(p, 0, 0.47) : 0;
    const follow = wind || hit ? sin(PI * sweep) * raise : 0;
    const twist = direction * (2 * sweep - 1) * raise;
    const rise = 1 - smoothstep(age, 0, 0.42);
    run = damp(run, o.moving, 14, dt);
    sprint = damp(sprint, o.sprinting ?? 0, 9, dt);
    lean = damp(lean, clamp(o.turnRate ?? 0, -7, 7) * 0.035, 9, dt);
    // Match the player rig's distance-based walk/run cycle and cadence cap.
    const strideLength = lerp(1.45, 2.75, smoothstep(o.speed, 2.2, 4.4));
    stride += dt * run * 2 * PI * Math.min(2.6, o.speed / strideLength);
    const swing = cos(stride) * run,
      breath = sin(time * 2.22);
    hips.position.set(
      0.042 * swing + 0.036 * twist,
      FRAME.hipsY - 0.071 - 0.046 * run + 0.047 * Math.abs(sin(stride)) * run - 0.091 * raise + 0.007 * breath - 0.21 * rise,
      0.13 * follow - 0.039 * raise
    );
    leg(r.legL, 1, raise, wind ? sin(PI * p) : 0);
    leg(r.legR, -1, raise, 0);
    torso.rotation.set(
      0.18 + run * (0.21 + 0.12 * sprint) + 0.034 * breath + 0.21 * follow + 0.56 * rise - 0.22 * hurt,
      0.12 + 0.21 * swing + 0.7 * twist,
      -lean - 0.078 * twist + 0.12 * hurt,
      'YXZ'
    );
    head.rotation.set(
      -torso.rotation.x * 0.87 + 0.055 - 0.12 * raise + 0.26 * rise,
      -torso.rotation.y * 0.83 + 0.11 * sin(time * 1.18) * (1 - raise),
      0.052 * sin(time * 0.81) + 0.08 * hurt - .14 * twist + .075 * sin(time * 1.7) ** 9
    );
    jaw.rotation.x = 0.023 + 0.038 * (1 + breath) + 0.29 * follow + 0.14 * hurt;

    const high = style >= 2;
    const draw = high ? 1.04 : 0.42;
    right.arm.rotation.set(
      lerp(-0.28 - 0.52 * swing, -1.23 - draw * (1 - sweep) + 0.53 * sweep, raise),
      twist * 0.82,
      -0.34 - 0.1 * raise,
      'YXZ'
    );
    right.elbow.rotation.x = lerp(-0.89 - 0.22 * run, -0.68 + 0.51 * follow, raise);
    left.arm.rotation.set(-0.25 + 0.79 * swing + 0.38 * follow - 0.49 * raise, -0.42 * twist, 0.29 + 0.48 * follow, 'YXZ');
    left.elbow.rotation.x = -0.87 - 0.36 * run - 0.63 * raise + 0.82 * follow;
    left.wrist.rotation.z = 0.14 + 0.21 * breath - .43 * follow;
    right.shoulder.rotation.set(0.38 * right.arm.rotation.x, 0, -0.11 - 0.35 * raise);
    left.shoulder.rotation.set(0.36 * left.arm.rotation.x, 0, 0.13 + 0.27 * follow);
    // Set blade direction in character space, while the entire grip stays in the palm.
    const yaw = lerp(-0.48 - 0.72 * run + 0.05 * breath, 1.78 * direction * (sweep * 2 - 1), raise);
    const pitch = lerp(0.63 - 0.36 * run + 0.05 * swing, lerp(high ? -1.28 : -0.43, 0.66, sweep) + 0.17 * follow, raise);
    desired.setFromEuler(euler.set(pitch, yaw, 0.15 * direction * raise, 'YXZ'));
    right.wrist.quaternion
      .copy(torso.quaternion)
      .multiply(right.arm.quaternion)
      .multiply(right.elbow.quaternion)
      .invert()
      .multiply(desired);
    skirt.rotation.x = damp(skirt.rotation.x, 0.11 + 0.52 * run + 0.13 * raise + 0.09 * swing, 9, dt);
    tabard.rotation.x = damp(tabard.rotation.x, -0.23 - 0.43 * run - 0.18 * raise - 0.14 * swing, 12, dt);
    flag.rotation.x = damp(flag.rotation.x, 0.32 + 0.33 * run + 0.07 * raise + 0.12 * sin(time * 5), 7, dt);
    flag.rotation.z = damp(flag.rotation.z, (member % 2 ? 1 : -1) * 0.38 + 0.22 * sin(time * 3) + 0.53 * twist - lean, 8, dt);
    flag.rotation.y = damp(flag.rotation.y, -.52 * twist + .18 * swing + .15 * sin(time * 3.4), 6, dt);
    skirt.rotation.z = damp(skirt.rotation.z, -.26 * twist + .1 * swing, 7, dt);
    pulse(time, raise + rise + .48 * follow, run);
    trail(dt, (wind && p > 0.6) || (hit && p < 0.54));
  }
  return {
    update,
    setFlash(v: number) {
      hurt = age > 0.45 ? v : 0;

    },
  };
}
