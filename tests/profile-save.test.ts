import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveVersion } from '../lib/profile-save';

const first = '2026-01-01T00:00:00.000001+00:00';
const second = '2026-01-01T00:00:00.000002+00:00';

test('competing editors must review the new name before submitting a fresh version', async () => {
  let row = { display_name: 'Original', updated_at: first };
  const write = async (name: string, expected: string) => {
    if (expected !== row.updated_at) return [];
    row = { display_name: name, updated_at: second };
    return [row];
  };
  const read = async () => row.display_name;
  const [winner, stale] = await Promise.all([
    saveVersion(' New  name ', first, write, read),
    saveVersion('Other', first, write, read),
  ]);
  assert.deepEqual(winner, { saved: true, version: second, value: 'New name' });
  assert.equal(stale.conflict, true);
  assert.equal(stale.value, 'Other');
  assert.equal(stale.latest, 'New name');
  assert.equal(stale.version, first);
  assert.equal(row.display_name, 'New name');
});

test('lost responses never confirm success, advance the version or retry', async () => {
  let writes = 0;
  const read = async () => 'Another edit';
  const result = await saveVersion('Attempt', first, async () => {
    writes++;
    throw new Error('Connection lost after commit');
  }, read);
  assert.equal(writes, 1);
  assert.ok(result.error);
  assert.equal(result.saved, undefined);
  assert.equal(result.value, 'Attempt');
  assert.equal(result.version, first);
  const retry = await saveVersion(result.value, result.version, async () => [], read);
  assert.equal(retry.conflict, true);
  assert.equal(retry.latest, 'Another edit');
});

test('invalid submissions never write and unconfirmed rows never succeed', async () => {
  let writes = 0;
  const write = async () => {
    writes++;
    return [{ display_name: 'Edit', updated_at: first }];
  };
  const read = async () => 'Edit';
  for (const [name, version] of [[' ', first], ['Edit', 'now'], ['Edit', '']]) {
    assert.ok((await saveVersion(name, version, write, read)).error);
  }
  assert.equal(writes, 0);
  assert.ok((await saveVersion('Edit', first, write, read)).error);
});
