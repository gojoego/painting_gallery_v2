import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { test } from 'node:test';
import { redirect } from 'next/navigation';
import { planPhotos } from '../lib/photos';
import { homepageSelection } from '../lib/featured';
import type { Painting } from '../lib/painting';

const load = createRequire(import.meta.url);
function stub(name: string, exports: object) {
  const path = load.resolve(name);
  load.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
}

const id = crypto.randomUUID();
const revision = crypto.randomUUID();
const [first, second] = [crypto.randomUUID(), crypto.randomUUID()];
const primary = id + '/a.webp';
const secondary = id + '/b.webp';
const row = { id, revision, photo_path: primary, secondary_paths: [secondary], photo_ids: [first, second] };

test('photo planning resolves current IDs only and retires just the detached paths', () => {
  assert.deepEqual(planPhotos(row, [second, first], 'add', 'new'), {
    next: [secondary, primary, 'new'], removed: [],
  });
  assert.deepEqual(planPhotos(row, [first, second], second, 'new'), {
    next: [primary, 'new'], removed: [secondary],
  });
  assert.deepEqual(planPhotos(row, [second], 'add', null), { next: [secondary], removed: [primary] });
  assert.equal(planPhotos(row, [first, first], 'add', null), null);
  assert.equal(planPhotos(row, [primary], 'add', null), null);
  assert.equal(planPhotos(row, [first], second, 'new'), null);
  const six = Array.from({ length: 6 }, () => crypto.randomUUID());
  assert.equal(planPhotos({ ...row, photo_ids: six, secondary_paths: six.slice(1) }, six, 'add', 'new'), null);
});

test('homepage follows publication order, including sold picks and fallback after unfeature/delete', () => {
  const work = (name: string, visibility: string, featured: boolean) =>
    ({ id: name, visibility, featured, availability: 'sold' }) as Painting;
  const excluded = [work('a', 'hidden', true), work('b', 'draft', true)];
  const standard = work('c', 'published', false);
  const picks = ['d','e','f','g'].map(key => work(key, 'published', true));
  assert.deepEqual(homepageSelection([...excluded, standard, ...picks]), picks.slice(0, 3));
  assert.deepEqual(homepageSelection([standard, ...picks.slice(1)]), picks.slice(1));
  assert.deepEqual(homepageSelection([...excluded, standard]), [standard]);
  assert.deepEqual(homepageSelection(excluded), []);
});

test('deletion requires confirmation and a matching revision or receipt before cleanup', async () => {
  const events: string[] = [];
  let mode = 'denied';
  let current: typeof row | null = row;
  const db = {
    from(table: string) {
      let deleting = false;
      return {
        select() { return this; },
        eq(column: string, value: string) {
          if (column === 'revision') assert.equal(value, revision);
          return this;
        },
        delete() { deleting = true; return this; },
        single() {
          if (table === 'painting_lifecycle') {
            events.push('receipt');
            return { data: { deleted_revision: mode === 'lost' ? revision : null } };
          }
          if (!deleting) return { data: current };
          events.push('delete');
          if (mode === 'lost' || mode === 'unknown') throw new Error('no response');
          if (mode === 'concurrent') return { data: null, error: {} };
          return { data: { id } };
        },
      };
    },
    rpc() { events.push('order'); return { data: mode === 'ok' }; },
  };
  stub('server-only', {});
  stub('next/cache', { revalidatePath() { events.push('refresh'); } });
  stub('../lib/db', {
    requireArtist: async () => { if (mode === 'denied') redirect('/admin/login'); return db; },
    requestDb: async () => db,
  });
  stub('../lib/storage', {
    deletePaintingPhoto: async (key: string) => {
      events.push(key);
      if (mode === 'orphan') throw new Error('storage unavailable');
    },
    getPaintingPhoto: async (key: string) => {
      events.push(key);
      return { Body: { transformToByteArray: async () => new Uint8Array([1]) } };
    },
  });
  const { deletePainting } = load('../app/admin/delete-painting') as typeof import('../app/admin/delete-painting');
  const { saveOrder } = load('../app/admin/order/actions') as typeof import('../app/admin/order/actions');
  const { manageCollection } = load('../app/admin/collections/actions') as typeof import('../app/admin/collections/actions');
  const { GET } = load('../app/artwork/[id]/route') as typeof import('../app/artwork/[id]/route');
  const form = new FormData();
  const remove = () => deletePainting(id, revision, {}, form);
  for (const action of [remove, () => saveOrder({}, form), () => manageCollection({}, form)]) {
    await assert.rejects(action, { digest: 'NEXT_REDIRECT;replace;/admin/login;307;' });
  }
  mode = 'ok';
  assert.ok((await remove()).error);
  form.set('confirm', 'delete');
  assert.ok((await deletePainting('invalid', revision, {}, form)).error);
  assert.ok((await deletePainting(id, crypto.randomUUID(), {}, form)).error);
  assert.deepEqual(events, []);
  for (mode of ['unknown', 'concurrent']) {
    assert.ok((await remove()).error);
    assert.deepEqual(events.splice(0), ['delete', 'receipt']);
  }
  for (mode of ['ok', 'lost', 'orphan']) {
    const notice = mode === 'orphan' ? 'cleanup' : 'yes';
    await assert.rejects(remove, { digest: `NEXT_REDIRECT;replace;/admin?deleted=${notice};307;` });
    assert.deepEqual(events.splice(0), ['delete', ...(mode === 'lost' ? ['receipt'] : []), 'refresh', primary, secondary]);
  }
  const get = (photo = '') => GET(new Request('https://example.invalid/artwork/' + id + photo), { params: Promise.resolve({ id }) });
  assert.equal((await get()).status, 200);
  assert.equal((await get('?photo=' + second)).status, 200);
  assert.equal((await get('?photo=' + secondary)).status, 404);
  assert.equal((await get('?photo=' + crypto.randomUUID())).status, 404);
  current = null;
  assert.equal((await get('?photo=' + second)).status, 404);
  assert.deepEqual(events.splice(0), [primary, secondary]);
  form.set('revision', revision);
  for (const value of ['bad', id]) {
    form.set('painting', value);
    if (value === id) form.append('painting', id);
    assert.ok((await saveOrder({}, form)).error);
  }
  assert.deepEqual(events, []);
  form.set('painting', id);
  assert.ok((await saveOrder({}, form)).error);
  mode = 'ok';
  await assert.rejects(saveOrder({}, form), { digest: 'NEXT_REDIRECT;replace;/admin/order?saved=1;307;' });
  assert.deepEqual(events, ['order', 'order', 'refresh']);
});
