import type { Object3D, Vector3 } from 'three';
import type { EnemyKind } from './types';

// Bind-space dimensions. The carved visor measures .254 across and .269
// vertically, excluding the crest. Fit it to the skull and cap the width
// against the actual arm sockets, before the encounter scales the whole rig.
export function fitLordMask(mask: Object3D, pivot: Vector3, span: number, shoulders: number,
                            frame: 'hunter' | 'warrior' | 'titan') {
  const height = span * (frame === 'titan' ? .78 : frame === 'hunter' ? .80 : .83);
  const width = Math.min(shoulders * .49, height * (frame === 'hunter' ? .84 : .87));
  mask.scale.set(width / .254, height / .269, height / .274);
  mask.position.copy(pivot);
  mask.position.y += height * .45;
  mask.position.z += height * .035;
}

// Keep the muzzle long on the hounds. Jaw, eyes, fangs and the nape all
// follow the head pivot, while the shoulder mane stays anchored to the torso.
const proportions: Partial<Record<EnemyKind, [number, number, number]>> = {
  hrim: [.79, .82, .87],
  lycaon: [.79, .82, .86],
  lycaonSupremo: [.79, .82, .86],
  ulkra: [.82, .85, .89],
  grathul: [.84, .9, .9],
  gorath: [.86, .91, .92],
  ormun: [.86, .91, .92],
};

export function fitBeastHead(root: Object3D, kind: EnemyKind) {
  const fit = proportions[kind];
  if (!fit) return;
  const skull = root.getObjectByName(kind === 'lycaon' || kind === 'lycaonSupremo' ? 'wolf' : 'head');
  if (!skull) return;
  const previous = skull.scale.clone();
  skull.scale.set(previous.x * fit[0], previous.y * fit[1], previous.z * fit[2]);
  return () => skull.scale.copy(previous);
}
