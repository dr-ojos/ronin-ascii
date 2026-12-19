import type { Attack, AvatarInput, Pose, Vec3, WeaponForm } from './types';
import type { ClassId } from './classes';
import { attackMove } from './combat-moves';
import { key, sweepMove as weaponSweep } from './weapon-poses';

const cache = new Map<string, Attack>();
const turn = 2 * Math.PI;

// Shared by the skinned and procedural bodies. The offhand of a two-handed
// weapon still follows its grip. Only independent blades mirror these keys.
export function sweepMove(s: AvatarInput, left = false) {
  if (!s.attack?.sweep) return;
  const style = s.style;
  // Xiákè's temporary second sword takes precedence in xiaMove.
  if (!style) return weaponSweep(s, left);
  const side = left && s.weaponForm === 'dual' ? 1 : -1;
  const id = style + s.weaponForm + side;
  let pose = cache.get(id);
  if (!pose) {
    pose = choreography(style, s.weaponForm, side);
    // Keep each school’s opening, then square the shoulders for the
    // rapier's narrow second strike. Reuse the weapon's wrist and point.
    if (s.weaponForm === 'rapier') {
      const thrust = weaponSweep(s, left)!;
      pose.keys = [...pose.keys.filter(([t]) => t < .58), ...thrust.keys.filter(([t]) => t >= .64)];
      pose.twist = [...pose.twist.filter(([t]) => t < .56), [.64,-.18], [.78,.24], [1,0]];
      pose.lean = [...(pose.lean ?? []).filter(([t]) => t < .56), [.64,.03], [.78,.39], [1,0]];
      if (pose.spin) {
        const finish = pose.spin.at(-1)![1];
        pose.spin = [...pose.spin.filter(([t]) => t < .56), [.68,finish], [1,finish]];
      }
      if (pose.rise) pose.rise = [[0,0],[.15,0],[.39,.46],[.64,0],[1,0]];
    }
    cache.set(id, pose);
  }
  return pose;
}

function choreography(style: ClassId, form: WeaponForm, side: number): Attack {
  const [{ at: hit }, echo] = attackMove(form, 'sweep', 2, style).strikes;
  const end = echo?.at ?? hit;
  const dual = form === 'dual';
  const hand = (x: number, y: number, z: number, dir: Vec3, edge: Vec3 = [0,-1,0]) =>
    key([side*x,y,z], [side*dir[0],dir[1],dir[2]], [side*edge[0],edge[1],edge[2]]);
  const ready = hand(.25,1.05,.27,[.35,.15,.94]);
  const chamber = hand(.31,.89,.09,[.42,-.21,-.88]);
  const high = hand(dual ? .32 : .1,1.77,.14,[.24,.81,-.57],[0,-.3,-1]);
  const low = hand(.33,.86,.29,[.91,-.28,.28]);
  const wide = (h: number, tilt: number) =>
    hand(dual ? .54 : .34,h,dual ? .18 : .32,[.92,tilt,.36],[.3,0,-1]);
  const through = hand(dual ? .16 : .03,1.21,.59,[.06,0,1],[1,-.26,0]);
  const cross = hand(dual ? .12 : -.17,1.17+side*.075,.49-side*.06,[-.76,-.08,.65],[-.55,-.32,-.84]);
  function path(load: Pose, strike: Pose, release: Pose, second: Pose): Attack['keys'] {
    const keys: Attack['keys'] = [[0,ready],[hit-.16,load],[hit,strike]];
    if (echo) keys.push([end,second]);
    keys.push([end+.14,release],[1,ready]);
    return keys;
  }
  switch (style) {
    case 'ronin': // Short draw across the belt. Stop the blade past the opposite hip.
      return {
        keys: path(chamber, through, cross, wide(1.29,.13)),
        twist: [[0,0],[hit-.1,-.82],[hit,.08],[hit+.1,.81],[end+.2,.61],[1,0]],
        lean: [[0,0],[hit-.09,.38],[hit,.25],[end+.12,.04],[1,0]]
      };
    case 'igris': // Load the greatsword overhead, break the ground, pull free.
      return {
        keys: path(high,hand(dual ? .24 : .08,.88,.56,[.14,-.46,.88]),low,through),
        twist: [[0,0],[hit-.16,-.44],[hit,.29],[end+.11,.38],[1,0]],
        lean: [[0,0],[hit-.14,-.24],[hit,.52],[end+.1,.47],[1,0]]
      };
    case 'lumen':
      return {
        keys: path(low,wide(1.27+side*.21,side*.36),high,wide(1.34-side*.26,-side*.46)),
        spin: [[0,0],[.14,.39],[hit,-1.45],[.78,-turn],[1,-turn]],
        rise: [[0,0],[.14,0],[.48,.73],[.82,0],[1,0]],
        twist: [[0,0],[.18,.61],[.48,-.33],[.76,-.57],[1,0]],
        lean: [[0,0],[.17,.3],[.48,-.17],[.79,.33],[1,0]]
      };
    case 'jinwoo':
      return {
        keys: path(cross,wide(1.01,-.19),chamber,hand(.17,1.5,.39,[-.49,.67,.63])),
        twist: [[0,0],[.16,.74],[hit,-.49],[hit+.09,-.81],[end+.17,.22],[1,0]],
        lean: [[0,0],[.16,.31],[hit,.48],[end+.14,.14],[1,0]]
      };
    case 'sohei':
      return {
        keys: path(wide(1.44,.27),echo ? through : low,low,
          hand(.19,.87,.52,[.08,-.78,.62],[0,-.6,-.8])),
        twist: [[0,0],[.17,-.61],[hit,.38],[end+.08,.12],[1,0]],
        lean: [[0,0],[.21,-.1],[hit,.13],[end+.05,.4],[1,0]]
      };
    case 'hwarang':
      return {
        keys: path(low,wide(1.44,.51),high,cross),
        twist: [[0,0],[.18,-.58],[hit,.32],[end+.13,.57],[1,0]],
        spin: [[0,0],[.18,-.46],[.44,2.75],[.76,turn],[1,turn]],
        lean: [[0,0],[.21,.34],[hit,-.21],[.78,.06],[1,0]]
      };
    case 'xia':
      return {
        keys: path(high,through,wide(1.29,.27),cross),
        twist: [[0,0],[.21,-.73],[hit,.21],[end+.13,.63],[1,0]],
        spin: [[0,0],[.17,0],[hit,4.6],[.74,turn],[1,turn]],
        lean: [[0,0],[.25,.26],[hit,.08],[1,0]]
      };
  }
}
