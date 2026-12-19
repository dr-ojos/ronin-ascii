// Xiákè's sword school. Hilt, point and cutting edge are in body space.
// These curves use the existing hit clock, including the original single
// sword timing when the second blade comes out for just one technique.
import type { Attack, AvatarInput, Pose, Vec3 } from './types';
import { key } from './weapon-poses';

const turn = 2 * Math.PI;
const guard = key([-.05, 1.09, .42], [.05, .5, .86], [0, -1, 0]);
const high = key([-.33, 1.56, .23], [-.73, .56, -.38], [.4, -.1, 1]);
const low = key([.28, .92, .27], [.96, -.28, -.14], [0, -.4, -1]);
const forward = key([-.04, 1.24, .57], [.03, -.03, 1], [.65, -.75, 0]);

// K: shoulder cut, rising return into a thrust, then a turning cut that
// carries the edge across the target as the pivot finishes.
function single(first: number, second: number, last: number): Attack[] {
  return [{
    keys: [[0, guard], [.21, high],
      [first - .11, key([-.24, 1.52, .44], [-.51, .61, .65], [.6, -.5, 1])],
      [first, forward], [first + .14, low],
      [.79, key([.17, .96, .35], [.66, -.42, .69], [.25, -.91, -.7])], [1, guard]],
    twist: [[0, 0], [.21, -.74], [first, .18], [first + .16, .76], [1, 0]],
    lean: [[0, 0], [.21, -.13], [first, .31], [.69, .34], [1, 0]]
  }, {
    keys: [[0, guard], [.18, low],
      [second - .1, key([.17, 1.03, .39], [.56, -.24, .79], [-.8, .55, .61])],
      [second, key([.01, 1.21, .64], [-.09, .09, 1], [-.7, .7, -.1])],
      [second + .07, key([-.06, 1.29, .67], [-.13, .17, 1], [-.7, .7, -.2])],
      [.76, key([-.34, 1.56, .28], [-.64, .76, .09], [-.4, .2, -1])], [1, guard]],
    twist: [[0, 0], [.2, .65], [second, -.16], [.74, -.7], [1, 0]],
    lean: [[0, 0], [.2, .32], [second, .26], [.75, -.17], [1, 0]]
  }, {
    keys: [[0, guard], [.19, high],
      [.34, key([-.31, .98, .21], [-.91, -.16, -.37], [-.4, .22, 1])],
      [last, key([-.12, 1.14, .53], [-.18, .04, .99], [1, .18, .14])],
      [last + .16, key([.3, 1.38, .34], [.94, .29, .19], [.2, .14, -1])],
      [.83, low], [1, guard]],
    spin: [[0, 0], [.13, -.32], [.33, 2.6], [last, turn], [.68, turn + .24], [1, turn]],
    twist: [[0, 0], [.18, -.69], [.36, -.51], [last, .12], [.69, .75], [1, 0]],
    lean: [[0, 0], [.3, .3], [last, .21], [.68, -.11], [1, 0]]
  }];
}
const cuts = {
  katana: single(.45, .43, .5), broad: single(.52, .52, .52), odachi: single(.48, .46, .54)
};

function twin(side: -1 | 1) {
  // Mirror the trajectory, but stagger the wrists in depth where the
  // blades cross. This keeps the two hilts apart even at full extension.
  const pose = (x: number, y: number, z: number, d: Vec3, e: Vec3): Pose =>
    key([side * x, y, z], [side * d[0], d[1], d[2]], [side * e[0], e[1], e[2]]);
  const ready = pose(.3, .98, .26, [.28, .16, .95], [0, -1, 0]);
  const draw = pose(.27, 1, .14, [.37, -.17, -.92], [0, -1, 0]);
  const raised = pose(.41, 1.6, .21, [.71, .68, -.16], [-.52, -.25, 1]);
  const open = (height: number, tilt: number) =>
    pose(.62, height, .16, [.96, tilt, .22], [.12, -.2, -1]);
  const cross = (height: number, pitch: number) =>
    pose(.117, height + side * .058, .55 - side * .07, [-.62, pitch, .8], [-1, -.45, -.7]);
  const below = pose(.44, .87, .19, [.86, -.4, .22], [.12, -.91, -.33]);

  function alternate(rising: boolean): Attack {
    const sign = rising ? -1 : 1;
    const first = (side < 0) !== rising;
    const hit = first ? .36 : .60;
    const through = pose(.16, 1.22, .61, [-.2, sign * -.06, 1], [-.8, -sign, -.12]);
    const follow = rising ? cross(1.49, .59) : cross(.97, -.32);
    return {
      keys: [[0, ready], [.17, first ? rising ? below : raised : draw],
        [hit - .11, rising ? below : raised], [hit, through], [hit + .1, follow],
        [.81, rising ? raised : below], [1, ready]],
      twist: [[0, 0], [.19, -.67 * sign], [.39, .54 * sign], [.65, -.56 * sign], [1, 0]],
      lean: [[0, 0], [.19, rising ? .32 : -.12], [.39, .23], [.65, rising ? -.09 : .32], [1, 0]]
    };
  }

  // J: one low revolution. Exchange the high and low blade halfway,
  // then fold the arms back into guard. Each wrist traces a separate arc.
  const sweep: Attack = {
    keys: [[0, ready], [.15, draw], [.23, cross(1.2, .29)],
      [.36, open(1.16 + side * .26, side * .25)],
      [.5, open(1.14, .04)], [.65, open(1.18 - side * .26, -side * .23)],
      [.8, cross(1.14, -.13)], [1, ready]],
    spin: [[0, 0], [.15, -.48], [.36, 1.48], [.65, 4.8], [.84, turn], [1, turn]],
    twist: [[0, 0], [.16, -.72], [.4, -.12], [.69, .42], [.83, .53], [1, 0]],
    lean: [[0, 0], [.17, .32], [.36, .28], [.63, -.05], [.8, .26], [1, 0]]
  };
  const scissors: Attack = {
    keys: [[0, ready], [.2, draw], [.32, raised], [.49, cross(1.22, -.09)],
      [.56, cross(1.07, -.19)], [.7, open(1.3, .29)], [.82, open(1.21, .02)], [1, ready]],
    twist: [[0, 0], [.2, -.66], [.49, .24], [.7, -.31], [1, 0]],
    lean: [[0, 0], [.22, -.18], [.49, .42], [.7, -.13], [1, 0]]
  };
  const drawSweep: Attack = {
    ...sweep,
    keys: [...sweep.keys.slice(0, -1), [.89, side === 1 ? draw : ready], [1, ready]]
  };

  // L with the paired set: the feet leave the ground after loading,
  // both blades spiral on opposite levels, then close on the landing.
  const airborne: Attack = {
    keys: [[0, ready], [.14, draw], [.23, cross(1.12, .34)],
      [.34, open(1.22 + side * .26, side * .33)],
      [.5, open(1.18 - side * .25, -side * .35)],
      [.66, open(1.24 + side * .18, side * .19)],
      [.745, raised], [.82, cross(1.09, -.39)], [.89, cross(.92, -.44)], [1, ready]],
    spin: [[0, 0], [.14, -.52], [.34, 2.95], [.5, turn], [.66, 9.7], [.815, 2 * turn], [1, 2 * turn]],
    rise: [[0, 0], [.16, 0], [.31, .48], [.47, .74], [.61, .63], [.75, .31], [.82, 0], [1, 0]],
    twist: [[0, 0], [.15, -.7], [.34, -.26], [.53, .17], [.74, .48], [.83, -.23], [1, 0]],
    lean: [[0, 0], [.14, .38], [.32, -.15], [.54, .17], [.74, -.19], [.84, .49], [1, 0]]
  };

  // A single equipped blade retains its own rush and contact frames.
  function drawCut(hit: number, second?: number, leap = false): Attack {
    return {
      keys: [[0, ready], [.16, draw], [hit - .17, draw], [hit - .09, raised],
        [hit, cross(1.23, -.12)], [second ?? hit + .15, open(1.1 + .14 * side, .09 * side)],
        [.79, below], [.9, side === 1 ? draw : ready], [1, ready]],
      twist: [[0, 0], [.21, .77], [hit, -.08], [hit + .15, -.64], [.81, -.47], [1, 0]],
      lean: [[0, 0], [.22, .29], [hit - .09, -.08], [hit, .37], [.74, .18], [1, 0]],
      rise: leap ? [[0, 0], [.11, 0], [.32, .46], [hit, 0], [1, 0]] : undefined
    };
  }
  return {
    chain: [alternate(false), alternate(true), scissors, airborne], sweep, drawSweep,
    draw: { katana: drawCut(.45), broad: drawCut(.55, undefined, true), odachi: drawCut(.42, .62) }
  };
}
const right = twin(-1), left = twin(1);

export function xiaMove(s: AvatarInput, secondary = false): Attack | undefined {
  const a = s.attack;
  if (s.style !== 'xia' || !a || a.orb || a.plunge || s.showWeapon) return;
  const arm = secondary ? left : right;
  const form = s.weaponForm;
  if (form === 'dual') return a.sweep ? arm.sweep : arm.chain[a.combo];
  if (form !== 'katana' && form !== 'broad' && form !== 'odachi') return;
  if (a.draw) return a.sweep ? arm.drawSweep : arm.draw[form];
  if (!a.sweep && !secondary) return cuts[form][a.combo];
}
