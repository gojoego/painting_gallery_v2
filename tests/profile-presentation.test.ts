import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profilePresentation } from '../lib/profile/profile-presentation';

test('missing profiles and failed reads omit attribution but keep gallery branding', async () => {
  for (const read of [
    async () => null,
    async () => ({ display_name: ' ', biography: '' }),
    async () => { throw new Error('Artist profile service is not configured.'); },
    async () => { throw new TypeError('Network failure'); },
  ]) {
    assert.deepEqual(await profilePresentation(read), { name: null, brand: 'The Gallery', biography: '' });
  }
  const name = 'Studio';
  assert.deepEqual(await profilePresentation(async () => ({ display_name: name, biography: "Paint" })), { name, brand: name, biography: "Paint" });
});
