// Con Vite en ejecución, desde la raíz del proyecto
// CAPTURE_SIZE=1440x900 node tools/capture.mjs 'http://127.0.0.1:5173/?seed=7' "$(cat tools/bench-escenario.js)"
// Perfil de trabajo enviado a WebGL, separado de la medición de FPS.
(async () => {
  const { cap, renderer, player } = window.__ronin;
  const gl = renderer.getContext(), draw = renderer.renderBufferDirect;
  const upload = gl.texSubImage2D, auto = renderer.info.autoReset;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const uploads = [], snapshots = [];
  let phase, sample;
  try {
    gl.texSubImage2D = function (...args) {
      const start = performance.now();
      upload.apply(this, args);
      const ms = performance.now() - start;
      const source = args.at(-1);
      const width = source?.width ?? args[4];
      if (phase && args[1] === 0 && width >= 512) {
        uploads.push({ phase, width, ms: +ms.toFixed(2) });
      }
    };
    renderer.renderBufferDirect = function (camera, scene, ...rest) {
      if (!sample) return draw.call(this, camera, scene, ...rest);
      const start = renderer.info.render.triangles;
      draw.call(this, camera, scene, ...rest);
      // En Three r160, la pasada de sombras entrega null como escena.
      const pass = scene === null ? sample.shadow : sample.colorAndEffects;
      pass.calls++;
      pass.triangles += renderer.info.render.triangles - start;
    };
    await wait(2500);
    for (const mode of ['3d', 'hybrid']) {
      phase = 'setup-' + mode;
      await cap.scene({ mode, hud: true, settle: 30 });
      const face = player.face;
      for (let i = 0; i < 24; i++) {
        player.face = face + (i % 8 - 3.5) * .22;
        cap.placeOni('oni', 3 + 2 * Math.floor(i / 8), 0, true);
      }
      player.face = face;
      await cap.step(110);
      phase = mode;
      renderer.info.autoReset = false;
      sample = { mode, shadow: { calls: 0, triangles: 0 }, colorAndEffects: { calls: 0, triangles: 0 } };
      await cap.step(0);
      snapshots.push({ ...sample, textures: renderer.info.memory.textures, error: gl.getError() });
      sample = undefined;
      renderer.info.autoReset = auto;
      cap.freeze(false);
      for (let i = 0; i < 6; i++) {
        await cap.attack(i % 3 === 2);
        await wait(600);
      }
    }
    return { snapshots, uploads };
  } finally {
    renderer.renderBufferDirect = draw;
    renderer.info.autoReset = auto;
    gl.texSubImage2D = upload;
  }
})()
