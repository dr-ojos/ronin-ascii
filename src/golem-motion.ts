import * as THREE from 'three';
import type { CompanionAnimInput } from './companion-models';

type Joint = THREE.Object3D;
type Arm = { clavicle: Joint; upper: Joint; fore: Joint; wrist: Joint; fingers: Joint };
type Leg = { hip: Joint; shin: Joint; ankle: Joint };
type GolemRig = {
  hips: Joint; waist: Joint; chest: Joint; neck: Joint; head: Joint;
  armL: Arm; armR: Arm; legL: Leg; legR: Leg;
  jaw?: Joint; loin?: Joint; loinBack?: Joint;
};

const damp = THREE.MathUtils.damp;

// Same gait, weight transfer and four attacks for the stone companion and
// possessed golems. Only distances change with the proportions of the rig.
export function golemMotion(rig: GolemRig, size = 1, restY = .96) {
  const { hips, waist, chest, neck, head, jaw, loin, loinBack, armL, armR, legL, legR } = rig;
  const shoulderL = armL.clavicle.position.y, shoulderR = armR.clavicle.position.y;
  let stompT = 0;
  let idleT = 0;
  let moveBlend = 0;
  let sprintBlend = 0;

  const easeOutCubic = (x: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(x, 0, 1), 3);
  const easeInOutSine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * THREE.MathUtils.clamp(x, 0, 1));

  return (dt: number, o: CompanionAnimInput) => {
    moveBlend = damp(moveBlend, o.moving, 9.5, dt);
    sprintBlend = damp(sprintBlend, (o.sprinting ?? 0) * o.moving, 8.5, dt);
    const speedNorm = THREE.MathUtils.clamp(o.speed / 8.5, 0, 1.45);
    const runBlend = THREE.MathUtils.clamp(sprintBlend + Math.max(0, speedNorm - 0.55) * 0.65 * moveBlend, 0, 1);

    // Fast, athletic bipedal leg turnover when running; independent calm breath clock when idle
    const cadence = (5.6 + speedNorm * 4.2 + runBlend * 3.4) * moveBlend;
    stompT += dt * cadence;
    idleT += dt * 1.9;
    const breath = Math.sin(idleT);

    const windup = o.state === 'windup';
    const strike = o.state === 'strike';
    const style = (o.attackStyle ?? 0) % 4;
    const p = THREE.MathUtils.clamp(o.attackProg ?? 0.5, 0, 1);

    const power = windup ? easeOutCubic(p) : strike ? 1 - easeInOutSine(p) : 0;
    const heat = 1 + .08 * Math.sin(idleT * 2.2) + power * .38;
    // ---- Bipedal run/walk leg kinematics (contact -> recoil -> push-off -> high-knee swing)
    const phL = stompT, phR = stompT + Math.PI;
    const strideAmp = (0.56 + runBlend * 0.36) * moveBlend;
    const evalLeg = (ph: number, sx: number) => {
      const s = Math.sin(ph), s2 = Math.sin(2 * ph);
      // Asymmetric stride: snappy forward whip + grounded powerful push-off
      const hipX = (s - 0.16 * s2) * strideAmp - 0.08 * runBlend * moveBlend;
      // High-knee recovery tuck during swing + muscular knee cushion on impact
      const swingTuck = Math.pow(Math.max(0, -Math.cos(ph - 0.22)), 1.35) * (0.72 + runBlend * 0.56);
      const stanceRecoil = Math.pow(Math.max(0, Math.cos(ph + 0.35)), 2.0) * (0.20 + runBlend * 0.18);
      const kneeX = 0.14 * (1 - moveBlend) + (0.08 + swingTuck + stanceRecoil) * moveBlend;
      // Ankle plantarflexes on toe-off and dorsiflexes to clear the ground during forward swing
      const toeOff = Math.pow(Math.max(0, s), 1.6) * (0.26 + runBlend * 0.18);
      const dorsiflex = Math.max(0, -s) * 0.16;
      const ankleX = (-hipX * 0.42 - kneeX * 0.32 + toeOff - dorsiflex) * moveBlend;
      // Subtle natural hip abduction so armoured thighs clear the pelvis cleanly
      const hipZ = sx * (0.045 + Math.max(0, -s) * (0.045 + runBlend * 0.035) * moveBlend);
      return { hipX, hipZ, kneeX, ankleX };
    };
    const lLeg = evalLeg(phL, 1);
    const rLeg = evalLeg(phR, -1);

    // ---- Core weight, double-frequency stride bounce, contrapposto spine torsion & turn banking
    const bounce = -Math.cos(2 * stompT - 0.28);
    const bank = THREE.MathUtils.clamp(-(o.turnRate ?? 0) * 0.055, -0.18, 0.18);
    let hipsY = 0.96 + (bounce * (0.068 + runBlend * 0.055) - 0.035 * runBlend) * moveBlend + breath * 0.022 * (1 - moveBlend);
    const landing = strike && style === 3 ? Math.sin(Math.PI * p * 2) * (1 - p) : 0;
    let hipsX = -Math.sin(stompT) * (.079 + runBlend * .018) * moveBlend;
    let hipsYaw = -Math.sin(stompT) * (0.11 + runBlend * 0.07) * moveBlend;
    let hipsRoll = Math.sin(stompT) * (0.042 + runBlend * 0.028) * moveBlend + bank * 0.65;
    let hipsPitch = 0.06 + (0.08 + 0.14 * runBlend) * moveBlend;

    let waistYaw = Math.sin(stompT - 0.14) * (0.14 + runBlend * 0.10) * moveBlend;
    let waistPitch = 0.04 + (0.06 + 0.09 * runBlend) * moveBlend;
    let chestYaw = Math.sin(stompT - 0.24) * (0.18 + runBlend * 0.14) * moveBlend;
    let chestPitch = 0.05 + (0.07 + 0.11 * runBlend) * moveBlend + bounce * 0.028 * moveBlend + breath * 0.026 * (1 - moveBlend);
    let chestRoll = -Math.sin(stompT - 0.16) * (0.035 + runBlend * 0.022) * moveBlend + bank * 0.45;

    // ---- Athletic arm drive with shoulder-girdle follow-through, cross-body arc & elbow lag
    const armDriveL = -Math.sin(phL - 0.12) - 0.14 * Math.sin(2 * (phL - 0.12));
    const armDriveR = -Math.sin(phR - 0.12) - 0.14 * Math.sin(2 * (phR - 0.12));
    const fwdL = Math.max(0, -armDriveL), backL = Math.max(0, armDriveL);
    const fwdR = Math.max(0, -armDriveR), backR = Math.max(0, armDriveR);
    const armAmp = (0.68 + runBlend * 0.44) * moveBlend;

    let clavLY = fwdL * (0.045 + runBlend * 0.035) * moveBlend + breath * 0.022 * (1 - moveBlend);
    let clavRY = fwdR * (0.045 + runBlend * 0.035) * moveBlend + breath * 0.022 * (1 - moveBlend);
    let clavLZ = (0.035 + fwdL * 0.075 - backL * 0.045) * moveBlend + breath * 0.02 * (1 - moveBlend);
    let clavRZ = -(0.035 + fwdR * 0.075 - backR * 0.045) * moveBlend - breath * 0.02 * (1 - moveBlend);
    let clavLYaw = -armDriveL * (0.10 + runBlend * 0.07) * moveBlend;
    let clavRYaw = armDriveR * (0.10 + runBlend * 0.07) * moveBlend;

    let armLX = armDriveL * armAmp - (0.10 + runBlend * 0.22) * moveBlend - 0.06 * (1 - moveBlend);
    let armRX = armDriveR * armAmp - (0.10 + runBlend * 0.22) * moveBlend - 0.06 * (1 - moveBlend);
    let armLY = -(0.12 + fwdL * (0.22 + runBlend * 0.10)) * moveBlend - 0.06 * (1 - moveBlend);
    let armRY = (0.12 + fwdR * (0.22 + runBlend * 0.10)) * moveBlend + 0.06 * (1 - moveBlend);
    let armLZ = (0.09 + backL * 0.055 - fwdL * 0.03) * moveBlend + 0.08 * (1 - moveBlend);
    let armRZ = -(0.09 + backR * 0.055 - fwdR * 0.03) * moveBlend - 0.08 * (1 - moveBlend);

    // Forearm bends tightly on forward drive and opens with delayed momentum on backswing
    const foreLagL = Math.sin(phL - 0.36);
    const foreLagR = Math.sin(phR - 0.36);
    let foreLX = -0.32 * (1 - moveBlend) + (-0.52 - runBlend * 0.62 - Math.max(0, foreLagL) * (0.36 + runBlend * 0.22) + Math.max(0, -foreLagL) * 0.16) * moveBlend;
    let foreRX = -0.32 * (1 - moveBlend) + (-0.52 - runBlend * 0.62 - Math.max(0, foreLagR) * (0.36 + runBlend * 0.22) + Math.max(0, -foreLagR) * 0.16) * moveBlend;
    let wristLX = Math.sin(phL - 0.55) * (0.12 + runBlend * 0.08) * moveBlend;
    let wristRX = Math.sin(phR - 0.55) * (0.12 + runBlend * 0.08) * moveBlend;
    let fingerCurlL = 0.45 + runBlend * 0.55, fingerCurlR = 0.45 + runBlend * 0.55;

    let legHipL = lLeg.hipX - 0.06 * (1 - moveBlend), legHipR = rLeg.hipX - 0.06 * (1 - moveBlend);
    let legHipZL = lLeg.hipZ, legHipZR = rLeg.hipZ;
    let legKneeL = lLeg.kneeX, legKneeR = rLeg.kneeX;
    let legAnkleL = lLeg.ankleX, legAnkleR = rLeg.ankleX;
    let jawOpen = 0.02 + Math.max(0, breath) * 0.015 * (1 - moveBlend);

    if (windup) {
      const e = easeOutCubic(p);
      hipsYaw = 0; chestRoll = 0; clavLYaw = 0; clavRYaw = 0; armLY = 0; armRY = 0; legHipZL = 0.05; legHipZR = -0.05;
      fingerCurlL = 1.25; fingerCurlR = 1.25; jawOpen = 0.24 * e;
      if (style === 0) {
        // Move 0: Right Heavy Haymaker coil
        hipsY = 0.96 - 0.16 * e; hipsPitch = 0.18 * e; hipsRoll = -0.16 * e;
        waistYaw = -0.42 * e; chestYaw = -0.62 * e; chestPitch = 0.16 * e;
        clavRZ = -0.24 * e; clavLZ = 0.16 * e;
        armRX = 0.72 * e; armRZ = -0.98 * e; foreRX = -1.12 * e; wristRX = 0.25 * e;
        armLX = -1.10 * e; armLZ = 0.42 * e; foreLX = -0.72 * e;
        legHipL = -0.36 * e; legKneeL = 0.48 * e; legHipR = 0.34 * e; legKneeR = 0.32 * e;
      } else if (style === 1) {
        // Move 1: Left Crushing Uppercut coil
        hipsY = 0.96 - 0.22 * e; hipsPitch = 0.26 * e; hipsRoll = 0.18 * e;
        waistYaw = 0.40 * e; chestYaw = 0.56 * e; chestPitch = 0.26 * e;
        clavLZ = 0.26 * e; clavRZ = -0.16 * e;
        armLX = 0.82 * e; armLZ = 0.74 * e; foreLX = -1.24 * e; wristLX = 0.30 * e;
        armRX = -1.18 * e; armRZ = -0.40 * e; foreRX = -0.58 * e;
        legHipL = 0.36 * e; legKneeL = 0.40 * e; legHipR = -0.38 * e; legKneeR = 0.48 * e;
      } else if (style === 2) {
        // Move 2: Brute Double-Arm Charge Lunge coil (hunch low like a battering ram!)
        hipsY = 0.96 - 0.22 * e; hipsPitch = 0.36 * e;
        waistPitch = 0.18 * e; chestPitch = 0.26 * e;
        clavLZ = 0.20 * e; clavRZ = -0.20 * e;
        armLX = 0.95 * e; armLZ = 0.52 * e; foreLX = -1.05 * e;
        armRX = 0.95 * e; armRZ = -0.52 * e; foreRX = -1.05 * e;
        legHipL = -0.42 * e; legKneeL = 0.56 * e; legHipR = 0.36 * e; legKneeR = 0.42 * e;
        jawOpen = 0.34 * e;
      } else {
        // Move 3: Leaping Colossal Ground Smash (leaps up into the air raising both boulders!)
        const leap = Math.sin(p * Math.PI * 0.65) * 0.58;
        hipsY = 0.96 + leap; hipsPitch = -0.14 * e;
        waistPitch = -0.18 * e; chestPitch = -0.30 * e;
        clavLY = 0.16 * e; clavRY = 0.16 * e; clavLZ = 0.28 * e; clavRZ = -0.28 * e;
        armLX = -2.90 * e; armLZ = -0.22 * e; foreLX = -0.45 * e;
        armRX = -2.90 * e; armRZ = 0.22 * e; foreRX = -0.45 * e;
        legHipL = -0.36 * e; legKneeL = 0.62 * e; legHipR = -0.36 * e; legKneeR = 0.62 * e;
        jawOpen = 0.42 * e;
      }
    } else if (strike) {
      const snap = 1 - .78 * easeInOutSine((p - .28) / .72);
      hipsYaw = 0; chestRoll = 0; clavLYaw = 0; clavRYaw = 0; armLY = 0; armRY = 0; legHipZL = 0.05; legHipZR = -0.05;
      fingerCurlL = 1.32; fingerCurlR = 1.32; jawOpen = 0.32 * (1 - p * 0.6);
      if (style === 0) {
        hipsY = 0.96 - 0.08 * snap; hipsRoll = 0.20 * snap; hipsPitch = 0.18 * snap;
        waistYaw = 0.46 * snap; chestYaw = 0.68 * snap; chestPitch = 0.24 * snap;
        clavRY = 0.08 * snap; clavRZ = 0.24 * snap;
        armRX = -1.58 * snap; armRZ = 0.92 * snap; foreRX = -0.18 * snap; wristRX = -0.22 * snap;
        armLX = 0.62 * snap; armLZ = 0.30 * snap; foreLX = -0.66 * snap;
        legHipL = 0.38 * snap; legKneeL = 0.24 * snap; legHipR = -0.34 * snap; legKneeR = 0.46 * snap;
      } else if (style === 1) {
        hipsY = 0.96 + 0.12 * snap; hipsRoll = -0.20 * snap; hipsPitch = -0.08 * snap;
        waistYaw = -0.46 * snap; chestYaw = -0.60 * snap; chestPitch = -0.16 * snap;
        clavLY = 0.16 * snap; clavLZ = -0.20 * snap;
        armLX = -2.42 * snap; armLZ = -0.36 * snap; foreLX = -0.14 * snap; wristLX = -0.25 * snap;
        armRX = 0.60 * snap; armRZ = -0.28 * snap; foreRX = -0.64 * snap;
        legHipL = -0.32 * snap; legKneeL = 0.40 * snap; legHipR = 0.36 * snap; legKneeR = 0.22 * snap;
      } else if (style === 2) {
        // Double-arm crushing clap/ram smash forward!
        hipsY = 0.96 - 0.12 * snap; hipsPitch = 0.30 * snap;
        waistPitch = 0.16 * snap; chestPitch = 0.28 * snap;
        armLX = -1.65 * snap; armLZ = -0.52 * snap; foreLX = -0.25 * snap;
        armRX = -1.65 * snap; armRZ = 0.52 * snap; foreRX = -0.25 * snap;
        legHipL = 0.42 * snap; legKneeL = 0.26 * snap; legHipR = -0.38 * snap; legKneeR = 0.52 * snap;
      } else {
        // Crashing earth-shattering ground smash!
        hipsY = 0.96 - 0.28 * snap; hipsPitch = 0.28 * snap;
        waistPitch = 0.28 * snap; chestPitch = 0.40 * snap;
        clavLY = -0.12 * snap; clavRY = -0.12 * snap; clavLZ = -0.18 * snap; clavRZ = 0.18 * snap;
        armLX = -1.35 * snap; armLZ = -0.18 * snap; foreLX = -0.10 * snap;
        armRX = -1.35 * snap; armRZ = 0.18 * snap; foreRX = -0.10 * snap;
        legHipL = -0.42 * snap; legKneeL = 0.68 * snap; legHipR = -0.42 * snap; legKneeR = 0.68 * snap;
        jawOpen = 0.46 * (1 - p * 0.5);
      }
    }

    hipsY -= .096 * landing;
    chestPitch += .13 * landing;
    const kBody = strike ? 24 : windup ? 16 : (12 + moveBlend * (6 + runBlend * 5));
    const kArm = strike ? 28 : windup ? 17 : (13 + moveBlend * (7 + runBlend * 6));
    const kLeg = strike ? 24 : windup ? 16 : (13 + moveBlend * (8 + runBlend * 7));

    hips.position.y = damp(hips.position.y, restY + (hipsY - .96) * size, kBody, dt);
    hips.position.x = damp(hips.position.x, hipsX * size, kBody, dt);
    hips.rotation.y = damp(hips.rotation.y, hipsYaw, kBody, dt);
    hips.rotation.z = damp(hips.rotation.z, hipsRoll, kBody, dt);
    hips.rotation.x = damp(hips.rotation.x, hipsPitch, kBody, dt);

    waist.rotation.y = damp(waist.rotation.y, waistYaw, kBody, dt);
    waist.rotation.x = damp(waist.rotation.x, waistPitch, kBody, dt);
    chest.rotation.y = damp(chest.rotation.y, chestYaw, kBody, dt);
    chest.rotation.x = damp(chest.rotation.x, chestPitch, kBody, dt);
    chest.rotation.z = damp(chest.rotation.z, chestRoll, kBody, dt);

    armL.clavicle.position.y = damp(armL.clavicle.position.y, shoulderL + clavLY * size, kArm, dt);
    armR.clavicle.position.y = damp(armR.clavicle.position.y, shoulderR + clavRY * size, kArm, dt);
    armL.clavicle.rotation.z = damp(armL.clavicle.rotation.z, clavLZ, kArm, dt);
    armR.clavicle.rotation.z = damp(armR.clavicle.rotation.z, clavRZ, kArm, dt);
    armL.clavicle.rotation.y = damp(armL.clavicle.rotation.y, clavLYaw, kArm, dt);
    armR.clavicle.rotation.y = damp(armR.clavicle.rotation.y, clavRYaw, kArm, dt);

    armL.upper.rotation.x = damp(armL.upper.rotation.x, armLX, kArm, dt);
    armL.upper.rotation.y = damp(armL.upper.rotation.y, armLY, kArm, dt);
    armL.upper.rotation.z = damp(armL.upper.rotation.z, armLZ, kArm, dt);
    armL.fore.rotation.x = damp(armL.fore.rotation.x, foreLX, kArm, dt);
    armL.wrist.rotation.x = damp(armL.wrist.rotation.x, wristLX, kArm, dt);
    armL.fingers.rotation.x = damp(armL.fingers.rotation.x, -fingerCurlL, 15, dt);

    armR.upper.rotation.x = damp(armR.upper.rotation.x, armRX, kArm, dt);
    armR.upper.rotation.y = damp(armR.upper.rotation.y, armRY, kArm, dt);
    armR.upper.rotation.z = damp(armR.upper.rotation.z, armRZ, kArm, dt);
    armR.fore.rotation.x = damp(armR.fore.rotation.x, foreRX, kArm, dt);
    armR.wrist.rotation.x = damp(armR.wrist.rotation.x, wristRX, kArm, dt);
    armR.fingers.rotation.x = damp(armR.fingers.rotation.x, -fingerCurlR, 15, dt);

    legL.hip.rotation.x = damp(legL.hip.rotation.x, legHipL, kLeg, dt);
    legL.hip.rotation.z = damp(legL.hip.rotation.z, legHipZL, kLeg, dt);
    legL.shin.rotation.x = damp(legL.shin.rotation.x, legKneeL, kLeg, dt);
    legL.ankle.rotation.x = damp(legL.ankle.rotation.x, legAnkleL, kLeg, dt);

    legR.hip.rotation.x = damp(legR.hip.rotation.x, legHipR, kLeg, dt);
    legR.hip.rotation.z = damp(legR.hip.rotation.z, legHipZR, kLeg, dt);
    legR.shin.rotation.x = damp(legR.shin.rotation.x, legKneeR, kLeg, dt);
    legR.ankle.rotation.x = damp(legR.ankle.rotation.x, legAnkleR, kLeg, dt);

    // Head counters hunched torso pitch & swing twist and looks into turns!
    const totalTwist = hips.rotation.y + waist.rotation.y + chest.rotation.y;
    const totalPitch = hips.rotation.x + waist.rotation.x + chest.rotation.x;
    const turnLook = THREE.MathUtils.clamp((o.turnRate ?? 0) * 0.08, -0.28, 0.28);
    neck.rotation.y = damp(neck.rotation.y, -totalTwist * 0.48 + turnLook * 0.45, 14, dt);
    head.rotation.y = damp(head.rotation.y, -totalTwist * 0.40 + turnLook * 0.55 + Math.sin(idleT * 0.45) * 0.09 * (1 - moveBlend), 14, dt);
    head.rotation.x = damp(head.rotation.x, -totalPitch * 0.76 + bounce * 0.025 * moveBlend, 13, dt);
    if (jaw) jaw.rotation.x = damp(jaw.rotation.x, jawOpen * 0.4, 14, dt);
    // Loincloth trails the stride with dynamic kick and lateral sway
    if (loin && loinBack) {
      loin.rotation.x = damp(loin.rotation.x, -Math.max(legHipL, legHipR) * 0.65 - moveBlend * (0.18 + runBlend * 0.16), 11, dt);
      loin.rotation.z = damp(loin.rotation.z, -hips.rotation.y * 0.55, 10, dt);
      loinBack.rotation.x = damp(loinBack.rotation.x, Math.min(legHipL, legHipR) * 0.55 + moveBlend * (0.22 + runBlend * 0.20), 11, dt);
      loinBack.rotation.z = damp(loinBack.rotation.z, hips.rotation.y * 0.55, 10, dt);
    }
    return {power, heat};
  };
}
