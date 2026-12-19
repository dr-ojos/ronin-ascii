import * as T from 'three';
import { spectralTrail } from './spectral-trail';
import { heraldry } from './heraldry';
import { brocade } from './warrior-materials';
import { kimonoSleeves, whiteWeave, xiaKasa, xiaScabbards } from './xia-art';

// Reuse the swordsman's articulated sleeves, woven hat and paired scabbards.
// Mount in the local frames of this rig, independently of the player's equipment.
export function errantGarb(root: T.Object3D, bones: Record<string, T.Object3D>) {
  const hat = xiaKasa();
  let frame!: T.Object3D, chest!: T.Object3D, head!: T.Object3D;
  root.traverse(o => {
    if (o.userData.part === 'head-default') head = o;
    if (o.userData.equipmentLayer === 'waist') frame = o;
    if (o.userData.equipmentLayer === 'chest') chest = o;
  });
  head.visible = true;
  head.parent!.add(hat);
  const piping = new T.MeshStandardMaterial({ color: 0xffffff });
  piping.userData.whiteEdge = true;
  const trim = new T.MeshStandardMaterial({ color: 0x72777d, roughness: .77 });
  const coat = new T.Group();
  coat.position.copy(chest.position);
  coat.quaternion.copy(chest.quaternion);
  coat.scale.copy(chest.scale);
  chest.parent!.add(coat);
  const silk = whiteWeave(heraldry('xia', 'damask'));
  const jacket = new T.Mesh(new T.LatheGeometry([
    [.176,-.268], [.182,-.16], [.21,-.03], [.218,.09], [.203,.168], [.146,.234], [.092,.262]
  ].map(([r,y]) => new T.Vector2(r,y)), 32), new T.MeshStandardMaterial({ map: silk, normalMap: brocade }));
  jacket.scale.z = .74;
  coat.add(jacket);
  const V = T.Vector3;
  for (const side of [-1,1]) {
    const points = [new V(side*.08,.258,.03), new V(side*.086,.195,.118), new V(side*.04,.12,.166),
      new V(-side*.069,-.03,.158), new V(-side*.13,-.1,.13)];
    if (side < 0) points.length = 3;
    const lapel = new T.CatmullRomCurve3(points);
    coat.add(new T.Mesh(new T.TubeGeometry(lapel, 26, .02, 8), trim));
    const edge = new T.CatmullRomCurve3(points.map(v => v.clone().add(new V(.011*side, -.006, .017))));
    coat.add(new T.Mesh(new T.TubeGeometry(edge, 26, .002, 6), piping));
  }
  const { waist } = xiaScabbards();
  waist.position.copy(frame.position);
  waist.quaternion.copy(frame.quaternion);
  waist.scale.copy(frame.scale);
  frame.parent!.add(waist);
  const obi = new T.Mesh(new T.CylinderGeometry(.208, .214, .12, 48), trim);
  obi.scale.z = .83;
  waist.add(obi);
  for (const side of [-1, 1]) {
    const cord = new T.Mesh(new T.TorusGeometry(.216, .003, 6, 56), piping);
    cord.rotation.x = Math.PI / 2 + side * .13;
    cord.scale.y = .84;
    waist.add(cord);
  }
  const sleeves = kimonoSleeves(silk, brocade);
  root.add(sleeves.group);
  const textures = new Set<T.Texture>();
  const geometry = new Set<T.BufferGeometry>();
  for (const part of [hat, sleeves.group, coat, waist]) part.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    geometry.add(o.geometry);
    if (o.material.map) textures.add(o.material.map);
    if (o.material.color.getHex() === 0xe5b665) o.material.userData.whiteEdge = true;
  });
  const wake = spectralTrail(0xffffff, true, new T.Color(.8, .84, .9));
  const hip = new V(), shoulder = new V();
  return {
    update(dt: number, time: number, moving: number, striking: boolean) {
      sleeves.update(bones, dt, time);
      bones.Hips.getWorldPosition(hip);
      bones.Spine2.getWorldPosition(shoulder);
      wake.update(dt, moving > .35, hip, shoulder, striking ? 1.25 : .82);
    },
    dispose() {
      wake.dispose();
      for (const texture of textures) texture.dispose();
      for (const geo of geometry) geo.dispose();
    }
  };
}

// Run after the manga shading so the cloth folds survive even in sunset light.
export function errantFinish(m: T.MeshStandardMaterial) {
  if (m.userData.whiteEdge || (m.userData.asciiSkin && m.alphaTest > 0)) {
    m.emissive.setHex(0xffffff);
    m.emissiveIntensity = 2;
    return;
  }
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|errant';
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float glint = pow(1. - clamp(abs(dot(normalize(vViewPosition), normal)), 0., 1.), 12.);
      float value = dot(outgoingLight, vec3(.2126, .7152, .0722));
      outgoingLight = vec3(.003, .004, .007) + vec3(.022, .024, .03) * min(1., value * .65)
        + vec3(glint * .54 + .42 * totalEmissiveRadiance.r);
      #include <opaque_fragment>`);
  };
}
