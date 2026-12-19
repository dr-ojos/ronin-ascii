import * as THREE from 'three';
import type { Attack, AvatarInput, Pose, WeaponForm } from './types';
import { sampleScalar } from './weapon-poses';

const { lerp, smoothstep } = THREE.MathUtils;
const mass: Record<WeaponForm, number> = {
  katana: 1, dual: 0.76, spear: 0.94, staff: 1.08, broad: 1.26, odachi: 1.16, rapier: 0.68, cleaver: 1.4
};
const pose = (): Pose => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion() });

/** Full-body attack transitions, shared by the mocap rig and the procedural fallback. */
export class KatanaAnimation {
  twist = 0;
  lean = 0;
  spin = 0;
  dash = 0;
  brace = 0;
  hipsYaw = 0;
  settle = 0;
  shift = 0;
  bank = 0;
  started = false;
  private drawing = false;
  private combo = -1;
  private progress = 1;
  private entry = [pose(), pose()];
  private entryTwist = 0;
  private entryLean = 0;
  private entrySpin = 0;
  private restPosition = new THREE.Vector3();
  private recoveryFrom = 0.78;

  update(dt: number, input: AvatarInput, move: Attack | undefined, weapon: THREE.Object3D, offhand: THREE.Object3D) {
    const attack = input.showWeapon ? null : input.attack;
    const p = THREE.MathUtils.clamp(attack?.p ?? 0, 0, 1);
    // Exchange the hilt at the belt for the live blade while the wrist
    // passes the scabbard. Cancels, the shop and death also put it away.
    if (offhand.userData.xiaSidearm) offhand.visible = !!attack?.draw && p >= .11 && p < .9;
    this.started = !!attack && (attack.combo !== this.combo || p < this.progress);
    if (this.started) {
      this.entry[0].pos.copy(weapon.position);
      this.entry[0].q.copy(weapon.quaternion);
      // When releasing a two-handed grip, start at the rear palm. The
      // hidden offhand can still be parked at the end of an earlier cut.
      const release = attack?.draw && !this.drawing;
      const source = release ? weapon : offhand;
      this.entry[1].pos.copy(source.position);
      this.entry[1].q.copy(source.quaternion);
      if (release) this.entry[1].pos.add(this.restPosition.set(0, 0, -.07).applyQuaternion(source.quaternion));
      this.entryTwist = this.twist;
      this.entryLean = this.lean;
      this.entrySpin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin));
    }
    this.drawing = !!attack?.draw;
    this.combo = attack?.combo ?? -1;
    this.progress = p;
    this.recoveryFrom = move?.keys[move.keys.length - 2][0] ?? 0.78;
    const blend = 1 - Math.exp(-dt * 32);
    const entry = smoothstep(p, 0, 0.18);
    const weight = mass[input.weaponForm];
    const quick = input.style === 'xia' || input.style === 'jinwoo' || input.style === 'lumen';
    const rooted = input.style === 'igris' || input.style === 'sohei';
    const turn = input.style === 'hwarang' ? 1.18 : rooted ? 0.94 : 1;
    if (attack && move) {
      // Lead with the pelvis, then let the shoulders and hands travel through.
      // Sample turns unwrapped, so fast spins never reverse at a low frame rate.
      this.twist = lerp(this.entryTwist, sampleScalar(move.twist, p) * turn, entry);
      this.lean = lerp(this.entryLean, move.lean ? sampleScalar(move.lean, p) : 0, entry);
      this.spin = (move.spin ? sampleScalar(move.spin, p) : 0) + this.entrySpin * (1 - entry);
      const ahead = sampleScalar(move.twist, Math.min(1, p + 0.055)) * turn;
      this.hipsYaw = lerp(this.twist, ahead, entry) * (quick ? 0.26 : 0.36);
    } else {
      this.twist *= 1 - blend;
      this.lean *= 1 - blend;
      this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin)) * (1 - blend);
      this.hipsYaw *= 1 - blend;
    }
    this.dash = lerp(this.dash, Number(input.dash), 1 - Math.exp(-dt * 24));
    const grounded = !input.dash && !input.showWeapon && (input.jumpY ?? 0) < 0.02 && (input.vy ?? 0) <= 0;
    const rise = move?.rise ? sampleScalar(move.rise, p) : 0;
    const drive = this.combo === 3 || (input.weaponForm === 'odachi' && this.combo === 2);
    const plant = grounded && attack && !move?.spin && !drive
      ? smoothstep(p, 0, 0.16) * (1 - smoothstep(p, 0.72, 1)) : 0;
    this.brace = lerp(this.brace, plant, blend) * (1 - smoothstep(rise, 0, 0.08));
    const load = attack && grounded ? Math.sin(Math.PI * p) * (1 - smoothstep(rise, 0, 0.1)) : 0;
    const sink = (rooted ? 0.079 : quick ? 0.069 : 0.057) * weight;
    this.settle = lerp(this.settle, -load * (sink + Math.max(0, this.lean) * 0.09), blend);
    this.shift = lerp(this.shift, load * this.twist * (quick ? 0.16 : 0.11), blend);
    this.bank = lerp(this.bank, -this.twist * (quick ? 0.24 : 0.16) * load, blend);
  }

  blendWeapon(position: THREE.Vector3, rotation: THREE.Quaternion, input: AvatarInput, rest: Pose, heightScale = 1, left = false) {
    if (!input.attack || input.showWeapon) return;
    const entry = this.entry[left ? 1 : 0];
    const blend = smoothstep(input.attack.p, 0, 0.18);
    if (left && input.attack.draw) {
      this.restPosition.set(0, 0, input.weaponForm === 'katana' ? -.065 : -.11)
        .applyQuaternion(rest.q).add(rest.pos);
    } else this.restPosition.copy(rest.pos);
    this.restPosition.y += rest.pos.y * (heightScale - 1);
    const recovery = smoothstep(input.attack.p, this.recoveryFrom, 1);
    position.lerp(this.restPosition, recovery).lerp(entry.pos, 1 - blend);
    rotation.slerp(rest.q, recovery).slerp(entry.q, 1 - blend);
  }
}
