// Run from the repository root with CHROME set to a Chromium executable.
// Bundle only the client editor with a simulated server action, using tsx's esbuild.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
    '<!doctype html><link rel="stylesheet" href="editor.css"><body><div class="page-section editor"></div><script src="editor.js"></script>');
  for (const width of [1280, 390]) {
    const output = execFileSync(process.env.CHROME || 'chromium', [
      '--headless', '--disable-background-networking', '--no-first-run',
      '--window-size=' + width + ',900',
      '--user-data-dir=' + join(dir, 'browser-' + width), '--virtual-time-budget=5000',
      '--dump-dom', 'file://' + join(dir, 'index.html') + '?width=' + width,
    ], { encoding: 'utf8', timeout: 30000 });
    assert.equal(output.match(/<title>(.*?)<\/title>/)?.[1], 'PASS');
    console.log('Passed painting form checks at window width', width);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
