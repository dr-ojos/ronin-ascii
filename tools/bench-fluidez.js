// Con Vite en ejecución, desde la raíz del proyecto:
// CAPTURE_SIZE=1440x900 node tools/capture.mjs 'http://127.0.0.1:5173/?seed=7' "$(cat tools/bench-fluidez.js)"
// Para arrancar en un solo modo y prolongar el combate, añade &benchMode=hybrid&attackMs=12000 o &benchMode=3d&attackMs=12000.
(async () => {
  const { cap, player, renderer, enemies, state } = window.__ronin;
  const query = new URLSearchParams(location.search);
  const only = query.get('benchMode');
  if (only && !['3d', 'hybrid'].includes(only)) throw new Error('Modo de prueba desconocido');
  const attackMs = Number(query.get('attackMs') || 3500);
  if (!Number.isFinite(attackMs) || attackMs < 1500) throw new Error('Duración de combate inválida');
  const { devHooks } = await import('/src/dev-hooks.ts');
  const { despawn } = await import('/src/enemies.ts');
  const fixedGroup = !query.has('ambient');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const round = n => Math.round(n * 10) / 10;
  const results = [];
  await wait(2500);
  const programs = renderer.info.programs.length;
  if (only) state.viewMode = only;
  const start = performance.now();
  document.getElementById('go').click();
  await cap.step(0);
  const firstFrameMs = round(performance.now() - start);

  for (const mode of only ? [only] : ['3d', 'hybrid']) {
    const group = new Set();
    // A dash can activate a nearby camp. Only remove newcomers in the
    // isolated benchmark. Use &ambient=1 for the open-world comparison.
    function removeStrays() {
      if (!fixedGroup || enemies.length === group.size) return;
      for (let i = enemies.length - 1; i >= 0; i--) {
        if (group.has(enemies[i])) continue;
        despawn(enemies[i]);
        enemies.splice(i, 1);
      }
    }
    // Record setup separately, including shader preparation, the mode
    // switch and spawning the 24 oni. Keep the steady-state windows intact.
    const setup = [], onFrame = devHooks.after;
    let view, previous = performance.now();
    try {
      devHooks.after = () => {
        onFrame();
        const now = performance.now();
        setup.push(now - previous);
        previous = now;
      };
      // Wait past the 250 ms camp scan so cap.scene removes ambient
      // enemies before placing the fixed group, even on a cold start.
      view = await cap.scene({ mode, hud: true, settle: 30 });
      const face = player.face;
      for (let i = 0; i < 24; i++) {
        player.face = face + (i % 8 - 3.5) * .22;
        group.add(cap.placeOni('oni', 3 + 2 * Math.floor(i / 8), 0, true));
      }
      player.face = face;
      cap.freeze(false);
      await wait(1300);
      removeStrays();
      if (fixedGroup && (enemies.length !== 24 || enemies.some(en => !group.has(en)))) {
        throw new Error('No se pudo aislar el grupo de 24 oni');
      }
    } finally {
      devHooks.after = onFrame;
    }
    for (const attacks of [false, true]) {
      const { dt, after } = devHooks;
      const { autoReset } = renderer.info;
      const frames = [], calls = [], triangles = [];
      let last = 0, activeFrames = 0, timer;
      try {
        renderer.info.autoReset = false;
        devHooks.dt = t => { renderer.info.reset(); return dt(t); };
        devHooks.after = () => {
          after();
          removeStrays();
          const now = performance.now();
          if (last) frames.push(now - last);
          last = now;
          if (player.attackT >= 0) activeFrames++;
          calls.push(renderer.info.render.calls);
          triangles.push(renderer.info.render.triangles);
        };
        if (attacks) {
          let n = 0;
          timer = setInterval(() => { void cap.attack(++n % 3 === 0); }, 620);
        }
        await wait(attacks ? attackMs : 3500);
      } finally {
        clearInterval(timer);
        Object.assign(devHooks, { dt, after });
        renderer.info.autoReset = autoReset;
      }
      if (!frames.length || (attacks && !activeFrames)) throw new Error('Escena sin actividad');
      const pct = (a, q) => round(a.sort((a, b) => a - b)[Math.floor(a.length * q)]);
      results.push({
        mode, attacks, activeFrames, size: view.size, enemies: enemies.length,
        ...(!attacks && { setupMax: round(Math.max(...setup)), setupOver50: setup.filter(t => t > 50).length }),
        frames: frames.length, fps: round(1000 * frames.length / frames.reduce((a, b) => a + b, 0)),
        p50: pct(frames, .5), p95: pct(frames, .95), p99: pct(frames, .99), max: round(Math.max(...frames)),
        within60Hz: frames.filter(t => t <= 1000 / 60).length,
        over50: frames.filter(t => t > 50).length, calls: pct(calls, .5), triangles: pct(triangles, .5)
      });
    }
  }
  return { programs, firstFrameMs, attackMs, fixedGroup, results };
})()
