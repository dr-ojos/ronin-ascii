import * as T from 'three';
import { CLS, markCombatFx, tagMat } from './materials';
import type { EnemyModel } from './types';
import { wezaemonRig } from './wezaemon-art';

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

function regalia(r: Rig) {
  const silk = r.strips.map((st) => ({ ...st, strip: ribbon(st.base, 24, st.cloth ? 0xa63b2d : 0x6edade) }));
  const sparks = ribbon(r.body, 13 * 3 * 8, 0xffffff, true),
    trail = ribbon(r.body, 20, 0x83faff, true);
  markCombatFx(sparks.mesh);
  markCombatFx(trail.mesh);
  // Leave a degenerate triangle pair between independent 13-point filaments.
  const index = sparks.mesh.geometry.index!;
  for (let i = 12; i < index.count / 6; i += 13) index.array.fill(0, i * 6, (i + 1) * 6);
  const inverse = new T.Matrix4(),
    a = new V(),
    b = new V(),
    p = new V(),
    normal = new V();
  const origin = new V(),
    end = new V(),
    fork = new V(),
    color = new T.Color();
  const past = Array.from({ length: 21 }, () => ({ a: new V(), b: new V(), t: 0 }));
  let last = -1,
    write = 0;
  return (t: number, surge: number, swing: boolean, phase: number, moving: number) => {
    const hot = phase === 3,
      tint = hot ? 0xff3519 : 0x41ebff,
      blue = 0x35dfff;
    r.eyes.color.setHex(hot ? 0xff5138 : 0xabffff).multiplyScalar(1 + surge * 2);
    r.bladeLight.color.setHex(0xcdffff);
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
    const base = r.guard.getWorldPosition(a),
      tip = r.tip.getWorldPosition(b);
    if (swing && t > last) {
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
    base.applyMatrix4(inverse);
    tip.applyMatrix4(inverse);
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
        .set(s * 49, 61, 155)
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
    if (surge > 0.06 || phase > 1) {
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

export function createWezaemon(): EnemyModel {
  const r = wezaemonRig(),
    { root, hips, spine, head, hair, limbs, hilt } = r;
  const ring = new T.Mesh(
    new T.RingGeometry(0.49, 0.53, 64),
    new T.MeshBasicMaterial({ color: 0x72faff, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })
  );
  ring.rotation.x = -PI / 2;
  ring.position.y = 0.048;
  root.add(ring);
  const animateFx = regalia(r);
  let t = 0,
    step = 0,
    shape = 'arc',
    spin = false,
    stance = 0,
    stun = 0;
  const q = new T.Quaternion(),
    target = new T.Quaternion(),
    angles = new T.Euler();
  hilt.rotation.x = PI / 2;
  function update(dt: number, o: Parameters<EnemyModel['update']>[1]) {
    t += dt;
    step += dt * o.moving * (4 + o.speed * 1.13);
    const wind = o.state === 'windup',
      strike = o.state === 'strike',
      u = T.MathUtils.clamp(o.progress ?? 0, 0, 1);
    if (wind) {
      shape = o.move?.shape ?? (o.style === 'charge' ? 'charge' : o.style === 'cast' ? 'zones' : 'arc');
      spin = o.style === 'spin' || (o.move?.angle ?? 0) > 3;
    }
    const charge = shape === 'charge',
      cast = shape === 'zones',
      wave = shape === 'wave';
    stance = lerp(stance, o.fighting ? 1 : 0, 1 - Math.exp(-dt * 6));
    stun = lerp(stun, o.dazed ? 1 : 0, 1 - Math.exp(-dt * 11));
    const ready = wind ? smooth(u, 0, 0.58) : strike ? 1 - smooth(u, charge ? 0.71 : 0.26, 1) : 0;
    const impact = wind ? 0.54 * smooth(u, spin ? 0.64 : 0.8, 1) : strike ? 0.54 + 0.46 * smooth(u, 0, charge ? 0.64 : 0.52) : 0;
    const arc = sin(impact * PI) * ready,
      coil = ready * (1 - impact),
      follow = ready * impact;
    const m = o.moving * (1 - ready),
      walk = sin(step) * m,
      breath = sin(t * 2.55);
    const lean = charge ? 0.64 : cast ? 0.12 : 0.32;
    const twist = cast ? -0.19 * ready : spin ? -1.25 * coil + 1.42 * follow : -0.86 * coil + 1.13 * follow;
    const hit = o.hit?.weight ?? 0;
    const crouch = ready * (charge ? 183 : cast ? 42 : 112) + stun * 180 + stance * 32;
    hips.rotation.y = (spin ? 2 * PI * impact : 0) + twist * 0.28 - walk * 0.16;
    hips.position.set(22 * walk, 1102 - crouch - 38 * m - 13 * m * cos(step * 2), ready * (charge ? 180 : 75) * impact);
    spine.rotation.set(
      0.025 + ready * lean + stun * 0.64 + m * 0.19 - 0.22 * hit,
      twist * 0.72 + walk * 0.27 + stance * 0.15,
      arc * 0.18 + walk * 0.036 + (o.hit?.x ?? 0) * hit * 0.2,
      'YXZ'
    );
    spine.position.y = 125 + breath * 4;
    head.rotation.set(
      0.032 + breath * 0.018 + 0.27 * stun - ready * lean * 0.62,
      -0.7 * twist - stance * 0.14 + T.MathUtils.clamp(o.look ?? 0, -0.6, 0.6),
      -arc * 0.13
    );
    hair.rotation.set(-0.1 - 0.36 * m - 0.66 * arc + 0.085 * sin(t * 4), -0.6 * twist, 0.13 * sin(t * 3));
    for (const { s, thigh, shin, skirt, arm, fore, hand } of limbs) {
      // Solve the knee from the hip height and the moving foot, keeping the support leg grounded.
      const lift = Math.max(0, cos(step) * s) * m * 162;
      const z = s * (85 + stance * 91 + ready * 180 + walk * 353);
      const x = s * (100 + stance * 49 + ready * 104);
      const y = hips.position.y - lift;
      const d = Math.min(1109, Math.hypot(x, y, z));
      const bend = Math.acos((505 * 505 + d * d - 605 * 605) / (1010 * d));
      thigh.rotation.set(-Math.atan2(z, y) - bend, 0, Math.atan2(x, y), 'ZXY');
      shin.rotation.x = bend + Math.asin((505 * sin(bend)) / 605);
      skirt.rotation.z = s * (0.36 + Math.max(0, -thigh.rotation.x) * 0.32);
      skirt.rotation.x = 0.38 * thigh.rotation.x;
      const sword = s < 0;
      const reachBase = sword
        ? cast
          ? 2.46 * coil + 1.05 * follow
          : charge
            ? 0.41 * coil + 1.32 * follow
            : 0.37 * coil + 1.53 * follow + arc * 0.57
        : cast
          ? 1.22 * follow
          : 0.82 * coil - 0.48 * follow;
      const reach = reachBase + s * 0.57 * walk + 0.065 * breath + 0.18 * stance;
      const flare = sword ? (cast ? 0.16 * ready : 0.86 * coil - 0.45 * follow) : 0.48 * ready;
      arm.rotation.set(0.15 - reach, sword ? -0.21 * coil + 0.94 * follow : 0, s * (0.23 + flare + 0.05 * breath), 'YXZ');
      fore.rotation.set(-0.31 - 0.17 * stance - (sword ? 0.66 * coil + 0.28 * follow : 0.36 * coil) - m * 0.48, 0, -s * 0.13);
      if (sword) {
        // Aim the grip in torso space. The edge, lightning and trail inherit this transform.
        const yaw = cast
          ? -1.18 + 0.91 * ready
          : charge
            ? -1.29 - 0.79 * coil + 1.32 * follow
            : -1.27 - 1.12 * coil + 2.7 * follow + 1.16 * arc;
        const pitch = cast
          ? 0.34 - 1.79 * coil - 0.34 * follow
          : 0.37 + 0.04 * breath - 0.29 * stance - (wave ? 1.37 : 0.52) * coil + 0.16 * follow - 0.26 * arc;
        target.setFromEuler(angles.set(pitch, yaw, 0.18 + twist * 0.44, 'YXZ'));
        q.copy(arm.quaternion).multiply(fore.quaternion).invert().multiply(target);
        hand.quaternion.copy(q);
      } else hand.rotation.set(-0.08 - 0.17 * ready, -0.12, 0.06);
    }
    const surge = wind ? smooth(u, 0.12, 0.9) : strike ? 1 - u : 0;
    animateFx(t, surge, (wind && impact > 0.01) || (strike && u < 0.81), o.phase ?? 1, m);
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
      r.surface.dispose();
    },
  };
}
