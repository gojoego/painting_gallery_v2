import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { beforeEach, describe, test } from 'node:test';
import { redirect } from 'next/navigation';
import { planPhotos } from '../lib/paintings/photos';
import { homepageSelection } from '../lib/gallery/featured';
import type { Painting } from '../lib/paintings/painting';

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
const row = {
  id,
  revision,
  photo_path: primary,
  secondary_paths: [secondary],
  photo_ids: [first, second],
};

test('photo planning resolves current IDs only and retires just the detached paths', () => {
  assert.deepEqual(planPhotos(row, [second, first], 'add', 'new'), {
    next: [secondary, primary, 'new'],
    removed: [],
  });
  assert.deepEqual(planPhotos(row, [first, second], second, 'new'), {
    next: [primary, 'new'],
    removed: [secondary],
  });
  assert.deepEqual(planPhotos(row, [second], 'add', null), {
    next: [secondary],
    removed: [primary],
  });
  assert.equal(planPhotos(row, [first, first], 'add', null), null);
  assert.equal(planPhotos(row, [primary], 'add', null), null);
  assert.equal(planPhotos(row, [first], second, 'new'), null);
  const six = Array.from({ length: 6 }, () => crypto.randomUUID());
  assert.equal(
    planPhotos({ ...row, photo_ids: six, secondary_paths: six.slice(1) }, six, 'add', 'new'),
    null,
  );
});

test('homepage follows publication order, including sold picks and fallback after unfeature/delete', () => {
  const work = (name: string, visibility: string, featured: boolean) =>
    ({ id: name, visibility, featured, availability: 'sold' }) as Painting;
  const excluded = [work('a', 'hidden', true), work('b', 'draft', true)];
  const standard = work('c', 'published', false);
  const picks = ['d', 'e', 'f', 'g'].map((key) => work(key, 'published', true));
  assert.deepEqual(homepageSelection([...excluded, standard, ...picks]), picks.slice(0, 3));
  assert.deepEqual(homepageSelection([standard, ...picks.slice(1)]), picks.slice(1));
  assert.deepEqual(homepageSelection([...excluded, standard]), [standard]);
  assert.deepEqual(homepageSelection(excluded), []);
});

describe('artist operations', () => {
  const events: string[] = [];
  let mode = 'denied';
  let current: typeof row | null = row;
  const pending = new Map<string, string>();
  const db = {
    from(table: string) {
      let deleting = false;
      return {
        select(fields: string) {
          this.fields = fields;
          return this;
        },
        fields: '',
        eq(column: string, value: string) {
          if (column === 'revision') assert.equal(value, revision);
          return this;
        },
        delete() {
          deleting = true;
          return this;
        },
        maybeSingle() {
          return { data: current };
        },
        single() {
          if (table === 'painting_lifecycle') {
            if (this.fields === 'pending_photos')
              return { data: { pending_photos: [...pending.keys()] } };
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
    rpc(name: string, args: { work: string; version: string; photo: string }) {
      if (name === 'reorder_gallery') {
        events.push('order');
        return { data: mode === 'ok' };
      }
      assert.equal(args.work, id);
      assert.equal(args.version, revision);
      if (name === 'finish_cleanup' && mode === 'ack-failed') return { error: {} };
      if (name === 'finish_cleanup') return { data: pending.delete(args.photo) };
      assert.equal(name, 'pending_cleanup');
      if (mode === 'interrupt') throw new Error('offline');
      return { data: [...pending].map(([photo_id, object_key]) => ({ photo_id, object_key })) };
    },
  };
  stub('server-only', {});
  stub('next/cache', {
    revalidatePath() {
      events.push('refresh');
    },
  });
  stub('../lib/db', {
    requireArtist: async () => {
      if (mode === 'denied') redirect('/admin/login');
      return db;
    },
    requestDb: async () => db,
  });
  stub('../lib/storage', {
    deletePaintingPhoto: async (key: string) => {
      events.push(key);
      if (mode === 'orphan' && key === secondary) throw new Error('storage unavailable');
    },
    getPaintingPhoto: async (key: string) => {
      events.push(key);
      return { Body: { transformToByteArray: async () => new Uint8Array([1]) } };
    },
  });
  const { deletePainting, retryCleanup } = load(
    '../app/admin/delete-painting',
  ) as typeof import('../app/admin/delete-painting');
  const { saveOrder } = load(
    '../app/admin/order/actions',
  ) as typeof import('../app/admin/order/actions');
  const { manageCollection } = load(
    '../app/admin/collections/actions',
  ) as typeof import('../app/admin/collections/actions');
  const { GET } = load('../app/artwork/[id]/route') as typeof import('../app/artwork/[id]/route');
  let form: FormData;
  beforeEach(() => {
    form = new FormData();
    mode = 'ok';
    current = row;
    pending.clear();
    events.length = 0;
  });
  const remove = () => deletePainting(id, revision, {}, form);
  test('protected mutations redirect before any storage work', async () => {
    mode = 'denied';
    for (const action of [
      remove,
      () => retryCleanup(id, revision),
      () => saveOrder({}, form),
      () => manageCollection({}, form),
    ]) {
      await assert.rejects(action, { digest: 'NEXT_REDIRECT;replace;/admin/login;307;' });
    }
    assert.deepEqual(events, []);
  });

  test('deletion requires explicit confirmation and the current revision', async () => {
    assert.ok((await remove()).error);
    form.set('confirm', 'delete');
    assert.ok((await deletePainting('invalid', revision, {}, form)).error);
    assert.ok((await deletePainting(id, crypto.randomUUID(), {}, form)).error);
    assert.deepEqual(events, []);
    for (mode of ['unknown', 'concurrent']) {
      assert.ok((await remove()).error);
      assert.deepEqual(events.splice(0), ['delete', 'receipt']);
    }
  });

  const retry = () =>
    assert.rejects(retryCleanup(id, revision), {
      digest: 'NEXT_REDIRECT;replace;/admin?cleanup=done;307;',
    });

  test('only confirmed deletions clean up and concurrent retries finish partial work', async () => {
    form.set('confirm', 'delete');
    for (mode of ['ok', 'lost', 'orphan']) {
      pending.set(first, primary).set(second, secondary);
      const notice = mode === 'orphan' ? 'cleanup' : 'yes';
      await assert.rejects(remove, {
        digest: `NEXT_REDIRECT;replace;/admin?deleted=${notice};307;`,
      });
      assert.deepEqual(events.splice(0), [
        'delete',
        ...(mode === 'lost' ? ['receipt'] : []),
        'refresh',
        primary,
        secondary,
      ]);
    }
    assert.deepEqual([...pending.keys()], [second]);
    current = null;
    mode = 'ok';
    await Promise.all([retry(), retry()]);
    assert.equal(pending.size, 0);
    assert.deepEqual(events.splice(0), [secondary, secondary, 'refresh', 'refresh']);
  });

  test('unconfirmed storage acknowledgements keep the receipt retryable', async () => {
    current = null;
    pending.set(first, primary);
    mode = 'ack-failed';
    await assert.rejects(retryCleanup(id, revision), {
      digest: 'NEXT_REDIRECT;replace;/admin?cleanup=pending;307;',
    });
    assert.equal(pending.size, 1);
    mode = 'ok';
    await retry();
    assert.equal(pending.size, 0);
    assert.deepEqual(events, [primary, 'refresh', primary, 'refresh']);
  });

  test('interruption after deletion permits a later idempotent retry', async () => {
    form.set('confirm', 'delete');
    mode = 'interrupt';
    pending.set(first, primary);
    await assert.rejects(remove, { digest: 'NEXT_REDIRECT;replace;/admin?deleted=cleanup;307;' });
    assert.deepEqual(events.splice(0), ['delete', 'refresh']);
    current = null;
    mode = 'ok';
    await retry();
    await retry();
    assert.deepEqual(events.splice(0), [primary, 'refresh', 'refresh']);
  });

  test('image requests resolve only attached photos on accessible rows', async () => {
    const get = (photo = '') =>
      GET(new Request('https://example.invalid/artwork/' + id + photo), {
        params: Promise.resolve({ id }),
      });
    assert.equal((await get()).status, 200);
    assert.equal((await get('?photo=' + second)).status, 200);
    assert.equal((await get('?photo=' + secondary)).status, 404);
    assert.equal((await get('?photo=' + crypto.randomUUID())).status, 404);
    current = null;
    assert.equal((await get('?photo=' + second)).status, 404);
    assert.deepEqual(events.splice(0), [primary, secondary]);
  });

  test('ordering rejects malformed, duplicate and stale submissions', async () => {
    mode = 'stale';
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
    await assert.rejects(saveOrder({}, form), {
      digest: 'NEXT_REDIRECT;replace;/admin/order?saved=1;307;',
    });
    assert.deepEqual(events, ['order', 'order', 'refresh']);
  });
});
