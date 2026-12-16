import * as T from 'three';
import { createCrystalMaterial, crystalTimeUniform } from './beast-art';
import { prismArt, silkArt } from './arachnid-art';
import { mangaFinish } from './manga-art';
import { CLS, markCombatFx, tagMat } from './materials';
import type { BeastLook } from './beasts';
import type { EnemyModel } from './types';

const { smoothstep, lerp, damp } = T.MathUtils;
const forward = new T.Vector3(0, 0, 1),
  delta = new T.Vector3();
const sin = Math.sin,
  pi = Math.PI;
function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const part = new T.Group();
  parent.add(part);
  part.position.set(x, y, z);
  return part;
}
function link(g: T.Object3D, a: T.Vector3, b: T.Vector3) {
  g.position.copy(a);
  g.scale.z = delta.subVectors(b, a).length();
  g.rotation.set(-Math.atan2(delta.y, Math.hypot(delta.x, delta.z)), Math.atan2(delta.x, delta.z), 0, 'YXZ');
}

// Shared soft falloff for the charge and the specks kicked up by the feet.
function haloMap() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    pixels.set([255, 255, 255, Math.max(0, 1 - r) ** 3 * 255], i * 4);
  }
  const map = new T.DataTexture(pixels, 64, 64);
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
const halo = haloMap();
const shine = { map: halo, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false };

// Front and rear pairs fan away from one another. Solve the knee from two bone
// lengths, keeping the foot planted even when the thorax pitches or recoils.
function legsFor(root: T.Group, body: T.Group, crystal: boolean, shell: T.Material) {
  const art = crystal ? prismArt() : silkArt();
  const layout = crystal
    ? [
        [0.29, 1.01, 0.93],
        [0.12, 1.28, 0.32],
        [-0.135, 1.31, -0.42],
        [-0.36, 1.03, -1.08],
      ]
    : [
        [0.37, 0.93, 1.39],
        [0.21, 1.45, 0.59],
        [0.043, 1.52, -0.47],
        [-0.133, 1.08, -1.3],
      ];
  const legs = [-1, 1].flatMap((side) =>
    layout.map(([z, x, end], i) => {
      const hip = new T.Vector3(side * (crystal ? 0.271 : 0.242), crystal ? 0.447 : 0.558, z);
      const rest = new T.Vector3(side * x, 0.01, end);
      const upper = new T.Mesh(art.upper, shell),
        lower = new T.Mesh(art.lower, shell);
      root.add(upper, lower);
      const span = Math.hypot(x - Math.abs(hip.x), end - z);
      const kneeY = (crystal ? 0.678 : 1.02) + (i === 0 ? 0.114 : i === 3 ? 0.05 : 0);
      return {
        hip,
        rest,
        i,
        side,
        upper,
        lower,
        phase: i * 0.48 + (side > 0 ? 0.5 : 0),
        thigh: Math.hypot(span * 0.58, kneeY - hip.y),
        shin: Math.hypot(span * 0.42, kneeY),
      };
    })
  );
  const hip = new T.Vector3(),
    foot = hip.clone(),
    knee = hip.clone(),
    axis = hip.clone(),
    normal = hip.clone();
  const prev = root.position.clone(),
    travel = hip.clone(),
    inverse = new T.Quaternion();
  const dustGeo = new T.BufferGeometry(),
    dustPos = new T.BufferAttribute(new Float32Array(8 * 3 * 3), 3).setUsage(T.DynamicDrawUsage);
  dustGeo.setAttribute('position', dustPos);
  const dust = markCombatFx(
    new T.Points(
      dustGeo,
      tagMat(new T.PointsMaterial({ ...shine, size: 0.135, color: crystal ? 0x60eaff : 0xffb87a }), CLS.fx)
    )
  );
  dust.frustumCulled = false;
  root.add(dust);
  let cycle = 0;
  function update(dt: number, moving: number, speed: number, brace: number, lunge: number, cast: boolean) {
    body.updateMatrix();
    travel.subVectors(root.position, prev).applyQuaternion(inverse.copy(root.quaternion).invert());
    prev.copy(root.position);
    const dist = travel.setY(0).length() / root.scale.x;
    const stepLength = crystal ? 0.81 : 1.06;
    const advance = dist > 0 && dist < 0.65 ? dist : dt * speed * moving;
    cycle = (cycle + advance / stepLength) % 1;
    if (dist < 0.0001 || dist > 0.65) travel.copy(forward);
    else travel.normalize();
    let count = 0;
    for (const leg of legs) {
      const { upper, lower, i, side, thigh, shin } = leg;
      hip.copy(leg.hip).applyMatrix4(body.matrix);
      const phase = (cycle + leg.phase) % 1;
      const lift = phase < 0.5 ? sin(phase * 2 * pi) ** 2 : 0;
      const sweep = phase < 0.5 ? smoothstep(phase * 2, 0, 1) - 0.5 : 1.5 - phase * 2;
      foot.copy(leg.rest).addScaledVector(travel, stepLength * 0.5 * sweep * moving);
      foot.y += lift * moving * (crystal ? 0.161 : 0.23);
      foot.x += side * (0.07 * lift * moving + 0.126 * brace);
      if (!crystal && i === 0) {
        foot.y += brace * (cast ? 0.29 : 0.83) + lunge * 0.081;
        foot.z += lunge * 0.62 - brace * 0.22;
      } else if (i < 2) foot.z += lunge * 0.21;
      // A few grains arc off the planted foot and fall back before lift-off.
      if (moving > 0.22 && phase >= 0.5) {
        const t = phase * 2 - 1;
        for (let j = 0; j < 3; j++)
          dustPos.setXYZ(
            count++,
            foot.x + side * t * (0.06 + j * 0.072),
            foot.y + (0.09 + j * 0.052) * 4 * t * (1 - t),
            foot.z + t * (0.105 * j - 0.16)
          );
      }
      axis.subVectors(foot, hip);
      const span = axis.length();
      axis.normalize();
      const along = T.MathUtils.clamp((span * span + thigh * thigh - shin * shin) / (2 * span), 0, thigh);
      normal.set(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
      knee
        .copy(hip)
        .addScaledVector(axis, along)
        .addScaledVector(normal, Math.sqrt(Math.max(0, thigh * thigh - along * along)));
      link(upper, hip, knee);
      link(lower, knee, foot);
    }
    dust.visible = count > 0;
    dust.material.opacity = 0.86 * moving;
    dustGeo.setDrawRange(0, count);
    if (count) dustPos.needsUpdate = true;
    return cycle;
  }
  return {
    update,
    dispose() {
      dustGeo.dispose();
      dust.material.dispose();
    },
  };
}

// Ribbon anchored to the actual fang or stinger. Store samples in model space
// so the same animation works on the rotating bestiary stand.
function ribbon(root: T.Group, tip: T.Object3D, crystal: boolean) {
  const geo = new T.BufferGeometry(),
    count = 9,
    points = new Float32Array(count * 6);
  const colors: number[] = [],
    indices: number[] = [];
  for (let j = 0; j < count; j++) {
    const t = (1 - j / count) ** 2;
    colors.push(t, t, t, crystal ? 0 : t * 0.8, crystal ? t * 0.6 : t * 0.05, crystal ? t : 0);
    const a = 2 * j;
    if (j) indices.push(a - 2, a - 1, a, a, a - 1, a + 1);
  }
  const pos = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  geo.setIndex(indices);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mat = tagMat(
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
    CLS.fx
  );
  mat.forceSinglePass = true;
  const mesh = markCombatFx(new T.Mesh(geo, mat));
  mesh.frustumCulled = mesh.visible = false;
  root.add(mesh);
  const p = new T.Vector3(),
    q = p.clone(),
    local = new T.Matrix4();
  let active = false,
    age = 0;
  return {
    update(dt: number, show: boolean, opacity: number) {
      mesh.visible = show;
      if (!show) {
        active = false;
        return;
      }
      age += dt;
      mat.opacity = opacity;
      if (active && age < 1 / 90) return;
      age = 0;
      tip.updateWorldMatrix(true, false);
      local.copy(root.matrixWorld).invert().multiply(tip.matrixWorld);
      p.setFromMatrixPosition(local);
      q.set(0, crystal ? 0.265 : 0.135, crystal ? 0.035 : 0.03).applyMatrix4(local);
      points.copyWithin(6, 0, points.length - 6);
      p.toArray(points, 0);
      q.toArray(points, 3);
      if (!active) for (let i = 6; i < points.length; i += 6) points.copyWithin(i, 0, 6);
      pos.needsUpdate = true;
      active = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

const rest = [155, 133, 106, 76, 46, 17, -4],
  coil = [168, 149, 123, 97, 66, 36, 16];
const lash = [85, 57, 37, 13, -9, -22, -40],
  fire = [125, 110, 84, 56, 24, 0, -17];

export function createArachnid(look: BeastLook, ringGeo: T.BufferGeometry): EnemyModel {
  const crystal = look.species === 'scorpion',
    art = crystal ? prismArt() : silkArt();
  const root = new T.Group(),
    body = joint(root),
    head = joint(body),
    tail = joint(body);
  const shell = crystal
    ? createCrystalMaterial({
        color: 0xffffff,
        emissive: 0x000000,
        rimColor: 0x53cdf4,
        iridColor: 0x8458ff,
        fresnelGain: 0.42,
        roughness: 0.28,
        metalness: 0.35,
      })
    : new T.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.49,
        metalness: 0.14,
        clearcoat: 0.37,
        clearcoatRoughness: 0.32,
      });
  shell.map = shell.bumpMap = shell.roughnessMap = art.texture;
  shell.bumpScale = crystal ? 0.012 : 0.018;
  const glow = new T.MeshStandardMaterial({ vertexColors: true, emissive: crystal ? look.coat : 0xff280c, roughness: 0.25 });
  glow.userData.noGlyphs = true;
  const eyes = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  root.add(ring);
  ring.position.y = 0.048;
  const gait = legsFor(root, body, crystal, shell);
  const arms: { arm: T.Group; hand: T.Group; digit: T.Group; side: number }[] = [],
    segments: T.Group[] = [];
  const tips: T.Group[] = [];
  if ('claw' in art) {
    body.add(new T.Mesh(art.body, shell), new T.Mesh(art.seams, glow), new T.Mesh(art.face, eyes));
    for (const side of [-1, 1]) {
      const arm = joint(body, side * 0.25, 0.452, 0.35),
        hand = joint(arm, 0, 0.02, 0.441),
        digit = joint(hand, -0.084, 0.014, 0.469);
      arm.scale.x = side;
      arm.add(new T.Mesh(art.arm, shell));
      hand.add(new T.Mesh(art.claw, shell));
      digit.add(new T.Mesh(art.finger, shell));
      arms.push({ arm, hand, digit, side });
    }
    tail.position.set(0, 0.45, -0.72);
    let parent = tail;
    for (let j = 0; j < rest.length; j++) {
      const seg = joint(parent, 0, 0, j ? 0.34 : 0),
        mesh = new T.Mesh(art.tail, shell);
      mesh.scale.x = mesh.scale.y = 1.21 - j * 0.063;
      seg.add(mesh);
      segments.push(seg);
      parent = seg;
    }
    const bulb = joint(parent, 0, 0, 0.34);
    bulb.add(new T.Mesh(art.bulb, shell), new T.Mesh(art.barb, glow));
    tips.push(joint(bulb, 0, -0.502, 0.496));
  } else {
    tail.add(new T.Mesh(art.abdomen, shell), new T.Mesh(art.sigil, glow));
    head.position.set(0, 0.585, 0.226);
    head.add(new T.Mesh(art.head, shell), new T.Mesh(art.eyes, eyes));
    for (const side of [-1, 1]) {
      const arm = joint(head, side * 0.188, -0.02, 0.18),
        digit = joint(head, side * 0.099, -0.035, 0.295);
      arm.scale.x = digit.scale.x = side;
      arm.add(new T.Mesh(art.palp, shell));
      digit.add(new T.Mesh(art.fang, shell));
      arms.push({ arm, hand: head, digit, side });
      tips.push(joint(digit, -0.068, -0.386, 0.156));
    }
  }
  tips[0].name = crystal ? 'crystal-sting' : 'silk-fang';
  const charge = tagMat(new T.SpriteMaterial({ ...shine, color: crystal ? 0x57eaff : 0xff5724 }), CLS.fx);
  const flares = tips.map((t) => {
    const sprite = markCombatFx(new T.Sprite(charge));
    t.add(sprite);
    return sprite;
  });
  const trails = tips.map((tip) => ribbon(root, tip, crystal));
  mangaFinish(root);
  let time = 0,
    cycle = 0,
    casting = false,
    walk = 0;
  function update(dt: number, o: Parameters<EnemyModel['update']>[1]) {
    time += dt;
    const wind = o.state === 'windup',
      strike = o.state === 'strike',
      p = o.progress ?? 0;
    if (wind) casting = o.style === 'cast';
    const snap = wind ? smoothstep(p, casting ? 0.88 : 0.76, 1) : strike ? 1 - smoothstep(p, 0.17, 1) : 0;
    const brace = wind ? smoothstep(p, 0, 0.68) * (1 - snap) : 0;
    const lunge = casting ? 0 : snap,
      recoil = casting ? snap : 0;
    walk = damp(walk, wind || strike ? 0 : o.moving, 15, dt);
    const sway = sin(cycle * pi * 2) * walk,
      breath = sin(time * 3.6) * 0.019;
    const hurt = o.hit?.weight ?? 0;
    body.position.set(
      sway * 0.036,
      breath + Math.abs(sway) * 0.045 + brace * (crystal ? -0.088 : casting ? -0.105 : 0.134) + lunge * 0.045,
      lunge * (crystal ? 0.32 : 0.67) - brace * 0.115 - recoil * 0.088 - hurt * 0.14
    );
    body.rotation.set(
      (crystal ? 0.064 : -0.31) * brace + (crystal ? -0.045 : 0.12) * lunge + hurt * 0.18,
      0,
      sway * 0.054 - (o.hit?.x ?? 0) * hurt * 0.28
    );
    if (crystal) {
      crystalTimeUniform.value = time;
      tail.rotation.y = (sin(time * 2.34) * 0.16 + sway * 0.094) * (1 - snap);
      // Interpolate absolute angles so the arc opens over the body instead of
      // adding the same bend to every joint and curling the point underneath.
      let last = 0;
      for (let j = 0; j < segments.length; j++) {
        const angle =
          lerp(rest[j] + sin(time * 3.1 - j * 0.52) * 3, casting ? fire[j] : lash[j], snap) +
          brace * (coil[j] - rest[j]) * (casting ? -0.32 : 1);
        segments[j].rotation.x = ((last - angle) * pi) / 180;
        last = angle;
      }
      for (const { arm, hand, digit, side } of arms) {
        arm.rotation.set(0.1 - 0.45 * brace + 0.051 * sway * side, side * (0.84 + 0.35 * brace - 0.19 * lunge), 0);
        hand.rotation.set(-0.09 + 0.23 * recoil, -0.935 - 0.18 * brace + 0.038 * sin(time * 3 + side), 0.11);
        digit.rotation.y = -0.41 - 0.45 * brace + 0.44 * snap + 0.058 * sin(time * 4 + side);
      }
    } else {
      tail.rotation.set(breath + 0.32 * brace * (casting ? 1 : -0.4) - 0.12 * lunge, 0.064 * sway, 0);
      tail.scale.set(1 + breath + brace * 0.093, 1 + breath + brace * 0.093, 1);
      head.rotation.x = -0.18 * brace + 0.09 * lunge + 0.038 * sin(time * 3.8);
      for (const { arm, digit, side } of arms) {
        arm.rotation.set(-brace * 0.59 + 0.12 * sin(time * 7 + side), side * (0.06 + 0.43 * brace - 0.18 * lunge), 0);
        digit.rotation.set(
          -0.42 * brace - 0.23 * lunge,
          side * (0.06 + 0.21 * brace),
          side * (0.41 * brace - 0.07 * lunge + 0.046 * sin(time * 6.5 + side))
        );
      }
    }
    glow.emissiveIntensity = 0.53 + sin(time * 4) * 0.14 + brace * 1.22 + snap * 2;
    charge.color.setHex(crystal ? 0x57eaff : casting ? 0xe6caff : 0xff5724);
    charge.opacity = brace * 0.87 + snap * 0.85;
    for (const flare of flares) {
      flare.visible = charge.opacity > 0.02;
      flare.scale.setScalar((crystal ? 1.14 : 0.61) * (0.67 + 0.32 * brace + 0.5 * snap + 0.09 * sin(time * 28)));
    }
    cycle = gait.update(dt, walk, o.speed, brace, lunge, casting);
    for (const trail of trails)
      trail.update(dt, !casting && ((wind && p > 0.71) || strike), strike ? 1 - smoothstep(p, 0.24, 0.91) : 1);
  }
  update(0, { moving: 0, speed: 0, state: 'idle' });
  return {
    root,
    ring,
    update,
    setFlash(v) {
      shell.emissive.setRGB(0.36 * v, 0.148 * v, 0.08 * v);
    },
    dispose() {
      gait.dispose();
      charge.dispose();
      for (const trail of trails) trail.dispose();
      for (const mat of [shell, glow, eyes, ring.material]) mat.dispose();
    },
  };
}
