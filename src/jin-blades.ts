import * as THREE from 'three';
import { BLADE_PROFILE, bladeSection, grp, mesh, type BladeProfile } from './samurai';

export const JIN_BLADE_PROFILE: BladeProfile = {
  ...BLADE_PROFILE,
  curve: 0.128,
  width: 0.064,
  taper: 0.064,
  belly: 0.077,
};

function bladeGeometry() {
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const ink = new THREE.Color(0x291922),
    burgundy = new THREE.Color(0x922a32);
  const edge = new THREE.Color(0xf28a64),
    color = new THREE.Color();
  const count = 40,
    { base, length } = JIN_BLADE_PROFILE;
  // Six vertices in cross-section make the raised spine and the narrow cutting bevel on both faces.
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      { center, width } = bladeSection(JIN_BLADE_PROFILE, t);
    const thickness = Math.min(0.009, width * 0.22);
    const bevel = Math.min(0.016, width * 0.29);
    const teeth =
      0.009 * Math.max(0, 1 - Math.abs(t - 0.29) / 0.026) + 0.007 * Math.max(0, 1 - Math.abs(t - 0.43) / 0.03);
    for (const [x, y, tint, strata] of [
      [0, width / 2, ink, 0],
      [thickness, width * 0.12, ink, 0.23],
      [thickness * 0.46, -width / 2 + bevel + teeth, burgundy, 0.3],
      [0, -width / 2, edge, 0],
      [-thickness * 0.46, -width / 2 + bevel + teeth, burgundy, 0.3],
      [-thickness, width * 0.12, ink, 0.23],
    ] as const) {
      color.copy(tint).lerp(edge, strata * (0.3 + 0.7 * Math.sin(t * Math.PI)));
      colors.push(color.r, color.g, color.b);
      pos.push(x, center + y, base + length * t);
    }
    if (i === count) continue;
    for (let j = 0; j < 6; j++) {
      const a = i * 6 + j,
        b = i * 6 + ((j + 1) % 6);
      indices.push(a, a + 6, b, b, a + 6, b + 6);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function createJinBlades(right: THREE.Object3D, left: THREE.Object3D) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.36, roughness: 0.5 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xbd8c44, metalness: 0.4, roughness: 0.43 });
  const bright = new THREE.MeshStandardMaterial({ color: 0xe1ba68, metalness: 0.3, roughness: 0.49 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x28212a, roughness: 0.88 });
  const wraps = new THREE.MeshStandardMaterial({ color: 0x564046, roughness: 0.81 });
  for (const mat of [material, brass, bright, leather, wraps]) mat.userData.illustrated = true;
  const geometry = bladeGeometry();
  function build(parent: THREE.Object3D, name: string, base: number, longGrip = false) {
    const model = grp(parent);
    model.name = name;
    model.visible = false;
    const blade = mesh(geometry, material, model);
    blade.name = 'jin-blade';
    function ferrule(a: number, b: number, r0: number, r1: number, mat: THREE.Material) {
      const band = mesh(new THREE.CylinderGeometry(r1, r0, b - a, 10), mat, model, 0, 0, (a + b) / 2);
      band.rotation.x = Math.PI / 2;
      band.scale.x = 0.84;
    }
    const butt = longGrip ? -0.13 : -0.084,
      guard = base - 0.02;
    ferrule(butt, guard, 0.018, 0.017, leather);
    ferrule(butt - 0.025, butt + 0.008, 0.009, 0.024, brass);
    ferrule(butt + 0.001, butt + 0.014, 0.022, 0.02, bright);
    for (let z = butt + 0.021; z < guard - 0.01; z += 0.026) {
      mesh(new THREE.TorusGeometry(0.0178, 0.002, 5, 10), wraps, model, 0, 0, z).rotation.x = 0.46;
    }
    const fan = new THREE.Shape();
    fan.moveTo(-0.02, guard - 0.013);
    fan.quadraticCurveTo(-0.036, guard - 0.033, -0.066, guard - 0.022);
    fan.quadraticCurveTo(-0.055, guard - 0.014, -0.046, guard + 0.01);
    fan.lineTo(-0.026, base + 0.012);
    fan.lineTo(0.021, base + 0.016);
    fan.quadraticCurveTo(0.049, base + 0.014, 0.063, base + 0.038);
    fan.quadraticCurveTo(0.057, guard + 0.012, 0.038, guard - 0.005);
    fan.lineTo(0.017, guard - 0.014);
    fan.closePath();
    const guardGeo = new THREE.ExtrudeGeometry(fan, {
      depth: 0.014,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.004,
      bevelThickness: 0.003,
      curveSegments: 10,
    });
    guardGeo
      .rotateZ(-Math.PI / 2)
      .rotateY(-Math.PI / 2)
      .translate(0.007, 0, 0);
    mesh(guardGeo, brass, model);
    for (const x of [-0.011, 0.011]) {
      const inset = mesh(new THREE.OctahedronGeometry(0.015), bright, model, x, 0.004, guard + 0.01);
      inset.scale.set(0.33, 0.8, 1.2);
    }
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    return { model, blade, base };
  }
  const single = build(right, 'jin-filo', BLADE_PROFILE.base, true);
  const pair = [build(right, 'jin-daga-derecha', 0.113), build(left, 'jin-daga-izquierda', 0.113)];
  return (show: boolean, dual: boolean, length: number, width: number) => {
    for (const item of [single, ...pair]) {
      item.model.visible = show && (dual ? item !== single : item === single);
      if (item.model.visible) {
        item.blade.scale.set(1, width, length);
        item.blade.position.z = item.base - JIN_BLADE_PROFILE.base * length;
      }
    }
  };
}
