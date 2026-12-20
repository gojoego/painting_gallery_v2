// Run from the project root with CHROME set to a Chromium executable.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSmokeBrowser } from './smoke-browser.mjs';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import sharp from 'sharp';

const { build } = createRequire(import.meta.resolve('tsx'))('esbuild');
const bundle = await build({
  entryPoints: ['tests/dashboard.browser.jsx'],
  bundle: true, write: false, jsx: 'automatic',
  plugins: [{
    name: 'dashboard-fixtures',
    setup(builder) {
      const mocks = {
        '@/lib/db': 'export const requireArtist = () => window.artist()',
        '@/lib/page-metadata': 'export const pageMetadata = () => ({}), adminMetadata = () => ({})',
        './delete-painting': 'export const retryCleanup = () => {}',
        '../../delete-painting': 'export const deletePainting = (...args) => window.removePainting(...args)',
        '@/lib/gallery': 'export const publishedPaintings = async () => window.publicWorks',
        './actions': 'export const manageCollection = (_, form) => window.collection(form), saveOrder = (_, form) => window.order(form), createDraft = () => window.created++, signOut = () => window.exited++',
        'next/link': 'export default function Link({prefetch, ...props}) {return <a {...props} />}',
        'next/image': 'export default function Image({unoptimized, ...props}) {return <img {...props} />}',
      };
      builder.onResolve({ filter: /.*/ }, ({ path }) =>
        Object.hasOwn(mocks, path) ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({
        contents: mocks[path], loader: 'jsx', resolveDir: process.cwd(),
      }));
    },
  }],
});
const from = join(process.cwd(), 'app/globals.css');
const { css } = await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from });
const image = (width, height) => sharp({ create: { width, height, channels: 3, background: 'olive' } }).png().toBuffer();
const assets = new Map([
  ['/', ['text/html', '<!doctype html><iframe src="/studio" style="border:0;width:1280px;height:900px"></iframe>']],
  ['/studio', ['text/html', '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/styles"><body><main></main><script src="/test"></script>']],
  ['/styles', ['text/css', css]],
  ['/test', ['text/javascript', bundle.outputFiles[0].contents]],
  ['/artwork/tall', ['image/png', await image(20, 100)]],
  ['/artwork/wide', ['image/png', await image(100, 20)]],
]);
assets.set('/timer', assets.get('/studio'));
assets.set('/admin/login', ['text/html', '<!doctype html><title>Login</title>']);
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/result') server.emit('result', url.searchParams.get('status'));
  const [type, body] = assets.get(url.pathname) ?? ['text/plain', ''];
  response.setHeader('Content-Type', type);
  response.end(body);
});
const dir = mkdtempSync(join(tmpdir(), 'dashboard-'));
try {
  await runSmokeBrowser(server, ['--user-data-dir=' + dir]);
  console.log('Passed dashboard authorization, layout and preference checks');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
