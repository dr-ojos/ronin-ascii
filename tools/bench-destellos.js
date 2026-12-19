// Misma escena y materiales. Solo cambia si el destello puede agruparse.
// CAPTURE_SIZE=1440x900 node tools/capture.mjs 'http://127.0.0.1:5173/?seed=7' "$(cat tools/bench-destellos.js)"
(async () => {
  const { cap, player, scene, renderer, enemies } = window.__ronin;
  const { devHooks } = await import('/src/dev-hooks.ts');
  const results = [];
  for (const mode of ['3d', 'hybrid']) {
    await cap.scene({ mode, settle: 8, hud: true });
    const face = player.face;
    for (let i = 0; i < 24; i++) {
      player.face = face + (i % 8 - 3.5) * .22;
      cap.placeOni('oni', 3 + 2 * Math.floor(i / 8), 0, true);
    }
    player.face = face;
    await cap.step(5);
    const update = scene.updateMatrixWorld, { dt } = devHooks;
    const { autoReset } = renderer.info;
    let grouped = false;
    try {
      renderer.info.autoReset = false;
      devHooks.dt = t => { renderer.info.reset(); return dt(t); };
      // Apply the glow after simulation and before createCrowd reads the materials.
      scene.updateMatrixWorld = function (...args) {
        update.apply(this, args);
        for (const enemy of enemies.slice(0, 12)) {
          enemy.model.setFlash(.8);
          enemy.flash = grouped ? .8 : 0;
        }
      };
      await cap.step(0);
      const { calls, triangles } = renderer.info.render;
      grouped = true;
      await cap.step(0);
      const optimized = renderer.info.render;
      if (enemies.length !== 24 || triangles !== optimized.triangles || calls <= optimized.calls) {
        throw new Error('Revisar la agrupación de destellos en ' + mode);
      }
      results.push({ mode, calls, groupedCalls: optimized.calls, triangles, glError: renderer.getContext().getError() });
    } finally {
      scene.updateMatrixWorld = update;
      devHooks.dt = dt;
      renderer.info.autoReset = autoReset;
      for (const enemy of enemies.slice(0, 12)) {
        enemy.flash = 0;
        enemy.model?.setFlash(0);
      }
    }
  }
  return results;
})()
