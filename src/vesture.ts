// Shaped neck guards for the four travelling outfits, in the rig's neck frame.
// The fan is widest across the shoulder blades and scoops below the chin.
import * as T from 'three';
import { heraldry, palette, type House } from './heraldry';
import { burnish } from './jin-engraving';
import { weather } from './weathering';
import { brocade } from './warrior-materials';
import type { Armor } from './armor';

type Traveller = Exclude<House, 'igris' | 'lumen'>;
const tau = 2 * Math.PI;
export function gorget(house: Traveller, span: number, silk?: T.Texture) {
  const g = new T.Group();
  const rigid = house === 'ronin' || house === 'hwarang';
  const monk = house === 'sohei';
  const textile = new T.MeshStandardMaterial({
    map: silk ?? heraldry(house, 'mantle'),
    normalMap: brocade,
    roughness: 0.88,
    normalScale: new T.Vector2(0.67, 0.67),
    side: T.DoubleSide,
  });
  textile.userData.illustrated = true;
  if (silk) textile.color.setHex(0xe0e8f4);
  else textile.color.setScalar(1.58);
  const plate = new T.MeshStandardMaterial({
    map: heraldry(house, 'scale'),
    side: T.DoubleSide,
  });
  plate.bumpMap = plate.map;
  plate.bumpScale = 1.25;
  burnish(plate);
  const edging = new T.MeshStandardMaterial({ color: house === 'xia' ? 0xa7b5b7 : 0xb18b53 });
  burnish(edging);
  const n = 64;
  function layer(inner: number, outer: number, drop: number, offset: number, m: T.Material) {
    const geo = new T.PlaneGeometry(1, 1, n, 10);
    const p = geo.attributes.position,
      uv = geo.attributes.uv;
    const hem: T.Vector3[] = [];
    for (let j = 0; j <= 10; j++)
      for (let i = 0; i <= n; i++) {
        const t = j / 10,
          a = (i / n - 0.5) * tau,
          x = Math.sin(a),
          z = Math.cos(a);
        const centre = Math.pow(Math.abs(z), 6);
        const scallop = rigid ? 0.013 * Math.cos(8 * a) : 0.009 * Math.cos(a * 5 + 0.4);
        const pleat = rigid ? 0.003 * Math.cos(a * 12) : 0.008 * Math.sin(6 * a + t * 9);
        const fold = 0.008 * Math.sin(t * 11 + 3 * x);
        const rx = inner + (outer - inner) * t;
        const rz = inner + 0.022 + ((silk ? .131 : .193) - inner) * Math.sin(t * 1.58)
          - (silk ? .016 * (1 - t) : 0);
        const h =
          offset -
          drop * t +
          0.023 * x * x * Math.sin(t * Math.PI) -
          centre * t * 0.018 +
          scallop * t +
          fold -
          (monk ? 0.036 : 0.014) * x * t -
          (silk ? .058 * Math.pow(Math.max(0,z), 5) * t : 0);
        const index = j * (n + 1) + i;
        p.setXYZ(index, x * (rx + pleat), h, z * (rz + pleat) + 0.012);
        uv.setXY(index, (i / n) * (silk ? 1 : m === plate ? 5 : 2), 1 - t);
        if (j === 10 && i < n) hem.push(new T.Vector3().fromBufferAttribute(p, index));
      }
    geo.computeVertexNormals();
    g.add(new T.Mesh(geo, m));
    g.add(
      new T.Mesh(
        new T.TubeGeometry(new T.CatmullRomCurve3(hem, true), n, rigid ? 0.0038 : 0.0024, 5, true),
        edging,
      ),
    );
  }
  if (silk) {
    layer(.048, span * .74, .06, .029, textile);
    return g;
  }
  layer(0.061, span * 1.36, 0.163, 0.054, rigid ? plate : textile);
  layer(0.061, span * (monk ? 1.29 : 1.23), 0.117, 0.065, textile);
  // Pin the gathered folds with a sun wheel, plum flower, jade bi, or iron rosette.
  const pin = new T.Group();
  pin.position.set(monk ? 0.112 : house === 'xia' ? -0.1 : 0, -0.065, monk || house === 'xia' ? 0.21 : 0.234);
  pin.rotation.y = pin.position.x * 2;
  const count = monk ? 8 : house === 'hwarang' ? 5 : house === 'xia' ? 4 : 6;
  const r = monk ? 0.042 : 0.032;
  const setting = new T.Mesh(new T.CylinderGeometry(r, r * 1.14, 0.013, count * 2), edging);
  setting.rotation.x = Math.PI / 2;
  pin.add(setting);
  const inset = new T.Mesh(new T.TorusGeometry(r * 0.76, 0.004, 5, 24), plate);
  inset.position.z = 0.008;
  pin.add(inset);
  const jewel = new T.Mesh(
    new T.OctahedronGeometry(r * 0.57),
    new T.MeshStandardMaterial({
      color: { ronin: 0x9b2220, sohei: 0xff9933, xia: 0x4eb899, hwarang: 0xcf3556 }[house],
      metalness: 0.43,
      roughness: 0.21,
    }),
  );
  jewel.position.z = 0.012;
  jewel.scale.z = 0.55;
  pin.add(jewel);
  g.add(pin);
  return g;
}

export function textile(mat: T.MeshStandardMaterial, house: House, stole = false) {
  mat.map = heraldry(house, stole ? 'stole' : 'damask');
  mat.normalMap = brocade;
  mat.normalScale.setScalar(0.55);
  mat.roughness = 0.84;
  mat.metalness = 0;
  mat.userData.illustrated = true;
  mat.emissiveIntensity = 0.025;
}

// On lathed torsos the UV seam runs through the sternum. Offset by half
// a repeat so the arms meet the edges of the design on both sides.
export function cuirass(house: Traveller, a?: Armor) {
  const l = a?.look;
  const colors = l ? palette(l.lame, l.lace, l.metal, l.neon ?? l.lace) : undefined;
  const map = heraldry(house, 'chest', colors);
  map.repeat.set(2, 1);
  map.offset.x = 0.5;
  const m = new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.3, side: T.DoubleSide });
  m.userData.titanSurface = true;
  burnish(m, true);
  return m;
}

export function agedTrim(m: T.MeshStandardMaterial, kind: 'wood' | 'cloth' | 'leather') {
  if (m.userData.noGlyphs) return;
  m.userData.titanSurface = true;
  m.emissiveIntensity *= 0.48;
  m.metalness = 0;
  m.roughness = kind === 'cloth' ? 0.87 : 0.69;
  weather(m, kind, { grime: 0.26, mottle: 0.33 });
}

export function antique(...mats: T.MeshStandardMaterial[]) {
  for (const m of mats) {
    if (m.userData.noGlyphs) continue;
    m.userData.titanSurface = true;
    m.emissiveIntensity *= 0.48;
    const lacquer = m as T.MeshPhysicalMaterial;
    if (lacquer.isMeshPhysicalMaterial) {
      lacquer.clearcoat *= 0.46;
      lacquer.clearcoatRoughness = 0.37;
    }
    burnish(m, m.userData.role === 'lacquer' || (lacquer.isMeshPhysicalMaterial && lacquer.clearcoat > 0.28));
  }
}

// One curved, ridged spaulder per upper arm. It turns with the elbow, even
// while the other arm is crossed in front of the chest during a parry.
export function spaulder(house: Traveller, arm: T.Vector3, elbow: T.Vector3, plated: boolean) {
  const guard = new T.Group();
  const y = elbow.clone().sub(arm).normalize();
  const z = new T.Vector3(0, 1, 0).addScaledVector(y, -y.y).normalize();
  const x = new T.Vector3().crossVectors(y, z);
  guard.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  guard.position.copy(arm);
  const mat = new T.MeshStandardMaterial({ map: heraldry(house, 'scale'), side: T.DoubleSide });
  burnish(mat);
  const rim = new T.MeshStandardMaterial({ color: house === 'xia' ? 0xaebdc2 : 0xbc9157 });
  burnish(rim);
  const count = plated ? 1 : 2;
  for (let k = 0; k < count; k++) {
    const geo = new T.PlaneGeometry(1, 1, 24, 8);
    const p = geo.attributes.position,
      uv = geo.attributes.uv;
    const edge: T.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        t = 1 - uv.getY(i),
        a = (u - 0.5) * 3.82;
      const flute = Math.cos(a * (house === 'hwarang' ? 7 : 5));
      const r =
        (plated ? 0.121 : 0.114) -
        k * 0.006 +
        0.006 * flute * Math.sin(t * Math.PI) -
        (k === 0 ? 0.053 * Math.pow(1 - t, 4) : 0);
      const length = house === 'ronin' ? 0.145 : house === 'sohei' ? 0.13 : 0.116;
      const tip = house === 'xia' ? 0.062 * Math.pow(Math.sin(Math.PI * u), 4) : 0.009 * flute;
      const h = -0.065 + k * 0.099 + t * (length + tip);
      p.setXYZ(i, Math.sin(a) * r, h, Math.cos(a) * r);
      uv.setXY(i, u * 1.5, 1 - t * 0.8);
      if (t === 1) edge.push(new T.Vector3().fromBufferAttribute(p, i));
    }
    geo.computeVertexNormals();
    guard.add(new T.Mesh(geo, mat));
    guard.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(edge), 24, 0.004, 5), rim));
  }
  return guard;
}

export function wristGuard(house: Traveller, elbow: T.Vector3, hand: T.Vector3) {
  const length = elbow.distanceTo(hand) * 0.68;
  const guard = new T.Group();
  guard.position.copy(elbow).lerp(hand, 0.58);
  guard.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), elbow.clone().sub(hand).normalize());
  const metal = new T.MeshStandardMaterial({ color: house === 'xia' ? 0xb7ced1 : 0xb38350 });
  const lining = new T.MeshStandardMaterial({ map: heraldry(house, 'mantle'), side: T.DoubleSide });
  antique(metal);
  agedTrim(lining, 'leather');
  guard.add(new T.Mesh(new T.CylinderGeometry(0.078, 0.057, length, 20, 1, true), lining));
  for (const side of [-1, 1]) {
    const band = new T.Mesh(new T.TorusGeometry(side < 0 ? 0.057 : 0.078, 0.004, 5, 24), metal);
    band.position.y = length * 0.49 * side;
    band.rotation.x = Math.PI / 2;
    guard.add(band);
  }
  return guard;
}

// A closed skirt can settle between the legs after a large step or a change of
// pose. Keep each row wrapped around both limbs while retaining the simulated
// motion at the hem. Work in the moving belt frame, with no per-frame meshes.
export function skirtFit(cols: number, rows: number, length: number) {
  const inv = new T.Matrix4(),
    left = new T.Vector3(),
    right = new T.Vector3();
  const axes = Array.from({ length: cols + 1 }, (_, i) => {
    const a = (i * tau) / cols;
    return { x: Math.sin(a), z: Math.cos(a), fold: Math.cos(a * 12) + 0.32 * Math.cos(a * 7), pleat: -Math.cos(a * 10) };
  });
  const legs = Array.from({ length: 6 }, () => new T.Vector3());
  function section(out: T.Vector3, i: number, height: number) {
    const a = legs[i],
      knee = legs[i + 1],
      foot = legs[i + 2];
    const start = height > knee.y ? a : knee,
      end = height > knee.y ? knee : foot;
    return out.lerpVectors(
      start,
      end,
      T.MathUtils.clamp((start.y - height) / Math.max(0.04, start.y - end.y), 0, 1),
    );
  }
  return (mesh: T.Mesh, joints: T.Vector3[]) => {
    const p = mesh.geometry.attributes.position;
    const hakama = mesh.userData.hakama;
    inv.copy(mesh.parent!.matrixWorld).invert();
    for (let i = 0; i < legs.length; i++) legs[i].copy(joints[i]).applyMatrix4(inv);
    for (let j = 1; j <= rows; j++) {
      const t = j / rows,
        blend = T.MathUtils.smoothstep(t, 0, 0.28);
      const height = -t * length * 0.94;
      section(left, 0, height);
      section(right, 3, height);
      const spread = (left.x - right.x) * 0.5,
        stride = (left.z - right.z) * 0.5;
      const midX = (left.x + right.x) * 0.5;
      const midZ = (left.z + right.z) * 0.5;
      for (let i = 0; i <= cols; i++) {
        const { x, z, pleat } = axes[i],
          fold = hakama ? pleat : axes[i].fold,
          k = j * (cols + 1) + i;
        const radius = hakama
          ? .15 + .048 * t + (.018 + .028 * t) * fold
          : 0.143 + 0.042 * t + (0.009 + 0.016 * t) * fold;
        const side = Math.tanh((x * spread + z * stride) * 10);
        const px = midX + spread * side + radius * x;
        const pz = midZ + stride * side + radius * z;
        const flutter = hakama ? .21 + .32 * t * t : 0.08 + 0.27 * t * t;
        const mix = blend * (1 - flutter);
        const vx = T.MathUtils.lerp(p.getX(k), px, mix);
        const vy = T.MathUtils.lerp(p.getY(k), height - 0.008 * fold * t, (hakama ? .76 : .5) * blend);
        const vz = T.MathUtils.lerp(p.getZ(k), pz, mix);
        // The simulation can pull a fold behind a bent knee. Keep the ring
        // outside both greaves at the actual height of this vertex.
        section(left, 0, vy);
        section(right, 3, vy);
        const support = Math.max(left.x * x + left.z * z, right.x * x + right.z * z);
        const push = blend * Math.max(0, support + 0.129 + 0.008 * fold - vx * x - vz * z);
        p.setXYZ(k, vx + x * push, vy, vz + z * push);
      }
    }
    // Smooth along each pleat, never across it. The cloth bridges the knee
    // without a hard hinge while the simulated bottom row stays free.
    if (hakama) {
      const width = cols + 1;
      for (let i=0; i<=cols; i++) {
        let prevX=p.getX(i), prevZ=p.getZ(i);
        for (let j=1; j<rows; j++) {
          const k=j*width+i, x=p.getX(k), z=p.getZ(k);
          const tx=T.MathUtils.lerp(p.getX(i),p.getX(rows*width+i),j/rows);
          const tz=T.MathUtils.lerp(p.getZ(i),p.getZ(rows*width+i),j/rows);
          const sx=.38*x+.18*(prevX+p.getX(k+width))+.26*tx;
          const sz=.38*z+.18*(prevZ+p.getZ(k+width))+.26*tz;
          const dir=axes[i], y=p.getY(k);
          section(left,0,y); section(right,3,y);
          const range=Math.max((left.x-sx)*dir.x+(left.z-sz)*dir.z,
            (right.x-sx)*dir.x+(right.z-sz)*dir.z);
          const clearance=Math.max(0,range+.133+.009*dir.pleat)*T.MathUtils.smoothstep(j,0,3);
          p.setX(k,sx+clearance*dir.x);
          p.setZ(k,sz+clearance*dir.z);
          prevX=x; prevZ=z;
        }
      }
    }
  };
}
