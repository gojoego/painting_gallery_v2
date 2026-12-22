import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateDisplayName } from '../lib/profile/display-name';

test('normalizes whitespace and preserves punctuation and Unicode', () => {
  assert.equal(validateDisplayName("  Zoë\t\n O’Neil ").value, "Zoë O’Neil");
  const limit = '🎨'.repeat(80);
  assert.equal(validateDisplayName(limit).value, limit);
});

test('rejects missing, blank, non-text and overlong names', () => {
  for (const input of [undefined, null, 42, '', ' \n\t ', 'a'.repeat(81)]) {
    assert.ok(validateDisplayName(input).error);
  }
});

import { validateBiography } from '../lib/profile/biography';

test('biography preserves paragraphs, literal markup and Unicode code points', () => {
  assert.equal(validateBiography('  First\r\n\r\n<art> & 🎨\rEnd  ').value, 'First\n\n<art> & 🎨\nEnd');
  assert.equal(validateBiography(' \n ').value, '');
  assert.equal(validateBiography('🎨'.repeat(5000)).value, '🎨'.repeat(5000));
  for (const invalid of [null, undefined, 123, {}, 'a\0b', '🎨'.repeat(5001)]) {
    assert.ok(validateBiography(invalid).error);
  }
});
