import * as T from 'three';
import { markCombatFx } from './materials';
import { spray } from './particles';
import { isAmbush, lycaonMoves } from './lycaon-moves';
import { flightHeight, hockAngle, lionStrike, pawCycle, pounce } from './lycaon-motion';
import type { BeastLook } from './beasts';
import { wolfMoves } from './wolf-moves';
import { packRig, type PackLook } from './wolf-pack-art';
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

// Store the animated sockets in world space so trails follow the actual arc of the attack.
function motionTrail(body: T.Group, socket: T.Group, eyes = false) {
  const lines = eyes ? 2 : 3, width = 2 * lines;
  const n = 32,
    samples = Array.from({ length: n }, () => ({ matrix: new T.Matrix4(), age: 1 }));
  const geometry = new T.BufferGeometry(),
    indices: number[] = [];
  const pos = new T.BufferAttribute(new Float32Array(n * width * 3), 3).setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(n * width * 3), 3).setUsage(T.DynamicDrawUsage);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < lines; j++) {
      const k = i * width + j * 2;
      if (i) indices.push(k - width, k - width + 1, k, k, k - width + 1, k + 1);
    }
  geometry.setIndex(indices);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('color', color);
  const mat = new T.MeshBasicMaterial({
    color: eyes ? 0x00faff : 0xff2e48,
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = markCombatFx(new T.Mesh(geometry, mat));
  mesh.frustumCulled = false;
  mesh.visible = false;
  body.add(mesh);
  const inv = new T.Matrix4(),
    p = new V();
  return (dt: number, live: boolean) => {
    if (!dt) return;
    for (const s of samples) s.age += dt;
    if (live) {
      const s = samples.pop()!;
      socket.updateWorldMatrix(true, false);
      s.matrix.copy(socket.matrixWorld);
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
      for (let j = 0; j < lines; j++) {
        const i = count * width + j * 2;
        const fade = 1 - s.age / .19;
        const tip = eyes ? fade * .38 : 0;
        color.setXYZ(i, tip, tip, tip);
        color.setXYZ(i + 1, fade, fade, fade);
        for (let e = 0; e < 2; e++) {
          if (eyes) {
            p.set((j * 2 - 1) * (.15 + s.age * 3.1), .044 + (e - .5) * .068 * fade, .215);
          } else {
            p.set((j - 1) * .082, -.234 + j * .029, .34 - (1 - e) * .118 * fade);
          }
          p.applyMatrix4(s.matrix).applyMatrix4(inv);
          pos.setXYZ(i + e, p.x, p.y, p.z);
        }
      }
      count++;
    }
    geometry.setDrawRange(0, (count - 1) * lines * 6);
    color.needsUpdate = true;
    pos.needsUpdate = true;
  };
}

// Kick up frost at the toes, including when a wall shortens the jump.
function pawImpact(paw: T.Group, scale: number, rage: boolean, landing: boolean) {
  const at = paw.localToWorld(new V(0, -.22, .19));
  const tint = rage ? 0xff3254 : 0x60eeff;
  const drift = new V(0, .18, landing ? 1.4 : -2.3).applyQuaternion(paw.getWorldQuaternion(new T.Quaternion())).multiplyScalar(scale);
  spray('smoke', at, rage ? 0x825067 : 0x628699, 9, 1.4 * scale, .54 * scale,
    { jitter: .13 * scale, gravity: -.4 * scale, grow: 2.4, life: .51, drift });
  spray('streak', at, tint, landing ? 18 : 10, 3.3 * scale, .065 * scale,
    { lift: .32, gravity: 8 * scale, life: .37, drift, color2: 0xedfcff });
}

// Keep the visual proportions independent of the encounter's collision radius.
export const LYCAON_LEVEL = 105;
export const LYCAON_BODY_SCALE = 1.18;
export const LYCAON_SCALE = 2.73;
// Size and duel strength scale independently.
// Rank S++ (progression.ts). The table undoes what those extra levels would add on top.
export const SUPREME_LEVEL = 130;
export const SUPREME_SIZE = 2;
export const SUPREME_HP = 3.2;
export const SUPREME_DMG = 2.28;

export function createLycaon(): EnemyModel {
  return createWolfModel();
}

// The pack uses the same pose solver at its own scale and cadence. Only
// Lycaon owns the eclipse crest, attack trails and frost on landing.
export function createWolfModel(look?: BeastLook): EnemyModel {
  const rig = look ? packRig(look) : lycaonRig();
  const model = predatorMotion(rig, look);
  const ring = new T.Mesh(
    (look ? new T.RingGeometry(.85, 1.05, 28) : new T.RingGeometry(0.57, 0.62, 64)).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.position.y = 0.04;
  model.root.add(ring);
  return {
    ...model, ring,
    dispose() {
      model.dispose();
      ring.geometry.dispose();
      ring.material.dispose();
    },
  };
}

export function predatorMotion(rig: ReturnType<typeof packRig> | ReturnType<typeof lycaonRig>, look?: PackLook, member = 0) {
  const lion = look?.species === 'lion';
  const storm = 'storm' in rig ? rig.storm : undefined;
  const boss = 'crest' in rig ? rig : undefined;
  const { root: body, hips, spine, neck, head, jaw, plume, limbs, coat } = rig;
  if (lion) body.scale.set(1.09, .95, 1.12);
  else if (look) body.scale.set(look.alpha ? .83 : .76, .87, 1.02);
  else body.scale.setScalar(LYCAON_BODY_SCALE);
  if (lion) head.scale.set(1.28, 1.26, 1.05);
  else if (look) head.scale.set(1.14, 1.02, .91);
  else head.scale.setScalar(.81);
  const root = new T.Group();
  root.add(body);
  const trail = boss && motionTrail(root, limbs[1].claws);
  const eyeTrail = boss && motionTrail(root, head, true);
  const neckTarget = new V(), inverseChest = new T.Quaternion();
  const aim = new T.Quaternion(), aimAngles = new T.Euler(0, 0, 0, 'YXZ');
  let t = look?.guardian ? member * 1.7 : look ? Math.random() * 6 : 0,
    cycle = t,
    chase = 0,
    jump = 3,
    gallop = 1,
    yaw = 0,
    gaze = 0,
    tailPitch = .16,
    bank = 0,
    shape = '',
    full = false,
    claw = false,
    stun = 0,
    dead = 0,
    rage = false;
  const update = (dt: number, o: Parameters<EnemyModel['update']>[1], lead = 1) => {
    const u = clamp(o.progress ?? 0, 0, 1),
      wind = o.state === 'windup',
      strike = o.state === 'strike';
    const clock = wind ? u - 1 : strike ? u : 1;
    const lash = lion ? lionStrike.raise(clock) : 0;
    const torque = lion ? lead * lionStrike.twist(clock) : 0;
    t += dt;
    if (!dead) rage = (o.phase ?? 1) > 1;
    if (wind && o.move) {
      shape = o.move.shape;
      full = o.move.innerRadius !== undefined;
      claw = !!o.move.parry;
    }
    const ambush = look ? o.move?.shape === 'charge' : isAmbush(o.move) || o.motion === 'vault';
    const previousJump = jump;
    // The normal and alpha pounces have different windup and flight times.
    const { windup, duration } = look ? (look.alpha ? wolfMoves.alphaPounce : wolfMoves.wolfPounce) : lycaonMoves.lycaonAmbush;
    if (ambush && wind) jump = (u - 1) * (look ? .52 : windup / duration);
    else if (ambush && strike) jump = u;
    else if (jump < 1 && (jump < 0 || wind || o.dazed || dead)) jump = 3;
    else if (jump < 2.4) jump = Math.max(1, jump + dt / duration);
    const sprint = !look && !ambush && shape === 'charge' && strike;
    const settling = look && ambush && wind ? 1 : smooth(jump, 1.45, 1.95);
    const trot = o.moving * (wind ? 1 - smooth(u, 0, .24) : 1) * settling;
    // Match the stride to world speed and the actual size of this wolf.
    const speed = o.speed / Math.max(.01, root.scale.x * body.scale.z);
    if (look) chase = T.MathUtils.damp(chase, smooth(speed, 3.3, 5.4), 15, dt);
    const running = chase * trot;
    const rate = lion ? clamp(.85 + speed * .245, .9, 2.59) : look ? clamp(1.04 + speed * .24, 1.04, 3.18) : clamp(.76 + speed * .43, .84, 1.73);
    cycle += dt * rate;
    const step = cycle * 2 * PI;
    const span = Math.min(.69 + .15 * running, speed * lerp(.54, .28, running) / rate);
    const rush = sprint ? smooth(u, 0, .14) * (1 - smooth(u, .82, 1)) : 0;
    const run = sprint ? rush : trot * smooth(gallop, .04, .66);
    const stridePhase = sprint ? u * 1.35 : cycle;
    const bound = sin(2 * PI * stridePhase) * (rush + running);
    if (sprint) gallop = 0;
    else gallop = Math.min(1, gallop + dt * 3);
    const brake = !sprint && shape === 'charge' && jump > 2.4 ? sin(PI * gallop) : 0;
    const boundLift = .1 * Math.max(0, bound);
    body.position.y = flightHeight(jump) * (look ? .78 : 1) + boundLift;
    // Let the feet finish absorbing the impact before rotating back toward the target.
    const turn = Math.atan2(sin(root.rotation.y - yaw), cos(root.rotation.y - yaw));
    const lock = jump >= 1 && jump < 2.3;
    const maxTurn = (lock ? 1.3 + smooth(jump, 1.08, 1.95) * 8 : 11) * dt;
    const resetHeading = (ambush && wind) || !root.visible;
    const pivot = resetHeading ? turn : clamp(turn, -maxTurn, maxTurn);
    yaw += pivot;
    body.rotation.y = yaw - root.rotation.y;
    const lag = 1 - Math.exp(-dt * 11);
    bank = resetHeading ? 0 : lerp(bank, dt ? clamp(pivot / dt * .019, -.16, .16) : bank, lag);
    gaze = lerp(gaze, clamp((o.look ?? 0) + turn - pivot, -.45, .45), lag);
    const breath = sin(t * 2.9),
      weight = wind ? smooth(u, 0, 0.52) : strike ? 1 - smooth(u, 0.18, 1) : 0;
    const release = wind ? smooth(u, 0.7, 1) : strike ? 1 : 0;
    const howl = shape === 'wave' ? weight : (storm || !look) && shape === 'zones' ? .65 * weight : 0,
      arc = shape === 'arc' ? weight : 0;
    const bite = !full && !claw ? arc : 0,
      rake = claw ? arc : 0,
      stomp = full ? arc : 0;
    const power = wind ? smooth(u, 0.17, 0.95) : strike ? 1 - u : 0;
    const hunt = shape === 'charge' && !ambush ? weight : 0;
    const inhale = sin(t * 2.9 - .68);
    const coil = lion ? lionStrike.load(clock) : wind && !ambush ? sin(PI * u) : 0;
    const rear = stomp * (1 - release);
    const reach = bite * release;
    const spring = look?.guardian ? reach : 0;
    body.position.y += .085 * spring;
    const drive = (sprint ? .045 * bound : 0) + pounce.thrust(jump) + (lion ? lionStrike.reach(clock) : 0);
    stun = lerp(stun, o.dazed ? 1 : 0, 1 - Math.exp(-dt * 15));
    const fall = smooth(dead, 0.02, 0.67),
      impact = stomp * release;
    const bob = sprint ? bound : lerp(-cos(2 * step - .18) * run, bound, running),
      swing = sprint ? .45 * bound : lerp(sin(step) * run, .45 * bound, running);
    const hit = o.hit?.weight ?? 0;
    hips.position.set(
      0.047 * swing - .07 * lead * lash - .22 * bank - .083 * rake,
      0.955 + .021 * breath - .052 * bob - .115 * hunt - .1 * coil + pounce.pelvis(jump)
        - .17 * impact - .13 * brake - .2 * stun - .4 * fall,
      -.589 + drive - .12 * hunt + bite * (release * .39 - .15) + rake * .06 - .115 * rear + .095 * brake,
    );
    const lean =
      1.47 +
      .04 * inhale + .13 * hunt + pounce.pitch(jump) + .16 * brake
      + .14 * bound - .12 * lash - .029 * bob - .31 * rear -
      0.11 * howl +
      (0.29 * release - 0.08) * bite +
      0.17 * impact +
      0.13 * stun -
      0.08 * hit;
    const twist = torque + .094 * swing + .046 * sin(t * 1.6) + rake * (.31 - .68 * release) + .58 * bank;
    spine.rotation.set(lean, twist, -.061 * swing - .146 * rake - bank, 'YXZ');
    head.position.set(0, 1.19 + .18 * reach + pounce.neck(jump) + .04 * run, -.093 - .024 * inhale - .046 * howl + .035 * bob);
    head.rotation.set(
      -lean +
        0.136 +
        .043 * sin(t * 2.9 - 1.15) + pounce.nod(jump) + .09 * brake + .032 * bob +
        0.32 * stun +
        howl * (-1.04 + release * 1.29) +
        0.16 * bite * release -
        0.19 * stomp +
        0.44 * impact,
      gaze - twist * .74,
      -0.055 * cos(t * 1.46) - rake * 0.18,
      'XYZ',
    );
    // Keep the eyes on the prey in the wolf's frame while the chest rolls
    // underneath. Leave some stride and breathing in the neck, even at speed.
    const focus = smooth(run, 0, 1) * (1 - stun) * (1 - fall);
    neck.position.set(0, 0, 0);
    if (focus > 0) {
      inverseChest.copy(spine.quaternion).invert();
      // The gallop lifts the entire rig. Absorb that lift through the neck,
      // but follow the full arc of an actual attack or leap.
      const stabilize = look?.guardian || storm;
      const rise = stabilize ? .76 * boundLift / body.scale.y : 0;
      neckTarget.set(.09 * gaze + .18 * bank, 1.11 - .27 * hunt - rise, .625 - .12 * hunt)
        .sub(hips.position).applyQuaternion(inverseChest);
      neck.position.subVectors(neckTarget, head.position).multiplyScalar(focus * (sprint ? .72 : stabilize ? .92 : .84));
      head.position.add(neck.position);
      aim.setFromEuler(aimAngles.set(.105, gaze, -.12 * bank)).premultiply(inverseChest);
      head.quaternion.slerp(aim, .88 * focus);
    }
    // Lift the chin clear of the striking wrist as it crosses the chest.
    if (lash > 0) {
      head.position.x -= .085 * lead * lash;
      head.position.z -= .185 * lash;
      head.rotation.x -= .16 * lash;
    }
    const jawRest = lion ? .034 + .425 * lash + .055 * run + .022 * breath : .21 + .043 * breath;
    jaw.rotation.x = jawRest + .31 * hunt + pounce.gape(jump) + .52 * howl + .49 * stomp + bite * (.78 - .93 * release);
    const liftTail = .16 + .28 * run + .14 * sin(step - .8) * run - .22 * coil + .28 * brake - .1 * howl;
    tailPitch = lerp(tailPitch, liftTail, 1 - Math.exp(-dt * 9));
    plume.update(dt, Math.min(1, run + flightHeight(jump) * 1.5), tailPitch + .78 * pounce.tail(jump) + .3 * lash,
      .21 * sin(t * 2.3) - twist * .78 - bank * 1.8, hips.position.y + .03);
    if (boss) {
      const { crest } = boss;
      crest.rotation.set(
        -0.4 + 0.056 * inhale - .18 * pounce.nod(jump - .1) - 0.11 * hunt + howl * (0.7 - 0.86 * release),
        0.041 * sin(t * 2),
        0.058 * sin(t * 1.6),
      );
      crest.position.y = 0.066 + 0.015 * breath + 0.066 * power;
      crest.scale.setScalar((1 + 0.105 * power + (rage ? 0.09 : 0)) * (1 - smooth(dead, 0.15, 0.72)));
    }
    body.rotation.z = fall * 1.04;
    for (const { s, thigh, shin, hock, hind, hindToes, shoulder, fore, front, frontToes } of limbs) {
      const foreStep = pawCycle(stridePhase, sprint, true, s, running);
      const hindStep = pawCycle(stridePhase, sprint, false, s, running);
      const stride = (sprint ? .82 : span) * run;
      const lift = (sprint ? .304 : .226 + .066 * running) * run;
      const foreTime = jump + s * .041, hindTime = jump - s * .036;
      const hindLoad = hindStep.load * run, frontLoad = foreStep.load * run;
      const hindRoll = .34 * hindStep.heel * run, frontRoll = .26 * foreStep.heel * run;
      thigh.position.copy(hips.position);
      thigh.position.y += .034 * hindStep.lift * run - .028 * hindLoad;
      thigh.position.x += s * .153;
      thigh.position.z -= s * .06 * swing;
      hind.position.set(
        s * (.214 + .03 * brake + .055 * hindStep.lift * run),
        .271 + .104 * hindRoll + .87 * lift * hindStep.lift + pounce.rearY(hindTime),
        -.734 + stride * hindStep.z + s * .046 + pounce.rearZ(hindTime) - .17 * hindRoll,
      );
      hind.rotation.set(hindRoll + 1.32 * hindStep.flex * run + pounce.ankle(hindTime), s * .116, 0);
      hindToes.rotation.x = -hindRoll - .43 * hindStep.flex * run - .23 * pounce.ankle(hindTime);
      hindToes.scale.x = 1 + .09 * hindLoad - .086 * hindStep.lift * run;
      // The heel folds behind the knee under load and straightens at full extension.
      const extension = hind.position.distanceTo(thigh.position);
      const line = Math.atan2(hind.position.z - thigh.position.z, thigh.position.y - hind.position.y);
      const angle = hockAngle(extension, line, hindLoad);
      hock.position.copy(hind.position);
      hock.position.y += .235 * cos(angle);
      hock.position.z -= .235 * sin(angle);
      chain(thigh, shin, hock, .4, .35, s, 1);
      delta.subVectors(hind.position, hock.position);
      hock.scale.y = delta.length() / .235;
      hock.quaternion.setFromUnitVectors(down, delta.normalize());
      shoulder.position
        .set(s * .242, .809 + stride * foreStep.z * .32, -.002 + .049 * frontLoad - .058 * foreStep.lift * run)
        .applyQuaternion(spine.quaternion)
        .add(hips.position);
      const swipe = s === 1 ? rake : 0;
      front.position.set(
        s * (.247 + .11 * hunt + .106 * impact + .05 * brake + .064 * pounce.foreY(foreTime) + .04 * foreStep.lift * run),
        .271 + .104 * frontRoll + lift * foreStep.lift + pounce.foreY(foreTime) + .35 * rear + (.14 + s * .036) * spring,
        .298 - .17 * frontRoll + stride * foreStep.z - s * .06 + .093 * hunt + .21 * reach + pounce.foreZ(foreTime) + .11 * brake,
      );
      front.position.lerp(delta.set(0.66 - 0.91 * release, 0.876 - 0.452 * release, 0.437 + 0.642 * release), swipe);
      front.rotation.set(frontRoll + 1.48 * foreStep.flex * run + pounce.wrist(foreTime) - .45 * swipe + .32 * spring, s * 0.081 + swipe * (0.7 - 1.44 * release), 0.56 * swipe);
      frontToes.rotation.x = -frontRoll - .44 * foreStep.flex * run - .32 * pounce.wrist(foreTime) + .17 * swipe - .18 * spring;
      frontToes.scale.x = 1 + .12 * frontLoad - .08 * foreStep.lift * run + .15 * swipe;
      if (lash > 0) {
        if (s === lead) {
          front.position.lerp(delta.set(lead * lionStrike.across(clock), lionStrike.height(clock), lionStrike.forward(clock)), lash);
          front.rotation.x += lionStrike.wrist(clock) * lash;
          front.rotation.y -= torque * lash;
          front.rotation.z = lead * .33 * lash;
          frontToes.rotation.x -= .15 * lash;
          frontToes.scale.x += .24 * lash;
        } else {
          front.position.z += .23 * lash;
          front.position.y += .11 * lash;
        }
      }
      // Let the shoulder blade slide instead of lifting the planted foot at full reach.
      const reachLimit = shoulder.position.distanceTo(front.position);
      if (reachLimit > .81) shoulder.position.lerp(front.position, Math.min(.16, 1 - .81 / reachLimit));
      chain(shoulder, fore, front, .4, .425, s, -1);
      if (boss && dt && !dead && root.visible && jump < 1.25) {
        if (previousJump < 0 && jump >= 0) pawImpact(hind, root.scale.x, rage, false);
        const contact = 1 - s * .034;
        if (previousJump < contact && jump >= contact) pawImpact(front, root.scale.x, rage, true);
      }
    }
    coat.flow.value.set(t * 13, rush + flightHeight(jump) * 1.55 + .36 * run + .82 * lash, pounce.pitch(jump - .09) * 3 + .54 * brake);
    if (!boss) {
      if (storm) storm.emissiveIntensity = wind ? 2.8 + sin(t * 29) : .68 + .26 * sin(t * 5.2);
      coat.rim.value.setHex(storm ? 0x49cbff : 0x859eb9).multiplyScalar(.23 + power * .32);
      return;
    }
    const { eyeGlow, corona, fire, ice } = boss;
    coat.rim.value.setHex(rage ? 0xfd183d : 0x9e4259).multiplyScalar(0.44 + power * 0.71 + 0.064 * breath);
    eyeGlow.opacity = (0.97 + 0.08 * breath + power * 0.38 + (rage ? 0.13 : 0)) * (1 - fall);
    corona.opacity = (0.31 + 0.065 * breath + power * 0.27 + (rage ? 0.14 : 0)) * (1 - fall);
    fire.color.setRGB(1.46 + power, 0.82 + power, 0.88 + power);
    ice.color.setHex(0x69ffff).multiplyScalar(1.55 + power * 1.3);
    eyeTrail?.(dt, !dead && (rush > .05 || (jump > 0 && jump < 1)));
    trail?.(dt, !dead && rake > 0.04 && (strike || u > 0.67));
  };
  update(0, { state: 'idle', moving: 0, speed: 0 });
  // Capture the actor before the owner mounts UI, shadow shells or combat effects.
  const materials = new Set<T.Material>(), skeletons = new Set<T.Skeleton>();
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
    if (o instanceof T.Mesh || o instanceof T.Sprite) materials.add(o.material);
  });
  return {
    root,
    update,
    setFlash(v: number) {
      coat.mat.emissive.setRGB(v * 0.87, v * 0.38, v * 0.28);
    },
    dissolve: boss ? (progress: number) => {
      dead = progress;
      coat.fade.value = smooth(progress, 0.49, 1);
      boss.fire.visible = boss.ice.visible = boss.steel.visible = progress < 0.76;
    } : undefined,
    dispose() {
      skeletons.forEach(s => s.dispose());
      materials.forEach(m => m.dispose());
      if (boss) root.traverse(o => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
    },
  };
}
