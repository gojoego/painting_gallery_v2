import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { withSmokeDirectory } from './smoke-browser.mjs';

test('profile removal delegates transient ENOTEMPTY retries to Node and awaits cleanup', async t => {
  const remove = t.mock.method(fs, 'rm');
  let profile = '';
  await withSmokeDirectory('smoke-test-', async (dir: string) => {
    profile = dir;
    await fs.mkdir(join(dir, 'Default'));
    await fs.writeFile(join(dir, 'Default', 'Preferences'), '{}');
    assert.equal(remove.mock.callCount(), 0);
  });
  const [path, options] = remove.mock.calls[0].arguments;
  assert.equal(path, profile);
  assert.equal(options?.recursive, true);
  assert.ok(options?.maxRetries && options.maxRetries > 0 && options.maxRetries <= 5);
  assert.ok(options.retryDelay && options.retryDelay > 0);
  await assert.rejects(fs.stat(profile), { code: 'ENOENT' });
});

test('persistent cleanup errors fail a pass and do not replace a browser failure', async t => {
  const cleanup = Object.assign(new Error('profile busy'), { code: 'ENOTEMPTY' });
  const browser = new Error('original browser assertion');
  const remove = fs.rm;
  t.mock.method(fs, 'rm', async (dir: string) => {
    await remove(dir, { recursive: true });
    throw cleanup;
  });
  const report = t.mock.method(console, 'error', () => {});
  await assert.rejects(withSmokeDirectory('smoke-test-', async () => {}), cleanup);
  await assert.rejects(withSmokeDirectory('smoke-test-', async () => { throw browser; }), browser);
  assert.equal(report.mock.calls[0].arguments[1], cleanup);
});
