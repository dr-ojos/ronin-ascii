import * as T from 'three';
import { blackAura } from './wezaemon-aura';
import { CLS, markCombatFx, tagMat } from './materials';
import type { EnemyModel } from './types';
import { wezaemonRig, type wetzermonArmorRig } from './wezaemon-art';

const { sin, cos, PI } = Math,
  { smoothstep: smooth, lerp } = T.MathUtils;
const V = T.Vector3;
type Rig = ReturnType<typeof wezaemonRig>;

// One reusable strip buffer for silk, blade afterimages or lightning filaments.
function ribbon(parent: T.Group, segments: number, color: number, glow = false) {
  const geo = new T.BufferGeometry(),
    idx: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const pos = new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3).setUsage(T.DynamicDrawUsage);
  const rgb = new T.BufferAttribute(new Float32Array((segments + 1) * 6).fill(1), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', rgb);
  geo.setIndex(idx);
  const mat = new T.MeshBasicMaterial({
    color,
    side: T.DoubleSide,
    vertexColors: true,
    transparent: glow,
    depthWrite: !glow,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
    toneMapped: false,
  });
  if (glow) tagMat(mat, CLS.fx);
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  parent.add(mesh);
  return {
    pos,
    rgb,
    mesh,
    mat,
    finish(n = segments) {
      geo.setDrawRange(0, n * 6);
      pos.needsUpdate = true;
      rgb.needsUpdate = true;
    },
  };
}

function bladeTrail(body: T.Group) {
  const trail = ribbon(body, 20, 0x83faff, true);
  markCombatFx(trail.mesh);
  // The fine white line follows the actual tip, with a translucent wake behind it.
  const trailUv = [];
  for (let i = 0; i <= 20; i++) trailUv.push(i / 20, 0, i / 20, 1);
  trail.mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(trailUv, 2));
  const before = trail.mat.onBeforeCompile;
  trail.mat.customProgramCacheKey = () => 'wezaemon-film';
  trail.mat.onBeforeCompile = (shader, renderer) => {
    before.call(trail.mat, shader, renderer);
    shader.vertexShader =
      'varying vec2 filmUv;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfilmUv = uv;');
    shader.fragmentShader =
      'varying vec2 filmUv;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float v=filmUv.y;
      float thread = sin(66.*v + filmUv.x*18.)*.5+.5;
      float fade = pow(v,3.)*(.26+.25*thread*thread);
      float rim = smoothstep(.92,.99,v);
      outgoingLight = outgoingLight*(fade+rim*1.7)+vec3(rim)*length(outgoingLight)*.6;
      #include <opaque_fragment>`
      );
  };
  const p = new V();
  const past = Array.from({ length: 21 }, () => ({ a: new V(), b: new V(), t: 0 }));
  let last = -1;
  return (t: number, swing: boolean, tint: number, base: T.Vector3, tip: T.Vector3, inverse: T.Matrix4) => {
    if (swing && t > last) {
      if (last >= 0 && t - last > 0.09) for (const sample of past) sample.t = 0;
      const old = past.pop()!;
      old.a.copy(base);
      old.b.copy(tip);
      old.t = t;
      past.unshift(old);
      last = t;
    }
    let count = 0;
    for (const sample of past) {
      const fade = 1 - (t - sample.t) / 0.175;
      if (sample.t <= 0 || fade <= 0) break;
      const i = count++ * 2;
      p.copy(sample.a)
        .lerp(sample.b, 0.85 * (1 - fade))
        .applyMatrix4(inverse);
      trail.pos.setXYZ(i, p.x, p.y, p.z);
      p.copy(sample.b).applyMatrix4(inverse);
      trail.pos.setXYZ(i + 1, p.x, p.y, p.z);
      trail.rgb.setXYZ(i, 0, 0, 0);
      trail.rgb.setXYZ(i + 1, fade, fade, fade);
    }
    trail.mat.color.setHex(tint);
    trail.mat.opacity = 0.8;
    trail.finish(Math.max(0, count - 1));
  };
}

export function regalia(r: Rig | ReturnType<typeof wetzermonArmorRig>) {
  const silk = r.strips.map((st) => ({ ...st, strip: ribbon(st.base, 24, st.cloth ? 0xa63b2d : 0x6edade) }));
  const sparks = ribbon(r.body, 13 * 3 * 8, 0xffffff, true);
  const trail = 'blade' in r ? bladeTrail(r.body) : undefined;
  markCombatFx(sparks.mesh);
  // Leave a degenerate triangle pair between independent 13-point filaments.
  const index = sparks.mesh.geometry.index!;
  for (let i = 12; i < index.count / 6; i += 13) index.array.fill(0, i * 6, (i + 1) * 6);
  const inverse = new T.Matrix4(),
    base = new V(),
    tip = new V(),
    p = new V(),
    normal = new V();
  const origin = new V(),
    end = new V(),
    fork = new V(),
    color = new T.Color();
  let write = 0;
  return (t: number, surge: number, swing: boolean, phase: number, moving: number) => {
    const hot = phase === 3,
      tint = hot ? 0xff3519 : 0x41ebff,
      blue = hot ? 0xff7849 : 0x35dfff;
    r.eyes.color.setHex(hot ? 0xff5138 : trail ? 0xabffff : 0x80ffff).multiplyScalar(1 + surge * 2);
    r.body.updateWorldMatrix(true, false);
    inverse.copy(r.body.matrixWorld).invert();
    for (const { strip, side, cloth } of silk) {
      const k = cloth ? 1 : side,
        len = (cloth ? 375 : 620) * (1 + surge * 0.23);
      for (let i = 0; i <= 24; i++) {
        const u = i / 24,
          f = t * (6 + 2 * moving) - u * 8 + side * 1.4;
        const x = (cloth ? -1 : k) * u * (len * (cloth ? 1 : 0.68) + sin(f) * 59),
          y = u * (side * 69 + sin(f) * 66 + surge * 85),
          z = -len * u * ((cloth ? 0.32 : 0.8) + moving * 0.38);
        const w = (cloth ? 18 : 23) * (1 - u ** 7),
          v = 0.74 + 0.23 * cos(f);
        strip.pos.setXYZ(i * 2, x, y - w, z + w * sin(f));
        strip.pos.setXYZ(i * 2 + 1, x, y + w, z - w * sin(f));
        strip.rgb.setXYZ(i * 2, v * 0.57, v * 0.57, v * 0.57);
        strip.rgb.setXYZ(i * 2 + 1, v, v, v);
      }
      strip.finish();
    }
    if ('blade' in r) {
      r.bladeLight.color.setHex(hot ? 0xff632a : 0x68fbff);
      r.blade.update(t, surge, hot);
      r.blade.guard.getWorldPosition(base);
      r.blade.tip.getWorldPosition(tip);
      trail?.(t, swing, tint, base, tip, inverse);
      base.applyMatrix4(inverse);
      tip.applyMatrix4(inverse);
    }
    // The wearable visor glows steadily at rest and discharges on attacks.
    if (!trail && surge <= 0.3) {
      sparks.finish(0);
      return;
    }
    write = 0;
    const flicker = Math.floor(t * 27);
    // Crossed tapered strips keep each discharge legible from above and from the front.
    function bolt(from: T.Vector3, to: T.Vector3, seed: number, width: number, scatter: number, hue: number) {
      color.setHex(hue);
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i <= 12; i++) {
          const u = i / 12,
            d = sin(PI * u) * scatter,
            f = seed * 83 + i * 23.13 + flicker * 7.7;
          p.copy(from).lerp(to, u);
          p.x += d * sin(f * 2.3);
          p.y += d * cos(f * 0.83);
          p.z += d * sin(f * 0.32);
          const w = width * (1 - u * 0.94) * (layer === 2 ? 3.5 : 1),
            v = layer === 2 ? 0.09 : 1.35;
          normal.set(layer === 1 ? w : 0, layer === 1 ? 0 : w, w * 0.38);
          for (let j = 0; j < 2; j++) {
            const q = j === 0 ? -1 : 1,
              k = write * 2 + j;
            sparks.pos.setXYZ(k, p.x + normal.x * q, p.y + normal.y * q, p.z + normal.z * q);
            sparks.rgb.setXYZ(k, color.r * v, color.g * v, color.b * v);
          }
          write++;
        }
      }
    }
    for (const s of [-1, 1]) {
      const eye = origin
        .set(s * 49, trail ? 61 : 14, trail ? 155 : 162)
        .applyMatrix4(r.head.matrixWorld)
        .applyMatrix4(inverse);
      end.copy(eye);
      end.x += s * (90 + surge * 170 + 35 * sin(t * 13));
      end.y += 54 + surge * 67;
      end.z -= 55;
      bolt(eye, end, s, 3 + surge * 4, 7 + surge * 22, tint);
      if (surge > 0.3) {
        fork.copy(eye).lerp(end, 0.43);
        end.y += 58;
        end.x += s * 53;
        bolt(fork, end, s + 22, 3 + surge * 1.5, 24, tint);
      }
    }
    if (trail && (surge > 0.06 || phase > 1)) {
      bolt(base, tip, 4, 7 + surge * 8, 50 + surge * 91, blue);
      for (let i = 0; i < 3; i++) {
        origin.copy(base).lerp(tip, 0.2 + i * 0.27);
        end
          .copy(origin)
          .add(new V(sin(flicker + i) * 218, 180 * cos(flicker + i * 4), 130 * sin(i * 7 + flicker)).multiplyScalar(0.55 + surge));
        bolt(origin, end, i + 6, 6 + surge * 5, 48, blue);
      }
    }
    sparks.finish(write - 1);
  };
}

export function createWezaemon(dark = false): EnemyModel {
  const r = wezaemonRig(dark),
    { root, hips, spine, head, hair, limbs, hilt } = r;
  const ring = new T.Mesh(
    new T.RingGeometry(0.49, 0.53, 64),
    new T.MeshBasicMaterial({ color: dark ? 0xb339ff : 0x72faff, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })
  );
  ring.rotation.x = -PI / 2;
  ring.position.y = 0.048;
  root.add(ring);
  const animateFx = regalia(r);
  const aura = dark ? blackAura(root) : undefined;
  let t = 0,
    step = 0,
    shape = 'arc',
    spin = false,
    stance = 0,
    recovery = 1,
    stun = 0;
  const up = new V(0, 1, 0),
    q = new T.Quaternion(),
    target = new T.Quaternion(),
    angles = new T.Euler();
  hilt.rotation.set(PI / 2, 1.75, 0);
  // A follow-up can start before the preceding recovery ends. Carry the
  // actual pose over the boundary, including both knees and the weapon wrist.
  const joints = [hips, spine, head, hair, ...limbs.flatMap((l) => [l.thigh, l.shin, l.skirt, l.arm, l.fore, l.hand])].map((node) => ({
    node,
    from: new T.Quaternion(),
    pos: new V(),
  }));
  let blend = 1,
    previous = 'idle';
  function update(dt: number, o: Parameters<EnemyModel['update']>[1]) {
    t += dt;
    step += dt * o.moving * (4 + o.speed * 1.13);
    const wind = o.state === 'windup',
      strike = o.state === 'strike',
      u = T.MathUtils.clamp(o.progress ?? 0, 0, 1);
    if ((wind && previous !== 'windup' && recovery < 1) || (previous === 'windup' && !strike && !wind)) {
      for (const { node, from, pos } of joints) {
        from.copy(node.quaternion);
        pos.copy(node.position);
      }
      blend = 0;
      if (!wind) recovery = 1;
    }
    previous = o.state;
    if (wind) {
      shape = o.move?.shape ?? (o.style === 'charge' ? 'charge' : o.style === 'cast' ? 'zones' : 'arc');
      spin = o.style === 'spin' || (o.move?.angle ?? 0) > 3;
    }
    const charge = shape === 'charge',
      cast = shape === 'zones',
      wave = shape === 'wave';
    const damp = (rate: number) => 1 - Math.exp(-dt * rate);
    stance = lerp(stance, o.fighting ? 1 : 0, damp(6));
    stun = lerp(stun, o.dazed ? 1 : 0, damp(11));
    // The hips launch first. The sword overtakes the shoulders at contact, then
    // decelerates into a low follow-through even after the AI clears its attack.
    if (wind || strike) recovery = 0;
    else recovery = Math.min(1, recovery + dt / (cast ? 0.53 : charge ? 0.32 : 0.42));
    const ready = (wind ? smooth(u, 0, 0.63) : strike ? 1 : 1 - smooth(recovery, 0, 1)) * (1 - stun);
    const strikeStart = charge ? 0.79 : cast ? 0.73 : spin ? 0.54 : 0.69;
    const drive = wind ? smooth(u, strikeStart - 0.16, 0.98) : 1;
    const flight = charge && strike ? sin(PI * u) : 0;
    const brake = charge && strike ? sin(PI * smooth(u, 0.55, 1)) : 0;
    const gather = wind ? sin(PI * smooth(u, 0.17, strikeStart + 0.08)) : 0;
    const impact = wind ? 0.66 * smooth(u, strikeStart, 1) : strike ? 0.66 + 0.34 * smooth(u, 0, 0.72) : 1;
    const coil = ready * (1 - impact),
      follow = ready * impact,
      arc = ready * sin(impact * PI);
    const rear = ready * (1 - drive),
      front = ready * drive;
    const bow = wind ? sin(PI * smooth(u, 0.01, 0.5)) : 0;
    const m = o.moving * (1 - ready),
      walk = sin(step) * m;
    const breath = sin(t * 2.38),
      shift = sin(t * 1.32 + 0.5),
      idle = (1 - ready) * (1 - m) * (1 - stun);
    const pitch = charge
      ? 0.49 * coil + 0.76 * follow + 0.16 * flight - 0.25 * brake
      : cast
        ? -0.32 * coil + 0.64 * follow
        : wave
          ? -0.27 * coil + 0.52 * follow
          : 0.18 * coil + 0.46 * follow;
    const bank = gather * (cast ? 0.12 : -0.21) + arc * 0.17 - 0.19 * brake;
    const twist = cast
      ? -0.45 * coil + 0.51 * follow
      : spin
        ? -0.94 * coil + 0.84 * follow
        : charge
          ? -0.79 * coil + 0.42 * follow + 0.43 * flight
          : -1.02 * coil + 0.98 * follow;
    const hit = o.hit?.weight ?? 0;
    const crouch =
      (charge
        ? 261 * rear + 224 * front
        : cast
          ? -41 * rear + 214 * front
          : spin
            ? 198 * rear + 146 * front
            : 126 * rear + 189 * front) +
      129 * bow +
      66 * gather +
      84 * brake -
      87 * flight +
      stun * 188 +
      stance * 65 +
      idle * (44 + 12 * breath + 10 * shift);
    const turn = spin ? 2 * PI * impact : 0;
    const hipYaw = -0.22 * idle + (0.46 * front - 0.46 * rear - 0.1 * gather) - walk * 0.16;
    const sideShift = idle * (20 + shift * 36) + 22 * walk - 123 * rear + 135 * front + 46 * flight;
    const forward = idle * (16 + 24 * shift) - rear * (charge ? 161 : 98) + front * (charge ? 315 : 228) - 90 * brake;
    hips.rotation.y = turn + hipYaw;
    hips.position.set(
      sideShift * cos(turn) + forward * sin(turn),
      1095 - crouch - 50 * m - 12 * m * cos(step * 2),
      forward * cos(turn) - sideShift * sin(turn)
    );
    const roll = bank + idle * (0.062 + 0.045 * shift) - 0.18 * rear + 0.22 * front + walk * 0.05 + (o.hit?.x ?? 0) * hit * 0.2;
    spine.rotation.set(
      0.04 + pitch + 0.31 * bow + stun * 0.64 + m * 0.22 - 0.22 * hit + idle * (0.055 + 0.04 * breath),
      twist - hipYaw * 0.71 + walk * 0.27 + idle * (0.17 + 0.09 * shift),
      roll,
      'YXZ'
    );
    spine.position.y = 125 + breath * 6 - 24 * bow;
    head.rotation.set(
      0.095 + breath * 0.03 + 0.27 * stun - pitch * 0.63 - 0.12 * bow,
      -0.77 * twist - idle * (0.14 + 0.1 * shift) + T.MathUtils.clamp(o.look ?? 0, -0.6, 0.6),
      -0.65 * roll
    );
    hair.rotation.set(-0.18 - 0.36 * m - 0.7 * arc + 0.1 * sin(t * 4), -0.6 * twist, 0.17 * sin(t * 3) - roll);
    for (const { s, thigh, shin, skirt, arm, fore, hand } of limbs) {
      // Solve in pelvis space against independent foot targets. The supporting
      // foot stays on the floor as the pelvis changes direction above it.
      const lead = s > 0;
      const stride = lead ? ready * (charge ? 398 : 278) * drive - 168 * flight : -front * 73 - 216 * flight;
      const stamp = lead ? ready * sin(PI * drive) * 145 + sin(PI * recovery) * front * 96 : 0;
      const lift = Math.max(0, cos(step) * s) * m * 162 + stamp + (lead ? 223 * flight : front * (charge ? 191 : 83) + 146 * flight);
      const dz = s * (147 + stance * 59 + walk * 353) + stride - forward;
      const dx = s * (268 + stance * 42 + ready * 48) - sideShift;
      const z = dz * cos(hipYaw) + dx * sin(hipYaw);
      const x = dx * cos(hipYaw) - dz * sin(hipYaw) - thigh.position.x;
      const y = hips.position.y - lift;
      const d = Math.min(1109, Math.hypot(x, y, z));
      const bend = Math.acos((505 * 505 + d * d - 605 * 605) / (1010 * d));
      thigh.rotation.set(-Math.atan2(z, Math.hypot(x, y)) - bend, 0, Math.atan2(x, y), 'ZXY');
      shin.rotation.x = bend + Math.asin((505 * sin(bend)) / 605);
      skirt.rotation.z = s * (0.36 + Math.max(0, -thigh.rotation.x) * 0.32);
      skirt.rotation.x = 0.38 * thigh.rotation.x;
      const sword = !lead;
      const reach = sword
        ? cast
          ? 2.61 * coil + 1.6 * follow
          : charge
            ? 0.13 * coil + 1.61 * follow + 0.23 * flight
            : 0.54 * coil + 1.49 * follow + arc * 0.54
        : cast
          ? 1.21 * follow + 0.69 * coil
          : 1.23 * coil - 0.76 * follow - 0.43 * flight;
      const flare = sword ? (cast ? 0.26 * ready : 1.03 * coil - 0.34 * follow) : 0.57 * ready;
      const float = sin(t * 2.38 - 0.68 * s);
      const relaxed = sword ? -0.13 + 0.12 * shift : 0.15 + 0.17 * float;
      arm.rotation.set(
        0.14 - reach - s * 0.54 * walk + idle * relaxed - 0.08 * stance,
        sword ? -0.31 * coil + 0.41 * follow : -0.36 * coil,
        s * (0.26 + flare + 0.065 * float + idle * (sword ? 0.11 : 0.17)),
        'YXZ'
      );
      fore.rotation.set(
        -0.39 -
          0.16 * stance -
          (sword ? 0.86 * coil + 0.16 * follow : 0.45 * coil) -
          m * 0.48 +
          idle * (sword ? -0.23 - 0.13 * float : -0.25 + 0.15 * shift),
        0,
        -s * (0.15 + 0.2 * idle)
      );
      if (sword) {
        // Aim in the turning body's frame. Torso roll and hip torque should
        // move the guard without flipping the tip back through the helmet.
        const yaw =
          -1.39 * (1 - ready) +
          (cast
            ? -0.36 * coil + 0.37 * follow
            : charge
              ? -2.28 * coil + 0.42 * follow + 0.54 * flight
              : spin
                ? -1.62 * coil + 0.93 * follow
                : -2.32 * coil + 1.58 * follow + 0.35 * arc);
        const bladePitch =
          (0.38 - 0.28 * stance) * (1 - ready) +
          (cast
            ? -1.47 * coil + 0.42 * follow
            : charge
              ? 0.07 * coil + 0.24 * follow - 0.29 * flight
              : wave
                ? -1.17 * coil + 0.25 * follow
                : spin
                  ? -0.18 * coil + 0.13 * follow
                  : -0.54 * coil + 0.39 * follow);
        target.setFromEuler(
          angles.set(
            bladePitch + 0.09 * idle * float - 0.16 * arc,
            yaw + 0.14 * idle * shift,
            0.04 + twist * 0.37 - 0.22 * roll,
            'YXZ'
          )
        );
        q.setFromAxisAngle(up, hipYaw)
          .multiply(spine.quaternion)
          .multiply(arm.quaternion)
          .multiply(fore.quaternion)
          .invert()
          .multiply(target);
        hand.quaternion.copy(q);
      } else hand.rotation.set(-0.12 - 0.37 * ready + 0.08 * float, -0.17 - 0.32 * coil, 0.08 + roll);
    }
    if (blend < 1) {
      blend = Math.min(1, blend + dt / 0.17);
      const amount = 1 - smooth(blend, 0, 1);
      for (const { node, from, pos } of joints) {
        node.quaternion.slerp(from, amount);
        node.position.lerp(pos, amount);
      }
    }
    const surge = wind ? smooth(u, 0.12, 0.9) : strike ? 1 - u : 0;
    aura?.update(t, surge, o.phase ?? 1);
    animateFx(t, surge, (wind && impact > 0.01) || (strike && u < 0.81), o.phase ?? 1, m + flight + arc * 0.56);
  }
  update(0, { moving: 0, speed: 0, state: 'idle' });
  return {
    root,
    ring,
    update,
    setFlash(v) {
      r.armor.emissive.setRGB(v * 0.85, v * 0.41, v * 0.28);
    },
    dispose() {
      const materials = new Set<T.Material>();
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          materials.add(o.material);
        }
      });
      materials.forEach((m) => m.dispose());
      aura?.dispose();
      r.surface.dispose();
    },
  };
}
