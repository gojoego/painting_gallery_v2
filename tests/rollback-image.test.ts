import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { test } from 'node:test';

// Also run inside the prepared legacy application with its actual route module.
test('an open detail page keeps its selected image across rollback and reordering', async () => {
  const load = createRequire(import.meta.url);
  function stub(name: string, exports: object) {
    const path = load.resolve(name);
    load.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
  }
  const id = crypto.randomUUID();
  const first = crypto.randomUUID();
  const second = crypto.randomUUID();
  const a = id + '/a.webp';
  const b = id + '/b.webp';
  const reads: string[] = [];
  let visible = true;
  let offline = false;
  const row = { photo_path: a, secondary_paths: [b], photo_ids: [first, second] };
  stub('../lib/db', { requestDb: async () => ({
    from() { return this; },
    select() { return this; },
    eq(column: string, value: string) {
      assert.equal(column, 'id');
      assert.equal(value, id);
      return this;
    },
    maybeSingle() { return offline ? { error: { message: 'internal' } } : { data: visible ? row : null }; },
  }) });
  stub('../lib/storage', { getPaintingPhoto: async (path: string) => {
    reads.push(path);
    return { Body: { transformToByteArray: async () => new Uint8Array([path === b ? 2 : 1]) } };
  } });
  const { GET } = load('../app/artwork/[id]/route') as typeof import('../app/artwork/[id]/route');
  const primary = 'https://example.invalid/artwork/' + id;
  const selected = primary + '?photo=' + second;
  const get = (url: string) => GET(new Request(url), { params: Promise.resolve({ id }) });
  assert.equal((await get(primary)).status, 200);
  assert.equal((await get(selected)).status, 200);
  Object.assign(row, { photo_path: b, secondary_paths: [a], photo_ids: [second, first] });
  assert.equal((await get(selected)).status, 200);
  assert.equal((await get(primary + '?photo=' + first)).status, 200);
  visible = false;
  assert.equal((await get(selected)).status, 404);
  offline = true;
  const unavailable = await get(selected);
  assert.equal(unavailable.status, 503);
  assert.equal(await unavailable.text(), '');
  offline = false;
  visible = true;
  Object.assign(row, { photo_path: a, secondary_paths: [], photo_ids: [first] });
  assert.equal((await get(selected)).status, 404);
  assert.equal((await get(primary + '?photo=')).status, 404);
  assert.deepEqual(reads, [a, b, b, a]);
});
