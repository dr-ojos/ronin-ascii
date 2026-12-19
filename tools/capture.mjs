// Drives the dev build in a headless Chrome (GPU, no window to be throttled) and runs one of the
// dev-capture.ts benches. Needs `npm run dev` running.
//   node tools/capture.mjs <url> "<expression>"
//   node tools/capture.mjs http://localhost:5173/?seed=7 "__ronin.cap.suite('antes')"
// The expression is evaluated in the page once __ronin.cap is ready; its result is printed as JSON.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url = 'http://localhost:5173/?seed=7', expr = "__ronin.cap.scene({ view: 'game', oni: true })"] = process.argv.slice(2);
const [width, height] = (process.env.CAPTURE_SIZE ?? '840x700').split('x').map(Number);
if (![width, height].every(n => Number.isInteger(n) && n > 0)) throw new Error('Invalid CAPTURE_SIZE, e.g. 1440x900');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = mkdtempSync(join(tmpdir(), 'ronin-capture-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  `--window-size=${width},${height}`, '--force-device-scale-factor=2', '--hide-scrollbars', '--mute-audio',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  '--no-first-run', '--no-default-browser-check', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ }
}
if (!target) { chrome.kill(); throw new Error('Chrome did not start'); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('close', () => {
  for (const resolve of pending.values()) resolve({ error: { message: 'Chrome disconnected' } });
  pending.clear();
});
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.error('[page]', m.params.args.map(a => a.value ?? a.description).join(' '));
  else if (m.method === 'Runtime.exceptionThrown') console.error('[page exception]', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.error) throw new Error(r.error.message);
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};

try {
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; i < 300; i++) {
    await sleep(200);
    if (await evaluate('!!(window.__ronin && window.__ronin.cap)').catch(() => false)) break;
  }
  if (!await evaluate("!!window.__ronin?.cap")) throw new Error('Dev capture did not load');
  await evaluate(`new Promise((resolve, reject) => {
    const until = performance.now() + 30000;
    function check() {
      const go = document.getElementById('go');
      if (go && !go.disabled) resolve();
      else if (performance.now() >= until) reject(new Error('Start button not ready'));
      else setTimeout(check, 100);
    }
    check();
  })`);
  const info = await evaluate(`(async () => { const g = navigator.gpu; const c = document.createElement('canvas').getContext('webgl2'); const d = c.getExtension('WEBGL_debug_renderer_info'); return { gpu: c.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : c.RENDERER), dpr: devicePixelRatio, size: [innerWidth, innerHeight] }; })()`);
  console.error('browser:', JSON.stringify(info));
  const limit = Number(process.env.CAPTURE_TIMEOUT ?? 300) * 1000;
  // Diagnostics also use the page thread. Bound them if WebGL has wedged it.
  const diagnostic = () => Promise.race([
    evaluate('__ronin.cap.debug()'),
    new Promise(resolve => setTimeout(resolve, 1000, 'unresponsive').unref())
  ]);
  const run = evaluate(`(async () => JSON.stringify(await (${expr})))()`);
  const out = await Promise.race([run, new Promise(resolve => setTimeout(resolve, limit, null).unref())]);
  if (out === null) {
    console.error('TIMEOUT after', limit / 1000, 's:', JSON.stringify(await diagnostic()));
    await sleep(2000);
    console.error('2 s later:', JSON.stringify(await diagnostic()));
    process.exitCode = 2;
  } else console.log(out);
} finally {
  ws.close(); chrome.kill(); await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
