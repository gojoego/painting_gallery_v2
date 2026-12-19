// Run from the repository root with CHROME set to a Chromium executable.
// Bundle only the client editor with a simulated server action, using tsx's esbuild.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  writeFileSync(join(dir, 'index.html'), '<body><div></div><script src="editor.js"></script>');
  const output = execFileSync(process.env.CHROME || 'chromium', [
    '--headless', '--disable-background-networking', '--no-first-run',
    '--user-data-dir=' + join(dir, 'browser'), '--virtual-time-budget=5000',
    '--dump-dom', 'file://' + join(dir, 'index.html'),
  ], { encoding: 'utf8', timeout: 30000 });
  assert.match(output, /<title>PASS<\/title>/);
  console.log('Passed painting form retry and success checks');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
