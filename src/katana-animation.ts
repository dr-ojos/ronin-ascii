import * as THREE from 'three';
import type { Attack, AvatarInput, Pose } from './types';
import { sampleScalar } from './weapon-poses';

/** Per-avatar transitions, shared by the mocap rig and the procedural fallback. */
export class KatanaAnimation {
  twist = 0;
  lean = 0;
  spin = 0;
  dash = 0;
  brace = 0;
  hipsYaw = 0;
  settle = 0;
  shift = 0;
  started = false;
  private combo = -1;
  private progress = 1;
  private entryPosition = new THREE.Vector3();
  private entryRotation = new THREE.Quaternion();
  private restPosition = new THREE.Vector3();
  private recoveryFrom = 0.78;

  update(dt: number, input: AvatarInput, move: Attack | undefined, weapon: THREE.Object3D) {
    const attack = input.weaponForm === 'katana' && !input.showWeapon ? input.attack : null;
    const p = THREE.MathUtils.clamp(attack?.p ?? 0, 0, 1);
    this.started = !!attack && (attack.combo !== this.combo || p < this.progress);
    if (this.started) {
      this.entryPosition.copy(weapon.position);
      this.entryRotation.copy(weapon.quaternion);
    }
    this.combo = attack?.combo ?? -1;
    this.progress = p;
    this.recoveryFrom = move?.keys[move.keys.length - 2][0] ?? 0.78;
    const blend = 1 - Math.exp(-Math.max(0, dt) * 32);
    this.twist = THREE.MathUtils.lerp(this.twist, attack && move ? sampleScalar(move.twist, p) : 0, blend);
    this.lean = THREE.MathUtils.lerp(this.lean, attack && move?.lean ? sampleScalar(move.lean, p) : 0, blend);
    const spin = attack && move?.spin ? sampleScalar(move.spin, p) : 0;
    this.spin += Math.atan2(Math.sin(spin - this.spin), Math.cos(spin - this.spin)) * blend;
    if (!attack) this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin));
    this.dash = THREE.MathUtils.lerp(this.dash, Number(input.dash), 1 - Math.exp(-Math.max(0, dt) * 24));
    const grounded = !input.dash && !input.showWeapon && (input.jumpY ?? 0) < 0.02 && (input.vy ?? 0) <= 0;
    const pivot = attack?.combo === 2
      ? THREE.MathUtils.smoothstep(p, 0.18, 0.30) * (1 - THREE.MathUtils.smoothstep(p, 0.78, 0.94)) : 0;
    const iaiLunge = attack?.combo === 3
      ? THREE.MathUtils.smoothstep(p, 0.26, 0.32) * (1 - THREE.MathUtils.smoothstep(p, 0.46, 0.58)) : 0;
    const weight = attack && grounded
      ? THREE.MathUtils.smoothstep(p, 0, 0.16) * (1 - THREE.MathUtils.smoothstep(p, 0.78, 1)) * (1 - pivot) * (1 - iaiLunge) : 0;
    this.brace = THREE.MathUtils.lerp(this.brace, weight, blend);
    this.hipsYaw = this.twist * 0.28;
    this.settle = -0.045 * this.brace;
    this.shift = this.hipsYaw * 0.10 * this.brace;
  }

  blendWeapon(position: THREE.Vector3, rotation: THREE.Quaternion, input: AvatarInput, rest: Pose, heightScale = 1) {
    if (input.weaponForm !== 'katana' || !input.attack || input.showWeapon) return;
    // A chained cut starts at the actual previous grip, then meets its keyed path
    // before the impact. Capture once so this stays independent of frame rate.
    const entry = THREE.MathUtils.smoothstep(input.attack.p, 0, 0.20);
    this.restPosition.copy(rest.pos);
    this.restPosition.y *= heightScale;
    const recovery = THREE.MathUtils.smoothstep(input.attack.p, this.recoveryFrom, 1);
    position.lerp(this.restPosition, recovery).lerp(this.entryPosition, 1 - entry);
    rotation.slerp(rest.q, recovery).slerp(this.entryRotation, 1 - entry);
  }
}
