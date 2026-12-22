import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire, Module } from 'node:module';
import sharp from 'sharp';
import config from '../next.config';
import { maxPhotoBytes, photoSizeError } from '../lib/paintings/painting-upload';

// This test file runs in its own Node test process. Substitute only external
// boundaries so the real server action, schema and Sharp processing run.
const load = createRequire(import.meta.url);
function substitute(name: string, exports: object) {
  const path = load.resolve(name);
  load.cache[path] = Object.assign(new Module(path), { exports, loaded: true });
}

test('painting saves authorize, validate and reconcile replacement photos', async () => {
  const events: string[] = [];
  let mode = 'denied';
  let stored: string | null = null;
  const revision = crypto.randomUUID();
  const imageId = crypto.randomUUID();
  let uploaded = '';
  let bytes: Buffer | undefined;
  const db = {
    from() {
      let update: { photo_path?: string } | undefined;
      return {
        select() { return this; },
        eq(column: string, value: string) {
          if (column === 'revision') assert.equal(value, revision);
          return this;
        },
        update(values: typeof update) { update = values; return this; },
        single() {
          if (!update) {
            if (mode === 'offline') throw new Error('offline');
            return { data: { photo_path: stored, revision, secondary_paths: [], photo_ids: stored ? [imageId] : [] } };
          }
          events.push('update');
          if (mode === 'stale-write') return { data: null, error: { code: 'PGRST116' } };
          if (mode === 'constraint') return { error: { code: '23514' } };
          if (mode === 'unknown') throw new Error('timeout');
          stored = update.photo_path ?? stored;
          if (mode === 'lost') throw new Error('lost response');
          return { data: { id, revision: crypto.randomUUID(), photo_ids: [imageId], photo_path: stored, secondary_paths: [] } };
        },
      };
    },
  };
  substitute('server-only', {});
  substitute('../lib/auth/server', { getAuth: () => ({
    token: async () => ({ data: mode === 'signed-out' ? null : { token: 'test' } }),
  }) });
  substitute('@neon/neon-js', { createClient: () => ({
    ...db,
    rpc(name: string) {
      assert.equal(name, 'is_artist');
      if (mode === 'timeout') throw new Error('private backend details');
      if (mode === 'unavailable') return { error: new Error('internal details') };
      return { data: mode !== 'denied' };
    },
  }) });
  substitute('next/cache', { revalidatePath() { events.push('refresh'); } });
  substitute('../lib/storage', {
    uploadPaintingPhoto(path: string, content: Buffer) {
      uploaded = path;
      bytes = content;
      events.push('upload');
      if (mode === 'upload-failed') throw new Error('offline');
    },
    deletePaintingPhoto(path: string) { events.push('delete ' + path); },
  });
  const { savePainting } = load('../app/admin/actions') as typeof import('../app/admin/actions');
  const id = crypto.randomUUID();
  const form = new FormData();
  for (const name of ['title', 'medium', 'description', 'width', 'height', 'depth', 'price']) {
    form.set(name, '');
  }
  form.set('revision', revision);
  form.set('availability', 'sold');
  form.set('visibility', 'draft');
  const save = () => savePainting(id, {}, form);
  await assert.rejects(save, { digest: 'NEXT_REDIRECT;replace;/admin/login?denied=1;307;' });
  mode = 'signed-out';
  await assert.rejects(save, { digest: 'NEXT_REDIRECT;replace;/admin/login;307;' });
  for (mode of ['unavailable', 'timeout']) {
    assert.deepEqual(await save(), {
      error: 'Could not confirm the save. Check the painting before trying again.',
    });
  }
  assert.deepEqual(events, []);
  mode = 'ok';
  assert.match((await save()).success!, /Draft saved/);
  assert.deepEqual(events.splice(0), ['update', 'refresh']);
  mode = 'offline';
  assert.match((await save()).error!, /load/);
  mode = 'ok';
  form.set('width', '10001');
  assert.match((await save()).error!, /width/);
  form.set('width', '12');
  form.set('visibility', 'published');
  assert.match((await save()).error!, /height/);
  form.set('height', '24');
  assert.match((await save()).error!, /photo/);
  assert.deepEqual(events, []);

  const png = await sharp({ create: { width: 4, height: 3, channels: 3, background: 'blue' } }).png().toBuffer();
  assert.equal(maxPhotoBytes, 4 * 1024 ** 2);
  const paddedPhoto = (size: number) => new File(
    [new Uint8Array(png), new Uint8Array(size - png.length)],
    'a'.repeat(251) + '.png', { type: 'image/png' },
  );
  form.set('photo', paddedPhoto(maxPhotoBytes + 1));
  assert.equal((await save()).error, photoSizeError);
  assert.deepEqual(events, []);
  form.set('photo', paddedPhoto(maxPhotoBytes));
  form.set('title', '画'.repeat(200));
  form.set('medium', '画'.repeat(200));
  form.set('description', '画'.repeat(5000));
  for (const key of ['width', 'height', 'depth']) form.set(key, '10000');
  form.set('price', '9999999.99');
  form.set('availability', 'available');

  // Include React's action arguments, multipart headers and boundaries.
  const { encodeReply } = load('next/dist/compiled/react-server-dom-webpack/client.node');
  const body = await encodeReply([id, {}, form]);
  const size = (await new Response(body).arrayBuffer()).byteLength;
  const limit = config.experimental?.serverActions?.bodySizeLimit;
  assert.ok(typeof limit === 'number' && size > maxPhotoBytes && size <= limit && limit <= 4_500_000);
  const result = await save();
  assert.match(result.success!, /published/);
  assert.ok(result.saved);
  assert.deepEqual(result.saved.photo_ids, [imageId]);
  assert.ok(!('photo_path' in result.saved) && !('secondary_paths' in result.saved));
  assert.equal((await sharp(bytes).metadata()).format, 'webp');
  assert.deepEqual(events.splice(0), ['upload', 'update', 'refresh']);
  form.set('photoId', imageId);
  form.set('target', imageId);
  const original = stored;
  assert.ok(original);
  form.set('revision', crypto.randomUUID());
  assert.match((await save()).error!, /changed/);
  assert.deepEqual(events, []);
  form.set('revision', revision);
  mode = 'upload-failed';
  assert.match((await save()).error!, /upload failed/);
  assert.deepEqual(events.splice(0), ['upload']);
  mode = 'stale-write';
  assert.ok((await save()).error);
  assert.deepEqual(events.splice(0), ['upload', 'update']);
  assert.equal(stored, original);
  mode = 'constraint';
  assert.ok((await save()).error);
  assert.notEqual(uploaded, original);
  assert.deepEqual(events.splice(0), ['upload', 'update', 'delete ' + uploaded]);
  mode = 'unknown';
  assert.ok((await save()).error);
  assert.deepEqual(events.splice(0), ['upload', 'update']);
  mode = 'lost';
  assert.ok((await save()).error);
  assert.equal(stored, uploaded);
  assert.deepEqual(events.splice(0), ['upload', 'update', 'delete ' + original]);
  const replaced = stored;
  mode = 'ok';
  form.set('visibility', 'hidden');
  assert.match((await save()).success!, /hidden/);
  assert.deepEqual(events, ['upload', 'update', 'delete ' + replaced, 'refresh']);
});
