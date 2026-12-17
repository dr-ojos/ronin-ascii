import * as THREE from 'three';
import { addLight, removeLights } from './lights';
import { spray } from './particles';
import { rnd } from './utils';
import { addVfxProp, makeShockRingMat } from './vfx-art';

// Each ray has three sections. Keep the same pixel size across ranks.
const bursts = {
  elite: { core: 144, rays: 12, perSection: 6, sectors: 48, perSector: 4, shower: 88, radius: .64, duration: .76, brightness: .52 },
  boss: { core: 320, rays: 32, perSection: 8, sectors: 128, perSector: 5, shower: 320, radius: 1, duration: 1, brightness: 1 },
};

/** A crown of sparks, a low shock front and a delayed shower of embers. */
export function bossDeathBurst(center: THREE.Vector3, ground: number, scale: number, rank: keyof typeof bursts) {
  const burst = bursts[rank];
  const { radius, duration, brightness } = burst;
  const reach = radius * THREE.MathUtils.clamp(Math.sqrt(scale / 1.6), 1, 1.3);
  const foot = center.clone().setY(ground + .32);
  const floorY = ground + .05;
  const drift = new THREE.Vector3();
  const phase = rnd(0, Math.PI * 2);
  spray('deathGlyph', center, 0xff2403, burst.core, 18 * reach, .26, {
    floorY, color2: 0xffaa26, jitter: .85 * reach, life: 1.32 * duration, lift: -.4, gravity: 6, drag: .965, flutter: .55,
  });

  // Stagger the trajectories and concentrate the hottest pixels at each tip.
  for (let i = 0; i < burst.rays; i++) {
    const angle = phase + (i + rnd(-.28, .28)) * 2 * Math.PI / burst.rays;
    const speed = rnd(12, 21) * reach, lift = (i % 3 ? rnd(2, 9) : rnd(10, 16)) * radius;
    for (let j = 0; j < 3; j++) {
      drift.set(Math.cos(angle) * speed, lift, Math.sin(angle) * speed).multiplyScalar(.5 + j * .25);
      spray('deathGlyph', center, j === 2 ? 0xff8110 : 0xff1501, burst.perSection, 2.6, .25, {
        floorY, color2: j === 2 ? 0xffca53 : 0xff5404, life: 1.65 * duration, drift, jitter: .16, gravity: 11, drag: .975, flutter: .45,
      });
    }
  }

  const mat = makeShockRingMat(0xffcc61, 0xff2404);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  ring.name = 'boss-death-wave';
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(foot);
  const light = addLight({ x: center.x, y: center.y, z: center.z, owner: ring,
    color: 0xff580d, intensity: 90 * brightness, distance: 14 * reach, decay: 1.55 });
  let wave = false, shower = false;
  addVfxProp(ring, [mat], 1.1 * duration, prop => {
    const t = prop.t / duration;
    const age = Math.max(0, t - .09);
    ring.scale.setScalar((1 + 9 * (1 - Math.exp(-3.2 * age))) * reach);
    mat.uniforms.uOpacity.value = duration * (1 - THREE.MathUtils.smoothstep(age, .04, .75));
    light.intensity = brightness * (90 * Math.exp(-5 * t) + 42 * Math.exp(-120 * (t - .35) ** 2));
    if (!wave && t >= .09) {
      wave = true;
      // The front starts together, then breaks into individual rising sparks.
      for (let i = 0; i < burst.sectors; i++) {
        const angle = i * 2 * Math.PI / burst.sectors;
        drift.set(Math.cos(angle) * 24 * reach, rnd(.2, 2), Math.sin(angle) * 24 * reach);
        spray('deathGlyph', foot, 0xff2302, burst.perSector, 2.3, .23, {
          floorY, color2: 0xff8b09, life: 1.33 * duration, drift, jitter: .1, gravity: -1.5, drag: .958, flutter: .8,
        });
      }
    }
    if (!shower && t >= .32) {
      shower = true;
      spray('deathGlyph', foot, 0xff1001, burst.shower, 13 * reach, .23, {
        floorY, color2: 0xff7410, life: 2.55 * duration, lift: .75, jitter: 1.25 * reach, drag: .982, gravity: 7.5, flutter: 1.1,
      });
    }
  }, [ring.geometry]).cleanup = () => removeLights(ring);
}
