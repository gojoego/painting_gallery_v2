import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profileFeedback } from '../app/admin/profile/feedback';

test('feedback tracks edits, pending saves, errors and repeated confirmations', () => {
  const saved = { value: 'Studio', saved: true };
  const edit = { result: saved, value: 'Studio  ' };
  assert.equal(profileFeedback(saved, undefined, false).showSaved, true);
  assert.equal(profileFeedback(saved, edit, false).showSaved, false);
  assert.equal(profileFeedback(saved, undefined, true).showSaved, false);
  assert.deepEqual(profileFeedback({ ...saved }, edit, false), { value: 'Studio', showSaved: true });
  for (const value of ['   ', 'x'.repeat(81), 'Unsaved']) {
    const failure = { value, error: 'Failed' };
    assert.deepEqual(profileFeedback(failure, edit, false), { value, showSaved: false });
    assert.equal(profileFeedback(saved, { result: failure, value }, false).showSaved, true);
  }
});
