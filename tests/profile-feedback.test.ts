import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profileFeedback } from '../app/admin/profile/feedback';

test('feedback tracks edits, pending saves, errors and repeated confirmations', () => {
  const biography = 'A studio.\n\nA canvas.';
  const saved = { biography, value: 'Studio', saved: true };
  const edit = { result: saved, biography, value: 'Studio  ' };
  assert.equal(profileFeedback(saved, undefined, false).showSaved, true);
  assert.equal(profileFeedback(saved, edit, false).showSaved, false);
  const bioEdit = { result: saved, value: saved.value, biography: '' };
  assert.equal(profileFeedback(saved, bioEdit, false).showSaved, false);
  assert.equal(profileFeedback({ ...saved, biography: '' }, bioEdit, false).showSaved, true);
  assert.equal(profileFeedback(saved, undefined, true).showSaved, false);
  assert.deepEqual(profileFeedback({ ...saved }, edit, false), { biography, value: 'Studio', showSaved: true });
  for (const value of ['   ', 'x'.repeat(81), 'Unsaved']) {
    const failure = { biography, value, error: 'Failed' };
    assert.deepEqual(profileFeedback(failure, edit, false), { biography, value, showSaved: false });
    assert.equal(profileFeedback(saved, { result: failure, biography, value }, false).showSaved, true);
  }
});
