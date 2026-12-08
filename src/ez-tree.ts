// Tree skeletons grown with the branching algorithm of EZ-Tree (https://github.com/dgreenheck/ez-tree,
// MIT License, Copyright (c) 2024 Daniel Greenheck). Only the growth step is ported: no textures,
// no meshes. nature.ts dresses the skeleton in its own bark tubes and canopy sprays, so the trees go
// through the same ASCII material classes and wind as the hand-made species.
import * as THREE from 'three';

type Levels = Record<number, number>;
export interface EzOptions {
  seed: number;
  type: 'deciduous' | 'evergreen';
  branch: {
    levels: number;
    angle: Levels; children: Levels; gnarliness: Levels; length: Levels; radius: Levels;
    sections: Levels; segments: Levels; start: Levels; taper: Levels; twist: Levels;
    force: { direction: { x: number; y: number; z: number }; strength: number };
  };
  leaves: { angle: number; count: number; start: number; size: number; sizeVariance: number };
}
export interface EzSection { origin: THREE.Vector3; orientation: THREE.Euler; radius: number }
export interface EzBranch { level: number; segments: number; sections: EzSection[] }
/** a leaf: where it grows, which way it points, how big it is */
export interface EzLeaf { origin: THREE.Vector3; dir: THREE.Vector3; size: number }
export interface EzSkeleton { branches: EzBranch[]; leaves: EzLeaf[]; height: number }

/** EZ-Tree's own random source, so a seed always grows the same tree */
export class EzRng {
  private w: number; private z: number;
  constructor(seed: number) { this.w = (123456789 + seed) & 0xffffffff; this.z = (987654321 - seed) & 0xffffffff; }
  random(max = 1, min = 0) {
    this.z = (36969 * (this.z & 65535) + (this.z >> 16)) & 0xffffffff;
    this.w = (18000 * (this.w & 65535) + (this.w >> 16)) & 0xffffffff;
    const r = (((this.z << 16) + (this.w & 65535)) >>> 0) / 4294967296;
    return (max - min) * r + min;
  }
}

const TAU = Math.PI * 2;
interface Pending { origin: THREE.Vector3; orientation: THREE.Euler; length: number; radius: number; level: number; sectionCount: number; segmentCount: number }
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export function growSkeleton(o: EzOptions): EzSkeleton {
  const rng = new EzRng(o.seed), b = o.branch;
  const branches: EzBranch[] = [], leaves: EzLeaf[] = [];
  const queue: Pending[] = [{ origin: new THREE.Vector3(), orientation: new THREE.Euler(), length: b.length[0], radius: b.radius[0], level: 0, sectionCount: b.sections[0], segmentCount: b.segments[0] }];
  const qForce = new THREE.Quaternion().setFromUnitVectors(Y, new THREE.Vector3(b.force.direction.x, b.force.direction.y, b.force.direction.z).normalize());

  // the point at t (0..1) along a branch: origin, orientation and radius between its two nearest sections
  const along = (sections: EzSection[], t: number) => {
    const i = Math.floor(t * (sections.length - 1));
    const a = sections[i], c = i === sections.length - 1 ? a : sections[i + 1];
    const alpha = (t - i / (sections.length - 1)) / (1 / (sections.length - 1));
    const qa = new THREE.Quaternion().setFromEuler(a.orientation), qb = new THREE.Quaternion().setFromEuler(c.orientation);
    return {
      origin: new THREE.Vector3().lerpVectors(a.origin, c.origin, alpha),
      orientation: new THREE.Euler().setFromQuaternion(qb.slerp(qa, alpha)),
      radius: (1 - alpha) * a.radius + alpha * c.radius
    };
  };
  const turn = (parent: THREE.Euler, tilt: number, radial: number) => new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromEuler(parent).multiply(new THREE.Quaternion().setFromAxisAngle(Y, radial).multiply(new THREE.Quaternion().setFromAxisAngle(X, tilt))));
  const leaf = (origin: THREE.Vector3, orientation: THREE.Euler) => {
    const size = o.leaves.size * (1 + rng.random(o.leaves.sizeVariance, -o.leaves.sizeVariance));
    leaves.push({ origin: origin.clone(), dir: Y.clone().applyEuler(orientation), size });
  };

  while (queue.length) {
    const br = queue.shift()!;
    const orientation = br.orientation.clone(), origin = br.origin.clone();
    const sectionLength = br.length / br.sectionCount;
    const sections: EzSection[] = [];
    for (let i = 0; i <= br.sectionCount; i++) {
      let radius = br.radius;
      if (i === br.sectionCount && br.level === b.levels) radius = 0.001;
      else if (o.type === 'deciduous') radius *= 1 - b.taper[br.level] * (i / br.sectionCount);
      else radius *= 1 - i / br.sectionCount;
      sections.push({ origin: origin.clone(), orientation: orientation.clone(), radius });
      origin.add(new THREE.Vector3(0, sectionLength, 0).applyEuler(orientation));
      // the thinner the branch, the more it wanders
      const g = Math.max(1, 1 / Math.sqrt(Math.max(radius, 1e-4))) * b.gnarliness[br.level];
      orientation.x += rng.random(g, -g);
      orientation.z += rng.random(g, -g);
      const q = new THREE.Quaternion().setFromEuler(orientation);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, b.twist[br.level]));
      q.rotateTowards(qForce, b.force.strength / Math.max(radius, 1e-4));
      orientation.setFromQuaternion(q);
    }
    branches.push({ level: br.level, segments: br.segmentCount, sections });

    // deciduous trees keep growing out of the tip of every branch
    if (o.type === 'deciduous') {
      const last = sections[sections.length - 1];
      if (br.level < b.levels) queue.push({ origin: last.origin, orientation: last.orientation, length: b.length[br.level + 1], radius: last.radius, level: br.level + 1, sectionCount: br.sectionCount, segmentCount: br.segmentCount });
      else leaf(last.origin, last.orientation);
    }
    if (br.level === b.levels) {
      const off = rng.random();
      for (let i = 0; i < o.leaves.count; i++) {
        const p = along(sections, rng.random(1, o.leaves.start));
        leaf(p.origin, turn(p.orientation, THREE.MathUtils.degToRad(o.leaves.angle), TAU * (off + i / o.leaves.count)));
      }
    } else {
      const level = br.level + 1, n = b.children[br.level], off = rng.random();
      for (let i = 0; i < n; i++) {
        const t = rng.random(1, b.start[level]), p = along(sections, t);
        queue.push({
          origin: p.origin, orientation: turn(p.orientation, THREE.MathUtils.degToRad(b.angle[level]), TAU * (off + i / n)),
          length: b.length[level] * (o.type === 'evergreen' ? 1 - t : 1), radius: b.radius[level] * p.radius,
          level, sectionCount: b.sections[level], segmentCount: b.segments[level]
        });
      }
    }
  }
  let height = 0;
  for (const br of branches) for (const s of br.sections) height = Math.max(height, s.origin.y);
  for (const l of leaves) height = Math.max(height, l.origin.y);
  return { branches, leaves, height };
}

// ------------------------------------------------------------ presets tuned for the ronin's Japan
const lv = (...v: number[]): Levels => Object.fromEntries(v.map((x, i) => [i, x]));

/** yamazakura: a short trunk that splits low into wide, slightly drooping limbs (from EZ-Tree's oak) */
export function sakuraOptions(seed: number): EzOptions {
  return {
    seed, type: 'deciduous',
    branch: {
      levels: 3,
      angle: lv(0, 62, 42, 30), children: lv(5, 3, 3), gnarliness: lv(0.04, 0.12, 0.16, 0.09),
      length: lv(11, 18, 10, 5), radius: lv(1.4, 0.72, 0.62, 0.8),
      sections: lv(6, 6, 4, 2), segments: lv(8, 6, 4, 3), start: lv(0, 0.5, 0.3, 0.2),
      taper: lv(0.6, 0.55, 0.65, 0.75), twist: lv(0.1, 0.3, 0, 0),
      force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.01 }
    },
    leaves: { angle: 42, count: 5, start: 0.45, size: 2.5, sizeVariance: 0.5 }
  };
}
/** sugi / hinoki: a tall straight spire, drooping limbs all the way up (from EZ-Tree's pine) */
export function cedarOptions(seed: number): EzOptions {
  return {
    seed, type: 'evergreen',
    branch: {
      levels: 1,
      angle: lv(0, 105), children: lv(58), gnarliness: lv(0.03, 0.08), length: lv(50, 15), radius: lv(1.1, 0.36),
      sections: lv(12, 6), segments: lv(8, 4), start: lv(0, 0.18), taper: lv(0.7, 0.7), twist: lv(0, 0),
      force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.004 }
    },
    leaves: { angle: 39, count: 15, start: 0.1, size: 2, sizeVariance: 0.2 }
  };
}
