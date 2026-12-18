// Paints the action bar's pictures (tools/skill-art) into public/inventory/habilidades with a headless Chrome.
//   node tools/paint-skills.mjs [name,name…]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = new URL('..', import.meta.url).pathname, out = process.env.OUT ?? join(root, 'public/inventory/habilidades');
const TYPES = { html: 'text/html', js: 'text/javascript', webp: 'image/webp' };
const profile = mkdtempSync(join(tmpdir(), 'ronin-paint-'));
mkdirSync(out, { recursive: true });
let n = 0, chrome;
const quit = code => { chrome.once('exit', () => { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); }); chrome.kill(); };

// the page reads its scripts and the game's art from here, and hands back each picture as it finishes it
const server = createServer((req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname);
  if (req.method === 'POST') {
    const parts = []; req.on('data', d => parts.push(d)).on('end', () => {
      res.end();
      const body = Buffer.concat(parts);
      if (path === '/done') { console.log(`${n} pictures → ${out}`); quit(0); }
      else if (path === '/error') { console.error(body.toString()); quit(1); }
      else if (/^\/\w+$/.test(path)) { writeFileSync(join(out, `${path.slice(1)}.webp`), body); n++; }
    });
    return;
  }
  try { const data = readFileSync(join(root, path)); res.setHeader('content-type', TYPES[path.split('.').pop()] ?? 'application/octet-stream'); res.end(data); }
  catch { res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1', () => {
  const page = `http://127.0.0.1:${server.address().port}/tools/skill-art/paint.html?only=${process.argv[2] ?? ''}`;
  chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-background-timer-throttling', page], { stdio: 'ignore' });
});
