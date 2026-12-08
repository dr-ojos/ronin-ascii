// Retargets Quaternius "Universal Animation Library" clips (CC0, Unreal-style bone names) onto the
// Mixamo rig of the samurai. Each source bone's world-space rotation away from its T-pose is applied
// to the matching Mixamo bone away from its own T-pose (bind pose), so differences in bone axes and
// proportions between the two skeletons drop out. Hips translation is scaled by leg length.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Quaternius / Unreal name -> Mixamo name (without the `mixamorig` prefix); fingers are left to the grip */
const BONES: Record<string, string> = {
  pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', Head: 'Head',
  clavicle_l: 'LeftShoulder', upperarm_l: 'LeftArm', lowerarm_l: 'LeftForeArm', hand_l: 'LeftHand',
  clavicle_r: 'RightShoulder', upperarm_r: 'RightArm', lowerarm_r: 'RightForeArm', hand_r: 'RightHand',
  thigh_l: 'LeftUpLeg', calf_l: 'LeftLeg', foot_l: 'LeftFoot', ball_l: 'LeftToeBase',
  thigh_r: 'RightUpLeg', calf_r: 'RightLeg', foot_r: 'RightFoot', ball_r: 'RightToeBase'
};
const REFERENCE = 'A_TPose';
const FPS = 30;

const sources = new Map<string, Promise<THREE.Group & { animations: THREE.AnimationClip[] } | null>>();
function loadSource(url: string) {
  let pending = sources.get(url);
  if (!pending) {
    pending = new GLTFLoader().loadAsync(url).then(g => Object.assign(g.scene, { animations: g.animations }), error => {
      console.warn('No se pudieron cargar las animaciones', url, error);
      return null;
    });
    sources.set(url, pending);
  }
  return pending;
}

const depth = (o: THREE.Object3D) => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };

/**
 * Bakes the named clips of `url` onto a Mixamo skeleton.
 * @param model the object whose space the character stands in (the loaded glTF scene)
 * @param bones Mixamo bones by short name (`Hips`, `LeftArm`, ...)
 * @param skeleton the skinned skeleton, used for its bind (T) pose
 */
export async function retargetClips(url: string, names: readonly string[], model: THREE.Object3D,
  bones: Record<string, THREE.Object3D>, skeleton: THREE.Skeleton) {
  const source = await loadSource(url);
  if (!source) return {};
  const reference = source.animations.find(a => a.name === REFERENCE);
  if (!reference) return {};

  const pairs = Object.entries(BONES)
    .map(([from, to]) => ({ src: source.getObjectByName(from), dst: bones[to] }))
    .filter((p): p is { src: THREE.Object3D; dst: THREE.Object3D } => !!p.src && !!p.dst)
    .sort((a, b) => depth(a.dst) - depth(b.dst));
  const hips = pairs.find(p => p.dst === bones.Hips);
  if (!hips) return {};

  // keep the live pose: the mixer owns these bones every frame
  const saved = skeleton.bones.map(b => [b.position.clone(), b.quaternion.clone()] as const);
  const srcMixer = new THREE.AnimationMixer(source);
  const q = new THREE.Quaternion(), modelInv = new THREE.Quaternion(), v = new THREE.Vector3();

  // T-pose references: source from its reference clip, target from the bind pose
  srcMixer.clipAction(reference).play();
  srcMixer.setTime(0);
  source.updateMatrixWorld(true);
  const srcRef = pairs.map(p => p.src.getWorldQuaternion(new THREE.Quaternion()).invert());
  const srcHip = hips.src.getWorldPosition(new THREE.Vector3());
  const srcToe = source.getObjectByName('ball_l')?.getWorldPosition(new THREE.Vector3());
  const srcFoot = source.getObjectByName('foot_l')?.getWorldPosition(new THREE.Vector3());
  srcMixer.stopAllAction();

  skeleton.pose();
  model.updateMatrixWorld(true);
  model.getWorldQuaternion(modelInv).invert();
  const dstRef = pairs.map(p => modelInv.clone().multiply(p.dst.getWorldQuaternion(new THREE.Quaternion())));
  const dstHip = model.worldToLocal(hips.dst.getWorldPosition(new THREE.Vector3()));
  const dstToe = bones.LeftToe_End ? model.worldToLocal(bones.LeftToe_End.getWorldPosition(new THREE.Vector3())) : null;
  const dstFoot = model.worldToLocal(bones.LeftFoot.getWorldPosition(new THREE.Vector3()));
  // the two characters may face opposite ways in their own spaces
  const srcFacing = srcToe && srcFoot ? Math.sign(srcToe.z - srcFoot.z) || 1 : 1;
  const dstFacing = dstToe ? Math.sign(dstToe.z - dstFoot.z) || 1 : 1;
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), srcFacing === dstFacing ? 0 : Math.PI);
  const turnInv = turn.clone().invert();
  const scale = srcHip.y > 1e-4 ? dstHip.y / srcHip.y : 1;

  const clips: Record<string, THREE.AnimationClip> = {};
  for (const name of names) {
    const clip = source.animations.find(a => a.name === name);
    if (!clip) continue;
    srcMixer.stopAllAction();
    srcMixer.clipAction(clip).play();
    const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
    const times = new Float32Array(frames);
    const rotations = pairs.map(() => new Float32Array(frames * 4));
    const hipPositions = new Float32Array(frames * 3);
    for (let f = 0; f < frames; f++) {
      const t = Math.min(clip.duration, f / FPS);
      times[f] = t;
      srcMixer.setTime(t);
      source.updateMatrixWorld(true);
      skeleton.pose();
      model.updateMatrixWorld(true);
      for (const [i, { src, dst }] of pairs.entries()) {
        // rotation away from the T-pose, in the source's space, turned into the model's space
        src.getWorldQuaternion(q).multiply(srcRef[i]);
        q.premultiply(turn).multiply(turnInv);
        q.multiply(dstRef[i]);                                  // the target's world rotation (model space)
        const parent = modelInv.clone().multiply(dst.parent!.getWorldQuaternion(new THREE.Quaternion()));
        dst.quaternion.copy(parent.invert().multiply(q));
        dst.updateMatrixWorld(true);
        dst.quaternion.toArray(rotations[i], f * 4);
      }
      // hips: the source's travel from its T-pose, scaled to the target's legs
      hips.src.getWorldPosition(v).sub(srcHip).applyQuaternion(turn).multiplyScalar(scale).add(dstHip);
      hips.dst.parent!.worldToLocal(model.localToWorld(v));
      v.toArray(hipPositions, f * 3);
    }
    const tracks: THREE.KeyframeTrack[] = pairs.map(({ dst }, i) =>
      new THREE.QuaternionKeyframeTrack(`${dst.name}.quaternion`, times, rotations[i]));
    tracks.push(new THREE.VectorKeyframeTrack(`${hips.dst.name}.position`, times, hipPositions));
    clips[name] = new THREE.AnimationClip(name, clip.duration, tracks);
  }
  srcMixer.stopAllAction();
  skeleton.bones.forEach((b, i) => { b.position.copy(saved[i][0]); b.quaternion.copy(saved[i][1]); });
  model.updateMatrixWorld(true);
  return clips;
}
