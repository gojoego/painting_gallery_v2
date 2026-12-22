import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { test } from 'node:test';

test('public reads constrain visibility, preserve order and resolve only requested artwork', async () => {
  const load = createRequire(import.meta.url);
  function stub(name: string, exports: object) {
    const path = load.resolve(name);
    load.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
  }
  const id = crypto.randomUUID();
  const collection = { id: crypto.randomUUID(), name: 'Dawn', description: null };
  const work = { id, visibility: 'published', featured: true, collection };
  const calls: string[] = [];
  stub('server-only', {});
  stub('next/server', { connection: async () => {} });
  stub('../lib/db', { publicDb: () => ({
    from(table: string) { calls.push(table); return this; },
    select(fields: string) {
      assert.ok(fields.includes('collection:collections('));
      assert.doesNotMatch(fields, /photo_path|secondary_paths/);
      return this;
    },
    eq(field: string, value: string) { calls.push(field + '=' + value); return this; },
    order(field: string, { ascending }: { ascending: boolean }) {
      calls.push(field + (ascending ? '+' : '-'));
      return this;
    },
    data: [work],
    limit(count: number) {
      calls.push('limit=' + count);
      return { data: count === 3 ? [work, { ...work, featured: false }] : [work] };
    },
  }) });
  const gallery = load('../lib/gallery/gallery') as typeof import('../lib/gallery/gallery');
  const published = ['paintings', 'visibility=published'];
  const order = ['gallery_rank-', 'created_at-', 'id+'];
  assert.deepEqual((await gallery.publishedPaintings())[0].collection, collection);
  assert.deepEqual(calls.splice(0), [...published, ...order]);
  assert.equal((await gallery.homepagePaintings()).length, 1);
  assert.deepEqual(calls.splice(0), [...published, 'featured-', ...order, 'limit=3']);
  assert.equal(await gallery.publishedPaintingById('invalid'), undefined);
  assert.equal((await gallery.publishedPaintingById(id))?.collection?.name, 'Dawn');
  assert.deepEqual(calls, [...published, 'id=' + id, 'limit=1']);
});
