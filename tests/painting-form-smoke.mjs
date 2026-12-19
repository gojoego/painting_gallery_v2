// Run from the repository root with CHROME set to a Chromium executable.
// Bundle only the client editor with a simulated server action, using tsx's esbuild.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import assert from 'node:assert/strict';

const { build } = createRequire(import.meta.resolve('tsx'))('esbuild');
const bundle = await build({
  entryPoints: ['tests/painting-form.browser.jsx'],
  bundle: true, write: false, jsx: 'automatic',
  plugins: [{
    name: 'simulate-save',
    setup(builder) {
      builder.onResolve({ filter: /^\.\.\/\.\.\/actions$/ }, () => ({
        path: 'actions', namespace: 'mock',
      }));
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
        contents: 'export const savePainting = (...args) => window.save(...args)',
      }));
    },
  }],
});
const dir = mkdtempSync(join(tmpdir(), 'painting-form-'));
try {
  writeFileSync(join(dir, 'editor.js'), bundle.outputFiles[0].contents);
  const from = join(process.cwd(), 'app/globals.css');
  const { css } = await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from });
  writeFileSync(join(dir, 'editor.css'), css);
  writeFileSync(join(dir, 'index.html'),
    '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="editor.css"><body><div class="page-section editor"></div><script src="editor.js"></script>');
  // Repeatable high-detail phone photo with a 90-degree EXIF rotation.
  const pixels = Buffer.alloc(3000 * 2000 * 3);
  let seed = 1;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const photo = await sharp(pixels, { raw: { width: 3000, height: 2000, channels: 3 } })
    .withMetadata({ orientation: 6 }).jpeg({ quality: 95 }).toBuffer();
  for (const width of [1280, 390]) {
    // Real time lets native decoders and encoders finish independently of JS timers.
    const server = createServer((request, response) => {
      const path = request.url.split('?')[0];
      if (path === '/photo.jpg') {
        response.setHeader('Content-Type', 'image/jpeg');
        response.end(photo);
      } else if (path === '/measurement') {
        console.log('JPEG bytes', photo.length, 'to', Number(request.url.split('?')[1]));
        response.end();
      } else if (path === '/result') {
        response.end();
        server.emit('result', new URL(request.url, 'http://localhost').searchParams.get('status'));
      } else if (['/index.html', '/editor.js', '/editor.css'].includes(path)) {
        response.setHeader('Content-Type', { html: 'text/html', css: 'text/css', js: 'text/javascript' }[path.split('.')[1]]);
        response.end(readFileSync(join(dir, path)));
      } else {
        response.writeHead(404).end();
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const browser = spawn(process.env.CHROME || 'chromium', [
      '--headless', '--disable-background-networking', '--no-first-run',
      '--window-size=' + width + ',900', '--user-data-dir=' + join(dir, 'browser-' + width),
      'http://127.0.0.1:' + server.address().port + '/index.html?width=' + width,
    ], { stdio: 'ignore' });
    try {
      const [status] = await once(server, 'result', { signal: AbortSignal.timeout(30000) });
      assert.equal(status, 'PASS');
    } finally {
      server.close();
      const closed = once(browser, 'close');
      browser.kill();
      await closed;
    }
    console.log('Passed painting form checks at window width', width);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
