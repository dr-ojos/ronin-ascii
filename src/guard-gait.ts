import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

// Same contact phase and stride lengths as the hero in rig.ts. Bake only the
// landmarks that fit the rigid armour, once for the entire formation.
const samples = 48;
const landmarks = ['Hips', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftArm', 'RightArm'];
export function captureGait(asset: Pick<GLTF, 'animations' | 'scene'>) {
  const model = asset.scene.clone();
  const holder = new THREE.Group();
  holder.scale.set(.95, 1.03, .95);
  holder.add(model);
  const bones = landmarks.map(name => model.getObjectByName('mixamorig' + name));
  const walk = asset.animations.find(c => c.name === 'Walk');
  const run = asset.animations.find(c => c.name === 'Run');
  if (!walk || !run || bones.some(b => !b)) return;
  holder.updateMatrixWorld(true);
  if (bones[3]!.matrixWorld.elements[14] < bones[1]!.matrixWorld.elements[14]) holder.rotation.y = Math.PI;
  const mixer = new THREE.AnimationMixer(model);
  function bake(clip: THREE.AnimationClip, offset: number) {
    const action = mixer.clipAction(clip).play();
    const frames = Array.from({ length: samples }, (_, i) => {
      mixer.setTime(((i / samples + offset) % 1) * clip.duration);
      holder.updateMatrixWorld(true);
      return bones.map(b => new THREE.Vector3().setFromMatrixPosition(b!.matrixWorld));
    });
    action.stop();
    return frames;
  }
  const slow = bake(walk, .783), fast = bake(run, .75);
  const tmp = new THREE.Vector3();
  return (phase: number, running: number, out: THREE.Vector3[]) => {
    const t = (phase % 1) * samples, i = Math.floor(t), j = (i + 1) % samples;
    for (let k = 0; k < landmarks.length; k++) {
      tmp.lerpVectors(fast[i][k], fast[j][k], t - i);
      out[k].lerpVectors(slow[i][k], slow[j][k], t - i).lerp(tmp, running);
    }
  };
}

export function guardStride(seed: number) {
  const { damp, smoothstep, clamp, lerp } = THREE.MathUtils;
  return {
    phase: seed % 1, speed: 0, turn: 0, lean: 0, bank: 0, move: 0, run: 0,
    step(dt: number, travel: number, turnRate: number) {
      const v = travel > 40 ? this.speed : travel;
      const previous = this.speed;
      this.speed = damp(previous, v, v < previous ? 18 : 14, dt);
      this.turn = damp(this.turn, clamp(turnRate, -10, 10), 10, dt);
      const pivot = smoothstep(Math.abs(this.turn), 1, 4) * (1 - smoothstep(this.speed, 0, 1.2));
      this.run = smoothstep(this.speed, 2.2, 4.4);
      this.move = lerp(.66 * pivot, 1, smoothstep(this.speed, .12, 1.02));
      const cadence = v / lerp(1.45, 2.75, this.run);
      this.phase = (this.phase + dt * Math.max(1.5 * pivot, Math.min(2.85, cadence))) % 1;
      const acc = (this.speed - previous) / Math.max(dt, .0001);
      this.lean = damp(this.lean, clamp(acc * .012, -.15, .2) + .05 * this.run, 7, dt);
      this.bank = damp(this.bank, clamp(-this.turn * this.speed * .02, -.25, .25), 8, dt);
    }
  };
}
