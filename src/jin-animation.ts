import * as THREE from 'three';
import type { Attack, AvatarInput, Pose } from './types';
import { key, sampleScalar } from './weapon-poses';

const { lerp, smoothstep } = THREE.MathUtils;
const TAU = 2 * Math.PI;
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const swordIdle = key([-0.27, 0.93, 0.12], [-0.36, -0.31, 0.89], [0, -1, 0]);
const swordRun = key([-0.27, 1.02, 0.15], [-0.10, 0.40, 0.91], [0, -1, 0]);
const swordDash = key([-0.28, 1.03, 0.23], [-0.13, 0.30, 0.94], [0, -1, 0]);
const highRight = key([-0.35, 1.54, 0.06], [-0.27, 0.78, -0.56], [0, -0.2, 1]);
const acrossLow = key([0.13, 0.98, 0.32], [0.78, -0.49, 0.39], [0, -1, 0]);
const returnHigh = key([-0.21, 1.62, 0.27], [-0.36, 0.91, 0.20], [0, -0.35, 1]);
const lowGuard = key([-.39,.84,-.06], [-.73,-.44,-.52], [0,-1,0]);

const swordAttacks: Attack[] = [
  {
    keys: [[0, swordIdle], [0.22, highRight],
      [0.45, key([-0.09, 1.24, 0.43], [0.36, -0.40, 0.84], [0.2, -1, 0])],
      [0.64, acrossLow], [1, swordIdle]],
    twist: [[0, 0], [0.22, -0.36], [0.45, 0.23], [0.64, 0.42], [1, 0]],
    lean: [[0, 0], [0.22, -0.08], [0.48, 0.24], [0.70, 0.12], [1, 0]]
  }, {
    keys: [[0, swordIdle], [0.20, acrossLow],
      [0.43, key([-0.04, 1.11, 0.44], [-0.30, 0.65, 0.70], [0.15, 0.2, -1])],
      [0.65, returnHigh], [1, swordIdle]],
    twist: [[0, 0], [0.20, 0.33], [0.43, -0.18], [0.66, -0.35], [1, 0]],
    lean: [[0, 0], [0.20, 0.17], [0.46, 0.03], [0.68, -0.11], [1, 0]]
  }, {
    keys: [[0, swordIdle], [0.18, highRight],
      [0.36, key([-0.26, 1.30, 0.25], [-0.79, 0.05, 0.61], [0, -1, 0])],
      [0.50, key([-0.25, 1.20, 0.34], [-0.92, -0.10, 0.43], [0, -1, 0])],
      [0.73, acrossLow], [1, swordIdle]],
    twist: [[0, 0], [0.18, -0.38], [0.50, 0.11], [0.72, 0.30], [1, 0]],
    lean: [[0, 0], [0.24, 0.08], [0.58, 0.14], [1, 0]],
    rise: [[0, 0], [0.18, 0], [0.43, 0.24], [0.55, 0.22], [0.82, 0], [1, 0]],
    spin: [[0, 0], [0.18, 0], [0.75, TAU], [1, TAU]]
  }, {
    // Load the back shoulder during the dash, then drive up through contact.
    keys: [[0, swordIdle], [.24, lowGuard],
      [.36, key([-.42,.87,.22], [-.57,-.47,.71], [.61,.69,.37])],
      [.45, key([-.08,1.20,.53], [.27,.32,.91], [.7,.66,-.25])],
      [.59, key([.17,1.62,.31], [.72,.68,.10], [.2,.14,-1])],
      [.71, key([.12,1.55,.21], [.67,.63,-.38], [0,-.4,-1])],
      [.84, acrossLow], [1, swordIdle]],
    twist: [[0,0],[.26,-.48],[.45,.16],[.6,.52],[.77,.34],[1,0]],
    lean: [[0,0],[.26,.39],[.45,.18],[.61,-.12],[.8,.12],[1,0]],
    rise: [[0,0],[.27,-.08],[.44,0],[.59,.14],[.8,0],[1,0]]
  }
];

function daggers(side: -1 | 1) {
  const left = side === 1;
  const idle = key([side * (left ? 0.32 : 0.25), left ? 0.94 : 0.98, left ? 0.14 : 0.24],
    [side * 0.30, left ? -0.24 : 0.07, 0.94], [0.16 * side, -1, 0]);
  const run = key([side * 0.245, left ? 0.95 : 1.01, left ? 0.12 : 0.16],
    [0, left ? -0.33 : -0.20, 1], [0, -1, 0]);
  const dash = key([side * 0.25, left ? 0.97 : 1.04, left ? 0.14 : 0.24],
    [0, left ? -0.29 : -0.17, 1], [0, -1, 0]);
  const wind = key([side * 0.34, 1.30, 0.06], [side * 0.61, 0.59, -0.52], [0, -0.4, 1]);
  const cut = key([side * 0.11, 1.19, 0.42], [-side * 0.28, -0.12, 0.95], [-side * 0.4, -1, 0]);
  const finish = key([-side * 0.08, 0.98, 0.32], [-side * 0.70, -0.45, 0.55], [0, -1, 0]);
  const low = key([side * 0.34, 0.91, 0.05], [side * 0.54, -0.56, -0.62], [0, 0, 1]);
  const riseCut = key([side * 0.13, 1.24, 0.41], [-side * 0.23, 0.53, 0.81], [-side * 0.3, 0, -1]);
  const high = key([side * 0.08, 1.59, 0.29], [-side * 0.33, 0.93, 0.15], [0, 0, -1]);
  const cross = key([-side * 0.075, left ? 1.14 : 1.29, 0.40], [-side * 0.76, -0.05, 0.65], [0, -1, 0]);
  const spread = key([side * 0.40, left ? 1.19 : 1.13, 0.21], [side * 0.87, -0.08, 0.48], [0, -1, 0]);
  const tuck = key([side * 0.20, 1.11, 0.18], [side * 0.43, 0.54, 0.72], [0, 0, -1]);
  const overhead = key([side * 0.19, 1.56, 0.21], [side * 0.16, 0.85, -0.50], [0, -0.2, 1]);
  const plunge = key([side * 0.20, 0.99, 0.44], [side * 0.19, -0.72, 0.67], [0, -1, 0]);

  function alternating(first: boolean, rising: boolean): Attack {
    const [prep, impact, follow] = rising ? [low, riseCut, high] : [wind, cut, finish];
    return {
      keys: first
        ? [[0, idle], [0.18, prep], [0.36, impact], [0.52, follow], [0.77, tuck], [1, idle]]
        : [[0, idle], [0.32, tuck], [0.44, prep], [0.60, impact], [0.77, follow], [1, idle]],
      twist: (rising
        ? [[0, 0], [0.21, 0.24], [0.36, -0.28], [0.60, 0.29], [0.78, 0.11], [1, 0]]
        : [[0, 0], [0.18, -0.25], [0.36, 0.28], [0.60, -0.27], [0.78, -0.10], [1, 0]]),
      lean: [[0, 0], [0.19, -0.03], [0.36, 0.14], [0.49, 0.07], [0.61, 0.19], [1, 0]]
    };
  }
  const attacks: Attack[] = [alternating(!left, false), alternating(left, true), {
    keys: [[0, idle], [0.23, left ? low : wind], [0.49, cross], [0.70, spread], [1, idle]],
    twist: [[0, 0], [0.23, -0.18], [0.49, 0.13], [0.70, 0.27], [1, 0]],
    lean: [[0, 0], [0.23, 0.16], [0.49, 0.08], [0.70, 0.25], [1, 0]],
    rise: [[0, 0], [0.2, 0], [0.46, 0.29], [0.63, 0.16], [0.75, 0], [1, 0]]
  }, {
    // Alternating uppercuts, then both daggers snap down on the fourth beat.
    keys: left
      ? [[0,idle],[.18,tuck],[.36,low],[.5,riseCut],[.59,high],[.72,overhead],[.82,plunge],[.91,spread],[1,idle]]
      : [[0,idle],[.19,low],[.34,riseCut],[.43,high],[.55,low],[.66,riseCut],[.74,overhead],[.82,plunge],[.91,spread],[1,idle]],
    rise: [[0,0],[.18,0],[.42,.32],[.67,.55],[.82,0],[1,0]],
    twist: [[0,0],[.19,-.35],[.34,.29],[.5,-.33],[.66,.28],[.82,0],[1,0]],
    lean: [[0,0],[.18,.31],[.4,.06],[.74,-.16],[.83,.41],[1,0]]
  }];
  return { idle, run, dash, attacks };
}

const rightDaggers = daggers(-1);
const leftDaggers = daggers(1);
const positions = new Map<Attack, THREE.CatmullRomCurve3>();
for (const attack of [...swordAttacks, ...rightDaggers.attacks, ...leftDaggers.attacks]) {
  positions.set(attack, new THREE.CatmullRomCurve3(attack.keys.map(([, pose]) => pose.pos)));
}

function sampleCut(attack: Attack, progress: number, pos: THREE.Vector3, q: THREE.Quaternion) {
  let i = 0;
  while (i < attack.keys.length - 2 && progress > attack.keys[i + 1][0]) i++;
  const [start, a] = attack.keys[i], [end, b] = attack.keys[i + 1];
  const t = THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1);
  // Carry the hilt through the intermediate poses without stopping at each key.
  positions.get(attack)!.getPoint((i + t) / (attack.keys.length - 1), pos);
  q.slerpQuaternions(a.q, b.q, lerp(t, smoothstep(t, 0, 1), 0.38));
}

export function jinMove(input: AvatarInput, left = false) {
  if (!input.attack || !input.jinBlade || input.showWeapon) return undefined;
  const attacks = input.weaponForm === 'dual'
    ? (left ? leftDaggers : rightDaggers).attacks : swordAttacks;
  return attacks[input.attack.combo];
}

/** The phase of the visible sweep for each hand. Impact particles are handled by hit detection. */
export function jinSweep(dual: boolean, combo: number, p: number, left = false) {
  const window = (from: number, to: number) =>
    smoothstep(p, from, from + 0.06) * (1 - smoothstep(p, to - 0.07, to));
  if (!dual) {
    const [from, to] = swordSweep[combo] ?? swordSweep[0];
    return window(from, to);
  }
  if (combo < 2) return (combo === 0) !== left ? window(0.25, 0.52) : window(0.49, 0.74);
  if (combo === 2) return Math.max(window(0.34, 0.56), window(0.57, 0.76));
  return Math.max(window(0.25, 0.72), window(0.74, 0.89));
}

const swordSweep = [[0.29, 0.63], [0.26, 0.64], [0.32, 0.74], [0.31, 0.66]] as const;

export function jinFreeHand(input: AvatarInput, phase: number, moving: number, running: number, out: THREE.Vector3) {
  const progress = input.attack?.p ?? 0;
  const turn = jinMove(input);
  const balance = turn ? sampleScalar(turn.twist, progress) : 0;
  const counterSwing = -Math.sin(phase) * moving * lerp(0.11, 0.22, running);
  out.set(0.24 + Math.abs(balance) * 0.21, 0.90 + moving * 0.13 + Math.abs(balance) * 0.12,
    0.04 + counterSwing - balance * 0.30);
  return out;
}

/** Jin's signature blades share the leg cadence while each hand follows its own keyed path. */
export class JinAnimation {
  private combo = -1;
  private progress = 1;
  private readonly entry: Pose[] = Array.from({ length: 2 }, () => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion() }));
  private carryRotation = new THREE.Quaternion();

  update(input: AvatarInput, right: THREE.Object3D, left: THREE.Object3D) {
    const attack = input.jinBlade && !input.showWeapon ? input.attack : null;
    if (attack && (attack.combo !== this.combo || attack.p < this.progress)) {
      this.entry[0].pos.copy(right.position);
      this.entry[0].q.copy(right.quaternion);
      this.entry[1].pos.copy(left.position);
      this.entry[1].q.copy(left.quaternion);
    }
    this.combo = attack?.combo ?? -1;
    this.progress = attack?.p ?? 1;
  }

  sample(input: AvatarInput, phase: number, moving: number, running: number, left: boolean,
    pos: THREE.Vector3, q: THREE.Quaternion, heightScale = 1, heightOffset = 0) {
    const daggers = left ? leftDaggers : rightDaggers;
    const single = input.weaponForm === 'katana';
    const idle = single ? swordIdle : daggers.idle;
    const move = jinMove(input, left);
    const side = left ? 1 : -1;
    if (move) {
      sampleCut(move, this.progress, pos, q);
    } else if (input.dash) {
      const dash = single ? swordDash : daggers.dash;
      pos.copy(dash.pos);
      q.copy(dash.q);
    } else {
      const run = single ? swordRun : daggers.run;
      const carry = moving * lerp(0.47, 1, running);
      pos.lerpVectors(idle.pos, run.pos, carry);
      q.slerpQuaternions(idle.q, run.q, carry);
      const swing = Math.sin(phase) * -side;
      pos.z += swing * moving * lerp(0.09, 0.17, running);
      pos.y += (single
        ? Math.max(0, swing) * 0.078 - Math.max(0, -swing) * 0.028
        : (0.04 + swing * lerp(0.09, 0.17, running))) * moving;
      pos.x += side * moving * (single ? 0.012 - 0.022 * swing : -0.012 * swing);
      pos.y += Math.sin(input.time * 1.9 + side * 0.25) * 0.008 * (1 - moving);
      // The wrist follows the forearm with a small delay, so the blade has weight.
      const laggedSwing = Math.sin(phase - 0.36) * -side;
      const pitch = single
        ? laggedSwing * lerp(0.12, 0.23, running)
        : (0.30 + laggedSwing * lerp(0.27, 0.55, running));
      q.premultiply(this.carryRotation.setFromAxisAngle(X, -pitch * moving));
      const lateralRoll = single ? 0.04 + 0.06 * Math.cos(phase) : 0.022 * Math.cos(phase);
      q.premultiply(this.carryRotation.setFromAxisAngle(Z, side * moving * lateralRoll));
    }
    pos.y = pos.y * heightScale + heightOffset;
    if (move) {
      const entry = this.entry[left ? 1 : 0];
      const weight = 1 - smoothstep(this.progress, 0, 0.19);
      pos.lerp(entry.pos, weight);
      q.slerp(entry.q, weight);
    }
  }
}
