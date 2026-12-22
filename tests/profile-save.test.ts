import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveVersion } from '../lib/profile/profile-save';

const first = '2026-01-01T00:00:00.000001+00:00';
const second = '2026-01-01T00:00:00.000002+00:00';

test('competing editors must review the new name before submitting a fresh version', async () => {
  let row = { display_name: 'Original', biography: 'Original bio', updated_at: first };
  const write = async (fields: { display_name: string; biography: string }, expected: string) => {
    if (expected !== row.updated_at) return [];
    row = { ...fields, updated_at: second };
    return [row];
  };
  const read = async () => row;
  const [winner, stale] = await Promise.all([
    saveVersion(' New  name ', first, ' First\r\n\r\nSecond ', write, read),
    saveVersion('Other', first, 'Original bio', write, read),
  ]);
  assert.deepEqual(winner, { saved: true, version: second, value: 'New name', biography: 'First\n\nSecond' });
  assert.equal(stale.conflict, true);
  assert.equal(stale.value, 'Other');
  assert.equal(stale.latest?.display_name, 'New name');
  assert.equal(stale.latest?.biography, 'First\n\nSecond');
  assert.equal(stale.biography, 'Original bio');
  assert.equal(stale.version, first);
  assert.equal(row.display_name, 'New name');
});

test('lost responses never confirm success, advance the version or retry', async () => {
  let writes = 0;
  const read = async () => ({ display_name: 'Another edit', biography: 'Changed' });
  const result = await saveVersion('Attempt', first, 'Draft', async () => {
    writes++;
    throw new Error('Connection lost after commit');
  }, read);
  assert.equal(writes, 1);
  assert.ok(result.error);
  assert.equal(result.saved, undefined);
  assert.equal(result.value, 'Attempt');
  assert.equal(result.version, first);
  const retry = await saveVersion(result.value, result.version, result.biography, async () => [], read);
  assert.equal(retry.conflict, true);
  assert.equal(retry.latest?.display_name, 'Another edit');
});

test('invalid submissions never write and unconfirmed rows never succeed', async () => {
  let writes = 0;
  const write = async () => {
    writes++;
    return [{ display_name: 'Edit', biography: '', updated_at: first }];
  };
  const read = async () => ({ display_name: 'Edit', biography: '' });
  for (const [name, version] of [[' ', first], ['Edit', 'now'], ['Edit', '']]) {
    assert.ok((await saveVersion(name, version, '', write, read)).error);
  }
  assert.equal(writes, 0);
  assert.ok((await saveVersion('Edit', first, '', write, read)).error);
});

test('both inputs survive validation and uncertain saves, and clearing requires explicit text', async () => {
  const read = async () => ({ display_name: 'Studio', biography: 'Before' });
  const value = '  Studio  ';
  const invalid = 'x'.repeat(5001);
  const failed = await saveVersion(value, first, invalid, async () => [], read);
  assert.equal(failed.field, 'biography');
  assert.equal(failed.value, value);
  assert.equal(failed.biography, invalid);
  assert.equal((await saveVersion(value, first, null, async () => [], read)).field, 'biography');
  const uncertain = await saveVersion(value, first, 'After', async () => [
    { ...await read(), updated_at: second },
  ], read);
  assert.ok(uncertain.error);
  assert.equal(uncertain.biography, 'After');
  assert.equal(uncertain.version, first);
  const cleared = await saveVersion(value, first, '', async fields => [
    { ...fields, updated_at: second },
  ], read);
  assert.equal(cleared.saved, true);
  assert.equal(cleared.biography, '');
});
