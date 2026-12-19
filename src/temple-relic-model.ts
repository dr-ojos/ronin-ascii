import * as T from 'three';
import { ACTOR_LAYER } from './ascii';
import { forgeIron } from './iron-forge';
import { finishTempleMetal } from './temple-knight';
import { relicScale } from './temple-relics';
import { templeArms, type TempleElement } from './temple-trials';
import { forgeTempleWeapon } from './temple-weapons';

// Separate forge per owner. Killing the guardian or picking up the drop
// must never dispose the materials or freeze the clock of the next owner.
export function templeRelicModel(element:TempleElement) {
  const arm = templeArms[element];
  const art = forgeIron(false,arm.neon);
  finishTempleMetal(art,arm);
  const model = new T.Group();
  const chains = forgeTempleWeapon(art,model,arm.weapon);
  model.scale.setScalar(relicScale);
  const tip = model.getObjectByName('flail-tip');
  function update(time:number, weight:number, release:number, follow:number) {
    art.clock.value=time;
    art.charge.value=Math.min(1,weight*.87+follow*.22);
    chains?.(time,weight,release,follow);
  }
  update(0,0,0,0);
  return { element, model, tip, update, dispose:art.dispose };
}

const held = new WeakMap<T.Object3D, ReturnType<typeof templeRelicModel>>();
export function holdTempleRelic(hand:T.Object3D, element?:TempleElement) {
  const old=held.get(hand);
  if (old?.element===element) return;
  if (old) {
    old.model.removeFromParent();
    old.dispose();
    held.delete(hand);
  }
  if (!element) return;
  const relic=templeRelicModel(element);
  // Iron grips along +Y, the player along +Z. Keep the striking edge in the swing plane.
  relic.model.rotation.set(Math.PI/2,0,Math.PI/2,'ZXY');
  relic.model.traverse(o=>o.layers.enable(ACTOR_LAYER));
  hand.add(relic.model);
  held.set(hand,relic);
}

export function swingTempleRelic(hand:T.Object3D, time:number, weight:number, delta:number) {
  const relic=held.get(hand);
  if (!relic) return;
  relic.update(time,weight,T.MathUtils.smoothstep(delta,-.18,0),weight*T.MathUtils.smoothstep(delta,0,.14));
  return relic.tip;
}
