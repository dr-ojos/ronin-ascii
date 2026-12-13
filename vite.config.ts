import { defineConfig, type Plugin } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// dev server only: src/dev-capture.ts posts PNG captures and performance reports here
// (docs/arte/capturas/<name>). Never part of the build.
const captureSink = (): Plugin => ({
  name: 'ronin-capture-sink',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__capture', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[\w\-./]+$/.test(name) || name.includes('..')) { res.statusCode = 400; res.end('bad'); return; }
      const chunks: Buffer[] = [];
      req.on('data', c => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString();
        const png = body.startsWith('data:image/png;base64,');
        const file = resolve('docs/arte/capturas', png && !name.endsWith('.png') ? name + '.png' : name);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, png ? Buffer.from(body.slice(22), 'base64') : body);
        res.end(file);
      });
    });
  }
});

export default defineConfig({
  plugins: [captureSink()],
  // relative URLs: the built game (dist/) works from any folder or sub-path
  base: './',
  build: {
    target: 'es2022',            // top-level await in src/assets.ts
    chunkSizeWarningLimit: 800,  // three.js alone is ~600 kB
  },
});
