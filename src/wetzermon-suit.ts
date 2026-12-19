import * as T from 'three';
import type { Avatar } from './types';
import { bootAnkle, wetzermonArmorRig } from './wezaemon-art';
import { regalia } from './wezaemon';
import { CLS, COMBAT_FX_LAYER, tagTree } from './materials';
import { ACTOR_LAYER } from './ascii';
import { shrinePavingLift } from './world';

const V = T.Vector3,
  Q = T.Quaternion;
const down = new V(0, -1, 0),
  forward = new V(0, 0, 1);
type Bones = Record<string, T.Object3D>;

// Use the entire guardian sculpt. Retarget it to the avatar after locomotion
// and hand IK, keeping its rigid plates independent of the class underneath.
export function createWetzermonSuit(sam: Avatar, bones: Bones, restInverse: Record<string, T.Matrix4>, restRoot: T.Matrix4, dark = false) {
  const r = wetzermonArmorRig(dark);
  const { body, hips, spine, head, limbs, hair } = r;
  r.root.name = dark ? 'armadura-wetzermon-oscuro' : 'armadura-wetzermon';
  // The equipped weapon keeps its own grip, damage, trails and preview.
  const effects = regalia(r);
  body.scale.setScalar(0.000815);
  tagTree(r.root, CLS.actor);
  r.root.traverse((node) => {
    if (node instanceof T.Mesh && !node.layers.isEnabled(COMBAT_FX_LAYER)) {
      node.castShadow = node.receiveShadow = !node.material.transparent;
      node.layers.enable(ACTOR_LAYER);
    }
  });
  sam.root.add(r.root);
  const inv = new T.Matrix4(),
    local = new T.Matrix4(),
    ref = new T.Matrix4();
  const rot = new Q(),
    correction = new Q(),
    axis = new V(),
    direction = new V();
  const point = (bone: T.Object3D, v: T.Vector3) => v.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inv);
  const bind = (key: string) => {
    const rest = new Q().setFromRotationMatrix(ref.extractRotation(local.multiplyMatrices(restInverse[key], restRoot)));
    return (node: T.Group) => {
      local.multiplyMatrices(inv, bones[key].matrixWorld);
      node.quaternion.setFromRotationMatrix(ref.extractRotation(local)).multiply(rest).normalize();
    };
  };
  const aim = (node: T.Group, end: T.Vector3, length: number) => {
    direction.subVectors(end, node.position);
    node.scale.y = direction.length() / length;
    axis.copy(down).applyQuaternion(node.quaternion);
    node.quaternion.premultiply(correction.setFromUnitVectors(axis, direction.normalize()));
  };
  // Every section has its own frame so adjusting the distance between two
  // joints never scales the glove, kneecap, helmet or sections below it.
  const helmetSocket = head.position.clone();
  body.add(spine, head);
  const pelvisTurn = bind('Hips'),
    chestTurn = bind(bones.Spine2 ? 'Spine2' : 'Spine1'),
    headTurn = bind('Head');
  const knee = new V(),
    elbow = new V(),
    wrist = new V(),
    grip = new V(),
    line = new V(),
    offset = new V();
  const sides = limbs.map(({ s, thigh, shin, boot, arm, fore, hand, skirt }) => {
    const side = s < 0 ? 'Right' : 'Left';
    const thighTurn = bind(side + 'UpLeg'),
      shinTurn = bind(side + 'Leg'),
      footTurn = bind(side + 'Foot'),
      armTurn = bind(side + 'Arm'),
      foreTurn = bind(side + 'ForeArm');
    const armRest = new Q().setFromAxisAngle(forward, (s * Math.PI) / 2);
    const upper = arm.position.clone(),
      leg = thigh.position.clone();
    const foot = bones[side + 'Foot'],
      kneeBone = bones[side + 'Leg'];
    const elbowBone = bones[side + 'ForeArm'],
      handBone = bones[side + 'Hand'];
    const fingers = hand.children.filter((o) => o instanceof T.Group);
    body.add(thigh, shin, boot, arm, fore, hand);
    return (dual: boolean) => {
      point(kneeBone, knee);
      point(foot, boot.position);
      footTurn(boot);
      // Keep the heel or ball planted during foot roll without stretching the boot.
      axis.copy(down).applyQuaternion(rot.copy(boot.quaternion).invert());
      const contact = Math.max(-64 * axis.z, 190 * axis.z, 232 * axis.z + 12 * axis.y);
      const paving = shrinePavingLift(offset.copy(boot.position).applyMatrix4(body.matrixWorld));
      const floor = contact - 120 * axis.y + 56 * Math.abs(axis.x) + paving / body.scale.y;
      boot.position.y = Math.max(boot.position.y - 28, floor);
      thigh.position.copy(leg).applyQuaternion(hips.quaternion).add(hips.position);
      thighTurn(thigh);
      aim(thigh, knee, 505);
      shin.position.copy(knee);
      shinTurn(shin);
      aim(shin, boot.position, bootAnkle);
      const advance = offset.subVectors(knee, thigh.position).applyQuaternion(rot.copy(hips.quaternion).invert()).z / 505;
      skirt.rotation.set(-0.44 * advance, 0, s * (0.37 + 0.32 * Math.max(0, advance)));

      arm.position.copy(upper).applyQuaternion(spine.quaternion).add(spine.position);
      point(elbowBone, elbow);
      point(handBone, wrist);
      armTurn(arm);
      arm.quaternion.multiply(armRest);
      aim(arm, elbow, 315);
      fore.position.copy(elbow);
      foreTurn(fore);
      fore.quaternion.multiply(armRest);
      aim(fore, wrist, 292);
      hand.position.copy(wrist);
      hand.quaternion.copy(fore.quaternion);
      const weapon = s < 0 || !dual ? sam.katana : sam.offhand;
      point(weapon, grip);
      line.setFromMatrixColumn(local.multiplyMatrices(inv, weapon.matrixWorld), 2).normalize();
      // Project the palm onto the actual shaft, including two-handed grips.
      offset
        .set(-s * 24, -95, 0)
        .applyQuaternion(hand.quaternion)
        .add(wrist);
      const along = offset.sub(grip).dot(line);
      grip.addScaledVector(line, along);
      const holding = grip.distanceToSquared(wrist) < 202 * 202 && Math.abs(along) < 440;
      if (holding) {
        axis.copy(forward).applyQuaternion(hand.quaternion);
        if (axis.dot(line) < 0) line.negate();
        hand.quaternion.premultiply(correction.setFromUnitVectors(axis, line));
        offset.set(-s * 24, -95, 0).applyQuaternion(hand.quaternion);
        hand.position.copy(grip).sub(offset);
        aim(fore, hand.position, 292);
      }
      for (const finger of fingers) finger.rotation.z = holding ? -1.18 : 0;
    };
  });

  const { wear, remove } = suitVisibility(sam, [r.root]);
  const hipR = new V(),
    hipL = new V();
  function update(time: number, moving: number, attack: boolean, dual: boolean) {
    if (!r.root.visible) return;
    if (!sam.realistic) bones.Hips.updateWorldMatrix(true, true);
    body.updateWorldMatrix(true, false);
    inv.copy(body.matrixWorld).invert();
    point(bones.RightUpLeg, hipR);
    point(bones.LeftUpLeg, hipL);
    hips.position.lerpVectors(hipR, hipL, 0.5);
    pelvisTurn(hips);
    chestTurn(spine);
    spine.position.set(0, 125, 0).applyQuaternion(hips.quaternion).add(hips.position);
    // Use the whole back for the rigid cuirass. The top spine joint alone
    // includes the forward curve of the neck in a two-handed guard.
    axis.set(0, 1, 0).applyQuaternion(spine.quaternion);
    point(bones.Head, direction).sub(spine.position).normalize();
    spine.quaternion.premultiply(correction.setFromUnitVectors(axis, direction));
    head.position.copy(helmetSocket).applyQuaternion(spine.quaternion).add(spine.position);
    headTurn(head);
    head.rotateX(-0.16);
    hair.rotation.set(-0.18 - 0.36 * moving + 0.1 * Math.sin(time * 4), 0, 0.17 * Math.sin(time * 3));
    for (const drive of sides) drive(dual);
    head.updateWorldMatrix(true, false);
    effects(time, attack && head.visible ? 0.76 : 0.1, false, 1, moving);
  }
  return { wear(keepHead = false) { wear(keepHead); head.visible = !keepHead; }, remove, update };
}

// Hide class art while a full suit is worn, keeping both weapon sockets live.
export function suitVisibility(sam: Avatar, parts: T.Object3D[]) {
  const hidden: T.Object3D[] = [];
  function remove() {
    for (const part of parts) part.visible = false;
    sam.root.userData.wearingGuardian = false;
    for (const node of hidden) node.visible = true;
    hidden.length = 0;
  }
  function wear(keepHead = false) {
    // Keep the original skeleton live. Hide its renderable body, hair, cloth,
    // class costume and cape, without hiding either weapon or the combat FX.
    function conceal(o: T.Object3D) {
      if (!o.visible || o === sam.katana || o === sam.offhand || parts.includes(o)) return;
      if (keepHead && (o.userData.part === 'head-default' || o.userData.part === 'kasa' || o.name === 'xia-kusazuri')) return;
      // The ground-contact disc is shared by every outfit.
      if (o.parent === sam.root && o instanceof T.Mesh && o.geometry instanceof T.CircleGeometry) return;
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite || o instanceof T.Line) {
        if (!o.layers.isEnabled(COMBAT_FX_LAYER)) {
          hidden.push(o);
          o.visible = false;
        }
        return;
      }
      for (const child of o.children) conceal(child);
    }
    for (const o of sam.root.children) conceal(o);
    for (const part of parts) part.visible = true;
    sam.root.userData.wearingGuardian = true;
  }
  return { wear, remove };
}
