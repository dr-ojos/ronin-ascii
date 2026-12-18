// Companion bodies retain the relief of their fur, stone and bone under their elemental aura.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shadowShells, addShadowShells } from './shadow-fire';
import { glyphShader } from './surface-glyphs';
import { aura, elementalStreams } from './companion-aura';
import { selectedElement } from './melee-elements';
import { CLS, tagMat } from './materials';
import { spray } from './particles';
import { softGlowTex } from './vfx-art';
import { quality } from './quality';
import { fineAura, type AuraPalette } from './fine-aura';
import { state } from './state';
import type { CompanionAnimInput } from './companion-models';

// Batch rigid pieces in joint space. Never bake animated joints or mutate shared source geometry.
export function batchSculpt(root: THREE.Group) {
  const merged: THREE.BufferGeometry[] = [];
  root.traverse((joint) => {
    if (!(joint instanceof THREE.Group)) return;
    const parts = new Map<THREE.Material, THREE.Mesh[]>();
    for (const p of joint.children) {
      if (!(p instanceof THREE.Mesh) || p.children.length || p.userData.mobile) continue;
      if (!parts.has(p.material)) parts.set(p.material, []);
      parts.get(p.material)!.push(p);
    }
    for (const [mat, meshes] of parts) {
      if (meshes.length < 2) continue;
      const pieces = meshes.map((m) => {
        m.updateMatrix();
        const g = m.geometry.clone().applyMatrix4(m.matrix);
        if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
        if (!(mat as THREE.MeshStandardMaterial).vertexColors) g.deleteAttribute('color');
        return g;
      });
      const geo = mergeGeometries(pieces)!;
      merged.push(geo);
      pieces.forEach((g) => g.dispose());
      joint.remove(...meshes);
      joint.add(new THREE.Mesh(geo, mat));
    }
  });
  return () => merged.forEach((g) => g.dispose());
}

export function glowAt(parent: THREE.Group, x: number, y: number, z: number, diameter: number) {
  const anchor = new THREE.Object3D();
  anchor.position.set(x, y, z);
  anchor.userData.glow = diameter;
  parent.add(anchor);
}

/** A smaller particle budget for allies, shared by elemental and cyan shadow auras. */
export function companionMist(root: THREE.Group, radius: number, height: number, flying = false) {
  let mist: ReturnType<typeof fineAura> | undefined;
  return {
    update(o: CompanionAnimInput, age: number, palette: AuraPalette, energy: number, electric = false) {
      if (state.viewMode !== 'hybrid' || !root.visible || !root.parent || state.dead) {
        mist?.hide();
        return;
      }
      mist ??= fineAura(root, radius, height, true, flying);
      const fast = o.sprinting === undefined ? o.speed >= 7 : o.sprinting > .3;
      mist.update(age, palette, !state.menu && o.moving > .1 && fast, energy, electric);
    },
    dispose() { mist?.dispose(); }
  };
}

export function spiritFinish(root: THREE.Group, radius: number, height: number, flying: boolean,
  fur?: ReturnType<typeof import('./lycaon-art').peltMaterial>) {
  const streams = elementalStreams(radius, height, flying, (root.id * .618034 % 1) * Math.PI * 2);
  tagMat(streams.mesh.material, CLS.fx);
  const { outline, fire, fireGain, fireTime } = shadowShells(true);
  const shells: THREE.Mesh[] = [];
  const embers: THREE.Object3D[] = [];
  const glow = tagMat(
    new THREE.SpriteMaterial({
      map: softGlowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
    CLS.fx
  );
  aura.tint(glow);
  const pulse = { value: 1 },
    flash = { value: 0 };
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    if (o.userData.flame) embers.push(o);
    if (o.userData.glow) {
      const light = new THREE.Sprite(glow);
      light.scale.setScalar(o.userData.glow);
      o.add(light);
    }
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    // One exterior flame over major masses. Fine detail gets only the view-dependent rim.
    if (o.parent?.userData.flame && m.userData.flame && quality !== 'baja') shells.push(o);
    if (seen.has(m)) return;
    seen.add(m);
    const pelt = m === fur?.mat ? fur : undefined;
    m.customProgramCacheKey = () => pelt ? 'guardian-umbra-fur' : 'companion-umbra';
    m.onBeforeCompile = (sh) => {
      pelt?.animateFur(sh);
      sh.uniforms.uPulse = pulse;
      sh.uniforms.uGlow = { value: aura.glow };
      sh.uniforms.uEdge = { value: aura.edge };
      sh.uniforms.uHurt = flash;
      sh.fragmentShader =
        'uniform vec3 uGlow, uEdge;\nuniform float uPulse, uHurt;\n' +
        sh.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float facing = clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.);
        float edge = 1. - smoothstep(.025, .24, facing);
        float grazing = pow(1. - facing, 2.8);
        // Fill from the textured albedo keeps markings visible in shade. Roll off
        // highlights smoothly so sunlit bone and stone retain their surface detail.
        vec3 bounce = vec3(.74) + uGlow * .34;
        vec3 detail = (outgoingLight + diffuseColor.rgb * .18) * bounce;
        vec3 surface = vec3(.004,.0025,.004) + detail / (1. + detail * 7.);
        outgoingLight = surface + uGlow * uPulse * (.95 * edge + .103 * grazing);
        outgoingLight += uEdge * uPulse * .24 * edge * edge * edge;
        outgoingLight += vec3(.82,.34,.065) * uHurt;
        #include <opaque_fragment>`
        );
      glyphShader(sh, 1, { rest: false, in3d: false, yUp: true, fine: false, luminous: false });
    };
  });
  const at = new THREE.Vector3();
  let shed = 0;
  const mist = companionMist(root, radius * .87, height * .85, flying);
  return {
    // Install after the shadow-map and actor-layer pass so FX never cast solid shadows.
    mount() {
      addShadowShells(shells, outline, fire);
      root.add(streams.mesh);
    },
    update(dt: number, o: CompanionAnimInput, age: number, surge: number) {
      const charge = o.state === 'windup' ? 0.65 : o.state === 'idle' ? 0 : 1;
      pulse.value = 0.92 + 0.11 * Math.sin(age * 3) + 0.52 * charge + surge;
      fireTime.value = age % 1000;
      fireGain.value = 0.9 + 0.08 * Math.sin(age * 5.3) + 0.46 * charge + surge;
      glow.opacity = 0.7 * pulse.value;
      const mixed = state.viewMode === 'hybrid';
      streams.mesh.visible = !mixed && quality !== 'baja';
      mist.update(o, age, aura, .92 + .35 * charge + surge, aura.style.value === 2);
      streams.clock.value = fireTime.value;
      streams.gain.value = .84 + .22 * o.moving + .52 * charge + surge;
      // Sample animated joints so embers detach into world space as the pack moves.
      if (!mixed && root.parent && root.visible && embers.length && quality !== 'baja') {
        shed += dt * (13 + 21 * surge + 13 * charge + 6 * o.moving);
        while (shed >= 1) {
          shed--;
          const a = Math.random() * Math.PI * 2;
          const joint = embers[Math.floor(Math.random() * embers.length)];
          const r = radius * 0.31 * root.scale.y;
          joint.getWorldPosition(at);
          at.x += r * Math.sin(a);
          at.z += r * Math.cos(a);
          at.y += 0.08 * root.scale.y;
          const { id, glow, edge } = selectedElement;
          const size = root.scale.y;
          if (id === 'fuego') {
            spray(Math.random() < .72 ? 'flame' : 'ember', at, glow, 1, .56, .16 * size, {
              gravity: -2.6, life: .72, drag: .93, flutter: .48, jitter: .08, lift: 1.1, color2: edge, noFloor: true
            });
          } else if (id === 'hielo') {
            spray('vapor', at, edge, 1, .4, .115 * size, { gravity: -.45, life: .85, color2: glow, flutter: .35, noFloor: true });
          } else if (id === 'rayo') {
            spray('streak', at, glow, 2, 2.8, .033 * size, { gravity: 0, life: .19, color2: edge, noFloor: true });
          } else if (id === 'agua') {
            spray('glow', at, glow, 1, 1.42, .095 * size, { gravity: 7, lift: 1.2, life: .63, color2: edge, noFloor: true });
          } else {
            spray('petal', at, glow, 1, .92, .09 * size, { gravity: -.55, life: .75, flutter: 2, spin: 8, color2: edge, noFloor: true });
          }
        }
      }
    },
    setFlash(v: number) {
      flash.value = v;
    },
    dispose() {
      mist.dispose();
      root.remove(streams.mesh);
      streams.mesh.material.dispose();
      glow.dispose();
      fire.dispose();
      outline.dispose();
    },
  };
}
