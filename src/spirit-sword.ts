import * as THREE from 'three';
import { CLS, tagMat } from './materials';
import { makeFresnelShellMat, makeVolumetricBeamMat } from './vfx-art';

// Shared model for Espadas Voladoras and Shiden's falling blades. The point faces +Z.
export function spiritSword(tint: THREE.ColorRepresentation) {
  const color = new THREE.Color(tint);
  const proto = new THREE.Group();
  const glow = (c: THREE.ColorRepresentation, o: number) => tagMat(new THREE.MeshBasicMaterial({
    color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), CLS.fx);
  const auraMat = makeFresnelShellMat(0xffffff, color, 0.52, 2.0);
  const trailMat = makeVolumetricBeamMat(0xffffff, color, 0.55);

  // Tapered diamond-section jian blade
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.036, 0.82, 4), glow(0xf2fff8, 1));
  blade.rotation.x = Math.PI / 2;
  blade.scale.set(1.35, 1, 0.35);
  blade.position.z = 0.3;

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.18, 4), glow(0xffffff, 1));
  tip.rotation.x = Math.PI / 2;
  tip.scale.set(1.15, 1, 0.45);
  tip.position.z = 0.78;

  // Ornate swept guard + hilt + pommel crystal
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 16, Math.PI), glow(color.clone().multiplyScalar(1.35), 1));
  guard.rotation.x = Math.PI / 2;
  guard.position.z = -0.09;
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.22, 6), glow(color, 0.95));
  hilt.rotation.x = Math.PI / 2;
  hilt.position.z = -0.22;
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), glow(0xffffff, 1));
  pommel.position.z = -0.35;

  // Soft volumetric Fresnel aura sleeve + trailing energy wake
  const aura = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.95, 5, 10), auraMat);
  aura.rotation.x = Math.PI / 2;
  aura.scale.set(1.2, 1, 0.65);
  aura.position.z = 0.26;
  const wake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.01, 1.35, 8, 1, true), trailMat);
  wake.rotation.x = Math.PI / 2;
  wake.position.z = -0.82;

  proto.add(blade, tip, guard, hilt, pommel, aura, wake);
  return proto;
}
