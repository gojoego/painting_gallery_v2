import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { test } from 'node:test';

const load = createRequire(import.meta.url);
function stub(name: string, exports: object) {
  const path = load.resolve(name);
  load.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
}

function fixture() {
  const id = crypto.randomUUID();
  const revision = crypto.randomUUID();
  const form = new FormData();
  for (const [name, value] of Object.entries({ id, revision, name: 'Dawn', description: '', confirm: 'yes' })) {
    form.set(name, value);
  }
  return { id, revision, form };
}

test('collection updates and deletes distinguish stale snapshots from uncertain responses', async () => {
  const { id, revision, form } = fixture();
  const filters = new Map<string, string>();
  let response: object;
  const table = {
    update() { return this; },
    delete() { return this; },
    eq(key: string, value: string) { filters.set(key, value); return this; },
    select() { return response; },
  };
  stub('server-only', {});
  stub('../lib/db', { requireArtist: async () => ({ from: () => table }) });
  stub('next/cache', { revalidatePath() {} });
  const { manageCollection } = load('../app/admin/collections/actions') as typeof import('../app/admin/collections/actions');
  for (const intent of ['update', 'delete']) {
    filters.clear();
    form.set('intent', intent);
    response = { data: [] };
    assert.match((await manageCollection({}, form)).error!, /changed/);
    assert.deepEqual(Object.fromEntries(filters), { id, revision });
    response = { error: { message: 'internal' } };
    const result = await manageCollection({}, form);
    assert.match(result.error!, /confirm/);
    assert.doesNotMatch(result.error!, /internal/);
    response = { data: [{ id }] };
    const success = await manageCollection({}, form);
    assert.ok(success.success);
    if (intent === 'update') {
      assert.equal(success.saved?.name, 'Dawn');
      assert.notEqual(success.saved?.revision, revision);
    }
  }
});
