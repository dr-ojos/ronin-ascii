import * as T from 'three';
import { rigGltf } from './assets';
import { captureGait, guardStride } from './guard-gait';
import { JinAnimation, jinFreeHand, jinMove } from './jin-animation';
import { key, sampleScalar } from './weapon-poses';
import { FRAME, type skeletonRig } from './skeleton-art';
import { swordTrail } from './skeleton-motion';
import type { CompanionAnimInput } from './companion-models';
import type { aura } from './companion-aura';
import type { AvatarInput } from './types';

type Rig = ReturnType<typeof skeletonRig>;
const { sin, PI } = Math;
const { damp, smoothstep, lerp, clamp } = T.MathUtils;
const down = new T.Vector3(0, -1, 0);
const thrust = key([-.14, 1.23, .61], [.09, -.06, 1], [0,-1,0]);
const brace = key([-.38, 1.08, .048], [.1,.18,1], [0,-1,.18]);
const parry = key([-.32, 1.06, .34], [.64, .74, .20], [.5,-.5,-1]);
let gait: ReturnType<typeof captureGait>;

// Joint offsets in the armour all point down. Solve in the parent's space,
// preserving the pole through a straight elbow and the grip at full extension.
function chain(top: T.Group, mid: T.Group, end: T.Group, pole: T.Vector3) {
  const a = mid.position.length(), b = end.position.length();
  const dir = new T.Vector3(), upper = new T.Vector3(), lower = new T.Vector3();
  const inverse = new T.Quaternion();
  return (goal: T.Vector3, rotation: T.Quaternion) => {
    dir.subVectors(goal, top.position);
    const d = clamp(dir.length(), Math.abs(a-b)+.001, a+b-.0005);
    dir.normalize();
    const along = (a*a + d*d - b*b) / (2*d);
    upper.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, a*a - along*along))).addScaledVector(dir, along);
    lower.copy(dir).multiplyScalar(d).sub(upper).normalize();
    top.quaternion.setFromUnitVectors(down, upper.normalize());
    inverse.copy(top.quaternion).invert();
    mid.quaternion.setFromUnitVectors(down, lower.applyQuaternion(inverse));
    end.quaternion.copy(mid.quaternion).invert().multiply(inverse).multiply(rotation);
  };
}

export function guardMotion(root: T.Group, r: Rig, member: number, palette: typeof aura, lance: boolean) {
  const sample = gait ??= rigGltf ? captureGait(rigGltf) : undefined;
  if (!sample) return;
  const { hips, torso, head, right, left, tabard, skirt } = r;
  const seed = member * .381966 + (lance ? .31 : 0);
  const stride = guardStride(seed);
  const points = Array.from({ length: 7 }, () => new T.Vector3());
  const [pelvis, footL, footR, toeL, toeR, shoulderL, shoulderR] = points;
  const reach = new T.Vector3(), targetQ = new T.Quaternion(), angle = new T.Euler();
  const jin = new JinAnimation(), grip = new T.Object3D(), free = new T.Object3D();
  const state: AvatarInput = { time: seed * 6, moving: 0, walk: 0, dash: false, weaponForm: 'katana', jinBlade: true, attack: null };
  const trail = swordTrail(root, r.blade, palette, lance);
  const leg = (l: Rig['legL']) => chain(l.hip, l.knee, l.foot, new T.Vector3(0, 0, 1));
  const legL = leg(r.legL), legR = leg(r.legR);
  const armR = chain(right.arm, right.elbow, right.wrist, new T.Vector3(-.68,-.25,-1));
  const armL = chain(left.arm, left.elbow, left.wrist, new T.Vector3(.68,-.25,-1));
  const inverse = new T.Quaternion();
  const carry = new T.Object3D();
  const slack: AvatarInput = { ...state };
  let age = 0, hurt = 0;

  const update = (dt: number, o: CompanionAnimInput) => {
    age += dt;
    const t = state.time += dt, breath = sin(t * (2.24 + .17 * sin(seed * 8)));
    const wind = o.state === 'windup', hit = o.state === 'strike';
    const p = clamp(o.attackProg ?? 0, 0, 1);
    const style = o.attackStyle ?? member;
    // Use the two diagonal cuts and the rising finisher. A spinning attack
    // would turn the guard's back during the straight charge.
    const combo = [0, 1, 3, 0][style % 4];
    const contact = combo === 1 ? .43 : .45;
    const u = wind ? contact * p : hit ? lerp(contact, 1, p) : 0;
    const load = wind ? smoothstep(p, 0, .54) : hit ? 1 - smoothstep(p, .15, 1) : 0;
    const drive = wind ? smoothstep(p, .52, 1) : hit ? 1 - smoothstep(p, 0, .87) : 0;
    const rise = 1 - smoothstep(age, 0, .44);
    stride.step(dt, o.speed / root.scale.x, o.turnRate ?? 0);
    const { phase, run, bank } = stride;
    const move = stride.move * (1 - load);
    const swing = 2 * PI * phase - PI / 2;
    sample(phase, run, points);
    state.attack = wind || hit ? { combo, p: u } : null;
    state.walk = swing;
    state.moving = move;
    jin.update(state, grip, free);
    const cut = jinMove(state);
    const twist = cut ? sampleScalar(cut.twist, u) : 0;
    const lean = cut?.lean ? sampleScalar(cut.lean, u) : 0;
    const lunge = o.guardAction === 'thrust' ? .19 : .117;
    hips.position.set(
      lerp(.012 * breath, pelvis.x, move) + .045 * twist,
      lerp(1.02 + .008 * breath, pelvis.y, move) - .091 * load - .19 * rise - .044 * hurt,
      lerp(0, pelvis.z, move) - .044 * load + lunge * drive
    );
    function plant(side: number, foot: T.Vector3, toe: T.Vector3, solve: typeof legL) {
      const pitch = clamp(Math.atan2(foot.y - toe.y, toe.z - foot.z) - .64, -.5, 1.42);
      const lift = side > 0 && wind ? .109 * sin(PI*p) : 0;
      reach.set(lerp(side * .166, foot.x + side * .039, move),
        lerp(FRAME.ankle + lift, Math.max(FRAME.ankle, foot.y), move),
        lerp(side * (.165 + .105 * load), foot.z, move)).sub(hips.position);
      solve(reach, targetQ.setFromEuler(angle.set(move * pitch, side * .13 * (1 - move), 0)));
    }
    plant(1, footL, toeL, legL);
    plant(-1, footR, toeR, legR);
    const roll = shoulderL.y - shoulderR.y;
    torso.rotation.set(
      .105 + stride.lean * (1-load) + .19 * run * move + .025 * breath + lean + .44 * rise - .19 * hurt,
      lerp(-.22, (shoulderR.z - shoulderL.z) * 1.18, move) + twist * 1.33 + .06 * stride.turn,
      bank + roll * move * .93 - twist * .14 + .17 * hurt, 'YXZ');
    head.rotation.set(-torso.rotation.x * .82 + .035 + rise * .21,
      -torso.rotation.y * .79 + (1-load) * (.14 * sin(1.32*t) + .052 * stride.turn),
      -.57 * torso.rotation.z + .042 * sin(t*1.73));

    // Keep the moving carry live through recovery. JinAnimation captures the
    // actual grip on entry, including the soldier's extra armour clearance.
    slack.time = t;
    jin.sample(slack, swing, move, run, false, carry.position, carry.quaternion);
    carry.position.x -= .065 + .013 * sin(t);
    carry.position.y += .051;
    if (lance) {
      carry.position.set(-.408, 1.105 + .024 * breath, .255 + .13 * move * sin(swing));
      carry.quaternion.setFromEuler(angle.set(-1.44 + .93 * move + .046 * breath, -.11, -.09, 'YXZ'));
    }
    if (cut) {
      jin.sample(state, swing, move, run, false, grip.position, grip.quaternion);
      if (lance && o.guardAction === 'thrust') {
        grip.position.lerp(brace.pos, load);
        grip.quaternion.slerp(brace.q, load);
      }
    }
    const recover = hit ? smoothstep(p, .38, .96) : wind ? 0 : 1;
    grip.position.lerp(carry.position, recover);
    grip.quaternion.slerp(carry.quaternion, recover);
    jinFreeHand(state, swing, move, run, free.position);
    free.position.x += .089 + .022*sin(t*1.61);
    free.position.y += .064;
    const special = o.guardAction === 'block' ? parry : o.guardAction === 'thrust' ? thrust : null;
    if (special) {
      const w = o.guardAction === 'block' ? load : drive;
      grip.position.lerp(special.pos, w);
      grip.quaternion.slerp(special.q, w);
    }
    inverse.copy(torso.quaternion).invert();
    reach.set(0, .06, 0).applyQuaternion(grip.quaternion).add(grip.position)
      .sub(hips.position).sub(torso.position).applyQuaternion(inverse);
    armR(reach, targetQ.copy(inverse).multiply(grip.quaternion));
    reach.copy(free.position).sub(hips.position).sub(torso.position).applyQuaternion(inverse);
    armL(reach, targetQ.setFromEuler(angle.set(-.36 - move * .55, .18, .18 + .11 * breath)));
    right.shoulder.rotation.set(.38 * right.arm.rotation.x, 0, -.18 - .28 * load);
    left.shoulder.rotation.set(.33 * left.arm.rotation.x, 0, .11 + .18 * drive);
    skirt.rotation.x = damp(skirt.rotation.x, .14 + .56 * move + .24 * load, 10, dt);
    tabard.rotation.x = damp(tabard.rotation.x, -.26 - .59 * move - .35 * load - .19 * move * sin(swing), 13, dt);
    trail(dt, o.guardAction !== 'block' && ((wind && p > .51) || (hit && p < .46)));
  }
  return { update, setFlash(v: number) { hurt = age > .45 ? v : 0; } };
}
