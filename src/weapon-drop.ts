import * as T from 'three';
import { templeRelicModel } from './temple-relic-model';
import { bladeGeometry } from './samurai';
import { createWeaponModels } from './weapon-models';
import { weaponModelArgs, type Weapon } from './weapons';
import { shidenBlade } from './shiden-relics';
import { LANDING, weaponFall } from './weapon-fall';
import { burst } from './fx';
import { sfx } from './sfx';

// A separate pair of sockets so generating a prize never changes the equipped
// blade, the preview, its shader, or either of the player's hand poses.
function displayStand() {
  const katana = new T.Group(), offhand = new T.Group();
  const steel = new T.MeshStandardMaterial({ metalness: .7, roughness: .22, emissiveIntensity: .4 });
  katana.add(new T.Mesh(bladeGeometry(), steel));
  const select = createWeaponModels({ katana, offhand }, steel);
  return (w: Weapon) => {
    select(...weaponModelArgs(w));
    const finish = steel.clone();
    finish.color.setHex(w.steel);
    finish.emissive.setHex(w.glow);
    return (w.form === 'dual' ? [katana, offhand] : [katana]).map(hand => {
      const model = new T.Group();
      hand.updateMatrixWorld(true);
      hand.traverseVisible(o => {
        if (!(o instanceof T.Mesh) || o.userData.bladeAura) return;
        const piece = new T.Mesh(o.geometry, o.material === steel ? finish : o.material);
        o.matrixWorld.decompose(piece.position, piece.quaternion, piece.scale);
        piece.castShadow = !piece.material.transparent;
        model.add(piece);
      });
      // Local +Z is the striking end. Pivot about the actual point, even for
      // curved sabres, asymmetric cleavers and the longer spear heads.
      const cant = w.id === shidenBlade.id ? hand.getObjectByName(w.id)!.rotation.z : 0;
      model.rotation.set(Math.PI / 2, 0, Math.PI / 2 - cant, 'YXZ');
      const bounds = new T.Box3().setFromObject(model, true);
      model.position.y = -bounds.min.y - Math.min(.16, .12 * (bounds.max.y - bounds.min.y));
      return model;
    });
  };
}
let build: ReturnType<typeof displayStand> | undefined;
const prizes = new Map<string, T.Group[]>();
const ring = new T.RingGeometry(.935, 1, 48);
// Thin, tapering streaks fade towards the sky. Keep the steel itself clear.
const shafts = new T.CylinderGeometry(.012, .035, 1, 8, 10, true);
const vertices = shafts.getAttribute('position');
const colors = [];
for (let i = 0; i < vertices.count; i++) {
  const strength = (.5 - vertices.getY(i)) ** 2;
  colors.push(strength, strength, strength);
}
shafts.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
export function fallingWeapon(w: Weapon, color: number, facing: number) {
  // Keep the movable links and their own clock alive while the prize waits on the ground.
  const temple = w.temple && templeRelicModel(w.temple);
  let blades = prizes.get(w.id);
  if (temple) {
    const model = temple.model;
    model.rotation.y = -.35;
    model.position.y = -new T.Box3().setFromObject(model,true).min.y - .05;
    blades = [model];
  } else if (!blades) {
    blades = (build ??= displayStand())(w);
    prizes.set(w.id, blades);
  }
  const root = new T.Group(), pivot = new T.Group();
  root.name = 'drop-' + w.id;
  root.rotation.y = facing;
  root.add(pivot);
  for (const [i, blade] of blades.entries()) {
    const socket = new T.Group();
    const side = blades.length === 2 ? i * 2 - 1 : 0;
    socket.rotation.z = side ? -.29 * side : .13;
    socket.position.x = .135 * side;
    socket.add(temple ? blade : blade.clone());
    pivot.add(socket);
  }
  const light = new T.MeshBasicMaterial({color, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide});
  const pulse = new T.Mesh(ring, light);
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.y = .04;
  root.add(pulse);
  const rays = light.clone();
  rays.vertexColors = true;
  const gleam = new T.Group();
  for (const [x, h] of [[-.19, 1.35], [.22, 1.88], [.29, .77]]) {
    const ray = new T.Mesh(shafts, rays);
    ray.position.set(x, h / 2, -.06);
    ray.scale.y = h;
    gleam.add(ray);
  }
  root.add(gleam);
  let time = 0;
  function update(dt: number) {
    const previous = time;
    time += dt;
    temple?.update(time,0,0,0);
    const pose = weaponFall(time);
    pivot.position.y = pose.height;
    pivot.rotation.set(0, pose.twist, pose.tilt, 'YXZ');
    if (previous < LANDING && pose.landed) {
      burst(root.position.clone().add(new T.Vector3(0,.07,0)), color, 64, 4.8, .095);
      sfx.taiko(.75);
    }
    const wave = (time - LANDING) / .48;
    rays.opacity = wave < 0 ? .25 : wave < 1 ? .32 + .55 * (1 - wave) : .26 + .1 * Math.sin(time * 3);
    gleam.scale.y = wave < 0 ? 2 : wave < 1 ? 2 - wave : 1 + .15 * Math.sin(time * 3);
    pulse.scale.setScalar(wave < 0 ? .41 : wave < 1 ? .16 + wave * 1.4 : .32 + .04 * Math.sin(time * 3));
    light.opacity = wave < 0 ? .32 : wave < 1 ? .95 * (1 - wave) : .32 + .15 * Math.sin(time * 3);
    return pose.landed;
  }
  update(0);
  return { root, update, dispose() { temple?.dispose(); light.dispose(); rays.dispose(); } };
}
