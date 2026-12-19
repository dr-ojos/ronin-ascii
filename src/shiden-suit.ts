import * as T from 'three';
import type { Avatar } from './types';
import { suitVisibility } from './wetzermon-suit';
import { jinClothes } from './jin-outfit';
import { shidenAura } from './shiden-aura';
import { finishShidenCloth, fitShidenArmor, shidenHead, shidenMantle, shidenPalette } from './shiden-costume';
import { shidenBlade, shidenPlate } from './shiden-relics';
import { CLS, tagTree } from './materials';

export function createShidenSuit(sam: Avatar, bones: Record<string, T.Object3D>, inverse: Record<string, T.Matrix4>, root: T.Matrix4) {
  // Inverse bind matrices in avatar space. The first equip may be mid-attack.
  const bind: Record<string, T.Matrix4> = {};
  for (const key in bones) bind[key] = inverse[key].clone().multiply(root);
  const P = (key: string) => new T.Vector3().setFromMatrixPosition(bind[key].clone().invert());
  const parts: T.Object3D[] = [];
  const base = new T.Group();
  base.name = shidenPlate.id;
  sam.root.add(base);
  parts.push(base);
  const rig = { ...bones };
  if (!rig.Neck) {
    rig.Neck = rig.Head;
    rig.Spine = rig.Spine2 = rig.Spine1;
    bind.Neck = bind.Head;
    bind.Spine = bind.Spine2 = bind.Spine1;
  }
  const body = jinClothes(rig, { palette: shidenPalette, armorFit: true, cut: 'shiden' }, bind);
  finishShidenCloth(body.material);
  body.visible = true;
  body.userData.part = 'shiden-cloth';
  base.add(body);
  const attach = (key: string, part: T.Object3D) => {
    part.updateMatrix();
    part.matrix.premultiply(bind[key]).decompose(part.position, part.quaternion, part.scale);
    rig[key].add(part);
    parts.push(part);
  };
  const helmet = shidenHead(0xff142b, shidenBlade.glow);
  const head = P('Head'), height = P('HeadTop_End').y - head.y;
  helmet.group.scale.setScalar(height / .215 * .571);
  helmet.group.position.copy(head).add(new T.Vector3(0, height * .30, .01));
  helmet.knot.scale.set(.78, .73, .82);
  attach('Head', helmet.group);
  const mantle = shidenMantle();
  fitShidenArmor(P, attach, shidenBlade.glow, mantle.mesh, 'player');
  for (const part of parts) {
    tagTree(part, CLS.actor);
    part.traverse(o => {
      if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = !o.material.transparent;
    });
  }
  const field = shidenAura(base, rig, helmet.knot, helmet.tails, .69);
  const torso = { a: new T.Vector3(), b: new T.Vector3(), r: .148 };
  const colliders = [torso];
  const { wear, remove } = suitVisibility(sam, parts);
  return {
    wear(keepHead = false) { wear(keepHead); helmet.group.visible = !keepHead; },
    remove,
    update(_time: number, stride: number, attack: boolean, _dual: boolean, dt: number) {
      base.updateWorldMatrix(true, false);
      rig.Neck.getWorldPosition(torso.a);
      rig.Hips.getWorldPosition(torso.b);
      const floor = sam.root.position.y + .035;
      if (helmet.group.visible) helmet.update(dt, stride * 5, colliders, floor);
      mantle.update(dt, stride, colliders, floor);
      field.update(dt, stride, attack, helmet.group.visible);
    }
  };
}
